import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Mic, Square, Undo2, WandSparkles, X } from 'lucide-react'
import { api } from '../api'
import { navigate } from '../router'

// Change the guide by asking for it, out loud or typed. The model answers with
// changes to the guide's own fields; they're applied here, listed, and can be
// put back with one press. Every control in the form still does what it did.

const NAMES = {
  name: 'Name', tagline: 'Line', story: 'Story', audience: 'Audience', contact: 'Contact', version: 'Version', values: 'Values', voice: 'Voice', colors: 'Colours',
  typography: 'Typefaces', typeScale: 'Type sizes', layout: 'Layout', logoRules: 'Logo rules', imagery: 'Pictures', patterns: 'Pattern', rules: 'Rules', applications: 'In use', style: 'Look',
}
const PART_OF = { name: 'brand', tagline: 'brand', story: 'brand', audience: 'brand', values: 'brand', voice: 'voice', colors: 'colour', typography: 'type', typeScale: 'type', layout: 'layout', logoRules: 'logo', imagery: 'imagery', patterns: 'imagery', rules: 'rules', applications: 'use', style: 'cover', contact: 'cover', version: 'cover' }
const IDEAS = ['Make the voice warmer and less formal', 'Swap the accent colour for a deep red', 'Shorten the story to two sentences', 'Make the pages louder', 'Add a rule about photos of people']

const Speech = typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition
const HEARD = {
  'not-allowed': 'The microphone is blocked for this site. Allow it from the icon by the address bar, or type instead.',
  'service-not-allowed': 'This browser won’t listen here. Type it instead.',
  'audio-capture': 'No microphone was found. Type it instead.',
  network: 'Your browser couldn’t reach its speech service. Type it instead.',
  'no-speech': 'I didn’t hear anything. Press and try again.',
}

// Listens with the browser's own speech recognition; the words land in the box
// so they can be fixed before anything is sent.
function useDictation(onWords, onProblem) {
  const [on, setOn] = useState(false)
  const rec = useRef(null)
  const call = useRef({})
  useEffect(() => {
    call.current = { onWords, onProblem }
  })
  useEffect(() => () => rec.current?.abort(), [])
  function start(before) {
    const r = new Speech()
    r.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-GB'
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => call.current.onWords([before.trim(), [...e.results].map((x) => x[0].transcript.trim()).join(' ')].filter(Boolean).join(' '))
    r.onerror = (e) => e.error !== 'aborted' && call.current.onProblem(HEARD[e.error] || 'That didn’t work. Type it instead.')
    r.onend = () => setOn(false)
    rec.current = r
    try {
      r.start()
      setOn(true)
    } catch {
      setOn(false)
    }
  }
  return { on, start, stop: () => rec.current?.stop() }
}

export default function Assistant({ project, projectId, current, onApply, onShow, onClose }) {
  const [status, setStatus] = useState(null)
  const [words, setWords] = useState('')
  const [log, setLog] = useState([]) // { ask, reply, parts, before, after, undone, error }
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const box = useRef(null)
  const end = useRef(null)
  const mic = useDictation((t) => setWords(t.slice(0, 1500)), setProblem)

  useEffect(() => {
    api.aiStatus(projectId).then(setStatus).catch(() => setStatus({ directionNotes: {} }))
  }, [projectId])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [log, busy])
  const ready = status?.directionNotes?.available && status.aiEnabled
  useEffect(() => {
    if (ready) box.current?.focus()
  }, [ready])

  async function send(text = words) {
    const ask = text.trim()
    if (ask.length < 2 || busy) return
    mic.stop()
    setBusy(true)
    setProblem(null)
    setWords('')
    try {
      const { reply, changes } = await api.editBrand(projectId, current(), ask, log.filter((l) => !l.undone && !l.error).slice(-3).map((l) => `${l.ask} → ${l.reply}`.slice(0, 400)))
      const parts = Object.keys(changes)
      const before = parts.length ? onApply(changes) : null
      setLog((l) => [...l, { ask, reply, parts, before }])
      if (parts.length) onShow(PART_OF[parts[0]])
    } catch (err) {
      setLog((l) => [...l, { ask, reply: err.message, parts: [], error: true }])
      setWords(ask)
    } finally {
      setBusy(false)
    }
  }
  function undo(i) {
    onApply(log[i].before)
    setLog((l) => l.map((x, j) => (j === i ? { ...x, undone: true } : x)))
  }
  // Only the latest change can be put back, then the one before it: undoing out
  // of order would bring back things changed since.
  const last = log.findLastIndex((l) => l.before && !l.undone)

  return (
    <section className="asst no-print" aria-label="Change the guide by asking">
      <header>
        <WandSparkles size={16} />
        <h3>Say what to change</h3>
        <button className="btn btn-quiet btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </header>
      {!status ? null : !ready ? (
        <div className="p-4 space-y-3">
          <p>Tell it “make this friendlier” or “the yellow’s too loud”, and it changes the guide for you.</p>
          {status.directionNotes?.available ? (
            <>
              <p className="hint">AI is off for this project. When it’s on, your brief and the guide’s text go to Anthropic each time you ask for something. {project.role === 'owner' ? '' : 'Only the owner can switch it on.'}</p>
              {project.role === 'owner' && <button className="btn btn-primary btn-sm" onClick={() => navigate(`/p/${projectId}/direction`)}>Switch it on under Direction</button>}
            </>
          ) : (
            <p className="hint">This server has no AI key yet, so for now the form on the left is the way to change things.</p>
          )}
        </div>
      ) : (
        <>
          <div className="asst-log" aria-live="polite">
            {log.length === 0 && (
              <div className="space-y-2">
                <p className="hint">Talk to it like you’d talk to a designer. It changes the guide, you can undo it, and the form still works the way it did.</p>
                <div className="flex flex-wrap gap-1.5">{IDEAS.map((t) => <button key={t} className="chip text-left" onClick={() => { setWords(t); box.current?.focus() }}>{t}</button>)}</div>
              </div>
            )}
            {log.map((l, i) => (
              <div key={i} className="space-y-1.5">
                <p className="asst-ask">{l.ask}</p>
                <div className={l.error ? 'text-madder' : l.undone ? 'text-mute line-through' : ''}>{l.reply}</div>
                {l.parts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-sm">
                    {!l.undone && l.parts.map((k) => <button key={k} className="chip" onClick={() => onShow(PART_OF[k])}>{NAMES[k]}</button>)}
                    {i === last && <button className="btn btn-quiet btn-sm" onClick={() => undo(i)}><Undo2 size={14} /> Put it back</button>}
                    {l.undone && <span className="text-mute">Put back</span>}
                  </div>
                )}
              </div>
            ))}
            {busy && <p className="asst-busy"><i /><i /><i /><span className="sr-only">Working on it</span></p>}
            <span ref={end} />
          </div>
          {problem && <p className="px-4 pb-2 text-sm text-madder">{problem}</p>}
          <form onSubmit={(e) => { e.preventDefault(); send() }}>
            <textarea
              ref={box}
              value={words}
              rows={2}
              maxLength={1500}
              placeholder={mic.on ? 'Listening…' : Speech ? 'Type it, or press the microphone' : 'What should change?'}
              aria-label="What should change?"
              onChange={(e) => setWords(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            {Speech && (
              <button type="button" className={`asst-mic ${mic.on ? 'is-on' : ''}`} onClick={() => { setProblem(null); if (mic.on) mic.stop(); else mic.start(words) }} aria-pressed={mic.on} aria-label={mic.on ? 'Stop listening' : 'Speak'} title={mic.on ? 'Stop listening' : 'Speak. Your browser turns it into words, sometimes using its maker’s service.'}>
                {mic.on ? <Square size={14} fill="currentColor" /> : <Mic size={17} />}
              </button>
            )}
            <button className="asst-go" disabled={busy || words.trim().length < 2} aria-label="Change it"><ArrowUp size={18} /></button>
          </form>
        </>
      )}
    </section>
  )
}
