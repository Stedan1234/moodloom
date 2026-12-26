import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, X } from 'lucide-react'
import { Body, useFontFace } from './ItemCard'
import { itemLabel } from '../lib/util'

function Pane({ item, look, grey }) {
  const family = useFontFace(item)
  const src = item.media_type === 'image' && item.is_upload ? item.source_url : item.thumbnail_url
  return (
    <figure className="min-w-0 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 grid place-items-center transition-[filter] duration-300" style={{ filter: look }}>
        {src ? <img src={src} alt={itemLabel(item)} className="max-w-full max-h-full min-h-0 object-contain rounded-sm" /> : <div className="bg-paper rounded-lg overflow-hidden w-full max-w-sm max-h-full"><Body item={item} fontFamily={family} /></div>}
      </div>
      <figcaption className="pt-3 min-h-24">
        {item.palette?.length > 0 && <span className="flex h-3 rounded-full overflow-hidden mb-2" style={{ filter: grey ? 'grayscale(1)' : 'none' }}>{item.palette.map((c) => <span key={c.hex} style={{ background: c.hex, flexGrow: Math.max(c.pct, 4) }} title={`${c.name} ${c.hex}`} />)}</span>}
        <span className="block text-paper text-sm truncate">{itemLabel(item)}</span>
        {item.note && item.media_type !== 'quote' && <span className="block text-paper/60 text-sm line-clamp-2">{item.note}</span>}
      </figcaption>
    </figure>
  )
}

// References side by side at the same size, with the two checks people do
// anyway: take the colour away, and squint.
export default function Compare({ items, onClose }) {
  const [order, setOrder] = useState(items)
  const [grey, setGrey] = useState(false)
  const [squint, setSquint] = useState(false)
  const close = useRef(null)
  useEffect(() => {
    close.current?.focus()
    const key = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'g') setGrey((v) => !v)
      if (e.key === 's') setSquint((v) => !v)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  const look = `${grey ? 'grayscale(1)' : 'grayscale(0)'} blur(${squint ? 10 : 0}px)`
  const n = order.length
  const pill = (on) => `px-3.5 h-9 rounded-full text-sm font-medium transition-colors ${on ? 'bg-weld text-ink' : 'bg-paper/12 text-paper hover:bg-paper/25'}`
  return (
    <div className="fixed inset-0 z-50 bg-[#101714] flex flex-col p-4 sm:p-7 anim-fade" role="dialog" aria-modal="true" aria-label={`Comparing ${n} references`}>
      <div className="flex items-center gap-2 mb-5">
        <h2 className="text-paper text-[1.35rem] mr-auto">Side by side</h2>
        {n === 2 && <button className={pill(false)} onClick={() => setOrder([...order].reverse())}><ArrowLeftRight size={15} className="inline sm:mr-1.5" /><span className="hidden sm:inline">Swap</span></button>}
        <button className={pill(grey)} aria-pressed={grey} onClick={() => setGrey(!grey)} title="Take the colour away (G)">Grey</button>
        <button className={pill(squint)} aria-pressed={squint} onClick={() => setSquint(!squint)} title="See the shapes, not the detail (S)">Squint</button>
        <button ref={close} className="w-9 h-9 grid place-items-center rounded-full bg-paper/12 text-paper hover:bg-paper/25" onClick={onClose} aria-label="Close" title="Close (Esc)"><X size={18} /></button>
      </div>
      <div className={`flex-1 min-h-0 grid gap-5 sm:gap-7 auto-rows-fr ${n > 3 ? 'grid-cols-2 lg:grid-cols-3' : n === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'} ${n === 4 ? 'lg:!grid-cols-4' : ''}`}>
        {order.map((item) => <Pane key={item.id} item={item} look={look} grey={grey} />)}
      </div>
    </div>
  )
}
