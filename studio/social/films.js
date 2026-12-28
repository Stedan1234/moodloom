// Every social video: what's on screen, and when. Times come from the words
// themselves, so a new recording re-cuts its own film.
const LEAD = 0.35;
const PAGE = (n) => `/shots/pages/${String(n).padStart(2, '0')}.png`;
const ART = ['harbour-poster', 'sea-horizon', 'cup-overhead', 'tote', 'wave-pattern', 'awning', 'kelp-illustration', 'menu-board', 'label-sheet', 'night-window', 'bag-front', 'type-specimen', 'colour-chips', 'badge-marks'];
const art = (n) => `/public/landing/${n}.webp`;

const timer = (words, lead = LEAD) => (text, n = 0) => {
  const hit = words.filter((w) => w[0].toLowerCase().replace(/[^a-z']/g, '') === text)[n];
  if (!hit) throw new Error('No such word: ' + text);
  return hit[1] + lead;
};
const spots = ({ V, W, H }) => (V
  ? { say: { x: 70, y: 210, w: 940, h: 350, size: 88 }, app: { x: 70, y: 610, w: 940, h: 1060 }, s: 'P' }
  : { say: { x: 80, y: 240, w: 590, h: 600, size: 76, top: true }, app: { x: 700, y: 214, w: 1160, h: 652 }, s: 'W' });

// The mark weaves itself, the name arrives, and what to do next.
function ending(k, parent, t0, { line = 'From loose references to a brand guide.', ask = 'Follow along. It opens soon.', fast = 1 } = {}) {
  const { el, yarn, place, out, V, W, H, spring } = k;
  const size = V ? 980 : 760, y = yarn(parent, size);
  const word = el(parent, 'word', { color: 'var(--ink)' }, 'moodloom');
  const a = el(parent, '', { font: `600 ${V ? 46 : 42}px/1.25 Inst`, width: V ? '940px' : '800px', textAlign: 'center' }, line);
  const b = el(parent, 'slip', { font: `600 ${V ? 36 : 32}px/1.2 Inst`, background: 'var(--spruce)', color: 'var(--paper)' }, ask);
  return (t) => {
    const d = (t - t0) * fast;
    y.frame(d < 0 ? 0 : 60 + d * 62);
    if (V) {
      place(y.box, (W - size) / 2, 330 + spring(t0 + 1.5 / fast, t) * -40);
      const g = out(t0 + 1.1 / fast, 0.5, t);
      place(word, (W - word.offsetWidth) / 2, 1130 + (1 - g) * 60, { o: g });
      const h = out(t0 + 1.35 / fast, 0.5, t); place(a, 70, 1310 + (1 - h) * 40, { o: h });
      const i = spring(t0 + 1.7 / fast, t); place(b, (W - b.offsetWidth) / 2, 1440, { s: i, o: Math.min(1, i * 2) });
    } else {
      place(y.box, 130, (H - size) / 2);
      const g = out(t0 + 1.1 / fast, 0.5, t); place(word, 960 + (1 - g) * 60, 390, { o: g });
      const h = out(t0 + 1.35 / fast, 0.5, t); place(a, 966, 570, { o: h }); a.style.textAlign = 'left';
      const i = spring(t0 + 1.7 / fast, t); place(b, 966, 690, { s: i, o: Math.min(1, i * 2) }); b.style.transformOrigin = '0 50%';
    }
  };
}
const endingSounds = (t0, fast = 1) => [[t0 + 0.1, 'rope', 0.9], [t0 + 0.45 / fast, 'pluck', 0], [t0 + 0.85 / fast, 'pluck', 2], [t0 + 1.25 / fast, 'pluck', 4], [t0 + 1.7 / fast, 'chord']];

// Pages of the guide, dealt onto a table one after another.
function deal(k, parent, list, { cx, cy, w }) {
  const cards = list.map(([n, at, r]) => {
    const c = k.el(parent, '', { width: w + 'px', height: (w * 9) / 16 + 'px', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 30px 60px -18px #000a, 0 2px 4px #0004' });
    k.pic(c, PAGE(n), { width: '100%', height: '100%', objectFit: 'cover' });
    return { c, at, r };
  });
  return (t) => cards.forEach(({ c, at, r }, i) => {
    const g = k.out(at - 0.12, 0.5, t), after = cards.slice(i + 1).reduce((s, q) => s + k.out(q.at - 0.12, 0.5, t), 0);
    k.place(c, cx - w / 2 + (1 - g) * 260, cy - (w * 9) / 32 + (1 - g) * 1300 - after * w * 0.12, { r: r + (1 - g) * 16, s: 1 - after * 0.045, o: g > 0 ? 1 : 0 });
  });
}

// One picture, edge to edge, always drifting a little.
function full(k, parent, src, at, until, from, to) {
  const box = k.el(parent, 'panel'), img = k.pic(box, src, { transformOrigin: '0 0' });
  return (t) => {
    const on = t >= at && t < until; box.style.visibility = on ? '' : 'hidden'; if (!on) return;
    const p = k.smooth(at - 0.6, until + 0.8, t), [fx, fy, z] = from.map((v, i) => k.lerp(v, to[i], p));
    const iw = 2008, ih = 1130, s = Math.max(k.W / iw, k.H / ih) * z;
    img.style.width = iw + 'px';
    const x = k.clamp(k.W / 2 - fx * iw * s, k.W - iw * s, 0), y = k.clamp(k.H / 2 - fy * ih * s, k.H - ih * s, 0);
    img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
}
// Words over a picture need something to sit on.
const veil = (k, parent) => k.el(parent, 'panel', { background: k.V ? 'linear-gradient(#0b1512cc 0%, #0b151299 26%, #0b151200 42%)' : 'linear-gradient(90deg, #0b1512dd 0%, #0b151299 34%, #0b151200 56%)' });

// Who turns up, when, and what he does. Small, in a corner, and not for long.
const LOW = { side: 'left', x: 10, floor: 1690, h: 460 };
const explainer = {
  voice: 'explainer', lead: LEAD, seconds: 47.6,
  cast: ({ words, V }) => {
    const T = timer(words), spot = V ? LOW : { side: 'left', x: 150, floor: 1050, h: 400 };
    return [
      { ...spot, does: 'point', flip: true, from: T('open') + 0.3, to: T('lay') - 0.1 },
      { ...spot, does: 'squint', flip: true, from: T('put') - 0.3, to: T('then') + 0.9 },
      { side: 'right', x: V ? 60 : 90, floor: V ? 1830 : 1040, h: V ? 400 : 420, does: 'wave', stay: true, from: T('moodloom', 1) + 1.7, to: 99 },
    ];
  },
  sounds: [...Array.from({ length: 20 }, (_, i) => [0.02 + i * 0.075, 'paper', 0.5]), [4.6, 'rope'], [5.6, 'paper'], [6.5, 'paper'], [6.8, 'paper'], [7.2, 'pop'], [7.5, 'pop'], [7.8, 'pop'], [9.35, 'thud'], [10.25, 'rope'], [17.2, 'rope'], [22.95, 'rope'], [27.35, 'rope'], [32.2, 'rope'], [35.3, 'paper'], [36.1, 'paper'], [37, 'paper'], [37.7, 'rope'], ...endingSounds(40.45)],
  async make(k) {
    const { stage, el, pic, place, V, W, H, words, clip, pull, captions, spring, out, smooth, lerp } = k;
    const T = timer(words), at = spots(k), M = el(stage, 'panel', { background: 'var(--wall)' });
    // forty pictures
    const [cols, rows] = V ? [5, 8] : [8, 5], gap = 14, cw = (V ? 940 : 1030) / cols, ch = (V ? 1150 : 900) / rows;
    const srcs = [...ART.map(art), ...[29, 30, 31, 32, 33, 34].flatMap((n) => [[PAGE(n), '15% 50%'], [PAGE(n), '85% 60%']]), ...[1, 3, 7, 10, 11, 16, 17, 20, 21, 24, 25, 5, 8, 36].map(PAGE)];
    const keep = [3, 9, 17, 22, 28, 36];
    const prints = Array.from({ length: 40 }, (_, i) => {
      const n = (i * 17) % 40, s = srcs[n], p = el(M, 'print', { width: cw - gap + 'px', height: ch - gap + 'px' });
      const [src, pos] = Array.isArray(s) ? s : [s, '50% 50%'];
      pic(p, src, { objectPosition: pos });
      return { p, i, x: (V ? 70 : 800) + (i % cols) * cw + gap / 2, y: (V ? 600 : 90) + Math.floor(i / cols) * ch + gap / 2, at: -0.5 + ((i * 7) % 40) * 0.046, r: Math.sin(i * 7.3) * 5 };
    });
    // the rest of it
    const B = pull(stage, '#17332d', 'madder', T('the') + 0.05), names = ['Screenshot 23.14.08.png', 'Screenshot (112).png', 'IMG_4471.jpg', 'Screenshot 09.02.51.png', 'final_ref_v2.jpeg', 'Screenshot (113).png'];
    const shots = names.map((n, i) => ({ n: el(B.inner, 'slip', { font: '600 38px/1.2 Inst' }, n), at: T('screenshots') - 0.1 + i * 0.09, r: [-4, 3, -2, 5, -3, 2][i] }));
    const talk = ['is this the blue??', 'the OTHER one', 'can you resend', ].map((n, i) => ({ n: el(B.inner, 'slip', { font: '600 44px/1.2 Inst', background: ['#5e8b3a', '#fcfcfa', '#2f5fa8'][i], color: i === 1 ? '' : '#fff', borderRadius: i === 1 ? '36px 36px 36px 8px' : '36px 36px 8px 36px', padding: '24px 36px' }, n), at: [T('three'), T('group'), T('chats')][i] - 0.05 }));
    const folder = el(B.inner, '', { width: '520px', height: '360px' }, '<svg viewBox="0 0 52 36" width="520" height="360" style="filter:drop-shadow(0 26px 40px #0008)"><path d="M2 5a3 3 0 0 1 3-3h13l5 5h24a3 3 0 0 1 3 3v21a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#c98f05"/><path d="M8 8h34v14H8z" fill="#fcfcfa"/><path d="M2 14a3 3 0 0 1 3-3h42a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="#f0b90b"/><text x="26" y="26.4" text-anchor="middle" font-family="Bric" font-weight="700" font-size="11" fill="#16201d" letter-spacing="-.4">misc</text></svg>');
    // the app
    const scene = async (rope, t0, name, map, look) => { const p = pull(stage, 'var(--wall)', rope, t0); const c = await clip(p.inner, name + at.s, { ...at.app, map, look }); return { p, c, t0 }; };
    const a0 = T('moodloom'), b0 = T('open'), c0 = T('lay'), d0 = T('then'), e0 = T('and', 3), f0 = T('on', 2);
    const scenes = [
      await scene('weld', a0, 'wall', [[a0, 0], [a0 + 0.7, 0.2], [b0, 6.6]]),
      await scene('woad', b0, 'note', [[b0 - 0.2, ['open', -0.9]], [b0 + 0.6, 'open'], [b0 + 1.1, ['type', -0.8]], [T('in', 1), 'type'], [T('useful'), 'typed'], [c0 + 0.4, 'end']], V ? [[b0 + 1, [0.5, 0.5, 1]], [b0 + 2, [0.4, 0.55, 1.18]]] : [[b0 + 1, [0.5, 0.5, 1]], [b0 + 2.1, [0.7, 0.25, 1.33]]]),
      await scene('moss', c0, 'colour', [[c0 - 0.3, ['go', -0.7]], [T('by'), 'go'], [T('put') + 0.4, ['go', 1.8]]], V ? [[0, [0.5, 0.46, 1.32]]] : [[0, [0.5, 0.45, 1.25]]]),
      { p: { inner: null }, t0: T('put') },
      await scene('cochineal', d0, 'direction', [[d0 - 0.2, 0], [T('the', 4), 'colours'], [T('share'), ['colours', 1.4]], [T('words') - 0.2, 'words'], [T('back') + 0.5, ['words', 3]]], V ? [[d0, [0.5, 0.45, 1]], [T('colours'), [0.5, 0.42, 1]], [T('words') + 0.2, [0.5, 0.42, 1]]] : [[d0, [0.55, 0.42, 1.08]], [T('words'), [0.55, 0.45, 1.12]]]),
    ];
    // four side by side is the same shot carried on, so it cuts rather than pulls
    const side = await clip(scenes[2].p.inner, 'side' + at.s, { ...at.app, map: [[T('put') - 0.2, ['side', -0.1]], [T('put') + 0.25, ['side', 0.5]], [T('by', 1), ['grey', -0.4]], [T('and', 2) + 0.05, 'grey'], [T('squint') + 0.1, 'squint'], [d0 + 0.5, ['squint', 1.6]]], look: V ? [[0, [0.5, 0.42, 1]]] : [[0, [0.5, 0.5, 1]]] });
    // the guide, then the real things
    const G = pull(stage, '#17332d', 'weld', e0), table = deal(k, G.inner, [[1, e0 + 0.35, -3], [11, T('logo'), 2.5], [16, T('colours', 1), -2], [8, T('voice'), 1.6]], V ? { cx: 540, cy: 1130, w: 980 } : { cx: 1300, cy: 560, w: 1060 });
    const R = pull(stage, '#000', 'weld', f0);
    const bits = [full(k, R.inner, PAGE(33), 0, T('bag') - 0.08, V ? [0.76, 0.3, 1.12] : [0.72, 0.6, 1.85], V ? [0.76, 0.4, 1.2] : [0.72, 0.6, 1.95]), full(k, R.inner, PAGE(33), T('bag') - 0.08, T('shop') - 0.15, V ? [0.243, 0.54, 1.25] : [0, 0.56, 2], V ? [0.243, 0.52, 1.12] : [0, 0.54, 1.85]), full(k, R.inner, PAGE(34), T('shop') - 0.15, 99, V ? [0.49, 0.56, 1.08] : [0.5, 0.5, 1], V ? [0.49, 0.62, 1.18] : [0.5, 0.5, 1.08])];
    veil(k, R.inner);
    // Wide, the words sit where the box is: let that side fall into shadow.
    const shade = !V && k.el(R.inner, '', { inset: 0, background: 'linear-gradient(90deg, #0b1512 26%, #0b151200 47%)' });
    if (shade) bits.push((t) => { shade.style.opacity = t < T('bag') - 0.08 ? 1 : 0; });
    const z0 = T('moodloom', 1), Z = pull(stage, 'var(--wall)', 'weld', z0), end = ending(k, Z.inner, z0 + 0.1);
    const dark = [B.inner, G.inner, R.inner];
    const parts = [[M, 'ink', 0, B], [B.inner, 'paper', T('the'), scenes[0].p]];
    const say = [
      captions(M, words, { ...at.say, lead: LEAD, to: T('the') + 0.5 }),
      captions(B.inner, words, { ...at.say, lead: LEAD, tone: 'paper', from: T('the') - 0.2, to: a0 + 0.4 }),
      ...scenes.filter((s) => s.c).map((s) => captions(s.p.inner, words, { ...at.say, lead: LEAD, from: s.t0 - 0.2, to: (s === scenes[0] ? b0 : s === scenes[1] ? c0 : s === scenes[2] ? d0 : e0) + 0.4 })),
      captions(G.inner, words, { ...at.say, lead: LEAD, tone: 'paper', from: e0 - 0.2, to: f0 + 0.4 }),
      captions(R.inner, words, { ...at.say, lead: LEAD, tone: 'paper', from: f0 - 0.2, to: z0 + 0.4 }),
    ];
    return (t) => {
      const six = smooth(T('about') - 0.1, T('six') + 0.25, t);
      prints.forEach(({ p, i, x, y, at: a, r }) => {
        const g = out(a, 0.5, t), kept = keep.includes(i);
        place(p, x, y - (1 - g) * 900, { r: r * (1.2 - 0.2 * g) + (1 - g) * 30, o: g > 0 ? 1 : 0, s: kept ? 1 + six * 0.1 : 1 - six * 0.04 });
        p.style.filter = kept || !six ? '' : `grayscale(${six}) opacity(${1 - six * 0.78})`; p.style.zIndex = kept ? 2 : 1;
      });
      B.move(t, H);
      shots.forEach(({ n, at: a, r }, i) => { const g = spring(a, t); place(n, (V ? 90 : 800) + (i % 2) * (V ? 330 : 420) + (i * 37) % 60, (V ? 640 : 130) + i * 82 + (1 - g) * 80, { r, s: 0.7 + 0.3 * g, o: Math.min(1, g * 2) }); });
      talk.forEach(({ n, at: a }, i) => { const g = spring(a, t); place(n, (V ? [470, 110, 400] : [1320, 860, 1290])[i], (V ? 1160 : 610) + i * (V ? 118 : 105), { s: 0.6 + 0.4 * g, o: Math.min(1, g * 2) }); });
      const m = spring(T('misc') - 0.15, t, 15, 8); place(folder, V ? 280 : 1060, V ? 1040 : 330, { r: -5 * m, s: 0.5 + 0.7 * m, o: Math.min(1, m * 2) });
      for (const s of scenes) if (s.c) { s.p.move(t, H); const on = t > s.t0 - 0.3 && t < (scenes[scenes.indexOf(s) + 1]?.t0 ?? e0) + 0.6; if (on) { place(s.c.win, at.app.x, at.app.y); s.c.show(t); } }
      const sd = out(T('put') - 0.15, 0.35, t); place(side.win, at.app.x, at.app.y + (1 - sd) * 500, { o: sd }); if (t > T('put') - 0.3 && t < d0 + 0.6) side.show(t);
      G.move(t, H); table(t); R.move(t, H); bits.forEach((b) => b(t));
      Z.move(t, H); if (t > z0 - 0.4) end(t);
      say.forEach((s) => s(t));
    };
  },
};

const reveal = {
  voice: 'reveal', lead: LEAD, seconds: 32.4,
  sounds: [[0.05, 'thud'], ...Array.from({ length: 7 }, (_, i) => [2.6 + i * 0.16, 'paper', 0.6]), [5.3, 'pop'], [5.5, 'pop'], ...[[0.1, 'rope', 1.6], [3.55, 'thud'], [3.55, 'pluck', 0], [4.75, 'thud'], [4.75, 'pluck', 1], [6.05, 'thud'], [6.05, 'pluck', 2], [10.6, 'rope', 1.2], [12.35, 'pluck', 2], [13.2, 'pluck', 3], [14.1, 'pluck', 4], [15.75, 'chord'], [18.0, 'paper'], [18.5, 'paper'], [19.0, 'paper'], [19.5, 'paper'], [20.4, 'chord']].map(([t, ...rest]) => [t + 8, ...rest])],
  async make(k) {
    const { stage, el, place, V, W, H, words, clip, yarn, captions, spring, out, smooth, lerp, pic, wait } = k;
    // First, what it is. Then what its mark means.
    const first = words.findIndex((w) => w[0] === 'Every'), rest = words.slice(first), T = timer(rest), F = timer(words.slice(0, first)), o = T('every') - LEAD;
    const O = el(stage, 'panel', { background: 'var(--spruce)' }), name = el(O, 'word', { color: 'var(--paper)', fontSize: (V ? 208 : 150) + 'px' }, 'moodloom');
    const [gx, gy, cw, ch] = V ? [70, 610, 313, 330] : [800, 130, 350, 270];
    const kept = ['harbour-poster', 'cup-overhead', 'wave-pattern', 'tote', 'awning', 'badge-marks', ...(V ? [] : ['night-window', 'colour-chips', 'kelp-illustration'])].map((n, i) => { const p = el(O, 'print', { width: cw - 18 + 'px', height: ch - 18 + 'px' }); pic(p, art(n)); return p; });
    const whys = ['The sign could be this plain', 'Open the video on something this still'].map((n, i) => el(O, 'slip', { font: `600 ${V ? 36 : 32}px/1.2 Inst`, background: 'var(--weld)' }, n));
    const intro = captions(O, words.slice(0, first), { ...spots(k).say, lead: LEAD, tone: 'paper' });
    const P = k.pull(stage, 'var(--wall)', 'weld', o + LEAD - 0.1), S = P.inner;
    // loose threads: the landing page's own loom, before anything is woven
    const cv = document.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%'; S.append(cv);
    const haze = el(S, 'panel', { background: V ? 'linear-gradient(#e7e9e5 27%, #e7e9e500 40%)' : 'linear-gradient(90deg, #e7e9e5 36%, #e7e9e500 48%)' });
    const { default: createLoom } = await import('/src/landing/loom.js');
    let loom; await new Promise((ok) => { loom = createLoom(cv, { onReady: ok }); setTimeout(ok, 6000); }); loom.resize();
    const size = V ? 1080 : 980, y = yarn(S, size), yx = V ? 0 : 850, yy = V ? 560 : 50;
    const label = (text, i) => el(S, 'slip', { font: `650 ${V ? 38 : 34}px/1.1 Inst`, color: '#fcfcfa', background: 'var(--spruce)' }, text);
    const tags = ['What you collect', 'Why you kept it', 'What you were asked for'].map(label), tw = [T('what'), T('why'), T('what', 1)];
    const one = el(S, 'slip', { font: `650 ${V ? 40 : 36}px/1.1 Inst`, background: 'var(--weld)' }, 'One decision');
    // and the same thing, in the app
    const box = V ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 }, s = V ? 'P' : 'W', w0 = T('also') - 0.1, step = (T('moodloom') - w0) / 4;
    const app = el(stage, 'panel', { background: 'var(--spruce)' });
    const cuts = [];
    const frame = V ? { x: 70, y: 640, w: 940, h: 1000 } : { x: 700, y: 214, w: 1160, h: 652 };
    cuts.push(await clip(app, 'wall' + s, { ...frame, pointer: false, map: [[w0, 1], [w0 + step, 2.6]] }));
    cuts.push(await clip(app, 'note' + s, { ...frame, pointer: false, map: [[w0 + step, ['type', 1.5]], [w0 + 2 * step, 'typed']], look: [[0, V ? [0.4, 0.55, 1.18] : [0.7, 0.25, 1.33]]] }));
    cuts.push(await clip(app, 'pdf' + s, { ...frame, pointer: false, map: [[w0 + 2 * step, 'select'], [w0 + 3 * step, ['select', 1.9]]], look: [[0, V ? [0.5, 0.22, 1.35] : [0.36, 0.42, 1.3]]] }));
    const last = el(app, '', { width: frame.w + 'px', height: (frame.w * 9) / 16 + 'px', borderRadius: '16px', overflow: 'hidden' }); pic(last, PAGE(33), { width: '100%' });
    const Z = el(stage, 'panel', { background: 'var(--wall)' }), z0 = T('moodloom'), y2 = yarn(Z, V ? 980 : 760);
    const word = el(Z, 'word', {}, 'moodloom'), line = el(Z, '', { font: `600 ${V ? 46 : 42}px/1.25 Inst`, width: '940px', textAlign: V ? 'center' : 'left' }, 'From loose references to a brand guide.');
    const big = V ? { x: 70, y: 210, w: 940, h: 350, size: 96 } : { x: 80, y: 240, w: 740, h: 600, size: 88, top: true };
    const say = [captions(S, rest, { ...big, lead: LEAD, to: w0 }), captions(app, rest, { ...(V ? big : spots(k).say), lead: LEAD, tone: 'paper', from: w0 - 2, to: z0 - 0.02 })];
    return (t) => {
      P.move(t, H);
      if (t < o + 1) {
        const n = spring(-0.1, t, 11, 7); place(name, V ? (W - name.offsetWidth) / 2 : 80, (V ? 1390 : 800) + (1 - n) * 80, { s: 0.9 + 0.1 * n });
        kept.forEach((p, i) => { const g = spring(F('everything') - 0.15 + i * 0.13, t, 11, 7), c = 3; place(p, gx + (i % c) * cw, gy + Math.floor(i / c) * ch + (1 - g) * 500, { r: Math.sin(i * 5.1) * 3 + (1 - g) * 14, o: Math.min(1, g * 2) }); });
        whys.forEach((n, i) => { const g = spring(F('why') - 0.05 + i * 0.2, t); place(n, gx + (V ? [20, 260][i] : [40, 330][i]), gy + (V ? [235, 545][i] : [190, 460][i]), { r: [-3, 2][i], s: 0.7 + 0.3 * g, o: Math.min(1, g * 2) }); });
        intro(t);
      }
      const gone = smooth(o + 2.5, o + 3.2, t);
      haze.style.opacity = 1 - gone; cv.style.opacity = 1 - gone; cv.style.transform = `translateY(${gone * 160}px)`;
      if (t < o + 3.3) { const u = Math.max(0, t - o); loom.resize(); loom.still(V ? lerp(0.45, 1.05, u / 3.2) : lerp(0.3, 1.0, u / 3.2), 3 + u * 1.6); }
      // three drops, each on its line; then a pull per crossing
      const f = t < tw[1] - 0.45 ? k.clamp((t - tw[0] + 0.35) * 26, 0, 20) : t < tw[2] - 0.45 ? 20 + k.clamp((t - tw[1] + 0.45) * 26, 0, 20) : t < T('then') ? 40 + k.clamp((t - tw[2] + 0.45) * 26, 0, 20)
        : k.keyed([[T('then'), 60], [T('runs'), 66], [T('over') + 0.15, 88], [T('under') + 0.2, 110], [T('over', 1) + 0.35, 146], [T('now'), 160], [T('holds') + 1, 165]], t);
      y.frame(f);
      const hold = spring(T('holds') - 0.05, t, 16, 6);
      place(y.box, yx, yy, { s: 1 + 0.045 * hold + 0.0025 * (t - o), o: t < tw[0] - 0.36 ? 0 : 1 });
      const away = smooth(T('then') - 0.2, T('then') + 0.25, t);
      tags.forEach((n, i) => { const g = spring(tw[i] + 0.12, t); const cx = yx + size * (0.324 + i * 0.176); n.style.transformOrigin = '50% 0';
        place(n, V ? 0 : 0, 0, { o: 0 }); const px = V ? [90, 330, 540][i] : cx - n.offsetWidth / 2 + [-120, 0, 120][i]; place(n, px, yy + size * 0.8 + i * (V ? 92 : 62) + (1 - g) * 50 + away * 60, { r: [-2, 1.5, -1][i], s: 0.7 + 0.3 * g, o: Math.min(1, g * 2) * (1 - away) }); });
      const d = spring(T('decision'), t); place(one, V ? 90 : yx + 40, yy + size * 0.83 + (1 - d) * 40, { r: -3, s: 0.7 + 0.3 * d, o: Math.min(1, d * 2) * (1 - smooth(T('holds') + 0.5, T('holds') + 0.8, t)) });
      const on = t >= w0 && t < z0; app.style.visibility = on ? '' : 'hidden';
      if (on) {
        cuts.forEach((c, i) => { const a = w0 + i * step, live = t >= a && t < a + step; const g = out(a, 0.28, t); place(c.win, frame.x, frame.y + (1 - g) * 120, { o: live ? 1 : 0, r: (1 - g) * [2, -2, 2][i] }); if (live) c.show(t); });
        const a = w0 + 3 * step, g = out(a, 0.28, t); place(last, frame.x, frame.y + (V ? 200 : 50) + (1 - g) * 120, { o: t >= a ? 1 : 0 });
      } else { cuts.forEach((c) => place(c.win, 0, 0, { o: 0 })); place(last, 0, 0, { o: 0 }); }
      Z.style.visibility = t >= z0 ? '' : 'hidden';
      if (t >= z0) {
        y2.frame(150 + (t - z0) * 25); const p = spring(z0, t, 10, 7), g = out(z0 + 0.1, 0.5, t), h = out(z0 + 0.5, 0.5, t);
        if (V) { place(y2.box, 50, 330, { s: 0.92 + 0.08 * p }); place(word, (W - word.offsetWidth) / 2, 1130 + (1 - g) * 60, { o: g }); place(line, 70, 1310 + (1 - h) * 40, { o: h }); }
        else { place(y2.box, 130, 160, { s: 0.92 + 0.08 * p }); place(word, 960 + (1 - g) * 60, 420, { o: g }); place(line, 966, 600, { o: h }); }
      }
      say.forEach((q) => q(t));
    };
  },
};

// Who made it and why: the maker's own story, then the thing itself.
const DYES = ['#c4472e', '#2f5fa8', '#d9a300', '#5e8b3a', '#b5578a', '#6a5aa0', '#d9793a'];
const TABS = ['Pinterest', 'YouTube', 'Instagram', 'poster ideas', 'shop signs', 'nice blue', 'serif fonts', 'packaging', 'this one!!', 'cup sleeves', 'that wave', 'saved'];
function strip(k, parent, w, h) { // a browser's row of tabs, squeezed as they pile up
  const row = k.el(parent, '', { width: w + 'px', height: h + 'px', overflow: 'hidden' }), all = Array.from({ length: 46 }, (_, i) => {
    const n = k.el(row, '', { height: h + 'px', background: 'var(--paper)', borderRadius: '14px 14px 0 0', overflow: 'hidden', font: `600 ${h * 0.4}px/${h}px Inst`, whiteSpace: 'nowrap', color: 'var(--ink)' });
    k.el(n, '', { left: h * 0.24 + 'px', top: h * 0.33 + 'px', width: h * 0.34 + 'px', height: h * 0.34 + 'px', borderRadius: '30%', background: DYES[i % 7] });
    const label = k.el(n, '', { left: h * 0.78 + 'px' }, TABS[i % TABS.length]); return { n, label };
  });
  return { row, all, show(count) { const each = Math.min(h * 3.9, w / Math.max(count, 0.01)); all.forEach(({ n, label }, i) => { const g = k.clamp(count - i); n.style.transform = `translate(${i * each}px, ${(1 - g) * h}px)`; n.style.width = Math.max(4, each - 4) + 'px'; n.style.visibility = g ? '' : 'hidden'; n.style.opacity = i >= Math.ceil(count) - 1 ? 1 : 0.72; label.style.opacity = k.smooth(h, h * 2, each); }); } };
}
const intro = {
  voice: 'intro', lead: LEAD, seconds: (words) => words.at(-1)[2] + LEAD + 3.6,
  cast: ({ words, V }) => {
    const T = timer(words);
    return [
      { side: 'left', x: V ? 0 : 60, floor: V ? 1840 : 1050, h: V ? 520 : 470, from: -9, to: T('this') + 0.35, does: [[0, 'talk'], [T('sit'), 'think', true], [T('it') - 0.1, 'squint', true], [T('so', 1) - 0.1, 'talk']] },
      { side: 'right', x: V ? 230 : 180, floor: V ? 1800 : 1040, h: V ? 860 : 760, rise: true, from: T("i'm") - 0.05, to: T('come') + 0.2, does: [[T("i'm") - 0.15, 'wave'], [T('because'), 'talk']] },
    ];
  },
  sounds: (words) => {
    const T = timer(words), z = T('come') - 0.1;
    return [[T('pinterest'), 'click'], [T('youtube'), 'click'], [T('instagram'), 'click'], [T('another'), 'click'], ...Array.from({ length: 14 }, (_, i) => [T('another', 1) + i * 0.1, 'click', 0.5]), [T('sit'), 'paper'], ...Array.from({ length: 12 }, (_, i) => [T('all') - 0.2 + i * 0.13, 'paper', 0.6]), [T('laptop') + 0.42, 'thud', 1.4], [T('this') - 0.1, 'rope', 1.2], [T('moodloom'), 'thud'], [T('on') - 0.1, 'rope'], [T("client's"), 'paper'], [T('and', 2), 'paper'], [T('see'), 'paper'], [T('and', 3), 'rope'], [T('decided'), 'paper'], [T('turn'), 'paper'], [T('into'), 'paper'], [T("i'm") - 0.1, 'rope'], [T('open', 1), 'thud'], ...endingSounds(z + 0.1)];
  },
  async make(k) {
    const { stage, el, pic, place, V, W, H, words, clip, pull, captions, spring, out, smooth, lerp, yarn, clamp } = k;
    const T = timer(words), at = spots(k), M = el(stage, 'panel', { background: '#d5dad6' }), dusk = el(M, 'panel', { background: 'var(--spruce)' });
    // the laptop
    const lap = V ? { x: 90, y: 660, w: 900, h: 760 } : { x: 760, y: 170, w: 1060, h: 690 };
    const lid = el(M, '', { left: lap.x + 'px', top: lap.y + 'px', width: lap.w + 'px', height: lap.h + 'px', background: '#101715', borderRadius: '34px 34px 10px 10px', transformOrigin: '50% 100%', boxShadow: '0 40px 80px -30px #16201d80' });
    const back = el(lid, '', { inset: '0', background: 'linear-gradient(#aeb6b1, #8d9791)', borderRadius: '34px 34px 10px 10px' });
    const screen = el(lid, '', { left: '22px', top: '22px', width: lap.w - 44 + 'px', height: lap.h - 50 + 'px', background: '#c3cac5', borderRadius: '16px', overflow: 'hidden' });
    const base = el(M, '', { left: lap.x - 60 + 'px', top: lap.y + lap.h - 4 + 'px', width: lap.w + 120 + 'px', height: '40px', background: 'linear-gradient(#dfe4e0, #9aa49e)', borderRadius: '6px 6px 30px 30px', boxShadow: '0 40px 50px -16px #16201d66' });
    el(base, '', { left: '50%', width: '180px', marginLeft: '-90px', height: '12px', background: '#8d9791', borderRadius: '0 0 12px 12px' });
    const sw = lap.w - 44, sh = lap.h - 50, tabs = strip(k, screen, sw - 24, V ? 62 : 58); tabs.row.style.left = '12px'; tabs.row.style.top = '14px';
    const top = (V ? 62 : 58) + 14, page = el(screen, '', { left: 0, top: top + 'px', width: sw + 'px', height: sh - top + 'px', background: 'var(--paper)', overflow: 'hidden' });
    const view = el(page, '', { left: '24px', top: '24px', width: sw - 48 + 'px', height: sh - top - 48 + 'px', borderRadius: '14px', overflow: 'hidden' }), seen = ART.map((n) => pic(view, art(n), { width: '100%', height: '100%', objectFit: 'cover' }));
    const blank = el(page, '', { inset: 0, background: '#eceeea' }), sheet = el(blank, '', { left: '11%', top: '12%', width: '78%', height: '76%', background: '#fff', boxShadow: '0 6px 24px #16201d26' }), cursor = el(sheet, '', { left: '9%', top: '12%', width: '6px', height: '84px', background: 'var(--ink)' });
    // tabs open slowly, then all at once
    const opened = [[0, 1], [T('pinterest') - 0.2, 1], [T('pinterest') + 0.1, 2], [T('youtube') - 0.05, 2], [T('youtube') + 0.2, 3], [T('instagram') - 0.05, 3], [T('instagram') + 0.2, 4], [T('another') - 0.05, 4], [T('another') + 0.3, 6], [T('another', 1) - 0.05, 7], [T('then'), 24], [T('it') - 0.1, 26], [T('laptop'), 46]];
    // everything he saved, off the screen and across the floor
    const mess = Array.from({ length: V ? 16 : 14 }, (_, i) => { const p = el(M, 'print', { width: (V ? 250 : 236) + 'px', height: (V ? 300 : 270) + 'px', zIndex: 2 }); pic(p, art(ART[i % 14]));
      const c = V ? 4 : 5; return { p, x: V ? 10 + (i % c) * 268 + Math.sin(i * 9) * 34 : 690 + (i % c) * 232 + Math.sin(i * 9) * 30, y: V ? 590 + Math.floor(i / c) * 290 + Math.cos(i * 7) * 40 : 60 + Math.floor(i / c) * 320 + Math.cos(i * 7) * 36, r: Math.sin(i * 4.7) * 17, at: (i < 8 ? T('all') - 0.2 + i * 0.13 : T('it') - 0.1 + (i - 8) * 0.13) }; });
    // the name
    const n0 = T('this') - 0.1, N = pull(stage, 'var(--wall)', 'weld', n0), ys = V ? 1000 : 780, y = yarn(N.inner, ys), word = el(N.inner, 'word', { fontSize: (V ? 208 : 190) + 'px' }, 'moodloom'), line = el(N.inner, '', { font: `600 ${V ? 50 : 44}px/1.25 Inst`, width: V ? '940px' : '820px', textAlign: V ? 'center' : 'left' }, 'Everything for one project, on one wall.');
    // the thing itself
    const a0 = T('on') - 0.05, p0 = T("client's") - 0.1, b0 = T('and', 2) - 0.05, c0 = T('see') - 0.05, d0 = T('and', 3), s0 = T("i'm") - 0.1, z0 = T('come') - 0.1;
    const A = pull(stage, 'var(--wall)', 'woad', a0), f = { ...at.app, pointer: false };
    const cuts = [
      [a0, await clip(A.inner, 'wall' + at.s, { ...f, map: [[a0, 0.4], [p0, 4.4]] })],
      [p0, await clip(A.inner, 'pdf' + at.s, { ...f, map: [[p0, 'select'], [b0, ['select', 1.2]]], look: [[0, V ? [0.5, 0.22, 1.3] : [0.36, 0.42, 1.3]]] })],
      [b0, await clip(A.inner, 'note' + at.s, { ...f, map: [[b0, ['type', -0.2]], [T('it', 1), 'typed']], look: [[0, V ? [0.4, 0.55, 1.18] : [0.7, 0.25, 1.33]]] })],
      [c0, await clip(A.inner, 'side' + at.s, { ...at.app, map: [[c0, ['side', 0.4]], [T('together'), ['grey', -0.5]], [T('see', 1), 'grey'], [T("doesn't") - 0.1, 'squint'], [d0 + 0.4, ['squint', 0.35]]], look: [[0, V ? [0.5, 0.42, 1] : [0.5, 0.5, 1]]] })],
    ];
    const G = pull(stage, 'var(--spruce)', 'weld', d0), table = deal(k, G.inner, [[1, d0 + 0.35, -3], [11, T('decided'), 2.5], [16, T('turn'), -2], [20, T('into'), 1.6]], V ? { cx: 540, cy: 1130, w: 980 } : { cx: 1300, cy: 560, w: 1060 });
    const cup = el(G.inner, 'panel'), real = full(k, cup, PAGE(33), T('brand') - 0.05, 99, V ? [0.76, 0.3, 1.12] : [0.72, 0.6, 1.85], V ? [0.76, 0.4, 1.2] : [0.72, 0.6, 1.95]), dim = veil(k, cup);
    if (!V) el(cup, '', { inset: 0, background: 'linear-gradient(90deg, #0b1512 26%, #0b151200 47%)' });
    // the person
    const Y = pull(stage, 'var(--weld)', 'spruce', s0), who = el(Y.inner, 'slip', { font: `650 ${V ? 40 : 36}px/1.2 Inst` }, 'Stedan Ampofo. Product engineer, Accra.'), tw = V ? 940 : 1000, many = strip(k, Y.inner, tw, 84), one = el(Y.inner, '', { width: '430px', height: '84px', background: 'var(--spruce)', color: 'var(--paper)', borderRadius: '18px 18px 0 0', font: '650 38px/84px Inst', textAlign: 'center' }, 'One wall');
    const rule = el(Y.inner, '', { width: tw + 'px', height: '10px', background: 'var(--ink)', borderRadius: '5px' }), tx = V ? 70 : 80, ty = V ? 660 : 720;
    const Z = pull(stage, 'var(--wall)', 'weld', z0), end = ending(k, Z.inner, z0 + 0.1, { line: 'One wall for everything you saved, and why.' });
    const cap = (p, from, to, tone = 'ink') => captions(p, words, { ...at.say, lead: LEAD, from, to, tone });
    const day = cap(M, 0, T('laptop') + 0.42), night = cap(M, T('so', 1) - 0.2, n0 + 0.5, 'paper');
    const say = [day, night, cap(A.inner, a0 - 0.1, d0 + 0.4), cap(G.inner, d0 - 0.2, s0 + 0.4, 'paper'), cap(Y.inner, s0 - 0.2, z0 + 0.4)];
    return (t) => {
      if (t < n0 + 0.6) {
        const count = k.keyed(opened, t); tabs.show(count);
        const pick = Math.floor(count) % 14; seen.forEach((n, i) => { n.style.opacity = i === pick ? 1 : 0; });
        const stuck = t > T('sit') - 0.1; blank.style.opacity = stuck ? 1 : 0; cursor.style.opacity = Math.floor(t * 2) % 2 ? 0 : 1;
        const shut = clamp((t - T('laptop') - 0.02) / 0.42) ** 2.2; // it falls faster than he pushes
        lid.style.transform = `perspective(2200px) rotateX(${-shut * 90}deg)`; lid.style.opacity = shut >= 1 ? 0 : 1; back.style.opacity = 0;
        const thump = spring(T('laptop') + 0.44, t, 30, 14); base.style.transform = `translateY(${t > T('laptop') + 0.44 ? (1 - thump) * 14 : 0}px)`;
        const fall = Math.max(0, t - T('laptop') - 0.3);
        mess.forEach(({ p, x, y: py, r, at: a }, i) => { const g = spring(a, t, 10, 7); place(p, lerp(lap.x + lap.w / 2 - 120, x, g), lerp(lap.y + 260, py, g) + fall ** 2 * 5200 * (1 + (i % 4) * 0.12), { r: r * g + fall * (i % 2 ? 60 : -60), s: 0.3 + 0.7 * g, o: Math.min(1, g * 3) * (fall < 0.8 ? 1 : 0) }); });
        dusk.style.opacity = smooth(T('laptop') + 0.3, T('laptop') + 0.7, t);
      }
      N.move(t, H);
      if (t > n0 - 0.4 && t < a0 + 0.6) {
        y.frame(50 + Math.max(0, t - n0) * 62); const p = spring(T('moodloom') - 0.1, t, 11, 7), g = out(T('everything', 1) - 0.1, 0.45, t);
        if (V) { place(y.box, 40, 270); place(word, (W - word.offsetWidth) / 2, 1210 + (1 - p) * 80, { s: 0.85 + 0.15 * p, o: Math.min(1, p * 2) }); place(line, 70, 1460 + (1 - g) * 40, { o: g }); }
        else { place(y.box, 90, 150); place(word, 890, 380 + (1 - p) * 70, { s: 0.85 + 0.15 * p, o: Math.min(1, p * 2) }); place(line, 902, 600 + (1 - g) * 40, { o: g }); }
      }
      A.move(t, H);
      cuts.forEach(([a, c], i) => { const b = cuts[i + 1]?.[0] ?? d0 + 0.6, live = t >= a - (i ? 0 : 0.4) && t < b, g = i ? out(a, 0.28, t) : 1; place(c.win, at.app.x, at.app.y + (1 - g) * 120, { o: live ? 1 : 0, r: (1 - g) * 2 }); if (live) c.show(t); });
      G.move(t, H); table(t); real(t); dim.style.opacity = 1; cup.style.visibility = t >= T('brand') - 0.05 ? '' : 'hidden';
      Y.move(t, H);
      if (t > s0 - 0.4) {
        const w = spring(T('stedan') - 0.05, t); place(who, V ? 70 : 80, V ? 610 : 700, { r: -2 * w, s: 0.7 + 0.3 * w, o: Math.min(1, w * 2) * (1 - smooth(T('if') - 0.2, T('if') + 0.05, t)) });
        // forty-six of them, then one
        const n = lerp(0, 46, smooth(T('if') - 0.1, T('tabs') + 0.1, t)), fold = smooth(T('right') - 0.1, T('now') + 0.05, t), pop = spring(T('now') - 0.05, t, 14, 8);
        many.show(n); place(many.row, tx, ty, { o: n > 0 ? 1 - smooth(0.85, 1, fold) : 0 }); many.row.style.transformOrigin = '0 100%'; many.row.style.transform += ` scaleX(${1 - fold * 0.57})`;
        place(rule, tx, ty + 82, { o: clamp(n) }); place(one, tx, ty, { s: 0.85 + 0.15 * pop, o: Math.min(1, pop * 3) }); one.style.transformOrigin = '0 100%';
      }
      Z.move(t, H); if (t > z0 - 0.4) end(t);
      say.forEach((q) => q(t));
    };
  },
};

// The mark and nothing else: for the start or end of anything.
const sting = {
  seconds: 5.2,
  sounds: [[0.32, 'thud'], [0.32, 'pluck', 0], [0.78, 'thud'], [0.78, 'pluck', 1], [1.24, 'thud'], [1.24, 'pluck', 2], [1.5, 'rope', 1.1], [2.05, 'pluck', 2], [2.45, 'pluck', 3], [2.9, 'pluck', 4], [3.2, 'chord']],
  async make(k) {
    const { stage, el, yarn, place, out, W, H, V, spring, shape } = k;
    const S = el(stage, 'panel', { background: 'var(--wall)' }), size = shape === 'V' ? 1080 : shape === 'S' ? 900 : 820, y = yarn(S, size), word = el(S, 'word', { fontSize: (shape === 'V' ? 176 : 140) + 'px' }, 'moodloom');
    const top = (H - size) / 2 - (shape === 'V' ? 150 : 90);
    return (t) => {
      y.frame(t < 1.5 ? t * 42 : 60 + (t - 1.5) * 60);
      place(y.box, (W - size) / 2, top + 60 * (1 - spring(2.8, t, 10, 6)), { s: 1 + 0.004 * t });
      const g = out(2.95, 0.55, t); place(word, (W - word.offsetWidth) / 2, top + size * 0.855 + (1 - g) * 60, { o: g });
    };
  },
};

// The series: one idea each, useful whether or not you ever open the app.
const TINT = { weld: ['#f0b90b', 'ink'], madder: ['#b83f27', 'paper'], woad: ['#2f5fa8', 'paper'], moss: ['#41672a', 'paper'], cochineal: ['#96406f', 'paper'], verdigris: ['#1f6f6a', 'paper'] };
const part = (n, voice, length, dye, rope, sounds, body, cast) => ({
  cast,
  voice, lead: LEAD, seconds: length + LEAD + 3.1, sounds: [...sounds, ...endingSounds(length + LEAD + 0.25, 1.35)],
  async make(k) {
    const [bg, tone] = TINT[dye], over = k.when(length + LEAD), T = timer(k.words), S = k.el(k.stage, 'panel', { background: bg });
    const app = { x: 70, y: 610, w: 940, h: 1060 };
    const tag = k.el(S, 'slip', { font: '650 34px/1.1 Inst', left: '70px', top: '128px', padding: '14px 24px' }, `Loose threads <span style="position:static;color:var(--mute)">${n} of 6</span>`);
    const run = await body({ ...k, S, T, app, bg, tone });
    const say = k.captions(S, k.words, { x: 58, y: 210, w: 960, h: 350, size: 92, tone, lead: LEAD, to: over + 0.6 });
    const z0 = over + 0.25, Z = k.pull(k.stage, 'var(--wall)', rope, z0), end = ending(k, Z.inner, z0, { fast: 1.35 });
    return (t) => { run(t); say(t); tag.style.transform = `rotate(${-1.5 * k.spring(0, t)}deg)`; Z.move(t, k.H); if (t > z0 - 0.4) end(t); };
  },
});
// A paper note, written out large.
const note = (k, text, size = 74) => k.el(k.S, '', { width: '860px', padding: '64px 60px', background: 'var(--paper)', borderRadius: '20px', font: `650 ${size}px/1.1 Bric`, letterSpacing: '-.03em', color: 'var(--ink)', boxShadow: '0 40px 70px -24px #000a' }, text);
const frame = (k, src, w, h) => { const p = k.el(k.S, 'print', { width: w + 'px', height: h + 'px' }); k.pic(p, src, { inset: '18px', width: w - 36 + 'px', height: h - 36 + 'px' }); return p; };

const why = part(1, 'why', 17.1, 'weld', 'spruce', [[0.05, 'paper'], [3.95, 'rope'], [12.3, 'paper'], [15.6, 'thud'], [15.6, 'pluck', 2]], async (k) => {
  const { T, app, place, spring, out, smooth, S } = k;
  const p = frame(k, art('harbour-poster'), 760, 1000);
  const c = await k.clip(S, 'noteP', { ...app, map: [[T('so'), ['open', -0.8]], [T('write') + 0.5, 'open'], [T('one'), ['type', -0.9]], [T('two'), 'type'], [T('plain') + 0.3, 'typed'], [T('three') + 0.3, 'end']], look: [[T('one') - 0.4, [0.5, 0.5, 1]], [T('one') + 0.7, [0.4, 0.55, 1.18]]] });
  const q = frame(k, art('harbour-poster'), 760, 1000), n = note(k, 'Two colours, one shape. The sign could be this plain.');
  return (t) => {
    const a = spring(-0.25, t, 9, 5), away = smooth(T('so') - 0.25, T('so') + 0.2, t);
    place(p, 160 - away * 1100, 640 + (1 - a) * 300, { r: 3 * a - away * 14 + Math.sin(t * 1.4) * 0.5, o: away < 1 ? 1 : 0 });
    const g = out(T('so') - 0.2, 0.5, t) * (1 - smooth(T('three') - 0.3, T('three') + 0.1, t));
    place(c.win, app.x, app.y + (1 - g) * 1400, { o: g > 0 ? 1 : 0 }); if (g > 0) c.show(t);
    const b = spring(T('three') - 0.05, t, 9, 6); place(q, 160, 640 + (1 - b) * 1300, { r: -2.5, o: t > T('three') - 0.1 ? 1 : 0 });
    const dull = smooth(T('only') - 0.1, T('picture', 1) + 0.2, t); q.style.filter = `grayscale(${dull * 0.9}) brightness(${1 - dull * 0.12})`;
    const d = spring(T('the', 1) - 0.05, t, 11, 7); place(n, 110, 980 + (1 - d) * 900, { r: 2.5 * d, o: d > 0 ? 1 : 0 });
  };
}, ({ words }) => { const T = timer(words); return [{ ...LOW, does: 'think', flip: true, from: 0.25, to: T('so') + 0.5 }]; });

const squint = part(2, 'squint', 15.8, 'woad', 'weld', [[4.7, 'paper'], [7.2, 'click'], [8.8, 'click'], [14.7, 'pluck', 4]], async (k) => {
  const { T, app, place, out, S, spring } = k;
  const c = await k.clip(S, 'sideP', { ...app, map: [[0, 0], [T('put'), 'picked'], [T('side'), 'side'], [T('take'), ['grey', -0.8]], [T('colour'), 'grey'], [T('now'), ['squint', -0.7]], [T('squint'), 'squint'], [T('shapes'), ['squint', 1.4]], [30, ['squint', 2.8]]], look: [[0, [0.5, 0.48, 1.28]], [T('put') - 0.2, [0.5, 0.48, 1.28]], [T('side') + 0.2, [0.5, 0.42, 1]]] });
  const ring = k.el(S, '', { border: '12px solid var(--weld)', borderRadius: '30px' });
  return (t) => { const g = out(-0.3, 0.6, t); place(c.win, app.x, app.y + (1 - g) * 200); c.show(t);
    const r = spring(T('one', 0) - 0.05, t, 12, 7); place(ring, 545, 785, { w: 450, h: 230, s: 1.4 - 0.4 * r, o: Math.min(1, r * 2) }); };
}, ({ words }) => { const T = timer(words); return [{ ...LOW, does: 'squint', flip: true, from: T('take') - 0.6, to: T('direction') + 0.4 }]; });

const colour = part(3, 'colour', 17.6, 'verdigris', 'weld', [[3.9, 'click'], [6.2, 'rope'], [8.2, 'thud'], [8.2, 'pluck', 0], [9.0, 'thud'], [9.0, 'pluck', 2], [13.3, 'paper']], async (k) => {
  const { T, app, place, out, S, smooth, el, spring } = k;
  const c = await k.clip(S, 'colourP', { ...app, map: [[0, 0], [T('lay'), ['go', -0.4]], [T('by'), 'go'], [T('look') + 0.4, ['go', 2.4]]], look: [[0, [0.5, 0.46, 1.3]], [T('look'), [0.5, 0.42, 1.42]]] });
  const d = await k.clip(S, 'directionP', { ...app, pointer: false, map: [[T('this'), 0], [T('back') + 1, ['colours', 1.2]]], look: [[T('this'), [0.5, 0.5, 1]], [T('coming'), [0.52, 0.5, 1.3]]] });
  const blue = el(S, '', { background: '#16323c', left: 0, width: '560px', height: '1400px' }), rust = el(S, '', { background: '#b5532d', left: '520px', width: '560px', height: '1400px' });
  const page = el(S, '', { width: '980px', height: '551px', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 40px 70px -20px #000b' }); k.pic(page, PAGE(16), { width: '100%' });
  return (t) => {
    const g = out(-0.3, 0.6, t); place(c.win, app.x, app.y + (1 - g) * 200, { o: t < T('this') + 0.4 ? 1 : 0 }); if (t < T('this') + 0.4) c.show(t);
    const h = out(T('this') - 0.2, 0.5, t); place(d.win, app.x, app.y + (1 - h) * 1400, { o: h > 0 && t < T('nobody') + 1 ? 1 : 0 }); if (h > 0 && t < T('nobody') + 1) d.show(t);
    const down = smooth(T('so') - 0.3, T('so') + 0.2, t);
    const a = spring(T('deep') - 0.05, t, 10, 7), b = spring(T('rust') - 0.05, t, 10, 7);
    place(blue, 0, 640 + (1 - a) * 1400 + down * 1500, { o: a > 0 ? 1 : 0 }); place(rust, 0, 800 + (1 - b) * 1300 + down * 1500, { o: b > 0 ? 1 : 0 });
    const p = spring(T('so') + 0.05, t, 9, 6); place(page, 50, 820 + (1 - p) * 1300, { r: -2 * p, s: 1 + 0.004 * t, o: p > 0 ? 1 : 0 });
  };
}, ({ words }) => { const T = timer(words); return [{ ...LOW, does: 'point', flip: true, from: T('this') + 0.1, to: T('nobody') + 0.6 }]; });

const pdf = part(4, 'pdf', 16.9, 'madder', 'weld', [[4.1, 'paper'], [7.0, 'pluck', 1], [8.1, 'click'], [8.9, 'thud'], [12.2, 'paper']], async (k) => {
  const { T, app, place, out, S, spring, smooth } = k;
  const c = await k.clip(S, 'pdfP', { ...app, map: [[0, ['open', -0.7]], [0.7, 'open'], [T('so'), ['open', 1.4]], [T('sentence') - 0.3, 'select'], [T('stop'), ['select', 1.6]], [T('pin') + 0.3, ['select', 2.5]], [T('pin') + 0.45, 'pin'], [T('right') + 0.1, 'board'], [T('later'), ['board', 2.8]]], look: [[T('so') - 0.2, [0.5, 0.26, 1.12]], [T('read') + 0.5, [0.5, 0.26, 1.24]], [T('pin') + 0.3, [0.5, 0.26, 1.24]], [T('right') + 0.3, [0.5, 0.45, 1]], [T('keeps') - 0.2, [0.5, 0.45, 1]], [T('page') + 0.1, [0.24, 0.34, 1.7]]] });
  const n = note(k, '“We want the place to feel like the harbour at six in the morning: quiet, a bit salty, warm when you step inside.”<div style="position:static;font:600 34px/1.3 Inst;letter-spacing:0;color:var(--mute);margin-top:34px">Notes from the first call, page 1</div>', 70);
  return (t) => { const g = out(-0.3, 0.6, t), away = smooth(T('later') - 0.2, T('later') + 0.3, t); place(c.win, app.x, app.y + (1 - g) * 200, { o: 1 - away * 0.75, s: 1 - away * 0.06 }); if (away < 1 || t < T('later') + 1) c.show(t);
    const d = spring(T('later') - 0.02, t, 10, 7); place(n, 110, 760 + (1 - d) * 1200, { r: -2 * d, o: d > 0 ? 1 : 0 }); };
}, ({ words }) => { const T = timer(words); return [{ sit: true, at: 640, edge: 772, h: 300, from: T('later') + 0.7, to: words.at(-1)[2] + LEAD + 0.15 }]; });

const guide = part(5, 'guide', 17.9, 'moss', 'weld', [[0.05, 'paper'], ...Array.from({ length: 18 }, (_, i) => [1.0 + i * 0.16, 'paper', 0.35]), [6.2, 'paper'], [7.1, 'paper'], [7.9, 'paper'], [9.1, 'rope'], [11.1, 'pluck', 0], [11.7, 'pluck', 1], [12.4, 'pluck', 2], [13.5, 'paper']], async (k) => {
  const { T, place, S, spring, el, out } = k;
  const table = deal(k, S, [[1, 0, -3], [11, T('logo'), 2.5], [16, T('colours'), -2], [20, T('type'), 1.6]], { cx: 540, cy: 1130, w: 980 });
  const R = el(S, 'panel'), bits = [full(k, R, PAGE(33), T('then') - 0.05, T('bag') - 0.08, [0.62, 0.5, 1], [0.76, 0.4, 1.2]), full(k, R, PAGE(33), T('bag') - 0.08, T('shop') - 0.12, [0.243, 0.54, 1.25], [0.243, 0.52, 1.12]), full(k, R, PAGE(34), T('shop') - 0.12, T('and') - 0.05, [0.49, 0.56, 1.08], [0.49, 0.62, 1.18])]; const v = veil(k, R);
  const page = el(S, '', { width: '1000px', height: '562px', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 40px 70px -20px #000b' }); k.pic(page, PAGE(36), { width: '100%' });
  // every page of it, faster than anyone could read
  const thick = el(S, '', { width: '980px', height: '551px', borderRadius: '14px', overflow: 'hidden', boxShadow: '0 30px 60px -18px #000a, 14px 16px 0 -4px #dfe2dc, 26px 30px 0 -8px #c9cec7' }), leaf = k.pic(thick, PAGE(1), { width: '100%' });
  return (t) => { table(Math.max(t, 0.14));
    const shut = out(T('so') - 0.25, 0.4, t); k.swap(leaf, PAGE(1 + Math.round(36 * k.smooth(0.9, T('opens') + 0.4, t)))); place(thick, 50, 850 + shut * 1300, { r: -3 + Math.sin(t * 9) * 0.35 * (t > 0.9 && t < T('opens') + 0.4 ? 1 : 0), o: shut < 1 ? 1 : 0 });
    bits.forEach((b) => b(t)); v.style.opacity = t > T('then') - 0.05 && t < T('and') - 0.05 ? 1 : 0;
    const on = t > T('and') - 0.05; if (on) for (const c of S.children) if (c.style.width === '980px' && c !== thick) c.style.visibility = 'hidden';
    const p = spring(T('and') - 0.02, t, 9, 6); place(page, 40, 850 + (1 - p) * 900, { r: -1.5 * p, s: 1 + 0.02 * out(T('person'), 2, t), o: p > 0 ? 1 : 0 }); };
}, ({ words }) => { const T = timer(words); return [{ side: 'right', x: -10, floor: 1830, h: 440, does: 'hop', stay: true, from: T('and') + 0.1, to: 99 }]; });

const link = part(6, 'link', 14, 'cochineal', 'weld', [[4.1, 'rope'], [4.6, 'click'], [6.3, 'click'], [9.2, 'paper'], [13.2, 'click'], [13.6, 'thud']], async (k) => {
  const { T, app, place, out, S, smooth } = k;
  const a = await k.clip(S, 'wallP', { ...app, pointer: false, map: [[0, 0.4], [T('send'), 5]] });
  const c = await k.clip(S, 'shareP', { ...app, map: [[T('send') - 0.2, 0], [T('link'), 'made'], [T('brief'), ['guide', -0.7]], [T('guide'), 'guide'], [T('yourself'), 'copied'], [T('they') - 0.01, ['copied', 0.6]], [T('they'), 'client'], [T('finished') - 0.01, 'clientEnd'], [T('finished'), 'back'], [T('off') - 0.05, 'off'], [30, ['off', 1.8]]], look: [[0, [0.5, 0.45, 1]]] });
  return (t) => { const g = out(-0.3, 0.6, t), h = out(T('send') - 0.25, 0.5, t); place(a.win, app.x, app.y + (1 - g) * 200, { o: t < T('send') + 0.5 ? 1 : 0 }); if (t < T('send') + 0.5) a.show(t);
    place(c.win, app.x, app.y + (1 - h) * 1400, { o: h > 0 ? 1 : 0 }); if (h > 0) c.show(t); };
}, ({ words }) => { const T = timer(words); return [{ ...LOW, does: 'wave', from: 0.1, to: T('send') + 0.7 }]; });

// The long one, for the people testing it. He's there the whole way through,
// with the app beside him. Wide only.
const TL = 3.7;
const tester = {
  voice: 'tester', lead: TL, seconds: 168.2,
  sounds: (words) => {
    const T = timer(words, TL), at = [T('first'), T('and', 5), T('okay'), T('now'), T('then', 2), T('now', 1), T('okay', 1), T('next'), T("there's"), T('and', 14), T('so', 3), T("i've", 1), T("that's", 3)];
    return [[0.3, 'thud', 0.5], [2.1, 'pop'], ...at.map((t) => [t - 0.15, 'rope', 0.8]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => [T('pinterest') + i * 0.3, 'paper', 0.5]), [T('where', 1), 'pop'], [T('what', 6), 'pop'], [T('and', 17), 'pop']];
  },
  async make(k) {
    const { stage, el, pic, place, W, H, words, clip, pull, captions, spring, out, smooth, lerp, figure, lips } = k;
    const T = timer(words, TL), find = (phrase, off = 0) => {
      const p = phrase.split(' '), c = words.map((w) => w[0].toLowerCase().replace(/[^a-z']/g, '')), i = c.findIndex((_, j) => p.every((q, m) => c[j + m] === q));
      if (i < 0) throw new Error('Not said: ' + phrase); return words[i + off][1] + TL;
    };
    const cut = { why: find('first why'), who: find("and you don't have"), in: find('okay getting in'), real: find('now make a'), line: find('then open one'), table: find('now press table'), ai: find('okay the'), guide: find('next open'), sketch: find("there's a sketch"), happy: find("and when you're happy"), ask: find('so here\'s what'), pdf: find("i've put the"), bye: find("that's it thank") };
    const APP = { x: 690, y: 118, w: 1170, h: 658 }, SAY = { x: 690, y: 806, w: 1170, h: 210, size: 66, top: true };
    const order = Object.values(cut);
    const scene = (key, colour, rope) => { const t0 = cut[key], next = order.find((q) => q > t0) ?? 999, p = pull(stage, colour, rope, t0); return { ...p, t0, next, say: null }; };
    const step = (s, n, text) => { const c = el(s.inner, 'slip', { font: '650 32px/1.1 Inst', left: APP.x + 'px', top: '40px', padding: '14px 24px', borderRadius: '99px', background: 'var(--spruce)', color: 'var(--paper)', boxShadow: 'none' }, `${n}. ${text}`); return c; };
    const say = (s, o = {}) => captions(s.inner, words, { ...SAY, lead: TL, from: s.t0 - 0.2, to: s.next + 0.4, ...o });
    const draw = [];
    const app = async (s, name, map, look, o = {}) => { const c = await clip(s.inner, name, { ...APP, map, look }); draw.push((t) => { if (t < s.t0 - 0.3 || t > s.next + 0.6) return; const on = t >= (o.from ?? -1) && t < (o.to ?? 999); c.win.style.visibility = on ? 'inherit' : 'hidden'; if (on) { place(c.win, APP.x, APP.y); c.win.style.visibility = 'inherit'; c.show(t); } }); return c; };

    // hello
    const A = { inner: el(stage, 'panel', { background: 'var(--weld)' }), t0: 0, next: cut.why };
    const big = el(A.inner, 'word', { font: '700 178px/.9 Bric', letterSpacing: '-.05em', left: '880px', top: '330px', color: 'var(--ink)' }, 'Got half<br>an hour?');
    const hello = captions(A.inner, words, { x: 880, y: 300, w: 960, h: 480, size: 104, top: true, lead: TL, from: TL - 0.2, to: cut.why + 0.4 });
    draw.push((t) => { const g = spring(0.7, t, 12, 8); place(big, 0, (1 - g) * 90, { o: Math.min(1, g * 2) * (1 - smooth(TL - 0.45, TL - 0.2, t)) }); });
    // why: things everywhere, then one wall
    const B = scene('why', 'var(--wall)', 'madder'), sayB = say(B), tidy = find('so i made'), from = find('pinterest');
    const ten = ART.slice(0, 12).map((n, i) => { const p = el(B.inner, 'print', { width: '262px', height: '196px' }); pic(p, art(n)); return { p, i, x: 712 + (i % 4) * 284, y: 96 + Math.floor(i / 4) * 216, mx: 690 + ((i * 337) % 900), my: 60 + ((i * 211) % 470), r: ((i * 53) % 50) - 25, at: from - 0.3 + i * 0.28 }; });
    draw.push((t) => ten.forEach(({ p, i, x, y, mx, my, r, at }) => { const g = out(at, 0.45, t), s = smooth(tidy + i * 0.05, tidy + 0.8 + i * 0.05, t); place(p, lerp(mx, x, s), lerp(my, y, s) - (1 - g) * 700, { r: lerp(r, 0, s) + (1 - g) * 40, o: g > 0 ? 1 : 0 }); }));
    const pin = el(B.inner, 'slip', { font: '600 34px/1.2 Inst', background: 'var(--weld)' }, 'The green against the kraft bag.');
    draw.push((t) => { const g = spring(find('and the reason'), t); place(pin, 1010, 480, { r: -2, s: 0.7 + 0.3 * g, o: Math.min(1, g * 2) }); });
    // who
    const C = scene('who', 'var(--wall)', 'weld'), sayC = say(C);
    const who = [['A coffee shop', find('starting a business')], ['A new app', find('or launching')], ['A clothing line', find('launching something', 1)], ['A client’s rebrand', find('and you know')], ['Your church event', find('like but')], ['A podcast', find("can't quite")]].map(([n, at], i) => ({ n: el(C.inner, 'slip', { font: '700 62px/1 Bric', letterSpacing: '-.03em', padding: '30px 40px', background: ['var(--spruce)', 'var(--weld)', 'var(--paper)', 'var(--paper)', 'var(--spruce)', 'var(--weld)'][i], color: i === 0 || i === 4 ? 'var(--paper)' : '' }, n), at, x: [720, 1290, 760, 1220, 700, 1330][i], y: [130, 170, 340, 380, 560, 590][i], r: [-3, 2, 2, -2, 1.5, -3][i] }));
    draw.push((t) => who.forEach(({ n, at, x, y, r }) => { const g = spring(at - 0.1, t); place(n, x, y + (1 - g) * 60, { r, s: 0.6 + 0.4 * g, o: Math.min(1, g * 2) }); }));
    // the app, step by step
    const D = scene('in', 'var(--wall)', 'woad'), sayD = say(D); step(D, 1, 'Get in');
    await app(D, 'startW', [[cut.in, 0], [find('press start'), ['in', -2.2]], [find("that's it you're"), ['in', 0.3]], [cut.real, ['name', -0.6]]], [[0, [0.5, 0.5, 1]], [find('open the link'), [0.5, 0.5, 1]], [find('press start'), [0.2, 0.72, 1.5]], [find("that's it you're"), [0.2, 0.72, 1.5]], [find("that's it you're") + 0.9, [0.5, 0.5, 1]]]);
    const E = scene('real', '#f1e8cf', 'moss'), sayE = say(E); step(E, 2, 'Fill the wall');
    await app(E, 'startW', [[cut.real, ['name', -0.6]], [find('client anything'), ['empty', 0.2]], [find('then start filling'), ['drop', -0.3]], [find('drop in'), ['drop', 0.9]], [find("don't tidy"), 'full'], [cut.line, 'end']].map(([t, m]) => [t, m === 'end' ? ['full', 2.4] : m]), [[0, [0.72, 0.2, 1.4]], [find('your app') + 0.4, [0.72, 0.2, 1.4]], [find('client anything') + 0.4, [0.5, 0.5, 1]]]);
    const F = scene('line', 'var(--wall)', 'cochineal'), sayF = say(F); step(F, 3, 'Say why');
    await app(F, 'noteW', [[cut.line - 0.2, ['open', -0.9]], [cut.line + 0.7, 'open'], [find('and write'), ['type', -0.2]], [find('kept it') + 1.2, 'typed'], [cut.table + 0.3, 'end']], [[cut.line + 1, [0.5, 0.5, 1]], [find('and write') + 0.6, [0.7, 0.25, 1.33]]]);
    const G = scene('table', '#f1e8cf', 'weld'), sayG = say(G), side = find('or pick'); step(G, 4, 'Look at them together');
    await app(G, 'colourW', [[cut.table, 0], [find('line everything'), 'go'], [side, 99]].map(([t, m]) => [t, m === 99 ? ['go', 1.8] : m]), [[0, [0.5, 0.5, 1]]], { to: side });
    await app(G, 'sideW', [[side, ['picked', -1.6]], [find('side by'), ['side', -0.2]], [cut.ai + 0.4, ['side', 2.6]]], [[0, [0.5, 0.5, 1]]], { from: side });
    const I = scene('ai', 'var(--wall)', 'madder'), sayI = say(I); step(I, 5, 'Turn on the AI (save your account first)');
    const sw = find('flip the switch');
    await app(I, 'aiW', [[cut.ai, 0], [find('scroll down'), 1.2], [sw, 'switch'], [sw + 0.6, 'on'], [find('then press write') - 0.2, ['write', -0.9]], [find('direction note'), ['write', 0.1]], [find('tells you'), ['write', 1.6]], [find('sees and'), 'note'], [cut.guide + 0.4, ['note', 1.6]]], [[find('scroll down') + 0.4, [0.5, 0.5, 1]], [sw, [0.45, 0.76, 1.55]], [find('then press write') - 0.4, [0.45, 0.76, 1.55]], [find('direction note'), [0.55, 0.9, 1.4]], [find('tells you') + 0.5, [0.5, 0.5, 1]]]);
    const warn = el(I.inner, 'slip', { font: '650 40px/1.25 Inst', background: 'var(--weld)', padding: '24px 32px' }, 'Your brief, notes and some pictures<br>go to Anthropic. Nothing secret, please.');
    draw.push((t) => { const g = spring(find('your brief your'), t) * (1 - smooth(find('then press write') - 0.5, find('then press write') - 0.2, t)); place(warn, 1080, 170, { r: -1.5, s: 0.8 + 0.2 * g, o: Math.min(1, g * 2) }); });
    const J = scene('guide', '#f1e8cf', 'woad'), sayJ = say(J), v1 = find('make the voice'), v2 = find('make the pages'); step(J, 6, 'Make the guide');
    await app(J, 'askW', [[cut.guide, 0], [find('press fill'), ['fill', -0.7]], [find('fill from'), ['fill', 0.5]], [find('if something'), ['fill', 2.2]], [find('say what'), 'panel'], [v1, 'type1'], [v1 + 1, 'sent1'], [v2, 'type2'], [v2 + 1.1, 'sent2'], [find('if you don\'t like'), 'done2'], [find('put it back'), ['back', -0.3]], [cut.sketch + 0.4, ['back', 1.2]]], [[v1 - 0.7, [0.5, 0.5, 1]], [v1, [0.82, 0.72, 1.35]], [v2 - 0.1, [0.82, 0.72, 1.35]], [v2 + 1, [0.5, 0.5, 1]]]);
    const Kk = scene('sketch', 'var(--wall)', 'moss'), sayK = say(Kk); step(Kk, 7, 'Sketch, if you like');
    await app(Kk, 'sketchW', [[cut.sketch - 0.2, ['draw', 0.4]], [cut.happy - 0.25, ['noted', 0.5]], [cut.happy + 0.5, ['noted', 1.3]]], [[0, [0.5, 0.42, 1.12]]]);
    const L = scene('happy', '#f1e8cf', 'weld'), sayL = say(L), snd = find('or send it'); step(L, 8, 'Take it with you');
    await app(L, 'askW', [[cut.happy, ['pdf', -1.2]], [find('as a'), ['pdf', 0.5]], [find('take it to'), ['figma', -1]], [find('to figma', 1) + 0.1, 'figma'], [snd, ['figma', 0]]], [[0, [0.72, 0.2, 1.3]]], { to: snd });
    await app(L, 'sendW', [[snd, ['made', -0.4]], [snd + 0.6, 'made'], [cut.ask + 0.4, ['copied', 0.2]]], [[0, [0.5, 0.5, 1.12]]], { from: snd });
    // the ask
    const M = scene('ask', 'var(--weld)', 'madder'), q0 = find('while you\'re');
    const sayM = captions(M.inner, words, { x: 830, y: 260, w: 1000, h: 480, size: 104, top: true, lead: TL, from: cut.ask - 0.2, to: find('where did') - 0.1 });
    const qs = [['Where did you get stuck?', find('where did')], ['What did you expect to happen, that didn’t?', find('what did you expect')], ['What would make you open it again tomorrow?', find('and what would')]].map(([q, at], i) => ({ at, i, n: el(M.inner, 'slip', { width: '1020px', whiteSpace: 'normal', font: '700 62px/1.04 Bric', letterSpacing: '-.03em', padding: '34px 44px 38px 132px', borderRadius: '26px' }, `<b style="left:44px;top:34px;color:#5c6762">${i + 1}</b>${q}`) }));
    draw.push((t) => qs.forEach(({ n, at, i }) => { const g = spring(at - 0.1, t, 11, 8); place(n, 820, [150, 340, 596][i] + (1 - g) * 120, { r: [-1, 0.8, -0.6][i], s: 0.85 + 0.15 * g, o: Math.min(1, g * 2) }); }));
    // the PDF
    const N = scene('pdf', 'var(--wall)', 'woad'), sayN = say(N, { y: 850, h: 180 });
    const sheets = [1, 2, 3, 4, 5].map((n, i) => { const c = el(N.inner, '', { width: '520px', height: '735px', borderRadius: '8px', overflow: 'hidden', boxShadow: '0 30px 60px -20px #16201d88, 0 1px 3px #0004', background: '#fff' }); pic(c, `/shots/sheet/p-${n}.png`, { width: '100%' }); return { c, at: cut.pdf + [0.2, 0.9, 1.5, 2.1, 2.6][i], i }; });
    draw.push((t) => sheets.forEach(({ c, at, i }) => { const g = out(at, 0.5, t), fan = smooth(find('type your'), find('type your') + 0.8, t); place(c, lerp(860 + i * 95, 720 + i * 145, fan), 60 + Math.abs(i - 2) * 14 + (1 - g) * 1100, { r: (i - 2) * 3.2 + (1 - g) * 14, o: g > 0 ? 1 : 0 }); }));
    // bye
    const Z = scene('bye', 'var(--weld)', 'weld'), z1 = find('now go and');
    const sayZ = captions(Z.inner, words, { x: 880, y: 300, w: 960, h: 480, size: 112, top: true, lead: TL, from: cut.bye - 0.2, to: z1 + 2.4 });
    const mark = el(Z.inner, 'word', { font: '700 150px/1 Bric', letterSpacing: '-.05em' }, 'moodloom'), note = el(Z.inner, '', { font: '600 44px/1.3 Inst' }, 'The link and the PDF came with this video.');
    draw.push((t) => { const a = z1 + 2.5, g = out(a, 0.5, t), h = out(a + 0.25, 0.5, t); place(mark, 880, 400 + (1 - g) * 50, { o: g }); place(note, 888, 580 + (1 - h) * 40, { o: h }); });
    const says = [hello, sayB, sayC, sayD, sayE, sayF, sayG, sayI, sayJ, sayK, sayL, sayM, sayN, sayZ], panels = [B, C, D, E, F, G, I, J, Kk, L, M, N, Z];

    // him: big for hello and goodbye, beside the app in between
    const layer = el(stage, 'panel', { zIndex: 50 }), him = figure(layer, 1040, lips(words, TL));
    const BIG = [-20, 1040], BY = [-60, 900], MID = [-30, 980];
    // [when, what he does, facing the app, how fast]
    const point = (at) => [[at, 'point', 1], [at + 3.25, 'talk']]; // all the way through, so his arm comes down by itself
    const does = [[0, 'cool', 0, 1.28], [4.95, 'talk'], [tidy - 4.05, 'think'], [tidy, 'talk'], ...point(find('press start') - 0.6), [cut.ai - 4.05, 'squint', 1], [cut.ai, 'talk'], ...point(sw - 0.9), ...point(find('press fill') - 0.3), [z1 + 0.75, 'hop'], [z1 + 3.75, 'wave']];
    const size = (t) => { const steps = [[0, BIG], [cut.why, BY], [cut.ask, MID], [cut.pdf, BY], [cut.bye, BIG]]; let v = steps[0][1]; for (let i = 1; i < steps.length; i++) { const g = smooth(steps[i][0] - 0.2, steps[i][0] + 0.5, t); v = v.map((q, j) => lerp(q, steps[i][1][j], g)); } return v; };
    return (t) => {
      panels.forEach((p) => p.move(t, H)); draw.forEach((d) => d(t)); says.forEach((s) => s(t));
      const [at, what, flip, fast = 1] = does.filter((d) => d[0] <= t).at(-1), [x, h] = size(t), s = h / 1040;
      him.act(what, (t - at) * fast, flip, t);
      const inn = out(0, 0.55, t);
      place(him.box, x + (1 - inn) * -700 - (1 - s) * him.w / 2 , H - 1040 * 1.005, { s });
    };
  },
};

export const films = { tester, intro, explainer, reveal, sting, why, squint, colour, pdf, guide, link };
