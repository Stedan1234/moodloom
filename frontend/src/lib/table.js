// Where things go on the table. Everything here is plain arithmetic on
// {x, y, w, z}, so it can be laid out before a single card is drawn.
const GAP = 22

export function heightOf(item, w) {
  const strip = item.palette?.length && (item.media_type === 'image' || item.thumbnail_url) ? 6 : 0
  if (item.thumbnail_url && item.width && item.height) return (w * item.height) / item.width + strip
  if (item.thumbnail_url) return w * 0.75 + strip
  if (item.media_type === 'quote') return Math.max(110, 74 + (Math.min((item.note || '').length, 420) / (w / 8.6)) * 23)
  if (item.media_type === 'font') return 132
  if (item.media_type === 'video') return (w * 9) / 16
  if (item.media_type === 'link') return 112
  return 92
}

// Shortest column first, like the wall.
function columns(items, x0, y0, count, w) {
  const heights = Array(count).fill(0)
  const out = items.map((item) => {
    const c = heights.indexOf(Math.min(...heights))
    const spot = { id: item.id, x: x0 + c * (w + GAP), y: y0 + heights[c], w }
    heights[c] += heightOf(item, w) + GAP
    return spot
  })
  return { out, width: count * (w + GAP) - GAP, height: Math.max(...heights) - GAP }
}

function hueOf(item) {
  const chroma = (hex) => {
    const n = parseInt(hex.slice(1), 16)
    const [r, g, b] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
    const max = Math.max(r, g, b)
    const d = max - Math.min(r, g, b)
    if (!d) return { hue: 0, c: 0 }
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return { hue: h * 60, c: d }
  }
  // The colour you'd name it by: strong first, then how much of it there is.
  const best = (item.palette || []).map((p) => ({ ...chroma(p.hex), pct: p.pct })).filter((p) => p.c > 0.16).sort((a, b) => b.c * Math.sqrt(b.pct) - a.c * Math.sqrt(a.pct))[0]
  return best ? best.hue : item.palette?.length ? 400 : 500
}

export function arrange(items, how, categories = [], shape = 1.3) {
  const w = 240
  const across = Math.max(2, Math.min(8, Math.ceil(Math.sqrt(items.length * Math.min(2, shape) * 1.15))))
  if (how === 'colour') {
    return columns([...items].map((item) => ({ item, hue: hueOf(item) })).sort((a, b) => a.hue - b.hue).map((e) => e.item), 0, 0, across, w).out
  }
  const groups = (how === 'kind'
    ? [['image'], ['video', 'lottie', 'model'], ['link'], ['font'], ['quote'], ['pdf', 'file']].map((kinds) => items.filter((i) => kinds.includes(i.media_type)))
    : [...categories.map((c) => items.filter((i) => i.category_id === c.id)), items.filter((i) => !categories.some((c) => c.id === i.category_id))]
  ).filter((g) => g.length)
  const out = []
  let x = 0
  let y = 0
  let rowHeight = 0
  const limit = across * (w + GAP) * 1.35
  for (const group of groups) {
    const cols = Math.min(4, Math.max(1, Math.round(Math.sqrt(group.length))))
    const width = cols * (w + GAP) - GAP
    if (x > 0 && x + width > limit) {
      x = 0
      y += rowHeight + 110
      rowHeight = 0
    }
    const placed = columns(group, x, y, cols, w)
    out.push(...placed.out)
    x += placed.width + 110
    rowHeight = Math.max(rowHeight, placed.height)
  }
  return out
}

export function boundsOf(items, spots) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const item of items) {
    const s = spots.get(item.id)
    if (!s) continue
    x0 = Math.min(x0, s.x)
    y0 = Math.min(y0, s.y)
    x1 = Math.max(x1, s.x + s.w)
    y1 = Math.max(y1, s.y + heightOf(item, s.w))
  }
  return x0 === Infinity ? { x: 0, y: 0, w: 800, h: 600 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

// Give a place to anything that hasn't one: the whole board the first time,
// and after that in a column down the left, where new arrivals are easy to see.
export function placeMissing(items, spots, categories, shape) {
  const missing = items.filter((i) => !spots.has(i.id))
  if (!missing.length) return []
  if (missing.length === items.length) return arrange(items, 'thread', categories, shape).map((s, z) => ({ ...s, z }))
  const b = boundsOf(items, spots)
  let y = b.y
  return missing.map((item) => {
    const s = { id: item.id, x: b.x - 240 - GAP * 3, y, w: 240, z: 0 }
    y += heightOf(item, 240) + GAP
    return s
  })
}

// A row, tops level and heights equal, in the order they already lie.
export function lineUp(items, spots) {
  const row = [...items].sort((a, b) => spots.get(a.id).x - spots.get(b.id).x)
  const b = boundsOf(items, spots)
  const h = Math.max(160, Math.min(420, row.reduce((sum, i) => sum + heightOf(i, spots.get(i.id).w), 0) / row.length))
  let x = b.x
  return row.map((item) => {
    const own = spots.get(item.id)
    const scaled = item.thumbnail_url ? Math.max(90, (own.w * h) / heightOf(item, own.w)) : own.w
    const s = { ...own, id: item.id, x, y: b.y, w: scaled }
    x += scaled + GAP
    return s
  })
}

// Pull a selection together without changing anyone's size.
export function gather(items, spots) {
  const b = boundsOf(items, spots)
  const w = items.reduce((sum, i) => sum + spots.get(i.id).w, 0) / items.length
  const placed = columns([...items].sort((a, c) => spots.get(a.id).y - spots.get(c.id).y || spots.get(a.id).x - spots.get(c.id).x), 0, 0, Math.max(2, Math.ceil(Math.sqrt(items.length))), w)
  const dx = b.x + b.w / 2 - placed.width / 2
  const dy = b.y + b.h / 2 - placed.height / 2
  return placed.out.map((s) => ({ ...spots.get(s.id), ...s, x: s.x + dx, y: s.y + dy }))
}
