import { useEffect, useState } from 'react'
import { itemSrc, useGuide } from './parts'
import { inspect } from './useLogo'
import { picture, print } from './press'

// The identity on real things. The things are photographs (public/mockups);
// what is printed on them is drawn here from the guide's own logo, colours,
// type and pictures, so it changes the moment they do.

/** A sheet of artwork, with the few drawing tools these pages need. */
function sheet(w, h, k, background) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const x = canvas.getContext('2d', { willReadFrequently: true })
  const s = {
    canvas,
    w,
    h,
    fill(color, a = 0, b = 0, c = w, d = h) {
      x.fillStyle = color
      x.fillRect(a, b, c, d)
      return s
    },
    round(color, a, b, c, d, r) {
      x.fillStyle = color
      x.beginPath()
      x.roundRect(a, b, c, d, r)
      x.fill()
      return s
    },
    /** Trim the corners, the way a phone's glass is. */
    corners(r) {
      x.globalCompositeOperation = 'destination-in'
      s.round('#000000', 0, 0, w, h, r)
      x.globalCompositeOperation = 'source-over'
      return s
    },
    /** A picture, cropped to fill. */
    photo(img, a = 0, b = 0, c = w, d = h) {
      if (!img) return s
      const z = Math.max(c / img.naturalWidth, d / img.naturalHeight)
      const [iw, ih] = [c / z, d / z]
      x.drawImage(img, (img.naturalWidth - iw) / 2, (img.naturalHeight - ih) / 2, iw, ih, a, b, c, d)
      return s
    },
    /** Words, wrapped. Returns the y where the next line would sit. */
    text(value, a, b, { size, face = k.fonts.body, color = '#1b1b1b', width = w - a * 2, leading = 1.35, weight = 400, align = 'left', rows = 9, tight = 0 }) {
      const words = String(value).split(/\s+/)
      // A single word too long for its line (a web address, a surname) shrinks.
      for (;; size *= 0.95) {
        x.font = `${weight} ${size}px ${face}`
        x.letterSpacing = `${tight * size}px`
        if (size < 10 || words.every((t) => x.measureText(t).width <= width)) break
      }
      x.fillStyle = color
      x.textAlign = align
      x.textBaseline = 'alphabetic'
      const lines = ['']
      for (const word of words) {
        const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
        if (lines.at(-1) && x.measureText(next).width > width) lines.push(word)
        else lines[lines.length - 1] = next
      }
      const shown = lines.slice(0, rows)
      if (lines.length > rows) shown[rows - 1] += '…'
      shown.forEach((t, i) => x.fillText(t, a, b + size * 0.8 + i * size * leading))
      return b + shown.length * size * leading
    },
    /** The biggest size at which words fill a box without breaking a word. */
    headline(value, a, b, width, height, { color, max = 400, leading = 1, weight = 400, align = 'left', middle = false }) {
      let [size, rows] = [max, 1]
      for (; size > 12; size *= 0.94) {
        x.font = `${weight} ${size}px ${k.fonts.display}`
        x.letterSpacing = `${-0.015 * size}px`
        const words = String(value).split(/\s+/)
        if (words.some((t) => x.measureText(t).width > width)) continue
        let line = ''
        rows = 1
        for (const t of words) {
          if (line && x.measureText(`${line} ${t}`).width > width) [rows, line] = [rows + 1, t]
          else line = line ? `${line} ${t}` : t
        }
        if (rows * size * leading <= height) break
      }
      return s.text(value, align === 'center' ? a + width / 2 : a, middle ? b + (height - (rows - 0.2) * size * leading) / 2 : b, { size, face: k.fonts.display, color, width: width + 1, leading, weight, align, tight: -0.015 })
    },
    /** The logo inside a box, in its own colours or in one ink. */
    logo(logo, a, b, c, d, { ink, align = 'center' } = {}) {
      if (!logo?.img) {
        // No logo yet: the name stands in, or its initials where there's only room for a mark.
        const initials = k.name.split(/\s+/).filter((t) => /^[\p{L}\p{N}]/u.test(t)).map((t) => [...t][0].toUpperCase()).slice(0, 3).join('')
        s.headline(c / d < 1.7 ? initials || k.name : k.name, a, b, c, d, { color: ink || k.theme.lead, align, middle: true, max: d * 0.8, leading: 1.08 })
        return s
      }
      const { img, info } = logo
      const z = Math.min(c / info.aspect, d)
      const [lw, lh] = [z * info.aspect, z]
      const [px, py] = [align === 'center' ? a + (c - lw) / 2 : a, b + (d - lh) / 2]
      const tile = document.createElement('canvas')
      tile.width = Math.max(1, Math.round(lw))
      tile.height = Math.max(1, Math.round(lh))
      const t = tile.getContext('2d')
      const [fw, fh] = [lw / info.box.w, lh / info.box.h]
      t.imageSmoothingQuality = 'high'
      t.drawImage(img, -info.box.x * fw, -info.box.y * fh, fw, fh)
      if (ink && info.alpha) {
        t.globalCompositeOperation = 'source-in'
        t.fillStyle = ink
        t.fillRect(0, 0, tile.width, tile.height)
      }
      x.drawImage(tile, px, py)
      return s
    },
  }
  if (background) s.fill(background)
  return s
}

const SCENES = {
  stationery: (k) => {
    const { theme: t, logo, mark, person, role, url, name, body } = k
    const letter = sheet(1100, 1556, k, '#ffffff').logo(logo, 110, 110, 400, 130, { align: 'left' })
    const end = letter.text(`${person}`, 110, 430, { size: 25 })
    let y = letter.text(body, 110, end + 34, { size: 25, leading: 1.6, rows: 12 })
    y = letter.text('With thanks,', 110, y + 34, { size: 25 })
    letter.text(name, 110, y + 12, { size: 25, weight: 600 })
    letter.fill(t.accent, 110, 1400, 880, 5).text(`${name}, ${url}`, 110, 1428, { size: 22 })
    const card = sheet(850, 550, k, t.lead).logo(logo, 170, 150, 510, 250, { ink: t.on(t.lead) })
    const back = sheet(850, 550, k, t.paper).logo(mark, 640, 350, 150, 140, {})
    const p = back.text(person, 60, 62, { size: 66, face: k.fonts.display, color: t.ink, leading: 1.1, width: 720, rows: 2 })
    back.text(role, 60, p + 12, { size: 34, color: t.ink, width: 700, rows: 2 })
    back.text(url, 60, 455, { size: 32, color: t.ink, width: 570 })
    return {
      scene: 'stationery',
      paints: [t.soft, t.lead, t.accent],
      art: [
        { surface: 'letter', canvas: letter.canvas, on: 0 },
        { surface: 'envelope', canvas: sheet(1100, 550, k, t.paper).logo(logo, 60, 54, 260, 90, { align: 'left' }).canvas, on: 0 },
        { surface: 'card', canvas: card.canvas, on: 2 },
        { surface: 'person', canvas: back.canvas, on: 0 },
        { surface: 'seal', canvas: sheet(420, 420, k).logo(mark, 85, 85, 250, 250, { ink: t.on(t.accent) }).canvas, on: 3 },
      ],
    }
  },

  website: (k) => {
    const { theme: t, logo, mark, line, body, pics, say } = k
    const page = sheet(1440, 900, k, t.paper).logo(logo, 70, 44, 260, 78, { align: 'left' })
    ;['About', 'Work', 'Find us'].forEach((n, i) => page.text(n, 1370 - (2 - i) * 130, 70, { size: 23, color: t.ink, align: 'right', width: 200 }))
    const words = pics[0] ? 620 : 1200
    const y = page.headline(line, 70, 215, words, 330, { color: t.ink, max: 150, leading: 1.02 })
    const z = page.text(body, 70, y + 26, { size: 26, color: t.ink, width: words - 60, leading: 1.5, rows: 4 })
    page.round(t.accent, 70, z + 32, 250, 70, 10).text(say, 195, z + 54, { size: 25, color: t.on(t.accent), align: 'center', width: 240, weight: 600, rows: 1 })
    if (pics[0]) page.photo(pics[0], 770, 170, 670, 730)
    const app = sheet(620, 1350, k, t.accent).logo(mark, 50, 130, 190, 130, { ink: t.on(t.accent), align: 'left' })
    app.headline(line, 50, 330, 520, 330, { color: t.on(t.accent), max: 104, leading: 1.04 })
    if (pics[1] || pics[0]) app.photo(pics[1] || pics[0], 0, 720, 620, 630)
    else app.fill(t.second, 0, 720, 620, 630)
    return { scene: 'screens', paints: [t.lead], art: [{ surface: 'laptop', canvas: page.canvas, mode: 'screen' }, { surface: 'phone', canvas: app.corners(74).canvas, mode: 'screen' }] }
  },

  social: (k) => {
    const { theme: t, logo, mark, pics, quote, name } = k
    const post = (draw) => {
      const s = sheet(620, 1354, k, '#ffffff')
      s.round('#ededed', 34, 96, 74, 74, 37).logo(mark, 48, 110, 46, 46, {})
      s.text(name, 126, 122, { size: 26, weight: 600, width: 400, rows: 1 })
      draw(s, 200, 775)
      ;[34, 104, 174].forEach((a) => s.round('#1b1b1b', a, 1012, 40, 40, 20).round('#ffffff', a + 4, 1016, 32, 32, 16))
      s.round('#e6e6e6', 34, 1090, 520, 20, 10).round('#e6e6e6', 34, 1128, 380, 20, 10)
      return s.corners(84).canvas
    }
    return {
      scene: 'feed',
      paints: [t.paper],
      art: [
        { surface: 'a', mode: 'screen', canvas: post((s, y, d) => { s.fill(t.accent, 0, y, 620, d); s.headline(quote, 46, y + 50, 528, d - 100, { color: t.on(t.accent), max: 150, leading: 1.04 }) }) },
        { surface: 'b', mode: 'screen', canvas: post((s, y, d) => { s.fill(t.second, 0, y, 620, d).photo(pics[2] || pics[0], 0, y, 620, d); if (!pics[0]) s.logo(logo, 90, y + 200, 440, 360, { ink: t.on(t.second) }) }) },
        { surface: 'c', mode: 'screen', canvas: post((s, y, d) => s.fill(t.lead, 0, y, 620, d).logo(mark, 120, y + 180, 380, d - 360, { ink: t.on(t.lead) })) },
      ],
    }
  },

  poster: (k) => {
    const { theme: t, logo, line, pics, url } = k
    const words = sheet(1000, 1380, k, t.accent).logo(logo, 80, 1150, 420, 150, { ink: t.on(t.accent), align: 'left' })
    words.headline(line, 80, 90, 850, 960, { color: t.on(t.accent), max: 330, leading: 0.98 })
    const pic = sheet(1000, 1380, k, t.lead).fill(t.second, 0, 0, 1000, 1060).photo(pics[0], 0, 0, 1000, 1060).logo(logo, 80, 1140, 430, 160, { ink: t.on(t.lead), align: 'left' })
    pic.text(url, 920, 1206, { size: 30, color: t.on(t.lead), align: 'right', width: 380 })
    return {
      scene: 'street',
      paints: ['#ffffff'],
      art: [{ surface: 'a', canvas: words.canvas, on: 1 }, { surface: 'b', canvas: pic.canvas, on: 1 }, { surface: 'c', canvas: words.canvas, on: 1 }],
    }
  },

  packaging: (k) => {
    const { theme: t, logo, mark, name, line, pattern } = k
    const dark = t.ink
    const bag = sheet(840, 1190, k).logo(mark, 170, 250, 500, 480, { ink: dark })
    bag.text(name, 420, 800, { size: 52, face: k.fonts.display, color: dark, align: 'center', width: 760, rows: 2, leading: 1.1 })
    const front = sheet(840, 1290, k, t.lead).logo(logo, 80, 100, 680, 270, { ink: t.on(t.lead) })
    front.headline(line, 80, 470, 680, 280, { color: t.on(t.lead), max: 92, leading: 1.1 })
    front.fill(t.accent, 0, 860, 840, 430)
    if (pattern) front.photo(pattern, 0, 860, 840, 430)
    const side = sheet(510, 1290, k, t.lead).fill(t.accent, 0, 860, 510, 430)
    if (pattern) side.photo(pattern, 0, 860, 510, 430)
    return {
      scene: 'packaging',
      paints: [t.second === t.lead ? t.soft : t.second, t.lead, t.accent],
      art: [
        { surface: 'bag', canvas: bag.canvas, on: 0, mode: 'ink' },
        { surface: 'front', canvas: front.canvas, on: 2 },
        { surface: 'side', canvas: side.canvas, on: 2 },
        { surface: 'sleeve', canvas: sheet(1100, 640, k).logo(mark, 390, 130, 320, 380, { ink: t.on(t.accent) }).canvas, on: 3 },
      ],
    }
  },

  signage: (k) => {
    const { theme: t, logo, mark, say } = k
    return {
      scene: 'shopfront',
      paints: [t.lead, t.accent, t.paper],
      art: [
        { surface: 'fascia', canvas: sheet(2480, 200, k).logo(logo, 640, 22, 1200, 156, { ink: t.on(t.lead) }).canvas, on: 1 },
        { surface: 'window', canvas: (() => { const s = sheet(1230, 300, k); s.headline(say, 40, 90, 1100, 120, { color: '#ffffff', max: 110, leading: 1.05 }); return s.canvas })(), on: 0, mode: 'screen' },
        { surface: 'sign', canvas: sheet(420, 420, k).logo(mark, 80, 80, 260, 260, {}).canvas, on: 3 },
      ],
    }
  },
}

// One picture at a time, so a long guide never freezes while it loads.
let queue = Promise.resolve()
const done = new Map()
function take(key, job) {
  if (!done.has(key)) {
    const run = queue.then(() => new Promise((r) => setTimeout(r, 0))).then(job)
    queue = run.catch(() => {})
    run.catch(() => done.delete(key))
    done.set(key, run)
    // Keep the last few dozen; editing a guide makes a new set every change.
    if (done.size > 36) {
      const [old, url] = done.entries().next().value
      done.delete(old)
      url.then((u) => setTimeout(() => URL.revokeObjectURL(u), 4000)).catch(() => {})
    }
  }
  return done.get(key)
}

const load = async (src) => {
  if (!src) return null
  const [img, info] = await Promise.all([picture(src), inspect(src)])
  return img && info ? { img, info } : null
}

function Scene({ kind, alt }) {
  const g = useGuide()
  const { kit, theme, fonts, name, line, body, itemsById } = g
  const apps = kit.applications || {}
  const src = (id) => itemSrc(itemsById.get(id))
  const marks = kit.logos || []
  const input = {
    name,
    line,
    body,
    fonts,
    person: apps.person || 'First Last',
    role: apps.role || 'What they do',
    url: apps.url || `${name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')}.com`,
    quote: kit.voice?.weSay?.[1] || kit.voice?.weSay?.[0] || kit.values?.[0]?.name || line,
    say: kit.voice?.weSay?.[0]?.length < 24 ? kit.voice.weSay[0].replace(/\.$/, '') : 'Find us',
    logo: src(marks[0]?.itemId),
    mark: src((marks.find((l) => /mark|icon|symbol/i.test(l.label || '')) || marks[0])?.itemId),
    pics: (kit.imagery?.itemIds || []).slice(0, 4).map(src).filter(Boolean),
    pattern: src(kit.patterns?.itemIds?.[0]),
    theme: { lead: theme.lead, accent: theme.accent, second: theme.second, paper: theme.paper, ink: theme.ink, soft: theme.soft },
  }
  const key = JSON.stringify([kind, input])
  const [shot, setShot] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    // Wait for a pause, so typing a tagline doesn't print a page per letter.
    const wait = setTimeout(() => {
      take(key, async () => {
        const k = { ...input, theme }
        await Promise.all([document.fonts.load(`400 40px ${fonts.display}`), document.fonts.load(`400 40px ${fonts.body}`), document.fonts.load(`600 40px ${fonts.body}`)]).catch(() => {})
        ;[k.logo, k.mark, k.pattern] = await Promise.all([load(input.logo), load(input.mark), picture(input.pattern)])
        k.pics = (await Promise.all(input.pics.map(picture))).filter(Boolean)
        const { scene, paints, art } = SCENES[kind](k)
        return print(scene, paints, art)
      }).then((url) => live && (setShot(url), setFailed(false)), () => live && setFailed(true))
    }, shot ? 350 : 0)
    return () => {
      live = false
      clearTimeout(wait)
    }
    // `key` holds everything that is drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return (
    <div className="art-full" style={{ background: theme.soft }} data-press={shot ? 'done' : failed ? 'failed' : 'busy'}>
      {shot && <img key={shot} className="g-shot mv-push" src={shot} alt={alt} />}
      {failed && !shot && <p className="g-shot-miss">This picture didn’t load. Reopen the guide to try again.</p>}
    </div>
  )
}

export const ART = {
  stationery: { title: 'On paper', label: 'Letterhead and cards', render: () => <Scene kind="stationery" alt="Letterhead, envelope, cards and a seal" /> },
  website: { title: 'On screen', label: 'Website and phone', render: () => <Scene kind="website" alt="The website on a laptop and a phone" /> },
  social: { title: 'In the feed', label: 'Social posts', render: () => <Scene kind="social" alt="Three social posts on phones" /> },
  poster: { title: 'On the street', label: 'Posters', render: () => <Scene kind="poster" alt="Three posters on a concrete wall" /> },
  packaging: { title: 'On the shelf', label: 'Packaging', render: () => <Scene kind="packaging" alt="A bag, a box and a cup" /> },
  signage: { title: 'Above the door', label: 'Shopfront and sign', render: () => <Scene kind="signage" alt="A shopfront with a hanging sign" /> },
}
