import { mix } from './color'
import { Logo, Picture, useGuide } from './parts'

// The identity on real things. Everything here is drawn with CSS and SVG
// from the guide's own logo, colours, type and pictures, so it changes the
// moment they do. Sizes are in em on an 80 x 45 canvas.
const at = (left, top, width, height, more) => ({ position: 'absolute', left: `${left}em`, top: `${top}em`, width: `${width}em`, height: height ? `${height}em` : undefined, ...more })
// The biggest size at which a line fits its width without breaking a word,
// in about the number of rows asked for.
const fit = (text, width, max, rows = 3) => {
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), 1)
  return `${Math.min(max, (rows * width) / (text.length * 0.54), width / (longest * 0.58))}em`
}

const useKit = () => {
  const g = useGuide()
  const apps = g.kit.applications || {}
  const pics = g.kit.imagery?.itemIds || []
  const mark = g.kit.logos?.find((l) => /mark|icon|symbol/i.test(l.label || '')) || g.kit.logos?.[0]
  return { ...g, apps, pics, mark, url: apps.url || `${g.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')}.com` }
}

function Stationery() {
  const { theme: t, fonts, name, apps, url, body, mark } = useKit()
  const person = apps.person || 'First Last'
  const role = apps.role || 'What they do'
  return (
    <div className="art-full" style={{ background: t.soft }}>
      <div className="g-obj mv" style={at(7, 5, 26, 36.8, { background: '#fff', color: '#1b1b1b', padding: '2.6em 2.8em' })}>
        <Logo w={11} h={3.6} />
        <div style={{ marginTop: '5em', fontSize: '.82em', lineHeight: 1.65, fontFamily: fonts.body }}>
          <p>{person}</p>
          <p style={{ marginTop: '1.6em' }}>{body}</p>
        </div>
        <p style={{ position: 'absolute', bottom: '2.6em', left: '3.5em', right: '3.5em', fontSize: '.72em', borderTop: `.12em solid ${t.accent}`, paddingTop: '1em' }}>{[name, url].join(', ')}</p>
      </div>
      <div className="g-obj mv" style={at(40, 8, 22, 12.6, { background: t.lead, display: 'grid', placeItems: 'center', '--i': 1 })}>
        <Logo w={13} h={6} ink={t.on(t.lead)} />
      </div>
      <div className="g-obj mv" style={at(47, 23.5, 22, 12.6, { background: t.paper, color: t.ink, padding: '1.7em 1.8em', '--i': 2 })}>
        <p style={{ fontFamily: fonts.display, fontSize: '1.45em', lineHeight: 1.1 }}>{person}</p>
        <p style={{ marginTop: '.3em' }}>{role}</p>
        <p style={{ position: 'absolute', left: '1.8em', bottom: '1.7em' }}>{url}</p>
        <span style={{ position: 'absolute', right: '1.6em', bottom: '1.6em' }}><Logo entry={mark} w={4} h={3} /></span>
      </div>
      <div className="g-obj mv" style={at(66, 5, 9, 9, { background: t.accent, borderRadius: '50%', display: 'grid', placeItems: 'center', '--i': 3 })}><Logo entry={mark} w={5} h={5} ink={t.on(t.accent)} /></div>
    </div>
  )
}

function Website() {
  const { theme: t, fonts, line, body, pics, url, kit, mark } = useKit()
  const nav = ['About', 'Work', 'Find us']
  const say = kit.voice?.weSay?.[0] || 'Find out more'
  return (
    <div className="art-full" style={{ background: t.lead }}>
      <div className="g-obj g-browser mv" style={at(5, 5.5, 54, 39.5, { background: t.paper, color: t.ink, borderRadius: '.9em .9em 0 0' })}>
        <div className="g-chrome"><i /><i /><i /><span>{url}</span></div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.6em 2.6em' }}>
          <Logo w={9} h={2.8} />
          <span style={{ display: 'flex', gap: '2em' }}>{nav.map((n) => <span key={n}>{n}</span>)}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: pics[0] ? '1.1fr 1fr' : '1fr', gap: '2em', padding: '1.4em 2.6em' }}>
          <div>
            <p style={{ fontFamily: fonts.display, fontSize: fit(line, 24, 4.2, 3), lineHeight: 1.02, letterSpacing: '-.015em' }}>{line}</p>
            <p style={{ marginTop: '1.4em', maxWidth: '24em' }} data-clip="3">{body}</p>
            <span style={{ display: 'inline-block', marginTop: '1.5em', background: t.accent, color: t.on(t.accent), padding: '.7em 1.3em', borderRadius: '.3em', fontWeight: 600 }}>{say.length < 28 ? say.replace(/\.$/, '') : 'Find us'}</span>
          </div>
          {pics[0] && <Picture id={pics[0]} style={{ width: '100%', height: '26em' }} />}
        </div>
      </div>
      <div className="g-obj mv" style={at(61.5, 9.5, 15.5, 31.5, { background: t.ink, borderRadius: '2.2em', padding: '.6em', '--i': 2 })}>
        <div style={{ background: t.accent, color: t.on(t.accent), borderRadius: '1.7em', height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '2.4em 1.4em 1.2em' }}>
            <Logo entry={mark} w={5} h={3} ink={t.on(t.accent)} />
            <p style={{ fontFamily: fonts.display, fontSize: fit(line, 12, 2.4, 4), lineHeight: 1.08, marginTop: '1em' }}>{line}</p>
          </div>
          {pics[1] || pics[0] ? <Picture id={pics[1] || pics[0]} style={{ width: '100%', flex: 1, minHeight: 0 }} /> : <div style={{ flex: 1, background: t.second }} />}
        </div>
      </div>
    </div>
  )
}

function Social() {
  const { theme: t, fonts, line, pics, kit, mark } = useKit()
  const says = kit.voice?.weSay || []
  const quote = says[1] || says[0] || kit.values?.[0]?.name || line
  const square = (left, i, bg, children) => <div className="g-obj mv" style={at(left, 11, 22, 27.5, { background: bg, overflow: 'hidden', '--i': i })}>{children}</div>
  return (
    <div className="art-full" style={{ background: t.paper }}>
      {square(5, 0, t.accent, (
        <p style={{ position: 'absolute', inset: 0, padding: '.5em', color: t.on(t.accent), fontFamily: fonts.display, fontSize: fit(quote, 19, 6, 5), lineHeight: 1.05 }}>{quote}</p>
      ))}
      {square(29, 1, t.second, (
        <>
          {pics[2] || pics[0] ? <Picture id={pics[2] || pics[0]} style={{ width: '100%', height: '100%' }} /> : null}
          <span style={{ position: 'absolute', left: '1.6em', bottom: '1.6em' }}><Logo w={9} h={3.6} ink="#ffffff" /></span>
        </>
      ))}
      {square(53, 2, t.lead, (
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}><Logo entry={mark} w={13} h={13} ink={t.on(t.lead)} /></span>
      ))}
    </div>
  )
}

function Poster() {
  const { theme: t, fonts, line, pics, url } = useKit()
  const wall = '#b9bab5'
  return (
    <div className="art-full" style={{ background: `linear-gradient(${wall} 0 82%, #8f918c 82%)` }}>
      <div className="g-obj mv" style={at(10, 4, 25, 34, { background: t.accent, color: t.on(t.accent), padding: '2em' })}>
        <p style={{ fontFamily: fonts.display, fontSize: fit(line, 21, 7, 6), lineHeight: 0.98, letterSpacing: '-.02em' }}>{line}</p>
        <span style={{ position: 'absolute', left: '2em', bottom: '2em' }}><Logo w={10} h={4} ink={t.on(t.accent)} /></span>
      </div>
      <div className="g-obj mv" style={at(37, 4, 25, 34, { background: t.lead, color: t.on(t.lead), overflow: 'hidden', '--i': 1 })}>
        {pics[0] ? <Picture id={pics[0]} style={{ width: '100%', height: '72%' }} /> : <div style={{ height: '72%', background: t.second }} />}
        <div style={{ padding: '1.6em 2em', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Logo w={11} h={4.6} ink={t.on(t.lead)} /><span style={{ fontSize: '.8em' }}>{url}</span></div>
      </div>
      <div className="g-obj mv" style={at(64, 4, 25, 34, { background: t.accent, '--i': 2, padding: '2em', color: t.on(t.accent) })}>
        <p style={{ fontFamily: fonts.display, fontSize: fit(line, 21, 7, 6), lineHeight: 0.98, letterSpacing: '-.02em' }}>{line}</p>
      </div>
    </div>
  )
}

function Packaging() {
  const { theme: t, fonts, name, line, mark, kit } = useKit()
  const kraft = '#c3a277'
  const pattern = kit.patterns?.itemIds?.[0]
  return (
    <div className="art-full" style={{ background: mix(t.second, t.paper, 0.25) }}>
      {/* a folded paper bag */}
      <div className="mv" style={at(9, 6, 22, 34)}>
        <svg viewBox="0 0 220 340" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'drop-shadow(0 .8em 1em rgb(0 0 0 / .22))' }} aria-hidden="true">
          <path d="M8 34 L212 34 L220 334 Q110 344 0 334 Z" fill={kraft} />
          <path d="M8 34 L212 34 L206 2 L14 2 Z" fill={mix(kraft, '#000000', 0.16)} />
          <path d="M14 34 L26 336 M206 34 L194 336" stroke="#000" strokeOpacity=".12" strokeWidth="2" fill="none" />
        </svg>
        <span style={{ position: 'absolute', left: 0, right: 0, top: '11em', display: 'grid', placeItems: 'center' }}><Logo entry={mark} w={11} h={11} ink={mix(t.ink, '#000000', 0.1)} /></span>
        <p style={{ position: 'absolute', left: 0, right: 0, bottom: '3.4em', textAlign: 'center', color: t.ink, fontFamily: fonts.body, fontWeight: 600 }}>{name}</p>
      </div>
      {/* a box, seen from the corner */}
      <div className="mv" style={at(36, 12, 23, 28, { '--i': 1 })}>
        <svg viewBox="0 0 230 280" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'drop-shadow(0 .8em 1em rgb(0 0 0 / .22))' }} aria-hidden="true">
          <path d="M0 30 L150 30 L150 280 L0 280Z" fill={t.lead} />
          <path d="M150 30 L230 8 L230 252 L150 280Z" fill={mix(t.lead, '#000000', 0.28)} />
          <path d="M0 30 L82 8 L230 8 L150 30Z" fill={mix(t.lead, '#ffffff', 0.18)} />
        </svg>
        <div style={{ position: 'absolute', left: 0, top: '3em', width: '15em', height: '25em', overflow: 'hidden', color: t.on(t.lead) }}>
          <span style={{ position: 'absolute', left: '1.4em', top: '1.4em' }}><Logo w={11} h={5} ink={t.on(t.lead)} /></span>
          {pattern ? <Picture id={pattern} style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '10em' }} /> : <div style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: '10em', background: t.accent }} />}
          <p style={{ position: 'absolute', left: '1.2em', right: '1em', top: '7.4em', fontFamily: fonts.display, fontSize: '1.15em', lineHeight: 1.15 }}>{line}</p>
        </div>
      </div>
      {/* a cup */}
      <div className="mv" style={at(62, 17, 13, 23, { '--i': 2 })}>
        <svg viewBox="0 0 130 230" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'drop-shadow(0 .8em 1em rgb(0 0 0 / .22))' }} aria-hidden="true">
          <path d="M8 22 L122 22 L108 226 Q65 234 22 226Z" fill="#fbfaf6" />
          <path d="M13 88 L117 88 L112 162 L18 162Z" fill={t.accent} />
          <rect x="2" y="6" width="126" height="18" rx="7" fill="#e6e4de" />
        </svg>
        <span style={{ position: 'absolute', left: 0, right: 0, top: '9.8em', display: 'grid', placeItems: 'center' }}><Logo entry={mark} w={5.4} h={5.4} ink={t.on(t.accent)} /></span>
      </div>
    </div>
  )
}

function Signage() {
  const { theme: t, fonts, mark, kit, line } = useKit()
  const small = kit.voice?.weSay?.[0] || line
  const wall = mix(t.soft, '#8a857a', 0.3)
  return (
    <div className="art-full" style={{ background: wall }}>
      <div style={at(0, 12.5, 80, 32.5, { background: mix(t.lead, '#000000', 0.12) })} />
      {/* the fascia */}
      <div className="g-obj mv" style={at(0, 5, 80, 8.5, { background: t.lead, display: 'flex', alignItems: 'center', paddingLeft: '8em', borderRadius: 0 })}>
        <Logo w={30} h={5.4} ink={t.on(t.lead)} />
      </div>
      {/* window and door */}
      <div style={at(8, 16, 36, 22, { background: `linear-gradient(115deg, ${mix('#ffd58a', t.paper, 0.35)}, ${mix('#e9b566', t.lead, 0.25)})`, boxShadow: `inset 0 0 0 .6em ${t.ink}` })}>
        <span style={{ position: 'absolute', left: '1.2em', bottom: '1em', fontFamily: fonts.display, fontSize: fit(small, 32, 3.6, 2), color: t.ink, maxWidth: '10em', lineHeight: 1.1 }}>{small}</span>
      </div>
      {[14, 24, 34].map((x) => <span key={x} style={at(x, 16.6, 0.12, 5, { background: t.ink })}><i style={{ position: 'absolute', left: '-1.3em', top: '5em', width: '2.8em', height: '1.4em', borderRadius: '1.4em 1.4em 0 0', background: t.ink }} /></span>)}
      <div style={at(48, 16, 12, 29, { background: t.accent, boxShadow: `inset 0 0 0 .6em ${t.ink}` })}>
        <div style={{ position: 'absolute', left: '2em', right: '2em', top: '2em', height: '13em', background: mix('#ffd58a', t.paper, 0.4) }} />
        <span style={{ position: 'absolute', right: '1.5em', top: '17.5em', width: '.7em', height: '2.6em', borderRadius: '1em', background: t.paper }} />
      </div>
      {/* a hanging sign */}
      <div style={at(63.5, 15.4, 8, 0.35, { background: '#1c1c1c' })} />
      <div className="g-obj mv-swing" style={at(63.6, 16.6, 10.5, 10.5, { borderRadius: '50%', background: t.paper, display: 'grid', placeItems: 'center' })}><Logo entry={mark} w={7} h={7} /></div>
      <div style={at(0, 41.5, 80, 3.5, { background: '#77756f' })} />
    </div>
  )
}

export const ART = {
  stationery: { title: 'On paper', label: 'Letterhead and cards', render: () => <Stationery /> },
  website: { title: 'On screen', label: 'Website and phone', render: () => <Website /> },
  social: { title: 'In the feed', label: 'Social posts', render: () => <Social /> },
  poster: { title: 'On the street', label: 'Posters', render: () => <Poster /> },
  packaging: { title: 'On the shelf', label: 'Packaging', render: () => <Packaging /> },
  signage: { title: 'Above the door', label: 'Shopfront and sign', render: () => <Signage /> },
}
