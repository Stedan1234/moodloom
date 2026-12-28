// Draws a film one moment at a time and hands the pictures to ffmpeg.
//   node render.mjs <film> <V|H|S> <out.mp4>          the whole thing
//   node render.mjs <film> <V|H|S> <out.png> 1.5 4 …  only those moments
//   node render.mjs posts - <folder> [name…]          the still posts (posts.js)
// Needs SHOTS (from shoot.mjs), WEAVE and ROPE (weave.py, rope.py) and VOICE.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url)), web = path.join(here, '../../frontend');
const roots = { shots: process.env.SHOTS, weave: process.env.WEAVE, rope: process.env.ROPE, voice: process.env.VOICE, figure: process.env.FIGURE || '/none', public: web + '/public', landing: web + '/public/landing', fonts: web + '/node_modules', src: web + '/src' };
const TYPE = { js: 'text/javascript', html: 'text/html', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', svg: 'image/svg+xml' };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), [, first, ...rest] = p.split('/');
  const file = roots[first] ? path.join(roots[first], ...rest) : path.join(here, p);
  fs.readFile(file, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[file.split('.').pop()] || 'text/plain', 'cache-control': 'max-age=3600' }); r.end(b); });
}).listen(0);
await new Promise((ok) => server.on('listening', ok));
const [name, shape, out, ...moments] = process.argv.slice(2);
const FPS = Number(process.env.FPS || 30), HANDS = Number(process.env.HANDS || 3);
const url = `http://127.0.0.1:${server.address().port}/stage.html`;
const size = { V: [1080, 1920], H: [1920, 1080], S: [1080, 1080] }[shape];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
if (name === 'posts') {
  const p = await browser.newPage({ viewport: { width: 1600, height: 1400 } });
  p.on('pageerror', (e) => console.log('page:', e.message)); p.on('response', (r) => r.status() >= 400 && console.log('missing:', r.url()));
  await p.goto(url.replace('stage', 'posts')); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (const s of await p.locator('section').all()) {
    const n = await s.getAttribute('data-name'); if (moments.length && !moments.some((m) => n.includes(m))) continue;
    fs.mkdirSync(path.dirname(path.join(out, n)), { recursive: true }); await s.screenshot({ path: path.join(out, n + '.png') });
  }
  await browser.close(); server.close(); process.exit();
}
const open = async () => {
  const p = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
  p.on('pageerror', (e) => console.log('page:', e.message)); p.on('response', (r) => r.status() >= 400 && !/favicon/.test(r.url()) && console.log('missing:', r.url()));
  await p.goto(url); await p.waitForFunction(() => window.ready);
  return [p, await p.evaluate(([n, s]) => window.open_film(n, s), [name, shape])];
};
const snap = async (p, t, type) => { await p.evaluate((x) => window.seek(x), t); return p.screenshot(type === 'png' ? { type } : { type: 'jpeg', quality: 94 }); };
if (moments.length) {
  const [p] = await open();
  for (const m of moments) fs.writeFileSync(moments.length > 1 ? out.replace(/\.png$/, `-${m}.png`) : out, await snap(p, Number(m), 'png'));
} else {
  const pages = await Promise.all(Array.from({ length: HANDS }, open)), info = pages[0][1], total = Math.round(info.seconds * FPS), shots = [];
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  let next = 0, sent = 0;
  const flush = async () => { while (shots[sent]) { const b = shots[sent]; shots[sent++] = null; if (!ff.stdin.write(b)) await new Promise((ok) => ff.stdin.once('drain', ok)); } };
  let writing = Promise.resolve();
  await Promise.all(pages.map(async ([p]) => { while (next < total) { const i = next++; shots[i] = await snap(p, i / FPS); writing = writing.then(flush); } }));
  await writing; await flush(); ff.stdin.end(); await new Promise((ok) => ff.on('close', ok));
  fs.writeFileSync(out.replace(/\.mp4$/, '.json'), JSON.stringify(info));
  console.log(name, shape, total, 'pictures', sent);
}
await browser.close(); server.close();
