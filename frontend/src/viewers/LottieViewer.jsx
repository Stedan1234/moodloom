import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { Spinner } from '../ui'

const GROUNDS = ['#fcfcfa', '#16201d', '#f0b90b']

export default function LottieViewer({ url, title }) {
  const box = useRef(null)
  const player = useRef(null)
  const [state, setState] = useState({ status: 'loading' })
  const [playing, setPlaying] = useState(false)
  const [frame, setFrame] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [ground, setGround] = useState(GROUNDS[0])

  useEffect(() => {
    let gone = false
    ;(async () => {
      try {
        const [{ readLottie, playLottie }, res] = await Promise.all([import('./lottie'), fetch(url)])
        if (!res.ok) throw new Error('missing')
        const doc = await readLottie(await res.arrayBuffer())
        if (gone) return
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const made = await playLottie(box.current, doc, { autoplay: !still })
        if (gone) return made.destroy()
        player.current = made
        made.addEventListener('enterFrame', (e) => setFrame(Math.round(e.currentTime)))
        setPlaying(!still)
        setState({ status: 'ready', frames: Math.max(1, Math.round(doc.op - doc.ip)), fps: doc.fr, w: doc.w, h: doc.h })
      } catch {
        if (!gone) setState({ status: 'error' })
      }
    })()
    return () => {
      gone = true
      player.current?.destroy()
      player.current = null
    }
  }, [url])

  const toggle = () => {
    playing ? player.current.pause() : player.current.play()
    setPlaying(!playing)
  }
  return (
    <div className="w-full h-full flex flex-col rounded-md overflow-hidden transition-colors" style={{ background: ground }}>
      <div className="relative flex-1 min-h-0 p-6">
        <div ref={box} className="w-full h-full" role="img" aria-label={title || 'Animation'} />
        {state.status === 'loading' && <div className="absolute inset-0 grid place-items-center"><Spinner label="Threading the film" /></div>}
        {state.status === 'error' && <p className="absolute inset-0 grid place-items-center p-8 text-center">This animation couldn’t be opened here. The file is safe; use Download to get it back.</p>}
      </div>
      {state.status === 'ready' && (
        <div className="bg-paper flex items-center gap-3 px-3 py-2 text-sm">
          <button className="w-9 h-9 rounded-full bg-weld grid place-items-center shrink-0" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" className="ml-0.5" />}</button>
          <input
            type="range" className="ml-range flex-1 min-w-0" min="0" max={state.frames - 1} value={Math.min(frame, state.frames - 1)} aria-label="Frame"
            onKeyDown={(e) => e.nativeEvent.stopImmediatePropagation()}
            onChange={(e) => { player.current.goToAndStop(Number(e.target.value), true); setFrame(Number(e.target.value)); setPlaying(false) }}
          />
          <span className="tabular-nums text-mute w-32 whitespace-nowrap text-right hidden sm:inline">{frame} / {state.frames}, {Math.round(state.fps)} fps</span>
          <button className="btn btn-quiet btn-sm tabular-nums" onClick={() => { const next = speed === 1 ? 0.25 : speed === 0.25 ? 2 : 1; setSpeed(next); player.current.setSpeed(next) }} aria-label={`Speed, now ${speed}`} title="Speed">{speed === 0.25 ? '¼' : speed}×</button>
          {GROUNDS.map((g) => (
            <button key={g} className="w-5 h-5 rounded-full border border-line shrink-0" style={{ background: g, outline: g === ground ? '2px solid #17332d' : 'none', outlineOffset: 2 }} onClick={() => setGround(g)} aria-label={`Background ${g}`} aria-pressed={g === ground} />
          ))}
        </div>
      )}
    </div>
  )
}
