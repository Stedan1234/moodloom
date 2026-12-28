// The press: prints a brand onto blanks.
//
// Every scene in public/mockups is a picture of things left white (3D renders
// and AI-generated photographs), plus a
// map of which parts take which paint and the shape each piece of artwork has
// in the picture (see studio/mockups.py and studio/photos/blanks.py). Colour and artwork are multiplied
// into the picture in linear light, so the shadows, folds and paper grain
// that were really there stay on top of the ink.
const WHITE = 0.8148 // how bright the blanks are, in linear light

const LIN = new Float32Array(256).map((_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4))
const OUT = new Uint8ClampedArray(4097).map((_, i) => 255 * (i / 4096 <= 0.0031308 ? (i / 4096) * 12.92 : 1.055 * (i / 4096) ** (1 / 2.4) - 0.055))
const out = (v) => OUT[v >= 1 ? 4096 : v <= 0 ? 0 : (v * 4096) | 0]
const rgb = (hex) => [1, 3, 5].map((i) => LIN[parseInt(hex.slice(i, i + 2), 16)])

const loaded = new Map()
export function picture(src) {
  if (!src) return Promise.resolve(null)
  if (!loaded.has(src)) {
    loaded.set(src, new Promise((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = () => {
        loaded.delete(src)
        resolve(null)
      }
      img.src = src
    }))
  }
  return loaded.get(src)
}

const scenes = new Map()
function scene(name) {
  if (!scenes.has(name)) {
    const at = `${import.meta.env.BASE_URL}mockups/${name}`
    const job = Promise.all([picture(`${at}.webp`), picture(`${at}-paint.webp`), fetch(`${at}.json`).then((r) => r.json())]).then(([photo, paint, shape]) => {
      if (!photo || !paint) throw new Error(`No ${name} scene`)
      const read = (img) => {
        const canvas = document.createElement('canvas')
        canvas.width = shape.w
        canvas.height = shape.h
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, shape.w, shape.h)
        return ctx.getImageData(0, 0, shape.w, shape.h).data
      }
      return { ...shape, photo: read(photo), paint: read(paint) }
    })
    job.catch(() => scenes.delete(name))
    scenes.set(name, job)
  }
  return scenes.get(name)
}

// The projective map that takes the unit square to four corners.
function homography([x0, y0, x1, y1, x2, y2, x3, y3]) {
  const [dx1, dx2, sx] = [x1 - x3, x2 - x3, x0 - x1 + x3 - x2]
  const [dy1, dy2, sy] = [y1 - y3, y2 - y3, y0 - y1 + y3 - y2]
  const det = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / det
  const h = (dx1 * sy - sx * dy1) / det
  return (u, v) => {
    const w = g * u + h * v + 1
    return [((x1 - x0 + g * x1) * u + (x2 - x0 + h * x2) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y2 - y0 + h * y2) * v + y0) / w]
  }
}

// Artwork's corner grid in pixels, fine enough that straight steps hide.
function points({ nu, nv, xy }, w, h) {
  if (nu > 1 || nv > 1) return { nu, nv, at: (i, j) => [xy[(j * (nu + 1) + i) * 2] * w, xy[(j * (nu + 1) + i) * 2 + 1] * h] }
  const map = homography(xy)
  const n = 24
  return { nu: n, nv: n, at: (i, j) => { const [x, y] = map(i / n, j / n); return [x * w, y * h] } }
}

/**
 * Lay artwork over the picture. For each pixel it covers, `ink(index, r, g,
 * b, a)` is called with the artwork's colour in linear light.
 */
function lay(shape, w, h, art, ink) {
  const { nu, nv, at } = points(shape, w, h)
  const [aw, ah] = [art.width, art.height]
  const src = art.getContext('2d').getImageData(0, 0, aw, ah).data
  const seen = new Uint8Array(w * h)
  const px = [0, 0, 0, 0]
  const sample = (u, v) => {
    const x = Math.min(aw - 1.001, Math.max(0, u * aw - 0.5))
    const y = Math.min(ah - 1.001, Math.max(0, (1 - v) * ah - 0.5))
    const [xi, yi] = [x | 0, y | 0]
    const [fx, fy] = [x - xi, y - yi]
    px.fill(0)
    for (let k = 0; k < 4; k++) {
      const i = ((yi + (k >> 1)) * aw + xi + (k & 1)) * 4
      const a = ((k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy) * src[i + 3]) / 255
      px[0] += LIN[src[i]] * a
      px[1] += LIN[src[i + 1]] * a
      px[2] += LIN[src[i + 2]] * a
      px[3] += a
    }
  }
  const tri = (a, b, c, ua, ub, uc) => {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (!area) return
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])))
    const x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])))
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])))
    const y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const [cx, cy] = [x + 0.5, y + 0.5]
        const wb = ((cx - a[0]) * (c[1] - a[1]) - (cy - a[1]) * (c[0] - a[0])) / area
        const wc = ((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0])) / area
        const wa = 1 - wb - wc
        const i = y * w + x
        if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4 || seen[i]) continue
        seen[i] = 1
        sample(ua[0] * wa + ub[0] * wb + uc[0] * wc, ua[1] * wa + ub[1] * wb + uc[1] * wc)
        if (px[3] > 0.003) ink(i, px[0] / px[3], px[1] / px[3], px[2] / px[3], px[3])
      }
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const [p, q, r, s] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]
      const [u0, u1, v0, v1] = [i / nu, (i + 1) / nu, j / nv, (j + 1) / nv]
      tri(p, q, s, [u0, v0], [u1, v0], [u1, v1])
      tri(p, s, r, [u0, v0], [u1, v1], [u0, v1])
    }
  }
}

/**
 * Print a scene.
 *  paints  up to three colours, for the parts mapped red, green and blue
 *  art     { surface, canvas, on, mode } where `on` limits the artwork to one
 *          paint (0 for the unpainted parts) and mode is:
 *            stock   printed paper, replaces the colour beneath
 *            ink     a print straight on to a coloured material
 *            screen  lit from behind
 */
export async function print(name, paints, art) {
  const s = await scene(name)
  const { w, h, photo, paint } = s
  const n = w * h
  const cols = paints.map(rgb)
  const albedo = new Float32Array(n * 3).fill(WHITE)
  let glow = null
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const sum = paint[p] + paint[p + 1] + paint[p + 2]
    if (sum < 3) continue
    for (let c = 0; c < 3; c++) {
      let v = WHITE * Math.max(0, 1 - sum / 255)
      for (let k = 0; k < cols.length; k++) v += (cols[k][c] * paint[p + k]) / 255
      albedo[i * 3 + c] = v
    }
  }
  for (const { surface, canvas, on, mode = 'stock' } of art) {
    if (!canvas || !s.surfaces[surface]) continue
    if (mode === 'screen') glow ||= new Float32Array(n * 4)
    lay(s.surfaces[surface], w, h, canvas, (i, r, g, b, a) => {
      if (on === 0) a *= Math.max(0, 1 - (paint[i * 4] + paint[i * 4 + 1] + paint[i * 4 + 2]) / 255)
      else if (on) a *= paint[i * 4 + on - 1] / 255
      if (mode === 'screen') return void glow.set([r, g, b, a], i * 4)
      const k = mode === 'ink' ? WHITE : 1
      const j = i * 3
      albedo[j] += (r * k - albedo[j]) * a
      albedo[j + 1] += (g * k - albedo[j + 1]) * a
      albedo[j + 2] += (b * k - albedo[j + 2]) * a
    })
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(w, h)
  for (let i = 0; i < n; i++) {
    const lit = glow ? glow[i * 4 + 3] : 0
    for (let c = 0; c < 3; c++) {
      const light = LIN[photo[i * 4 + c]]
      // Real pigment never goes fully black: a little light always comes back.
      let v = (light * (albedo[i * 3 + c] * 0.985 + 0.012)) / WHITE
      if (lit) v = v * (1 - lit) + (glow[i * 4 + c] * 0.94 + light * 0.5) * lit
      img.data[i * 4 + c] = out(v)
    }
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93))
  return URL.createObjectURL(blob)
}
