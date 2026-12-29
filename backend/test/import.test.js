// Bringing a project in from a ZIP: everything that goes out comes back, with
// ids that point at the new copies, and nothing hostile gets through.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { ZipArchive } from 'archiver';
import { api, pool, jobs, stop, newUser, newProject, blockImage, upload, uploadsDir } from './helpers.js';

after(stop);

async function zipOf(files) {
  const archive = new ZipArchive();
  const out = archive.pipe(new PassThrough());
  const whole = buffer(out);
  for (const [name, content] of Object.entries(files)) archive.append(typeof content === 'object' && !Buffer.isBuffer(content) ? JSON.stringify(content) : content, { name });
  await archive.finalize();
  return whole;
}
function bringIn(token, zip) {
  const form = new FormData();
  form.append('file', new Blob([zip]), 'project.zip');
  return api('POST', '/projects/import', { token, body: form });
}
const stored = () => fs.readdirSync(uploadsDir).filter((f) => !f.startsWith('.')).length;
const incoming = () => fs.readdirSync(`${uploadsDir}/.incoming`).length;

async function fullProject(token) {
  const project = await newProject(token, 'Café & co');
  const p = `/projects/${project.id}`;
  const [colours] = (await api('GET', `${p}/categories`, { token })).body;
  const logo = (await upload(token, project.id, await blockImage([{ color: '#123456', share: 1 }]), 'Le café.png', { title: 'Logo', note: 'the weight', categoryId: colours.id })).body;
  const link = (await api('POST', `${p}/items`, { token, body: { sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk&t=90', title: 'A film', tags: ['slow'] } })).body;
  const page = (await api('POST', `${p}/items`, { token, body: { sourceUrl: 'https://example.com/a', title: 'A page', pageUrl: 'https://example.com/found' } })).body;
  const quote = (await api('POST', `${p}/items/quote`, { token, body: { text: 'Keep it <b>warm</b>', fromItemId: logo.id, page: 3 } })).body;
  await api('PATCH', p, { token, body: { stage: 'refine', brief: { client: 'A cart', keywords: ['warm'], deadline: '2027-02-01' } } });
  await api('PUT', `${p}/items/spots`, { token, body: { spots: [{ id: logo.id, x: 10, y: 20, w: 300, z: 1 }] } });
  await api('PUT', `${p}/workspace`, { token, body: { content: '<h1>Plan</h1><p>é</p>' } });
  await api('PUT', `${p}/canvas`, { token, body: { scene: { elements: [{ id: 'a', type: 'image', x: 0, y: 0, w: 5, h: 5, itemId: logo.id }, { id: 'b', type: 'image', itemId: 999999 }, { id: 'c', type: 'rect', x: 1, y: 1, w: 2, h: 2 }] } } });
  const kit = await api('PUT', `${p}/brand`, { token, body: { data: { name: 'Café', coverItemId: logo.id, logos: [{ itemId: logo.id, label: 'Main' }], colors: [{ hex: '#123456', name: 'Night' }], imagery: { itemIds: [page.id, logo.id] }, rules: [{ kind: 'do', text: 'Breathe', itemId: page.id }] } } });
  assert.equal(kit.status, 200, JSON.stringify(kit.body));
  await pool.query('INSERT INTO direction_notes (project_id, category_id, content, model, prompt_version, source_item_ids) VALUES ($1, $2, $3, $4, $5, $6)', [
    project.id, colours.id,
    JSON.stringify({ statement: 'Warm and slow', themes: [{ name: 'Warmth', description: 'Low light', evidence: [logo.id, page.id] }], palette: { notes: '', colors: ['#123456'] }, selection: { method: 'all', shown: 2, outOf: 4 } }),
    'some-model', 'v1', [logo.id, page.id],
  ]);
  await jobs.idle();
  // A link whose picture is kept by Moodloom.
  const key = '11111111-1111-4111-8111-111111111111.webp';
  fs.writeFileSync(`${uploadsDir}/${key}`, await (await import('sharp')).default(await blockImage([{ color: '#aa3300', share: 1 }])).webp().toBuffer());
  await pool.query('UPDATE board_items SET thumb_key = $2 WHERE id = $1', [page.id, key]);
  return { project, p, colours, logo, link, page, quote };
}

test('a project goes out as a ZIP and comes back whole in someone else’s account', async () => {
  const before = await newUser();
  const old = await fullProject(before);
  const zip = (await api('GET', `${old.p}/export`, { token: before, raw: true })).buffer;

  const token = await newUser();
  const res = await bringIn(token, zip);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.deepEqual(res.body.failed, []);
  const [made] = res.body.projects;
  assert.deepEqual([made.name, made.items, made.skipped], ['Café & co', 4, []]);
  await jobs.idle();
  const p = `/projects/${made.id}`;
  const get = async (path) => (await api('GET', `${p}${path}`, { token })).body;

  const project = await get('');
  assert.equal(project.role, 'owner');
  assert.equal(project.stage, 'refine');
  assert.deepEqual(project.brief, { client: 'A cart', keywords: ['warm'], deadline: '2027-02-01' });
  assert.equal(project.ai_enabled, false, 'permission to use AI is asked for again');

  const categories = await get('/categories');
  assert.deepEqual(categories.map((c) => c.name), (await api('GET', `${old.p}/categories`, { token: before })).body.map((c) => c.name));
  const [logo, film, page, quote] = await get('/items');
  assert.deepEqual([logo.title, logo.note, logo.file_name, logo.media_type, logo.category_id], ['Logo', 'the weight', 'Le café.png', 'image', categories[0].id]);
  assert.deepEqual(logo.spot, { x: 10, y: 20, w: 300, z: 1 });
  assert.equal(logo.palette[0].hex.toLowerCase(), old.logo.palette?.[0]?.hex.toLowerCase() || '#123456');
  assert.deepEqual([film.media_type, film.meta.videoId, film.meta.start, film.tags], ['video', 'abcdefghijk', 90, ['slow']]);
  assert.equal(page.meta.foundOn, 'https://example.com/found');
  assert.ok(page.thumbnail_url.includes('/uploads/'), 'the kept picture came too');
  assert.ok(page.palette?.length, 'and its colours were read again');
  assert.deepEqual([quote.media_type, quote.note, quote.meta.fromItemId, quote.meta.page], ['quote', 'Keep it <b>warm</b>', logo.id, 3]);
  assert.ok(![old.logo.id, old.page.id].includes(logo.id));

  assert.equal((await get('/workspace')).content, '<h1>Plan</h1><p>é</p>');
  const kit = (await get('/brand')).data;
  assert.equal(kit.coverItemId, logo.id);
  assert.deepEqual(kit.logos, [{ itemId: logo.id, label: 'Main' }]);
  assert.deepEqual(kit.imagery.itemIds, [page.id, logo.id]);
  assert.equal(kit.rules[0].itemId, page.id);
  const { scene } = await get('/canvas');
  assert.deepEqual(scene.elements.map((e) => [e.id, e.itemId]), [['a', logo.id], ['c', undefined]]);
  const direction = (await pool.query('SELECT * FROM direction_notes WHERE project_id = $1', [made.id])).rows[0];
  assert.deepEqual(direction.source_item_ids, [logo.id, page.id]);
  assert.deepEqual(direction.content.themes[0].evidence, [logo.id, page.id]);
  assert.equal(direction.category_id, categories[0].id);

  // The original is as it was, and the two don't share files.
  assert.equal((await api('GET', `${old.p}/items`, { token: before })).body.length, 4);
  assert.equal((await api('DELETE', p, { token })).status, 204);
  const again = (await api('GET', `${old.p}/items`, { token: before })).body[0];
  assert.equal((await api('GET', new URL(again.source_url).pathname + new URL(again.source_url).search, { raw: true })).status, 200);
  assert.equal(incoming(), 0);
});

test('everything in an account comes back from one ZIP', async () => {
  const before = await newUser();
  await newProject(before, 'One');
  await newProject(before, 'Two');
  const zip = (await api('GET', '/account/export', { token: before, raw: true })).buffer;
  const token = await newUser();
  const res = await bringIn(token, zip);
  assert.deepEqual(res.body.projects.map((p) => p.name).sort(), ['One', 'Two']);
});

test('a ZIP from an older Moodloom still works', async () => {
  const token = await newUser();
  const res = await bringIn(token, await zipOf({
    'Old/project.json': { id: 7, name: 'Old', brief: { client: 'Me', colour: 'x' }, stage: 'concepts', categories: [{ id: 1, name: 'Type', position: 0 }] },
    'Old/references.json': [
      { id: 3, kind: 'image', title: null, note: 'why', tags: ['A', 'a'], category: 'Type', link: null, file: 'files/red.png', palette: null, added: '2026-12-01T10:00:00.000Z' },
      { id: 4, kind: 'link', title: 'Site', note: null, tags: [], category: null, link: 'https://example.com/x', file: null, palette: null, added: 'nonsense' },
    ],
    'Old/files/red.png': await blockImage([{ color: '#ff0000', share: 1 }]),
    'Old/notes.html': '<!doctype html><html><head></head><body><p></p></body></html>',
    'Old/brand-kit.json': { name: 'Old', logos: [{ itemId: 3 }, { itemId: 55 }], nonsense: true, colors: 'red' },
    'Old/sketch.excalidraw': { elements: [{ id: 'a', type: 'image', itemId: 3 }] },
  }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await jobs.idle();
  const id = res.body.projects[0].id;
  const items = (await api('GET', `/projects/${id}/items`, { token })).body;
  assert.deepEqual(items.map((i) => [i.media_type, i.note, i.tags]), [['image', 'why', ['a']], ['link', null, []]]);
  assert.equal(items[0].created_at, '2026-12-01T10:00:00.000Z');
  assert.deepEqual((await api('GET', `/projects/${id}/brand`, { token })).body.data, { name: 'Old', logos: [{ itemId: items[0].id }] });
  assert.equal((await api('GET', `/projects/${id}/canvas`, { token })).body.scene.elements[0].itemId, items[0].id);
  assert.equal((await api('GET', `/projects/${id}/workspace`, { token })).body.content, '');
});

test('what can’t come in is left out and named, and the rest still arrives', async () => {
  const token = await newUser();
  const files = stored();
  const base = { note: null, tags: [], category: null, file: null, link: null };
  const res = await bringIn(token, await zipOf({
    'project.json': { name: 'x'.repeat(500), stage: 'nonsense', brief: 'no', categories: 'no' },
    'references.json': [
      { ...base, id: 1, kind: 'link', title: 'Script link', link: 'javascript:alert(1)' },
      { ...base, id: 2, kind: 'image', title: 'Program', file: 'files/run.png' },
      { ...base, id: 3, kind: 'image', title: 'Page', file: 'files/page.svg' },
      { ...base, id: 4, kind: 'image', title: 'Missing', file: 'files/gone.png' },
      { ...base, id: 5, kind: 'image', title: 'Climbing', file: '../../../etc/passwd' },
      { ...base, id: 6, kind: 'video', title: 'Player', link: 'https://example.com/v', player: { provider: 'evil', videoId: '"><script>' }, found_on: 'javascript:1', preview: 'file:///etc/passwd' },
      { ...base, id: 6, kind: 'link', title: 'Twice', link: 'https://example.com/v' },
      'nonsense',
      null,
    ],
    'files/run.png': Buffer.concat([Buffer.from('MZ'), Buffer.alloc(300)]),
    'files/page.svg': '<!doctype html><script>alert(1)</script>',
  }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  await jobs.idle();
  const [made] = res.body.projects;
  assert.equal(made.name.length, 120);
  assert.equal(made.items, 1);
  assert.deepEqual(made.skipped.map((s) => s.title), ['Script link', 'Program', 'Page', 'Missing', 'Climbing', 'A reference', 'A reference']);
  const [item] = (await api('GET', `/projects/${made.id}/items`, { token })).body;
  assert.equal(item.media_type, 'link');
  assert.ok(!item.meta.provider && !item.meta.foundOn && !item.thumbnail_url);
  assert.equal(stored(), files, 'no stray files');
  assert.equal(incoming(), 0);
});

test('anything that isn’t a Moodloom ZIP is refused and leaves nothing behind', async () => {
  const token = await newUser();
  const files = stored();
  for (const zip of [Buffer.from('hello'), await zipOf({ 'a.txt': 'hi' }), await zipOf({ 'project.json': '{', 'references.json': '[]' }), await zipOf({ 'project.json': {}, 'references.json': {} })]) {
    const res = await bringIn(token, zip);
    assert.equal(res.status, 400, JSON.stringify(res.body));
  }
  // A ZIP that lies about how big a file is.
  const honest = await zipOf({ 'project.json': { name: 'Bomb' }, 'references.json': [{ id: 1, kind: 'file', title: 'Big', tags: [], file: 'files/big.txt' }], 'files/big.txt': Buffer.alloc(2_000_000, 97) });
  const at = honest.lastIndexOf(Buffer.from('files/big.txt')) - 46;
  honest.writeUInt32LE(10, at + 24);
  const res = await bringIn(token, honest);
  assert.deepEqual([res.status, res.body.projects[0].items, res.body.projects[0].skipped.length], [201, 0, 1]);
  assert.equal((await api('POST', '/projects/import', { body: new FormData() })).status, 401);
  assert.equal(stored(), files);
  assert.equal(incoming(), 0);
});
