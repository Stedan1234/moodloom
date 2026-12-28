import './guide.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Copy, Maximize2, Printer, X } from 'lucide-react'
import { useFontFace } from '../project/ItemCard'
import { copyText } from '../lib/util'
import { guideAsSvg, isHex, themeFor } from './color'
import { buildPages } from './pages'
import { PagesAsSvg } from './figma'
import { GuideContext } from './parts'

const NONE = { media_type: 'none' }
const FALLBACK = '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif'

// Up to four typefaces, a fixed number so the hooks behind them stay in order.
function useFonts(kit, itemsById) {
  const list = kit.typography || []
  const item = (i) => (list[i]?.itemId ? itemsById.get(list[i].itemId) : null) || NONE
  const loaded = [useFontFace(item(0)), useFontFace(item(1)), useFontFace(item(2)), useFontFace(item(3))]
  return useMemo(() => {
    const of = (entry) => {
      const i = list.indexOf(entry)
      if (loaded[i]) return { css: `"${loaded[i]}", ${FALLBACK}`, loaded: true }
      return { css: entry?.family ? `"${entry.family.replace(/["\\]/g, '')}", ${FALLBACK}` : FALLBACK, loaded: false }
    }
    const byRole = (role) => list.find((t) => t.role === role)
    const display = byRole('display') || list[0]
    const body = byRole('body') || (display && byRole('accent')) || null
    return { of, display: display ? of(display).css : '"Bricolage Grotesque Variable", ' + FALLBACK, body: body ? of(body).css : FALLBACK }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kit.typography, ...loaded])
}

export function useGuidePages(kit, itemsById, fallbackName) {
  const fonts = useFonts(kit, itemsById)
  return useMemo(() => {
    const name = kit.name || fallbackName || 'Untitled brand'
    const line = kit.applications?.line || kit.tagline || kit.voice?.weSay?.[0] || name
    const body = kit.story || kit.voice?.summary || kit.audience || `${name}. Use this space to see how a paragraph sits: a few sentences set in the text face, at the size people will read them.`
    const context = { kit, name, line, body, fonts, theme: themeFor(kit), itemsById }
    return { context, ...buildPages(kit, itemsById) }
  }, [kit, itemsById, fallbackName, fonts])
}

export function Sheet({ page, number, context, onGo, animate = false }) {
  const { theme, fonts, name, kit } = context
  const ref = useRef(null)
  const [seen, setSeen] = useState(!animate)
  useEffect(() => {
    if (!animate || seen) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { threshold: 0.2 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [animate, seen])
  const vars = { '--g-paper': theme.paper, '--g-ink': theme.ink, '--g-lead': theme.lead, '--g-accent': theme.accent, '--g-soft': theme.soft, '--g-line': theme.line, '--g-mute': theme.mute, '--g-body': fonts.body, '--g-display': fonts.display }
  const lead = page.tone === 'lead' ? { background: theme.lead, color: theme.on(theme.lead), '--g-mute': theme.on(theme.lead), '--g-line': theme.on(theme.lead) } : null
  return (
    <div className="g-sheet" ref={ref} data-page={number} data-part={page.part}>
      <section className={`gp gs-${kit.style || 'gridded'} ${page.full ? 'gp-full' : ''} ${page.cover ? 'gp-cover' : ''} ${page.bare ? 'gp-bare' : ''} ${page.art ? 'gp-art' : ''} ${seen ? 'is-in' : 'is-waiting'}`} style={{ ...vars, ...lead }} aria-label={page.title}>
        {!page.cover && (
          <header>
            <h3 style={{ fontFamily: fonts.display }}>{page.title}</h3>
            {page.lede && <p>{page.lede}</p>}
          </header>
        )}
        <div className="gp-body"><GuideContext.Provider value={context}>{page.render({ onGo })}</GuideContext.Provider></div>
        {!page.cover && (
          <footer>
            <span>{name}</span>
            <span>{page.index ? `${page.index}. ` : ''}{page.section || ''}</span>
            <span>{number}</span>
          </footer>
        )}
      </section>
    </div>
  )
}

// The whole guide as a scroll of pages, with a contents rail beside it.
export default function Guide({ kit, itemsById, fallbackName, rail = true, tools = true }) {
  const { pages, sections, context, count } = useGuidePages(kit, itemsById, fallbackName)
  const [presenting, setPresenting] = useState(null)
  const [here, setHere] = useState(0)
  const root = useRef(null)
  const goTo = useCallback((i) => root.current?.querySelector(`[data-page="${i + 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), [])

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setHere(Number(e.target.dataset.page) - 1)),
      { rootMargin: '-40% 0px -55% 0px' }
    )
    root.current?.querySelectorAll('[data-page]').forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [pages.length])

  // The mockups are printed in the browser; a PDF has to wait for the last.
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    const until = Date.now() + 30000
    while (root.current?.querySelector('[data-press="busy"]') && Date.now() < until) await new Promise((r) => setTimeout(r, 150))
    await Promise.all([...(root.current?.querySelectorAll('.g-shot') || [])].map((img) => img.decode().catch(() => {})))
    setSaving(false)
    window.print()
  }

  const current = sections.reduce((acc, s, i) => (here >= s.at ? i : acc), -1)
  return (
    <div className="guide" ref={root}>
      {tools && (
        <div className="g-tools no-print">
          <span>{count}</span>
          <ToFigma kit={kit} pages={pages} context={context} here={here} />
          <button className="btn btn-plain btn-sm" onClick={() => setPresenting(here)}><Maximize2 size={14} /> Present</button>
          <button className="btn btn-plain btn-sm" onClick={save} disabled={saving} title="Choose “Save as PDF” in the print window"><Printer size={14} /> {saving ? 'Getting ready' : 'Save as PDF'}</button>
        </div>
      )}
      <div className={rail ? 'g-with-rail' : ''}>
        {rail && (
          <nav className="g-rail no-print" aria-label="Guide sections">
            <button onClick={() => goTo(0)} aria-current={current < 0 || undefined}>Cover</button>
            {sections.map((s, i) => <button key={s.name} onClick={() => goTo(s.at)} aria-current={current === i || undefined}>{s.name}</button>)}
          </nav>
        )}
        <div className="g-pages">{pages.map((p, i) => <Sheet key={`${i}-${p.title}`} page={p} number={i + 1} context={context} onGo={goTo} animate />)}</div>
      </div>
      {presenting !== null && <Present pages={pages} context={context} start={presenting} onClose={() => setPresenting(null)} />}
      <style>{'@media print { @page { size: 1280px 720px; margin: 0 } }'}</style>
    </div>
  )
}

// Three ways to carry the guide into a drawing program.
function ToFigma({ kit, pages, context, here }) {
  const [open, setOpen] = useState(false)
  const [job, setJob] = useState(null)
  const [said, setSaid] = useState('')
  const box = useRef(null)
  const settle = useRef(null)
  useEffect(() => {
    if (!open) return
    const away = (e) => (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', away)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', away)
    }
  }, [open])
  function tell(words) {
    setSaid(words)
    setTimeout(() => setSaid(''), 3200)
  }
  function draw(kind) {
    setOpen(false)
    const list = kind === 'page' ? [here] : pages.map((_, i) => i)
    const svg = new Promise((resolve, reject) => { settle.current = { resolve, reject } })
    setJob({ kind, pages: list.map((i) => pages[i]), numbers: list.map((i) => i + 1) })
    if (kind === 'page') {
      // The clipboard has to be claimed while the click is still fresh, so it
      // is given a promise of the drawing instead of the drawing.
      const later = window.ClipboardItem && navigator.clipboard?.write
        ? navigator.clipboard.write([new ClipboardItem({ 'text/plain': svg.then((t) => new Blob([t], { type: 'text/plain' })) })]).then(() => true, () => svg.then(copyText))
        : svg.then(copyText)
      later.then((ok) => tell(ok ? 'Now paste it in Figma' : 'Your browser wouldn’t copy it. Try the file.'), () => tell('That page couldn’t be drawn'))
    } else {
      svg.then((text) => {
        const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
        const a = document.createElement('a')
        a.href = url
        a.download = `${(context.name || 'brand').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand'}-guide.svg`
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 60000)
        tell('Drag the file into Figma')
      }, () => tell('The guide couldn’t be drawn'))
    }
  }
  const done = (how) => (value) => {
    settle.current?.[how](value)
    setJob(null)
  }
  return (
    <div className="g-send" ref={box}>
      <button className="btn btn-plain btn-sm" aria-expanded={open} onClick={() => setOpen(!open)} disabled={Boolean(job)}>
        <Copy size={14} /> <span aria-live="polite">{job ? (job.kind === 'page' ? 'Drawing the page…' : `Drawing ${job.pages.length} pages…`) : said || 'Take it to Figma'}</span>
      </button>
      {open && (
        <div className="g-send-menu">
          <button onClick={() => draw('page')}><b>Copy this page</b><span>{pages[here]?.title}. Paste it in Figma or Illustrator: the words stay words.</span></button>
          <button onClick={() => draw('all')}><b>Download every page</b><span>One SVG with all {pages.length} pages. Drag it onto a Figma canvas.</span></button>
          {(kit.colors?.some((c) => isHex(c.hex))) && <button onClick={async () => { setOpen(false); tell((await copyText(guideAsSvg(kit))) ? 'Now paste it in Figma' : 'Your browser wouldn’t copy it') }}><b>Copy colours and type</b><span>Swatches with their names and codes, and the typeface names.</span></button>}
        </div>
      )}
      {job && createPortal(<PagesAsSvg pages={job.pages} numbers={job.numbers} context={context} onDone={done('resolve')} onFail={done('reject')} />, document.body)}
    </div>
  )
}

// One page at a time, full screen, for the meeting.
function Present({ pages, context, start, onClose }) {
  const [{ i, dir }, setAt] = useState({ i: start, dir: 1 })
  const ref = useRef(null)
  const touch = useRef(null)
  const go = useCallback((to) => setAt((s) => { const i = Math.max(0, Math.min(pages.length - 1, to(s.i))); return { i, dir: i >= s.i ? 1 : -1 } }), [pages.length])
  useEffect(() => {
    const el = ref.current
    el.requestFullscreen?.().catch(() => {})
    el.focus()
    const onKey = (e) => {
      if (e.target.isContentEditable && e.key !== 'Escape') return
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go((n) => n + 1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go((n) => n - 1)
      else if (e.key === 'Home') go(() => 0)
      else if (e.key === 'End') go(() => pages.length - 1)
      else if (e.key === 'Escape') return onClose()
      else return
      e.preventDefault()
    }
    const onFull = () => !document.fullscreenElement && onClose()
    document.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFull)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFull)
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [go, onClose, pages.length])
  return (
    <div
      ref={ref}
      className="g-present no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Presenting the brand guide"
      tabIndex={-1}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - (touch.current ?? 0)
        if (Math.abs(d) > 60) go((n) => n + (d < 0 ? 1 : -1))
      }}
    >
      <div key={i} className="g-stage" data-dir={dir}><Sheet page={pages[i]} number={i + 1} context={context} onGo={(n) => go(() => n)} /></div>
      <div className="g-present-bar">
        <button onClick={() => go((n) => n - 1)} disabled={i === 0} aria-label="Previous page"><ChevronLeft size={18} /></button>
        <span>{i + 1} / {pages.length}</span>
        <button onClick={() => go((n) => n + 1)} disabled={i === pages.length - 1} aria-label="Next page"><ChevronRight size={18} /></button>
        <button onClick={onClose} aria-label="Stop presenting"><X size={17} /></button>
      </div>
      <span className="g-progress" style={{ transform: `scaleX(${(i + 1) / pages.length})` }} />
    </div>
  )
}
