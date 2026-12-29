import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { projectAccess, touchProject } from '../middleware/project.js';
import { sceneText } from '../lib/scene.js';
import { parse, z } from '../lib/validate.js';
import { baseSchema, saveVersioned } from '../lib/versioned.js';

// The sketch canvas: one scene per project, stored as its JSON
// text. The server treats it as an opaque document; it is only ever handed
// back to the canvas library, never rendered as HTML.
// mergeParams: mounted at /projects/:projectId/canvas
export const canvasRouter = Router({ mergeParams: true });
canvasRouter.use(requireAuth);

canvasRouter.get('/', projectAccess('viewer'), async (req, res) => {
  const result = await pool.query('SELECT scene, updated_at FROM canvases WHERE project_id = $1', [req.project.id]);
  if (result.rows.length === 0) return res.json({ scene: null, updated_at: null });
  let scene = null;
  try {
    scene = JSON.parse(result.rows[0].scene);
  } catch {
    scene = null;
  }
  res.json({ scene, updated_at: result.rows[0].updated_at });
});

canvasRouter.put('/', projectAccess('editor'), async (req, res) => {
  const serialised = sceneText(req.body?.scene);
  const saved = await saveVersioned('canvases', req.project.id, serialised, parse(z.object({ base: baseSchema }), { base: req.body.base }).base);
  await touchProject(req.project.id);
  res.json({ ok: true, updated_at: saved.updated_at });
});
