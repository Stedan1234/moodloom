import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db/pool.js';

// Tokens are HS256 JWTs carrying the user id and the account's
// token_version at signing time. The algorithm is pinned on verify so a
// token can't downgrade it, and the version is compared against the
// database on every request so "sign out everywhere", a password change or
// a password reset really does kill tokens that are already out there.
export function signToken(user) {
  return jwt.sign({ userId: user.id, tv: user.token_version ?? 0 }, config.jwtSecret, {
    expiresIn: config.tokenTtl,
    algorithm: 'HS256',
  });
}

// The web app keeps its token in a cookie page scripts can't read. The
// browser extension and other API clients send a bearer token instead.
// "__Host-" makes the browser refuse the cookie unless it is Secure and
// belongs to this exact host; plain http on localhost can't use it.
export const SESSION_COOKIE = config.isProd ? '__Host-moodloom' : 'moodloom_session';
const cookieOptions = { httpOnly: true, secure: config.isProd, sameSite: 'lax', path: '/' };

function cookieToken(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === SESSION_COOKIE) return part.slice(at + 1).trim();
  }
  return null;
}

export const isWebClient = (req) => req.get('x-moodloom-client') === 'web';

// Browsers attach cookies to requests other sites cause, so a cookie alone is
// not proof that our own page asked. Anything that changes something must also
// carry a header another site can't add without a CORS preflight (which it
// would fail), and, where the browser names an origin, it must be one of ours.
function ownPageAsked(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (!isWebClient(req)) return false;
  const origin = req.get('origin');
  if (!origin) return true;
  return origin === config.appUrl || origin === config.publicBaseUrl || config.allowedOrigins.includes(origin);
}

/**
 * Hands a signed-in session to whoever asked: a cookie for the web app
 * (which never sees the token itself), a token in the body for anyone else.
 */
export function sendSession(req, res, user, status = 200) {
  const token = signToken(user);
  if (!isWebClient(req)) return res.status(status).json({ token });
  const { exp } = jwt.decode(token);
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: new Date(exp * 1000) });
  res.status(status).json({ ok: true });
}

export function clearSession(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

export async function userFromRequest(req) {
  const header = req.headers.authorization;
  let token = null;
  if (header) {
    if (!header.startsWith('Bearer ')) return { error: 'Missing or malformed Authorization header' };
    token = header.slice('Bearer '.length);
  } else {
    token = cookieToken(req);
    if (!token) return { error: 'Missing or malformed Authorization header' };
    if (!ownPageAsked(req)) return { error: 'This request did not come from the Moodloom app.', status: 403, code: 'CROSS_SITE' };
  }
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return { error: 'Invalid or expired token' };
  }
  // Tokens made for another purpose (confirming an email) are not sessions.
  if (!Number.isInteger(payload.userId) || payload.purpose) return { error: 'Invalid or expired token' };

  const result = await pool.query(
    'SELECT id, email, email_verified_at, plan, promo_until, is_owner, token_version, display_name FROM users WHERE id = $1',
    [payload.userId]
  );
  const user = result.rows[0];
  // Tokens issued before versions existed carry no `tv`; they stay valid
  // until the account's version first moves off zero.
  if (!user || user.token_version !== (payload.tv ?? 0)) return { error: 'Invalid or expired token' };
  return { user };
}

/**
 * Requires a valid session (cookie or bearer token). Attaches req.userId and req.user.
 * Every route that touches someone's data goes through this first.
 */
export async function requireAuth(req, res, next) {
  const { user, error, status = 401, code } = await userFromRequest(req);
  if (!user) return res.status(status).json({ error, ...(code ? { code } : {}) });
  req.userId = user.id;
  req.user = user;
  next();
}
