// "Download your whole project": every reference, note and file as one ZIP
// that makes sense without Moodloom. This is the data-ownership promise:
// the app is cloud-based, and nothing in it is trapped there.
//
// Layout inside the archive (one folder per project):
//   open-me-first.html     the whole project as one page, for any browser
//   README.txt             what each file is
//   project.json           name, brief, stage, categories
//   references.json        every board item with its note, tags and palette
//   references.md          the same, readable, with links
//   notes.html             the workspace notes, if any were written
//   brand-kit.json         the brand kit, if started
//   sketch.json            the sketch
//   direction-notes.md     AI direction notes, with what they were based on (and .json)
// services/importer.js reads all of this back in, so change the two together.
//   files/                 the uploaded files themselves
//   pictures/              small pictures of saved links and other files
import { ZipArchive } from 'archiver';
import { pool } from '../db/pool.js';
import * as storage from '../lib/storage.js';
import { ITEM_COLUMNS, serializeItem } from './serialize.js';

function safeName(name, fallback = 'project') {
  // eslint-disable-next-line no-control-regex
  const cleaned = String(name || '').replace(/[\u0000-\u001f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return cleaned.replace(/^\.+/, '') || fallback;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}

const README = `This folder is an export of a Moodloom project.

Start with open-me-first.html. On Windows, right-click the ZIP and choose
"Extract All" before you open it, or the pictures won't show.

open-me-first.html  the brief, the board and its notes, on one page
project.json        the project's name, brief, stage and categories
references.json     every reference on the board (data)
references.md       the same list, readable, with links
notes.html          the workspace notes, if any were written
brand-kit.json      the brand kit, if one was started
sketch.json         the sketch, if there is one; it opens in Moodloom
direction-notes.md  AI-written direction notes, if any, with their sources
files/              files that were uploaded to the board
pictures/           small pictures of the links and files on the board

To put this project into another Moodloom account, keep the ZIP as it is and
choose "Bring in a project" on your projects page.

References captured from the web are listed by link; only files that were
uploaded to Moodloom are included as files.
`;

// The page is opened straight from someone's disk, and collaborators wrote
// some of what's in it, so nothing in it may run or load from the web.
function page(title, style, body) {
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file: data:; style-src 'unsafe-inline'">` +
    `<title>${escapeHtml(title)}</title><style>${style}</style></head><body>${body}</body></html>`
  );
}

const NOTES_STYLE = 'body{font:16px/1.6 Georgia,serif;max-width:42rem;margin:3rem auto;padding:0 1rem}';
const OVERVIEW_STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#fcfcfa;color:#17231e;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:72rem;margin:0 auto;padding:3rem 1.25rem}
h1{font-size:clamp(2rem,6vw,3.4rem);line-height:1.05;letter-spacing:-.02em;margin:0 0 .5rem}
h2{font-size:1.5rem;margin:3.5rem 0 1rem}
a{color:inherit;overflow-wrap:anywhere}
.soft{color:#5b6661}
dl{display:grid;gap:1.1rem;max-width:44rem;margin:0}
dt{font-weight:600}dd{margin:0;white-space:pre-line}
.board{display:grid;grid-template-columns:repeat(auto-fill,minmax(15rem,1fr));gap:1.25rem;align-items:start}
article{background:#fff;border:1px solid #dfe3df;border-radius:10px;overflow:hidden}
article img{display:block;width:100%;height:auto;background:#eef0ec;min-height:3rem}
article div{padding:.9rem 1rem 1rem}
article h3{font-size:1rem;margin:0 0 .3rem;overflow-wrap:anywhere}
article p{margin:.35rem 0;white-space:pre-line;overflow-wrap:anywhere}
.small{font-size:.85rem}
.dots{display:flex;gap:4px;padding:0;margin-top:.7rem}
.dots i{width:22px;height:22px;border-radius:50%;border:1px solid #0002}
.notes{max-width:44rem}.notes img{max-width:100%}`;

const STAGE_NAMES = { brief: 'Brief', research: 'Research', concepts: 'Concepts', refine: 'Refining', deliver: 'Delivered' };
const BRIEF_LABELS = [
  ['client', 'Who it’s for'],
  ['summary', 'The job'],
  ['audience', 'Who has to respond to it'],
  ['goals', 'What it has to achieve'],
  ['deliverables', 'What gets handed over'],
  ['constraints', 'What can’t change'],
  ['tone', 'How it should feel'],
  ['deadline', 'Due'],
  ['keywords', 'Words to hold on to'],
];

function overview(p, references, notesHtml) {
  const brief = p.brief || {};
  const answers = BRIEF_LABELS.map(([key, label]) => [label, Array.isArray(brief[key]) ? brief[key].join(', ') : brief[key]]).filter(([, value]) => value);
  const card = (r) => {
    const target = r.file ? r.file.split('/').map(encodeURIComponent).join('/') : /^https?:\/\//i.test(r.link || '') ? r.link : null;
    const title = escapeHtml(r.heading);
    return (
      '<article>' +
      (r.picture ? `<img src="${escapeHtml(r.picture.split('/').map(encodeURIComponent).join('/'))}" alt="${title}">` : '') +
      `<div><h3>${target ? `<a href="${escapeHtml(target)}">${title}</a>` : title}</h3>` +
      (r.note ? `<p>${escapeHtml(r.note)}</p>` : '') +
      (r.category || r.tags.length ? `<p class="soft small">${escapeHtml([r.category, ...r.tags].filter(Boolean).join(' · '))}</p>` : '') +
      (r.palette?.length ? `<div class="dots">${r.palette.map((s) => `<i style="background:${/^#[0-9a-f]{3,8}$/i.test(s.hex) ? s.hex : 'none'}" title="${escapeHtml(s.hex)}"></i>`).join('')}</div>` : '') +
      '</div></article>'
    );
  };
  return page(
    p.name,
    OVERVIEW_STYLE,
    `<main><h1>${escapeHtml(p.name)}</h1>` +
      `<p class="soft">Stage: ${STAGE_NAMES[p.stage] || escapeHtml(p.stage)}. Saved from Moodloom on ${new Date().toISOString().slice(0, 10)}. No pictures? Extract the whole ZIP first, then open this page again.</p>` +
      `<h2>The brief</h2>${answers.length ? `<dl>${answers.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>` : '<p class="soft">Nothing written yet.</p>'}` +
      `<h2>The board</h2>${references.length ? `<div class="board">${references.map(card).join('')}</div>` : '<p class="soft">Nothing saved yet.</p>'}` +
      (notesHtml ? `<h2>Notes</h2><div class="notes">${notesHtml}</div>` : '') +
      '</main>'
  );
}

async function addProject(archive, projectId, folder) {
  const [project, categories, items, notes, brand, canvas, directions] = await Promise.all([
    pool.query('SELECT id, name, brief, stage, created_at, updated_at FROM projects WHERE id = $1', [projectId]),
    pool.query('SELECT id, name, position FROM categories WHERE project_id = $1 ORDER BY position, id', [projectId]),
    pool.query(`SELECT ${ITEM_COLUMNS} FROM board_items WHERE project_id = $1 ORDER BY position, id`, [projectId]),
    pool.query('SELECT content FROM workspace_notes WHERE project_id = $1', [projectId]),
    pool.query('SELECT data FROM brand_kits WHERE project_id = $1', [projectId]),
    pool.query('SELECT scene FROM canvases WHERE project_id = $1', [projectId]),
    pool.query(
      'SELECT content, model, prompt_version, source_item_ids, category_id, created_at FROM direction_notes WHERE project_id = $1 ORDER BY created_at',
      [projectId]
    ),
  ]);
  const p = project.rows[0];
  if (!p) return;
  const categoryName = new Map(categories.rows.map((c) => [c.id, c.name]));
  const add = (name, content) => archive.append(content, { name: `${folder}/${name}` });

  add('README.txt', README);
  add('project.json', JSON.stringify({ ...p, categories: categories.rows }, null, 2));

  const usedNames = new Set();
  const exported = [];
  const cards = [];
  const lines = [`# ${p.name}: references`, ''];
  for (const row of items.rows) {
    const item = serializeItem(row);
    let file = null;
    if (row.storage_key && (await storage.exists(row.storage_key))) {
      const ext = row.storage_key.split('.').pop();
      let base = safeName((row.file_name || '').replace(/\.[^.]+$/, ''), `reference-${row.id}`);
      let candidate = `${base}.${ext}`;
      for (let n = 2; usedNames.has(candidate.toLowerCase()); n++) candidate = `${base}-${n}.${ext}`;
      usedNames.add(candidate.toLowerCase());
      file = `files/${candidate}`;
      archive.append(storage.readStream(row.storage_key), { name: `${folder}/${file}` });
    }
    let picture = file && row.media_type === 'image' ? file : null;
    if (!picture && row.thumb_key && (await storage.exists(row.thumb_key))) {
      picture = `pictures/reference-${row.id}.${row.thumb_key.split('.').pop()}`;
      archive.append(storage.readStream(row.thumb_key), { name: `${folder}/${picture}` });
    }
    exported.push({
      id: item.id,
      kind: item.media_type,
      title: item.title,
      note: item.note,
      tags: item.tags,
      category: categoryName.get(item.category_id) || null,
      link: item.is_upload ? null : item.source_url,
      file,
      palette: item.palette,
      added: item.created_at,
      file_name: item.file_name,
      picture,
      preview: !item.is_upload && /^https?:/i.test(row.thumbnail_url || '') ? row.thumbnail_url : null,
      found_on: item.meta.foundOn || null,
      player: item.meta.provider ? { provider: item.meta.provider, videoId: item.meta.videoId, start: item.meta.start } : null,
      quoted_from: item.media_type === 'quote' && (item.meta.fromItemId || item.meta.fromTitle) ? { id: item.meta.fromItemId, title: item.meta.fromTitle, page: item.meta.page } : null,
      spot: item.spot,
    });
    const heading = item.title || (item.media_type === 'quote' ? 'Quote' : item.file_name || item.source_url || `Reference ${item.id}`);
    cards.push({ ...exported.at(-1), heading });
    lines.push(`## ${heading}`);
    lines.push(`- Kind: ${item.media_type}${categoryName.get(item.category_id) ? ` · ${categoryName.get(item.category_id)}` : ''}`);
    if (!item.is_upload && item.source_url) lines.push(`- Link: ${item.source_url}`);
    if (file) lines.push(`- File: ${file}`);
    if (item.tags.length) lines.push(`- Tags: ${item.tags.join(', ')}`);
    if (item.palette?.length) lines.push(`- Palette: ${item.palette.map((s) => `${s.hex} (${s.name})`).join(', ')}`);
    if (item.note) lines.push('', item.note);
    lines.push('');
  }
  add('references.json', JSON.stringify(exported, null, 2));
  add('references.md', lines.join('\n'));

  // Untouched notes are saved as an empty paragraph. A file of that opens as a
  // blank page and looks broken, so it's left out.
  const written = notes.rows[0]?.content || '';
  const hasNotes = /<(img|hr)\b/i.test(written) || written.replace(/<[^>]*>|&nbsp;|\s/g, '') !== '';
  const notesHtml = !hasNotes ? '' : /^\s*</.test(written) ? written : `<p>${escapeHtml(written).replace(/\n/g, '</p><p>')}</p>`;
  if (hasNotes) add('notes.html', page(`${p.name}: notes`, NOTES_STYLE, notesHtml));
  add('open-me-first.html', overview(p, cards, notesHtml));

  if (brand.rows[0]) add('brand-kit.json', JSON.stringify(brand.rows[0].data, null, 2));
  if (canvas.rows[0]) add('sketch.json', canvas.rows[0].scene);

  if (directions.rows.length) {
    const md = [`# ${p.name}: direction notes`, ''];
    for (const d of directions.rows) {
      const c = d.content;
      md.push(`## ${new Date(d.created_at).toISOString().slice(0, 10)}`, '', c.statement || '', '');
      for (const theme of c.themes || []) md.push(`### ${theme.name}`, theme.description, `Based on references: ${(theme.evidence || []).join(', ') || 'none cited'}`, '');
      if (c.typography) md.push(`**Type:** ${c.typography}`, '');
      if (c.imagery) md.push(`**Imagery:** ${c.imagery}`, '');
      for (const [label, key] of [['Avoid', 'avoid'], ['Tensions', 'tensions'], ['Gaps', 'gaps'], ['Next steps', 'next_steps']]) {
        if (c[key]?.length) md.push(`**${label}:**`, ...c[key].map((x) => `- ${x}`), '');
      }
      md.push(`_Written by ${d.model} (${d.prompt_version}) from reference ids ${d.source_item_ids.join(', ')}._`, '');
    }
    add('direction-notes.md', md.join('\n'));
    add('direction-notes.json', JSON.stringify(directions.rows.map(({ category_id, ...d }) => ({ ...d, category: categoryName.get(category_id) || null })), null, 2));
  }
}

function startZip(res, fileName) {
  const ascii = safeName(fileName, 'moodloom-export').replace(/[^\x20-\x7e]/g, '_');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${ascii}.zip"; filename*=UTF-8''${encodeURIComponent(safeName(fileName))}.zip`);
  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (err) => {
    console.error('Export failed:', err.message);
    res.destroy(err);
  });
  archive.pipe(res);
  return archive;
}

export async function streamProjectExport(project, res) {
  const archive = startZip(res, `${project.name} (Moodloom)`);
  await addProject(archive, project.id, safeName(project.name));
  await archive.finalize();
}

export async function streamAccountExport(userId, res) {
  const projects = await pool.query('SELECT id, name FROM projects WHERE user_id = $1 ORDER BY id', [userId]);
  const archive = startZip(res, 'Moodloom export');
  const used = new Set();
  for (const p of projects.rows) {
    let folder = safeName(p.name);
    for (let n = 2; used.has(folder.toLowerCase()); n++) folder = `${safeName(p.name)} (${n})`;
    used.add(folder.toLowerCase());
    await addProject(archive, p.id, folder);
  }
  if (projects.rows.length === 0) archive.append('No projects yet.\n', { name: 'README.txt' });
  await archive.finalize();
}
