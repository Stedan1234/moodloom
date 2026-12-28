// Backs up to a small stand-in for an S3 bucket, loses everything, and puts it back.
import http from 'node:http';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { api, claimedUser, newProject, upload, blockImage, jobs, pool, stop, uploadsDir } from './helpers.js';
const { openBucket } = await import('../src/lib/objectStore.js');
const { TABLES, NOT_COPIED, runBackup, restoreBackup, isDue, lastRuns } = await import('../src/services/backup.js');

const kept = new Map();
let breakNext = false;
const s3 = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const key = decodeURIComponent(url.pathname.replace(/^\/box\/?/, ''));
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!/^AWS4-HMAC-SHA256 Credential=id\//.test(req.headers.authorization || '')) return res.writeHead(403).end();
  if (req.method === 'PUT') {
    kept.set(key, breakNext && key.startsWith('db/') ? Buffer.concat(chunks).subarray(0, 60) : Buffer.concat(chunks));
    return res.end();
  }
  if (req.method === 'DELETE') return kept.delete(key), res.writeHead(204).end();
  if (key) return kept.has(key) ? res.end(kept.get(key)) : res.writeHead(404).end('<Code>NoSuchKey</Code>');
  // Two at a time, to go through the paging.
  const all = [...kept.keys()].filter((k) => k.startsWith(url.searchParams.get('prefix'))).sort();
  const from = Number(url.searchParams.get('continuation-token') || 0);
  const more = from + 2 < all.length;
  res.end(`<R><IsTruncated>${more}</IsTruncated>${more ? `<NextContinuationToken>${from + 2}</NextContinuationToken>` : ''}${all
    .slice(from, from + 2).map((k) => `<Contents><Key>${k}</Key><Size>${kept.get(k).length}</Size></Contents>`).join('')}</R>`);
});
await new Promise((r) => s3.listen(0, r));
const bucket = openBucket({ endpoint: `http://127.0.0.1:${s3.address().port}`, bucket: 'box', region: 'auto', accessKeyId: 'id', secretAccessKey: 'secret', pathStyle: true });
after(async () => { s3.close(); await stop(); });

// Everything but the folder uploads arrive in.
const stored = () => fs.readdirSync(uploadsDir).filter((f) => !f.startsWith('.'));
const wipe = async () => {
  await pool.query('TRUNCATE users, promo_codes RESTART IDENTITY CASCADE');
  for (const f of stored()) fs.rmSync(path.join(uploadsDir, f));
};
const snapshot = async () => {
  const out = {};
  for (const t of TABLES) out[t] = (await pool.query(`SELECT row_to_json(x)::text AS r FROM ${t} x ORDER BY 1`)).rows.map((r) => r.r);
  return out;
};

test('every table is either copied or left out on purpose', async () => {
  const have = await pool.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'");
  assert.deepEqual(have.rows.map((r) => r.t).sort(), [...TABLES, ...NOT_COPIED].sort());
});

test('everything comes back: rows, files, and the same password', async () => {
  const user = await claimedUser();
  const project = await newProject(user.token, 'Café “Ünïcode”\n🧵');
  const images = [];
  for (const color of ['#aa3311', '#113355', '#22aa55']) {
    images.push(await blockImage([{ color, share: 0.6 }, { color: '#eeeeee', share: 0.4 }], { width: 1200, height: 800 }));
    assert.equal((await upload(user.token, project.id, images.at(-1), `${color.slice(1)}.png`, {}, 'image/png')).status, 201);
  }
  await api('POST', `/projects/${project.id}/items`, { token: user.token, body: { sourceUrl: 'https://example.com/a', note: 'why\nnot', tags: ['a,b', '"c"'] } });
  await jobs.idle();
  const before = await snapshot();
  assert.ok(before.item_embeddings.length >= 3);

  const done = await runBackup(bucket);
  assert.equal(done.rows, Object.values(before).flat().length);
  assert.equal(done.filesAdded, stored().length);
  assert.equal((await runBackup(bucket)).filesAdded, 0, 'a second run sends no file twice');

  await assert.rejects(restoreBackup(bucket), /already has accounts/);
  const files = Object.fromEntries(stored().map((f) => [f, fs.readFileSync(path.join(uploadsDir, f))]));
  await wipe();
  await assert.rejects(runBackup(bucket), /database is empty/, 'an empty database never replaces good backups');

  await restoreBackup(bucket);
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(Object.fromEntries(stored().map((f) => [f, fs.readFileSync(path.join(uploadsDir, f))])), files);
  const login = await api('POST', '/auth/login', { body: { email: user.email, password: user.password } });
  assert.equal(login.status, 200);
  await newProject(login.body.token, 'Numbering carries on');
});

test('a dump that doesn’t read back is a failure, and is reported', async () => {
  breakNext = true;
  await assert.rejects(runBackup(bucket));
  breakNext = false;
  assert.ok((await lastRuns()).problem);
  await runBackup(bucket);
  assert.equal((await lastRuns()).problem, null);
});

test('old dumps and deleted files go after a week, and not before', async () => {
  const recent = `db/${new Date(Date.now() - 6 * 864e5).toISOString().replace(/[:.]/g, '-')}.ndjson.gz`;
  kept.set('db/2020-01-01T02-00-00-000Z.ndjson.gz', Buffer.from('x'));
  kept.set(recent, Buffer.from('x'));
  const [older, newer] = ['00000000-0000-0000-0000-000000000001.png', '00000000-0000-0000-0000-000000000002.png'];
  for (const k of [older, newer]) kept.set(`files/${k}`, Buffer.from('x'));
  kept.set('gone.json', Buffer.from(JSON.stringify({ [older]: Date.now() - 8 * 864e5 })));
  await runBackup(bucket);
  assert.equal(kept.has('db/2020-01-01T02-00-00-000Z.ndjson.gz'), false);
  assert.ok(kept.has(recent));
  assert.equal(kept.has(`files/${older}`), false);
  assert.ok(kept.has(`files/${newer}`));
});

test('it is due once a night, and waits an hour after a failure', () => {
  const at = (s) => new Date(`2026-12-${s}:00Z`);
  assert.equal(isDue({ last: null, problem: null }), true);
  assert.equal(isDue({ last: { at: at('28T02:05') }, problem: null }, at('28T23:00')), false);
  assert.equal(isDue({ last: { at: at('28T02:05') }, problem: null }, at('29T01:00')), false);
  assert.equal(isDue({ last: { at: at('28T18:00') }, problem: null }, at('29T02:01')), true);
  assert.equal(isDue({ last: null, problem: { at: at('29T02:01') } }, at('29T02:30')), false);
  assert.equal(isDue({ last: null, problem: { at: at('29T02:01') } }, at('29T03:30')), true);
});
