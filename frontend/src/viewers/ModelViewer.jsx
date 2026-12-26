import { useEffect, useRef, useState } from 'react'
import { Maximize } from 'lucide-react'
import { Spinner } from '../ui'

const SURFACES = [
  ['finished', 'Finished'],
  ['clay', 'Clay'],
  ['wire', 'Wire'],
]

export default function ModelViewer({ url, title }) {
  const canvas = useRef(null)
  const view = useRef(null)
  const [state, setState] = useState({ status: 'loading' })
  const [surface, setSurface] = useState('finished')

  useEffect(() => {
    let gone = false
    let observer
    const el = canvas.current
    const box = el.parentElement
    ;(async () => {
      try {
        const [{ showModel }, res] = await Promise.all([import('./model'), fetch(url)])
        if (!res.ok) throw new Error('missing')
        const bytes = await res.arrayBuffer()
        if (gone) return
        const made = await showModel(el, bytes, { width: box.clientWidth, height: box.clientHeight, spin: !window.matchMedia('(prefers-reduced-motion: reduce)').matches })
        if (gone) return made.dispose()
        view.current = made
        observer = new ResizeObserver(() => made.resize(box.clientWidth, box.clientHeight))
        observer.observe(box)
        setState({ status: 'ready', facts: made.facts })
      } catch {
        if (!gone) setState({ status: 'error' })
      }
    })()
    return () => {
      gone = true
      observer?.disconnect()
      view.current?.dispose()
      view.current = null
    }
  }, [url])

  const f = state.facts
  return (
    <div className="relative w-full h-full rounded-md overflow-hidden" style={{ background: 'radial-gradient(circle at 50% 38%, #f3f4f1, #c3c9c1)' }}>
      <canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label={`${title || '3D model'}. Drag to turn it, scroll to come closer, or use the arrow keys.`}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-none outline-offset-[-3px]"
        onKeyDown={(e) => {
          const move = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]
          if (!move) return
          e.stopPropagation()
          e.nativeEvent.stopImmediatePropagation()
          e.preventDefault()
          view.current?.turn(...move)
        }}
      />
      {state.status === 'loading' && <div className="absolute inset-0 grid place-items-center"><Spinner label="Setting it on the turntable" /></div>}
      {state.status === 'error' && <p className="absolute inset-0 grid place-items-center p-8 text-center">This model couldn’t be opened here. The file is safe; use Download to open it in the app that made it.</p>}
      {state.status === 'ready' && (
        <div className="absolute left-3 right-3 bottom-3 flex flex-wrap items-center gap-2 text-sm pointer-events-none">
          <div className="flex bg-paper rounded-full p-1 shadow pointer-events-auto" role="group" aria-label="Surface">
            {SURFACES.map(([id, label]) => (
              <button key={id} aria-pressed={surface === id} className={`px-3 py-1 rounded-full ${surface === id ? 'bg-weld font-semibold' : 'text-mute hover:text-ink'}`} onClick={() => { setSurface(id); view.current?.surface(id) }}>
                {label}
              </button>
            ))}
          </div>
          <button className="w-9 h-9 grid place-items-center bg-paper rounded-full shadow pointer-events-auto" onClick={() => view.current?.frame()} title="Back to the first view" aria-label="Back to the first view"><Maximize size={15} /></button>
          <span className="text-ink/70 hidden sm:inline">{f.triangles.toLocaleString()} triangles, {f.materials} material{f.materials === 1 ? '' : 's'}</span>
        </div>
      )}
    </div>
  )
}
