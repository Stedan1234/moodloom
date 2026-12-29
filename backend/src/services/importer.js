// "Bring in a project": the other half of services/exporter.js. Takes a ZIP
// that Moodloom made (one project, or everything in an account) and makes new
// projects from it in the account of whoever sent it.
//
// The ZIP has been on someone's computer, so nothing in it is trusted: files
// are identified from their bytes like any upload, links go through the same
// checks as a capture, and every id is new. Things in the guide, the sketch
// and direction notes that point at a reference are pointed at its new id.
//
// One bad reference is left out and reported. It never sinks the rest.
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import yauzl from 'yauzl';
import { withTransaction } from '../db/pool.js';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';
import { z, text } from '../lib/validate.js';
import { STAGES, briefSchema } from '../lib/brief.js';
import { sceneText } from '../lib/scene.js';
import * as storage from '../lib/storage.js';
import { brandKitSchema } from '../routes/brandKit.js';
import { validateDirection } from './ai/direction.js';
import { imageSize, makePreviewCopy } from './analysis.js';
import { classifyUpload, maxUploadBytes } from './files.js';
import { detectMedia } from './mediaDetector.js';
import { assertCanCreateProject, assertCanStore } from './plans.js';

const MB = 1024 * 1024;
const MAX_ENTRIES = 20_000;
const MAX_PROJECTS = 50;
const NOT_OURS = 'That isn’t a Moodloom project. Choose the ZIP you downloaded from Moodloom, without changing what’s in it.';

function openZip(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, autoClose: false }, (err, zip) => {
      if (err) return reject(new HttpError(400, NOT_OURS, 'BAD_ZIP'));
      const entries = new Map();
      const fail = (error) => {
        zip.close();
        reject(error);
      };
      zip.on('error', () => fail(new HttpError(400, 'That ZIP is damaged. Download it from Moodloom again.', 'BAD_ZIP')));
      zip.on('end', () => resolve({ zip, entries }));
      zip.on('entry', (entry) => {
        if (entries.size >= MAX_ENTRIES) return fail(new HttpError(400, 'There are too many files in that ZIP.', 'BAD_ZIP'));
        if (!entry.fileName.endsWith('/')) entries.set(entry.fileName, entry);
        zip.readEntry();
      });
      zip.readEntry();
    });
  });
}

// yauzl stops a stream that turns out longer than the ZIP said it was, so
// checking the stated size first is enough to refuse a ZIP bomb.
function openEntry({ zip }, entry) {
  return new Promise((resolve, reject) => zip.openReadStream(entry, (err, stream) => (err ? reject(err) : resolve(stream))));
}

async function readBytes(archive, name, max) {
  const entry = archive.entries.get(name);
  if (!entry || entry.uncompressedSize > max) return null;
  const chunks = [];
  for await (const chunk of await openEntry(archive, entry)) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function readJson(archive, name, max) {
  const bytes = await readBytes(archive, name, max);
  if (!bytes) return null;
  try {
    return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

const webUrl = (value) => {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && value.length <= 4000 ? url.toString() : null;
  } catch {
    return null;
  }
};
// Too long is cut, and the wrong kind of thing is left empty: neither is worth
// losing a reference over.
const cut = (max) => z.preprocess((v) => (typeof v === 'string' ? v.slice(0, max) : ''), text(max)).transform((v) => v || null);
const number = z.number().finite();
const referenceSchema = z.object({
  id: z.number().int().positive(),
  kind: z.string().max(20),
  title: cut(300),
  note: cut(5000),
  tags: z.preprocess((v) => (Array.isArray(v) ? v.filter((t) => typeof t === 'string').map((t) => t.trim().toLowerCase().slice(0, 40)).filter(Boolean) : []), z.array(z.string())).transform((tags) => [...new Set(tags)].slice(0, 20)),
  category: cut(120),
  link: z.string().nullish().catch(null),
  file: z.string().max(400).nullish().catch(null),
  file_name: cut(180),
  picture: z.string().max(400).nullish().catch(null),
  preview: z.string().nullish().catch(null),
  found_on: z.string().nullish().catch(null),
  player: z
    .object({ provider: z.enum(['youtube', 'vimeo', 'instagram', 'tiktok', 'file']), videoId: z.string().regex(/^[\w-]{1,64}$/).optional(), start: z.number().int().min(1).max(86400).optional() })
    .nullish()
    .catch(null),
  quoted_from: z.object({ id: z.number().int().positive().nullish(), title: text(300).nullish(), page: z.number().int().min(1).max(100000).nullish() }).nullish().catch(null),
  spot: z.object({ x: number, y: number, w: number.positive(), z: number }).nullish().catch(null),
  added: z.string().nullish().catch(null),
});

function safeDate(value) {
  const date = new Date(value || NaN);
  return Number.isNaN(date.getTime()) || date > new Date() || date.getFullYear() < 2000 ? null : date.toISOString();
}

// Keep every part of a document that is still valid, rather than all or nothing.
function keepValid(schema, raw) {
  const kept = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return kept;
  for (const [key, part] of Object.entries(schema.shape)) {
    if (raw[key] === undefined) continue;
    const parsed = part.safeParse(raw[key]);
    if (parsed.success && parsed.data !== undefined) kept[key] = parsed.data;
  }
  return kept;
}

function repointKit(kit, ids) {
  if (!kit || typeof kit !== 'object' || Array.isArray(kit)) return {};
  const next = { ...kit };
  const list = (value) => (Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : value);
  const one = (value) => ({ ...value, ...('itemId' in value ? { itemId: ids.get(value.itemId) ?? null } : {}) });
  if ('coverItemId' in next) next.coverItemId = ids.get(next.coverItemId) ?? null;
  if (Array.isArray(next.logos)) next.logos = list(next.logos).map(one).filter((l) => l.itemId);
  if (Array.isArray(next.typography)) next.typography = list(next.typography).map(one);
  if (Array.isArray(next.rules)) next.rules = list(next.rules).map(one);
  for (const part of ['imagery', 'patterns']) {
    if (Array.isArray(next[part]?.itemIds)) next[part] = { ...next[part], itemIds: next[part].itemIds.map((id) => ids.get(id)).filter(Boolean) };
  }
  return next;
}

async function takeFile(archive, reference, entry, tempDir, kept) {
  if (entry.uncompressedSize > maxUploadBytes) throw new HttpError(413, `That file is too large (${Math.round(maxUploadBytes / MB)}MB max).`);
  const temp = path.join(tempDir, crypto.randomUUID());
  try {
    await pipeline(await openEntry(archive, entry), fs.createWriteStream(temp));
    const inZip = path.posix.basename(entry.fileName);
    const kind = await classifyUpload(temp, inZip, entry.uncompressedSize);
    let size = {};
    if (kind.mediaType === 'image' && kind.ext !== 'svg') {
      size = await imageSize(await fsp.readFile(temp)).catch(() => {
        throw new HttpError(415, 'That image could not be read. It may be damaged.');
      });
    }
    const key = storage.newKey(kind.ext);
    await fsp.rename(temp, storage.filePath(key));
    kept.push(key);
    // eslint-disable-next-line no-control-regex
    const name = (reference.file_name || inZip).split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return { key, kind, bytes: entry.uncompressedSize, name: name || 'file', width: size.width ?? null, height: size.height ?? null };
  } finally {
    await fsp.unlink(temp).catch(() => {});
  }
}

// The small picture of a link or a file. It's drawn again, never stored as it came.
async function takePicture(archive, name, storageKey, kept) {
  try {
    const bytes = await readBytes(archive, name, config.limits.remoteImageBytes);
    const copy = bytes && (await makePreviewCopy(bytes));
    if (!copy) return null;
    const key = storage.newKey('webp', { thumbOf: storageKey });
    await storage.save(key, copy);
    kept.push(key);
    return key;
  } catch {
    return null;
  }
}

function readNotes(html) {
  const body = html?.match(/<body>([\s\S]*)<\/body>/i)?.[1] || '';
  return body.replace(/<[^>]*>|&nbsp;|\s/g, '') || /<(img|hr)\b/i.test(body) ? body.slice(0, 800_000) : '';
}

async function importOne(archive, prefix, { userId, tempDir }) {
  const kept = [];
  const skipped = [];
  try {
    const about = await readJson(archive, `${prefix}project.json`, 2 * MB);
    const listed = await readJson(archive, `${prefix}references.json`, 30 * MB);
    if (!about || typeof about !== 'object' || !Array.isArray(listed)) throw new HttpError(400, NOT_OURS, 'BAD_ZIP');
    const name = (typeof about.name === 'string' && about.name.trim().slice(0, 120)) || 'Project';

    const references = [];
    for (const raw of listed.slice(0, config.limits.itemsPerProject)) {
      const parsed = referenceSchema.safeParse(raw);
      if (!parsed.success) {
        skipped.push({ title: typeof raw?.title === 'string' ? raw.title.slice(0, 120) : 'A reference', reason: 'It couldn’t be read.' });
        continue;
      }
      const reference = parsed.data;
      const label = reference.title || reference.file_name || reference.link || 'A reference';
      const link = reference.link ? webUrl(reference.link) : null;
      const row = { reference, thumb: null, stored: null, link };
      if (reference.file) {
        const entry = archive.entries.get(prefix + reference.file);
        if (!entry) {
          skipped.push({ title: label.slice(0, 120), reason: 'Its file isn’t in the ZIP.' });
          continue;
        }
        try {
          row.stored = await takeFile(archive, reference, entry, tempDir, kept);
        } catch (err) {
          if (['ENOSPC', 'EDQUOT'].includes(err.code)) throw err;
          skipped.push({ title: label.slice(0, 120), reason: err instanceof HttpError ? err.message : 'Its file is damaged.' });
          continue;
        }
      } else if (reference.kind !== 'quote' && !link) {
        skipped.push({ title: label.slice(0, 120), reason: 'It has no file or link.' });
        continue;
      }
      if (reference.picture && reference.picture !== reference.file) row.thumb = await takePicture(archive, prefix + reference.picture, row.stored?.key || null, kept);
      references.push(row);
    }
    if (listed.length > config.limits.itemsPerProject) skipped.push({ title: `${listed.length - config.limits.itemsPerProject} more references`, reason: `A board holds up to ${config.limits.itemsPerProject}.` });

    const notes = readNotes((await readBytes(archive, `${prefix}notes.html`, 6 * MB))?.toString('utf8'));
    const kit = await readJson(archive, `${prefix}brand-kit.json`, 2 * MB);
    // Called sketch.excalidraw in ZIPs from before December 2026.
    const scene = (await readJson(archive, `${prefix}sketch.json`, config.limits.canvasBytes)) || (await readJson(archive, `${prefix}sketch.excalidraw`, config.limits.canvasBytes));
    const directions = await readJson(archive, `${prefix}direction-notes.json`, 10 * MB);

    const made = await withTransaction(async (client) => {
      const project = await client.query('INSERT INTO projects (user_id, name, brief, stage) VALUES ($1, $2, $3, $4) RETURNING id, name', [
        userId,
        name,
        JSON.stringify(keepValid(briefSchema, about.brief)),
        STAGES.includes(about.stage) ? about.stage : 'brief',
      ]);
      const projectId = project.rows[0].id;

      const categories = new Map();
      const names = [...(Array.isArray(about.categories) ? about.categories.map((c) => c?.name) : []), ...references.map((r) => r.reference.category)];
      for (const raw of names) {
        const category = typeof raw === 'string' ? raw.trim().slice(0, 120) : '';
        if (!category || categories.has(category) || categories.size >= 200) continue;
        const added = await client.query('INSERT INTO categories (project_id, name, position) VALUES ($1, $2, $3) RETURNING id', [projectId, category, categories.size]);
        categories.set(category, added.rows[0].id);
      }

      const ids = new Map();
      const toPreview = [];
      const quotes = [];
      for (const { reference, stored, thumb, link } of references) {
        const isQuote = !stored && reference.kind === 'quote';
        const found = !stored && !isQuote ? detectMedia(link) : null;
        // A short share link was followed when it was first saved. Keep what that found.
        const followed = found?.mediaType === 'link' && reference.kind === 'video' && reference.player?.videoId;
        const meta = stored ? {} : { ...(followed ? reference.player : found?.meta) };
        if (stored && reference.kind === 'video' && reference.player?.start) meta.start = reference.player.start;
        const foundOn = reference.found_on ? webUrl(reference.found_on) : null;
        if (foundOn) meta.foundOn = foundOn;
        if (isQuote && reference.quoted_from) {
          if (reference.quoted_from.title) meta.fromTitle = reference.quoted_from.title;
          if (reference.quoted_from.page) meta.page = reference.quoted_from.page;
        }
        const inserted = await client.query(
          `INSERT INTO board_items (project_id, source_url, media_type, title, note, tags, thumbnail_url, meta, spot, position, category_id,
             storage_key, thumb_key, file_name, file_size, mime_type, width, height, created_by, created_at, analyzed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, COALESCE($20::timestamptz, now()), CASE WHEN $21 THEN now() END)
           ON CONFLICT (project_id, source_url) DO NOTHING RETURNING id`,
          [
            projectId,
            stored ? `moodloom-upload:${stored.key}` : isQuote ? `moodloom-quote:${crypto.randomUUID()}` : link,
            stored ? stored.kind.mediaType : isQuote ? 'quote' : followed ? 'video' : found.mediaType,
            reference.title,
            reference.note,
            reference.tags,
            // With our own picture in hand there's no need to go back for theirs.
            stored || isQuote || thumb ? null : found.thumbnailUrl || (reference.preview && webUrl(reference.preview)),
            JSON.stringify(meta),
            reference.spot ? JSON.stringify(reference.spot) : null,
            ids.size,
            categories.get(reference.category) || null,
            stored?.key || null,
            thumb,
            stored?.name || null,
            stored?.bytes || null,
            stored?.kind.mime || null,
            stored?.width ?? null,
            stored?.height ?? null,
            userId,
            safeDate(reference.added),
            isQuote,
          ]
        );
        if (!inserted.rows.length) continue; // the same link twice
        const id = inserted.rows[0].id;
        ids.set(reference.id, id);
        if (isQuote && reference.quoted_from?.id) quotes.push([id, reference.quoted_from.id]);
        if (found && !thumb && !reference.preview && found.wantsPreview) toPreview.push({ id, url: link });
      }
      for (const [id, from] of quotes) {
        if (ids.has(from)) await client.query(`UPDATE board_items SET meta = meta || jsonb_build_object('fromItemId', $2::int) WHERE id = $1`, [id, ids.get(from)]);
      }

      if (notes) await client.query('INSERT INTO workspace_notes (project_id, content) VALUES ($1, $2)', [projectId, notes]);
      if (kit) await client.query('INSERT INTO brand_kits (project_id, data) VALUES ($1, $2)', [projectId, JSON.stringify(keepValid(brandKitSchema, repointKit(kit, ids)))]);
      if (scene) {
        try {
          const elements = (Array.isArray(scene.elements) ? scene.elements : [])
            .filter((el) => el && typeof el === 'object' && (el.type !== 'image' || ids.has(el.itemId)))
            .map((el) => (el.type === 'image' ? { ...el, itemId: ids.get(el.itemId) } : el));
          await client.query('INSERT INTO canvases (project_id, scene) VALUES ($1, $2)', [projectId, sceneText({ ...scene, elements })]);
        } catch (err) {
          if (!(err instanceof HttpError)) throw err;
          skipped.push({ title: 'The sketch', reason: err.message });
        }
      }
      for (const note of Array.isArray(directions) ? directions.slice(0, 200) : []) {
        const content = note?.content && typeof note.content === 'object' ? structuredClone(note.content) : null;
        if (!content) continue;
        if (Array.isArray(content.themes)) for (const theme of content.themes) if (Array.isArray(theme?.evidence)) theme.evidence = theme.evidence.map((id) => ids.get(id)).filter(Boolean);
        const direction = validateDirection(JSON.stringify(content), { allowedIds: [...ids.values()], allowedColors: (Array.isArray(content.palette?.colors) ? content.palette.colors : []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)) });
        if (!direction) continue;
        const { shown, outOf, method } = content.selection || {};
        if (Number.isInteger(shown) && Number.isInteger(outOf)) direction.selection = { method: String(method || '').slice(0, 40), shown, outOf };
        await client.query(
          `INSERT INTO direction_notes (project_id, category_id, content, model, prompt_version, source_item_ids, created_by, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, COALESCE($8::timestamptz, now()))`,
          [
            projectId,
            categories.get(note.category) || null,
            JSON.stringify(direction),
            String(note.model || 'unknown').slice(0, 80),
            String(note.prompt_version || 'unknown').slice(0, 40),
            (Array.isArray(note.source_item_ids) ? note.source_item_ids : []).map((id) => ids.get(id)).filter(Boolean),
            userId,
            safeDate(note.created_at),
          ]
        );
      }
      return { id: projectId, name: project.rows[0].name, items: ids.size, itemIds: [...ids.values()], toPreview };
    });
    return { ...made, skipped };
  } catch (err) {
    await storage.removeMany(kept);
    throw err;
  }
}

/**
 * @returns {Promise<{projects: Array<{id, name, items, itemIds, toPreview, skipped}>, failed: string[]}>}
 */
export async function importZip(file, { userId, tempDir }) {
  const archive = await openZip(file);
  try {
    const prefixes = [...archive.entries.keys()]
      .filter((name) => path.posix.basename(name) === 'project.json' && !/(^|\/)(files|__MACOSX)\//.test(name))
      .map((name) => name.slice(0, -'project.json'.length))
      .filter((prefix) => archive.entries.has(`${prefix}references.json`));
    if (!prefixes.length) throw new HttpError(400, NOT_OURS, 'BAD_ZIP');
    if (prefixes.length > MAX_PROJECTS) throw new HttpError(400, `Bring in up to ${MAX_PROJECTS} projects at a time.`, 'TOO_MANY');

    let bytes = 0;
    for (const [name, entry] of archive.entries) if (prefixes.some((p) => name.startsWith(`${p}files/`))) bytes += entry.uncompressedSize;
    await assertCanCreateProject(userId, prefixes.length);
    await assertCanStore(userId, bytes);
    const disk = await fsp.statfs(config.uploadsDir);
    if (disk.bavail * disk.bsize < bytes + 50 * MB) throw new HttpError(507, 'There isn’t enough space on the server for that right now.', 'NO_SPACE');

    const projects = [];
    const failed = [];
    for (const prefix of prefixes) {
      try {
        projects.push(await importOne(archive, prefix, { userId, tempDir }));
      } catch (err) {
        if (prefixes.length === 1) throw err;
        console.error(`Could not bring in one of ${prefixes.length} projects: ${err.message}`);
        failed.push(prefix.split('/').filter(Boolean).pop() || 'A project');
      }
    }
    return { projects, failed };
  } finally {
    archive.zip.close();
  }
}
