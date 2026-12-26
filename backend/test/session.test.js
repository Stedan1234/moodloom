import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { api, claimedUser, newUser, newProject, stop, upload, blockImage, pool } from './helpers.js';
import { publicUrl, verifyUrl } from '../src/lib/storage.js';
import { config } from '../src/config.js';

after(stop);

const WEB = { 'x-moodloom-client': 'web' };
const cookieFrom = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
async function webSession() {
  const res = await api('POST', '/auth/anonymous', { headers: WEB });
  return { res, cookie: cookieFrom(res) };
}

test('the web app gets an httpOnly cookie and never sees the token', async () => {
  const { res, cookie } = await webSession();
  assert.equal(res.status, 201);
  assert.equal(res.body.token, undefined);
  const header = res.headers.get('set-cookie');
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Path=\//);
  assert.equal((await api('GET', '/account', { headers: { cookie } })).status, 200);
  const made = await api('POST', '/projects', { headers: { ...WEB, cookie }, body: { name: 'By cookie' } });
  assert.equal(made.status, 201);
});

test('a cookie alone cannot change anything: other sites are refused', async () => {
  const { cookie } = await webSession();
  const noHeader = await api('POST', '/projects', { headers: { cookie }, body: { name: 'Forged' } });
  assert.equal(noHeader.status, 403);
  assert.equal(noHeader.body.code, 'CROSS_SITE');
  const evil = await api('POST', '/projects', { headers: { ...WEB, cookie, origin: 'https://evil.example' }, body: { name: 'Forged' } });
  assert.equal(evil.status, 403);
  // An extension origin passes CORS but may only use its own bearer token.
  const ext = await api('POST', '/projects', { headers: { ...WEB, cookie, origin: 'chrome-extension://abcdefghijklmnop' }, body: { name: 'Forged' } });
  assert.equal(ext.status, 403);
  const own = await api('POST', '/projects', { headers: { ...WEB, cookie, origin: 'http://app.test' }, body: { name: 'Real' } });
  assert.equal(own.status, 201);
  assert.equal(own.headers.get('access-control-allow-credentials'), null);
});

test('a browser with a working cookie keeps its account; an old token can be traded in', async () => {
  const { cookie } = await webSession();
  await api('POST', '/projects', { headers: { ...WEB, cookie }, body: { name: 'Keep me' } });
  const again = await api('POST', '/auth/anonymous', { headers: { ...WEB, cookie } });
  const list = await api('GET', '/projects', { headers: { cookie: cookieFrom(again) } });
  assert.equal(list.body.length, 1);

  const token = await newUser();
  await newProject(token, 'From version 3');
  const traded = await api('POST', '/auth/session', { token, headers: WEB });
  assert.equal(traded.body.token, undefined);
  assert.equal((await api('GET', '/projects', { headers: { cookie: cookieFrom(traded) } })).body[0].name, 'From version 3');
});

test('logging out clears the cookie; signing out everywhere kills copies of it', async () => {
  const { email, password } = await claimedUser();
  const first = cookieFrom(await api('POST', '/auth/login', { headers: WEB, body: { email, password } }));
  const second = cookieFrom(await api('POST', '/auth/login', { headers: WEB, body: { email, password } }));
  const all = await api('POST', '/account/logout-all', { headers: { ...WEB, cookie: first } });
  assert.equal((await api('GET', '/account', { headers: { cookie: second } })).status, 401);
  assert.equal((await api('GET', '/account', { headers: { cookie: cookieFrom(all) } })).status, 200);
  const out = await api('POST', '/auth/logout', { headers: WEB });
  assert.equal(out.status, 204);
  assert.match(out.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/);
});

test('file links are signed: no signature, a changed one or an expired one is a 404', async () => {
  const token = await newUser();
  const project = await newProject(token);
  const { body: item } = await upload(token, project.id, await blockImage([{ color: '#336699', share: 1 }]), 'a.png');
  const url = new URL(item.source_url);
  const good = await api('GET', url.pathname + url.search, { raw: true });
  assert.equal(good.status, 200);
  assert.match(good.headers.get('cache-control'), /private/);
  assert.equal((await api('GET', url.pathname)).status, 404);
  const s = url.searchParams.get('s');
  assert.equal((await api('GET', `${url.pathname}?e=${Number(url.searchParams.get('e')) + 60}&s=${s}`)).status, 404);
  assert.equal((await api('GET', `${url.pathname}?e=${url.searchParams.get('e')}&s=${s.slice(1)}A`)).status, 404);
  // Signed for one file, tried on another.
  const { body: other } = await upload(token, project.id, await blockImage([{ color: '#993366', share: 1 }]), 'b.png');
  assert.equal((await api('GET', new URL(other.source_url).pathname + url.search)).status, 404);

  const key = url.pathname.split('/').pop();
  const parsed = new URL(publicUrl(key));
  const day = 24 * 60 * 60 * 1000;
  assert.equal(verifyUrl(key, parsed.searchParams.get('e'), parsed.searchParams.get('s'), Date.now() + day + 1000), false);
  assert.equal(verifyUrl(key, parsed.searchParams.get('e'), parsed.searchParams.get('s'), Date.now() + day / 2 - 1000), true);
});

test('an email is confirmed by its link, and that link is not a login', async () => {
  const { token, email } = await claimedUser();
  assert.equal((await api('GET', '/account', { token })).body.emailVerified, false);
  const { id } = (await pool.query('SELECT id FROM users WHERE email = $1', [email])).rows[0];
  const sign = (claims, expiresIn = '1h') => jwt.sign({ purpose: 'verify-email', uid: id, email, ...claims }, config.jwtSecret, { expiresIn });
  assert.equal((await api('GET', '/projects', { token: sign({ userId: id, tv: 0 }) })).status, 401);
  assert.equal((await api('POST', '/auth/verify-email', { body: { token: 'nonsense' } })).status, 400);
  assert.equal((await api('POST', '/auth/verify-email', { body: { token: sign({}, -10) } })).status, 400);
  assert.equal((await api('POST', '/auth/verify-email', { body: { token: sign({ email: 'other@example.com' }) } })).status, 400);
  assert.equal((await api('POST', '/auth/verify-email', { body: { token } })).status, 400, 'a session token does not confirm an email');
  assert.equal((await api('POST', '/auth/verify-email', { body: { token: sign({}) } })).status, 200);
  assert.equal((await api('GET', '/account', { token })).body.emailVerified, true);
});

test('signing up makes an account, or keeps what was started without one', async () => {
  const password = 'a good password';
  const fresh = await api('POST', '/auth/signup', { headers: WEB, body: { email: `fresh-${Date.now()}@example.com`, password } });
  assert.equal(fresh.status, 201);
  assert.equal(fresh.body.token, undefined);
  assert.equal((await api('GET', '/account', { headers: { cookie: cookieFrom(fresh) } })).body.claimed, true);

  const { cookie } = await webSession();
  await api('POST', '/projects', { headers: { ...WEB, cookie }, body: { name: 'Started as a guest' } });
  const email = `guest-${Date.now()}@example.com`;
  assert.equal((await api('POST', '/auth/signup', { headers: { ...WEB, cookie }, body: { email, password } })).status, 201);
  const login = await api('POST', '/auth/login', { headers: WEB, body: { email, password } });
  assert.equal((await api('GET', '/projects', { headers: { cookie: cookieFrom(login) } })).body[0].name, 'Started as a guest');

  // Signing up again from a browser that has an account leaves that one alone.
  const second = await api('POST', '/auth/signup', { headers: { ...WEB, cookie: cookieFrom(login) }, body: { email: `second-${Date.now()}@example.com`, password } });
  assert.equal(second.status, 201);
  assert.equal((await api('GET', '/projects', { headers: { cookie: cookieFrom(second) } })).body.length, 0);

  const taken = await api('POST', '/auth/signup', { headers: WEB, body: { email: email.toUpperCase(), password } });
  assert.equal(taken.status, 409);
  assert.equal(taken.headers.get('set-cookie'), null);
  assert.equal((await api('POST', '/auth/signup', { headers: WEB, body: { email: 'x@example.com', password: 'short' } })).status, 400);
  // Another site can't attach an email to the guest whose browser it is.
  const guest = await webSession();
  await api('POST', '/auth/signup', { headers: { ...WEB, cookie: guest.cookie, origin: 'https://evil.example' }, body: { email: `evil-${Date.now()}@example.com`, password } });
  assert.equal((await api('GET', '/account', { headers: { cookie: guest.cookie } })).body.claimed, false);
});
