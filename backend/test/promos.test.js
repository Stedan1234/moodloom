process.env.TEST_ENFORCE_PLAN_LIMITS = 'true';
const { test, after } = await import('node:test');
const { default: assert } = await import('node:assert/strict');
const { api, claimedUser, newUser, newProject, stop, pool } = await import('./helpers.js');
const { syncOwners } = await import('../src/services/promos.js');
await pool.query('TRUNCATE promo_codes CASCADE');
after(stop);

const owner = await claimedUser();
await syncOwners([owner.email]);
const asOwner = (method, url, body) => api(method, `/owner${url}`, { token: owner.token, body });
const account = async (u) => (await api('GET', '/account', { token: u.token })).body;
const months = (until) => (new Date(until) - Date.now()) / (30.4 * 864e5);
const use = (u, code) => api('POST', '/account/promo', { token: u.token, body: { code } });

test('the owner page is there for the owner and nobody else', async () => {
  const other = await claimedUser();
  for (const [m, u] of [['GET', '/owner'], ['POST', '/owner/grants'], ['POST', '/owner/codes'], ['POST', '/owner/backup'], ['DELETE', '/owner/grants/1'], ['PATCH', '/owner/codes/1']]) {
    assert.equal((await api(m, u, { token: other.token, body: m === 'GET' ? undefined : { email: other.email, months: 12 } })).status, 404);
  }
  assert.equal((await api('GET', '/owner')).status, 401);
  assert.equal((await account(other)).isOwner, false);
  const me = await account(owner);
  assert.equal(me.isOwner, true);
  assert.equal(me.plan, 'pro');
  assert.equal((await asOwner('GET', '')).status, 200);
  // Taken off the list, taken off the page.
  await syncOwners([]);
  assert.equal((await asOwner('GET', '')).status, 404);
  await syncOwners([owner.email]);
});

test('free time lifts the limits, runs out by itself, and deletes nothing', async () => {
  const u = await claimedUser();
  assert.equal((await asOwner('POST', '/grants', { email: 'nobody@example.com', months: 3 })).status, 404);
  assert.equal((await asOwner('POST', '/grants', { email: u.email.toUpperCase(), months: 3 })).status, 201);
  assert.equal((await account(u)).plan, 'promo');
  assert.ok(Math.abs(months((await account(u)).promoUntil) - 3) < 0.15);
  for (let i = 0; i < 5; i++) await newProject(u.token, `P${i}`);
  await pool.query("UPDATE users SET promo_until = now() - interval '1 minute' WHERE email = $1", [u.email]);
  assert.equal((await account(u)).plan, 'free');
  assert.equal((await api('GET', '/projects', { token: u.token })).body.length, 5);
  assert.equal((await api('POST', '/projects', { token: u.token, body: { name: 'no' } })).status, 402);
});

test('a gift can have no end date, and can be stopped', async () => {
  const u = await claimedUser();
  await asOwner('POST', '/grants', { email: u.email, months: null });
  assert.equal((await account(u)).plan, 'pro');
  const row = (await asOwner('GET', '')).body.people.find((p) => p.email === u.email);
  assert.equal((await asOwner('DELETE', `/grants/${row.id}`)).status, 204);
  assert.equal((await account(u)).plan, 'free');
});

test('codes: once each, only as many as allowed, and off when switched off', async () => {
  assert.equal((await asOwner('POST', '/codes', { code: 'founders 26', months: 3, maxUses: 2 })).status, 201);
  assert.equal((await asOwner('POST', '/codes', { code: 'FOUNDERS26', months: 3, maxUses: 2 })).status, 409);
  assert.equal((await asOwner('POST', '/codes', { code: 'LATE', months: 3, maxUses: 2, lastDay: '2020-01-01' })).status, 400);
  assert.equal((await use({ token: await newUser() }, 'FOUNDERS26')).body.code, 'ACCOUNT_REQUIRED');

  const people = [await claimedUser(), await claimedUser(), await claimedUser(), await claimedUser()];
  assert.equal((await use(people[0], 'nope')).status, 404);
  assert.equal((await use(people[0], ' founders26 ')).status, 200);
  assert.equal((await use(people[0], 'FOUNDERS26')).body.code, 'CODE_USED');
  // One place left, three people at once.
  const rush = await Promise.all(people.slice(1).map((p) => use(p, 'FOUNDERS26')));
  assert.deepEqual(rush.map((r) => r.status).sort(), [200, 410, 410]);

  await asOwner('POST', '/codes', { code: 'MORE', months: 1, maxUses: 50 });
  await use(people[0], 'MORE');
  assert.ok(Math.abs(months((await account(people[0])).promoUntil) - 4) < 0.2, 'time adds up');
  const code = (await asOwner('GET', '')).body.codes.find((c) => c.code === 'MORE');
  assert.equal(code.uses, 1);
  await asOwner('PATCH', `/codes/${code.id}`, { active: false });
  assert.equal((await use(people[1], 'MORE')).body.code, 'CODE_OVER');
  assert.equal((await use(owner, 'FOUNDERS26')).body.code, 'NOT_NEEDED');
});
