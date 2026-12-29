// The owner's own page: who has signed up, who has free time, promo codes and
// backups. Counts only. It never shows what anyone has put in their projects.
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../lib/errors.js';
import { parse, z, emailSchema, idParam } from '../lib/validate.js';
import { PLANS, planOf } from '../services/plans.js';
import { endGrant, grant, normalizeCode } from '../services/promos.js';
import { compose, mailOn, sendMail } from '../services/mailer.js';
import { resetLimiter } from '../middleware/rateLimit.js';
import { lastRuns, runBackup } from '../services/backup.js';

export const ownerRouter = Router();
ownerRouter.use(requireAuth, (req, res, next) => {
  // The same answer as an address that doesn't exist.
  if (!req.user.is_owner) return res.status(404).json({ error: 'Not found' });
  next();
});

const months = z.number().int().min(1).max(12);

ownerRouter.get('/', async (req, res) => {
  const [people, visitors, codes, ai, runs] = await Promise.all([
    pool.query(
      `SELECT u.id, u.email, u.created_at, u.plan, u.promo_until, u.is_owner,
         (SELECT COUNT(*)::int FROM projects p WHERE p.user_id = u.id) AS projects,
         (SELECT COUNT(*)::int FROM usage_events e WHERE e.user_id = u.id AND e.kind = 'direction_note' AND e.created_at >= date_trunc('month', now())) AS ai
       FROM users u WHERE u.email IS NOT NULL ORDER BY u.id DESC LIMIT 500`
    ),
    pool.query('SELECT COUNT(*)::int AS n FROM users WHERE email IS NULL'),
    pool.query('SELECT id, code, months, max_uses, uses, expires_at, active FROM promo_codes ORDER BY id DESC'),
    pool.query("SELECT COUNT(*)::int AS n FROM usage_events WHERE kind = 'direction_note' AND created_at >= date_trunc('month', now())"),
    lastRuns(),
  ]);
  res.json({
    people: people.rows.map((u) => {
      const plan = planOf(u);
      return {
        id: u.id,
        email: u.email,
        joined: u.created_at,
        projects: u.projects,
        ai: u.ai,
        plan,
        planLabel: u.is_owner ? 'Owner' : PLANS[plan].label,
        until: plan === 'promo' ? u.promo_until : null,
        isOwner: u.is_owner,
      };
    }),
    withoutAccount: visitors.rows[0].n,
    codes: codes.rows,
    ai: { used: ai.rows[0].n, limit: config.ai.monthlyRuns },
    backup: { on: Boolean(config.backup), ...runs },
    mail: { on: mailOn },
  });
});

ownerRouter.post('/grants', async (req, res) => {
  const body = parse(z.object({ email: emailSchema, months: months.nullable() }), req.body);
  await grant(body.email, body.months);
  res.status(201).json({ ok: true });
});

ownerRouter.delete('/grants/:id', async (req, res) => {
  const id = idParam(req.params.id);
  if (!id) throw new HttpError(404, 'Not found');
  await endGrant(id);
  res.status(204).send();
});

ownerRouter.post('/codes', async (req, res) => {
  const body = parse(
    z.object({
      code: z.string().transform(normalizeCode).pipe(z.string().regex(/^[A-Z0-9-]{4,30}$/, 'Use 4 to 30 letters, numbers or dashes')),
      months,
      maxUses: z.number().int().min(1).max(10000),
      lastDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a day').nullable().optional(),
    }),
    req.body
  );
  // Good until the end of the last day.
  const ends = body.lastDay ? new Date(`${body.lastDay}T23:59:59Z`) : null;
  if (ends && (Number.isNaN(ends.getTime()) || ends < new Date())) throw new HttpError(400, 'Pick a last day that hasn’t passed.', 'VALIDATION');
  const made = await pool.query(
    'INSERT INTO promo_codes (code, months, max_uses, expires_at) VALUES ($1, $2, $3, $4) ON CONFLICT (code) DO NOTHING RETURNING id',
    [body.code, body.months, body.maxUses, ends]
  );
  if (made.rowCount === 0) throw new HttpError(409, 'There’s already a code with that name.', 'CODE_EXISTS');
  res.status(201).json({ id: made.rows[0].id });
});

ownerRouter.patch('/codes/:id', async (req, res) => {
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  const id = idParam(req.params.id);
  const done = id && (await pool.query('UPDATE promo_codes SET active = $1 WHERE id = $2', [active, id]));
  if (!done || done.rowCount === 0) throw new HttpError(404, 'Not found');
  res.json({ ok: true });
});

ownerRouter.post('/backup', async (req, res) => {
  if (!config.backup) throw new HttpError(400, 'No backup storage is set up on this server.', 'NO_BACKUP');
  // Copying can outlast a request, so answer now; the page asks how it went.
  runBackup().catch(() => {});
  res.status(202).json({ ok: true });
});

// Sends the owner a message and waits, so a wrong key or an unverified domain
// shows up here instead of when someone is locked out.
ownerRouter.post('/test-email', resetLimiter, async (req, res) => {
  if (!mailOn && !config.isTest) throw new HttpError(400, 'No email service is set up on this server.', 'MAIL_OFF');
  try {
    await sendMail({
      to: req.user.email,
      subject: 'Moodloom can send emails',
      ...compose({ heading: 'It works', lines: ['This is the test you asked for from the owner page. Password resets will arrive the same way.'] }),
    });
  } catch (err) {
    throw new HttpError(502, err.message, 'MAIL_FAILED');
  }
  res.json({ ok: true, to: req.user.email });
});
