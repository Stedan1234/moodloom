import './landing.css'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { linkProps, navigate } from '../router'
import { ErrorNote, ToTop, Wordmark } from '../ui'

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))

function hasWebgl() {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2'))
  } catch {
    return false
  }
}

// ── the scroll story ───────────────────────────────────────────────────
// One canvas stays put while four chapters scroll past it. Without WebGL, or
// for anyone who has asked for less motion, each chapter is a still picture
// with its words beside it.
function Story({ hero }) {
  const [still] = useState(() => calm() || !hasWebgl())
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const root = useRef(null)
  const canvas = useRef(null)
  const flat = still || failed

  useEffect(() => {
    if (flat) return
    let loom
    let gone = false
    const read = () => {
      if (!root.current) return // one last scroll on the way out
      const box = root.current.getBoundingClientRect()
      const v = clamp(-box.top / window.innerHeight, 0, 4)
      if (loom) loom.chapter = v
      root.current.style.setProperty('--dark', clamp((v - 2.35) / 0.4))
      root.current.querySelectorAll('[data-chapter]').forEach((el) => {
        const b = el.getBoundingClientRect()
        const mid = (b.top + b.height / 2) / window.innerHeight - 0.5
        el.firstElementChild.style.transform = `translateY(${mid * 60}px)`
        // On a phone the words sit under the picture, so they go before they reach it.
        // On a short screen the first words start close to it: they stay until the page moves.
        el.firstElementChild.style.opacity = window.innerWidth < 860 ? Math.max(clamp((el.firstElementChild.getBoundingClientRect().top / window.innerHeight - 0.27) / 0.12), clamp(1 - v / 0.12)) : clamp(1.9 - Math.abs(mid) * 3.1)
      })
      return v
    }
    const move = (e) => e.pointerType === 'mouse' && loom?.point(e.clientX, e.clientY)
    const size = () => loom?.resize()
    let near = true
    const awake = () => loom?.play(near && !document.hidden)
    const io = new IntersectionObserver(([e]) => { near = e.isIntersecting; awake() })
    read()
    import('./loom')
      .then(({ default: createLoom }) => {
        if (gone) return
        loom = createLoom(canvas.current, { onReady: () => !gone && setReady(true) })
        loom.jump(read())
        if (new URLSearchParams(window.location.search).has('still')) window.__loom = loom
        io.observe(canvas.current)
        window.addEventListener('pointermove', move, { passive: true })
        window.addEventListener('resize', size)
        document.addEventListener('visibilitychange', awake)
      })
      .catch(() => setFailed(true))
    window.addEventListener('scroll', read, { passive: true })
    return () => {
      gone = true
      io.disconnect()
      window.removeEventListener('scroll', read)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('resize', size)
      document.removeEventListener('visibilitychange', awake)
      loom?.dispose()
    }
  }, [flat])

  const chapters = [
    <div key="0" className="l-hero">{hero}</div>,
    <div key="1">
      <h2>It’s never in one place, is it?</h2>
      <p>A screenshot at midnight. A sign you photographed from the bus. A PDF from the first call. Then you sit down to start, and half of it’s in a folder called “refs new”. The other half’s in a group chat.</p>
    </div>,
    <div key="2">
      <h2>So put it all on one wall.</h2>
      <p>Save from the browser, paste, drop, or send it from your phone. It goes to the project it’s for. Add one line on why you kept it, and future you will be grateful.</p>
    </div>,
    <div key="3">
      <h2>Now step back and look.</h2>
      <p>You’ve got a taste, even when it doesn’t feel like it. Moodloom reads the colours in everything you saved and shows you the few you keep going back to.</p>
      <ul className="l-shades">
        {[['#cbc8bb', 'pale grey'], ['#324651', 'navy'], ['#523f32', 'brown'], ['#a55334', 'rust']].map(([hex, name]) => <li key={hex}><i style={{ background: hex }} />{name}</li>)}
      </ul>
    </div>,
  ]
  return (
    <section ref={root} className={`l-story ${flat ? 'is-flat' : ''}`}>
      {!flat && <div className="l-stage" aria-hidden="true"><canvas ref={canvas} className={ready ? 'is-on' : ''} /></div>}
      {chapters.map((c, i) => (
        <div key={i} data-chapter={i} className="l-chapter">
          {c}
          {flat && <img src={`/landing/still-${i}.webp`} alt="" width="1200" height="900" loading={i ? 'lazy' : 'eager'} />}
        </div>
      ))}
    </section>
  )
}

// ── the guide, pulled sideways ─────────────────────────────────────────
const PAGES = [
  ['g1', 'Cover', 1.15, 0], ['g10', 'Logo, section opener', 0.62, 12], ['g13', 'Clear space and smallest size', 0.9, -8], ['g14', 'What not to do to the logo', 0.72, 10],
  ['g16', 'Palette with print values', 1.1, -4], ['g18', 'Which colours can sit on which', 0.7, 12], ['g20', 'Headline typeface', 0.95, -8], ['g23', 'Grid for page, poster and phone', 0.66, 11],
  ['g30', 'Website and phone', 1.1, -3], ['g33', 'Packaging', 0.8, 9], ['g32', 'Posters', 0.95, -8], ['g34', 'Shopfront', 0.85, 6],
]
function GuideRun() {
  const root = useRef(null)
  const track = useRef(null)
  const head = useRef(null)
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 860px)')
    const pages = [...track.current.children]
    const read = () => {
      if (!root.current) return
      if (!wide.matches || calm()) {
        track.current.style.transform = ''
        head.current.style.opacity = ''
        root.current.style.height = ''
        return
      }
      const run = track.current.scrollWidth - window.innerWidth
      root.current.style.height = `${run + window.innerHeight}px`
      const p = clamp(-root.current.getBoundingClientRect().top / Math.max(1, run))
      track.current.style.transform = `translate3d(${-p * run}px,0,0)`
      head.current.style.opacity = clamp(1 - p * 9)
      pages.forEach((el, i) => {
        const b = el.getBoundingClientRect()
        const at = (b.left + b.width / 2) / window.innerWidth - 0.5
        // Smaller pages hang further back, so they move a little slower.
        if (Math.abs(at) < 1.4) el.firstElementChild.style.transform = `translate3d(${at * (1.2 - (PAGES[i]?.[2] || 1)) * 130}px,0,0)`
      })
    }
    read()
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    return () => {
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [])
  return (
    <section ref={root} className="l-run">
      <div className="l-run-in">
        <div className="l-run-head" ref={head}>
          <h2>Then turn it into a brand guide.</h2>
          <p>This one came to thirty-seven pages, set in the project’s own typefaces and colours. For a café or a small shop, use it as it is. For something bigger, it’s your building block: the thinking’s done, and you or your designer draw the final one.</p>
        </div>
        <div className="l-track" ref={track} tabIndex={0} aria-label="Pages from a finished brand guide">
          {PAGES.map(([src, alt, scale, dy]) => (
            <figure key={src} style={{ '--s': scale, '--dy': `${dy}vh` }}>
              <div><img src={`/landing/${src}.webp`} alt={alt} loading="lazy" width="1100" height="619" /></div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── what a wall can hold ───────────────────────────────────────────────
const HOLDS = [
  ['Pictures', 'Colours read, similar ones found'],
  ['Typefaces', 'Shown set, not as a file name'],
  ['PDFs', 'Readable on the board'],
  ['Films', 'With the second you meant'],
  ['3D and motion', 'Turn it, play it'],
  ['Pages from the web', 'One press from the browser'],
  ['Things people said', 'As quotes, with who said them'],
]
function Holds() {
  return (
    <section className="l-holds">
      <h2>What goes on the wall</h2>
      <ul>
        {HOLDS.map(([what, how], i) => (
          <li key={what} style={{ '--c': ['#d9a300', '#c4472e', '#2f5fa8', '#5e8b3a', '#b5578a', '#d9793a', '#6a5aa0'][i] }}>
            <span className="display">{what}</span>
            <svg viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 12 C40 0 60 24 100 12 S160 0 200 12 S260 24 300 12 S360 0 400 12" pathLength="1" /></svg>
            <p>{how}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ── the questions people ask before they bother ────────────────────────
const ASKS = [
  ['Do I need this if I’ve got Figma?', 'Maybe not. If a project is ten pictures and you’ll finish it this week, a Figma page is fine. This is for when references come from everywhere, the job runs for weeks, and someone will ask you why.'],
  ['How does it make me quicker?', 'You save things as you find them, so there’s no hunting later. It reads the colours for you, finds the words that keep coming up, and fills a first draft of the guide from what’s already on the wall.'],
  ['Isn’t this Pinterest?', 'Pinterest is for finding. This is for deciding. Your pictures sit beside the client’s PDF, the brief and your notes, and nobody else’s pins or ads get in.'],
  ['How does my work get into Figma?', 'Copy a page of the guide and paste it, or download every page as one file and drag it in. The words stay words and the shapes stay shapes, so you can edit them. There’s no live link between the two yet: change something here and you’d send it again.'],
  ['I’m not a designer. Is this for me?', 'Yes. If you’re starting a business or launching something, it’s a way to work out how it should look and sound before you spend money on it. The guide asks plain questions and you can fill it a bit at a time.'],
  ['Can I use it for my personal brand?', 'Yes. The project is you. Save the people, posts, colours and photos that feel like where you want to go, and write why for each. You end up with a guide to how you look and sound, so your posts, your bio and your flyers all feel like the same person. It won’t post for you.'],
  ['Does it replace hiring a designer?', 'No. It gets you to the conversation sooner. You can make a decent guide for something small by yourself. When you do hire someone, the guide is a brief they can work from.'],
  ['How do I get things in?', 'Paste a link or a screenshot, drop in files, take a photo with your phone, or press the button in the browser extension.'],
  ['Can my client see it?', 'If you send them a link. You choose what’s on it, they don’t need an account, and you can turn it off. They can mark pictures “More like this” or “Not this”.'],
  ['Is the guide good enough to send?', 'For a small client, yes. It covers logo, colour, type, voice and how it looks on real things. For a big brand it’s where you start, not where you stop.'],
  ['Does AI look at my work?', 'Not unless you turn it on for that project. Reading colours and sorting pictures happens on our own server. If you do turn it on, your brief, your notes and some of the pictures go to Anthropic, to draft a note, write some guide text, or make a change you asked for.'],
  ['Can I leave?', 'Yes, and take it with you. Every project downloads as a zip that makes sense without Moodloom.'],
]
function Asks() {
  return (
    <section className="l-asks">
      <h2>Do I really need this?</h2>
      <div>
        {ASKS.map(([q, a]) => (
          <details key={q} name="asks">
            <summary>{q}<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg></summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function BigMark() {
  const ref = useRef(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.45 })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return (
    <svg ref={ref} viewBox="0 0 32 32" className={`l-mark ${on ? 'is-on' : ''}`} aria-hidden="true" fill="none" strokeWidth="4.2" strokeLinecap="round">
      <g stroke="#fcfcfa" className="l-warp"><path pathLength="1" d="M8 4v24" /><path pathLength="1" d="M16 4v24" /><path pathLength="1" d="M24 4v24" /></g>
      <path pathLength="1" className="l-weft" d="M2 16C6 6 10 6 16 16s10 10 14 0" stroke="#f0b90b" />
      <path className="l-over" stroke="#fcfcfa" d="M16 4v24" />
    </svg>
  )
}

export default function Landing({ onSession, next, inside = false }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function start() {
    setBusy(true)
    setError(null)
    try {
      await api.start()
      onSession()
      window.scrollTo(0, 0)
      if (next) navigate(next, { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  const onward = next && next !== '/' ? `?next=${encodeURIComponent(next)}` : ''
  const startButton = inside ? <a {...linkProps('/')} className="btn btn-weld l-start">Go to your walls</a> : <button className="btn btn-weld l-start" onClick={start} disabled={busy}>{busy ? 'Setting up…' : 'Start a board'}</button>

  return (
    <div className="landing">
      <header className="l-top">
        <Wordmark />
        <nav>
          <a {...linkProps('/learn')} className="btn btn-quiet l-how">How it works</a>
          {inside ? (
            <a {...linkProps('/')} className="btn btn-primary">Your walls</a>
          ) : (
            <>
              <a {...linkProps(`/login${onward}`)} className="btn btn-quiet">Log in</a>
              <a {...linkProps(`/signup${onward}`)} className="btn btn-primary">Sign up</a>
            </>
          )}
        </nav>
      </header>
      <main>
        <Story
          hero={
            <>
              <h1>You saved it for a reason. Keep the reason.</h1>
              <p>You know that picture you saved three weeks ago and can’t remember why? Moodloom keeps your ideas, and what you were thinking, on one wall. Then it helps you turn them into a brand guide, whether you’re a designer or you’re starting something and need one.</p>
              <div className="l-act">
                {startButton}
                {!inside && <span className="hint">Opens straight away, no account needed. <a {...linkProps(`/signup${onward}`)} className="underline">Sign up</a> to keep your work and open it anywhere.</span>}
              </div>
              <ErrorNote>{error}</ErrorNote>
            </>
          }
        />
        <GuideRun />
        <Holds />
        <section className="l-word">
          <h2>Starting something? You don’t have to be a designer.</h2>
          <div>
            <p>A bakery, an app, an event, your own name. You know what you like, you may not know how to say it. Collect what feels right, say why in your own words, and Moodloom helps you turn it into colours, type and a voice.</p>
            <p>If you can pay for a designer later, send them the link. They get your taste, your brief and your reasons on day one, so nobody’s guessing and less of your money goes on finding out what you meant.</p>
          </div>
        </section>
        <section className="l-word">
          <h2>Already a designer? You still are.</h2>
          <div>
            <p>The designing stays in Figma, Illustrator, Blender, on paper. Moodloom is for the bit before and around it: what you collected, why, and what you decided. So when a client asks “why this blue?”, you’ve got the answer.</p>
            <p>There’s AI if you want a hand. Ask for a second read of your references, or say “make this friendlier” and it changes the guide. It never makes images, it’s off until you switch it on for a project, and anything it drafts is marked until you’ve checked it.</p>
          </div>
        </section>
        <section className="l-why">
          <h2>I made this because I couldn’t start.</h2>
          <div>
            <p>I save everything. Pinterest, YouTube, Instagram, another tab, and another tab. Then I’d sit down to design and my ideas were spread across all of them. It got so messy, I didn’t even want to open the laptop.</p>
            <p>So I built the place I needed. One wall for each project, with the reason next to every picture. If you’ve got too many tabs open right now, it’s for you too.</p>
            <p className="l-by">Stedan Ampofo, product engineer, Accra</p>
          </div>
        </section>
        <Asks />
        <section className="l-end">
          <BigMark />
          <h2>Start with the thing you saved this morning.</h2>
          <div className="l-act">
            {startButton}
            <a {...linkProps('/learn')} className="l-link">Watch how it works</a>
          </div>
          {!inside && <p>Free to start. No card.</p>}
          <ErrorNote>{error}</ErrorNote>
        </section>
      </main>
      <footer className="l-foot">
        <span>Moodloom, made by <a href="https://www.stedan.site" target="_blank" rel="noopener" className="underline">Stedan</a>.</span>
        <span className="flex flex-wrap gap-x-5 gap-y-2">
          <a {...linkProps('/privacy')} className="underline">Privacy</a>
          <a {...linkProps('/terms')} className="underline">Terms</a>
          {inside ? (
            <a {...linkProps('/')} className="underline">Your walls</a>
          ) : (
            <>
              <a {...linkProps(`/login${onward}`)} className="underline">Log in</a>
              <a {...linkProps(`/signup${onward}`)} className="underline">Sign up</a>
            </>
          )}
        </span>
      </footer>
      <ToTop />
    </div>
  )
}
