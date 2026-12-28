// A copy of everything, kept somewhere other than the database and the disk.
//
//   db/<time>.ndjson.gz   every table, one row per line, from one moment
//   files/<key>           every stored file
//   gone.json             files deleted from Moodloom, and when we noticed
//
// Each run reads its own dump back and counts the rows before it calls itself
// done. Dumps are kept for a week, and a deleted file goes a week after it
// was deleted, so somebody who leaves is gone from here too.
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import readline from 'readline';
import zlib from 'zlib';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { openBucket } from '../lib/objectStore.js';
import * as storage from '../lib/storage.js';

// Parents before children: a restore puts rows back in this order.
export const TABLES = [
  'users', 'usage_events', 'projects', 'project_members', 'project_invites', 'share_links', 'categories',
  'board_items', 'item_embeddings', 'workspace_notes', 'canvases', 'brand_kits', 'direction_notes',
  'item_comments', 'share_answers', 'promo_codes', 'promo_redemptions',
];
// Codes and links that work for minutes, and the record of these runs.
export const NOT_COPIED = ['pairing_codes', 'password_reset_tokens', 'backup_runs'];

const KEEP_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;
const LOCK = 728194; // any fixed number: one backup at a time, across servers

async function writeDump(file) {
  const counts = {};
  const client = await pool.connect();
  async function* lines() {
    yield `${JSON.stringify({ moodloomBackup: 1, at: new Date().toISOString() })}\n`;
    for (const table of TABLES) {
      const rows = await client.query(`SELECT row_to_json(t)::text AS r FROM ${table} t`);
      counts[table] = rows.rows.length;
      for (const { r } of rows.rows) yield `{"t":"${table}","r":${r}}\n`;
    }
  }
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await pipeline(Readable.from(lines()), zlib.createGzip(), fs.createWriteStream(file));
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return counts;
}

/** Yields { t: table, r: row as JSON text } for each line of a stored dump. */
export async function* readDump(bucket, key) {
  const res = await bucket.get(key);
  const input = Readable.fromWeb(res.body);
  const gunzip = zlib.createGunzip();
  input.on('error', (err) => gunzip.destroy(err));
  let first = true;
  for await (const line of readline.createInterface({ input: input.pipe(gunzip), crlfDelay: Infinity })) {
    if (first) {
      if (JSON.parse(line).moodloomBackup !== 1) throw new Error('That is not a Moodloom backup.');
      first = false;
      continue;
    }
    const [, t] = line.match(/^\{"t":"([a-z_]+)","r":/) || [];
    if (!TABLES.includes(t)) throw new Error('The backup has a line this version can’t read.');
    yield { t, r: line.slice(`{"t":"${t}","r":`.length, -1) };
  }
}

async function copyFiles(bucket) {
  const have = await bucket.list('files/');
  const onDisk = (await fsp.readdir(config.uploadsDir)).filter(storage.isValidKey);
  let added = 0;
  for (const key of onDisk) {
    try {
      const { size } = await fsp.stat(storage.filePath(key));
      if (have.get(`files/${key}`) === size) continue;
      await bucket.put(`files/${key}`, await fs.openAsBlob(storage.filePath(key)));
      added++;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err; // deleted while we were going round
    }
  }

  // Let go of what was deleted, but only a week after it stopped being both
  // on the disk and in the database. A lost disk alone never empties this.
  const rows = await pool.query('SELECT storage_key, thumb_key FROM board_items');
  const wanted = new Set([...onDisk, ...rows.rows.flatMap((r) => [r.storage_key, r.thumb_key])]);
  const before = (await bucket.list('gone.json')).size ? await (await bucket.get('gone.json')).json() : {};
  const gone = {};
  for (const name of have.keys()) {
    const key = name.slice('files/'.length);
    if (wanted.has(key)) continue;
    const since = before[key] || Date.now();
    if (Date.now() - since > KEEP_DAYS * DAY) await bucket.remove(name);
    else gone[key] = since;
  }
  await bucket.put('gone.json', new Blob([JSON.stringify(gone)]));
  return { files: onDisk.length, filesAdded: added };
}

async function copyEverything(bucket) {
  const dumps = [...(await bucket.list('db/')).keys()].sort();
  const people = await pool.query('SELECT COUNT(*)::int AS n FROM users');
  if (people.rows[0].n === 0 && dumps.length) {
    throw new Error('The database is empty but earlier backups are not. Leaving those alone.');
  }

  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'moodloom-backup-'));
  const key = `db/${new Date().toISOString().replace(/[:.]/g, '-')}.ndjson.gz`;
  let counts;
  let bytes;
  try {
    const file = path.join(dir, 'dump.gz');
    counts = await writeDump(file);
    bytes = (await fsp.stat(file)).size;
    await bucket.put(key, await fs.openAsBlob(file));
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }

  const back = Object.fromEntries(TABLES.map((t) => [t, 0]));
  for await (const { t } of readDump(bucket, key)) back[t]++;
  for (const t of TABLES) if (back[t] !== counts[t]) throw new Error(`Read ${back[t]} of ${counts[t]} rows back from ${t}.`);

  const files = await copyFiles(bucket);

  // Only now that there is a good new one: drop dumps past a week.
  const oldest = new Date(Date.now() - KEEP_DAYS * DAY).toISOString().replace(/[:.]/g, '-');
  for (const old of dumps) if (old < `db/${oldest}`) await bucket.remove(old);
  return { key, bytes, rows: Object.values(counts).reduce((a, b) => a + b, 0), ...files };
}

/** Runs one backup. Null if another is already running. */
export async function runBackup(bucket = openBucket(config.backup)) {
  const client = await pool.connect();
  try {
    const lock = await client.query('SELECT pg_try_advisory_lock($1) AS got', [LOCK]);
    if (!lock.rows[0].got) return null;
    try {
      const detail = await copyEverything(bucket);
      await client.query('INSERT INTO backup_runs (ok, detail) VALUES (true, $1)', [JSON.stringify(detail)]);
      console.log(`Backup done and read back: ${detail.rows} rows, ${detail.files} files (${detail.filesAdded} new).`);
      return detail;
    } catch (err) {
      console.error('Backup failed:', err.message);
      await client.query('INSERT INTO backup_runs (ok, detail) VALUES (false, $1)', [JSON.stringify({ error: err.message })]).catch(() => {});
      throw err;
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK]).catch(() => {});
    }
  } finally {
    client.release();
  }
}

export async function lastRuns() {
  const runs = await pool.query('SELECT DISTINCT ON (ok) ok, detail, created_at FROM backup_runs ORDER BY ok, id DESC');
  const pick = (ok) => {
    const run = runs.rows.find((r) => r.ok === ok);
    return run ? { at: run.created_at, ...run.detail } : null;
  };
  const [good, bad] = [pick(true), pick(false)];
  // A failure only matters until the next one that works.
  return { last: good, problem: bad && (!good || bad.at > good.at) ? bad : null };
}

/** Due: never done, or a night has come round; an hour's wait after a failure. */
export function isDue({ last, problem }, now = new Date()) {
  if (problem && now - problem.at < DAY / 24) return false;
  if (!last) return true;
  const night = new Date(now);
  night.setUTCHours(2, 0, 0, 0);
  if (night > now) night.setUTCDate(night.getUTCDate() - 1);
  return last.at < night;
}

export function startBackups() {
  if (!config.backup) {
    if (config.isProd) console.warn('  WARNING: no backups. Set the BACKUP_* variables to copy everything to a bucket each night.');
    return;
  }
  const look = async () => {
    try {
      if (isDue(await lastRuns())) await runBackup();
    } catch {
      /* already logged and recorded; tried again in an hour */
    }
  };
  setTimeout(look, 30_000).unref();
  setInterval(look, 15 * 60_000).unref();
  console.log('  Backups: every night, to a separate bucket.');
}

// Puts a dump into an EMPTY database, and its files on the disk.
export async function restoreBackup(bucket, which = 'latest') {
  const dumps = [...(await bucket.list('db/')).keys()].sort();
  const key = which === 'latest' ? dumps.at(-1) : dumps.find((d) => d.includes(which));
  if (!key) throw new Error(dumps.length ? `No backup matches "${which}". There are: ${dumps.join(', ')}` : 'There are no backups in that bucket.');

  const counts = {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const people = await client.query('SELECT COUNT(*)::int AS n FROM users');
    if (people.rows[0].n > 0) throw new Error('This database already has accounts in it. Restore into a new, empty one.');
    const known = await client.query('SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()');
    const columns = new Map(TABLES.map((t) => [t, new Set(known.rows.filter((r) => r.t === t).map((r) => r.c))]));
    for await (const { t, r } of readDump(bucket, key)) {
      // Only the columns the backup has, so newer ones get their defaults.
      const cols = Object.keys(JSON.parse(r)).filter((c) => columns.get(t).has(c)).map((c) => `"${c}"`).join(', ');
      await client.query(`INSERT INTO ${t} (${cols}) SELECT ${cols} FROM json_populate_record(NULL::${t}, $1::json)`, [r]);
      counts[t] = (counts[t] || 0) + 1;
    }
    for (const t of TABLES.filter((name) => columns.get(name).has('id'))) {
      await client.query(`SELECT setval(pg_get_serial_sequence($1, 'id'), GREATEST((SELECT MAX(id) FROM ${t}), 1), (SELECT COUNT(*) > 0 FROM ${t}))`, [t]);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  let files = 0;
  for (const name of (await bucket.list('files/')).keys()) {
    const file = name.slice('files/'.length);
    if (!storage.isValidKey(file) || (await storage.exists(file))) continue;
    const part = `${storage.filePath(file)}.${crypto.randomUUID()}.part`;
    await pipeline(Readable.fromWeb((await bucket.get(name)).body), fs.createWriteStream(part));
    await fsp.rename(part, storage.filePath(file));
    files++;
  }
  return { key, counts, files };
}
