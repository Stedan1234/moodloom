import { useCallback, useEffect, useRef, useState } from 'react'
import { getStroke } from 'perfect-freehand'
import { ArrowDownToLine, ArrowUpToLine, Circle, CopyPlus, Download, Eraser, Frame, Hand, Highlighter, ImagePlus, Maximize, Minus, MousePointer2, MoveUpRight, PenLine, Pin, Plus, Redo2, Slash, Square, StickyNote, Trash2, Type, Undo2 } from 'lucide-react'
import { api } from '../api'
import { Modal, useToast } from '../ui'
import { mergeById } from '../lib/merge'
import { useElsewhere } from '../lib/elsewhere'
import { inkOn, itemLabel } from '../lib/util'

// A sketch pad for thinking with a pen, next to the references. Deliberately
// small: freehand strokes, a marker, shapes, notes, text, and references pulled
// in to draw over. Finished design happens elsewhere; a sketch worth keeping gets
// pinned to the board as an image.
//
// The drawing is a list of plain elements in "paper" coordinates:
//   { id, type: 'stroke', tool, color, size, points: [[x, y, pressure], …] }
//   { id, type: 'text', x, y, text, color, size }
//   { id, type: 'image', x, y, w, h, itemId }
//   { id, type: 'rect' | 'ellipse' | 'arrow', x, y, w, h, color, size }   (w/h may be negative)
//   { id, type: 'line', x, y, w, h, color, size }
//   { id, type: 'note', x, y, w, h, text, fill }
//   { id, type: 'frame', x, y, w, h, name }   an artboard to lay a screen out in
// Frames, rectangles and ellipses may also carry `fill` (a hex colour).
// A frame holds what sits inside it: move the frame and its contents come too.

const INK = '#16201d'
const BASE_COLORS = [INK, '#c4472e', '#2f5fa8', '#5e8b3a', '#d9a300', '#b5578a']
const SIZES = [4, 8, 14]
const uid = () => Math.random().toString(36).slice(2, 10)
const TYPES = ['stroke', 'text', 'image', 'rect', 'ellipse', 'arrow', 'line', 'note', 'frame']
const SHAPES = ['rect', 'ellipse', 'arrow', 'line']
const ENDED = ['arrow', 'line'] // held by their two ends, not by corners
const COPIED = 'Copied from a Moodloom sketch'
const NOTE = '#ffe9a3'
const NOTE_PAD = 14
const NOTE_SIZE = 18
// Artboard sizes worth sketching into, in real pixels.
const FRAMES = [
  ['Phone', 390, 844],
  ['Desktop', 1440, 900],
  ['Square post', 1080, 1080],
  ['Story', 1080, 1920],
  ['A4', 595, 842],
  ['Business card', 850, 550],
]
// Somewhere to begin, for anyone who freezes in front of empty paper.
const STARTERS = [
  ['Six quick layouts', 'Small on purpose. Fill all six before you judge one.', () => Array.from({ length: 6 }, (_, i) => ({ type: 'frame', name: `Idea ${i + 1}`, x: (i % 3) * 300, y: Math.floor(i / 3) * 260, w: 260, h: 195 }))],
  ['A logo, nine ways', 'One idea in each box. Bad ones count.', () => Array.from({ length: 9 }, (_, i) => ({ type: 'frame', name: `${i + 1}`, x: (i % 3) * 210, y: Math.floor(i / 3) * 220, w: 175, h: 175 }))],
  ['A post and a phone', 'What people will see first, side by side.', () => [{ type: 'frame', name: 'Square post', x: 0, y: 80, w: 1080, h: 1080 }, { type: 'frame', name: 'Phone', x: 1220, y: 80, w: 580, h: 1255 }]],
]

// Words broken to fit a note. Measured with the canvas that will draw them.
function wrapped(ctx, text, width) {
  const out = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > width) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

const pathCache = new WeakMap()
function strokePath(el) {
  let path = pathCache.get(el)
  if (path) return path
  const marker = el.tool === 'marker'
  const outline = getStroke(el.points, {
    size: marker ? el.size * 3.2 : el.size,
    thinning: marker ? 0 : 0.55,
    smoothing: 0.55,
    streamline: 0.45,
    simulatePressure: el.points.every((p) => p[2] === 0.5),
  })
  path = new Path2D()
  if (outline.length) {
    path.moveTo(outline[0][0], outline[0][1])
    for (let i = 1; i < outline.length; i++) {
      const [x0, y0] = outline[i]
      const [x1, y1] = outline[(i + 1) % outline.length]
      path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
    }
    path.closePath()
  }
  pathCache.set(el, path)
  return path
}

function boundsOf(el, ctx) {
  if (el.type === 'stroke') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const [x, y] of el.points) {
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
    const pad = el.size * 2
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
  }
  if (el.type === 'text') {
    ctx.font = `${el.size}px "Bricolage Grotesque Variable", sans-serif`
    const lines = el.text.split('\n')
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width))
    return { x: el.x, y: el.y, w, h: lines.length * el.size * 1.25 }
  }
  if (el.type === 'frame') return { x: el.x, y: el.y - 22, w: el.w, h: el.h + 22 }
  // shapes are drawn by dragging in any direction, so w/h can be negative
  const pad = SHAPES.includes(el.type) ? (el.size || 2) + 4 : 0
  return { x: Math.min(el.x, el.x + el.w) - pad, y: Math.min(el.y, el.y + el.h) - pad, w: Math.abs(el.w) + pad * 2, h: Math.abs(el.h) + pad * 2 }
}

function drawElement(ctx, el, images) {
  if (el.type === 'stroke') {
    ctx.globalAlpha = el.tool === 'marker' ? 0.38 : 1
    ctx.fillStyle = el.color
    ctx.fill(strokePath(el))
    ctx.globalAlpha = 1
  } else if (el.type === 'text') {
    ctx.fillStyle = el.color
    ctx.font = `${el.size}px "Bricolage Grotesque Variable", sans-serif`
    ctx.textBaseline = 'top'
    el.text.split('\n').forEach((line, i) => ctx.fillText(line, el.x, el.y + i * el.size * 1.25))
  } else if (el.type === 'image') {
    const img = images.get(el.itemId)
    if (img) ctx.drawImage(img, el.x, el.y, el.w, el.h)
    else {
      ctx.fillStyle = '#d9dcd6'
      ctx.fillRect(el.x, el.y, el.w, el.h)
    }
  } else if (el.type === 'note') {
    const [x, y, w, h] = [Math.min(el.x, el.x + el.w), Math.min(el.y, el.y + el.h), Math.abs(el.w), Math.abs(el.h)]
    ctx.fillStyle = 'rgb(22 32 29 / 0.12)'
    ctx.fillRect(x + 2, y + 4, w, h)
    ctx.fillStyle = el.fill || NOTE
    ctx.fillRect(x, y, w, h)
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    ctx.fillStyle = inkOn(el.fill || NOTE)
    ctx.font = `${NOTE_SIZE}px "Instrument Sans Variable", sans-serif`
    ctx.textBaseline = 'top'
    wrapped(ctx, el.text || '', w - NOTE_PAD * 2).forEach((line, i) => ctx.fillText(line, x + NOTE_PAD, y + NOTE_PAD + i * NOTE_SIZE * 1.3))
    ctx.restore()
  } else if (el.type === 'frame') {
    ctx.fillStyle = el.fill || '#ffffff'
    ctx.fillRect(el.x, el.y, el.w, el.h)
    ctx.strokeStyle = '#c9cec7'
    ctx.lineWidth = 1.5
    ctx.strokeRect(el.x, el.y, el.w, el.h)
    ctx.fillStyle = '#5c6762'
    ctx.font = '13px "Instrument Sans Variable", sans-serif'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(`${el.name}  ${el.w} × ${el.h}`, el.x, el.y - 7)
  } else if (SHAPES.includes(el.type)) {
    ctx.strokeStyle = el.color
    ctx.lineWidth = Math.max(1.5, el.size * 0.6)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    if (el.type === 'rect') ctx.roundRect(Math.min(el.x, el.x + el.w), Math.min(el.y, el.y + el.h), Math.abs(el.w), Math.abs(el.h), 4)
    else if (el.type === 'ellipse') ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, Math.abs(el.w / 2), Math.abs(el.h / 2), 0, 0, Math.PI * 2)
    else if (el.type === 'line') {
      ctx.moveTo(el.x, el.y)
      ctx.lineTo(el.x + el.w, el.y + el.h)
    } else {
      const x2 = el.x + el.w
      const y2 = el.y + el.h
      const angle = Math.atan2(el.h, el.w)
      const head = Math.min(22, Math.hypot(el.w, el.h) * 0.35) + el.size
      ctx.moveTo(el.x, el.y)
      ctx.lineTo(x2, y2)
      ctx.moveTo(x2 - head * Math.cos(angle - 0.45), y2 - head * Math.sin(angle - 0.45))
      ctx.lineTo(x2, y2)
      ctx.lineTo(x2 - head * Math.cos(angle + 0.45), y2 - head * Math.sin(angle + 0.45))
    }
    if (el.fill && !ENDED.includes(el.type)) {
      ctx.fillStyle = el.fill
      ctx.fill()
    }
    ctx.stroke()
  }
}

// Layer order: artboards at the back, then references, then everything drawn.
const layerOf = (el) => (el.type === 'frame' ? 0 : el.type === 'image' ? 1 : 2)
function drawAll(ctx, list, images) {
  for (let layer = 0; layer < 3; layer++) for (const el of list) if (layerOf(el) === layer) drawElement(ctx, el, images)
}
// Things with a box can be resized from their corners; an arrow from its two ends.
const RESIZABLE = ['frame', 'image', 'rect', 'ellipse', 'arrow', 'line', 'note']
function handlesOf(el) {
  if (ENDED.includes(el.type)) return [['start', el.x, el.y], ['end', el.x + el.w, el.y + el.h]]
  const x0 = Math.min(el.x, el.x + el.w), x1 = Math.max(el.x, el.x + el.w)
  const y0 = Math.min(el.y, el.y + el.h), y1 = Math.max(el.y, el.y + el.h)
  return [['nw', x0, y0], ['ne', x1, y0], ['sw', x0, y1], ['se', x1, y1]]
}
function resized(el, corner, px, py) {
  if (ENDED.includes(el.type)) {
    if (corner === 'start') return { ...el, x: px, y: py, w: el.x + el.w - px, h: el.y + el.h - py }
    return { ...el, w: px - el.x, h: py - el.y }
  }
  const x0 = Math.min(el.x, el.x + el.w), x1 = Math.max(el.x, el.x + el.w)
  const y0 = Math.min(el.y, el.y + el.h), y1 = Math.max(el.y, el.y + el.h)
  // the corner opposite the one being dragged stays put
  const ax = corner.includes('w') ? x1 : x0
  const ay = corner.includes('n') ? y1 : y0
  let w = Math.max(12, Math.abs(px - ax))
  let h = Math.max(12, Math.abs(py - ay))
  if (el.type === 'image') {
    // a reference keeps its proportions
    const ratio = Math.abs(el.w / el.h) || 1
    if (w / h > ratio) h = w / ratio
    else w = h * ratio
  }
  const round = el.type === 'frame' ? Math.round : (v) => v
  return { ...el, x: round(px < ax ? ax - w : ax), y: round(py < ay ? ay - h : ay), w: round(w), h: round(h) }
}
// What a frame is holding: everything whose centre lies inside it (smaller
// frames included), so a frame and its contents move as one without a
// separate "group" step.
function heldBy(frame, list, ctx) {
  return list.filter((el) => {
    if (el.id === frame.id) return false
    if (el.type === 'frame' && el.w * el.h >= frame.w * frame.h) return false
    const b = el.type === 'frame' ? { x: el.x, y: el.y, w: el.w, h: el.h } : boundsOf(el, ctx)
    const cx = b.x + b.w / 2
    const cy = b.y + b.h / 2
    return cx >= frame.x && cx <= frame.x + frame.w && cy >= frame.y && cy <= frame.y + frame.h
  })
}
// Shift holds a shape square, a circle round and a line to the nearest 45°.
function squared(el) {
  const { w, h } = el
  if (ENDED.includes(el.type)) {
    const step = Math.PI / 4
    const a = Math.round(Math.atan2(h, w) / step) * step
    const d = Math.hypot(w, h)
    return { ...el, w: Math.cos(a) * d, h: Math.sin(a) * d }
  }
  const d = Math.max(Math.abs(w), Math.abs(h))
  return { ...el, w: d * (Math.sign(w) || 1), h: d * (Math.sign(h) || 1) }
}
function around(list, ctx) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const el of list) {
    const b = boundsOf(el, ctx)
    x0 = Math.min(x0, b.x)
    y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w)
    y1 = Math.max(y1, b.y + b.h)
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}
// Is the point on the thing itself? An empty box or a line is only there
// where its ink is, so what's inside it can still be picked.
function touches(el, px, py, ctx, reach) {
  const b = boundsOf(el, ctx)
  if (px < b.x - reach || px > b.x + b.w + reach || py < b.y - reach || py > b.y + b.h + reach) return false
  if (el.type === 'stroke') return el.points.some(([x, y], i) => {
    const [x2, y2] = el.points[i + 1] || [x, y]
    return toSegment(px, py, x, y, x2, y2) < reach + el.size
  })
  if (ENDED.includes(el.type)) return toSegment(px, py, el.x, el.y, el.x + el.w, el.y + el.h) < reach + el.size
  return true
}
function toSegment(px, py, x, y, x2, y2) {
  const [dx, dy] = [x2 - x, y2 - y]
  const t = Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(px - x - t * dx, py - y - t * dy)
}
function moveBy(el, dx, dy) {
  if (el.type === 'stroke') return { ...el, points: el.points.map(([x, y, p]) => [x + dx, y + dy, p]) }
  return { ...el, x: el.x + dx, y: el.y + dy }
}

export default function Sketch({ projectId, items, canEdit, loadItems }) {
  const toast = useToast()
  const canvasRef = useRef(null)
  const wrapRef = useRef(null)
  const elements = useRef([])
  const view = useRef({ x: 0, y: 0, zoom: 1 })
  const images = useRef(new Map())
  const drawing = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(null)
  const saveTimer = useRef(null)
  const dirty = useRef(false)
  const synced = useRef([])
  const raf = useRef(0)
  const selected = useRef([]) // ids
  const lasso = useRef(null)
  const clip = useRef([])
  const spaced = useRef(false)
  // Undo keeps whole snapshots, so it restores deletions and moves, not only the last stroke.
  const past = useRef([])
  const future = useRef([])
  const lastSnapshot = useRef([])
  const moving = useRef(null)
  const pendingText = useRef(null)
  const textRef = useRef(null)
  const textOpened = useRef(0)

  const [tool, setTool] = useState(canEdit ? 'pen' : 'hand')
  const [color, setColor] = useState(INK)
  const [size, setSize] = useState(SIZES[0])
  const [colors, setColors] = useState(BASE_COLORS)
  const [status, setStatus] = useState('loading')
  const [, bump] = useState(0)
  const [textAt, setTextAt] = useState(null)
  const [picking, setPicking] = useState(false)
  const [pinning, setPinning] = useState(false)
  const [framePreset, setFramePreset] = useState(0)
  const [fill, setFill] = useState(null)
  const [paintMode, setPaintMode] = useState('line') // which of the two a colour click sets

  const render = useCallback(() => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const dpr = window.devicePixelRatio || 1
      const { x, y, zoom } = view.current
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#fcfcfa'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      // dot grid, so the paper has a sense of scale
      const step = 28 * zoom
      if (step > 9) {
        ctx.fillStyle = '#cfd4cd'
        const ox = ((x * zoom) % step + step) % step
        const oy = ((y * zoom) % step + step) % step
        for (let gx = ox; gx < canvas.width / dpr; gx += step) for (let gy = oy; gy < canvas.height / dpr; gy += step) ctx.fillRect(gx * dpr, gy * dpr, 1.5 * dpr, 1.5 * dpr)
      }
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * x * zoom, dpr * y * zoom)
      // references sit under the ink
      drawAll(ctx, elements.current, images.current)
      if (drawing.current) drawElement(ctx, drawing.current, images.current)
      const chosen = elements.current.filter((el) => selected.current.includes(el.id))
      const picked = chosen.length === 1 ? chosen[0] : null
      if (lasso.current) {
        const l = lasso.current
        ctx.fillStyle = 'rgb(240 185 11 / 0.14)'
        ctx.strokeStyle = '#f0b90b'
        ctx.lineWidth = 1.5 / zoom
        ctx.fillRect(l.x, l.y, l.w, l.h)
        ctx.strokeRect(l.x, l.y, l.w, l.h)
      }
      if (chosen.length) {
        const b = around(chosen, ctx)
        ctx.strokeStyle = '#f0b90b'
        ctx.lineWidth = 2 / zoom
        ctx.setLineDash([7 / zoom, 5 / zoom])
        ctx.strokeRect(b.x - 4 / zoom, b.y - 4 / zoom, b.w + 8 / zoom, b.h + 8 / zoom)
        ctx.setLineDash([])
        if (picked && RESIZABLE.includes(picked.type)) {
          const r = 5 / zoom
          ctx.fillStyle = '#fcfcfa'
          ctx.lineWidth = 2 / zoom
          for (const [, hx, hy] of handlesOf(picked)) {
            ctx.fillRect(hx - r, hy - r, r * 2, r * 2)
            ctx.strokeRect(hx - r, hy - r, r * 2, r * 2)
          }
        }
      }
    })
  }, [])

  const loadImage = useCallback(
    (itemId) => {
      if (images.current.has(itemId)) return
      const item = items.find((i) => i.id === itemId)
      const src = item?.is_upload && item.media_type === 'image' ? item.source_url : item?.thumbnail_url
      if (!src) return
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        images.current.set(itemId, img)
        render()
      }
      img.src = src
    },
    [items, render]
  )

  // load
  useEffect(() => {
    let live = true
    api
      .sketch(projectId)
      .then((data) => {
        if (!live) return
        elements.current = (data.scene?.elements || []).filter((el) => TYPES.includes(el?.type))
        lastSnapshot.current = elements.current
        synced.current = elements.current
        setStatus('idle')
        bump((n) => n + 1)
        render()
      })
      .catch(() => live && setStatus('error'))
    return () => {
      live = false
    }
  }, [projectId, render])

  useEffect(() => {
    for (const el of elements.current) if (el.type === 'image') loadImage(el.itemId)
  })

  // The board's own colours are the first pens on offer.
  useEffect(() => {
    api
      .digest(projectId)
      .then((d) => {
        const fromBoard = (d.palette || []).map((c) => c.hex)
        if (fromBoard.length) setColors([INK, ...fromBoard.slice(0, 5), ...BASE_COLORS.slice(1)].filter((c, i, a) => a.indexOf(c) === i).slice(0, 9))
      })
      .catch(() => {})
  }, [projectId])

  // size the canvas to its box
  useEffect(() => {
    const wrap = wrapRef.current
    const resize = () => {
      const canvas = canvasRef.current
      if (!canvas || !wrap) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.floor(wrap.clientWidth * dpr)
      canvas.height = Math.floor(wrap.clientHeight * dpr)
      render()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)
    document.fonts?.ready.then(render)
    return () => ro.disconnect()
  }, [render])

  const takeTheirs = useCallback(async () => {
    const theirs = ((await api.sketch(projectId)).scene?.elements || []).filter((el) => TYPES.includes(el?.type))
    elements.current = mergeById(synced.current, elements.current, theirs)
    synced.current = theirs
    lastSnapshot.current = elements.current
    bump((n) => n + 1)
    render()
  }, [projectId, render])
  useElsewhere(projectId, 'canvas', () => !dirty.current && !drawing.current && !moving.current, takeTheirs)

  const save = useCallback(async () => {
    if (!dirty.current) return
    dirty.current = false
    setStatus('saving')
    const send = async () => {
      const sent = elements.current
      await api.saveSketch(projectId, { elements: sent, appState: { viewBackgroundColor: '#fcfcfa' }, files: {} })
      synced.current = sent
    }
    try {
      await send().catch(async (err) => {
        if (err.code !== 'CHANGED_ELSEWHERE') throw err
        // Someone else has been drawing too: put both drawings together.
        await takeTheirs()
        await send()
      })
      setStatus(dirty.current ? 'saving' : 'saved')
    } catch (err) {
      dirty.current = true
      setStatus('error')
      if (err.status === 413) toast(err.message, 'error')
    }
  }, [projectId, toast, takeTheirs])

  const changed = useCallback(
    (fromHistory = false) => {
      if (fromHistory !== true) {
        past.current.push(lastSnapshot.current)
        if (past.current.length > 100) past.current.shift()
        future.current = []
      }
      lastSnapshot.current = elements.current
      dirty.current = true
      setStatus('saving')
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(save, 1200)
      bump((n) => n + 1)
      render()
    },
    [save, render]
  )

  useEffect(
    () => () => {
      clearTimeout(saveTimer.current)
      if (dirty.current) api.saveSketch(projectId, { elements: elements.current, appState: {}, files: {} }).catch(() => {})
    },
    [projectId]
  )

  const toPaper = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    const { x, y, zoom } = view.current
    return [(e.clientX - rect.left) / zoom - x, (e.clientY - rect.top) / zoom - y]
  }

  function eraseAt(px, py) {
    const reach = 10 / view.current.zoom
    const ctx = canvasRef.current.getContext('2d')
    const before = elements.current.length
    elements.current = elements.current.filter((el) => {
      if (el.type === 'stroke') return !el.points.some(([x, y]) => Math.hypot(x - px, y - py) < reach + el.size)
      const b = boundsOf(el, ctx)
      if (ENDED.includes(el.type)) return !touches(el, px, py, ctx, reach)
      return !(px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h)
    })
    if (elements.current.length !== before) {
      changed()
    }
  }

  function onPointerDown(e) {
    canvasRef.current.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      // two fingers: move and zoom the paper, whatever tool is selected
      drawing.current = null
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, view: { ...view.current } }
      return
    }
    const [px, py] = toPaper(e)
    if (tool === 'hand' || spaced.current || e.button === 1 || !canEdit) {
      drawing.current = null
      pinch.current = { pan: true, sx: e.clientX, sy: e.clientY, view: { ...view.current } }
    } else if (tool === 'pen' || tool === 'marker') {
      drawing.current = { id: uid(), type: 'stroke', tool, color, size, points: [[px, py, e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5]] }
    } else if (tool === 'eraser') {
      eraseAt(px, py)
    } else if (tool === 'text') {
      // The box opens on release. Opening it on press let the press itself
      // steal focus back from it, which closed it before a key was typed.
      e.preventDefault()
      const rect = wrapRef.current.getBoundingClientRect()
      pendingText.current = { px, py, left: e.clientX - rect.left, top: e.clientY - rect.top, value: '' }
    } else if (tool === 'note') {
      e.preventDefault()
      const note = { id: uid(), type: 'note', x: px - 100, y: py - 24, w: 200, h: 150, text: '', ...(fill ? { fill } : {}) }
      elements.current = [...elements.current, note]
      selected.current = [note.id]
      setTool('select')
      moving.current = null
      pendingText.current = { editing: note.id, fresh: true }
      render()
    } else if (SHAPES.includes(tool)) {
      drawing.current = { id: uid(), type: tool, x: px, y: py, w: 0, h: 0, color, size, ...(fill && !ENDED.includes(tool) ? { fill } : {}) }
    } else if (tool === 'frame') {
      const [name, w, h] = FRAMES[framePreset]
      const frame = { id: uid(), type: 'frame', name, x: Math.round(px - w / 2), y: Math.round(py - h / 2), w, h }
      elements.current = [...elements.current, frame]
      selected.current = [frame.id]
      setTool('select')
      changed()
    } else if (tool === 'select') {
      const ctx = canvasRef.current.getContext('2d')
      // A corner of what's already selected takes priority over picking something else.
      const current = selected.current.length === 1 && elements.current.find((el) => el.id === selected.current[0])
      const reach = (e.pointerType === 'touch' ? 18 : 9) / view.current.zoom
      if (current && RESIZABLE.includes(current.type)) {
        const grabbed = handlesOf(current).find(([, hx, hy]) => Math.abs(px - hx) <= reach && Math.abs(py - hy) <= reach)
        if (grabbed) {
          moving.current = { id: current.id, corner: grabbed[0], original: current, moved: false }
          return
        }
      }
      // topmost first: later layers, then later elements
      const hit = [...elements.current]
        .sort((a, b) => layerOf(b) - layerOf(a) || elements.current.indexOf(b) - elements.current.indexOf(a))
        .find((el) => touches(el, px, py, ctx, reach / 2))
      if (!hit) {
        // empty paper: drag a box round several things
        if (!e.shiftKey) selected.current = []
        lasso.current = { x: px, y: py, w: 0, h: 0, keep: selected.current }
      } else {
        const on = selected.current.includes(hit.id)
        if (e.shiftKey) selected.current = on ? selected.current.filter((id) => id !== hit.id) : [...selected.current, hit.id]
        else if (!on) selected.current = [hit.id]
        const ids = new Set(selected.current)
        for (const f of elements.current) if (f.type === 'frame' && ids.has(f.id)) for (const el of heldBy(f, elements.current, ctx)) ids.add(el.id)
        moving.current = { sx: px, sy: py, held: new Map(elements.current.filter((el) => ids.has(el.id)).map((el) => [el.id, el])), moved: false }
      }
      bump((n) => n + 1)
      render()
    }
  }

  function onPointerMove(e) {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current?.pan) {
      const p = pinch.current
      view.current = { ...p.view, x: p.view.x + (e.clientX - p.sx) / p.view.zoom, y: p.view.y + (e.clientY - p.sy) / p.view.zoom }
      return render()
    }
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const p = pinch.current
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      zoomTo(Math.min(4, Math.max(0.05, p.view.zoom * (dist / p.dist))), (a.x + b.x) / 2, (a.y + b.y) / 2, p)
      return
    }
    const [px, py] = toPaper(e)
    if (lasso.current) {
      const l = lasso.current
      l.w = px - l.x
      l.h = py - l.y
      const [x0, x1, y0, y1] = [Math.min(l.x, px), Math.max(l.x, px), Math.min(l.y, py), Math.max(l.y, py)]
      const ctx = canvasRef.current.getContext('2d')
      const inside = elements.current.filter((el) => {
        const b = boundsOf(el, ctx)
        // a frame has to be fully inside, or it would swallow every box drawn in it
        return el.type === 'frame' ? b.x >= x0 && b.x + b.w <= x1 && b.y >= y0 && b.y + b.h <= y1 : b.x < x1 && b.x + b.w > x0 && b.y < y1 && b.y + b.h > y0
      })
      selected.current = [...new Set([...l.keep, ...inside.map((el) => el.id)])]
      return render()
    }
    if (moving.current) {
      const m = moving.current
      let [dx, dy] = [px - m.sx, py - m.sy]
      if (!m.corner && !m.moved && Math.hypot(dx, dy) * view.current.zoom < 3) return
      m.moved = true
      if (m.corner) {
        const next = resized(m.original, m.corner, px, py)
        elements.current = elements.current.map((el) => (el.id === m.id ? next : el))
      } else {
        if (e.shiftKey) [dx, dy] = Math.abs(dx) > Math.abs(dy) ? [dx, 0] : [0, dy]
        elements.current = elements.current.map((el) => (m.held.has(el.id) ? moveBy(m.held.get(el.id), dx, dy) : el))
      }
      return render()
    }
    if (drawing.current && drawing.current.type !== 'stroke') {
      drawing.current.w = px - drawing.current.x
      drawing.current.h = py - drawing.current.y
      if (e.shiftKey) drawing.current = squared(drawing.current)
      return render()
    }
    if (drawing.current) {
      const events = e.getCoalescedEvents?.() || [e]
      for (const ev of events.length ? events : [e]) {
        const [x, y] = toPaper(ev)
        drawing.current.points.push([x, y, ev.pointerType === 'pen' ? ev.pressure || 0.5 : 0.5])
      }
      pathCache.delete(drawing.current)
      render()
    } else if (tool === 'eraser' && e.buttons) eraseAt(px, py)
  }

  function onPointerUp(e) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2 && pinch.current && !pinch.current.pan) pinch.current = null
    if (pinch.current?.pan) pinch.current = null
    if (lasso.current) {
      lasso.current = null
      bump((n) => n + 1)
      return render()
    }
    if (pendingText.current?.editing) {
      const { editing } = pendingText.current
      pendingText.current = null
      return editText(editing, true)
    }
    if (pendingText.current) {
      // Pressing somewhere else finishes the note you were writing.
      if (textAt) {
        pendingText.current = null
        textOpened.current = 0
        commitText()
        return
      }
      textOpened.current = Date.now()
      setTextAt(pendingText.current)
      pendingText.current = null
      return
    }
    if (moving.current) {
      const m = moving.current
      moving.current = null
      if (m.moved) {
          changed()
      }
      return
    }
    if (drawing.current && drawing.current.type !== 'stroke' && Math.hypot(drawing.current.w, drawing.current.h) < 6) {
      drawing.current = null // a click, not a drag: nothing to draw
      return render()
    }
    if (drawing.current) {
      const el = drawing.current
      drawing.current = null
      pathCache.delete(el)
      elements.current = [...elements.current, el]
      changed()
    }
  }

  function zoomTo(zoom, clientX, clientY, from) {
    const rect = canvasRef.current.getBoundingClientRect()
    const base = from?.view || view.current
    const sx = clientX - rect.left
    const sy = clientY - rect.top
    // keep the paper point under the pointer where it is
    const paperX = sx / base.zoom - base.x
    const paperY = sy / base.zoom - base.y
    view.current = { zoom, x: sx / zoom - paperX, y: sy / zoom - paperY }
    bump((n) => n + 1)
    render()
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const onWheel = (e) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        zoomTo(Math.min(4, Math.max(0.05, view.current.zoom * Math.exp(-e.deltaY * 0.0022))), e.clientX, e.clientY)
      } else {
        view.current = { ...view.current, x: view.current.x - e.deltaX / view.current.zoom, y: view.current.y - e.deltaY / view.current.zoom }
        render()
      }
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [render])

  const undo = useCallback(() => {
    if (!past.current.length) return
    future.current.push(elements.current)
    elements.current = past.current.pop()
    selected.current = []
    changed(true)
  }, [changed])
  const redo = useCallback(() => {
    if (!future.current.length) return
    past.current.push(elements.current)
    elements.current = future.current.pop()
    selected.current = []
    changed(true)
  }, [changed])

  // What can be done to whatever is selected.
  const chosen = () => elements.current.filter((el) => selected.current.includes(el.id))
  function removeChosen() {
    elements.current = elements.current.filter((el) => !selected.current.includes(el.id))
    selected.current = []
    changed()
  }
  function placeCopies(list, dx, dy) {
    if (!list.length) return
    const copies = list.map((el) => ({ ...moveBy(el, dx, dy), id: uid() }))
    elements.current = [...elements.current, ...copies]
    selected.current = copies.map((el) => el.id)
    setTool('select')
    changed()
  }
  function duplicate() {
    const ctx = canvasRef.current.getContext('2d')
    const ids = new Set(selected.current)
    for (const f of chosen()) if (f.type === 'frame') for (const el of heldBy(f, elements.current, ctx)) ids.add(el.id)
    const list = elements.current.filter((el) => ids.has(el.id))
    const frame = list.find((el) => el.type === 'frame')
    placeCopies(list, frame ? around(list, ctx).w + 40 : 24, frame ? 0 : 24)
  }
  function reorder(front) {
    const mine = chosen()
    const rest = elements.current.filter((el) => !selected.current.includes(el.id))
    elements.current = front ? [...rest, ...mine] : [...mine, ...rest]
    changed()
  }
  function nudge(dx, dy) {
    elements.current = elements.current.map((el) => (selected.current.includes(el.id) ? moveBy(el, dx, dy) : el))
    changed()
  }
  function fit(list = elements.current) {
    if (!list.length || !wrapRef.current) return
    const b = around(list, canvasRef.current.getContext('2d'))
    const { clientWidth: w, clientHeight: h } = wrapRef.current
    const left = canEdit ? 110 : 20 // the tools' side
    const zoom = Math.min(1.5, Math.max(0.05, Math.min((w - left - 30) / b.w, (h - 130) / b.h)))
    view.current = { zoom, x: (left + (w - left - 20) / 2) / zoom - b.x - b.w / 2, y: (h / 2 + 10) / zoom - b.y - b.h / 2 }
    bump((n) => n + 1)
    render()
  }
  function begin(make) {
    elements.current = [...elements.current, ...make().map((el) => ({ id: uid(), ...el }))]
    changed()
    fit()
    setTool('pen')
  }

  // Keys always act on the sketch as it is now.
  const keys = useRef(null)
  useEffect(() => {
    keys.current = (e) => {
      const k = e.key.toLowerCase()
      const some = selected.current.length > 0
      if (e.metaKey || e.ctrlKey) {
        if (k === 'z') return e.shiftKey ? redo() : undo()
        if (k === 'y') return redo()
        if (k === 'a') {
          selected.current = elements.current.map((el) => el.id)
          setTool('select')
          return render()
        }
        if (k === 'd' && some) return duplicate()
        if ((k === 'c' || k === 'x') && some && !window.getSelection()?.toString()) {
          clip.current = chosen()
          // Marks the clipboard, so pasting knows which of the two came last.
          navigator.clipboard?.writeText(COPIED).catch(() => {})
          if (k === 'x') removeChosen()
          return
        }
        return false
      }
      if (e.altKey) return false
      const tools = { v: 'select', p: 'pen', m: 'marker', e: 'eraser', t: 'text', n: 'note', h: 'hand', r: 'rect', o: 'ellipse', a: 'arrow', l: 'line', f: 'frame' }
      if (tools[k]) return setTool(tools[k])
      if (k === ' ') {
        spaced.current = true
        return
      }
      if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) return fit()
      if (some && (k === 'delete' || k === 'backspace')) return removeChosen()
      if (some && k === ']') return reorder(true)
      if (some && k === '[') return reorder(false)
      if (some && k === 'escape') {
        selected.current = []
        return bump((n) => n + 1), render()
      }
      const step = e.shiftKey ? 10 : 1
      const arrows = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }
      if (some && arrows[k]) return nudge(...arrows[k])
      return false
    }
  })
  useEffect(() => {
    if (!canEdit) return
    const typing = (t) => t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable
    const down = (e) => {
      if (typing(e.target) || document.querySelector('[role=dialog]')) return
      if (e.key === ' ' && e.target.tagName === 'BUTTON') return
      if (keys.current(e) !== false) e.preventDefault()
    }
    const up = (e) => e.key === ' ' && (spaced.current = false)
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
    }
  }, [canEdit])

  // Pasting: a picture goes up to the board and lands here; words become text;
  // otherwise, what was copied from the sketch itself.
  const paste = useRef(null)
  useEffect(() => {
    paste.current = async (files, words, at) => {
      const pictures = [...files].filter((f) => f.type.startsWith('image/'))
      if (pictures.length) {
        for (const file of pictures.slice(0, 6)) {
          try {
            toast('Adding the picture to the board, then here…')
            const item = await api.upload(projectId, file, {})
            placeReference(item)
          } catch (err) {
            toast(err.message, 'error')
          }
        }
        return loadItems()
      }
      if (words === COPIED) {
        clip.current = clip.current.map((el) => moveBy(el, 24, 24))
        return placeCopies(clip.current, 0, 0)
      }
      if (words?.trim()) {
        const rect = wrapRef.current.getBoundingClientRect()
        const { x, y, zoom } = view.current
        const el = { id: uid(), type: 'text', x: at ? at[0] : rect.width / 2 / zoom - x - 80, y: at ? at[1] : rect.height / 2 / zoom - y, text: words.trim().slice(0, 600), color, size: 14 + size * 2 }
        elements.current = [...elements.current, el]
        selected.current = [el.id]
        setTool('select')
        changed()
      }
    }
  })
  useEffect(() => {
    if (!canEdit) return
    const onPaste = (e) => {
      const t = e.target
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || document.querySelector('[role=dialog]')) return
      e.preventDefault()
      e.stopPropagation()
      paste.current(e.clipboardData?.files || [], e.clipboardData?.getData('text/plain'))
    }
    // first in line, so the board's own paste doesn't also take it
    window.addEventListener('paste', onPaste, true)
    return () => window.removeEventListener('paste', onPaste, true)
  }, [canEdit])

  // Focus the text box once it exists (after the click that opened it is over).
  useEffect(() => {
    if (!textAt) return
    const t = setTimeout(() => textRef.current?.focus(), 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(textAt)])

  // A colour click sets the pen (or fill) for what's drawn next, and also
  // recolours whatever is selected.
  function pickColour(c) {
    if (paintMode === 'fill') setFill(c)
    else setColor(c)
    const repaint = (el) => {
      if (!selected.current.includes(el.id)) return el
      // a note is all ground, so either kind of click colours it
      if (el.type === 'note' || (paintMode === 'fill' && ['frame', 'rect', 'ellipse'].includes(el.type))) {
        const next = { ...el, fill: c }
        if (!c) delete next.fill
        return next
      }
      return paintMode === 'line' && c && el.type !== 'frame' && el.type !== 'image' ? { ...el, color: c } : el
    }
    const next = elements.current.map(repaint)
    if (next.some((el, i) => el !== elements.current[i])) {
      elements.current = next
      changed()
    }
  }

  // The same goes for the width: thicker lines, bigger words.
  function pickSize(n) {
    setSize(n)
    const next = elements.current.map((el) => (!selected.current.includes(el.id) || ['frame', 'image', 'note'].includes(el.type) ? el : { ...el, size: el.type === 'text' ? 14 + n * 2 : n }))
    if (next.some((el, i) => el !== elements.current[i])) {
      elements.current = next
      changed()
    }
  }

  // Open words that are already on the paper.
  function editText(id, fresh = false) {
    const el = elements.current.find((x) => x.id === id)
    if (!el || !['text', 'note', 'frame'].includes(el.type)) return
    const { x, y, zoom } = view.current
    textOpened.current = Date.now()
    setTextAt({ id, fresh, kind: el.type, px: el.x, py: el.y, left: (el.x + x) * zoom, top: (el.y + y - (el.type === 'frame' ? 24 : 0)) * zoom, value: el.type === 'frame' ? el.name : el.text })
  }

  function commitText() {
    // Ignore a blur in the instant after opening; that is the opening click settling.
    if (Date.now() - textOpened.current < 250) {
      textRef.current?.focus()
      return
    }
    if (textAt?.id) {
      const words = textAt.value.trim().slice(0, 600)
      const was = elements.current.find((el) => el.id === textAt.id)
      const key = textAt.kind === 'frame' ? 'name' : 'text'
      if (was && !words && textAt.kind !== 'frame') {
        elements.current = elements.current.filter((el) => el.id !== textAt.id)
        selected.current = []
        changed()
      } else if (was && words && (textAt.fresh || words !== was[key])) {
        const ctx = canvasRef.current.getContext('2d')
        ctx.font = `${NOTE_SIZE}px "Instrument Sans Variable", sans-serif`
        elements.current = elements.current.map((el) => {
          if (el.id !== textAt.id) return el
          if (key === 'name') return { ...el, name: words.slice(0, 60) }
          // a note grows to hold what's written on it
          return el.type === 'note' ? { ...el, text: words, h: Math.max(el.h, wrapped(ctx, words, el.w - NOTE_PAD * 2).length * NOTE_SIZE * 1.3 + NOTE_PAD * 2) } : { ...el, text: words }
        })
        changed()
      }
    } else if (textAt?.value.trim()) {
      elements.current = [...elements.current, { id: uid(), type: 'text', x: textAt.px, y: textAt.py, text: textAt.value.trim().slice(0, 600), color, size: 14 + size * 2 }]
      changed()
    }
    setTextAt(null)
  }

  function placeReference(item) {
    setPicking(false)
    const src = item.is_upload ? item.source_url : item.thumbnail_url
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      images.current.set(item.id, img)
      const rect = wrapRef.current.getBoundingClientRect()
      const w = Math.min(360, img.naturalWidth)
      const h = w * (img.naturalHeight / img.naturalWidth)
      const { x, y, zoom } = view.current
      elements.current = [...elements.current, { id: uid(), type: 'image', itemId: item.id, x: rect.width / 2 / zoom - x - w / 2, y: rect.height / 2 / zoom - y - h / 2, w, h }]
      changed()
    }
    img.onerror = () => toast('That image’s site doesn’t let it be drawn on. Save a copy and upload it to the board to use it here.', 'error')
    img.src = src
  }

  // The sketch, or only what's selected, as a picture. One frame on its own
  // comes out trimmed to its edge.
  async function asPicture() {
    const probe = canvasRef.current.getContext('2d')
    let list = elements.current
    let trim = null
    if (selected.current.length) {
      const ids = new Set(selected.current)
      for (const f of chosen()) if (f.type === 'frame') for (const el of heldBy(f, elements.current, probe)) ids.add(el.id)
      list = elements.current.filter((el) => ids.has(el.id))
      const only = chosen()
      if (only.length === 1 && only[0].type === 'frame') trim = only[0]
    }
    const pad = trim ? 0 : 32
    const b = trim || around(list, probe)
    const scale = Math.min(trim ? Math.max(1, 1600 / Math.max(b.w, b.h)) : 2, 4000 / Math.max(b.w + pad * 2, b.h + pad * 2))
    const out = document.createElement('canvas')
    out.width = Math.ceil((b.w + pad * 2) * scale)
    out.height = Math.ceil((b.h + pad * 2) * scale)
    const ctx = out.getContext('2d')
    ctx.fillStyle = '#fcfcfa'
    ctx.fillRect(0, 0, out.width, out.height)
    ctx.setTransform(scale, 0, 0, scale, (pad - b.x) * scale, (pad - b.y) * scale)
    drawAll(ctx, list, images.current)
    const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('The sketch couldn’t be turned into an image.')
    return { blob, name: trim?.name }
  }
  async function saveImage() {
    try {
      const { blob, name } = await asPicture()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${(name || 'sketch').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function pinToBoard() {
    if (!elements.current.length) return
    setPinning(true)
    try {
      const { blob, name } = await asPicture()
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
      await api.upload(projectId, new File([blob], `sketch ${stamp.replace(':', '.')}.png`, { type: 'image/png' }), { title: name ? `${name}, sketched ${stamp}` : `Sketch, ${stamp}` })
      await loadItems()
      toast(some ? 'That part is pinned to the board.' : 'Sketch pinned to the board.')
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setPinning(false)
    }
  }

  const some = selected.current.length
  const tools = [
    ['select', MousePointer2, 'Select and move (V). Drag round several things to take them together.'],
    ['pen', PenLine, 'Pen (P)'],
    ['marker', Highlighter, 'Marker (M)'],
    ['eraser', Eraser, 'Eraser (E)'],
    ['text', Type, 'Text (T)'],
    ['note', StickyNote, 'Sticky note (N)'],
    ['rect', Square, 'Rectangle (R)'],
    ['ellipse', Circle, 'Ellipse (O)'],
    ['arrow', MoveUpRight, 'Arrow (A)'],
    ['line', Slash, 'Line (L). Hold Shift for a straight one.'],
    ['frame', Frame, 'Frame: an artboard to lay a screen out in (F)'],
    ['hand', Hand, 'Move the paper (H)'],
  ]
  const usable = items.filter((i) => i.thumbnail_url && (i.media_type === 'image' || i.media_type === 'link' || i.media_type === 'video'))
  const zoom = view.current.zoom
  const cursor = tool === 'hand' || !canEdit ? 'grab' : tool === 'text' ? 'text' : tool === 'select' ? 'default' : 'crosshair'

  return (
    <div className="h-full flex flex-col">
      <div ref={wrapRef} className="relative flex-1 min-h-0 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full touch-none"
          style={{ cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={(e) => {
            if (!canEdit || tool !== 'select') return
            const [px, py] = toPaper(e)
            const ctx = canvasRef.current.getContext('2d')
            const hit = [...elements.current].sort((a, b) => layerOf(b) - layerOf(a) || elements.current.indexOf(b) - elements.current.indexOf(a)).find((el) => touches(el, px, py, ctx, 4))
            if (hit && (hit.type !== 'frame' || py < hit.y)) editText(hit.id)
          }}
          onDragOver={(e) => canEdit && e.preventDefault()}
          onDrop={(e) => {
            if (!canEdit || !e.dataTransfer.files.length) return
            e.preventDefault()
            e.stopPropagation()
            paste.current(e.dataTransfer.files)
          }}
          aria-label="Sketch pad"
        />

        {status !== 'loading' && elements.current.length === 0 && !drawing.current && (
          <div className="absolute inset-0 grid place-items-center pointer-events-none pl-28 pr-5 sm:px-6">
            <div className="sm:text-center max-w-xl">
              <p className="display text-2xl mb-1.5">Think with a pen</p>
              <p className="text-mute max-w-sm sm:mx-auto">{canEdit ? 'It doesn’t have to be good. Draw, write on a note, paste a picture and scribble over it. Pin what’s worth keeping to the board.' : 'Nothing has been sketched here yet.'}</p>
              {canEdit && (
                <div className="grid sm:grid-cols-3 gap-2 mt-5 pointer-events-auto text-left">
                  {STARTERS.map(([name, why, make]) => (
                    <button key={name} onClick={() => begin(make)} className="sheet p-3 hover:border-ink transition-colors">
                      <span className="block font-semibold">{name}</span>
                      <span className="block text-sm text-mute leading-snug mt-0.5">{why}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {canEdit && (
          <div className="absolute left-3 top-3 bottom-3 flex flex-col gap-2 pointer-events-none">
            <div className="sheet p-1 grid grid-cols-2 gap-0.5 pointer-events-auto" role="toolbar" aria-label="Drawing tools">
              {tools.map(([id, Icon, label]) => (
                <button key={id} title={label} aria-label={label} aria-pressed={tool === id} onClick={() => setTool(id)} className={`w-9 h-9 rounded-md grid place-items-center ${tool === id ? 'bg-weld' : 'hover:bg-ink/7 text-mute hover:text-ink'}`}>
                  <Icon size={18} />
                </button>
              ))}
              <button title="Draw over a reference" aria-label="Draw over a reference" onClick={() => setPicking(true)} className="w-9 h-9 rounded-md grid place-items-center hover:bg-ink/7 text-mute hover:text-ink">
                <ImagePlus size={18} />
              </button>
            </div>
            {tool === 'frame' && (
              <div className="sheet p-1.5 pointer-events-auto text-sm" role="group" aria-label="Frame size">
                <p className="text-xs text-mute px-1 pb-1 max-w-36">Click the paper to place. Then drag a corner to resize it.</p>
                {FRAMES.map(([name, w, h], i) => (
                  <button key={name} onClick={() => setFramePreset(i)} aria-pressed={framePreset === i} className={`block w-full text-left px-2 py-1 rounded-md ${framePreset === i ? 'bg-weld' : 'hover:bg-ink/7'}`}>
                    {name} <span className="text-xs opacity-70">{w}×{h}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="sheet p-1.5 grid grid-cols-2 justify-items-center gap-1.5 pointer-events-auto" role="group" aria-label="Pen colour and size">
              <div className="col-span-2 flex w-full rounded-md overflow-hidden border border-line text-[11px]" role="group" aria-label="What a colour sets">
                <button className={`flex-1 py-1 ${paintMode === 'line' ? 'bg-spruce text-paper' : ''}`} aria-pressed={paintMode === 'line'} onClick={() => setPaintMode('line')} title="Colours set the line or text colour">Line</button>
                <button className={`flex-1 py-1 ${paintMode === 'fill' ? 'bg-spruce text-paper' : ''}`} aria-pressed={paintMode === 'fill'} onClick={() => setPaintMode('fill')} title="Colours fill frames, rectangles and ellipses">Fill</button>
              </div>
              {paintMode === 'fill' && (
                <button title="No fill" aria-label="No fill" aria-pressed={fill === null} onClick={() => pickColour(null)} className={`w-6 h-6 rounded-full border border-ink/30 bg-paper relative overflow-hidden ${fill === null ? 'ring-2 ring-offset-2 ring-offset-paper ring-ink' : ''}`}>
                  <span className="absolute left-1/2 top-0 h-full w-0.5 bg-madder rotate-45" />
                </button>
              )}
              {colors.map((c) => (
                <button key={c} title={c.toUpperCase()} aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => pickColour(c)} className={`w-6 h-6 rounded-full border border-ink/15 ${(paintMode === 'fill' ? fill : color) === c ? 'ring-2 ring-offset-2 ring-offset-paper ring-ink' : ''}`} style={{ background: c }} />
              ))}
              {SIZES.map((s) => (
                <button key={s} title={`Pen width ${s}`} aria-label={`Pen width ${s}`} aria-pressed={size === s} onClick={() => pickSize(s)} className={`w-7 h-7 rounded-md grid place-items-center ${size === s ? 'bg-ink/10' : 'hover:bg-ink/7'}`}>
                  <span className="rounded-full bg-ink" style={{ width: s + 3, height: s + 3 }} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          <span className="text-xs text-mute mr-1" aria-live="polite">
            {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : ''}
          </span>
          {canEdit && (
            <div className="sheet p-1 flex gap-0.5">
              <button className="w-8 h-8 rounded-md grid place-items-center hover:bg-ink/7 disabled:opacity-30" onClick={undo} disabled={!past.current.length} title="Undo (Ctrl Z)" aria-label="Undo"><Undo2 size={16} /></button>
              <button className="w-8 h-8 rounded-md grid place-items-center hover:bg-ink/7 disabled:opacity-30" onClick={redo} disabled={!future.current.length} title="Redo (Ctrl Shift Z)" aria-label="Redo"><Redo2 size={16} /></button>
              <button
                className="w-8 h-8 rounded-md grid place-items-center hover:bg-madder-soft hover:text-madder disabled:opacity-30"
                disabled={!elements.current.length}
                title="Clear the paper"
                aria-label="Clear the paper"
                onClick={() => {
                  if (!window.confirm('Clear the whole sketch? Undo brings it back until you leave the page.')) return
                  elements.current = []
                  changed()
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
          {canEdit && (
            <button className="btn btn-primary btn-sm !min-h-10" onClick={pinToBoard} disabled={pinning || !elements.current.length}>
              <Pin size={15} /> <span className="max-sm:sr-only">{pinning ? 'Pinning…' : some ? 'Pin this part' : 'Pin to board'}</span>
            </button>
          )}
        </div>

        {canEdit && some > 0 && !textAt && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-3 max-sm:bottom-16 sheet p-1 flex items-center gap-0.5 anim-rise" role="toolbar" aria-label="What’s selected">
            <span className="text-xs text-mute px-2 whitespace-nowrap">{some === 1 ? '1 thing' : `${some} things`}</span>
            {[
              [CopyPlus, 'Duplicate (Ctrl D)', duplicate],
              [ArrowUpToLine, 'Bring to front ( ] )', () => reorder(true)],
              [ArrowDownToLine, 'Send to back ( [ )', () => reorder(false)],
              [Download, 'Save as a picture', saveImage],
              [Trash2, 'Delete', removeChosen],
            ].map(([Icon, label, act]) => (
              <button key={label} onClick={act} title={label} aria-label={label} className="w-9 h-9 rounded-md grid place-items-center hover:bg-ink/7"><Icon size={16} /></button>
            ))}
          </div>
        )}

        <div className="absolute right-3 bottom-3 sheet p-1 flex items-center gap-0.5">
          <button className="w-8 h-8 rounded-md grid place-items-center hover:bg-ink/7" onClick={() => { const r = wrapRef.current.getBoundingClientRect(); zoomTo(Math.max(0.05, zoom / 1.25), r.left + r.width / 2, r.top + r.height / 2) }} aria-label="Zoom out"><Minus size={15} /></button>
          <button className="text-xs w-12 h-8 tabular-nums hover:bg-ink/7 rounded-md" onClick={() => { view.current = { x: 0, y: 0, zoom: 1 }; bump((n) => n + 1); render() }} title="Back to 100%">{Math.round(zoom * 100)}%</button>
          <button className="w-8 h-8 rounded-md grid place-items-center hover:bg-ink/7" onClick={() => { const r = wrapRef.current.getBoundingClientRect(); zoomTo(Math.min(4, zoom * 1.25), r.left + r.width / 2, r.top + r.height / 2) }} aria-label="Zoom in"><Plus size={15} /></button>
          <button className="w-8 h-8 rounded-md grid place-items-center hover:bg-ink/7 disabled:opacity-30" onClick={() => fit()} disabled={!elements.current.length} title="See everything (Shift 1)" aria-label="See everything"><Maximize size={15} /></button>
        </div>

        {textAt && (
          <textarea
            ref={textRef}
            className="absolute bg-paper/95 border-2 border-weld rounded px-1.5 py-1 outline-none min-w-40 display"
            style={
              textAt.kind === 'note'
                ? { left: textAt.left, top: textAt.top, width: 200 * zoom, minWidth: 150, minHeight: 90, fontFamily: 'inherit', fontWeight: 400, fontSize: Math.max(13, NOTE_SIZE * zoom), lineHeight: 1.3 }
                : textAt.kind === 'frame' ? { left: textAt.left, top: textAt.top, fontSize: 14 } : { left: textAt.left, top: textAt.top, color, fontSize: Math.max(12, (elements.current.find((el) => el.id === textAt.id)?.size || 14 + size * 2) * zoom), lineHeight: 1.25 }
            }
            rows={textAt.kind === 'frame' ? 1 : textAt.kind === 'note' ? 4 : 2}
            value={textAt.value}
            maxLength={600}
            placeholder="Type, then press Enter"
            onChange={(e) => setTextAt({ ...textAt, value: e.target.value })}
            onBlur={commitText}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') {
                textOpened.current = 0
                if (textAt.fresh) commitText()
                else setTextAt(null)
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                textOpened.current = 0
                commitText()
              }
            }}
          />
        )}
      </div>

      {picking && (
        <Modal title="Draw over a reference" onClose={() => setPicking(false)} wide>
          {usable.length === 0 ? (
            <p className="text-mute">There are no images on the board yet.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {usable.map((it) => (
                <button key={it.id} onClick={() => placeReference(it)} className="aspect-square rounded overflow-hidden bg-wall hover:ring-2 ring-weld" title={itemLabel(it)}>
                  <img src={it.thumbnail_url} alt={itemLabel(it)} loading="lazy" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
