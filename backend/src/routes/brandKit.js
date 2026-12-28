import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { projectAccess, touchProject } from '../middleware/project.js';
import { aiLimiter } from '../middleware/rateLimit.js';
import { parse, z, text, hexColor } from '../lib/validate.js';
import { baseSchema, saveVersioned } from '../lib/versioned.js';
import { assertCanRunDirection, recordUsage } from '../services/plans.js';
import { assertAiAllowed } from '../services/ai/direction.js';
import { draftFromProject, writeBrandDraft } from '../services/ai/brandDraft.js';
import { editBrand } from '../services/ai/brandEdit.js';

// The brand guide: a structured brand-guidelines document built from a
// project's own references. The web app lays it out as designed pages (see
// frontend/src/guide). Board items are referenced by id (a logo, a font
// file, an image that shows the style) and resolved by the client.
// mergeParams: mounted at /projects/:projectId/brand
export const brandKitRouter = Router({ mergeParams: true });
brandKitRouter.use(requireAuth);

const itemRef = z.number().int().positive();

export const MISUSE = ['stretch', 'rotate', 'recolour', 'outline', 'shadow', 'busy', 'contrast', 'crop'];
export const APPLICATIONS = ['stationery', 'social', 'poster', 'website', 'packaging', 'signage'];
// Parts of the guide a model can draft. A part stays listed in `drafts`
// until someone edits or approves it, so the editor can keep saying so.
export const DRAFTABLE = ['tagline', 'story', 'values', 'voice', 'colors', 'imagery', 'rules'];

export const brandKitSchema = z.object({
  style: z.enum(['gridded', 'quiet', 'loud']).optional(),
  version: text(20).optional(),
  contact: text(200).optional(),
  coverItemId: itemRef.nullable().optional(),
  drafts: z.array(z.enum(DRAFTABLE)).max(DRAFTABLE.length).optional(),
  name: text(120).optional(),
  tagline: text(200).optional(),
  story: text(3000).optional(),
  audience: text(2000).optional(),
  values: z.array(z.object({ name: text(60), description: text(400).optional() })).max(8).optional(),
  voice: z
    .object({
      summary: text(1000).optional(),
      traits: z.array(z.object({ name: text(60), description: text(400).optional() })).max(6).optional(),
      weSay: z.array(text(200)).max(10).optional(),
      weDontSay: z.array(text(200)).max(10).optional(),
    })
    .optional(),
  logos: z.array(z.object({ itemId: itemRef, label: text(80).optional(), usage: text(400).optional(), background: hexColor.optional() })).max(12).optional(),
  logoRules: z
    .object({
      clearSpace: text(400).optional(),
      // Clear space as a share of the logo's own height, so it can be drawn.
      clearRatio: z.number().min(0.1).max(1.5).optional(),
      minSize: text(200).optional(),
      minPx: z.number().int().min(8).max(400).optional(),
      minMm: z.number().min(3).max(200).optional(),
      misuse: z.array(z.enum(MISUSE)).max(MISUSE.length).optional(),
      donts: z.array(text(200)).max(10).optional(),
    })
    .optional(),
  colors: z
    .array(
      z.object({
        hex: hexColor,
        name: text(60).optional(),
        role: z.enum(['primary', 'secondary', 'accent', 'neutral']).optional(),
        meaning: text(300).optional(),
        usage: text(300).optional(),
        // How much of a typical layout this colour should take up.
        share: z.number().int().min(1).max(100).optional(),
        print: text(40).optional(),
      })
    )
    .max(16)
    .optional(),
  typography: z
    .array(
      z.object({
        role: z.enum(['display', 'body', 'accent']).optional(),
        family: text(80),
        itemId: itemRef.nullable().optional(),
        weights: text(120).optional(),
        usage: text(400).optional(),
        sample: text(200).optional(),
      })
    )
    .max(6)
    .optional(),
  typeScale: z.object({ base: z.number().min(10).max(24), ratio: z.number().min(1.05).max(1.7) }).optional(),
  layout: z
    .object({
      columns: z.number().int().min(2).max(16).optional(),
      margin: z.number().min(1).max(15).optional(),
      gutter: z.number().min(0).max(6).optional(),
      note: text(600).optional(),
    })
    .optional(),
  applications: z
    .object({ show: z.array(z.enum(APPLICATIONS)).max(APPLICATIONS.length).optional(), line: text(120).optional(), url: text(120).optional(), person: text(80).optional(), role: text(80).optional() })
    .optional(),
  imagery: z.object({ description: text(1500).optional(), itemIds: z.array(itemRef).max(12).optional(), avoid: text(800).optional() }).optional(),
  patterns: z.object({ description: text(1000).optional(), itemIds: z.array(itemRef).max(12).optional() }).optional(),
  rules: z.array(z.object({ kind: z.enum(['do', 'dont']), text: text(300), itemId: itemRef.nullable().optional() })).max(20).optional(),
});

// POST draft — a starting point for the guide. Without `ai` it only
// rearranges what the project already holds (brief, palette, fonts, logos,
// the latest direction note) and nothing leaves this server. With `ai` a
// language model also writes the words, under the same consent switch as
// direction notes. Nothing is saved here: the editor shows the draft and
// fills only what's empty.
brandKitRouter.post('/draft', projectAccess('editor'), aiLimiter, async (req, res) => {
  const { ai } = parse(z.object({ ai: z.boolean().optional() }), req.body);
  const draft = await draftFromProject(req.project);
  if (!ai) return res.json(draft);
  assertAiAllowed(req.project);
  await assertCanRunDirection(req.project.user_id);
  const written = await writeBrandDraft({ project: req.project, base: draft.kit });
  await recordUsage(req.project.user_id, 'direction_note');
  res.json({ ...draft, kit: { ...draft.kit, ...written.kit }, model: written.model, drafted: Object.keys(written.kit) });
});

// POST edit — change the guide by asking. The editor sends the guide as it
// stands on screen (it may be a moment ahead of what's saved) with what was
// typed or said, and gets back whole new values for the parts that change.
// Nothing is saved here either: the editor applies them and can undo them.
const editSchema = z.object({
  data: brandKitSchema,
  request: z.string().trim().min(2, 'Say what you’d like to change').max(1500),
  earlier: z.array(z.string().trim().min(1).max(400)).max(4).optional(),
});
brandKitRouter.post('/edit', projectAccess('editor'), aiLimiter, async (req, res) => {
  const { data, request, earlier } = parse(editSchema, req.body);
  assertAiAllowed(req.project);
  await assertCanRunDirection(req.project.user_id);
  const edit = await editBrand({ project: req.project, kit: data, request, earlier });
  await recordUsage(req.project.user_id, 'direction_note');
  res.json(edit);
});

brandKitRouter.get('/', projectAccess('viewer'), async (req, res) => {
  const result = await pool.query('SELECT data, updated_at FROM brand_kits WHERE project_id = $1', [req.project.id]);
  res.json(result.rows[0] || { data: {}, updated_at: null });
});

brandKitRouter.put('/', projectAccess('editor'), async (req, res) => {
  const data = parse(brandKitSchema, req.body?.data);
  const saved = await saveVersioned('brand_kits', req.project.id, JSON.stringify(data), parse(z.object({ base: baseSchema }), { base: req.body.base }).base);
  await touchProject(req.project.id);
  res.json(saved);
});
