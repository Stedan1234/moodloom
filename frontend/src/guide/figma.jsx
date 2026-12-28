// The guide's pages as a drawing. Figma, Illustrator, Affinity and Penpot all
// turn SVG into their own shapes, so a page arrives as text you can edit,
// boxes you can recolour and pictures you can swap, not as a screenshot.
//
// There is no separate layout to keep in step: the pages are laid out by the
// browser as usual, off screen at 1280 by 720, then read back piece by piece.
import { useEffect, useRef } from 'react'
import { Sheet } from './Guide'

const W = 1280
const H = 720
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])
const n = (v) => Math.round(v * 100) / 100

// Any CSS colour as a hex and an opacity, which every drawing program reads.
let dot
const known = new Map()
function paint(css) {
  if (!css || css === 'none' || css === 'transparent') return null
  if (!known.has(css)) {
    dot ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    dot.canvas.width = dot.canvas.height = 1
    dot.clearRect(0, 0, 1, 1)
    dot.fillStyle = css
    dot.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data
    known.set(css, a ? { hex: '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''), a: Math.round((a / 255) * 100) / 100 } : null)
  }
  return known.get(css)
}
const fill = (p) => `fill="${p.hex}"${p.a < 1 ? ` fill-opacity="${p.a}"` : ''}`
const line = (p, w, dash) => `fill="none" stroke="${p.hex}" stroke-width="${n(w)}"${p.a < 1 ? ` stroke-opacity="${p.a}"` : ''}${dash === 'dashed' ? ` stroke-dasharray="${n(w * 4)} ${n(w * 3)}"` : dash === 'dotted' ? ` stroke-dasharray="${n(w)} ${n(w * 1.5)}"` : ''}`

// Pictures travel inside the file, no bigger than they're shown at twice size.
async function embed(shown, w) {
  if (!shown.complete || !shown.naturalWidth) return null
  try {
    let img = shown
    if (!shown.crossOrigin && !shown.src.startsWith('blob:')) {
      // Shown without asking to read it, so ask now, past the browser's cache.
      const res = await fetch(shown.src, { cache: 'reload' })
      img = new Image()
      img.src = URL.createObjectURL(await res.blob())
      await img.decode()
    }
    const canvas = document.createElement('canvas')
    const k = Math.min(1, (w * 2) / img.naturalWidth) || 1
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    // Photographs as JPEG; anything see-through has to stay a PNG.
    const small = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let clear = false
    for (let i = 3; i < small.length && !clear; i += 4 * 7) clear = small[i] < 250
    return canvas.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.86)
  } catch {
    return null // the picture's own site won't let it be read
  }
}

// One page. Everything is measured from the page's top left corner.
async function drawPage(root, prefix) {
  const defs = []
  const pictures = []
  let ids = 0
  const zero = root.getBoundingClientRect()
  const box = (r) => ({ x: r.left - zero.left, y: r.top - zero.top, w: r.width, h: r.height })

  // The lines a text node was broken into, with where each one sits.
  const range = document.createRange()
  function words(node, style) {
    const text = node.data
    if (!text.trim()) return ''
    const lines = []
    let from = 0
    let last = null
    for (let i = 0; i < text.length; i++) {
      if (/\s/.test(text[i])) continue
      range.setStart(node, i)
      range.setEnd(node, i + 1)
      const r = range.getClientRects()[0]
      if (!r || !r.width) continue
      if (!last || Math.abs(r.top - last.top) > r.height * 0.5 || r.left < last.right - r.width * 3) {
        if (last) lines.push({ words: text.slice(from, i), at: last.first })
        from = i
        last = { first: r, top: r.top, right: r.right }
      } else last.right = r.right
    }
    if (last) lines.push({ words: text.slice(from), at: last.first })
    const size = parseFloat(style.fontSize)
    const p = paint(style.color)
    if (!p) return ''
    const spacing = parseFloat(style.letterSpacing)
    const family = style.fontFamily.split(',').map((f) => f.trim().replace(/["']/g, '').replace(/ Variable$/, '')).filter((f) => !/^(ui-|system-ui|-apple)/.test(f))
    // Fonts linked from the board load under a private name; the page's own label has the real one.
    const face = real.get(family[0]) || family[0]
    // Where the baseline falls inside the line box, asked of the font itself.
    dot ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    dot.font = `${style.fontWeight} ${size}px ${style.fontFamily}`
    const m = dot.measureText('x')
    const [up, down] = [m.fontBoundingBoxAscent, m.fontBoundingBoxDescent]
    const more = `${spacing ? ` letter-spacing="${n(spacing)}"` : ''}${style.textTransform === 'uppercase' ? ' text-transform="uppercase"' : ''}${style.fontStyle === 'italic' ? ' font-style="italic"' : ''}`
    return lines
      .map(({ words: t, at }) => {
        const b = box(at)
        return `<text x="${n(b.x)}" y="${n(b.y + (b.h - up - down) / 2 + up)}" font-family="${esc(face)}, ${esc(family.at(-1) || 'sans-serif')}" font-size="${n(size)}" font-weight="${Math.round(parseInt(style.fontWeight, 10) / 100) * 100 || 400}" ${fill(p)}${more} xml:space="preserve">${esc(t.replace(/\s+/g, ' ').trimEnd())}</text>`
      })
      .join('')
  }

  // The parts of a box CSS paints: ground, rules, borders, hairline rings.
  function skin(style, b, el) {
    if (b.w < 0.2 || b.h < 0.2) {
      if (!parseFloat(style.borderTopWidth) && !parseFloat(style.borderBottomWidth)) return ''
    }
    let out = ''
    const r = Math.min(parseFloat(style.borderTopLeftRadius) * (style.borderTopLeftRadius.endsWith('%') ? b.w / 100 : 1) || 0, b.w / 2, b.h / 2)
    const rect = (x, y, w, h, look, rx = r) => `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}"${rx ? ` rx="${n(rx)}"` : ''} ${look}/>`
    const ground = paint(style.backgroundColor)
    if (ground) out += rect(b.x, b.y, b.w, b.h, fill(ground))
    const image = style.backgroundImage
    if (image.startsWith('repeating-linear')) {
      // the cover's column lines
      const p = paint(style.color)
      for (let i = 0; i <= 6; i++) out += rect(b.x + (b.w / 6) * i, b.y, 1, b.h, fill(p), 0)
    } else if (image.startsWith('repeating-conic')) {
      const [a, c] = (image.match(/(rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/gi) || []).map(paint).filter((x, i, all) => all.findIndex((y) => y?.hex === x?.hex) === i)
      const cell = (parseFloat(style.backgroundSize) || 22) / 2
      if (a) out += rect(b.x, b.y, b.w, b.h, fill(c || a), 0)
      if (a && c) {
        let d = ''
        for (let j = 0; j * cell < b.h; j++) for (let i = j % 2 ? 0 : 1; i * cell < b.w; i += 2) d += `M${n(b.x + i * cell)} ${n(b.y + j * cell)}h${n(Math.min(cell, b.w - i * cell))}v${n(Math.min(cell, b.h - j * cell))}h-${n(Math.min(cell, b.w - i * cell))}z`
        out += `<path d="${d}" ${fill(a)}/>`
      }
    } else if (image.startsWith('linear-gradient')) {
      // a line drawn through words
      const p = paint(image.match(/(rgba?\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8})/i)?.[0])
      const thick = parseFloat(style.backgroundSize.split(' ')[1]) || 2
      for (const r of p && el ? el.getClientRects() : []) {
        const at = box(r)
        out += rect(at.x, at.y + at.h * 0.56 - thick / 2, at.w, thick, fill(p), 0)
      }
    }
    const side = (k) => ({ w: parseFloat(style[`border${k}Width`]) || 0, p: paint(style[`border${k}Color`]), s: style[`border${k}Style`] })
    const [t, e, l, f] = ['Top', 'Bottom', 'Left', 'Right'].map(side)
    if (t.w && e.w && l.w && f.w && t.p) out += rect(b.x + t.w / 2, b.y + t.w / 2, b.w - t.w, b.h - t.w, line(t.p, t.w, t.s))
    else {
      const rule = (q, x1, y1, x2, y2) => (q.w && q.p && q.s !== 'none' ? `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" ${line(q.p, q.w, q.s)}/>` : '')
      out += rule(t, b.x, b.y + t.w / 2, b.x + b.w, b.y + t.w / 2) + rule(e, b.x, b.y + b.h - e.w / 2, b.x + b.w, b.y + b.h - e.w / 2)
      out += rule(l, b.x + l.w / 2, b.y, b.x + l.w / 2, b.y + b.h) + rule(f, b.x + b.w - f.w / 2, b.y, b.x + b.w - f.w / 2, b.y + b.h)
    }
    const ring = style.boxShadow.match(/^(.*?\)|#\w+) 0px 0px 0px ([\d.]+)px( inset)?/)
    if (ring && paint(ring[1])) {
      const [w, s] = [parseFloat(ring[2]), ring[3] ? 1 : -1]
      out += rect(b.x + (s * w) / 2, b.y + (s * w) / 2, b.w - s * w, b.h - s * w, line(paint(ring[1]), w))
    }
    if (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) && paint(style.outlineColor)) out += rect(b.x, b.y, b.w, b.h, line(paint(style.outlineColor), parseFloat(style.outlineWidth), style.outlineStyle), 0)
    return out
  }

  // The CSS decorations that aren't elements: strike crosses, dimension lines, column lines.
  function extra(el, which, b) {
    const s = getComputedStyle(el, which)
    if (s.content === 'none' || s.content === 'normal' || s.display === 'none') return ''
    const w = parseFloat(s.width) || 0
    const h = parseFloat(s.height) || 0
    const at = { x: b.x + (parseFloat(s.left) || 0), y: b.y + (parseFloat(s.top) || 0), w, h: Math.max(h, parseFloat(s.borderTopWidth) || 0) }
    const turn = s.transform !== 'none' ? new DOMMatrix(s.transform) : null
    const seen = parseFloat(s.opacity)
    const drawn = skin(s, at)
    if (!drawn) return ''
    const [cx, cy] = [at.x + w / 2, at.y + h / 2]
    return `<g${seen < 1 ? ` opacity="${seen}"` : ''}${turn ? ` transform="translate(${n(cx)} ${n(cy)}) matrix(${[turn.a, turn.b, turn.c, turn.d, turn.e, turn.f].map((v) => Math.round(v * 1e4) / 1e4).join(' ')}) translate(${n(-cx)} ${n(-cy)})"` : ''}>${drawn}</g>`
  }

  function drawn(el) {
    if (el.nodeType !== 1 || el.classList.contains('no-print')) return ''
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return ''
    // Turned or squashed things are measured straight, then turned again.
    let matrix = null
    const held = el.style.transform
    if (style.transform !== 'none') {
      matrix = new DOMMatrix(style.transform)
      el.style.transform = 'none'
    }
    const b = box(el.getBoundingClientRect())
    let inside = ''
    if (el.tagName === 'IMG') {
      const slot = `@@${prefix}${pictures.length}@@`
      pictures.push({ slot, img: el, w: b.w })
      let place = b
      if (style.objectFit === 'cover' && el.naturalWidth) {
        const k = Math.max(b.w / el.naturalWidth, b.h / el.naturalHeight)
        const [iw, ih] = [el.naturalWidth * k, el.naturalHeight * k]
        place = { x: b.x + (b.w - iw) / 2, y: b.y + (b.h - ih) / 2, w: iw, h: ih }
      }
      inside = `<image x="${n(place.x)}" y="${n(place.y)}" width="${n(place.w)}" height="${n(place.h)}" preserveAspectRatio="none" href="${slot}"/>`
      const dim = style.filter.match(/brightness\(([\d.]+)\)/)?.[1]
      if (dim < 1) inside += `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" fill="#000000" fill-opacity="${n(1 - dim)}"/>`
      if (style.objectFit === 'cover') inside = clipped(inside, b, 0)
    } else if (el instanceof SVGSVGElement) {
      const copy = el.cloneNode(true)
      copy.setAttribute('x', n(b.x))
      copy.setAttribute('y', n(b.y))
      copy.setAttribute('width', n(b.w))
      copy.setAttribute('height', n(b.h))
      copy.setAttribute('color', paint(style.color)?.hex || '#000000')
      copy.removeAttribute('class')
      inside = new XMLSerializer().serializeToString(copy)
    } else {
      inside = skin(style, b, el) + extra(el, '::before', b)
      const kids = [...el.childNodes].map((k, i) => ({ k, i, z: k.nodeType === 1 ? Number(getComputedStyle(k).zIndex) || 0 : 0 })).sort((p, q) => p.z - q.z || p.i - q.i)
      let within = ''
      for (const { k } of kids) within += k.nodeType === 3 ? words(k, style) : drawn(k)
      within += extra(el, '::after', b)
      const cuts = /hidden|clip/.test(style.overflowX) && (el.classList.contains('g-logo') || el.querySelector('img, .g-logo'))
      inside += cuts && within ? clipped(within, b, parseFloat(style.borderTopLeftRadius) || 0) : within
    }
    let wrap = ''
    if (matrix) {
      el.style.transform = held
      const [ox, oy] = style.transformOrigin.split(' ').map(parseFloat)
      const [cx, cy] = [b.x + ox, b.y + oy]
      wrap += ` transform="translate(${n(cx)} ${n(cy)}) matrix(${[matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].map((v) => Math.round(v * 1e4) / 1e4).join(' ')}) translate(${n(-cx)} ${n(-cy)})"`
    }
    if (Number(style.opacity) < 1) wrap += ` opacity="${style.opacity}"`
    if (el.classList.contains('g-logo')) wrap += ' id="Logo"'
    return inside && wrap ? `<g${wrap}>${inside}</g>` : inside
  }
  function clipped(what, b, r) {
    const id = `${prefix}c${ids++}`
    defs.push(`<clipPath id="${id}"><rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}"${r ? ` rx="${n(r)}"` : ''}/></clipPath>`)
    return `<g clip-path="url(#${id})">${what}</g>`
  }

  let art = drawn(root)
  const data = await Promise.all(pictures.map((p) => embed(p.img, p.w)))
  pictures.forEach((p, i) => {
    art = data[i] ? art.replace(p.slot, () => data[i]) : art.replace(new RegExp(`<image ([^>]*) preserveAspectRatio="none" href="${p.slot}"/>`), '<rect $1 fill="#d9dcd6"/>') // a grey box where it goes
  })
  return { art, defs: defs.join('') }
}

const real = new Map() // private font name → the typeface's own name

async function settle(root) {
  await document.fonts?.ready
  const until = Date.now() + 40000
  await new Promise((r) => setTimeout(r, 120))
  while (Date.now() < until && (root.querySelector('[data-press="busy"]') || [...root.querySelectorAll('img')].some((i) => !i.complete) || [...root.querySelectorAll('.g-logo')].some((l) => l.style.opacity === '0'))) await new Promise((r) => setTimeout(r, 120))
  await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {})))
}

/**
 * Lays `pages` out where nobody can see, draws them, and calls `onDone` with
 * one SVG. Several pages come side by side, four to a row, each its own group.
 */
export function PagesAsSvg({ pages, numbers, context, onDone, onFail }) {
  const root = useRef(null)
  const done = useRef({ onDone, onFail })
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        await settle(root.current)
        if (!live) return
        real.clear()
        for (const t of context.kit.typography || []) real.set(context.fonts.of(t).css.split(',')[0].replace(/"/g, ''), t.family)
        const sheets = [...root.current.querySelectorAll('.gp')]
        const out = []
        for (let i = 0; i < sheets.length; i++) {
          const { art, defs } = await drawPage(sheets[i], `p${numbers[i]}`)
          const [x, y] = [(i % 4) * (W + 80), Math.floor(i / 4) * (H + 80)]
          // Each page is trimmed to its own edge, like a frame.
          out.push(`<g id="${esc(`${numbers[i]} ${pages[i].title}`)}"${x || y ? ` transform="translate(${x} ${y})"` : ''}><defs>${defs}<clipPath id="page${numbers[i]}"><rect width="${W}" height="${H}"/></clipPath></defs><g clip-path="url(#page${numbers[i]})">${art}</g></g>`)
          await new Promise((r) => setTimeout(r))
          if (!live) return
        }
        const cols = Math.min(4, sheets.length)
        const rows = Math.ceil(sheets.length / 4)
        const [w, h] = [cols * W + (cols - 1) * 80, rows * H + (rows - 1) * 80]
        done.current.onDone(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out.join('')}</svg>`)
      } catch (err) {
        console.error(err)
        if (live) done.current.onFail()
      }
    })()
    return () => {
      live = false
    }
  }, [pages, numbers, context])
  return (
    <div ref={root} className="guide g-offstage no-print" aria-hidden="true" inert>
      {pages.map((p, i) => <Sheet key={i} page={p} number={numbers[i]} context={context} onGo={() => {}} />)}
    </div>
  )
}
