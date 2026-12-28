// Films the app for the social videos, upright and wide, plus every page of
// the demo's brand guide.
//   node shoot.mjs [shot ...]        P (upright) and W (wide) of each
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { film } from '../../tutorials/camera.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT || path.join(here, 'shots');
const set = { base: process.env.APP || 'http://localhost:5173', email: process.env.DEMO_EMAIL || 'film@moodloom.test', password: process.env.DEMO_PASSWORD || 'moodloom-demo', out };
const VIEWS = { P: { width: 540, height: 700 }, W: { width: 1200, height: 675 } };
const FIRST = 'The way the wordmark is cropped by the edge. Confident without shouting.';
const NOTE = 'Two colours, one shape. The sign could be this plain.';

const id = async (a) => (await a.api('GET', '/projects')).find((p) => p.name === 'Tide & Timber').id;
const items = async (a) => a.api('GET', `/projects/${await id(a)}/items`);
// The passage an earlier take pinned.
const tidy = async (a) => { for (const i of (await items(a)).filter((i) => i.media_type === 'quote' && !i.tags.length)) await a.api('DELETE', `/projects/${await id(a)}/items/${i.id}`); };
const button = (a, name) => a.page.getByRole('button', { name }).first();
const board = async (a, wide) => {
  await a.go(`/p/${await id(a)}`);
  await a.page.waitForSelector('[data-card]');
  if (wide) await button(a, 'Board only').click({ timeout: 1500 }).catch(() => {}); // it stays that way
  await a.wait(2.5);
};
const table = async (a, wide) => { await board(a, wide); await a.page.locator('[data-tour="view"] button').last().click(); await a.wait(1.8); };
const layout = (a, name) => a.page.locator('button', { hasText: name }).last();
const roll = (a, by, s) => a.page.evaluate(([d, sec]) => new Promise((done) => {
  const el = [...document.querySelectorAll('main *, main')].filter((n) => n.scrollHeight > n.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(n).overflowY)).sort((x, y) => y.clientWidth * y.clientHeight - x.clientWidth * x.clientHeight)[0];
  const from = el.scrollTop, t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / (sec * 1000)); el.scrollTop = from + d * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); k < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
}), [by, s]);

// The recordings run on the stand-in model, which signs everything it writes.
const PLAIN = [[/MOCK OUTPUT\. /g, ''], [/ Mock theme built from [^"]*?\./g, ''], ['Mock: a warmer voice and a new line.', 'Warmer now. I changed the voice, and the line on the cover.'], ['Mock: changed the look of the pages.', 'Louder pages: big type and full colour.'], [/Mock: warm/g, 'Warm']];
const unsigned = (a) => a.page.route(/\/api\/projects\/\d+\/(ai\/direction|brand\/edit)$/, async (r) => { const res = await r.fetch(); let b = await res.text(); for (const [x, y] of PLAIN) b = b.replace(x, y); await r.fulfill({ response: res, body: b }); });

const shots = {
  wall: (w) => [(a) => board(a, w), async (a) => { a.mark('go'); await a.wait(0.4); await roll(a, w ? 620 : 1500, 5); await a.wait(0.6); }],
  note: (w) => [async (a) => {
    const it = (await items(a)).find((i) => /festival poster/.test(i.title));
    a.poster = it;
    await a.api('PATCH', `/projects/${await id(a)}/items/${it.id}`, { note: '' });
    await board(a, w);
    await a.page.locator('[data-card]', { hasText: 'Harbour festival poster' }).first().scrollIntoViewIfNeeded();
    await a.wait(0.6);
  }, async (a) => {
    await a.click(a.page.locator('[data-card]:has(img)', { hasText: 'Harbour festival poster' }).first().locator('button').first());
    a.mark('open'); await a.wait(1.6);
    await a.click('#item-note');
    a.mark('type'); await a.type(NOTE, 48); a.mark('typed');
    await a.wait(2);
    a.mark('end');
    await a.api('PATCH', `/projects/${await id(a)}/items/${a.poster.id}`, { note: FIRST });
  }],
  colour: (w) => [async (a) => { await table(a, w); await layout(a, 'Thread').click(); await a.wait(2.4); }, async (a) => {
    await a.click(layout(a, 'Colour')); a.mark('go'); await a.wait(3.4);
  }],
  side: (w) => [async (a) => { await table(a, w); await layout(a, 'Colour').click(); await a.wait(2.4); }, async (a) => {
    await a.page.keyboard.down('Shift');
    for (const i of [3, 7, 9, 12]) await a.click(a.page.locator('.t-card').nth(i));
    await a.page.keyboard.up('Shift'); a.mark('picked');
    await a.click(button(a, 'Side by side')); a.mark('side'); await a.wait(1.8);
    await a.click(button(a, 'Grey')); a.mark('grey'); await a.wait(1.8);
    await a.click(a.page.locator('[role="dialog"]').getByRole('button', { name: 'Squint' })); a.mark('squint'); await a.wait(3);
  }],
  direction: (w) => [async (a) => { await tidy(a); await a.go(`/p/${await id(a)}/direction`); await a.wait(2.2); }, async (a) => {
    a.mark('colours'); await a.move(a.page.locator('section.sheet').first().locator('button').nth(1)); await a.wait(1.4);
    await roll(a, w ? 330 : 520, 1.1); a.mark('words');
    const words = a.page.locator('section', { hasText: 'What the words keep returning to' }).last();
    await a.click(words.locator('button[aria-pressed]').nth(1)); await a.wait(2.6);
  }],
  pdf: (w) => [async (a) => { await tidy(a); await board(a, w); }, async (a) => {
    await a.click(a.page.locator('[data-card]:has(img)', { hasText: 'Notes from the first call' }).locator('button').first());
    await a.page.waitForSelector('.textLayer span'); a.mark('open'); await a.wait(1.8);
    const line = await a.page.locator('.textLayer span', { hasText: /six in the morning/ }).first().boundingBox();
    const rest = await a.page.locator('.textLayer span', { hasText: /step inside/ }).first().boundingBox();
    await a.move([line.x + 2, line.y + line.height / 2]); a.mark('select');
    await a.drag([rest.x + rest.width + 5, rest.y + rest.height / 2], 1.5); await a.wait(0.5);
    await a.click(button(a, 'Pin this passage')); a.mark('pin'); await a.wait(1.3);
    await a.page.keyboard.press('Escape'); await a.wait(0.4); await roll(a, -99999, 0.05); a.mark('board'); await a.wait(3);
  }],
  share: (w) => [async (a) => {
    const p = await id(a);
    for (const l of await a.api('GET', `/projects/${p}/share-links`)) await a.api('DELETE', `/projects/${p}/share-links/${l.id}`);
    // A viewer shouldn't be shown an address that only exists on this computer.
    await a.page.addInitScript(() => { const real = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'); setInterval(() => document.querySelectorAll('input[aria-label="Share link"]').forEach((i) => { const v = real.get.call(i); if (v.startsWith('http')) { i.dataset.url = v; real.set.call(i, 'moodloom/s/' + v.split('/s/')[1]); } }), 16); });
    await board(a, w);
  }, async (a) => {
    await a.click(button(a, 'Share')); await a.wait(0.7);
    await a.click(button(a, 'Create a view link')); a.mark('made'); await a.wait(0.9);
    await a.click(a.page.locator('[role="dialog"] label', { hasText: 'Brand guide' })); a.mark('guide'); await a.wait(0.5);
    await a.click(a.page.locator('[role="dialog"] label', { hasText: 'Brief' })); await a.wait(0.8);
    const url = await a.page.getByLabel('Share link').getAttribute('data-url');
    await a.click(button(a, 'Copy')); a.mark('copied'); await a.wait(0.8);
    await a.skip(async () => { await a.page.goto(a.base + new URL(url).pathname); await a.wait(2.4); });
    a.mark('client'); await a.page.mouse.wheel(0, 260); await a.wait(0.5); await a.page.mouse.wheel(0, 260); await a.wait(0.5); await a.page.mouse.wheel(0, 260); await a.wait(1.4); a.mark('clientEnd');
    await a.skip(async () => { await board(a, w); await button(a, 'Share').click(); await a.wait(1); });
    a.mark('back'); await a.click(button(a, 'Turn this link off')); a.mark('off'); await a.wait(2);
  }],
  // The five below are for the testers' film. Wide only.
  start: () => [async (a) => {
    await a.api('POST', '/auth/logout'); await a.page.evaluate(() => { localStorage.removeItem('moodloom_session'); });
    await a.go('/'); await a.wait(2.5);
  }, async (a) => {
    a.mark('front'); await a.wait(1.6);
    await a.click(button(a, 'Start a board')); a.mark('in'); await a.page.waitForSelector('input[aria-label="New project name"]'); await a.wait(1);
    await a.click(a.page.getByLabel('New project name')); a.mark('name'); await a.type('My coffee shop', 70); await a.wait(0.4);
    await a.click(button(a, 'Create')); await a.wait(1.6); a.mark('empty'); await a.wait(1.2);
    const art = path.join(here, '../../backend/src/scripts/demo/art');
    const some = ['harbour-poster', 'cup-overhead', 'colour-chips', 'tote', 'wave-pattern', 'label-sheet', 'type-specimen', 'awning', 'bag-front', 'night-window'].map((n) => path.join(art, n + '.jpg'));
    a.mark('drop'); for (const f of [some.slice(0, 1), some.slice(1, 4), some.slice(4)]) { await a.page.locator('input[type=file][multiple]').first().setInputFiles(f); await a.wait(1.6); }
    a.mark('full'); await a.wait(3.5);
  }],
  ai: () => [async (a) => {
    await unsigned(a);
    const p = await id(a); await a.api('PATCH', `/projects/${p}`, { aiEnabled: false });
    for (const n of [].concat(await a.api('GET', `/projects/${p}/ai/direction`)).filter((x) => x.id)) await a.api('DELETE', `/projects/${p}/ai/direction/${n.id}`);
    await a.go(`/p/${p}/direction`); await a.wait(2.2);
  }, async (a) => {
    a.mark('top'); await a.wait(1.2); const t = a.page.locator('label', { hasText: 'Allow this project' });
    await t.evaluate((n) => n.scrollIntoView({ behavior: 'smooth', block: 'center' })); await a.wait(1.4); a.mark('switch'); await a.click(t); await a.wait(1.2); a.mark('on');
    await a.wait(1.2); await a.click(button(a, 'Write a direction note')); a.mark('write'); await a.wait(2);
    await a.page.locator('article, section.sheet').last().evaluate((n) => n.scrollIntoView({ behavior: 'smooth', block: 'start' })); a.mark('note'); await a.wait(4);
  }],
  ask: () => [async (a) => {
    await unsigned(a);
    const p = await id(a); await a.api('PATCH', `/projects/${p}`, { aiEnabled: true });
    await a.go(`/p/${p}/brand`); await a.wait(1.6); await button(a, 'Read').click(); await a.wait(1.6);
  }, async (a) => {
    a.mark('open'); await a.wait(1.2); await a.click(button(a, 'Fill from the board')); a.mark('fill'); await a.wait(2.4); await a.page.keyboard.press('Escape'); await a.wait(0.5);
    await a.click(button(a, 'Say what to change')); a.mark('panel'); await a.wait(0.8);
    a.mark('type1'); await a.type('Make the voice warmer', 45); await a.page.keyboard.press('Enter'); a.mark('sent1'); await a.wait(2.4); a.mark('done1');
    a.mark('type2'); await a.type('Make the pages louder', 45); await a.page.keyboard.press('Enter'); a.mark('sent2'); await a.wait(3); a.mark('done2');
    await a.click(button(a, 'Put it back')); a.mark('back'); await a.wait(2); await button(a, 'Put it back').click(); await a.wait(0.8);
    await a.click(a.page.locator('.asst').getByRole('button', { name: 'Close' })); await a.wait(0.3);
    await a.move(button(a, 'Save as PDF')); a.mark('pdf'); await a.wait(1.2); await a.click(button(a, 'Take it to Figma')); a.mark('figma'); await a.wait(2.4);
  }],
  sketch: () => [async (a) => { const p = await a.api('POST', '/projects', { name: 'My coffee shop' }); await a.go(`/p/${p.id}/sketch`); await a.wait(1.8); }, async (a) => {
    a.mark('blank'); await a.wait(0.8); await a.click(a.page.getByText('A logo, nine ways')); a.mark('boxes'); await a.wait(0.9);
    const c = await a.page.locator('canvas').first().boundingBox(), at = (x, y) => [c.x + c.width * x, c.y + c.height * y];
    const line = async (pts, s) => { await a.move(pts[0], 0.25); await a.page.mouse.down(); for (const q of pts.slice(1)) await a.move(q, s, true); await a.page.mouse.up(); };
    const ring = (x, y, r) => Array.from({ length: 13 }, (_, i) => at(x + Math.cos(i / 12 * 6.4) * r * 0.62, y + Math.sin(i / 12 * 6.4) * r));
    a.mark('draw'); await line(ring(0.41, 0.24, 0.07), 0.05); await line([at(0.36, 0.26), at(0.39, 0.22), at(0.41, 0.26), at(0.43, 0.22), at(0.46, 0.26)], 0.12);
    await line([at(0.53, 0.18), at(0.6, 0.18)], 0.25); await line([at(0.565, 0.18), at(0.565, 0.31)], 0.25);
    await a.page.keyboard.press('n'); await a.click(at(0.72, 0.5)); await a.wait(0.3); await a.type('The T could be a cup handle', 40); await a.page.keyboard.press('Enter'); a.mark('noted'); await a.wait(2);
  }],
  send: () => [async (a) => { await a.page.addInitScript(() => { const real = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'), r2 = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value'); setInterval(() => { document.querySelectorAll('input[aria-label="Share link"]').forEach((i) => { const v = real.get.call(i); if (v.startsWith('http')) real.set.call(i, 'moodloom/s/' + v.split('/s/')[1]); }); document.querySelectorAll('textarea[aria-label="Message to the designer"]').forEach((i) => { const v = r2.get.call(i); if (v.includes('http')) r2.set.call(i, v.replace(/https?:\/\/[^/]+/, 'moodloom')); }); }, 16); });
    const p = await id(a); for (const l of await a.api('GET', `/projects/${p}/share-links`)) await a.api('DELETE', `/projects/${p}/share-links/${l.id}`);
    await a.go(`/p/${p}/brand`); await a.wait(1.6); await button(a, 'Read').click(); await a.wait(1.2);
  }, async (a) => {
    a.mark('open'); await a.click(button(a, 'Share')); await a.wait(0.8); await a.click(button(a, 'Make the link and message')); a.mark('made'); await a.wait(1);
    await a.page.getByRole('button', { name: 'Copy the message' }).evaluate((n) => n.scrollIntoView({ behavior: 'smooth', block: 'end' })); await a.wait(1); await a.click(button(a, 'Copy the message')); a.mark('copied'); await a.wait(2);
  }],
};

const pick = process.argv.slice(2);
if (!pick.length || pick.includes('pages')) {
  const { createRequire } = await import('module');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })).newPage();
  await p.goto(set.base);
  const pid = await p.evaluate(async ([email, password]) => {
    const h = { 'content-type': 'application/json', 'x-moodloom-client': 'web' };
    await fetch('/api/auth/login', { method: 'POST', headers: h, body: JSON.stringify({ email, password }) });
    localStorage.setItem('moodloom_session', '1'); localStorage.setItem('moodloom_tour_done', '1');
    return (await (await fetch('/api/projects', { headers: h })).json()).find((x) => x.name === 'Tide & Timber').id;
  }, [set.email, set.password]);
  await p.goto(`${set.base}/p/${pid}/brand`);
  await p.getByRole('button', { name: 'Read' }).first().click();
  await p.waitForSelector('.g-sheet'); await p.waitForTimeout(2000);
  fs.mkdirSync(path.join(out, 'pages'), { recursive: true });
  const n = await p.locator('.g-sheet').count();
  for (let i = 0; i < n; i++) {
    const s = p.locator('.g-sheet').nth(i);
    await s.scrollIntoViewIfNeeded(); await p.waitForTimeout(450);
    await s.screenshot({ path: path.join(out, 'pages', `${String(i + 1).padStart(2, '0')}.png`) });
  }
  console.log(n, 'pages'); await b.close();
}
for (const name of Object.keys(shots)) {
  for (const v of ['P', 'W']) {
    if (v === 'P' && !shots[name].length) continue;
    if (pick.length && !pick.includes(name) && !pick.includes(name + v)) continue;
    const [start, script] = shots[name](v === 'W');
    await film(name + v, { ...set, start, view: VIEWS[v], sharp: 2 }, script).catch((e) => console.log(e.message.split('\n').slice(0, 2).join(' ')));
  }
}
