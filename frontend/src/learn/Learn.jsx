import { useEffect, useRef, useState } from 'react'
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { api } from '../api'
import { linkProps, navigate, useLocation } from '../router'
import { ToTop, Wordmark } from '../ui'
import { clock, threadFor } from '../lib/util'
import times from './films.json'
import './learn.css'

// The order is the order of a project. Names are in tutorials/record.mjs too.
const FILMS = [
  ['start', 'Start a wall', 'Name it, then get everything onto it.'],
  ['threads', 'Sort it into threads', 'Say why each one is here, and what it belongs with.'],
  ['table', 'Spread it on the table', 'Move things around and hold them side by side.'],
  ['brief', 'Read the brief beside it', 'Pull the sentences that matter onto the wall.'],
  ['direction', 'Find the direction', 'See the colours and words your references share.'],
  ['sketch', 'Think with a pen', 'Draw over a reference and pin the result.'],
  ['guide', 'Make the brand guide', 'Turn what you’ve decided into pages you can present.'],
  ['share', 'Show the client', 'A link that shows what you choose and nothing else.'],
].map(([id, title, line], i) => ({ id, title, line, thread: i % 8, ...times[id] }))

const VOICED = FILMS.some((f) => f.voice)

// Sound is on until someone turns it off, and stays how they left it.
const wantsSound = () => {
  try {
    return localStorage.getItem('moodloom_sound') !== 'off'
  } catch {
    return true
  }
}

const seen = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem('moodloom_films') || '[]'))
  } catch {
    return new Set()
  }
}

export default function Learn({ id }) {
  const film = FILMS.find((f) => f.id === id) || FILMS[0]
  const at = FILMS.indexOf(film)
  const next = FILMS[at + 1]
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [watched, setWatched] = useState(seen)
  const [sound, setSound] = useState(wantsSound)
  const video = useRef(null)
  const stage = useRef(null)
  const wantsPlay = useRef(false)
  const { path } = useLocation()

  useEffect(() => {
    const before = document.title
    document.title = `${film.title}, how Moodloom works`
    return () => { document.title = before }
  }, [film])

  useEffect(() => {
    setT(0)
    setEnded(false)
    setPlaying(false)
    if (wantsPlay.current) {
      wantsPlay.current = false
      video.current?.play().catch(() => {})
    }
  }, [film.id])

  // The line and the pointer follow the film frame by frame while it runs.
  useEffect(() => {
    if (!playing) return
    let raf
    const tick = () => {
      if (video.current) setT(video.current.currentTime)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  const step = film.steps.reduce((acc, s, i) => (s.t <= t + 0.05 ? i : acc), 0)
  const toggle = () => {
    const v = video.current
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }
  const seek = (to, play) => {
    video.current.currentTime = to
    setT(to)
    setEnded(false)
    if (play) video.current.play().catch(() => {})
  }
  const watch = (f, scroll) => {
    wantsPlay.current = true
    const top = window.scrollY
    navigate(`/learn/${f.id}`, { replace: path !== '/learn' })
    if (!scroll) window.scrollTo(0, top)
  }
  const finish = () => {
    setPlaying(false)
    setEnded(true)
    const list = new Set(watched).add(film.id)
    setWatched(list)
    try {
      localStorage.setItem('moodloom_films', JSON.stringify([...list]))
    } catch { /* private window: it won't be remembered */ }
  }
  const flipSound = () => {
    setSound(!sound)
    try {
      localStorage.setItem('moodloom_sound', sound ? 'off' : 'on')
    } catch { /* private window: it won't be remembered */ }
  }
  const inApp = api.hasSession()

  return (
    <div className="learn">
      <ToTop />
      <header className="lr-top">
        <a {...linkProps('/')} aria-label="Moodloom, home"><Wordmark /></a>
        <a {...linkProps('/')} className="btn btn-primary">{inApp ? 'Your projects' : 'Start a board'}</a>
      </header>

      <main>
        <div className="lr-head">
          <h1>One project, start to finish.</h1>
          <p>Eight short films, about {Math.round(FILMS.reduce((n, f) => n + f.seconds, 0) / 60)} minutes together. {VOICED ? 'They’re recorded in Moodloom itself. Listen, or turn the sound off and read along.' : 'They’re recorded in Moodloom itself, with no sound, so watch them anywhere.'}</p>
        </div>

        <div className="lr-room">
          <section className="lr-player" ref={stage} aria-label={film.title}>
            <div className="lr-screen">
              <video
                key={film.id}
                ref={video}
                src={`/films/${film.id}.mp4`}
                poster={`/films/${film.id}.webp`}
                playsInline
                muted={!sound}
                preload="metadata"
                onClick={toggle}
                onPlay={() => { setPlaying(true); setEnded(false) }}
                onPause={() => setPlaying(false)}
                onEnded={finish}
                onTimeUpdate={(e) => setT(e.target.currentTime)}
              >
                <track kind="captions" srcLang="en" label="English" src={`/films/${film.id}.vtt`} />
              </video>
              {!playing && !ended && (
                <button className="lr-go" onClick={toggle} aria-label={`Play ${film.title}`}><Play size={30} fill="currentColor" /></button>
              )}
              {ended && (
                <div className="lr-over">
                  {next ? (
                    <button className="btn btn-weld l-start" onClick={() => watch(next)}>Next: {next.title}</button>
                  ) : (
                    <a {...linkProps('/')} className="btn btn-weld l-start">{inApp ? 'Back to your projects' : 'Start a board'}</a>
                  )}
                  <button className="lr-again" onClick={() => seek(0, true)}>Watch again</button>
                </div>
              )}
            </div>
            <div className="lr-bar">
              <button onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</button>
              <Seam film={film} t={t} onSeek={seek} />
              <span className="tabular-nums">{clock(t)} / {clock(film.seconds)}</span>
              {film.voice && (
                <button onClick={flipSound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title={sound ? 'Turn sound off' : 'Turn sound on'}>{sound ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
              )}
              <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : stage.current.requestFullscreen ? stage.current.requestFullscreen() : video.current.webkitEnterFullscreen?.())} aria-label="Full screen"><Maximize2 size={17} /></button>
            </div>
            <p className="lr-caption" key={`${film.id}-${step}`}>{film.steps[step].text}</p>
          </section>

          <ol className="lr-list" aria-label="Films">
            {FILMS.map((f, i) => (
              <li key={f.id} style={{ '--c': threadFor(f.thread) }}>
                <button onClick={() => watch(f, true)} aria-current={f === film || undefined}>
                  <span className="lr-knot" data-done={watched.has(f.id) || undefined} />
                  <span className="display">{f.title}</span>
                  <span className="lr-line">{f.line}</span>
                  <span className="lr-time tabular-nums">{clock(f.seconds)}{watched.has(f.id) && <span className="sr-only">, watched</span>}</span>
                </button>
                {f === film && (
                  <ol className="lr-steps" aria-label="In this film">
                    {f.steps.map((s, j) => (
                      <li key={s.t}><button onClick={() => seek(s.t, true)} aria-current={j === step || undefined}><span className="tabular-nums">{clock(s.t)}</span>{s.text}</button></li>
                    ))}
                  </ol>
                )}
                {i < FILMS.length - 1 && <i aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </div>

        <section className="lr-notes">
          <h2>Not in the films</h2>
          <dl>
            <div><dt>Saving from the browser</dt><dd>The extension adds a button to the toolbar and a line to the right-click menu. Either sends the page or picture you’re on to the project you choose. Pair it from Account.</dd></div>
            <div><dt>On your phone or tablet</dt><dd>Open Moodloom in its browser and add it to the home screen. On Android it then shows up when you share something from another app. On an iPhone or iPad, <a {...linkProps('/account')} className="underline">get the shortcut from Account</a> and it does the same. The camera button on a board takes a photo straight onto it.</dd></div>
            <div><dt>Films and motion</dt><dd>YouTube, Vimeo, TikTok and Instagram links play on the wall. Open a YouTube or Vimeo reference to set the second it should start at. Lottie files play and scrub.</dd></div>
            <div><dt>3D</dt><dd>Drop in a GLB and turn it. Clay takes the materials off so you can judge the form.</dd></div>
            <div><dt>Working with someone</dt><dd>Share makes an invitation link that lets one person in, to view or to edit. Each reference has its own comments.</dd></div>
            <div><dt>Asking a client</dt><dd>Switch on “Ask yes or no” for a view link and whoever opens it can mark each picture “More like this” or “Not this”, with a reason. No account needed. It shows up on your board.</dd></div>
            <div><dt>Changing your mind</dt><dd>Anything you take off the board can be put back for a few seconds. After that it’s gone, file and all.</dd></div>
            <div><dt>Asking for changes</dt><dd>Say what to change, above the guide, takes a sentence, typed or spoken. It edits the guide, tells you what it touched, and puts it back if you don’t like it. Needs AI on for the project.</dd></div>
            <div><dt>Into Figma</dt><dd>Take it to Figma, above the guide, copies the page you’re on, or downloads every page as one SVG to drag onto a canvas. The words stay words. Install the same typefaces on your computer first, or Figma will swap them.</dd></div>
            <div><dt>Taking it with you</dt><dd>The menu at the top right of a project downloads everything in it as a zip.</dd></div>
          </dl>
          {VOICED && <p className="hint mt-8">The voice in the films is a copy of Stedan’s, made with ElevenLabs.</p>}
        </section>
      </main>
    </div>
  )
}

// The scrubber is a line of running stitch, sewn as far as you've watched.
function Seam({ film, t, onSeek }) {
  const pct = Math.min(100, (t / film.seconds) * 100)
  return (
    <div className="lr-seam" style={{ '--at': `${pct}%` }}>
      <span className="lr-thread" />
      {film.steps.slice(1).map((s) => <i key={s.t} style={{ left: `${(s.t / film.seconds) * 100}%` }} data-past={s.t <= t || undefined} />)}
      <b />
      <input type="range" min="0" max={film.seconds} step="0.1" value={Math.min(t, film.seconds)} onChange={(e) => onSeek(Number(e.target.value))} aria-label="Position in the film" aria-valuetext={clock(t)} />
    </div>
  )
}
