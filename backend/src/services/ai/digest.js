// "What this board has in common", computed with no model at all: the
// colours its references share, how they lean (dark, warm, muted…), the
// tags used most and the mix of kinds. Always available, costs nothing,
// sends nothing anywhere; it is also the factual backbone a direction note
// is given so the language model doesn't have to guess at colour.
import { kmeans } from '../../lib/kmeans.js';
import { hexToLab, labToRgb, rgbToHex, deltaE2000, describeColor } from '../../lib/color.js';

const HUE = 1.6;

export function sharedPalette(items) {
  // Every swatch of every item becomes a weighted point: each item counts
  // once in total, split across its swatches by their share of the image.
  const points = [];
  const weights = [];
  for (const item of items) {
    for (const swatch of item.palette || []) {
      const lab = hexToLab(swatch.hex);
      if (!lab) continue;
      points.push(lab);
      weights.push((swatch.pct ?? 0) / 100);
    }
  }
  if (points.length === 0) return [];

  // Weighted k-means by repetition: each point is repeated in proportion to
  // its weight (resolution of 5%), which is simple and exact enough here.
  // Sorted first, so the answer never depends on the order things were pinned.
  const order = points.map((p, i) => i).sort((i, j) => points[i][0] - points[j][0] || points[i][1] - points[j][1] || points[i][2] - points[j][2] || weights[i] - weights[j]);
  const expanded = [];
  for (const i of order) {
    const [L, A, B] = points[i];
    const copies = Math.max(1, Math.round(weights[i] * 20));
    // Hue counts for more than lightness here: a shadow and a highlight are
    // one colour to a designer, a navy and a near-black are two.
    for (let c = 0; c < copies; c++) expanded.push(L, A * HUE, B * HUE);
  }
  // One start can settle on a poor grouping, so take the tightest of several.
  const flat = Float32Array.from(expanded);
  let result = null;
  for (let seed = 1; seed <= 16; seed++) {
    const run = kmeans(flat, 3, 8, { maxIterations: 30, seed });
    let spread = 0;
    for (let i = 0; i < flat.length; i++) spread += (flat[i] - run.centroids[run.assignments[(i / 3) | 0] * 3 + (i % 3)]) ** 2;
    if (!result || spread < result.spread - 1e-6) result = { ...run, spread };
  }

  let clusters = [];
  for (let c = 0; c < result.k; c++) {
    if (result.counts[c] === 0) continue;
    clusters.push({ lab: [result.centroids[c * 3], result.centroids[c * 3 + 1] / HUE, result.centroids[c * 3 + 2] / HUE], count: result.counts[c] });
  }
  for (;;) {
    let best = null;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const d = deltaE2000(clusters[i].lab, clusters[j].lab);
        if (d < 10 && (!best || d < best.d)) best = { i, j, d };
      }
    }
    if (!best) break;
    const a = clusters[best.i];
    const b = clusters[best.j];
    const count = a.count + b.count;
    a.lab = a.lab.map((v, k) => (v * a.count + b.lab[k] * b.count) / count);
    a.count = count;
    clusters.splice(best.j, 1);
  }
  clusters.sort((a, b) => b.count - a.count);
  clusters = clusters.slice(0, 6);
  const total = clusters.reduce((sum, c) => sum + c.count, 0);
  return clusters.map((c) => ({
    hex: rgbToHex(...labToRgb(...c.lab)),
    pct: Math.round((c.count / total) * 1000) / 10,
    name: describeColor(c.lab),
  }));
}

function tally(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

// Words that carry no picture of their own.
const PLAIN = new Set(`a about above after again all almost along already also although always am among an and another any anything are around as ask asked at away back be because been before began being below best better between both but by came can can't come could did didn't do does doesn't doing don't done down each either else end enough even ever every everything few find first for from full gave get give go goes going gone good got great had half has have having he her here hers herself him himself his how i i'd i'll i'm i've if in instead into is isn't it it's its itself just keep kind knew know last least left less let let's like little long look looked looks lot made make makes making many may maybe me mean might more most much must my myself near need never new next no nobody none nor not nothing now of off often on once one only onto or other our ours out over own page part people perhaps place put quite rather really said same saw say see seem seen shall she should show since small so some something still such take tell than that that's the their them then there these they they're thing things think this those though thought through time to together too took toward two under until up upon us use used very want wanted was wasn't way we we're well went were what when where which while who whole whom whose why will with within without won't work would yes yet you you're your yours`.split(/\s+/));

// The same word in its plural or past form should count once. Crude on
// purpose: it only has to group, not to be a dictionary.
const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(sses|shes|ches|xes)$/, (m) => m.slice(0, -2)).replace(/([^s])s$/, '$1');

/**
 * Imagery that keeps coming up in the passages on the board: words found in
 * at least two different passages, with which ones. Plain counting, so the
 * words of a confidential manuscript never leave the server.
 */
export function findMotifs(items) {
  const passages = items.filter((it) => it.media_type === 'quote' && it.note);
  const found = new Map();
  for (const it of passages) {
    const words = it.note.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}][\p{L}'-]{2,}/gu) || [];
    for (const word of words) {
      const plain = word.replace(/'s$/, '');
      if (PLAIN.has(word) || PLAIN.has(plain) || plain.length < 3) continue;
      const key = stem(plain);
      const entry = found.get(key) || { forms: new Map(), ids: new Set() };
      entry.forms.set(plain, (entry.forms.get(plain) || 0) + 1);
      entry.ids.add(it.id);
      found.set(key, entry);
    }
  }
  return {
    passageCount: passages.length,
    motifs: [...found.values()]
      .filter((e) => e.ids.size >= 2)
      .map((e) => ({ word: [...e.forms].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0], itemIds: [...e.ids] }))
      .sort((a, b) => b.itemIds.length - a.itemIds.length || a.word.localeCompare(b.word))
      .slice(0, 12),
  };
}

export function buildDigest(items) {
  const analysed = items.filter((it) => it.palette?.length);
  const traits = tally(analysed.flatMap((it) => it.meta?.traits || [])).map(([trait, count]) => ({
    trait,
    share: Math.round((count / analysed.length) * 100),
  }));
  return {
    itemCount: items.length,
    analysedCount: analysed.length,
    palette: sharedPalette(analysed),
    // Only a lean that most of the board shares is worth stating.
    traits: traits.filter((t) => t.share >= 40),
    tags: tally(items.flatMap((it) => it.tags || []))
      .slice(0, 12)
      .map(([tag, count]) => ({ tag, count })),
    kinds: Object.fromEntries(tally(items.map((it) => it.media_type))),
    ...findMotifs(items),
    notedCount: items.filter((it) => it.media_type !== 'quote' && it.note && it.note.trim()).length,
  };
}
