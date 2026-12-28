import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { api, newUser, newProject, stop, upload, blockImage, jobs } from './helpers.js';
import { assignRoles, readBrandDraft } from '../src/services/ai/brandDraft.js';
import { readBrandEdit } from '../src/services/ai/brandEdit.js';

after(stop);

async function filledProject() {
  const token = await newUser();
  const project = await newProject(token, 'Tide & Timber');
  await api('PATCH', `/projects/${project.id}`, { token, body: { brief: { summary: 'A mark and labels for a roaster.', audience: 'Ferry commuters', tone: 'Quiet and warm', keywords: ['salt', 'unhurried'] } } });
  const img = await blockImage([{ color: '#12303a', share: 0.4 }, { color: '#f6efe1', share: 0.4 }, { color: '#c4472e', share: 0.2 }]);
  const logo = (await upload(token, project.id, img, 'wordmark.png', { title: 'Wordmark' })).body;
  await upload(token, project.id, img, 'b.png');
  await jobs.idle();
  return { token, project, logo, p: `/projects/${project.id}/brand` };
}

test('a draft from the project uses only what is already there', async () => {
  const { token, logo, p } = await filledProject();
  const { status, body } = await api('POST', `${p}/draft`, { token, body: {} });
  assert.equal(status, 200);
  assert.equal(body.kit.name, 'Tide & Timber');
  assert.equal(body.kit.audience, 'Ferry commuters');
  assert.deepEqual(body.kit.voice.traits.map((v) => v.name), ['salt', 'unhurried']);
  assert.equal(body.kit.logos[0].itemId, logo.id);
  assert.equal(body.kit.colors[0].role, 'primary');
  assert.ok(body.kit.colors.some((c) => c.role === 'neutral'));
  assert.equal(body.kit.story, undefined, 'it does not make up a story');
  assert.equal(body.model, undefined);
  assert.deepEqual((await api('GET', p, { token })).body.data, {}, 'nothing is saved');
  // What it returns is a valid kit as it stands.
  assert.equal((await api('PUT', p, { token, body: { data: body.kit } })).status, 200);
});

test('the written draft needs consent, names its model, and cannot add colours', async () => {
  const { token, project, p } = await filledProject();
  const refused = await api('POST', `${p}/draft`, { token, body: { ai: true } });
  assert.equal(refused.status, 403);
  assert.equal(refused.body.code, 'AI_CONSENT_REQUIRED');
  await api('PATCH', `/projects/${project.id}`, { token, body: { aiEnabled: true } });
  const { status, body } = await api('POST', `${p}/draft`, { token, body: { ai: true } });
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.model, 'mock');
  assert.ok(body.drafted.includes('story'));
  assert.ok(body.kit.colors[0].meaning);
  assert.ok(!body.kit.colors.some((c) => c.hex === '#123abc'), 'invented colours are dropped');
  assert.equal((await api('PUT', p, { token, body: { data: { ...body.kit, drafts: body.drafted } } })).status, 200);

  const link = await api('POST', `/projects/${project.id}/share-links`, { token, body: { includeBrand: true, includeBoard: false } });
  const shared = await api('GET', `/share/${link.body.url.split('/').pop()}`);
  assert.equal(shared.body.brand.drafts, undefined);
});

test('a viewer or a stranger cannot draft', async () => {
  const { p } = await filledProject();
  assert.equal((await api('POST', `${p}/draft`, { token: await newUser(), body: {} })).status, 404);
});

test('the guide settings are validated', async () => {
  const { token, p } = await filledProject();
  const good = { style: 'loud', logoRules: { clearRatio: 0.5, minPx: 24, misuse: ['stretch'] }, typeScale: { base: 16, ratio: 1.25 }, layout: { columns: 12, margin: 5, gutter: 2 }, applications: { show: ['poster'] }, colors: [{ hex: '#112233', share: 60 }] };
  const saved = await api('PUT', p, { token, body: { data: good } });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.data, good);
  for (const bad of [{ style: 'x' }, { logoRules: { clearRatio: 9 } }, { applications: { show: ['billboard'] } }, { typeScale: { base: 1, ratio: 1.2 } }]) {
    assert.equal((await api('PUT', p, { token, body: { data: bad } })).status, 400);
  }
});

test('colour roles: darkest leads, lightest is the ground, most vivid is the accent', () => {
  const roles = Object.fromEntries(assignRoles([{ hex: '#e9d8b9' }, { hex: '#c4472e' }, { hex: '#12303a' }, { hex: '#51693a' }]).map((c) => [c.hex, c.role]));
  assert.deepEqual(roles, { '#12303a': 'primary', '#c4472e': 'accent', '#51693a': 'secondary', '#e9d8b9': 'neutral' });
  assert.deepEqual(assignRoles([]), []);
  assert.equal(readBrandDraft('not json', {}), null);
});

test('the assistant changes only what was asked, needs consent, and saves nothing', async () => {
  const { token, project, logo, p } = await filledProject();
  const data = { name: 'Tide & Timber', tagline: 'Old line', voice: { summary: 'Dry.', weSay: ['Open from six.'] }, logos: [{ itemId: logo.id }] };
  const ask = (request, as = token) => api('POST', `${p}/edit`, { token: as, body: { data, request } });
  assert.equal((await ask('Make it warmer')).body.code, 'AI_CONSENT_REQUIRED');
  await api('PATCH', `/projects/${project.id}`, { token, body: { aiEnabled: true } });
  assert.equal((await ask('Make it warmer', await newUser())).status, 404);
  assert.equal((await ask('')).status, 400);
  const { status, body } = await ask('Make it warmer');
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(Object.keys(body.changes).sort(), ['tagline', 'voice'], 'fields out of its reach and bad values are dropped');
  assert.deepEqual(body.changes.voice.weSay, ['Open from six.'], 'the rest of the voice is kept');
  assert.ok(body.reply);
  assert.deepEqual((await ask('Add my logo')).body.changes, {});
  assert.deepEqual((await api('GET', p, { token })).body.data, {}, 'nothing is saved');
  assert.equal((await api('PUT', p, { token, body: { data: { ...data, ...body.changes } } })).status, 200, 'the result is a valid guide');
});

test('an edit keeps the details the model never saw', () => {
  const kit = {
    colors: [{ hex: '#12303a', name: 'Harbour', role: 'primary', print: 'PMS 303', share: 30 }, { hex: '#f0b90b', name: 'Lamp', role: 'accent', share: 8 }],
    typography: [{ family: 'Fraunces', role: 'display', itemId: 7 }, { family: 'Inter', role: 'body', itemId: 8 }],
    imagery: { description: 'Old', itemIds: [1, 2] },
  };
  const say = (changes) => readBrandEdit(JSON.stringify({ reply: 'Done.', changes }), kit).changes;
  const { colors } = say({ colors: [{ hex: '#12303A', name: 'Harbour' }, { hex: '#b83f27', name: 'Brick' }] });
  assert.equal(colors[0].print, 'PMS 303');
  assert.deepEqual(colors[1], { hex: '#b83f27', name: 'Brick', role: 'accent', share: 8 });
  const { typography } = say({ typography: [{ family: 'Fraunces', usage: 'Big' }, { family: 'Work Sans' }] });
  assert.equal(typography[0].itemId, 7);
  assert.deepEqual(typography[1], { family: 'Work Sans', role: 'body' });
  assert.deepEqual(say({ imagery: { description: 'New' } }).imagery.itemIds, [1, 2]);
  assert.deepEqual(say({ colors: [{ hex: 'red' }] }), {}, 'a colour that isn’t one is dropped');
  assert.deepEqual(say({ imagery: { description: 'Old' } }), {}, 'no change is no change');
  assert.equal(readBrandEdit('sorry, no', kit), null);
});
