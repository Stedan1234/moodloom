// The films on /learn, played by a script in the real app.
//   node record.mjs [id ...]        see README.md
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { film } from './camera.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ART = path.join(here, '../backend/src/scripts/demo/art');
const set = {
  base: process.env.APP || 'http://localhost:5173',
  email: process.env.DEMO_EMAIL || 'film@moodloom.test',
  password: process.env.DEMO_PASSWORD || 'moodloom-demo',
  out: process.env.OUT || path.join(here, 'recordings'),
};
const NEW = 'Harbour Road Coffee';
const pictures = (names) => names.map((name) => ({ name, data: fs.readFileSync(path.join(ART, name)).toString('base64') }));
const projects = async (a) => a.api('GET', '/projects');
const find = async (a, name) => (await projects(a)).find((p) => p.name === name).id;
const card = (a, text) => a.page.locator('[data-card]', { hasText: text }).first();
const button = (a, name) => a.page.getByRole('button', { name }).first();
const tab = (a, name) => a.page.locator('nav a:visible', { hasText: name }).first();
const board = async (a, name) => {
  await a.go(`/p/${await find(a, name)}`);
  await a.page.waitForSelector('[data-card]');
  await a.wait(2.5);
};

// Files let go over the window, the way a desktop does it.
async function drop(a, files) {
  await a.page.evaluate(async (list) => {
    const dt = new DataTransfer();
    for (const f of list) dt.items.add(new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: 'image/jpeg' }));
    window.__dt = dt;
    const el = document.elementFromPoint(500, 400);
    for (const type of ['dragenter', 'dragover']) el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, files);
  await a.wait(1.1);
  await a.page.evaluate(() => document.elementFromPoint(500, 400).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__dt })));
}

const films = {
  start: [
    async (a) => {
      for (const p of (await projects(a)).filter((p) => p.name === NEW)) await a.api('DELETE', `/projects/${p.id}`);
      await a.go('/');
    },
    async (a) => {
      await a.say('A project starts with a name. Use the one you’d give the folder.');
      await a.wait(0.7);
      const name = a.page.getByLabel('New project name');
      await a.look(name, 1.5);
      await a.click(name);
      await a.type(NEW);
      await a.click(button(a, 'Create'));
      await a.look();
      await a.page.waitForSelector('[data-tour="add"]');
      await a.look();
      await a.wait(1.2);
      await a.say('Links go in the bar at the top. Paste one and Moodloom fetches its picture and title.');
      await a.look('[data-tour="add"]', 1.5);
      await a.click(a.page.getByPlaceholder('Paste a link, or drop files anywhere on the board'));
      await a.wait(2.6);
      await a.look();
      await a.say('Files can be dropped anywhere on the board, as many as you like.');
      await a.move([520, 430]);
      await drop(a, pictures(['sea-horizon.jpg', 'harbour-poster.jpg', 'cup-overhead.jpg', 'wave-pattern.jpg', 'awning.jpg', 'tote.jpg']));
      await a.page.waitForFunction(() => document.querySelectorAll('[data-card]').length >= 6);
      await a.wait(2.6);
      await a.say('A screenshot you’ve copied pastes straight in with Ctrl or Cmd and V.');
      await a.wait(0.8);
      await a.page.evaluate(([f]) => {
        const dt = new DataTransfer();
        dt.items.add(new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: 'image/jpeg' }));
        document.activeElement?.blur();
        window.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: dt }));
      }, pictures(['menu-board.jpg']));
      await a.wait(3);
      await a.say('Words count too. Add a line from an email or a call as a passage.');
      await a.click(button(a, 'Passage'));
      await a.wait(0.6);
      const box = a.page.locator('[role="dialog"] textarea').first();
      await a.look(box, 1.4);
      await a.click(box);
      await a.type('Open from six. Quiet, a bit salty, warm when you step inside.', 34);
      await a.click(a.page.locator('[role="dialog"] button.btn-primary'));
      await a.look();
      await a.wait(2.6);
    },
  ],
  threads: [
    (a) => board(a, NEW),
    async (a) => {
      await a.say('Open a reference to see it large, with the colours Moodloom read in it.');
      await a.wait(0.6);
      await a.click(a.page.locator('[data-card]:has(img)').nth(1).locator('button').first());
      await a.wait(1.8);
      await a.say('Say why it’s here while you still remember. In three weeks this is the useful part.');
      await a.look('#item-note', 1.6);
      await a.click('#item-note');
      await a.type('Two colours and one shape. The sign could be this plain.');
      await a.wait(0.5);
      await a.say('Put it on a thread, which is a grouping with its own colour.');
      await a.look('#item-category', 1.6);
      await a.move('#item-category');
      await a.wait(0.4);
      await a.page.selectOption('#item-category', { index: 1 });
      await a.wait(1.5);
      await a.say('The arrows take you through the wall, so sorting a batch is quick.');
      await a.look();
      for (const index of [4, 2, 4]) {
        await a.click(a.page.locator('[role="dialog"] > div button').last());
        await a.wait(0.9);
        await a.move('#item-category');
        await a.page.selectOption('#item-category', { index });
        await a.wait(0.8);
      }
      await a.page.keyboard.press('Escape');
      await a.wait(0.9);
      await a.say('Choose a thread to see only that. Anything you add while it’s selected lands on it.');
      const threads = a.page.locator('[data-tour="threads"] button');
      await a.look('[data-tour="threads"]', 1.35);
      await a.click(threads.filter({ hasText: /Colou?r & Brand/ }));
      await a.wait(1.7);
      await a.say('Double-click a thread to call it what you’d call it.');
      await a.move(threads.filter({ hasText: /Colou?r & Brand/ }));
      await a.click(null, { double: true });
      await a.wait(0.4);
      await a.page.keyboard.press('ControlOrMeta+a');
      await a.type('Colour');
      await a.page.keyboard.press('Enter');
      await a.wait(1);
      await a.click(threads.filter({ hasText: 'Everything' }));
      await a.look();
      await a.wait(2);
    },
  ],
  table: [
    async (a) => { await board(a, 'Tide & Timber'); await button(a, 'Board only').click(); await a.wait(0.8); },
    async (a) => {
      await a.say('The wall is good for keeping. Switch to the table when you want to push things around.');
      await a.wait(0.8);
      await a.look('[data-tour="view"]', 1.4);
      await a.click(button(a, 'Table'));
      await a.look();
      await a.wait(1.8);
      await a.say('Lay it out by colour and the palette of the project shows itself.');
      const bar = (name) => a.page.locator('button', { hasText: name }).last();
      await a.click(bar('Colour'));
      await a.wait(2.6);
      await a.say('Back to threads. The yarn joins what belongs together.');
      await a.click(bar('Thread'));
      await a.wait(2);
      await a.say('Drag anything anywhere. The arrangement is saved for everyone on the project.');
      const c = a.page.locator('.t-card');
      const b = await c.nth(4).boundingBox();
      await a.move([b.x + b.width / 2, b.y + b.height / 2]);
      await a.drag([b.x + 330, b.y + 60], 1.1);
      await a.wait(0.8);
      await a.say('Hold Shift to pick several, then compare them side by side.');
      await a.page.keyboard.press('Escape');
      await a.page.keyboard.down('Shift');
      for (const i of [0, 7, 9]) await a.click(c.nth(i));
      await a.page.keyboard.up('Shift');
      await a.wait(0.4);
      await a.click(a.page.getByRole('button', { name: 'Side by side' }));
      await a.wait(1.8);
      await a.say('Take the colour away to judge the values, or squint to see only the shapes.');
      await a.click(button(a, 'Grey'));
      await a.wait(1.5);
      await a.click(a.page.locator('[role="dialog"]').getByRole('button', { name: 'Squint' }));
      await a.wait(1.8);
      await a.click(a.page.locator('[role="dialog"]').getByRole('button', { name: 'Close' }));
      await a.wait(1.4);
    },
  ],
  brief: [
    async (a) => {
      // Take back what an earlier take pinned.
      const id = await find(a, 'Tide & Timber');
      for (const i of (await a.api('GET', `/projects/${id}/items`)).filter((i) => i.media_type === 'quote' && !i.tags.length)) await a.api('DELETE', `/projects/${id}/items/${i.id}`);
      const { brief } = await a.api('GET', `/projects/${id}`);
      await a.api('PATCH', `/projects/${id}`, { brief: { ...brief, keywords: brief.keywords.filter((k) => k !== 'before nine') } });
      await board(a, 'Tide & Timber');
    },
    async (a) => {
      await a.say('Drop the client’s PDF on the wall and read it here.');
      await a.wait(0.5);
      await a.click(a.page.locator('[data-card]:has(img)', { hasText: 'Notes from the first call' }).locator('button').first());
      await a.page.waitForSelector('.textLayer span');
      await a.wait(1.5);
      await a.say('Select the sentence that matters and pin it. It keeps its page number.');
      const rest = await a.page.locator('.textLayer span', { hasText: /step inside/ }).first().boundingBox();
      const line = a.page.locator('.textLayer span', { hasText: /six in the morning/ }).first();
      const b = await line.boundingBox();
      await a.look([b.x + b.width / 2, b.y], 1.5);
      await a.move([b.x + 2, b.y + b.height / 2]);
      await a.drag([rest.x + rest.width + 5, rest.y + rest.height / 2], 1.5);
      await a.wait(0.5);
      await a.click(button(a, 'Pin this passage'));
      await a.wait(1.2);
      await a.look();
      await a.page.keyboard.press('Escape');
      await a.wait(1.8);
      await a.say('The brief has a page of its own, for what was asked, who it’s for and what it can’t be.');
      await a.click(tab(a, 'Brief'));
      await a.wait(1.6);
      const words = a.page.getByLabel('Add a keyword');
      await a.look(words, 1.4);
      await a.say('Add the words you keep coming back to. Direction and the guide both read them.');
      await a.click(words);
      await a.type('before nine');
      await a.page.keyboard.press('Enter');
      await a.wait(1.6);
      await a.look();
      await a.wait(1);
    },
  ],
  direction: [
    async (a) => {
      // Some of it has to be unsorted for the sorting to have anything to do.
      const id = await find(a, 'Tide & Timber');
      const items = (await a.api('GET', `/projects/${id}/items`)).filter((i) => i.media_type === 'image' && i.tags.length && i.category_id);
      a.loosened = items.map((i) => [i.id, i.category_id]);
      for (const [item] of a.loosened) await a.api('PATCH', `/projects/${id}/items/${item}`, { categoryId: null });
      await board(a, 'Tide & Timber');
    },
    async (a) => {
      await a.say('When the wall is full, open Direction. It reads what you’ve pinned.');
      await a.wait(0.5);
      await a.click(tab(a, 'Direction'));
      await a.wait(1.6);
      await a.say('First, the colours the references share, and how much of each. Click one to copy it.');
      const first = a.page.locator('section.sheet').first();
      await a.look(first, 1.35);
      await a.click(first.locator('button').nth(1));
      await a.wait(1.8);
      await a.say('Then the words that keep turning up in the passages. Choose one to see where.');
      const words = a.page.locator('section', { hasText: 'What the words keep returning to' }).last();
      await a.look();
      await a.click(words.locator('button[aria-pressed]').nth(1));
      await a.look(words, 1.35);
      await a.wait(2.4);
      await a.say('References without a thread can be sorted for you. You name the groups, or ignore them.');
      await a.look();
      const sort = button(a, 'Suggest groups');
      await a.click(sort);
      await a.wait(3);
      await a.say('With an AI key and the switch on, it can also draft a note against your brief. It’s off until you say so.');
      await a.scroll('.h-full.overflow-y-auto', 4000, 1.8);
      await a.wait(3);
      await a.skip(async () => {
        const id = await find(a, 'Tide & Timber');
        for (const [item, categoryId] of a.loosened) await a.api('PATCH', `/projects/${id}/items/${item}`, { categoryId });
      });
    },
  ],
  sketch: [
    async (a) => {
      const id = await find(a, 'Tide & Timber');
      for (const i of (await a.api('GET', `/projects/${id}/items`)).filter((i) => /^Sketch/.test(i.title || ''))) await a.api('DELETE', `/projects/${id}/items/${i.id}`);
      await a.api('PUT', `/projects/${id}/canvas`, { scene: { elements: [] } });
      await a.go(`/p/${await find(a, 'Tide & Timber')}/sketch`); await a.page.waitForSelector('canvas'); await a.wait(1); },
    async (a) => {
      await a.say('Sketch is a pad for thinking with a pen. Start from a reference if you want to draw over it.');
      await a.wait(0.5);
      await a.click(button(a, 'Draw over a reference'));
      await a.wait(0.8);
      await a.click(a.page.locator('[role="dialog"] button[title="Tote, big mark"]'));
      await a.wait(1.2);
      await a.say('Draw with the pen. A tablet’s pressure works too.');
      await a.click(button(a, 'Pen'));
      await a.click(button(a, 'Colour #c4472e'));
      const loop = async (cx, cy, rx, ry, from, turns, s) => {
        const path = Array.from({ length: 40 }, (_, i) => { const t = from + (i / 39) * turns * Math.PI * 2; return [cx + Math.cos(t) * (rx + i * 0.15), cy + Math.sin(t) * ry]; });
        await a.move(path[0]);
        await a.page.mouse.down();
        for (const p of path) await a.move(p, s / 40);
        await a.page.mouse.up();
      };
      const r = await a.page.locator('canvas').first().boundingBox();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      await loop(cx, cy + 20, 95, 82, -2, 1.06, 1.3);
      await a.wait(0.3);
      await a.move([cx + 290, cy - 130]);
      await a.page.mouse.down();
      for (let i = 0; i <= 24; i++) await a.move([cx + 290 - i * 7.4, cy - 130 + i * 4 + Math.sin(i / 7) * 14], 0.03);
      await a.page.mouse.up();
      await a.move([cx + 118, cy - 58], 0.2);
      await a.page.mouse.down();
      await a.move([cx + 112, cy - 36], 0.15); await a.move([cx + 138, cy - 34], 0.15);
      await a.page.mouse.up();
      await a.wait(0.4);
      await a.say('Write a note where it belongs.');
      await a.click(button(a, 'Text'));
      await a.click([cx + 215, cy - 165]);
      await a.wait(0.5);
      await a.type('bigger, off the edge', 50);
      await a.wait(0.3);
      await a.click([cx + 330, cy + 150]);
      await a.wait(0.6);
      await a.say('Worth keeping? Pin it, and it joins the other references.');
      await a.click(a.page.getByRole('button', { name: /Pin/ }).last());
      await a.wait(1.8);
      await a.click(tab(a, 'Board'));
      await a.wait(2.6);
    },
  ],
  guide: [
    async (a) => {
      const id = await find(a, 'Tide & Timber');
      const kit = await a.api('GET', `/projects/${id}/brand`);
      if (!fs.existsSync(path.join(set.out, 'kit.json'))) { fs.mkdirSync(set.out, { recursive: true }); fs.writeFileSync(path.join(set.out, 'kit.json'), JSON.stringify(kit)); }
      await a.api('PUT', `/projects/${id}/brand`, { data: {} });
      await a.go(`/p/${id}/brand`);
      await a.wait(1.5);
    },
    async (a) => {
      await a.say('Guide turns what you’ve decided into a brand guide. It offers to start from what’s already here.');
      await a.wait(2);
      await a.click(button(a, 'Gather it from this project'));
      await a.wait(2.6);
      await a.say('Colours, logos, fonts and your brief are in. The pages draw themselves on the right.');
      const parts = a.page.locator('nav[aria-label="Parts of the guide"] button');
      await a.click(parts.filter({ hasText: 'Colour' }));
      await a.wait(2.4);
      await a.say('Change anything on the left. Names, meanings and rules are yours to write.');
      const name = a.page.getByLabel('Colour name').first();
      await a.look(name, 1.45);
      await a.click(name, { clickCount: 3 });
      await a.type('Deep water');
      await a.wait(1.2);
      await a.look();
      await a.say('The parts still open are the ones with an empty dot. An empty part gets no page.');
      await a.skip(async () => {
        const id = await find(a, 'Tide & Timber');
        const kit = JSON.parse(fs.readFileSync(path.join(set.out, 'kit.json')));
        await a.api('PUT', `/projects/${id}/brand`, { data: kit.data || kit });
        await a.page.reload();
        await a.wait(2);
      });
      await a.wait(1);
      await a.say('Filled in, this one runs to thirty-odd pages. Read it through.');
      await a.click(button(a, 'Read'));
      await a.wait(1.8);
      const rail = a.page.locator('.g-rail button');
      for (const s of ['Logo', 'Colour', 'Typography', 'In use']) {
        const b = rail.filter({ hasText: s });
        if (await b.count()) { await a.click(b); await a.wait(2.1); }
      }
      const page = a.page.locator('.guide').locator('xpath=ancestor::*[contains(@class,"overflow-y-auto")][1]');
      const tall = (await a.page.locator('.g-sheet').first().boundingBox()).height;
      await a.say('Your logo, colours and pictures are printed onto 3D mockups, folds and shadows included.');
      for (let i = 0; i < 5; i++) { await a.scroll(page, tall + 24, 1); await a.wait(1.3); }
      await a.say('Present shows one page at a time for the meeting. Save as PDF is next to it, for afterwards.');
      await a.scroll(page, -99999, 0.1);
      await a.wait(0.5);
      await a.click(button(a, 'Present'));
      await a.wait(1.6);
      for (let i = 0; i < 4; i++) { await a.page.keyboard.press('ArrowRight'); await a.wait(1.5); }
      await a.page.keyboard.press('Escape');
      await a.wait(1);
    },
  ],
  share: [
    async (a) => {
      const id = await find(a, 'Tide & Timber');
      for (const l of await a.api('GET', `/projects/${id}/share-links`)) await a.api('DELETE', `/projects/${id}/share-links/${l.id}`);
      await board(a, 'Tide & Timber');
    },
    async (a) => {
      await a.say('Showing the client? Open Share and create a view link.');
      await a.wait(0.6);
      await a.click(button(a, 'Share'));
      await a.wait(0.9);
      await a.click(button(a, 'Create a view link'));
      await a.wait(1);
      await a.say('Choose what it shows. Your notes stay out unless you add them.');
      const guide = a.page.locator('[role="dialog"] label', { hasText: 'Brand guide' });
      await a.look(guide, 1.5);
      await a.click(guide);
      await a.wait(1.3);
      const url = await a.page.getByLabel('Share link').inputValue();
      await a.click(button(a, 'Copy'));
      await a.wait(1.2);
      await a.look();
      await a.say('This is what they see. No account needed, and nothing they can change.');
      await a.skip(async () => { await a.page.goto(a.base + new URL(url).pathname); await a.wait(2); });
      await a.wait(1.6);
      await a.page.mouse.wheel(0, 500);
      await a.wait(1.6);
      await a.page.mouse.wheel(0, -500);
      await a.wait(0.8);
      const g = a.page.getByRole('button', { name: /guide/i }).or(a.page.getByRole('link', { name: /guide/i })).first();
      if (await g.count()) { await a.click(g); await a.wait(2.4); }
      await a.say('Turn a link off in the same place and it stops working at once.');
      await a.skip(async () => { await board(a, 'Tide & Timber'); });
      await a.click(button(a, 'Share'));
      await a.wait(0.8);
      await a.click(button(a, 'Turn this link off'));
      await a.wait(1.8);
    },
  ],
};

const asked = process.argv.slice(2);
let failed = false;
for (const id of asked.length ? asked : Object.keys(films)) {
  const [start, script] = films[id];
  await film(id, { ...set, start }, script).catch((e) => { failed = true; console.error(e.message.split('\n').slice(0, 4).join('\n')); });
}
process.exit(failed ? 1 : 0);
