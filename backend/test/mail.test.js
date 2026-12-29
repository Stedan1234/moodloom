import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { api, claimedUser, newUser, stop, pool } from './helpers.js';
import { compose, outbox, requireMail, sendWithResend } from '../src/services/mailer.js';
import { syncOwners } from '../src/services/promos.js';

after(stop);

const message = { from: 'Moodloom <hello@mail.example.com>', to: 'a@example.com', subject: 'Hi', text: 'Hello', html: '<p>Hello</p>' };
// Stands in for Resend: gives each answer in turn and keeps what it was sent.
function resend(...answers) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    const a = answers.shift();
    if (a instanceof Error) throw a;
    return new Response(JSON.stringify(a.body || {}), { status: a.status });
  };
  return { calls, send: () => sendWithResend(message, { key: 're_test', fetchImpl, pause: 1 }) };
}

test('a message goes to Resend with the key, the sender and both versions', async () => {
  const r = resend({ status: 200, body: { id: 'x' } });
  await r.send();
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].url, 'https://api.resend.com/emails');
  assert.equal(r.calls[0].headers.authorization, 'Bearer re_test');
  assert.deepEqual(r.calls[0].body, { ...message, to: ['a@example.com'] });
});

test('a busy service or a dropped line gets one more try, with the same id', async () => {
  for (const first of [{ status: 429 }, { status: 503 }, new Error('reset')]) {
    const r = resend(first, { status: 200 });
    await r.send();
    assert.equal(r.calls.length, 2);
    assert.equal(r.calls[0].headers['idempotency-key'], r.calls[1].headers['idempotency-key']);
  }
  const down = resend({ status: 500 }, { status: 500 });
  await assert.rejects(down.send(), /500/);
  assert.equal(down.calls.length, 2);
});

test('a refusal is not retried, gives the reason, and never the key', async () => {
  const r = resend({ status: 403, body: { message: 'The domain is not verified.' } });
  await assert.rejects(r.send(), (err) => /domain is not verified/.test(err.message) && !err.message.includes('re_test'));
  assert.equal(r.calls.length, 1);
});

test('the page version escapes what goes into it', () => {
  const { html, text } = compose({ heading: '<b>Hi</b>', lines: ['a & b'], action: { label: 'Go', url: 'https://x.test/?a=1&b="2"' } });
  assert.ok(html.includes('&lt;b&gt;Hi') && html.includes('a &amp; b') && html.includes('a=1&amp;b=&quot;2&quot;'));
  assert.ok(text.includes('https://x.test/?a=1&b="2"'));
});

test('with no email service, asking for a link says so', () => {
  assert.throws(() => requireMail(false), (err) => err.status === 503 && err.code === 'MAIL_OFF');
  assert.doesNotThrow(() => requireMail(true));
});

test('asking twice in a minute sends one link, and it still works', async () => {
  const user = await claimedUser();
  outbox.length = 0;
  const ask = () => api('POST', '/auth/forgot-password', { body: { email: user.email } });
  const [one, two] = [await ask(), await ask()];
  assert.deepEqual(one.body, two.body);
  assert.equal(outbox.length, 1);
  const url = `http://app.test/reset?token=${/reset\?token=([a-f0-9]+)/.exec(outbox[0].text)[1]}`;
  assert.ok(outbox[0].html.includes(url), 'the button goes to the same place');
  await pool.query("UPDATE password_reset_tokens SET created_at = now() - interval '2 minutes'");
  await ask();
  assert.equal(outbox.length, 2, 'later, a new one');
  const token = /reset\?token=([a-f0-9]+)/.exec(outbox[1].text)[1];
  assert.equal((await api('POST', '/auth/reset-password', { body: { token, password: 'brand new password' } })).status, 200);
});

test('the owner can send a test to themselves, and nobody else can', async () => {
  const owner = await claimedUser();
  await syncOwners([owner.email]);
  outbox.length = 0;
  assert.equal((await api('POST', '/owner/test-email', { token: await newUser() })).status, 404);
  const sent = await api('POST', '/owner/test-email', { token: owner.token });
  assert.equal(sent.status, 200);
  assert.deepEqual(outbox.map((m) => m.to), [owner.email]);
});

test('a key without a sender stops the server from starting, and says why', () => {
  const run = spawnSync(process.execPath, ['-e', "import('./src/config.js')"], { env: { ...process.env, RESEND_API_KEY: 're_x', MAIL_FROM: '' }, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /MAIL_FROM/);
});
