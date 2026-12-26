// Carousels, single posts and profile pictures. Every <section> is one file.
// One rope runs through a whole carousel, so swiping pulls you along it.
const PAGE = (n) => `/shots/pages/${String(n).padStart(2, '0')}.png`, ART = (n) => `/public/landing/${n}.webp`;
const G = { weld: ['#f0b90b', '#16201d'], woad: ['#2f5fa8', '#fcfcfa'], moss: ['#41672a', '#fcfcfa'], madder: ['#b83f27', '#fcfcfa'], cochineal: ['#96406f', '#fcfcfa'], verdigris: ['#1f6f6a', '#fcfcfa'], spruce: ['#17332d', '#fcfcfa'], wall: ['#e7e9e5', '#16201d'] };
const logs = {};
for (const n of ['wallP', 'noteP', 'sideP', 'pdfP', 'directionP', 'shareP', 'colourP']) logs[n] = await (await fetch(`/shots/${n}/log.json`)).json();
// The app at a moment: a mark in the filming, and seconds after it.
const at = (n, mark, add = 0) => { const l = logs[n], t = (mark ? l.marks[mark] : l.frames[0][0]) + add; return `/shots/${n}/${l.frames.reduce((a, f) => (f[0] <= t ? f : a))[1]}`; };
const css = (o) => Object.entries(o).map(([k, v]) => `${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}:${typeof v === 'number' && !['opacity', 'zIndex', 'lineHeight', 'fontWeight'].includes(k) ? v + 'px' : v}`).join(';');
const turn = (r) => (r ? { transform: `rotate(${r}deg)` } : {});
const h = (text, x, y, w, size = '', o = {}) => `<h2 class="${size}" style="${css({ left: x, top: y, width: w, ...o })}">${text}</h2>`;
const p = (text, x, y, w, o = {}) => `<p style="${css({ left: x, top: y, width: w, ...o })}">${text}</p>`;
const print = (src, x, y, w, hh, r = 0, o = {}) => `<div class="print" style="${css({ left: x, top: y, width: w, height: hh, ...turn(r), ...o })}"><img src="${src}"></div>`;
const page = (n, x, y, w, r = 0) => `<div class="page" style="${css({ left: x, top: y, width: w, height: (w * 9) / 16, ...turn(r) })}"><img src="${PAGE(n)}"></div>`;
// A window onto the app, z times life size, looking at fx, fy.
const app = (src, x, y, w, hh, { z = 1, fx = 0, fy = 0, r = 0 } = {}) => `<div class="app" style="${css({ left: x, top: y, width: w, height: hh, ...turn(r) })}"><img src="${src}" style="width:${w * z}px;left:${-fx * w * z}px;top:${-fy * w * z * 1.296}px"></div>`;
const slip = (text, x, y, r = 0, o = {}) => `<div class="slip" style="${css({ left: x, top: y, ...turn(r), ...o })}">${text}</div>`;
const note = (text, x, y, w, r = 0, o = {}) => `<div class="note" style="${css({ left: x, top: y, width: w, ...turn(r), ...o })}">${text}</div>`;
const photo = (n, x, y, w, hh, fx, fy, z) => `<div style="${css({ left: x, top: y, width: w, height: hh, overflow: 'hidden' })}"><img src="${PAGE(n)}" style="position:absolute;width:${w * z}px;left:${w / 2 - fx * w * z}px;top:${hh / 2 - (fy * w * z * 9) / 16}px"></div>`;
const yarn = (x, y, w) => `<img src="/weave/big.png" style="${css({ left: x, top: y, width: w, mask: 'linear-gradient(90deg, #0000, #000 9%, #000 91%, #0000), linear-gradient(#0000, #000 9%, #000 91%, #0000)', maskComposite: 'intersect' })}">`;
const mark = (size, x, y, up = '#fcfcfa') => `<svg viewBox="0 0 32 32" style="${css({ left: x, top: y, width: size, height: size })}" fill="none" stroke-width="4.2" stroke-linecap="round"><path d="M8 4v24M16 4v24M24 4v24" stroke="${up}"/><path d="M2 16C6 6 10 6 16 16s10 10 14 0" stroke="#f0b90b"/><path d="M16 4v24" stroke="${up}"/></svg>`;
const last = (title, line) => (i, tone) => yarn(100, 20, 880) + `<div style="left:80px;bottom:90px;width:920px"><h2 class="m">${title}</h2><p style="font-size:42px;margin-top:34px;width:860px">${line}</p></div>`;

const sets = {
  // 1. The idea the whole product rests on. No product until the end.
  'why-you-saved-it': { ground: 'weld', rope: 'spruce', y: 1212, slides: [
    () => print(ART('harbour-poster'), 470, 560, 560, 740, 5) + h('You won’t remember why you saved this.', 80, 90, 900),
    () => h('On Tuesday it’s obvious.', 80, 90, 900, 'm') + print(ART('harbour-poster'), 210, 360, 660, 820, -2) + slip('it’s cropped by the edge', 60, 560, -4) + slip('only two colours', 700, 800, 3) + slip('no slogan', 120, 1040, 2),
    () => h('Three weeks later it’s a picture of a poster.', 80, 90, 920, 'm') + print(ART('harbour-poster'), 210, 440, 660, 800, 2, { filter: 'grayscale(1) contrast(.8) brightness(.95)' }),
    () => h('So write one line, while you still know.', 80, 90, 920, 'm') + app(at('noteP', 'typed', 0.1), 80, 400, 920, 770, { z: 1.32, fy: 0.37 }),
    () => h('The line has to do some work.', 80, 90, 920, 'm') + slip('Nice type', 80, 420, -2, { fontSize: 44, opacity: 0.75, textDecoration: 'line-through' }) + note('The name runs off the edge. Confident without shouting.', 130, 520, 860, 1) + slip('Love this blue', 80, 830, 2, { fontSize: 44, opacity: 0.75, textDecoration: 'line-through' }) + note('Blue-green for the dark parts, instead of black.', 130, 930, 860, -1),
    () => h('Stuck? Finish one of these.', 80, 90, 920, 'm') + note('It works because…', 80, 400, 700, -2, { fontSize: 72 }) + note('We could use the…', 300, 640, 700, 1.5, { fontSize: 72 }) + note('But not the…', 120, 880, 560, -1, { fontSize: 72 }),
    last('Save this for the next time you save something.', 'Moodloom keeps the picture and the reason together. It opens soon. Follow along.'),
  ] },
  // 2. The one people save and send to someone else.
  'what-goes-in-a-brand-guide': { ground: 'moss', rope: 'weld', y: 1212, slides: [
    () => page(1, 260, 700, 900, 6) + page(11, 170, 760, 900, 1) + page(16, 60, 830, 900, -4) + h('What actually goes in a brand guide', 80, 90, 940),
    ...[
      ['The logo', 11, 'Which one, how much room it needs, how small it can go. Then what nobody may do to it.'],
      ['The colours', 16, 'A name, a code for screen and print, and how much of each. The amounts matter most.'],
      ['The type', 20, 'One face to be seen, one to be read. Say where to get them and what to use if you can’t.'],
      ['The voice', 8, 'How it sounds, with a real sentence. “Friendly but professional” helps nobody.'],
      ['The real things', 33, 'The cup, the bag, the shop front. People copy what they can see.'],
      ['All on one page', 36, 'For the person who only opens one page. That’s most people.'],
    ].map(([t, n, line], i) => () => h(t, 80, 90, 920) + page(n, 50, 320, 980, [-1.5, 1.2, -1, 1.5, -1.2, 1][i]) + p(line, 80, 945, 900, { fontSize: 44, lineHeight: 1.28 })),
    last('If nobody can follow it, make it shorter.', 'Tide & Timber is a made-up café. The guide was laid out by Moodloom, which opens soon.'),
  ] },
  // 3. Something to do with a board you already have, in any tool.
  'five-questions-for-a-moodboard': { ground: 'woad', rope: 'madder', y: 1212, slides: [
    () => app(at('colourP', 'go', 2.4), 80, 620, 1100, 900, { z: 1.25, fx: 0.06, fy: 0.23, r: -3 }) + h('Five questions to ask your moodboard', 80, 90, 940),
    () => h('1. Which colour won’t go away?', 80, 90, 940, 'm') + app(at('directionP', 'colours', 0.9), 80, 400, 920, 560, { z: 1.1, fx: 0.04, fy: 0.2 }) + p('Lay it out by colour. The one that turns up in the photos, the type and the packaging is probably yours.', 80, 1000, 920, { fontSize: 42 }),
    () => h('2. Which one doesn’t belong?', 80, 90, 940, 'm') + app(at('sideP', 'squint', 1.4), 250, 370, 580, 640) + p('Put four together, lose the colour, squint. If one shape sticks out, talk about that one.', 80, 1050, 920, { fontSize: 42 }),
    () => h('3. What did the client say?', 80, 90, 940, 'm') + note('“I don’t want a latte with a feather in it. I want something warm before the ferry.”<small>From the first call</small>', 110, 430, 860, -2, { fontSize: 70 }) + p('Pin their words next to the pictures. You’ll want them when somebody asks why.', 80, 1030, 920, { fontSize: 42 }),
    () => h('4. What have you got nine of?', 80, 90, 940, 'm') + [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => print(ART('cup-overhead'), 120 + (i % 3) * 285, 410 + Math.floor(i / 3) * 200, 270, 190, Math.sin(i * 5) * 4)).join('') + p('Nine coffee cups is one idea. Keep the best one.', 80, 1060, 920, { fontSize: 42 }),
    () => h('5. What’s missing?', 80, 90, 940, 'm') + print(ART('harbour-poster'), 80, 320, 430, 330, -2) + print(ART('type-specimen'), 560, 330, 430, 330, 2) + print(ART('label-sheet'), 90, 700, 430, 330, 1.5) + `<div style="${css({ left: 565, top: 705, width: 430, height: 330, border: '6px dashed #fcfcfa', borderRadius: '10px', transform: 'rotate(-1.5deg)', display: 'grid', placeItems: 'center', font: '700 150px Bric' })}">?</div>` + p('Lots of posters, no menus, and the job is a menu. Go and look for that.', 80, 1075, 920, { fontSize: 42 }),
    last('Now you’ve got a direction, not a folder.', 'Moodloom helps with all five. It opens soon. Save this for the next project.'),
  ] },
  // 4. The product, for people who've met one of the others.
  'meet-moodloom': { ground: 'spruce', rope: 'weld', y: 1212, slides: [
    () => app(at('wallP', null, 1), 230, 640, 800, 900, { r: 4 }) + h('Everything for the project, on one wall.', 80, 90, 920) + p('Meet Moodloom.', 80, 520, 800, { fontSize: 48, fontWeight: 600, color: '#f0b90b' }),
    () => h('Save it with the reason.', 80, 90, 920, 'm') + app(at('noteP', 'typed', 0.1), 80, 390, 920, 780, { z: 1.32, fy: 0.37 }),
    () => h('Compare a few. Take the colour out. Squint.', 80, 90, 920, 'm') + app(at('sideP', 'grey', 1), 80, 390, 920, 780),
    () => h('Pin the client’s own words from the PDF.', 80, 90, 920, 'm') + app(at('pdfP', 'select', 1.9), 80, 390, 920, 780, { z: 1.12, fx: 0.04 }),
    () => h('See what the board keeps saying.', 80, 90, 920, 'm') + app(at('directionP', 'words', 1.9), 80, 390, 920, 780, { z: 1.05, fx: 0.02, fy: 0.03 }),
    () => h('Turn it into a brand guide.', 80, 90, 920, 'm') + page(1, 150, 430, 860, 4) + page(16, 90, 560, 880, -1.5) + page(33, 60, 690, 900, 2),
    () => h('Send one link. Turn it off when you’re done.', 80, 90, 920, 'm') + app(at('shareP', 'copied', 0.7), 80, 390, 920, 780, { fy: 0.2 }),
    last('It opens soon.', 'Made by a designer, for designers. Follow along to get in first. The café in these pictures is made up.'),
  ] },
  // 5. The mark is a picture of how it works.
  'how-the-mark-works': { ground: 'wall', rope: 'weld', y: 1212, slides: [
    () => yarn(-60, 250, 1200) + h('This logo is a diagram.', 80, 90, 920),
    ...[['What you collect', 'Pictures, links, PDFs, clips, a photo of a door you walked past.', 8], ['Why you kept it', 'One line next to each thing, written while you still know.', 16], ['What you were asked for', 'The brief, and the client’s own words.', 24]].map(([t, line, x], i) => () => `<svg viewBox="0 0 32 32" style="${css({ left: 190, top: 340, width: 700, height: 700 })}" fill="none" stroke-width="4.2" stroke-linecap="round">${[8, 16, 24].map((q) => `<path d="M${q} 4v24" stroke="${q === x ? '#17332d' : q < x ? '#17332d55' : '#c9cec7'}"/>`).join('')}</svg>` + h(t, 80, 90, 920, 'm') + p(line, 80, 1060, 900, { fontSize: 44 })),
    () => mark(700, 190, 340, '#17332d') + h('One decision, over and under all three.', 80, 90, 920, 'm') + p('Take any one away and it falls apart. That’s true of the logo and of the work.', 80, 1060, 900, { fontSize: 44 }),
    () => h('Named after old dyes and pigments.', 80, 90, 920, 'm') + [['Weld', '#d9a300'], ['Madder', '#c4472e'], ['Woad', '#2f5fa8'], ['Moss', '#5e8b3a'], ['Cochineal', '#b5578a'], ['Walnut', '#7b5b3e'], ['Verdigris', '#2e8c87'], ['Logwood', '#6b5ba8']].map(([n, c], i) => `<div style="${css({ left: 80 + (i % 4) * 232, top: 400 + Math.floor(i / 4) * 330, width: 216, height: 306, background: c, borderRadius: '8px', color: '#fff', font: '650 34px Inst', padding: '248px 0 0 18px' })}">${n}</div>`).join('') + p('Each one marks a thread on your board.', 80, 1080, 900, { fontSize: 44 }),
    () => mark(150, 80, 100, '#17332d') + `<div class="word" style="${css({ left: 250, top: 96 })}">moodloom</div>` + app(at('wallP', null, 1), 80, 330, 920, 840),
    last('Over, under, over.', 'Moodloom. From loose references to a brand guide. Opening soon.'),
  ] },
};

const singles = {
  'folder-called-misc': ['spruce', () => ['Screenshot 23.14.08.png', 'Screenshot (112).png', 'IMG_4471.jpg', 'final_ref_v2.jpeg', 'final_ref_v2_USE THIS.jpeg', 'Screenshot (113).png', 'poster maybe.png'].map((n, i) => slip(n, 90 + ((i * 173) % 330), 520 + i * 96, [-4, 3, -2, 4, -3, 2, -2][i], { fontSize: 42 })).join('') + h('We’ve all got a folder called “misc”.', 80, 90, 920)],
  'which-one-doesnt-belong': ['wall', () => app(at('sideP', 'squint', 1.4), 130, 350, 820, 1060) + h('Squint. Which one doesn’t belong?', 80, 90, 920, 'm')],
  'best-line-in-the-pdf': ['madder', () => app(at('pdfP', 'select', 1.9), 80, 560, 920, 900, { z: 1.12, fx: 0.04, r: -2 }) + h('The best line in the project is in the client’s PDF.', 80, 90, 940, '', { fontSize: 112 })],
  'dont-pick-a-palette': ['wall', () => ['#16323c', '#b5532d', '#e2a03a', '#f4ecdc'].map((c, i) => `<div style="${css({ left: [0, 460, 720, 910][i], top: 620, width: [460, 260, 190, 170][i], height: 730, background: c })}"></div>`).join('') + h('Don’t pick a palette. Find the one you’ve got.', 80, 90, 920) + p('These four were already in the references.', 80, 500, 900, { fontSize: 46, color: '#5c6762' })],
  'three-weeks-later': ['cochineal', () => print(ART('type-specimen'), 130, 380, 860, 680, 4, { filter: 'grayscale(1)' }) + slip('why did I save this', 80, 1090, -4, { fontSize: 54 }) + h('Three weeks later:', 80, 90, 920)],
  'on-the-cup': ['weld', () => photo(33, 0, 0, 1080, 1350, 0.79, 0.44, 3.1) + `<div style="inset:0;background:linear-gradient(#0b1512cc,#0b151200 45%)"></div>` + h('It’s not a brand until it’s on the cup.', 80, 90, 920, '', { color: '#fcfcfa' })],
  'opening-soon': ['wall', () => yarn(-60, 330, 1200) + `<div class="word" style="${css({ left: 80, top: 90 })}">moodloom</div>` + p('From loose references to a brand guide.', 86, 270, 900, { fontSize: 46, fontWeight: 600 }) + slip('Opening soon', 80, 1200, -2, { background: '#17332d', color: '#fcfcfa', fontSize: 46 })],
};

const add = (name, w, hh, [bg, fg], html) => { const s = document.createElement('section'); s.dataset.name = name; s.style.cssText = `width:${w}px;height:${hh}px;background:${bg};color:${fg}`; s.innerHTML = html; document.body.append(s); };
for (const [name, c] of Object.entries(sets)) c.slides.forEach((f, i) => {
  const end = i === c.slides.length - 1, tone = G[c.ground];
  const rope = `<div class="rope" style="top:${c.y}px;background-image:url(/rope/${c.rope}.png);left:-60px;width:1200px;background-position-x:${-1080 * i}px;z-index:-1"></div>`;
  add(`${name}/${i + 1}`, 1080, 1350, end ? G.wall : tone, f(i) + (end ? '' : rope));
});
for (const [name, [g, f]] of Object.entries(singles)) add(`posts/${name}`, 1080, 1350, G[g], f());
// Profile picture and covers. The middle is kept clear where the picture sits.
add('profile/avatar', 1080, 1080, G.spruce, mark(720, 180, 180));
add('profile/avatar-yarn', 1080, 1080, G.wall, yarn(20, 30, 1040));
const cover = (w, hh, k) => { const sz = hh * k; return Array.from({ length: Math.ceil(hh / 90) }, (_, i) => `<div class="rope" style="left:-60px;width:${w + 120}px;top:${i * 92 + 6}px;background-image:url(/rope/${['spruce', 'verdigris', 'woad', 'moss', 'weld', 'madder'][i % 6]}.png);background-position-x:${-i * 317}px"></div>`).join('') + `<div style="${css({ right: hh * 0.14, top: '50%', transform: 'translateY(-50%)', background: '#e7e9e5', borderRadius: hh * 0.05, padding: `${sz * 0.3}px ${sz * 0.5}px`, boxShadow: '0 20px 40px -16px #000a' })}"><div style="font:700 ${sz}px/1 Bric;letter-spacing:-.045em;color:#16201d">moodloom</div><div style="font:600 ${sz * 0.29}px/1.2 Inst;color:#16201d;margin-top:${sz * 0.16}px">From loose references to a brand guide</div></div>`; };
add('profile/linkedin-page-cover', 1128, 191, G.wall, cover(1128, 191, 0.26));
add('profile/linkedin-personal-cover', 1584, 396, G.wall, cover(1584, 396, 0.24));
add('profile/x-header', 1500, 500, G.wall, cover(1500, 500, 0.22));
await document.fonts.ready;
await Promise.all([...document.images].map((i) => (i.complete ? 0 : new Promise((ok) => { i.onload = i.onerror = ok; }))));
window.ready = true;
