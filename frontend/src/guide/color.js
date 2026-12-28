// Colour maths for the guide: conversions people paste into other tools,
// contrast, and the working palette a guide's own pages are set in.
const HEX = /^#[0-9a-f]{6}$/i
export const isHex = (v) => HEX.test(v || '')
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const toHex = (parts) => '#' + parts.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
export const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return toHex(x.map((v, i) => v + (y[i] - v) * t))
}

// The plain arithmetic conversion, with no paper or ink profile behind it.
// Good enough to start a print conversation; the guide says as much.
export function cmyk(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255)
  const k = 1 - Math.max(r, g, b)
  if (k > 0.999) return [0, 0, 0, 100]
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((v) => Math.round(v * 100))
}

export function luminance(hex) {
  const lin = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = rgb(hex).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
// WCAG 2 levels, in words a non-specialist can act on.
export function rating(ratio) {
  if (ratio >= 7) return { grade: 'AAA', words: 'Any text' }
  if (ratio >= 4.5) return { grade: 'AA', words: 'Any text' }
  if (ratio >= 3) return { grade: 'AA large', words: 'Headlines only' }
  return null
}

export function themeFor(kit) {
  const colors = (kit.colors || []).filter((c) => isHex(c.hex))
  const role = (r) => colors.find((c) => c.role === r)?.hex
  const byLight = [...colors].sort((a, b) => luminance(b.hex) - luminance(a.hex))
  const lightest = byLight[0]?.hex
  const darkest = byLight.at(-1)?.hex
  const paper = lightest && luminance(lightest) > 0.72 ? lightest : '#ffffff'
  const ink = darkest && contrast(darkest, paper) >= 9 ? darkest : '#141414'
  const lead = role('primary') || colors[0]?.hex || ink
  const accent = role('accent') || role('secondary') || colors.find((c) => c.hex !== lead && c.hex !== paper)?.hex || lead
  const second = role('secondary') || accent
  const on = (hex) => {
    const best = contrast(hex, paper) >= contrast(hex, ink) ? paper : ink
    if (contrast(hex, best) >= 4.5) return best
    return contrast(hex, '#ffffff') >= contrast(hex, '#111111') ? '#ffffff' : '#111111'
  }
  return { paper, ink, lead, accent, second, on, soft: mix(paper, ink, 0.06), line: mix(paper, ink, 0.2), mute: mix(ink, paper, 0.28) }
}

export function coloursAsCss(colors) {
  const slug = (c, i) => (c.name || `colour-${i + 1}`).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `colour-${i + 1}`
  return `:root {\n${colors.map((c, i) => `  --${slug(c, i)}: ${c.hex.toLowerCase()};`).join('\n')}\n}\n`
}

// The decisions as a drawing. Figma, Illustrator and Penpot turn pasted SVG
// into shapes, so the swatches and names land on the canvas and stay editable.
export function guideAsSvg(kit) {
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
  const colors = (kit.colors || []).filter((c) => isHex(c.hex))
  const type = (kit.typography || []).filter((t) => t.family)
  const top = type.length ? 330 : 270
  const text = (x, y, size, words, more = '') => `<text x="${x}" y="${y}" font-family="Inter, sans-serif" font-size="${size}" fill="#16201d"${more}>${esc(words)}</text>`
  const swatches = colors.map((c, i) => {
    const x = 40 + i * 180
    return `<g id="${esc(c.name || c.hex)}"><rect x="${x}" y="40" width="160" height="160" rx="6" fill="${c.hex.toLowerCase()}"/>${text(x, 226, 15, c.name || 'Colour')}${text(x, 246, 13, c.hex.toUpperCase())}</g>`
  })
  const faces = type.map((t, i) => `<text x="${40 + i * 360}" y="310" font-family="${esc(t.family)}" font-size="30" fill="#16201d">${esc(t.family)}</text>`)
  const width = Math.max(40 + colors.length * 180 + 20, 40 + type.length * 360, 400)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${top}" viewBox="0 0 ${width} ${top}"><g id="${esc(kit.name || 'Brand')}">${swatches.join('')}${faces.join('')}</g></svg>`
}
