import { Router } from 'express';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import fsp from 'fs/promises';
import { pool, withTransaction } from '../db/pool.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { projectAccess } from '../middleware/project.js';
import { STARTER_CATEGORY_NAMES } from '../db/starterCategories.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { HttpError } from '../lib/errors.js';
import { STAGES, briefSchema } from '../lib/brief.js';
import { enqueue } from '../lib/jobs.js';
import { parse, z, requiredText } from '../lib/validate.js';
import * as storage from '../lib/storage.js';
import { publicUrl } from '../lib/storage.js';
import { serializeProject } from '../services/serialize.js';
import { assertCanCreateProject } from '../services/plans.js';
import { streamProjectExport } from '../services/exporter.js';
import { importZip } from '../services/importer.js';
import { previewThenQueue, queueItem } from '../services/items.js';

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

// GET /projects — every project the caller owns or has been added to, with
// enough for a card: item count and a few preview images.
projectsRouter.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT p.id, p.name, p.brief, p.stage, p.ai_enabled, p.created_at, p.updated_at,
            CASE WHEN p.user_id = $1 THEN 'owner' ELSE m.role END AS role,
            (SELECT COUNT(*)::int FROM board_items i WHERE i.project_id = p.id) AS item_count,
            (SELECT COALESCE(json_agg(t), '[]'::json) FROM (
               SELECT i.thumb_key, i.storage_key, i.thumbnail_url, i.media_type, i.palette
               FROM board_items i
               WHERE i.project_id = p.id AND (i.thumb_key IS NOT NULL OR i.thumbnail_url IS NOT NULL OR (i.storage_key IS NOT NULL AND i.media_type = 'image'))
               -- pictures first: a logo on nothing or a page of text makes a poor cover
               ORDER BY (i.media_type = 'image' AND COALESCE(i.storage_key, '') NOT LIKE '%.svg') DESC, i.position DESC, i.id DESC LIMIT 4
             ) t) AS covers
     FROM projects p
     LEFT JOIN project_members m ON m.project_id = p.id AND m.user_id = $1
     WHERE p.user_id = $1 OR m.user_id IS NOT NULL
     ORDER BY p.updated_at DESC`,
    [req.userId]
  );
  res.json(
    result.rows.map((row) => ({
      ...serializeProject(row),
      item_count: row.item_count,
      covers: row.covers.map((c) => ({
        url: c.thumb_key ? publicUrl(c.thumb_key) : c.storage_key ? publicUrl(c.storage_key) : c.thumbnail_url,
        color: c.palette?.[0]?.hex || null,
      })),
    }))
  );
});

// POST /projects — create a project (also what the extension's "new project
// on the fly" calls). Seeds the starter categories.
projectsRouter.post('/', async (req, res) => {
  const { name } = parse(z.object({ name: requiredText(120, 'name') }), req.body);
  await assertCanCreateProject(req.userId);

  const project = await withTransaction(async (client) => {
    const created = await client.query(
      'INSERT INTO projects (user_id, name) VALUES ($1, $2) RETURNING id, name, brief, stage, ai_enabled, created_at, updated_at',
      [req.userId, name]
    );
    for (let i = 0; i < STARTER_CATEGORY_NAMES.length; i++) {
      await client.query('INSERT INTO categories (project_id, name, position) VALUES ($1, $2, $3)', [
        created.rows[0].id,
        STARTER_CATEGORY_NAMES[i],
        i,
      ]);
    }
    return created.rows[0];
  });
  res.status(201).json(serializeProject(project, 'owner'));
});

// Waits in the same hidden folder as any upload while it's being read.
const TEMP_DIR = path.join(config.uploadsDir, '.incoming');
fs.mkdirSync(TEMP_DIR, { recursive: true });
const receiveZip = multer({
  storage: multer.diskStorage({ destination: TEMP_DIR, filename: (req, file, cb) => cb(null, crypto.randomUUID()) }),
  limits: { fileSize: config.limits.importBytes, files: 1, fields: 0 },
}).single('file');

// Say no before the whole thing has been sent, if it can't fit.
async function roomForZip(req, res, next) {
  const size = Number(req.get('content-length')) || 0;
  if (size > config.limits.importBytes + 1048576) throw tooLarge();
  const disk = await fsp.statfs(config.uploadsDir);
  if (disk.bavail * disk.bsize < size + 50 * 1048576) throw new HttpError(507, 'There isn’t enough space on the server for that right now.', 'NO_SPACE');
  next();
}
const tooLarge = () => new HttpError(413, `That ZIP is too large (${Math.round(config.limits.importBytes / 1048576)}MB max). Download your projects one at a time and bring them in separately.`, 'FILE_TOO_LARGE');

/**
 * POST /projects/import — new projects from a ZIP that Moodloom made.
 * multipart/form-data, field "file". Replies with what was made and, for each
 * project, what had to be left out and why.
 */
projectsRouter.post(
  '/import',
  uploadLimiter,
  roomForZip,
  (req, res, next) =>
    receiveZip(req, res, (err) => {
      if (err instanceof multer.MulterError) return next(err.code === 'LIMIT_FILE_SIZE' ? tooLarge() : new HttpError(400, 'That upload could not be read.', 'BAD_UPLOAD'));
      next(err);
    }),
  async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a ZIP to bring in.', 'BAD_UPLOAD');
    try {
      const { projects, failed } = await importZip(req.file.path, { userId: req.userId, tempDir: TEMP_DIR });
      for (const p of projects) {
        const waiting = new Set(p.toPreview.map((t) => t.id));
        for (const link of p.toPreview) enqueue(`preview for item ${link.id}`, () => previewThenQueue(link.id, link.url));
        for (const id of p.itemIds) if (!waiting.has(id)) queueItem(id);
      }
      res.status(201).json({ projects: projects.map(({ id, name, items, skipped }) => ({ id, name, items, skipped })), failed });
    } finally {
      await fsp.unlink(req.file.path).catch(() => {});
    }
  }
);

// GET /projects/:projectId
projectsRouter.get('/:projectId', projectAccess('viewer'), async (req, res) => {
  res.json(serializeProject(req.project));
});

// PATCH /projects/:projectId — rename, edit the brief, move the stage, or
// switch AI on/off. Editors can change the working fields; the name and the
// AI consent switch are the owner's. Only the brief fields that are sent
// change, so two people can fill in different ones at once.
projectsRouter.patch('/:projectId', projectAccess('editor'), async (req, res) => {
  const body = parse(
    z.object({
      name: requiredText(120, 'name').optional(),
      brief: briefSchema.optional(),
      stage: z.enum(STAGES).optional(),
      aiEnabled: z.boolean().optional(),
    }),
    req.body
  );
  if ((body.name !== undefined || body.aiEnabled !== undefined) && req.projectRole !== 'owner') {
    return res.status(403).json({ error: 'Only the project owner can do that.', code: 'FORBIDDEN_ROLE' });
  }
  if (Object.keys(body).length === 0) return res.status(400).json({ error: 'Nothing to change', code: 'VALIDATION' });

  const result = await pool.query(
    `UPDATE projects SET
       name = COALESCE($1, name),
       brief = COALESCE(brief, '{}'::jsonb) || COALESCE($2::jsonb, '{}'::jsonb),
       stage = COALESCE($3, stage),
       ai_enabled = COALESCE($4, ai_enabled),
       updated_at = now()
     WHERE id = $5
     RETURNING id, name, brief, stage, ai_enabled, created_at, updated_at`,
    [body.name ?? null, body.brief ? JSON.stringify(body.brief) : null, body.stage ?? null, body.aiEnabled ?? null, req.project.id]
  );
  res.json(serializeProject(result.rows[0], req.projectRole));
});

// DELETE /projects/:projectId — owner only. The database cascade removes
// the rows; the stored files have to be removed by hand.
projectsRouter.delete('/:projectId', projectAccess('owner'), async (req, res) => {
  const files = await pool.query(
    'SELECT storage_key, thumb_key FROM board_items WHERE project_id = $1 AND (storage_key IS NOT NULL OR thumb_key IS NOT NULL)',
    [req.project.id]
  );
  await pool.query('DELETE FROM projects WHERE id = $1', [req.project.id]);
  await storage.removeMany(files.rows.flatMap((r) => [r.storage_key, r.thumb_key]));
  res.status(204).send();
});

// GET /projects/:projectId/export — the whole project as a ZIP.
projectsRouter.get('/:projectId/export', projectAccess('viewer'), async (req, res) => {
  await streamProjectExport(req.project, res);
});
