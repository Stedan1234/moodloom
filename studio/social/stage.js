// The stage the social videos are cut on. render.mjs asks for one moment at a
// time with seek(t), so a slow computer still gives a smooth film.
import { films } from './films.js';

const stage = document.getElementById('stage');
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const out = (a, d, x) => 1 - (1 - clamp((x - a) / d)) ** 3.4;
export const lerp = (a, b, k) => a + (b - a) * k;
// Lands, goes a touch too far, comes back.
export const spring = (a, x, stiff = 13, give = 7.5) => (x <= a ? 0 : 1 - Math.exp(-give * (x - a)) * Math.cos(stiff * (x - a)));

let waits = [];
const el = (parent, cls = '', css = {}, html = '') => {
  const n = document.createElement('div'); n.className = cls; n.innerHTML = html;
  Object.assign(n.style, css); parent.append(n); return n;
};
const pic = (parent, src, css = {}) => {
  const n = new Image(); n.src = src; Object.assign(n.style, css); parent.append(n); waits.push(n.decode()); return n;
};
const swap = (img, src) => { if (img.dataset.src !== src) { img.dataset.src = src; img.src = src; waits.push(img.decode()); } };
const place = (n, x, y, { r = 0, s = 1, o = 1, w, h } = {}) => {
  n.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s})`; n.style.opacity = o;
  n.style.visibility = o < 0.002 ? 'hidden' : '';
  if (w) n.style.width = w + 'px'; if (h) n.style.height = h + 'px';
};
const keyed = (keys, t) => {
  // [[time, value or list], ...], eased between
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [t0, a] = keys[i - 1], [t1, b] = keys[i], k = smooth(t0, t1, t);
    return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], k)) : lerp(a, b, k);
  }
  return keys.at(-1)[1];
};

// Words appear as they're said; the ones to come wait, faint.
function captions(parent, words, { x, y, w, h, size, tone = 'ink', from = 0, to = 1e9, lead = 0, top }) {
  // A sentence at a time; a long one breaks at a comma, or near its middle.
  const lines = [], size_of = (l) => l.map((q) => q[0]).join(' ').length;
  const split = (l) => {
    if (size_of(l) <= 40 || l.length < 4) return lines.push(l);
    let best = 2, score = 1e9;
    for (let i = 2; i < l.length - 1; i++) { const s = Math.abs(size_of(l.slice(0, i)) - size_of(l.slice(i))) - (/[,]$/.test(l[i - 1][0]) ? 26 : 0) + (/^(the|a|your|you|in|to|of|for|is|it|an)$/i.test(l[i - 1][0]) ? 12 : 0); if (s < score) { score = s; best = i; } }
    split(l.slice(0, best)); split(l.slice(best));
  };
  let now = [];
  words.forEach(([text, a, b], i) => { now.push([text, a + lead, b + lead]); if (/[.?!:]["”]?$/.test(text) || i === words.length - 1) { split(now); now = []; } });
  const boxes = lines.map((line) => {
    const box = el(parent, 'say', { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', fontSize: size + 'px', alignContent: top ? 'center' : 'flex-end', color: tone === 'ink' ? 'var(--ink)' : 'var(--paper)' });
    const spans = line.map(([text]) => { const s = document.createElement('span'); s.textContent = text; box.append(s); return s; });
    return { box, spans, line };
  });
  return (t) => boxes.forEach(({ box, spans, line }, i) => {
    const a = i ? line[0][1] - 0.12 : 0, b = i + 1 < boxes.length ? boxes[i + 1].line[0][1] - 0.12 : line.at(-1)[2] + 0.9;
    const on = t >= Math.max(a, from) && t < Math.min(b, to);
    box.style.visibility = on ? '' : 'hidden';
    if (!on) return;
    spans.forEach((s, j) => {
      const [, w0, w1] = line[j], next = line[j + 1]?.[1] ?? w1 + 0.25;
      const k = out(w0 - 0.06, 0.16, t), said = t >= w0 - 0.05 && t < next - 0.05;
      s.style.opacity = lerp(0.34, 1, k);
      s.style.transform = `translateY(${(1 - k) * 0.08}em)`;
      s.style.background = said ? (tone === 'ink' && getComputedStyle(parent).backgroundColor !== 'rgb(240, 185, 11)' ? 'var(--weld)' : 'var(--paper)') : 'transparent';
      s.style.color = said ? 'var(--ink)' : '';
    });
  });
}

const logs = {};
async function clip(parent, name, { x, y, w, h, map, look = [[0, [0.5, 0.5, 1]]], pointer = true }) {
  const log = (logs[name] ??= await (await fetch(`/shots/${name}/log.json`)).json());
  const win = el(parent, 'win', { width: w + 'px', height: h + 'px' });
  const inner = el(win, 'in'), img = new Image(); inner.append(img);
  const vw = log.view.width, vh = log.view.height, base = Math.max(w / vw, h / vh);
  img.style.width = vw * base + 'px';
  const arrow = el(inner, '', { width: '44px', height: '44px', transformOrigin: '0 0' }, '<svg viewBox="0 0 24 24" width="44" height="44" style="filter:drop-shadow(0 2px 3px #0006)"><path d="M4 2.5l14.6 9-6.6 1.3-3.4 6z" fill="#16201d" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>');
  const ring = el(inner, '', { width: '80px', height: '80px', margin: '-40px', borderRadius: '50%', border: '5px solid var(--weld)' });
  const at = (m) => (typeof m === 'number' ? log.start + m : Array.isArray(m) ? log.marks[m[0]] + m[1] : log.marks[m]);
  const keys = map.map(([t, m]) => [t, at(m)]);
  return { win, x, y, show(t) {
    let s = keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t >= keys[i - 1][0]) { const k = clamp((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])); s = lerp(keys[i - 1][1], keys[i][1], k); }
    let lo = 0, hi = log.frames.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (log.frames[mid][0] <= s) lo = mid; else hi = mid - 1; }
    swap(img, `/shots/${name}/${log.frames[lo][1]}`);
    const [fx, fy, z] = keyed(look, t), k = base * z;
    const ox = clamp(w / 2 - fx * vw * k, w - vw * k, 0), oy = clamp(h / 2 - fy * vh * k, h - vh * k, 0);
    inner.style.transform = `translate(${ox}px, ${oy}px) scale(${z})`;
    const p = log.path; let i = p.findIndex((q) => q[0] > s); if (i < 0) i = p.length; const q = p[Math.max(0, i - 1)];
    arrow.style.visibility = pointer ? '' : 'hidden';
    arrow.style.transform = `translate(${q[1] * base}px, ${q[2] * base}px) scale(${1 / z})`;
    const c = log.clicks.filter((v) => v <= s).at(-1), g = c ? clamp((s - c) / 0.45) : 1;
    ring.style.opacity = pointer && c ? 1 - g : 0;
    ring.style.transform = `translate(${q[1] * base}px, ${q[2] * base}px) scale(${lerp(0.3, 1.1, g) / z})`;
  } };
}

// Real yarn, rendered in Blender by weave.py.
function yarn(parent, size) {
  const box = el(parent, '', { width: size + 'px', height: size + 'px' });
  const img = new Image(); img.style.cssText = 'width:100%;height:100%'; box.append(img);
  // shadows run past the picture's edge, so the edge fades
  box.style.mask = 'linear-gradient(90deg, #0000, #000 9%, #000 91%, #0000), linear-gradient(#0000, #000 9%, #000 91%, #0000)'; box.style.maskComposite = 'intersect';
  return { box, frame(f) { swap(img, `/weave/${String(clamp(Math.round(f), 0, 165)).padStart(3, '0')}.png`); } };
}

// The next scene is pulled up into view by a rope along its top edge.
function pull(parent, colour, rope, at, bare) {
  const p = el(parent, 'panel', { background: colour, overflow: 'visible' });
  const inner = el(p, 'panel');
  const r = el(p, 'rope', { left: '-200px', right: '-200px', top: '-40px', backgroundImage: `url(/rope/${rope}.png)` });
  if (bare) r.style.display = 'none';
  waits.push(new Promise((ok) => { const i = new Image(); i.onload = i.onerror = ok; i.src = `/rope/${rope}.png`; }));
  return { inner, move(t, H) {
    const k = at <= 0 ? 1 : out(at - 0.22, 0.62, t);
    p.style.visibility = k > 0 ? '' : 'hidden';
    p.style.transform = `translateY(${(1 - k) * (H + 60)}px)`;
    r.style.opacity = k < 1 ? 1 : 0;
    r.style.backgroundPositionX = `${-k * 420}px`;
    p.style.boxShadow = k < 1 ? '0 -30px 60px #0004' : '';
    return k;
  } };
}

const tools = { el, pic, place, keyed, captions, clip, yarn, pull, swap, clamp, smooth, out, lerp, spring, figure, lips, wait: (p) => waits.push(p) };

// Sounds and lengths in films.js were placed by ear against one recording,
// whose clock is in clock.json. This carries a time over to a new recording.
async function carry(voice, words, lead) {
  const flat = (await (await fetch('clock.json')).json())[voice];
  if (!flat) return (t) => t; // this film takes every time from its own words
  const was = [0, ...flat.map((v) => v + lead)], now = [0, ...words.flatMap(([, a, b]) => [a + lead, b + lead])];
  if (was.length !== now.length) throw new Error(`${voice}: the script changed, so place its sounds again and update clock.json`);
  return (t) => {
    if (t <= 0) return t;
    let i = was.findIndex((v) => v >= t);
    if (i < 0) return now.at(-1) + t - was.at(-1);
    return lerp(now[i - 1], now[i], (t - was[i - 1]) / (was[i] - was[i - 1] || 1));
  };
}

// A small figure who turns up now and then: folders of pictures with a clear
// background, 15 a second (studio/figure makes them). Without FIGURE, nobody comes.
const LOOPS = { walk: 16, sit: 36, say: 64 }, LENGTH = { cool: 83, wave: 45, point: 49, think: 61, squint: 61, hop: 45 };
// Talking is drawn three times over, once per mouth, so his lips can follow
// the words: shut on m, b and p, wide on a and o, small on the rest.
function lips(words, lead) {
  return (t) => {
    const w = words.find(([, a, b]) => t >= a + lead - 0.04 && t < b + lead + 0.03);
    if (!w) return 'smile';
    const s = w[0].toLowerCase().replace(/[^a-z]/g, '') || 'a', c = s[Math.min(s.length - 1, Math.floor(clamp((t - lead - w[1]) / (w[2] - w[1])) * s.length))];
    return /[mbp]/.test(c) ? 'smile' : /[aoy]/.test(c) || (/[eiu]/.test(c) && w[2] - w[1] > 0.22) ? 'open' : 'small';
  };
}
function figure(parent, h, mouth = () => 'smile') {
  const w = (h * 5) / 6, box = el(parent, '', { width: w + 'px', height: h + 'px', transformOrigin: '50% 95%', zIndex: 9 });
  const img = new Image(); img.style.cssText = 'width:100%;height:100%'; box.append(img);
  return { box, w, h, act(name, s, flip, t = 0) {
    const say = name === 'talk' || name === 'say', f = Math.max(0, Math.floor(s * 15)), n = say ? f % 64 : LOOPS[name] ? f % LOOPS[name] : Math.min(f, LENGTH[name] - 1);
    // a mouth is held for two pictures, or it chatters
    swap(img, `/figure/${say ? 'say-' + mouth(Math.floor(t * 7.5) / 7.5 + 0.06) : name}/${String(n).padStart(3, '0')}.png`); img.style.transform = flip ? 'scaleX(-1)' : '';
  } };
}
// Each visit: walks in from the nearer edge, does something, walks off.
function visits(list, { W, H, mouth }) {
  const layer = el(stage, 'panel', { zIndex: 50, pointerEvents: 'none' });
  const made = list.map((v) => ({ side: 'right', h: 440, x: 0, floor: H, ...v, f: figure(layer, v.h || 440, mouth) }));
  return (t) => made.forEach((v) => {
    const { f } = v, right = v.side === 'right', home = right ? W - f.w + 40 - v.x : -40 + v.x, gone = right ? W + 30 : -f.w - 30, y = v.floor - f.h * 0.95;
    if (t < v.from || t > v.to) return place(f.box, 0, 0, { o: 0 });
    if (v.sit) { // drops onto an edge and swings his legs; the edge is where he sits, not the floor
      const g = spring(v.from, t, 12, 7), bye = smooth(v.to - 0.3, v.to, t); f.act('sit', t - v.from);
      return place(f.box, v.at, v.edge - f.h * 0.655 - (1 - g) * 160 - bye * 60, { s: 0.7 + 0.3 * g, o: Math.min(1, g * 3) * (1 - bye) });
    }
    // one thing, or [[time, thing, flip], ...] one after another
    const acting = (since) => { const [at, does, flip] = Array.isArray(v.does) ? v.does.filter((d) => d[0] <= t).at(-1) ?? v.does[0] : [since, v.does, v.flip]; f.act(does, t - at, flip, t); };
    if (v.rise) { // hops up from below, and drops out again
      const g = spring(v.from, t, 11, 7); acting(v.from);
      return place(f.box, home, y + (1 - g) * f.h + smooth(v.to - 0.35, v.to, t) * H * 0.7, { o: Math.min(1, g * 4) });
    }
    const pace = f.h * 1.02, near = Math.abs(home - gone) / pace, i = v.from + near, o = v.to - near;
    if (t < i) { f.act('walk', t - v.from, right); return place(f.box, lerp(gone, home, (t - v.from) / near), y); }
    if (t > o && !v.stay) { f.act('walk', t - o, !right); return place(f.box, lerp(home, gone, (t - o) / near), y); }
    acting(i); place(f.box, home, y);
  });
}

window.open_film = async (name, shape) => {
  const [W, H] = { V: [1080, 1920], H: [1920, 1080], S: [1080, 1080] }[shape];
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  const f = films[name];
  const words = f.voice ? await (await fetch(`/voice/${f.voice}.json`)).json() : [];
  const lead = f.lead ?? 0, when = f.voice ? await carry(f.voice, words, lead) : (t) => t;
  const picture = await f.make({ ...tools, stage, W, H, V: shape !== 'H', shape, words, when });
  const cast = (await fetch('/figure/walk/000.png')).ok && f.cast ? visits(f.cast({ words, W, H, V: shape !== 'H', when }), { W, H, mouth: lips(words, lead) }) : () => {};
  const draw = (t) => { picture(t); cast(t); };
  await document.fonts.load('680 80px Bric'); await document.fonts.load('500 30px Inst'); await document.fonts.ready;
  window.seek = async (t) => { waits = []; draw(t); await Promise.all(waits.map((p) => p.catch?.(() => {}) ?? p)); };
  await Promise.all(waits.map((p) => p.catch(() => {})));
  await window.seek(0);
  const sounds = typeof f.sounds === 'function' ? f.sounds(words) : f.sounds, seconds = typeof f.seconds === 'function' ? f.seconds(words) : f.seconds;
  return { seconds: when(seconds), W, H, sounds: (sounds || []).map(([t, ...rest]) => [when(t), ...rest]), voice: f.voice, lead };
};
window.ready = true;
