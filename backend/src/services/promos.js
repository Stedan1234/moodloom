// Free time on the paid plan: given to one person by the owner, or claimed
// with a code. Either way it ends by itself, and nothing anyone made is
// touched when it does; they just can't add more than the free plan holds.
import { pool, withTransaction } from '../db/pool.js';
import { config } from '../config.js';
import { HttpError } from '../lib/errors.js';

// Accounts named in OWNER_EMAILS, and nobody else, are owners. Runs at start.
export async function syncOwners(emails = config.ownerEmails) {
  await pool.query(
    'UPDATE users SET is_owner = (email = ANY($1)) WHERE email IS NOT NULL AND is_owner IS DISTINCT FROM (email = ANY($1))',
    [emails]
  );
  const found = await pool.query('SELECT COUNT(*)::int AS n FROM users WHERE is_owner');
  console.log(`  Owner accounts: ${found.rows[0].n} of ${emails.length} named.`);
}

export const normalizeCode = (code) => String(code).trim().toUpperCase().replace(/\s+/g, '');

// More time goes on the end of what's left, not over it.
const EXTEND = `UPDATE users SET promo_until = GREATEST(now(), COALESCE(promo_until, now())) + make_interval(months => $2)
  WHERE id = $1 RETURNING promo_until`;

export async function redeem(userId, given) {
  return withTransaction(async (client) => {
    // Locked, so the last place on a code can't go to two people at once.
    const found = await client.query('SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE', [normalizeCode(given)]);
    const code = found.rows[0];
    if (!code) throw new HttpError(404, 'We don’t know that code. Check the spelling.', 'NO_CODE');
    if (!code.active || (code.expires_at && code.expires_at < new Date())) throw new HttpError(410, 'That code has finished.', 'CODE_OVER');
    const taken = await client.query('INSERT INTO promo_redemptions (code_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [code.id, userId]);
    if (taken.rowCount === 0) throw new HttpError(409, 'You’ve already used that code.', 'CODE_USED');
    if (code.uses >= code.max_uses) throw new HttpError(410, 'That code has been used as many times as it can be.', 'CODE_FULL');
    await client.query('UPDATE promo_codes SET uses = uses + 1 WHERE id = $1', [code.id]);
    return (await client.query(EXTEND, [userId, code.months])).rows[0].promo_until;
  });
}

/** months: a number, or null for "no end date". */
export async function grant(email, months) {
  const found = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (!found.rows[0]) throw new HttpError(404, 'Nobody has signed up with that email yet. Ask them to sign up first.', 'NO_ACCOUNT');
  const { id } = found.rows[0];
  if (months === null) await pool.query("UPDATE users SET plan = 'pro' WHERE id = $1", [id]);
  else await pool.query(EXTEND, [id, months]);
}

export async function endGrant(userId) {
  await pool.query("UPDATE users SET plan = 'free', promo_until = NULL WHERE id = $1 AND NOT is_owner", [userId]);
}
