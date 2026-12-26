// The demo's pictures, as drawings. src/scripts/demo/art/*.png are these, set in
// the demo's own typefaces, so a machine without those fonts draws the same thing.
// ── drawn references ────────────────────────────────────────────────────
const C = { rust: '#b5532f', sand: '#e9d8b9', cream: '#f6efe1', sea: '#1f4e5a', deep: '#12303a', kelp: '#51693a', sun: '#e9a23b', ink: '#1b1a17', foam: '#cfe0dc' };
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const grain = (w, h, o = 0.18) => `<filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${o} 0"/></filter><rect width="${w}" height="${h}" filter="url(#g)"/>`;
const waves = (w, y0, n, gap, color, sw = 6) =>
  Array.from({ length: n }, (_, i) => {
    const y = y0 + i * gap;
    let d = `M-20 ${y}`;
    for (let x = -20; x < w + 40; x += 60) d += ` q15 -${12 + (i % 3) * 3} 30 0 t30 0`;
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`;
  }).join('');

export const ART = [
  {
    file: 'harbour-poster.png', title: 'Harbour festival poster', cat: 0, tags: ['poster', 'serif type', 'warm'],
    note: 'The way the wordmark is cropped by the edge. Confident without shouting.',
    svg: svg(900, 1200, `<rect width="900" height="1200" fill="${C.rust}"/><text x="-34" y="560" font-family="serif" font-size="452" font-weight="700" fill="${C.cream}" letter-spacing="-10">Tide</text><rect x="70" y="700" width="760" height="6" fill="${C.cream}"/><text x="70" y="790" font-family="serif" font-size="58" fill="${C.sand}">small batch, slow roast</text><text x="70" y="1110" font-family="sans-serif" font-size="30" fill="${C.sand}">Harbour Road, open from six</text><circle cx="745" cy="1010" r="78" fill="${C.sun}"/>${grain(900, 1200)}`),
  },
  {
    file: 'sea-horizon.png', title: 'Morning light on the water', cat: 0, tags: ['photography', 'calm'],
    note: 'This blue-green for the dark, not black.',
    svg: svg(1400, 900, `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d9a8"/><stop offset=".48" stop-color="#e9b98a"/><stop offset=".5" stop-color="${C.sea}"/><stop offset="1" stop-color="${C.deep}"/></linearGradient></defs><rect width="1400" height="900" fill="url(#s)"/><circle cx="980" cy="395" r="70" fill="#fff3d6"/>${waves(1400, 520, 9, 42, 'rgba(255,255,255,.13)', 3)}<path d="M0 455 l260 -70 l150 40 l190 -95 l230 125 H0z" fill="${C.deep}" opacity=".85"/>${grain(1400, 900, 0.22)}`),
  },
  {
    file: 'bag-front.png', title: 'Kraft bag, one-colour print', cat: 0, tags: ['packaging', 'kraft'],
    note: 'One ink on kraft. Cheap to print and it looks deliberate.',
    svg: svg(900, 1100, `<rect width="900" height="1100" fill="${C.foam}"/><path d="M230 170 h440 l30 60 v760 a30 30 0 0 1 -30 30 h-440 a30 30 0 0 1 -30 -30 v-760z" fill="#c9a877"/><path d="M230 170 h440 l30 60 h-500z" fill="#b08f60"/><rect x="290" y="420" width="320" height="380" fill="${C.cream}"/><text x="450" y="540" text-anchor="middle" font-family="serif" font-size="92" font-weight="700" fill="${C.deep}">T&amp;T</text>${waves(900, 590, 3, 26, C.deep, 5).replace(/M-20/g, 'M300').replace(/d="M300 (\d+)[^"]*"/g, (m, y) => `d="M310 ${y} q20 -16 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0"`)}<text x="450" y="740" text-anchor="middle" font-family="sans-serif" font-size="26" fill="${C.deep}">ETHIOPIA  250g</text>${grain(900, 1100, 0.16)}`),
  },
  {
    file: 'wave-pattern.png', title: 'Wave repeat', cat: 3, tags: ['pattern'],
    note: 'Could wrap the cup sleeve.',
    svg: svg(1000, 1000, `<rect width="1000" height="1000" fill="${C.sea}"/>${waves(1000, 40, 24, 42, C.foam, 7)}`),
  },
  {
    file: 'type-specimen.png', title: 'Serif with a soft terminal', cat: 0, tags: ['typography', 'serif type'],
    note: 'Looking for this warmth in the letterforms. Not a slab.',
    svg: svg(1100, 800, `<rect width="1100" height="800" fill="${C.cream}"/><text x="70" y="430" font-family="serif" font-size="430" font-weight="700" fill="${C.ink}">Rg</text><text x="720" y="250" font-family="serif" font-size="64" fill="${C.rust}">Roast</text><text x="720" y="330" font-family="serif" font-size="64" font-style="italic" fill="${C.ink}">Grind</text><text x="720" y="410" font-family="serif" font-size="64" fill="${C.sea}">Pour</text><rect x="70" y="560" width="960" height="3" fill="${C.ink}"/><text x="70" y="640" font-family="sans-serif" font-size="30" fill="${C.ink}">ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789</text>`),
  },
  {
    file: 'awning.png', title: 'Striped awning, shop front', cat: 0, tags: ['storefront', 'stripes'],
    svg: svg(1200, 800, `<rect width="1200" height="800" fill="#d9c9aa"/><rect y="520" width="1200" height="280" fill="${C.deep}"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${i * 100} 160 h100 l-14 190 h-100z" fill="${i % 2 ? C.cream : C.rust}"/>`).join('')}<rect x="120" y="390" width="330" height="330" fill="#f3e6c8"/><rect x="750" y="390" width="330" height="330" fill="#f3e6c8"/><rect x="520" y="390" width="160" height="410" fill="${C.kelp}"/><circle cx="655" cy="600" r="9" fill="${C.sun}"/>${grain(1200, 800, 0.2)}`),
  },
  {
    file: 'cup-overhead.png', title: 'Overhead, cup on timber', cat: 2, tags: ['photography', 'overhead'],
    note: 'The video should open on something this still.',
    svg: svg(1000, 1000, `<rect width="1000" height="1000" fill="#7a5638"/>${Array.from({ length: 9 }, (_, i) => `<rect x="0" y="${i * 115}" width="1000" height="3" fill="rgba(0,0,0,.18)"/>`).join('')}<circle cx="500" cy="500" r="290" fill="${C.cream}"/><circle cx="500" cy="500" r="238" fill="#3b2416"/><path d="M400 520 q100 -150 200 0 q-100 110 -200 0" fill="#d9b48a" opacity=".9"/><rect x="760" y="455" width="150" height="90" rx="45" fill="none" stroke="${C.cream}" stroke-width="40"/>${grain(1000, 1000, 0.25)}`),
  },
  {
    file: 'badge-marks.png', title: 'Round marks, three tries', cat: 3, tags: ['logo', 'badge'],
    svg: svg(1300, 560, `<rect width="1300" height="560" fill="${C.cream}"/>${[[230, C.deep], [650, C.rust], [1070, C.kelp]].map(([x, col], i) => `<circle cx="${x}" cy="280" r="170" fill="none" stroke="${col}" stroke-width="10"/><circle cx="${x}" cy="280" r="140" fill="${i === 1 ? col : 'none'}" stroke="${col}" stroke-width="3"/><text x="${x}" y="${[320, 316, 308][i]}" text-anchor="middle" font-family="serif" font-size="${[120, 108, 82][i]}" font-weight="700" fill="${i === 1 ? C.cream : col}">${['T', 'TT', 'T&amp;T'][i]}</text>`).join('')}`),
  },
  {
    file: 'menu-board.png', title: 'Menu board, hand-set', cat: 1, tags: ['layout', 'signage'],
    svg: svg(900, 1200, `<rect width="900" height="1200" fill="${C.deep}"/><text x="80" y="170" font-family="serif" font-size="96" fill="${C.cream}">Today</text><rect x="80" y="210" width="740" height="4" fill="${C.sun}"/>${['Filter', 'Flat white', 'Cortado', 'Cold brew', 'Oat anything', 'Cardamom bun', 'Toast, salted butter'].map((t, i) => `<text x="80" y="${330 + i * 108}" font-family="serif" font-size="56" fill="${C.cream}">${t}</text><text x="820" y="${330 + i * 108}" text-anchor="end" font-family="sans-serif" font-size="44" fill="${C.sand}">${['3', '3.6', '3.4', '4', '+.5', '3.2', '2.8'][i]}</text>`).join('')}${grain(900, 1200, 0.2)}`),
  },
  {
    file: 'night-window.png', title: 'One window lit', cat: 2, tags: ['photography', 'night'],
    note: 'Closing shot. Warm inside, blue outside.',
    svg: svg(1400, 800, `<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b2a"/><stop offset="1" stop-color="#1c3550"/></linearGradient></defs><rect width="1400" height="800" fill="url(#n)"/><rect x="180" y="250" width="1040" height="550" fill="#0b1520"/><rect x="560" y="390" width="250" height="300" fill="#f2b65a"/><rect x="680" y="390" width="8" height="300" fill="#0b1520"/><rect x="560" y="535" width="250" height="8" fill="#0b1520"/><ellipse cx="685" cy="760" rx="330" ry="46" fill="#f2b65a" opacity=".18"/>${grain(1400, 800, 0.3)}`),
  },
  {
    file: 'colour-chips.png', title: 'Paint chips from the harbour wall', cat: 3, tags: ['palette'],
    svg: svg(1200, 500, `<rect width="1200" height="500" fill="#f2f0ea"/>${[C.deep, C.sea, C.kelp, C.sun, C.rust, C.sand].map((col, i) => `<rect x="${50 + i * 186}" y="60" width="170" height="380" fill="${col}"/><rect x="${50 + i * 186}" y="360" width="170" height="80" fill="#fff"/>`).join('')}`),
  },
  {
    file: 'label-sheet.png', title: 'Label sheet, three origins', cat: 1, tags: ['packaging', 'label'],
    svg: svg(1300, 760, `<rect width="1300" height="760" fill="#ddd6c8"/>${[[C.rust, 'KENYA'], [C.sea, 'PERU'], [C.kelp, 'SUMATRA']].map(([col, name], i) => `<rect x="${70 + i * 400}" y="90" width="360" height="580" fill="${C.cream}"/><rect x="${70 + i * 400}" y="90" width="360" height="150" fill="${col}"/><text x="${250 + i * 400}" y="190" text-anchor="middle" font-family="serif" font-size="60" font-weight="700" fill="${C.cream}">T&amp;T</text><text x="${250 + i * 400}" y="380" text-anchor="middle" font-family="sans-serif" font-size="46" fill="${C.ink}" letter-spacing="6">${name}</text><rect x="${130 + i * 400}" y="430" width="240" height="3" fill="${col}"/><text x="${250 + i * 400}" y="520" text-anchor="middle" font-family="sans-serif" font-size="30" fill="${C.ink}">washed, 1900m</text>`).join('')}`),
  },
  {
    file: 'tote.png', title: 'Tote, big mark', cat: 1, tags: ['merch'],
    svg: svg(900, 1050, `<rect width="900" height="1050" fill="${C.sun}"/><path d="M300 330 q0 -230 150 -230 q150 0 150 230" fill="none" stroke="#efe6d3" stroke-width="30"/><rect x="170" y="320" width="560" height="620" fill="#efe6d3"/><text x="450" y="700" text-anchor="middle" font-family="serif" font-size="300" font-weight="700" fill="${C.deep}">T</text>${waves(900, 770, 2, 30, C.deep, 6)}${grain(900, 1050, 0.15)}`),
  },
  {
    file: 'kelp-illustration.png', title: 'Kelp, cut paper', cat: 3, tags: ['illustration', 'organic'],
    svg: svg(800, 1100, `<rect width="800" height="1100" fill="${C.foam}"/>${[[200, C.kelp, 1], [400, C.sea, -1], [600, C.kelp, 1]].map(([x, col, dir]) => `<path d="M${x} 1100 C ${x + 120 * dir} 850, ${x - 120 * dir} 620, ${x + 60 * dir} 380 S ${x - 80 * dir} 120, ${x} 40" fill="none" stroke="${col}" stroke-width="46" stroke-linecap="round"/>${Array.from({ length: 6 }, (_, i) => `<ellipse cx="${x + (i % 2 ? 70 : -70) * dir}" cy="${930 - i * 150}" rx="62" ry="26" fill="${col}" transform="rotate(${i % 2 ? 30 : -30} ${x + (i % 2 ? 70 : -70) * dir} ${930 - i * 150})"/>`).join('')}`).join('')}`),
  },
];
