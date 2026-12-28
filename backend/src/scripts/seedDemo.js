// Fills an account with a believable demo project, through the public API,
// so it exercises exactly what a real user's browser does.
//
//   npm run demo:seed                       (API on http://localhost:3001)
//   npm run demo:seed -- https://your.host  (somewhere else)
//   DEMO_OFFLINE=1 npm run demo:seed        (skip references that need the internet)
//
// It creates (or logs in to) demo@moodloom.test / moodloom-demo and adds a
// project called "Tide & Timber". Every picture was made for this demo
// (see studio/), so none of it belongs to anyone else.
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ART } from './demo/art.js';

const BASE = (process.argv[2] || 'http://localhost:3001').replace(/\/+$/, '') + '/api';
const EMAIL = process.env.DEMO_EMAIL || 'demo@moodloom.test';
const PASSWORD = process.env.DEMO_PASSWORD || 'moodloom-demo';
const OFFLINE = Boolean(process.env.DEMO_OFFLINE);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let token = null;
async function call(method, route, body, isForm = false) {
  const res = await fetch(BASE + route, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${route} -> ${res.status} ${data?.error || ''}`);
  return data;
}

const picture = (art) => fs.readFileSync(path.join(__dirname, 'demo', 'art', art.file));

// A two-page PDF built by hand (no dependency): a pretend client brief with
// selectable text, for trying "pin this passage".
function makePdf() {
  const pages = [
    ['Tide & Timber: notes from the first call', '', 'We roast in a converted net loft on Harbour Road. People walk past', 'on the way to the ferry and most of them do not know we are here.', '', 'We want the place to feel like the harbour at six in the morning:', 'quiet, a bit salty, warm when you step inside.', '', 'We do not want to look like every other speciality coffee brand.', 'No black and white minimalism. No hand-drawn chalk lettering.'],
    ['What we need', '', 'A name mark we can stamp on a kraft bag in one colour.', 'Labels for three origins that feel like a family.', 'A sign for above the door that reads from the ferry queue.', '', 'Budget is small. Anything that needs four inks is out.', 'We open on the first Saturday in March.'],
  ];
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pageIds = [];
  const pagesId = objects.length + pages.length * 2 + 1;
  for (const lines of pages) {
    const esc = (t) => t.replace(/[\\()]/g, (ch) => `\\${ch}`);
    let stream = 'BT\n';
    lines.forEach((line, i) => {
      stream += `/${i === 0 ? 'F2' : 'F1'} ${i === 0 ? 22 : 13} Tf\n1 0 0 1 72 ${720 - i * (i === 0 ? 0 : 24) - (i > 0 ? 14 : 0)} Tm\n(${esc(line)}) Tj\n`;
    });
    stream += 'ET';
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Contents ${content} 0 R /Resources << /Font << /F1 ${font} 0 R /F2 ${bold} 0 R >> >> >>`));
  }
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

async function upload(projectId, buffer, name, type, fields = {}) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type }), name);
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null) form.append(k, String(v));
  return call('POST', `/projects/${projectId}/items/upload`, form, true);
}

async function main() {
  // account: log in if it exists, otherwise make one and claim it
  try {
    token = (await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD })).token;
  } catch {
    token = (await call('POST', '/auth/anonymous')).token;
    await call('POST', '/auth/claim', { email: EMAIL, password: PASSWORD });
    await call('PATCH', '/account', { displayName: 'Demo Designer' });
  }

  const project = await call('POST', '/projects', { name: 'Tide & Timber' });
  const pid = project.id;
  const cats = await call('GET', `/projects/${pid}/categories`);
  // Starter threads: Design Inspiration, Post & Content Ideas, Video Direction, Colour & Brand
  await call('PATCH', `/projects/${pid}/categories/${cats[1].id}`, { name: 'Packaging & Print' });

  await call('PATCH', `/projects/${pid}`, {
    stage: 'concepts',
    brief: {
      client: 'Tide & Timber, a harbour-side coffee roaster',
      summary: 'A name mark, a label family for three origins, and a sign for above the door, ahead of opening in March.',
      audience: 'Ferry commuters who walk past twice a day, and locals who already buy good coffee somewhere else.',
      goals: 'Be noticed from the ferry queue. Feel like the harbour at six in the morning: quiet, a bit salty, warm inside.',
      deliverables: 'One-colour mark for kraft bags. Three origin labels. Door sign. A short opening film for social.',
      constraints: 'Small budget. Nothing that needs four inks. Has to work stamped by hand.',
      tone: 'Quiet, warm, unhurried. Not minimal black-and-white, not chalkboard lettering.',
      deadline: '2027-03-06',
      keywords: ['quiet', 'salt', 'warm inside', 'one ink', 'hand-stamped'],
    },
  });

  const ids = {};
  for (const art of ART) {
    const jpg = picture(art);
    const item = await upload(pid, jpg, art.file, 'image/jpeg', { title: art.title, note: art.note, categoryId: art.cat === null ? undefined : cats[art.cat].id });
    if (art.tags) await call('PATCH', `/projects/${pid}/items/${item.id}`, { tags: art.tags });
    ids[art.file] = item.id;
    process.stdout.write('.');
  }

  const pdf = await upload(pid, makePdf(), 'tide-and-timber-first-call.pdf', 'application/pdf', { title: 'Notes from the first call' });
  await call('POST', `/projects/${pid}/items/quote`, { text: 'We want the place to feel like the harbour at six in the morning: quiet, a bit salty, warm when you step inside.', fromItemId: pdf.id, page: 1, tags: ['brief'] });
  await call('POST', `/projects/${pid}/items/quote`, { text: 'Anything that needs four inks is out.', fromItemId: pdf.id, page: 2, categoryId: cats[1].id, tags: ['constraint'] });
  await call('POST', `/projects/${pid}/items/quote`, { title: 'Second call', text: 'My grandfather ran the ferry. Everyone on it had salt on their coat and a warm cup in one hand.', tags: ['story'] });
  await call('POST', `/projects/${pid}/items/quote`, { title: 'Second call', text: 'In the morning the harbour is all timber and rope. By nine it’s just a car park. We’re for before nine.', tags: ['story'] });
  await call('POST', `/projects/${pid}/items/quote`, { title: 'Overheard in the queue', text: 'I don’t want a latte with a feather in it. I want something warm before the ferry.', tags: ['audience'] });

  // The brand's own files: two open-licensed typefaces and a logo drawn for
  // this demo (outlined, transparent background).
  const DEMO = path.join(__dirname, 'demo');
  const file = async (name, type, fields) => (await upload(pid, fs.readFileSync(path.join(DEMO, name)), name, type, fields)).id;
  const displayFont = await file('YoungSerif-Regular.woff2', 'font/woff2', { title: 'Young Serif', categoryId: cats[3].id });
  const textFont = await file('HankenGrotesk-Variable.woff2', 'font/woff2', { title: 'Hanken Grotesk', categoryId: cats[3].id });
  const wordmark = await file('wordmark.svg', 'image/svg+xml', { title: 'Wordmark on the waterline', categoryId: cats[3].id });
  const mark = await file('mark.svg', 'image/svg+xml', { title: 'The mark, one ink', categoryId: cats[3].id });
  const logo = await file('logo.svg', 'image/svg+xml', { title: 'Primary logo', categoryId: cats[3].id });
  await file('takeaway-cup.glb', 'model/gltf-binary', { title: 'Takeaway cup, sleeve test', note: 'Does the band read from across the road?', categoryId: cats[1].id });
  await file('tide-loop.json', 'application/json', { title: 'Tide loop for the opening film', categoryId: cats[2].id });

  if (!OFFLINE) {
    await call('POST', `/projects/${pid}/items`, { sourceUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'Pacing reference: slow, wide, no cuts', categoryId: cats[2].id, tags: ['film', 'pacing'] }).catch(() => {});
    await call('POST', `/projects/${pid}/items`, { sourceUrl: 'https://en.wikipedia.org/wiki/Letterpress_printing', note: 'For the hand-stamped feel.', categoryId: cats[1].id }).catch(() => {});
  }

  await call('PUT', `/projects/${pid}/workspace`, {
    content:
      '<h1>Where this is going</h1><p>They keep saying <mark>six in the morning</mark>. The harbour, not the coffee. Start from the place.</p><h2>What I keep coming back to</h2><ul><li><p>Deep sea green instead of black</p></li><li><p>One warm colour doing all the work (the rust, or the sun yellow, not both)</p></li><li><p>A serif with soft terminals, stamped slightly off-register</p></li></ul><h2>To check with them</h2><ol><li><p>Is the wave too literal?</p></li><li><p>Can the door sign be painted rather than printed?</p></li></ol><blockquote><p>“We do not want to look like every other speciality coffee brand.”</p></blockquote>',
  });

  await call('PUT', `/projects/${pid}/brand`, {
    data: {
      name: 'Tide & Timber',
      tagline: 'Small batch, slow roast, Harbour Road.',
      story: 'A roastery in a converted net loft on the harbour. The coffee is careful; the place is unhurried. People find it on the way to the ferry and come back on purpose.',
      audience: 'Commuters with five minutes, locals with an hour.',
      values: [
        { name: 'Unhurried', description: 'Nothing is rushed, including the customer.' },
        { name: 'Plain', description: 'Say what it is. Kraft, one ink, the origin and the weight.' },
        { name: 'Of the harbour', description: 'Colours and shapes come from the water and the boats, not from coffee clichés.' },
      ],
      voice: {
        summary: 'Speaks like someone who has been up since five and is glad you came in.',
        traits: [{ name: 'Short', description: 'Few words. No exclamation marks.' }, { name: 'Warm', description: 'Dry humour is fine. Cleverness is not the point.' }],
        weSay: ['Open from six.', 'Ask what’s on filter.', 'Rain’s in. So are we.'],
        weDontSay: ['Artisanal', 'Elevate your morning ritual'],
      },
      style: 'gridded',
      version: '1.0',
      contact: 'hello@tideandtimber.example',
      logos: [
        { itemId: logo, label: 'Primary', usage: 'Signs, labels, the top of a page.', background: '#f6efe1' },
        { itemId: mark, label: 'Mark', usage: 'Stamps, cups, anywhere small or square.', background: '#e9a23b' },
        { itemId: wordmark, label: 'Wordmark', usage: 'Long, narrow places. The wave stays rust.', background: '#f6efe1' },
      ],
      logoRules: { clearRatio: 0.5, minPx: 28, minMm: 14, donts: ['Use more than one colour in the mark'] },
      colors: [
        { hex: '#12303a', name: 'Deep water', role: 'primary', share: 34, meaning: 'The harbour before sunrise.', usage: 'Type, the mark, large fields. Used instead of black.' },
        { hex: '#b5532f', name: 'Hull rust', role: 'accent', share: 12, meaning: 'Paint on the working boats.', usage: 'One thing per layout: a label band, a price, a button.' },
        { hex: '#e9a23b', name: 'First light', role: 'secondary', share: 10, meaning: 'The window that’s lit before anyone else’s.', usage: 'Sparingly, and never next to the rust.' },
        { hex: '#f6efe1', name: 'Sailcloth', role: 'neutral', share: 44, meaning: 'Warm and unbleached.', usage: 'Backgrounds and labels.' },
      ],
      typography: [
        { role: 'display', family: 'Young Serif', itemId: displayFont, weights: 'Regular only', usage: 'The mark, headlines, anything read from across the road. Set large and tight.', sample: 'Open from six' },
        { role: 'body', family: 'Hanken Grotesk', itemId: textFont, weights: 'Regular, Semibold', usage: 'Labels, prices, everything small. Never in capitals.', sample: 'Filter 3, flat white 3.6, toast with salted butter 2.8' },
      ],
      typeScale: { base: 16, ratio: 1.33 },
      layout: { columns: 12, margin: 6, gutter: 2, note: 'Hang things from the left. Leave the right edge open, the way the harbour is.' },
      applications: { show: ['stationery', 'website', 'social', 'poster', 'packaging', 'signage'], line: 'The harbour, before anyone’s awake.', url: 'tideandtimber.example', person: 'Ama Quist', role: 'Roasts, mostly' },
      imagery: { description: 'Still, wide, early. Natural light. Hands and objects more than faces.', itemIds: [ids['sea-horizon.jpg'], ids['cup-overhead.jpg'], ids['night-window.jpg']], avoid: 'Steam added afterwards. Anything with a filter on it.' },
      patterns: { description: 'A single hand-drawn wave line, repeated. Runs at one size only.', itemIds: [ids['wave-pattern.jpg'], ids['kelp-illustration.jpg']] },
      rules: [
        { kind: 'do', text: 'Leave kraft showing. The material is part of the brand.' },
        { kind: 'do', text: 'Use deep water where you would reach for black.' },
        { kind: 'dont', text: 'Put rust and first light side by side.' },
        { kind: 'dont', text: 'Add a second typeface for body text on packaging.' },
      ],
    },
  });

  // A second, smaller project so the home screen isn't a single card.
  const second = await call('POST', '/projects', { name: 'Stedan. site rebrand' });
  for (const art of [ART[4], ART[10], ART[7]]) {
    await upload(second.id, await sharp(picture(art)).modulate({ hue: 200 }).jpeg().toBuffer(), art.file, 'image/jpeg', { title: art.title });
  }

  console.log(`\nDone. Log in as ${EMAIL} / ${PASSWORD}`);
  console.log(JSON.stringify({ projectId: pid, secondProjectId: second.id, pdfId: pdf.id, ids }));
}

main().catch((err) => {
  console.error(`\nSeeding failed: ${err.message}`);
  process.exit(1);
});
