import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { signToken, requireAuth, sendSession, clearSession, isWebClient, userFromRequest } from '../middleware/auth.js';
import { authLimiter, pairLimiter, resetLimiter } from '../middleware/rateLimit.js';
import { compose, requireMail, sendMail } from '../services/mailer.js';
import { HttpError } from '../lib/errors.js';
import { parse, z, emailSchema, newPasswordSchema } from '../lib/validate.js';

export const authRouter = Router();

// Compared against when a login names an email that has no account, so the
// request takes the same time either way and response timing can't be used
// to discover which emails are registered. (A bcrypt hash of a random
// string nobody knows.)
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), 10);

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * POST /auth/anonymous
 * Creates a brand-new anonymous account and returns its token. This is the
 * zero-friction entry point: opening the app for the first time works
 * without signing up.
 */
authRouter.post('/anonymous', authLimiter, async (req, res) => {
  if (isWebClient(req)) {
    // This browser already holds a working session cookie (its local storage
    // was cleared, say): carry on with that account instead of losing it.
    const { user } = await userFromRequest(req);
    if (user) return sendSession(req, res, user);
  }
  const result = await pool.query('INSERT INTO users DEFAULT VALUES RETURNING id, token_version');
  sendSession(req, res, result.rows[0], 201);
});

/**
 * POST /auth/session
 * Moves a browser that still holds a bearer token (Moodloom 3 kept it in
 * local storage) on to the cookie.
 */
authRouter.post('/session', requireAuth, (req, res) => sendSession(req, res, req.user));

// POST /auth/logout — this browser only; "sign out everywhere" is under /account.
authRouter.post('/logout', (req, res) => {
  clearSession(res);
  res.status(204).send();
});

const VERIFY_TTL = '3d';

// The link carries a signed statement ("this account, this address"), so
// there is nothing to store, and changing the address voids older links.
// Sent in the background: nobody waits on the mail service to get into the app.
function sendVerification(user, email) {
  const token = jwt.sign({ purpose: 'verify-email', uid: user.id, email }, config.jwtSecret, { expiresIn: VERIFY_TTL, algorithm: 'HS256' });
  const message = compose({
    heading: 'Confirm your email',
    lines: ['This address was used to make a Moodloom account. Press the button to confirm it’s yours.'],
    action: { label: 'Confirm my email', url: `${config.appUrl}/verify?token=${token}` },
    after: ['The link works for 3 days. If that wasn’t you, ignore this email.'],
  });
  sendMail({ to: email, subject: 'Confirm your email for Moodloom', ...message }).catch((err) => console.error('Failed to send confirmation email:', err.message));
}

authRouter.post('/resend-verification', requireAuth, resetLimiter, async (req, res) => {
  if (!req.user.email) throw new HttpError(400, 'Save your account with an email first.', 'CLAIM_REQUIRED');
  requireMail();
  if (!req.user.email_verified_at) sendVerification(req.user, req.user.email);
  res.json({ ok: true });
});

authRouter.post('/verify-email', resetLimiter, async (req, res) => {
  const { token } = parse(z.object({ token: z.string({ error: 'token is required' }).min(1).max(2000) }), req.body);
  let claim = null;
  try {
    claim = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    /* handled below */
  }
  const updated =
    claim?.purpose === 'verify-email' &&
    (await pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1 AND email = $2 RETURNING id', [claim.uid, claim.email]));
  if (!updated || updated.rows.length === 0) {
    throw new HttpError(400, 'This link is invalid or has expired. Send a new one from your account page.', 'BAD_VERIFY_TOKEN');
  }
  res.json({ ok: true });
});


/**
 * POST /auth/claim
 * Attaches an email + password to the CURRENT anonymous account so it can be
 * recovered from another browser or device.
 */
authRouter.post('/claim', requireAuth, authLimiter, async (req, res) => {
  const { email, password } = parse(z.object({ email: emailSchema, password: newPasswordSchema }), req.body);
  if (req.user.email) throw new HttpError(409, 'This account already has an email on file.', 'ALREADY_CLAIMED');

  const passwordHash = await bcrypt.hash(password, 10);
  try {
    await pool.query('UPDATE users SET email = $1, password_hash = $2 WHERE id = $3', [email, passwordHash, req.userId]);
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists', 'EMAIL_TAKEN');
    throw err;
  }
  sendVerification(req.user, email);
  res.json({ ok: true, email });
});

/**
 * POST /auth/signup
 * Makes an account with an email and password. Someone who has already been
 * trying Moodloom in this browser keeps what they made: it becomes theirs.
 */
authRouter.post('/signup', authLimiter, async (req, res) => {
  const { email, password } = parse(z.object({ email: emailSchema, password: newPasswordSchema }), req.body);
  const { user: current } = isWebClient(req) ? await userFromRequest(req) : {};
  const passwordHash = await bcrypt.hash(password, 10);
  let user;
  try {
    if (current && !current.email) {
      const claimed = await pool.query(
        'UPDATE users SET email = $1, password_hash = $2 WHERE id = $3 AND email IS NULL RETURNING id, token_version',
        [email, passwordHash, current.id]
      );
      user = claimed.rows[0];
    }
    if (!user) {
      const made = await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, token_version', [email, passwordHash]);
      user = made.rows[0];
    }
  } catch (err) {
    if (err.code === '23505') throw new HttpError(409, 'There’s already an account with this email. Log in instead.', 'EMAIL_TAKEN');
    throw err;
  }
  sendVerification(user, email);
  sendSession(req, res, user, 201);
});

/**
 * POST /auth/login
 * Signs in to an account that has been claimed with email + password.
 */
authRouter.post('/login', authLimiter, async (req, res) => {
  const { email, password } = parse(
    z.object({ email: emailSchema, password: z.string({ error: 'password is required' }).min(1, 'password is required').max(1000) }),
    req.body
  );
  const result = await pool.query('SELECT id, password_hash, token_version FROM users WHERE email = $1', [email]);
  const user = result.rows[0];
  const valid = await bcrypt.compare(password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !valid) {
    throw new HttpError(401, 'Invalid email or password', 'BAD_CREDENTIALS');
  }
  sendSession(req, res, user);
});

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * POST /auth/forgot-password
 * Emails a single-use reset link. Always answers the same way whether or not
 * the email has an account.
 */
authRouter.post('/forgot-password', resetLimiter, async (req, res) => {
  const { email } = parse(z.object({ email: emailSchema }), req.body);

  requireMail();

  const result = await pool.query(
    `SELECT id, EXISTS (SELECT 1 FROM password_reset_tokens t WHERE t.user_id = users.id AND t.used_at IS NULL AND t.created_at > now() - interval '1 minute') AS just_sent
     FROM users WHERE email = $1 AND password_hash IS NOT NULL`,
    [email]
  );
  const user = result.rows[0];
  // Pressed twice in a minute: the first link is on its way and still works.
  if (user && !user.just_sent) {
    const token = crypto.randomBytes(32).toString('hex');
    await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.id]);
    await pool.query(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [user.id, hashToken(token), new Date(Date.now() + RESET_TTL_MS)]
    );
    const message = compose({
      heading: 'Choose a new password',
      lines: ['Someone asked to reset the password for this Moodloom account. If it was you, press the button.'],
      action: { label: 'Choose a new password', url: `${config.appUrl}/reset?token=${token}` },
      after: ['The link works once and lasts an hour. If that wasn’t you, ignore this email and your password stays the same.'],
    });
    // Not waited for, and failures only logged: either would tell the person
    // asking that this address has an account.
    sendMail({ to: email, subject: 'Reset your Moodloom password', ...message }).catch(async (err) => {
      console.error('Failed to send reset email:', err.message);
      // Nothing arrived, so asking again shouldn't have to wait.
      await pool.query('DELETE FROM password_reset_tokens WHERE token_hash = $1', [hashToken(token)]).catch(() => {});
    });
  }
  res.json({ ok: true, message: 'If an account exists for that email, a reset link is on its way.' });
});

/**
 * POST /auth/reset-password
 * Redeems a reset token and sets a new password. The token is consumed
 * atomically so it can't be used twice, and every session the account had
 * is signed out.
 */
authRouter.post('/reset-password', resetLimiter, async (req, res) => {
  const { token, password } = parse(
    z.object({ token: z.string({ error: 'token is required' }).min(1).max(200), password: newPasswordSchema }),
    req.body
  );
  const consumed = await pool.query(
    `UPDATE password_reset_tokens SET used_at = now()
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token)]
  );
  if (consumed.rows.length === 0) {
    throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.', 'BAD_RESET_TOKEN');
  }
  const userId = consumed.rows[0].user_id;
  const passwordHash = await bcrypt.hash(password, 10);
  const updated = await pool.query(
    'UPDATE users SET password_hash = $1, token_version = token_version + 1, email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $2 RETURNING id, token_version',
    [passwordHash, userId]
  );
  await pool.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
  sendSession(req, res, updated.rows[0]);
});

// Unambiguous alphabet (no 0/O, 1/I/L) so a code can be read aloud or typed
// without second-guessing a character.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;
const CODE_TTL_MS = 5 * 60 * 1000;

function generateCode() {
  let code = '';
  // randomInt is uniform; taking bytes modulo the alphabet size would favour
  // the first few characters slightly.
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return code;
}

/**
 * POST /auth/pairing-code
 * Called by the signed-in web app: a short-lived, one-time code the browser
 * extension redeems to join this same account.
 */
authRouter.post('/pairing-code', requireAuth, authLimiter, async (req, res) => {
  await pool.query('DELETE FROM pairing_codes WHERE user_id = $1 OR expires_at < now()', [req.userId]);
  const code = generateCode();
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  await pool.query('INSERT INTO pairing_codes (code, user_id, expires_at) VALUES ($1, $2, $3)', [code, req.userId, expiresAt]);
  res.status(201).json({ code, expiresAt: expiresAt.toISOString() });
});

/**
 * POST /auth/pair
 * Called by the extension (no token yet) to redeem a pairing code. One use:
 * the code is deleted the moment it is redeemed.
 */
authRouter.post('/pair', pairLimiter, async (req, res) => {
  const { code } = parse(z.object({ code: z.string({ error: 'code is required' }).trim().min(1, 'code is required').max(32) }), req.body);
  const result = await pool.query(
    'DELETE FROM pairing_codes WHERE code = $1 AND expires_at > now() RETURNING user_id',
    [code.toUpperCase()]
  );
  if (result.rows.length === 0) {
    throw new HttpError(400, 'That code is invalid or has expired. Generate a new one from the web app.', 'BAD_PAIRING_CODE');
  }
  const user = await pool.query('SELECT id, token_version FROM users WHERE id = $1', [result.rows[0].user_id]);
  res.json({ token: signToken(user.rows[0]) });
});
