import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../ui'
import { Body, useFontFace } from './ItemCard'

const STARTS = ['It works because ', 'We could use the ', 'But not the ']

// Goes through the references that don't say why they're here, one at a time:
// the picture, one line, Enter. Everything typed is kept as you go.
export default function SayWhy({ projectId, items, onSaved, onClose }) {
  const toast = useToast()
  const [queue] = useState(items)
  const [at, setAt] = useState(0)
  const [line, setLine] = useState('')
  const [written, setWritten] = useState(0)
  const field = useRef(null)
  const item = queue[at]
  const font = useFontFace(item || {})

  useEffect(() => {
    const before = document.activeElement
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', key)
      document.body.style.overflow = ''
      before?.focus?.()
    }
  }, [onClose])
  useEffect(() => field.current?.focus(), [at])

  const next = () => {
    setLine('')
    setAt((n) => n + 1)
  }
  async function keep(e) {
    e.preventDefault()
    const note = line.trim()
    if (!note) return next()
    const kept = item
    next()
    try {
      onSaved(await api.updateItem(projectId, kept.id, { note }))
      setWritten((n) => n + 1)
    } catch (err) {
      toast(`That line wasn’t saved. ${err.message}`, 'error')
    }
  }
  const start = (words) => {
    setLine(words)
    field.current?.focus()
  }

  return (
    <div className="fixed inset-0 z-[60] bg-spruce text-paper flex flex-col anim-fade no-print" role="dialog" aria-modal="true" aria-label="Say why">
      <div className="flex items-center justify-between gap-4 px-5 sm:px-8 pt-4">
        <p className="text-sm opacity-80" aria-live="polite">{item ? `${at + 1} of ${queue.length}` : ''}</p>
        <button className="w-10 h-10 rounded-full grid place-items-center hover:bg-paper/15" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </div>
      {item ? (
        <form onSubmit={keep} className="flex-1 min-h-0 flex flex-col items-center justify-center gap-5 px-5 pb-8 w-full max-w-2xl mx-auto">
          <div key={item.id} className="say-why pin text-ink min-h-0 overflow-hidden">
            <Body item={item} fontFamily={font} />
          </div>
          <h2 className="text-[clamp(1.6rem,4vw,2.3rem)] text-center">Why did you keep this one?</h2>
          <div className="w-full">
            <input ref={field} className="field !text-ink !text-lg !py-3" value={line} maxLength={400} onChange={(e) => setLine(e.target.value)} placeholder="One line, the way you’d say it" aria-label="Why it’s here" />
            <div className="flex flex-wrap gap-2 mt-3">
              {STARTS.map((s) => <button key={s} type="button" className="px-3 py-1.5 rounded-full border border-paper/40 text-sm hover:bg-paper/15" onClick={() => start(s)}>{s.trim()}…</button>)}
            </div>
          </div>
          <div className="flex gap-2 w-full">
            <button className="btn btn-weld flex-1" disabled={!line.trim()}>Keep it, next</button>
            <button type="button" className="btn text-paper hover:bg-paper/15" onClick={next}>Skip</button>
          </div>
        </form>
      ) : (
        <div className="flex-1 grid place-items-center text-center px-5">
          <div>
            <h2 className="text-[clamp(1.9rem,5vw,3rem)] mb-3">{written ? 'That’s the hard part done.' : 'Nothing written this time.'}</h2>
            <p className="opacity-80 mb-6">{written ? `${written} ${written === 1 ? 'reference now says' : 'references now say'} why ${written === 1 ? 'it’s' : 'they’re'} here.` : 'They’ll be here when you want them.'}</p>
            <button className="btn btn-weld" onClick={onClose} autoFocus>Back to the wall</button>
          </div>
        </div>
      )}
    </div>
  )
}
