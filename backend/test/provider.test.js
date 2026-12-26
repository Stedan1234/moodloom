// What Moodloom sends to the AI provider and how it copes with each kind of
// answer, against a stand-in server. No key and no network needed.
import http from 'node:http';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

let answer;
let asked;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    asked = { url: req.url, headers: req.headers, body: JSON.parse(body) };
    res.writeHead(answer.status || 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(answer.body));
  });
});
const message = (over) => ({
  id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-test', stop_reason: 'end_turn', stop_sequence: null,
  content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: '{"ok":true}' }],
  usage: { input_tokens: 10, output_tokens: 5 }, ...over,
});

let provider;
const request = { system: 'Be plain.', prompt: 'Go.', images: [{ label: 'Reference id 4:', mediaType: 'image/jpeg', base64: 'aGk=' }] };

before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  Object.assign(process.env, {
    NODE_ENV: 'test', JWT_SECRET: 'provider-test-secret-provider-test-secret', AI_LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'test-key',
    DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://unused', ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.address().port}`,
  });
  ({ anthropicProvider: provider } = await import('../src/services/ai/providers/anthropic.js'));
});
after(() => server.close());

test('sends images before the instruction, with room to think', async () => {
  answer = { body: message() };
  const reply = await provider.complete(request);
  assert.equal(asked.url, '/v1/messages');
  assert.equal(asked.headers.authorization, 'Bearer test-key');
  assert.deepEqual(asked.body.messages[0].content.map((b) => b.type), ['text', 'image', 'text']);
  assert.equal(asked.body.system, 'Be plain.');
  assert.ok(asked.body.max_tokens >= 16000);
  assert.deepEqual(asked.body.output_config, { effort: 'medium' });
  for (const refused of ['temperature', 'top_p', 'top_k', 'thinking']) assert.ok(!(refused in asked.body));
  assert.equal(reply.text, '{"ok":true}');
  assert.equal(reply.model, 'claude-test');
});

const cases = [
  ['a reply cut short', { body: message({ stop_reason: 'max_tokens' }) }, 502, 'AI_BAD_REPLY'],
  ['a refusal', { body: message({ stop_reason: 'refusal', content: [] }) }, 422, 'AI_DECLINED'],
  ['a rejected key', { status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'secret detail' } } }, 502, 'AI_KEY_REJECTED'],
  ['a busy service', { status: 529, body: { type: 'error', error: { type: 'overloaded_error', message: 'secret detail' } } }, 503, 'AI_UNAVAILABLE'],
  ['a bad request', { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'secret detail' } } }, 502, 'AI_UNAVAILABLE'],
];
for (const [name, given, status, code] of cases) {
  test(`explains ${name}`, async () => {
    answer = given;
    await assert.rejects(provider.complete(request), (err) => {
      assert.equal(err.status, status);
      assert.equal(err.code, code);
      assert.ok(!err.message.includes('secret detail'));
      return true;
    });
  });
}
