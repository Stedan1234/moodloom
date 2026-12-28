import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AlignVerticalJustifyStart, Columns2, EyeOff, Group, Maximize, Minus, Palette, Plus, Scissors, Shapes, Spline, Undo2, X } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../ui'
import { itemLabel } from '../lib/util'
import { arrange, boundsOf, gather, heightOf, lineUp, placeMissing } from '../lib/table'
import { Body, useFontFace } from './ItemCard'
import { createPortal } from 'react-dom'
import Compare from './Compare'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const MIN_ZOOM = 0.12
const MAX_ZOOM = 2.5

const Card = memo(function Card({ item, spot, selected, dim, held, wanted, thread, canEdit, onKey }) {
  const family = useFontFace(item)
  return (
    <div
      role="button"
      tabIndex={0}
      data-card={item.id}
      aria-pressed={selected}
      aria-label={`${itemLabel(item)}. Press Enter to open, Space to select${canEdit ? ', arrow keys to move' : ''}.`}
      className={`t-card ${selected ? 'is-on' : ''} ${held ? 'is-held' : ''} ${wanted ? 'is-wanted' : ''}`}
      style={{ transform: `translate(${spot.x}px, ${spot.y}px)`, width: spot.w, zIndex: (spot.z || 0) + (held ? 100000 : 1), opacity: dim ? 0.16 : 1 }}
      onKeyDown={(e) => onKey(e, item.id)}
    >
      <div className="t-paper" style={thread ? { '--thread': thread } : undefined}>
        <Body item={item} fontFamily={family} />
        {item.palette?.length > 0 && (item.media_type === 'image' || item.thumbnail_url) && (
          <span className="flex h-1.5" aria-hidden="true">
            {item.palette.map((c) => <span key={c.hex} style={{ background: c.hex, flexGrow: Math.max(c.pct, 4) }} />)}
          </span>
        )}
        {thread && <span className="t-pin" style={{ background: thread }} aria-hidden="true" />}
      </div>
      {selected && canEdit && (
        <>
          <span className="t-size" data-size={item.id} title="Pull to resize" aria-hidden="true" />
          <span className="t-knob" data-yarn={item.id} title="Pull this onto another reference to join them" aria-hidden="true" />
        </>
      )}
    </div>
  )
})

// Yarn from pin to pin, for everything on the same thread. It hangs a little
// lower the closer two cards are, as if there were slack in it.
function Yarn({ items, spots, categories, threadOf }) {
  const strands = categories.map((c) => {
    const pins = items
      .filter((i) => i.category_id === c.id && spots.has(i.id))
      .map((i) => {
        const s = spots.get(i.id)
        return [s.x + s.w / 2, s.y + 2]
      })
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    if (pins.length < 2) return null
    // Nearest neighbour from the leftmost pin keeps it from criss-crossing.
    const left = [...pins]
    const path = [left.shift()]
    while (left.length) {
      const [x, y] = path[path.length - 1]
      left.sort((a, b) => (a[0] - x) ** 2 + (a[1] - y) ** 2 - (b[0] - x) ** 2 - (b[1] - y) ** 2)
      path.push(left.shift())
    }
    const d = path.map(([x, y], i) => {
      if (!i) return `M${x} ${y}`
      const [px, py] = path[i - 1]
      const sag = clamp(90 - Math.hypot(x - px, y - py) * 0.08, 18, 90)
      return `C${px + (x - px) * 0.3} ${py + (y - py) * 0.3 + sag} ${px + (x - px) * 0.7} ${py + (y - py) * 0.7 + sag} ${x} ${y}`
    })
    return <path key={c.id} d={d.join(' ')} stroke={threadOf.get(c.id)} />
  })
  return (
    <svg className="t-yarn" aria-hidden="true">
      {strands}
    </svg>
  )
}
function Pulled({ pull }) {
  return (
    <svg className="t-yarn t-pulled" aria-hidden="true">
      <path d={`M${pull.x0} ${pull.y0}Q${(pull.x0 + pull.x) / 2} ${Math.max(pull.y0, pull.y) + 60} ${pull.x} ${pull.y}`} stroke={pull.colour || 'var(--color-weld)'} />
    </svg>
  )
}

// Every reference loose on one big surface, to push around, group by eye and
// hold next to each other. The arrangement is saved for everyone on the project.
export default function Table({ projectId, items, visible, categories, threadOf, canEdit, setItems, setCategories, onOpen }) {
  const toast = useToast()
  const root = useRef(null)
  const layer = useRef(null)
  const view = useRef({ x: 0, y: 0, k: 0.6 })
  const [zoom, setZoom] = useState(60)
  const [spots, setSpots] = useState(() => new Map(items.filter((i) => i.spot).map((i) => [i.id, i.spot])))
  const spotsRef = useRef(spots)
  const [on, setOn] = useState(() => new Set())
  const [held, setHeld] = useState(null)
  const [box, setBox] = useState(null)
  const [yarn, setYarn] = useState(true)
  const [pull, setPull] = useState(null)
  const [naming, setNaming] = useState(null)
  const [squint, setSquint] = useState(false)
  const [comparing, setComparing] = useState(null)
  const [glide, setGlide] = useState(false)
  const history = useRef([])
  const [undoable, setUndoable] = useState(0)
  const dirty = useRef(new Set())
  const saving = useRef(null)
  const gesture = useRef(null)
  const pointers = useRef(new Map())
  const space = useRef(false)
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const shown = useMemo(() => new Set(visible.map((i) => i.id)), [visible])

  const put = useCallback((list) => {
    const next = new Map(spotsRef.current)
    for (const { id, ...s } of list) next.set(id, { z: 0, ...next.get(id), ...s })
    spotsRef.current = next
    setSpots(next)
  }, [])

  // ── saving: gathered up, sent half a second after the last move ──
  const flush = useCallback(async () => {
    clearTimeout(saving.current)
    saving.current = null
    const ids = [...dirty.current].filter((id) => spotsRef.current.has(id))
    dirty.current.clear()
    if (!ids.length) return
    const round = (n) => Math.round(n * 10) / 10
    const list = ids.map((id) => {
      const s = spotsRef.current.get(id)
      return { id, x: round(s.x), y: round(s.y), w: round(s.w), z: s.z || 0 }
    })
    try {
      await api.saveSpots(projectId, list)
      const saved = new Map(list.map(({ id, ...s }) => [id, s]))
      setItems((prev) => (prev || []).map((i) => (saved.has(i.id) ? { ...i, spot: saved.get(i.id) } : i)))
    } catch (err) {
      ids.forEach((id) => dirty.current.add(id))
      toast(`The table isn’t saved yet: ${err.message}`, 'error')
    }
  }, [projectId, setItems, toast])
  const commit = useCallback((ids) => {
    if (!canEdit) return
    ids.forEach((id) => dirty.current.add(id))
    clearTimeout(saving.current)
    saving.current = setTimeout(flush, 500)
  }, [canEdit, flush])
  const flushRef = useRef(flush)
  flushRef.current = flush
  useEffect(() => () => void (dirty.current.size && flushRef.current()), [])

  const remember = () => {
    history.current = [...history.current.slice(-19), spotsRef.current]
    setUndoable(history.current.length)
  }
  const undo = () => {
    const last = history.current.pop()
    setUndoable(history.current.length)
    if (!last) return
    setGlide(true)
    spotsRef.current = last
    setSpots(last)
    commit(last.keys())
  }

  // New references get a place; moves made by someone else come through.
  useEffect(() => {
    const theirs = items.filter((i) => i.spot && !dirty.current.has(i.id) && gesture.current?.kind !== 'move' && JSON.stringify(i.spot) !== JSON.stringify(spotsRef.current.get(i.id)))
    if (theirs.length) put(theirs.map((i) => ({ id: i.id, ...i.spot })))
    const fresh = placeMissing(items, spotsRef.current, categories, root.current.clientWidth / root.current.clientHeight)
    if (fresh.length) {
      put(fresh)
      commit(fresh.map((s) => s.id))
    }
  }, [items, categories, put, commit])

  // ── yarn: joining references puts them on the same thread ──
  const file = async (moves) => {
    // moves: Map of item id → thread id (or null for loose)
    const before = new Map([...moves.keys()].map((id) => [id, byId.get(id)?.category_id ?? null]))
    const apply = (to) => setItems((prev) => (prev || []).map((i) => (to.has(i.id) ? { ...i, category_id: to.get(i.id) } : i)))
    const send = (to) => Promise.all([...to].map(([id, categoryId]) => api.updateItem(projectId, id, { categoryId })))
    apply(moves)
    try {
      await send(moves)
    } catch (err) {
      apply(before)
      toast(err.message, 'error')
      return null
    }
    return () => {
      apply(before)
      send(before).catch((err) => toast(err.message, 'error'))
    }
  }
  // The last one named decides the thread, so what you pull goes to where you let go.
  const join = async (ids) => {
    const list = ids.map((id) => byId.get(id)).filter(Boolean)
    const target = [...list].reverse().find((i) => i.category_id)?.category_id
    setYarn(true)
    if (!target) {
      try {
        const names = new Set(categories.map((c) => c.name))
        let n = 1
        while (names.has(`Thread ${n}`)) n++
        const made = await api.createCategory(projectId, `Thread ${n}`, ids)
        setCategories((prev) => [...prev, made])
        setItems((prev) => (prev || []).map((i) => (ids.includes(i.id) ? { ...i, category_id: made.id } : i)))
        setNaming({ id: made.id, name: '' })
      } catch (err) {
        toast(err.message, 'error')
      }
      return
    }
    const name = categories.find((c) => c.id === target)?.name || 'that thread'
    const moves = new Map(list.filter((i) => i.category_id !== target).map((i) => [i.id, target]))
    if (!moves.size) return toast(`They’re already joined, on “${name}”.`)
    const back = await file(moves)
    if (back) toast(`Joined, on “${name}”.`, 'ok', { label: 'Undo', run: back })
  }
  const loosen = async (ids) => {
    const back = await file(new Map(ids.map((id) => [id, null])))
    if (back) toast(ids.length > 1 ? 'Cut loose. They’re still on the board.' : 'Cut loose. It’s still on the board.', 'ok', { label: 'Undo', run: back })
  }
  const saveName = async (e) => {
    e.preventDefault()
    const { id, name } = naming
    setNaming(null)
    if (!name.trim()) return
    try {
      const updated = await api.updateCategory(projectId, id, { name: name.trim() })
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)))
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  // ── the camera ──
  const paint = useCallback(() => {
    const { x, y, k } = view.current
    layer.current.style.transform = `translate(${x}px, ${y}px) scale(${k})`
    root.current.style.backgroundPosition = `${x}px ${y}px`
    root.current.style.backgroundSize = `${44 * k}px ${44 * k}px`
    root.current.style.setProperty('--k', k)
    setZoom(Math.round(k * 100))
  }, [])
  const zoomAt = useCallback((factor, cx, cy) => {
    const v = view.current
    const k = clamp(v.k * factor, MIN_ZOOM, MAX_ZOOM)
    view.current = { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k }
    paint()
  }, [paint])
  const fit = useCallback((ids) => {
    const el = root.current
    const b = boundsOf(ids?.length ? items.filter((i) => ids.includes(i.id)) : items, spotsRef.current)
    const pad = Math.min(60, el.clientWidth * 0.06)
    const k = clamp(Math.min((el.clientWidth - pad * 2) / b.w, (el.clientHeight - pad * 2 - 56) / b.h), MIN_ZOOM, 1)
    view.current = { k, x: (el.clientWidth - b.w * k) / 2 - b.x * k, y: (el.clientHeight - 56 - b.h * k) / 2 - b.y * k }
    paint()
  }, [items, paint])
  const fitted = useRef(false)
  useLayoutEffect(() => {
    if (fitted.current || !items.length || spots.size === 0) return
    fitted.current = true
    fit()
  }, [items, spots, fit])
  const glideTo = (fn) => {
    layer.current.style.transition = 'transform .45s cubic-bezier(.2, .9, .3, 1)'
    fn()
    setTimeout(() => layer.current && (layer.current.style.transition = ''), 480)
  }

  useEffect(() => {
    const el = root.current
    const wheel = (e) => {
      e.preventDefault()
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect()
        zoomAt(Math.exp(-clamp(e.deltaY, -60, 60) * 0.011), e.clientX - r.left, e.clientY - r.top)
      } else {
        const lines = e.deltaMode === 1 ? 24 : 1
        view.current.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * lines
        view.current.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * lines
        paint()
      }
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [paint, zoomAt])

  const moveTo = (e) => {
    const r = root.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const toTable = ([x, y]) => [(x - view.current.x) / view.current.k, (y - view.current.y) / view.current.k]
  const lift = (ids) => {
    let top = Math.max(0, ...[...spotsRef.current.values()].map((s) => s.z || 0))
    put([...ids].sort((a, b) => (spotsRef.current.get(a).z || 0) - (spotsRef.current.get(b).z || 0)).map((id) => ({ id, z: ++top })))
  }

  // ── hands ──
  function onDown(e) {
    // Side by side opens over the page, but React still sends its events here.
    if (e.target.closest('[data-chrome]') || !root.current.contains(e.target)) return
    const at = moveTo(e)
    pointers.current.set(e.pointerId, at)
    root.current.setPointerCapture?.(e.pointerId)
    setGlide(false)
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      gesture.current = { kind: 'pinch', span: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }
      setHeld(null)
      setBox(null)
      setPull(null)
      return
    }
    const sizer = e.target.closest('[data-size]')
    const knob = e.target.closest('[data-yarn]')
    const card = e.target.closest('[data-card]')
    if (e.button === 1 || space.current) gesture.current = { kind: 'pan', at }
    else if (knob) {
      const id = Number(knob.dataset.yarn)
      const s = spotsRef.current.get(id)
      const colour = threadOf.get(byId.get(id)?.category_id)
      const [x, y] = toTable(at)
      gesture.current = { kind: 'yarn', id, at }
      setPull({ x0: s.x + s.w, y0: s.y + heightOf(byId.get(id), s.w), x, y, colour, over: null })
    } else if (sizer) {
      const id = Number(sizer.dataset.size)
      remember()
      gesture.current = { kind: 'size', id, from: toTable(at)[0], w: spotsRef.current.get(id).w, right: spotsRef.current.get(id).x + spotsRef.current.get(id).w }
    } else if (card) {
      const id = Number(card.dataset.card)
      const was = on.has(id)
      // Without a Shift key, a tap adds to what's already picked.
      const add = e.shiftKey || e.metaKey || e.ctrlKey || (e.pointerType === 'touch' && on.size > 0 && !(was && on.size === 1))
      const ids = was ? on : add ? new Set([...on, id]) : new Set([id])
      if (!was) setOn(ids)
      gesture.current = { kind: 'press', id, ids: [...ids], add, was, at, start: toTable(at), touch: e.pointerType === 'touch' }
    } else if (e.pointerType === 'touch') gesture.current = { kind: 'pan', at, tap: true }
    else gesture.current = { kind: 'box', start: toTable(at), keep: e.shiftKey ? on : new Set() }
  }
  function onMove(e) {
    if (!pointers.current.has(e.pointerId)) return
    const at = moveTo(e)
    pointers.current.set(e.pointerId, at)
    const g = gesture.current
    if (!g) return
    if (g.kind === 'pinch' && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const span = Math.hypot(a[0] - b[0], a[1] - b[1])
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      view.current.x += mid[0] - g.mid[0]
      view.current.y += mid[1] - g.mid[1]
      zoomAt(span / (g.span || span), ...mid)
      Object.assign(g, { span, mid })
    } else if (g.kind === 'pan') {
      view.current.x += at[0] - g.at[0]
      view.current.y += at[1] - g.at[1]
      if (Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) > 1) g.tap = false
      g.at = at
      paint()
    } else if (g.kind === 'press') {
      if (Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) < 5) return
      if (!canEdit) {
        gesture.current = { kind: 'pan', at }
        return
      }
      remember()
      lift(g.ids)
      setHeld(new Set(g.ids))
      gesture.current = { ...g, kind: 'move', from: new Map(g.ids.map((id) => [id, spotsRef.current.get(id)])), last: at[0], lean: 0 }
    } else if (g.kind === 'move') {
      const [x, y] = toTable(at)
      const [dx, dy] = [x - g.start[0], y - g.start[1]]
      put(g.ids.map((id) => ({ id, x: g.from.get(id).x + dx, y: g.from.get(id).y + dy })))
      // A held print leans into the direction it's carried.
      g.lean = clamp(g.lean * 0.8 + (at[0] - g.last) * 0.5, -7, 7)
      g.last = at[0]
      root.current.style.setProperty('--lean', `${g.lean}deg`)
    } else if (g.kind === 'size') {
      const w = clamp(g.w - toTable(at)[0] + g.from, 90, 1400)
      put([{ id: g.id, w, x: g.right - w }])
    } else if (g.kind === 'yarn') {
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-card]')
      const id = root.current.contains(under) ? Number(under.dataset.card) : null
      g.over = id && id !== g.id && shown.has(id) ? id : null
      if (Math.hypot(at[0] - g.at[0], at[1] - g.at[1]) > 5) g.moved = true
      const [x, y] = toTable(at)
      setPull((prev) => prev && { ...prev, x, y, over: g.over })
    } else if (g.kind === 'box') {
      const [x, y] = toTable(at)
      const b = { x: Math.min(x, g.start[0]), y: Math.min(y, g.start[1]), w: Math.abs(x - g.start[0]), h: Math.abs(y - g.start[1]) }
      setBox(b)
      const inside = items.filter((i) => {
        const s = spotsRef.current.get(i.id)
        return s && shown.has(i.id) && s.x < b.x + b.w && s.x + s.w > b.x && s.y < b.y + b.h && s.y + heightOf(i, s.w) > b.y
      })
      setOn(new Set([...g.keep, ...inside.map((i) => i.id)]))
      g.moved = true
    }
  }
  function onUp(e) {
    pointers.current.delete(e.pointerId)
    const g = gesture.current
    gesture.current = null
    setHeld(null)
    setBox(null)
    setPull(null)
    root.current.style.setProperty('--lean', '0deg')
    if (!g || e.type === 'pointercancel') return
    if (g.kind === 'move') commit(g.ids)
    if (g.kind === 'yarn') {
      if (g.over) join([g.id, g.over])
      else if (!g.moved) toast('Pull the yellow dot onto another reference to join them.')
    }
    if (g.kind === 'size') commit([g.id])
    if (g.kind === 'press') {
      if (g.add && g.was) setOn(new Set([...on].filter((id) => id !== g.id)))
      // A second tap on something already picked up opens it, on a phone.
      else if (g.touch && g.was && on.size === 1) onOpen(g.id)
      else if (!g.add) setOn(new Set([g.id]))
    }
    if ((g.kind === 'box' && !g.moved && !g.keep.size) || (g.kind === 'pan' && g.tap)) setOn(new Set())
  }

  const onKeyRef = useRef(null)
  onKeyRef.current = (e, id) => {
    const step = e.shiftKey ? 60 : 12
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (e.key === 'Enter') onOpen(id)
    else if (e.key === ' ') setOn((prev) => new Set(prev.has(id) ? [...prev].filter((x) => x !== id) : [...prev, id]))
    else if (by && canEdit) {
      const ids = on.has(id) ? [...on] : [id]
      if (!e.repeat) remember()
      put(ids.map((x) => ({ id: x, x: spotsRef.current.get(x).x + by[0], y: spotsRef.current.get(x).y + by[1] })))
      commit(ids)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  const onKey = useCallback((e, id) => onKeyRef.current(e, id), [])

  const keys = useRef(null)
  keys.current = (e) => {
    const t = e.target
    if (comparing || t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.tagName === 'SELECT' || t?.isContentEditable || document.querySelector('[role="dialog"]')) return
    if (e.code === 'Space' && !t?.closest?.('button, [data-card]')) {
      space.current = e.type === 'keydown'
      root.current.style.cursor = space.current ? 'grab' : ''
      e.preventDefault()
    }
    if (e.type !== 'keydown') return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      undo()
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
      e.preventDefault()
      setOn(new Set(shown))
    } else if (e.key === 'Escape') setOn(new Set())
    else if (e.key === '0' && !e.metaKey && !e.ctrlKey) glideTo(() => fit())
  }
  useEffect(() => {
    const key = (e) => keys.current(e)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])

  const relay = (list, whole) => {
    remember()
    setGlide(true)
    put(list)
    commit(list.map((s) => s.id))
    if (whole) glideTo(() => fit())
  }
  const shape = () => root.current.clientWidth / root.current.clientHeight
  const picked = [...on].map((id) => byId.get(id)).filter((i) => i && spots.has(i.id))
  const center = () => [root.current.clientWidth / 2, root.current.clientHeight / 2]
  const tool = 'h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap hover:bg-wall aria-pressed:bg-weld-soft'

  return (
    <div
      ref={root}
      className={`t-root ${glide ? 'is-gliding' : ''}`}
      data-tour="table"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={(e) => {
        const card = e.target.closest('[data-card]')
        if (card) onOpen(Number(card.dataset.card))
      }}
    >
      <div ref={layer} className="t-layer" style={{ filter: squint ? 'blur(14px)' : undefined }}>
        {yarn && <Yarn items={items.filter((i) => shown.has(i.id))} spots={spots} categories={categories} threadOf={threadOf} />}
        {items.map((item) => spots.has(item.id) && (
          <Card key={item.id} item={item} spot={spots.get(item.id)} selected={on.has(item.id)} held={Boolean(held?.has(item.id))} wanted={pull?.over === item.id} dim={!shown.has(item.id)} thread={threadOf.get(item.category_id)} canEdit={canEdit} onKey={onKey} />
        ))}
        {pull && <Pulled pull={pull} />}
        {box && <div className="t-box" style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }} />}
      </div>

      <div data-chrome className="t-bar">
        {naming ? (
          <form key="naming" onSubmit={saveName} className="sheet !rounded-full p-1 flex items-center anim-rise max-w-full">
            <label htmlFor="thread-name" className="text-sm text-mute pl-3 pr-2 whitespace-nowrap"><span className="hidden sm:inline">Joined. </span>What’s it called?</label>
            <input id="thread-name" autoFocus maxLength={60} value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setNaming(null)} placeholder="Warm colours" className="h-9 px-3 rounded-full bg-wall text-sm min-w-0 w-40" />
            <button className={`${tool} !bg-weld ml-1`}>Save</button>
          </form>
        ) : picked.length > 0 ? (
          <div key="picked" className="sheet !rounded-full p-1 flex items-center anim-rise overflow-x-auto max-w-full" style={{ scrollbarWidth: 'none' }}>
            <span className="text-sm text-mute px-3 whitespace-nowrap">{picked.length} picked</span>
            {picked.length === 1 && <button className={tool} onClick={() => onOpen(picked[0].id)}>Open</button>}
            {picked.length === 1 && canEdit && items.length > 1 && <span className="text-sm text-mute px-2 whitespace-nowrap hidden sm:inline">Pull the yellow dot onto another one to join them</span>}
            {picked.length > 1 && (
              <button className={`${tool} !bg-weld`} onClick={() => setComparing(picked.slice(0, 6))} title={picked.length > 6 ? 'Compares the first six' : undefined}>
                <Columns2 size={15} /> Side by side
              </button>
            )}
            {picked.length > 1 && canEdit && (
              <>
                <button className={tool} onClick={() => join(picked.map((i) => i.id))} title="Put them on the same thread"><Spline size={15} /> Join</button>
                <button className={tool} onClick={() => relay(lineUp(picked, spotsRef.current))}><AlignVerticalJustifyStart size={15} /> Line up</button>
                <button className={tool} onClick={() => relay(gather(picked, spotsRef.current))}><Group size={15} /> Gather</button>
              </>
            )}
            {canEdit && picked.some((i) => i.category_id) && <button className={tool} onClick={() => loosen(picked.filter((i) => i.category_id).map((i) => i.id))} title="Take it off its thread"><Scissors size={15} /> Cut loose</button>}
            <button className={tool} onClick={() => setOn(new Set())} aria-label="Let go of the selection"><X size={15} /></button>
          </div>
        ) : (
          <div key="lay" className="sheet !rounded-full p-1 flex items-center anim-rise overflow-x-auto max-w-full" style={{ scrollbarWidth: 'none' }}>
            {canEdit && (
              <>
                <span className="text-sm text-mute pl-3 pr-1 whitespace-nowrap hidden sm:inline">Lay out by</span>
                {categories.length > 0 && <button className={tool} onClick={() => relay(arrange(items, 'thread', categories, shape()), true)}><Spline size={15} /> Thread</button>}
                <button className={tool} onClick={() => relay(arrange(items, 'colour', [], shape()), true)}><Palette size={15} /> Colour</button>
                <button className={tool} onClick={() => relay(arrange(items, 'kind', [], shape()), true)}><Shapes size={15} /> Kind</button>
                <span className="w-px h-5 bg-line mx-1 shrink-0" />
              </>
            )}
            {categories.length > 0 && <button className={tool} aria-pressed={yarn} onClick={() => setYarn(!yarn)} title="Show which references share a thread"><Spline size={15} /> Yarn</button>}
            <button className={tool} aria-pressed={squint} onClick={() => setSquint(!squint)} title="Blur the detail and see the shapes and colours"><EyeOff size={15} /> Squint</button>
          </div>
        )}
      </div>

      <div data-chrome className="absolute right-3 top-3 flex flex-col sheet !rounded-full p-1 items-center">
        <button className="btn btn-quiet btn-icon !min-h-8 !w-8" onClick={() => zoomAt(1.25, ...center())} aria-label="Closer"><Plus size={16} /></button>
        <button className="text-[11px] tabular-nums text-mute py-1" onClick={() => glideTo(() => zoomAt(1 / view.current.k, ...center()))} title="Actual size" aria-label={`Zoom ${zoom}%. Press for actual size`}>{zoom}%</button>
        <button className="btn btn-quiet btn-icon !min-h-8 !w-8" onClick={() => zoomAt(0.8, ...center())} aria-label="Further away"><Minus size={16} /></button>
        <button className="btn btn-quiet btn-icon !min-h-8 !w-8" onClick={() => glideTo(() => fit())} title="See everything (0)" aria-label="See everything"><Maximize size={15} /></button>
        {canEdit && <button className="btn btn-quiet btn-icon !min-h-8 !w-8" onClick={undo} disabled={!undoable} title="Put it back (Ctrl/Cmd + Z)" aria-label="Undo the last move"><Undo2 size={15} /></button>}
      </div>

      {comparing && createPortal(<Compare items={comparing} onClose={() => setComparing(null)} />, document.body)}
    </div>
  )
}
