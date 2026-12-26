// Records the real app while a script uses it: every frame the browser paints,
// plus where the pointer went, when it clicked, what was said and where to
// look. compose.py turns that into a film.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const VIEW = { width: 1280, height: 720 };
const now = () => Date.now() / 1000;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// `view` is the size of the window; `sharp` paints it at that many times the
// detail, for close work and upright films.
export async function film(id, { base, email, password, out, start, view = VIEW, sharp = 0 }, script) {
  const dir = path.join(out, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(sharp ? [`--force-device-scale-factor=${sharp}`, `--window-size=${view.width},${view.height}`] : [])] });
  const context = await browser.newContext({ ...(sharp ? { viewport: null } : { viewport: view, deviceScaleFactor: 2 }), permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('moodloom_tour_done', '1');
    // Real full screen would change the size of the picture mid-film.
    Element.prototype.requestFullscreen = () => Promise.resolve();
  });
  await page.goto(base + '/');
  await page.evaluate(async ([mail, pass]) => {
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-moodloom-client': 'web' }, body: JSON.stringify({ email: mail, password: pass }) });
    if (!r.ok) throw new Error('Could not log in: ' + r.status);
    localStorage.setItem('moodloom_session', '1');
  }, [email, password]);
  const api = (method, route, body) => page.evaluate(async ([m, r, b]) => {
    const res = await fetch('/api' + r, { method: m, headers: { 'content-type': 'application/json', 'x-moodloom-client': 'web' }, body: b ? JSON.stringify(b) : undefined });
    return res.status === 204 ? null : res.json();
  }, [method, route, body]);

  const log = { frames: [], path: [], clicks: [], steps: [], looks: [], cuts: [], marks: {}, view };
  let at = [view.width * 0.62, view.height * 0.62];
  const mark = () => log.path.push([now(), ...at]);

  const box = async (target) => {
    if (Array.isArray(target)) return { x: target[0], y: target[1], width: 0, height: 0 };
    const el = typeof target === 'string' ? page.locator(target).first() : target.first();
    await el.scrollIntoViewIfNeeded();
    return el.boundingBox();
  };
  const act = {
    page, api, base,
    // A moment to cut to later.
    mark: (name) => { log.marks[name] = now(); },
    wait: (s) => page.waitForTimeout(s * 1000),
    go: async (route) => { await page.goto(base + route); },
    // What to read alongside this moment. It becomes a caption and a chapter.
    // The one before stays up long enough to be read.
    async say(text) {
      const last = log.steps.at(-1);
      if (last) await act.wait(Math.max(0, Math.max(2.6, last[1].length / 15) - (now() - last[0])));
      log.steps.push([now(), text]);
    },
    // Lean in on something. Scale 1 is the whole window.
    async look(target, scale = 1.6) {
      if (!target) return log.looks.push([now(), view.width / 2, view.height / 2, 1]);
      const b = await box(target);
      log.looks.push([now(), b.x + b.width / 2, b.y + b.height / 2, scale]);
    },
    async move(target, seconds, straight) {
      const b = await box(target);
      const to = [b.x + b.width / 2, b.y + b.height / 2];
      const from = at;
      const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const time = seconds ?? Math.min(1.1, 0.35 + far / 1100);
      const bend = straight ? 0 : Math.min(40, far * 0.08);
      const began = now();
      mark();
      for (;;) {
        const t = Math.min(1, (now() - began) / time);
        const k = ease(t);
        const arc = Math.sin(Math.PI * k) * bend;
        at = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - arc];
        await page.mouse.move(...at);
        mark();
        if (t === 1) break;
        await new Promise((r) => setTimeout(r, 12));
      }
    },
    async click(target, { double, ...opts } = {}) {
      if (target) {
        await act.move(target);
        // A card can shift while the pointer is on its way.
        const b = await box(target);
        if (Math.hypot(b.x + b.width / 2 - at[0], b.y + b.height / 2 - at[1]) > 3) await act.move(target, 0.25);
      }
      await act.wait(0.18);
      log.clicks.push(now());
      await page.mouse[double ? 'dblclick' : 'click'](...at, opts);
      mark();
    },
    async drag(target, seconds = 1) {
      await page.mouse.down();
      log.clicks.push(now());
      await act.move(target, seconds, true);
      await act.wait(0.25);
      await page.mouse.up();
    },
    async type(text, delay = 42) { await page.keyboard.type(text, { delay }); },
    async scroll(target, by, seconds = 1.4) {
      const el = typeof target === 'string' ? page.locator(target).first() : target.first();
      await el.evaluate((node, [d, s]) => new Promise((done) => {
        const from = node.scrollTop, t0 = performance.now();
        const step = (t) => { const k = Math.min(1, (t - t0) / (s * 1000)); node.scrollTop = from + d * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); k < 1 ? requestAnimationFrame(step) : done(); };
        requestAnimationFrame(step);
      }), [by, seconds]);
    },
    // Time that passes but isn't worth watching.
    async skip(fn) { const a = now(); const r = await fn(); log.cuts.push([a, now()]); return r; },
  };

  await start?.(act);
  await page.waitForTimeout(900);
  const cdp = await context.newCDPSession(page);
  let n = 0;
  const saving = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const name = `${String(n++).padStart(5, '0')}.jpg`;
    log.frames.push([metadata.timestamp, name]);
    saving.push(fs.promises.writeFile(path.join(dir, name), Buffer.from(data, 'base64')));
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  log.start = now();
  mark();
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: view.width * (sharp || 2), maxHeight: view.height * (sharp || 2) });
  try {
    await script(act);
  } catch (err) {
    await page.screenshot({ path: path.join(dir, 'stopped-here.png') });
    await browser.close();
    throw new Error(`${id}: ${err.message}`);
  }
  await act.wait(1.2);
  mark();
  log.end = now();
  await cdp.send('Page.stopScreencast');
  await Promise.all(saving);
  fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(log));
  await browser.close();
  console.log(`${id}: ${(log.end - log.start).toFixed(0)}s, ${n} frames${errors.length ? `, page errors: ${errors.join(' | ')}` : ''}`);
}
