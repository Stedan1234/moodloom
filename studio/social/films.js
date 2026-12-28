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
      await scene('woad', b0, 'note', [[b0 - 0.2, ['open', -0.9]], [b0 + 0.6, 'open'], [b0 + 1.1, ['type', -0.8]], [T('in', 1), 'type'], [T('useful'), 'typed'], [c0 + 0.4, 'end']], V ? [[b0 + 1, [0.5, 0.5, 1]], [b0 + 2, [0.3, 0.66, 1.3]]] : [[b0 + 1, [0.5, 0.5, 1]], [b0 + 2.1, [0.86, 0.2, 1.75]]]),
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
  voice: 'reveal', lead: LEAD, seconds: 24.4,
  sounds: [[0.1, 'rope', 1.6], [3.55, 'thud'], [3.55, 'pluck', 0], [4.75, 'thud'], [4.75, 'pluck', 1], [6.05, 'thud'], [6.05, 'pluck', 2], [10.6, 'rope', 1.2], [12.35, 'pluck', 2], [13.2, 'pluck', 3], [14.1, 'pluck', 4], [15.75, 'chord'], [18.0, 'paper'], [18.5, 'paper'], [19.0, 'paper'], [19.5, 'paper'], [20.4, 'chord']],
  async make(k) {
    const { stage, el, place, V, W, H, words, clip, yarn, captions, spring, out, smooth, lerp, pic, wait } = k;
    const T = timer(words);
    const S = el(stage, 'panel', { background: 'var(--wall)' });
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
    cuts.push(await clip(app, 'note' + s, { ...frame, pointer: false, map: [[w0 + step, ['type', 1.5]], [w0 + 2 * step, 'typed']], look: [[0, V ? [0.3, 0.66, 1.3] : [0.86, 0.2, 1.75]]] }));
    cuts.push(await clip(app, 'pdf' + s, { ...frame, pointer: false, map: [[w0 + 2 * step, 'select'], [w0 + 3 * step, ['select', 1.9]]], look: [[0, V ? [0.5, 0.22, 1.35] : [0.36, 0.42, 1.3]]] }));
    const last = el(app, '', { width: frame.w + 'px', height: (frame.w * 9) / 16 + 'px', borderRadius: '16px', overflow: 'hidden' }); pic(last, PAGE(33), { width: '100%' });
    const Z = el(stage, 'panel', { background: 'var(--wall)' }), z0 = T('moodloom'), y2 = yarn(Z, V ? 980 : 760);
    const word = el(Z, 'word', {}, 'moodloom'), line = el(Z, '', { font: `600 ${V ? 46 : 42}px/1.25 Inst`, width: '940px', textAlign: V ? 'center' : 'left' }, 'From loose references to a brand guide.');
    const big = V ? { x: 70, y: 210, w: 940, h: 350, size: 96 } : { x: 80, y: 240, w: 740, h: 600, size: 88, top: true };
    const say = [captions(S, words, { ...big, lead: LEAD, to: w0 }), captions(app, words, { ...(V ? big : spots(k).say), lead: LEAD, tone: 'paper', from: w0 - 2, to: z0 - 0.02 })];
    return (t) => {
      const gone = smooth(2.5, 3.2, t);
      haze.style.opacity = 1 - gone; cv.style.opacity = 1 - gone; cv.style.transform = `translateY(${gone * 160}px)`;
      if (t < 3.3) { loom.resize(); loom.still(V ? lerp(0.45, 1.05, t / 3.2) : lerp(0.3, 1.0, t / 3.2), 3 + t * 1.6); }
      // three drops, each on its line; then a pull per crossing
      const f = t < tw[1] - 0.45 ? k.clamp((t - tw[0] + 0.35) * 26, 0, 20) : t < tw[2] - 0.45 ? 20 + k.clamp((t - tw[1] + 0.45) * 26, 0, 20) : t < T('then') ? 40 + k.clamp((t - tw[2] + 0.45) * 26, 0, 20)
        : k.keyed([[T('then'), 60], [T('runs'), 66], [T('over') + 0.15, 88], [T('under') + 0.2, 110], [T('over', 1) + 0.35, 146], [T('now'), 160], [T('holds') + 1, 165]], t);
      y.frame(f);
      const hold = spring(T('holds') - 0.05, t, 16, 6);
      place(y.box, yx, yy, { s: 1 + 0.045 * hold + 0.0025 * t, o: t < tw[0] - 0.36 ? 0 : 1 });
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
  const c = await k.clip(S, 'noteP', { ...app, map: [[T('so'), ['open', -0.8]], [T('write') + 0.5, 'open'], [T('one'), ['type', -0.9]], [T('two'), 'type'], [T('plain') + 0.3, 'typed'], [T('three') + 0.3, 'end']], look: [[T('one') - 0.4, [0.5, 0.5, 1]], [T('one') + 0.7, [0.3, 0.66, 1.3]]] });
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

export const films = { explainer, reveal, sting, why, squint, colour, pdf, guide, link };
