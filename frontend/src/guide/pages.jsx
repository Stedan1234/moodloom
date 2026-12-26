import { useState } from 'react'
import { Download } from 'lucide-react'
import { cmyk, coloursAsCss, contrast, isHex, luminance, mix, rating, rgb } from './color'
import { Copy, itemSrc, Logo, Picture, useGuide } from './parts'
import { useLogo } from './useLogo'
import { ART } from './applications'

const nth = (i) => ({ '--i': i })
const sentence = (n, one, many) => `${n} ${n === 1 ? one : many}`

// ── front matter ────────────────────────────────────────────────────────
function Cover() {
  const { kit, name, theme, fonts, itemsById } = useGuide()
  const style = kit.style || 'gridded'
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length), name.length * 0.45)
  const size = Math.min(10.5, 60 / longest)
  const picture = itemSrc(itemsById.get(kit.coverItemId))
  const edition = [kit.version && `Version ${kit.version}`, new Date().getFullYear()].filter(Boolean).join(', ')
  if (style === 'quiet') {
    return (
      <div className="gc gc-quiet" style={{ background: theme.paper, color: theme.ink }}>
        {picture && <img src={picture} alt="" className="gc-pic mv-wipe" />}
        <div className="gc-mid">
          <div className="mv">
            <Logo w={picture ? 26 : 40} h={15} />
          </div>
        </div>
        <div className="gc-base">
          <span>Brand guidelines</span>
          <span>{edition}</span>
        </div>
      </div>
    )
  }
  if (style === 'loud') {
    const ground = theme.accent
    const over = luminance(theme.lead) < luminance(ground) ? theme.lead : mix(ground, '#000000', 0.25)
    return (
      <div className="gc gc-loud" style={{ background: ground, color: theme.on(ground) }}>
        {picture ? <img src={picture} alt="" className="gc-pic mv-wipe" /> : <div className="gc-huge mv-spin"><Logo entry={kit.logos?.find((l) => /mark|icon|symbol/i.test(l.label || '')) || kit.logos?.[0]} w={62} h={52} ink={over} /></div>}
        <h2 className="mv" style={{ fontFamily: fonts.display, fontSize: `${size * 1.12}em`, color: picture ? '#fff' : undefined }}>{name}</h2>
        <div className="gc-base" style={{ color: picture ? '#fff' : undefined }}>
          <span>Brand guidelines</span>
          <span>{edition}</span>
        </div>
      </div>
    )
  }
  return (
    <div className="gc gc-grid" style={{ background: theme.lead, color: theme.on(theme.lead) }}>
      {picture && <img src={picture} alt="" className="gc-pic mv-wipe" />}
      <div className="gc-top">
        <Logo w={16} h={5} ink={theme.on(theme.lead)} />
        <span>Brand guidelines</span>
        <span>{edition}</span>
      </div>
      <div className="gc-name">
        <h2 className="mv" style={{ fontFamily: fonts.display, fontSize: `${picture ? size * 0.72 : size}em` }}>{name}</h2>
        {kit.tagline && <p className="mv" style={nth(2)}>{kit.tagline}</p>}
      </div>
    </div>
  )
}

function Contents({ sections, onGo }) {
  const { fonts } = useGuide()
  return (
    <ol className="g-toc">
      {sections.map((s, i) => (
        <li key={s.name} className="mv" style={nth(i)}>
          <button type="button" onClick={() => onGo?.(s.at)} style={{ fontFamily: fonts.display }}>
            <span>{s.name}</span>
            <span className="g-dots" />
            <span className="g-num">{s.at + 1}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function Divider({ index, title, blurb, tone }) {
  const { kit, theme, fonts } = useGuide()
  const ground = [theme.lead, theme.accent, theme.second, theme.ink][tone % 4]
  const ink = theme.on(ground)
  const mark = kit.logos?.find((l) => /mark|icon|symbol/i.test(l.label || ''))
  return (
    <div className="gc g-divider" style={{ background: ground, color: ink }}>
      {mark && <div className="g-divider-mark mv-spin"><Logo entry={mark} w={44} h={44} ink={mix(ground, ink, 0.09)} /></div>}
      <span className="g-divider-n mv" style={{ fontFamily: fonts.display }}>{index}</span>
      <h2 className="mv" style={{ ...nth(1), fontFamily: fonts.display }}>{title}</h2>
      <p className="mv" style={nth(2)}>{blurb}</p>
    </div>
  )
}

// ── the brand ───────────────────────────────────────────────────────────
function Story() {
  const { kit, fonts } = useGuide()
  const parts = (kit.story || '').split(/(?<=[.!?])\s+/)
  const opening = kit.tagline || parts[0]
  const body = kit.tagline ? kit.story : parts.slice(1).join(' ')
  return (
    <div className="g-story">
      <p className="g-big mv" style={{ fontFamily: fonts.display }}>{opening}</p>
      {body && <p className="g-text g-cols mv" data-long={body.length > 420 || undefined} style={nth(2)}>{body}</p>}
    </div>
  )
}
function Audience() {
  const { kit, fonts, theme } = useGuide()
  return (
    <div className="g-aud">
      <p className="g-big mv" style={{ fontFamily: fonts.display, color: theme.on(theme.lead) }}>{kit.audience}</p>
    </div>
  )
}
function Values() {
  const { kit, fonts } = useGuide()
  return (
    <div className="g-values" data-n={kit.values.length}>
      {kit.values.map((v, i) => (
        <div key={i} className="mv" style={nth(i)}>
          <h4 style={{ fontFamily: fonts.display }}>{v.name}</h4>
          {v.description && <p>{v.description}</p>}
        </div>
      ))}
    </div>
  )
}

// ── voice ───────────────────────────────────────────────────────────────
function Voice() {
  const { kit, fonts } = useGuide()
  const v = kit.voice
  return (
    <div className="g-voice">
      {v.summary && <p className="g-big mv" style={{ fontFamily: fonts.display }}>{v.summary}</p>}
      {v.traits?.length > 0 && (
        <div className="g-traits">
          {v.traits.map((t, i) => (
            <div key={i} className="mv" style={nth(i + 1)}>
              <h4>{t.name}</h4>
              {t.description && <p>{t.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
function SayDontSay() {
  const { kit, fonts } = useGuide()
  const v = kit.voice
  return (
    <div className="g-say">
      {v.weSay?.length > 0 && (
        <div>
          <h4>We’d write</h4>
          {v.weSay.map((line, i) => <p key={i} className="mv" style={{ ...nth(i), fontFamily: fonts.display }}>{line}</p>)}
        </div>
      )}
      {v.weDontSay?.length > 0 && (
        <div className="g-dont">
          <h4>We wouldn’t</h4>
          {v.weDontSay.map((line, i) => <p key={i} className="mv" style={{ ...nth(i + 1), fontFamily: fonts.display }}><span>{line}</span></p>)}
        </div>
      )}
    </div>
  )
}

// ── logo ────────────────────────────────────────────────────────────────
function LogoHero() {
  const { kit, theme } = useGuide()
  const [on, setOn] = useState(null)
  const grounds = [...new Set([theme.paper, ...(kit.colors || []).filter((c) => isHex(c.hex)).map((c) => c.hex)])].slice(0, 8)
  const logo = kit.logos?.[0]
  const ground = on || logo?.background || theme.paper
  const src = itemSrc(useGuide().itemsById.get(logo?.itemId))
  const info = useLogo(src)
  const flat = on && contrast(on, theme.lead) < 3 ? theme.on(on) : undefined
  return (
    <div className="g-hero" style={{ background: ground }}>
      <div className="mv"><Logo w={44} h={18} ink={flat} /></div>
      {(info?.alpha || !src) && grounds.length > 1 && (
        <div className="g-try no-print" style={{ color: theme.on(ground) }}>
          <span>Try it on</span>
          {grounds.map((g) => <button key={g} type="button" aria-label={`Show the logo on ${g}`} aria-pressed={ground === g} style={{ background: g }} onClick={() => setOn(g)} />)}
        </div>
      )}
    </div>
  )
}

function Versions() {
  const { kit, theme, itemsById } = useGuide()
  const first = kit.logos?.[0]
  const info = useLogo(itemSrc(itemsById.get(first?.itemId)))
  const drawn = !itemsById.get(first?.itemId)
  const tiles = (kit.logos || []).map((l) => ({ entry: l, ground: l.background || theme.paper, label: l.label || 'Logo', note: l.usage, file: itemsById.get(l.itemId) }))
  if (info?.alpha || drawn) {
    const auto = [
      { ground: theme.lead, ink: theme.on(theme.lead), label: 'Reversed', note: 'One flat colour on the lead colour.' },
      { ground: '#ffffff', ink: '#111111', label: 'One ink, black', note: 'Stamps, receipts, newsprint.' },
      { ground: '#111111', ink: '#ffffff', label: 'One ink, white', note: 'Engraving, dark photographs.' },
    ]
    for (const a of auto) if (tiles.length < 6 && !tiles.some((x) => x.label.toLowerCase().startsWith(a.label.toLowerCase().split(',')[0]) && a.label === 'Reversed')) tiles.push({ entry: first, ...a })
  }
  return (
    <div className="g-versions" data-n={Math.min(6, tiles.length)}>
      {tiles.slice(0, 6).map((x, i) => (
        <figure key={i} className="mv" style={nth(i)}>
          <div style={{ background: x.ground }}>
            <Logo entry={x.entry} w={15} h={6} ink={x.ink} />
            {x.file?.is_upload && (
              <a className="g-dl no-print" href={x.file.source_url} download={x.file.file_name || true} target="_blank" rel="noreferrer" title={`Download ${x.file.file_name || 'the file'}`} aria-label={`Download ${x.label}`}><Download size={14} /></a>
            )}
          </div>
          <figcaption><b>{x.label}</b>{x.note && <span>{x.note}</span>}</figcaption>
        </figure>
      ))}
    </div>
  )
}

const FRACTION = (r) => (Math.abs(r - 0.5) < 0.01 ? 'half' : Math.abs(r - 1) < 0.01 ? 'the full' : Math.abs(r - 0.25) < 0.01 ? 'a quarter of' : Math.abs(r - 0.33) < 0.02 ? 'a third of' : `${Math.round(r * 100)}% of`)

function ClearSpace() {
  const { kit, theme, itemsById } = useGuide()
  const rules = kit.logoRules || {}
  const ratio = rules.clearRatio || 0.5
  const info = useLogo(itemSrc(itemsById.get(kit.logos?.[0]?.itemId)))
  const aspect = info?.aspect || 3.2
  // Fit logo plus its margins into the drawing area.
  const h = Math.min(9.5, 40 / (aspect + ratio * 2), 20 / (1 + ratio * 2))
  const x = h * ratio
  const label = { color: theme.ink }
  return (
    <div className="g-clear">
      <div className="art art-clear">
        <div className="g-zone" style={{ padding: `${x}em` }}>
          {[['top', { top: 0, left: x + 'em', right: x + 'em', height: x + 'em' }], ['bottom', { bottom: 0, left: x + 'em', right: x + 'em', height: x + 'em' }], ['left', { left: 0, top: x + 'em', bottom: x + 'em', width: x + 'em' }], ['right', { right: 0, top: x + 'em', bottom: x + 'em', width: x + 'em' }]].map(([k, pos], i) => (
            <span key={k} className="g-x mv-draw" style={{ ...pos, ...nth(i) }}><b style={label}>x</b></span>
          ))}
          <div className="g-zone-in" style={{ height: `${h}em`, width: `${h * aspect}em` }}><Logo w={h * aspect} h={h} /></div>
          <span className="g-dim" style={{ top: x + 'em', height: h + 'em' }}><i style={label}>{ratio === 1 ? 'x' : ratio === 0.5 ? '2x' : `${Math.round((1 / ratio) * 10) / 10}x`}</i></span>
        </div>
      </div>
      <div className="g-clear-text">
        <div className="mv">
          <h4>Clear space</h4>
          <p>{rules.clearSpace || `Keep ${FRACTION(ratio)} the logo’s height (x) empty on every side. No type, no edges, no other logos.`}</p>
        </div>
        <div className="mv" style={nth(1)}>
          <h4>Smallest size</h4>
          <p>{rules.minSize || [`${rules.minPx || 24} px high on screen`, `${rules.minMm || 8} mm high in print`].join(', ') + '. Below that, details fill in.'}</p>
          <div className="g-sizes">
            {[3, 2, 1].map((k) => {
              const px = (rules.minPx || 24) * k
              return px <= 120 && (px / 16) * aspect <= 15 ? <span key={k} ><Logo w={(px / 16) * aspect} h={px / 16} /><i>{px} px</i></span> : null
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

const MISUSE_TEXT = {
  stretch: 'Don’t stretch or squash it',
  rotate: 'Don’t tilt it',
  recolour: 'Don’t recolour it',
  outline: 'Don’t outline it',
  shadow: 'Don’t add effects',
  busy: 'Don’t lose it in a picture',
  contrast: 'Don’t let it sink into the ground',
  crop: 'Don’t crop it',
}
export const MISUSE_LABELS = MISUSE_TEXT

function Misuse() {
  const { kit, theme } = useGuide()
  const rules = kit.logoRules || {}
  const kinds = (rules.misuse || Object.keys(MISUSE_TEXT)).slice(0, 8)
  const donts = rules.donts || []
  const picture = kit.imagery?.itemIds?.[0]
  const demo = {
    stretch: <Logo w={11} h={4.4} style={{ transform: 'scale(1.15, .5)' }} />,
    rotate: <Logo w={10} h={4.4} style={{ transform: 'rotate(-14deg)' }} />,
    recolour: <Logo w={11} h={4.4} ink="#ff3ea5" />,
    outline: <Logo w={11} h={4.4} ink="#ffffff" style={{ filter: `drop-shadow(.08em 0 0 ${theme.ink}) drop-shadow(-.08em 0 0 ${theme.ink}) drop-shadow(0 .08em 0 ${theme.ink}) drop-shadow(0 -.08em 0 ${theme.ink})` }} />,
    shadow: <Logo w={11} h={4.4} style={{ filter: 'drop-shadow(.35em .45em .25em rgb(0 0 0 / .55))' }} />,
    busy: <><Picture id={picture} className="g-fill" /><Logo w={11} h={4.4} /></>,
    contrast: <Logo w={11} h={4.4} />,
    crop: <Logo w={19} h={8} style={{ transform: 'translate(34%, 18%)' }} />,
  }
  const ground = { contrast: mix(theme.lead, luminance(theme.lead) > 0.4 ? '#000000' : '#ffffff', 0.12), busy: `repeating-conic-gradient(${theme.accent} 0 25%, ${theme.second} 0 50%) 0 0/1.4em 1.4em` }
  return (
    <div className="g-misuse" data-n={kinds.length}>
      {kinds.map((k, i) => (
        <figure key={k} className="mv" style={nth(i)}>
          <div style={{ background: ground[k] || theme.soft }}>{demo[k]}<span className="g-strike" /></div>
          <figcaption>{MISUSE_TEXT[k]}</figcaption>
        </figure>
      ))}
      {donts.length > 0 && <p className="g-more">Also never: {donts.map((d) => d.replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())).join('; ')}.</p>}
    </div>
  )
}

// ── colour ──────────────────────────────────────────────────────────────
const DEFAULT_SHARE = { primary: 30, neutral: 50, accent: 8, secondary: 12 }
export const shareOf = (c) => c.share || DEFAULT_SHARE[c.role] || 12
const ROLE = { primary: 'Primary', secondary: 'Secondary', accent: 'Accent', neutral: 'Neutral' }

function Palette({ colors }) {
  const { theme, fonts } = useGuide()
  const total = colors.reduce((n, c) => n + shareOf(c), 0)
  return (
    <div className="g-palette">
      {colors.map((c, i) => {
        const ink = theme.on(c.hex)
        const hex = c.hex.toUpperCase()
        return (
          <div key={c.hex + i} className="mv-grow" style={{ ...nth(i), background: c.hex, color: ink, flexGrow: Math.max(6, (shareOf(c) / total) * 100) }}>
            <div>
              <h4 style={{ fontFamily: fonts.display }}>{c.name || hex}</h4>
              {c.role && <p>{ROLE[c.role]}, about {Math.round((shareOf(c) / total) * 100)}%</p>}
            </div>
            <dl>
              <dt>HEX</dt><dd><Copy value={hex} /></dd>
              <dt>RGB</dt><dd><Copy value={rgb(c.hex).join(', ')}>{rgb(c.hex).join(' ')}</Copy></dd>
              <dt>CMYK</dt><dd><Copy value={cmyk(c.hex).join(', ')}>{cmyk(c.hex).join(' ')}</Copy></dd>
              {c.print && <><dt>Print</dt><dd><Copy value={c.print} /></dd></>}
            </dl>
          </div>
        )
      })}
    </div>
  )
}

function ColourJobs() {
  const { kit } = useGuide()
  const colors = kit.colors.filter((c) => c.meaning || c.usage)
  return (
    <div className="g-jobs" data-n={colors.length}>
      {colors.slice(0, 8).map((c, i) => (
        <div key={i} className="mv" style={nth(i)}>
          <span style={{ background: c.hex }} />
          <div>
            <h4>{c.name || c.hex.toUpperCase()}</h4>
            {c.meaning && <p>{c.meaning}</p>}
            {c.usage && <p className="g-mute">{c.usage}</p>}
          </div>
        </div>
      ))}
    </div>
  )
}

function Pairings() {
  const { kit, fonts } = useGuide()
  const colors = kit.colors.filter((c) => isHex(c.hex)).slice(0, 6)
  const list = [...colors]
  if (!list.some((c) => luminance(c.hex) > 0.85)) list.push({ hex: '#ffffff', name: 'White' })
  return (
    <div className="g-pairs" style={{ '--n': list.length }}>
      <span />
      {list.map((c) => <b key={c.hex}>{c.name || c.hex.toUpperCase()}</b>)}
      {list.map((ground) => (
        <div key={ground.hex} className="g-row">
          <b>on {ground.name || ground.hex.toUpperCase()}</b>
          {list.map((text, i) => {
            const ratio = contrast(ground.hex, text.hex)
            const grade = rating(ratio)
            return (
              <div key={text.hex} className={`mv ${grade ? '' : 'g-no'}`} style={{ ...nth(i), background: grade ? ground.hex : undefined, color: grade ? text.hex : undefined }}>
                {grade ? (
                  <>
                    <span style={{ fontFamily: fonts.display }}>Aa</span>
                    <small>{ratio.toFixed(1)}, {grade.grade}</small>
                  </>
                ) : (
                  <small>{ground.hex === text.hex ? '' : `${ratio.toFixed(1)}, don’t`}</small>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

// ── type ────────────────────────────────────────────────────────────────
const TYPE_ROLE = { display: 'Headlines', body: 'Text', accent: 'Accents' }
function Typeface({ entry }) {
  const { fonts, theme, line } = useGuide()
  const face = fonts.of(entry)
  return (
    <div className="g-face">
      <div className="g-face-aa mv" style={{ background: theme.lead, color: theme.on(theme.lead), fontFamily: face.css }}>Aa</div>
      <div className="g-face-info">
        <h3 className="mv" style={{ fontFamily: face.css }}>{entry.family || 'Typeface'}</h3>
        <p className="g-mute">{[TYPE_ROLE[entry.role], entry.weights].filter(Boolean).join(', ')}</p>
        <p className="g-glyphs mv" style={{ ...nth(1), fontFamily: face.css }}>
          ABCDEFGHIJKLM NOPQRSTUVWXYZ abcdefghijklm nopqrstuvwxyz 0123456789 &amp;!?£$%@
        </p>
        {entry.usage && <p className="mv" style={nth(2)}>{entry.usage}</p>}
        <p className="g-type-try mv" style={{ ...nth(3), fontFamily: face.css }} contentEditable suppressContentEditableWarning spellCheck={false} role="textbox" aria-label="Type here to try the typeface">
          {entry.sample || line}
        </p>
        {!face.loaded && <p className="g-note">Shown in a stand-in. Link the font file and this page sets itself in the real one.</p>}
      </div>
    </div>
  )
}

const STEPS = [
  ['Headline', 5, 'display', 1.05],
  ['Title', 3, 'display', 1.12],
  ['Subhead', 2, 'body', 1.25],
  ['Lead', 1, 'body', 1.4],
  ['Text', 0, 'body', 1.5],
  ['Caption', -1, 'body', 1.45],
]
function TypeScale() {
  const { kit, fonts, line, body } = useGuide()
  const { base = 16, ratio = 1.25 } = kit.typeScale || {}
  const text = { Headline: line, Title: kit.values?.[0]?.name || line, Subhead: kit.voice?.weSay?.[0] || line, Lead: body, Text: body, Caption: 'Captions, labels and small print' }
  return (
    <div className="g-scale">
      {STEPS.map(([label, power, role, lead], i) => {
        const px = Math.round(base * ratio ** power * 10) / 10
        return (
          <div key={label} className="mv" style={nth(i)}>
            <span><b>{label}</b>{px} / {Math.round(px * lead)}</span>
            <p style={{ fontFamily: fonts[role], fontSize: `${px / 16}em`, lineHeight: lead, fontWeight: role === 'body' && power === 2 ? 600 : undefined }} data-clip={power > 0 && power !== 1 ? 1 : 2}>{text[label]}</p>
          </div>
        )
      })}
    </div>
  )
}

// ── layout ──────────────────────────────────────────────────────────────
function Frame({ w, h, columns, margin, gutter, children }) {
  const m = (Math.min(w, h) * margin) / 100
  return (
    <div className="g-frame" style={{ width: `${w}em`, height: `${h}em`, '--m': `${m}em` }}>
      <div className="g-frame-in">{children}</div>
      <div className="g-frame-grid" style={{ gap: `${(w * gutter) / 100}em` }}>
        {Array.from({ length: columns }, (_, i) => <span key={i} className="mv-drop" style={nth(i)} />)}
      </div>
    </div>
  )
}
function Layout() {
  const { kit, theme, fonts, line, body } = useGuide()
  const { columns = 12, margin = 5, gutter = 2, note } = kit.layout || {}
  const narrow = Math.max(2, Math.round(columns / 3))
  return (
    <div className="g-layout">
      <div className="art art-layout">
        <Frame w={33} h={21} columns={columns} margin={margin} gutter={gutter}>
          <Logo w={7} h={2.4} />
          <h4 style={{ fontFamily: fonts.display, fontSize: `${Math.min(3.4, 66 / Math.max(20, line.length))}em`, width: '66%' }}>{line}</h4>
          <p style={{ width: '40%' }}>{body}</p>
        </Frame>
        <Frame w={15} h={21} columns={Math.max(2, Math.round(columns / 2))} margin={margin} gutter={gutter * 1.6}>
          <Logo w={6} h={2.2} />
          <h4 style={{ fontFamily: fonts.display, fontSize: '1.7em' }}>{line}</h4>
        </Frame>
        <Frame w={9.5} h={21} columns={narrow} margin={margin + 2} gutter={gutter * 2}>
          <Logo w={5} h={1.8} />
          <h4 style={{ fontFamily: fonts.display, fontSize: '1.15em' }}>{line}</h4>
        </Frame>
      </div>
      <div className="g-layout-text">
        <p><b>{columns} columns</b>{Math.max(2, Math.round(columns / 2))} on a portrait page, {narrow} on a phone.</p>
        <p><b>{margin}% margins</b>Measured from the shorter side, the same all round.</p>
        <p><b>{gutter}% gutters</b>{note || 'Things line up on columns. Leave some of them empty.'}</p>
      </div>
      <i style={{ display: 'none' }}>{theme.ink}</i>
    </div>
  )
}

// ── pictures ────────────────────────────────────────────────────────────
function Imagery() {
  const { kit, fonts } = useGuide()
  const { description, avoid, itemIds } = kit.imagery
  return (
    <div className={`g-imagery ${itemIds?.length ? '' : 'g-solo'}`}>
      <div>
        {description && <p className="g-mid mv" style={{ fontFamily: fonts.display }}>{description}</p>}
        {avoid && <p className="mv" style={nth(1)}><b>Avoid</b> {avoid}</p>}
      </div>
      {itemIds?.length > 0 && <Picture id={itemIds[0]} className="mv-wipe" />}
    </div>
  )
}
function Mosaic({ ids }) {
  return (
    <div className="g-mosaic" data-n={Math.min(5, ids.length)}>
      {ids.slice(0, 5).map((id, i) => <div key={id} className="mv-wipe" style={nth(i)}><Picture id={id} /></div>)}
    </div>
  )
}
function Patterns() {
  const { kit, theme, fonts } = useGuide()
  const { description, itemIds = [] } = kit.patterns
  return (
    <div className="g-patterns" data-n={Math.min(3, itemIds.length)}>
      {itemIds.slice(0, 3).map((id, i) => <div key={id} className="mv-wipe" style={nth(i)}><Picture id={id} /></div>)}
      {description && <p style={{ background: theme.paper, color: theme.ink, fontFamily: fonts.display }}>{description}</p>}
    </div>
  )
}

// ── back matter ─────────────────────────────────────────────────────────
function Rules() {
  const { kit } = useGuide()
  const col = (kind, title) => {
    const list = kit.rules.filter((r) => r.kind === kind)
    if (!list.length) return null
    return (
      <div className={kind === 'dont' ? 'g-dont' : ''}>
        <h4>{title}</h4>
        <ol>{list.map((r, i) => <li key={i} className="mv" style={nth(i)}>{r.itemId && <Picture id={r.itemId} />}{r.text}</li>)}</ol>
      </div>
    )
  }
  return <div className="g-rules">{col('do', 'Do')}{col('dont', 'Don’t')}</div>
}

function Reference() {
  const { kit, theme, fonts } = useGuide()
  const colors = (kit.colors || []).filter((c) => isHex(c.hex)).slice(0, 8)
  const rules = kit.logoRules || {}
  return (
    <div className="g-ref">
      <div className="g-ref-logo" style={{ background: theme.soft }}><Logo w={18} h={8} /></div>
      <div className="g-ref-colors">
        {colors.map((c, i) => <div key={i} style={{ background: c.hex, color: theme.on(c.hex) }}><b>{c.name}</b><Copy value={c.hex.toUpperCase()} /></div>)}
      </div>
      <div>
        <h4>Type</h4>
        {(kit.typography || []).slice(0, 3).map((t, i) => <p key={i} style={{ fontFamily: fonts.of(t).css, fontSize: '1.35em' }}>{t.family}<small>{TYPE_ROLE[t.role]}</small></p>)}
      </div>
      <div>
        <h4>Logo</h4>
        <p>{rules.minPx || 24} px or {rules.minMm || 8} mm high at the least.</p>
        <p>Clear space: {FRACTION(rules.clearRatio || 0.5)} its height, all round.</p>
      </div>
      <div>
        <h4>Remember</h4>
        {(kit.rules || []).filter((r) => r.kind === 'do').slice(0, 3).map((r, i) => <p key={i}>{r.text}</p>)}
        {!kit.rules?.length && <p>When in doubt, leave more space.</p>}
      </div>
      {colors.length > 0 && <Copy className="g-css no-print" value={coloursAsCss(colors)}>Copy the colours as CSS</Copy>}
    </div>
  )
}

function Back() {
  const { kit, name, theme } = useGuide()
  const ground = kit.style === 'quiet' ? theme.paper : theme.lead
  const ink = theme.on(ground)
  return (
    <div className="gc g-back" style={{ background: ground, color: ink }}>
      <div className="mv"><Logo w={24} h={10} ink={kit.style === 'quiet' ? undefined : ink} /></div>
      <p>{kit.contact ? `Questions, files or something this doesn’t cover: ${kit.contact}` : `${name}, brand guidelines`}</p>
    </div>
  )
}

const BLURB = {
  Brand: 'What it is, who it’s for and what it won’t trade away.',
  Voice: 'How it talks when nobody’s checking.',
  Logo: 'The one thing that has to be right every time.',
  Colour: 'What each colour does, how much of it, and what it sits on.',
  Type: 'The voice, before anyone reads a word.',
  Layout: 'The structure everything hangs from.',
  Imagery: 'What to look for, and what to leave out.',
  'In use': 'Everything above, working together.',
}
export const DEFAULT_APPS = ['stationery', 'website', 'social', 'poster', 'packaging', 'signage']

/**
 * The guide, as a list of pages. Only what the kit actually holds gets a
 * page: a guide with three good pages beats one with twelve empty ones.
 */
export function buildPages(kit, itemsById) {
  const groups = []
  const group = (name, pages) => pages.length && groups.push({ name, pages })
  const page = (part, title, render, opts = {}) => ({ part, title, render, ...opts })
  const seen = (ids) => (ids || []).filter((id) => itemSrc(itemsById.get(id)))

  const brand = []
  if (kit.story || kit.tagline) brand.push(page('brand', 'Our story', () => <Story />))
  if (kit.audience) brand.push(page('brand', 'Who it’s for', () => <Audience />, { tone: 'lead' }))
  if (kit.values?.length) brand.push(page('brand', 'What it stands for', () => <Values />))
  group('Brand', brand)

  const v = kit.voice || {}
  const voice = []
  if (v.summary || v.traits?.length) voice.push(page('voice', 'How it sounds', () => <Voice />))
  if (v.weSay?.length || v.weDontSay?.length) voice.push(page('voice', 'In practice', () => <SayDontSay />))
  group('Voice', voice)

  const logos = (kit.logos || []).filter((l) => itemSrc(itemsById.get(l.itemId)))
  if (logos.length || kit.name) {
    group('Logo', [
      page('logo', 'The logo', () => <LogoHero />, { full: true }),
      page('logo', 'Versions', () => <Versions />, { lede: 'Use the first one unless there’s a reason not to.' }),
      page('logo', 'Space and size', () => <ClearSpace />),
      page('logo', 'What not to do', () => <Misuse />, { lede: 'Every one of these has happened to a logo you know.' }),
    ])
  }

  const colors = (kit.colors || []).filter((c) => isHex(c.hex))
  if (colors.length) {
    const pages = []
    for (let i = 0; i < colors.length; i += 8) pages.push(page('colour', 'Palette', () => <Palette colors={colors.slice(i, i + 8)} />, { full: true }))
    if (colors.some((c) => c.meaning || c.usage)) pages.push(page('colour', 'What each one is for', () => <ColourJobs />))
    if (colors.length > 1) pages.push(page('colour', 'What sits on what', () => <Pairings />, { lede: 'Contrast ratios from WCAG 2. AA is the minimum for anything people have to read. CMYK values are a calculated starting point: proof before you print.' }))
    group('Colour', pages)
  }

  const type = kit.typography || []
  if (type.length) {
    group('Type', [...type.slice(0, 4).map((t) => page('type', TYPE_ROLE[t.role] || 'Typeface', () => <Typeface entry={t} />, { bare: true })), page('type', 'Sizes', () => <TypeScale />, { lede: `Each size is ${(kit.typeScale?.ratio || 1.25).toFixed(2).replace(/0$/, '')} times the one below. Pixels on screen, points in print.` })])
  }
  if (kit.layout) group('Layout', [page('layout', 'The grid', () => <Layout />)])

  const pictures = seen(kit.imagery?.itemIds)
  const imagery = []
  if (kit.imagery?.description || pictures.length) imagery.push(page('imagery', 'Pictures', () => <Imagery />, { bare: true }))
  if (pictures.length > 2) imagery.push(page('imagery', 'Pictures, together', () => <Mosaic ids={pictures} />, { full: true }))
  if (seen(kit.patterns?.itemIds).length) imagery.push(page('imagery', 'Pattern', () => <Patterns />, { full: true }))
  group('Imagery', imagery)

  const apps = kit.applications?.show ?? []
  group('In use', apps.filter((a) => ART[a]).map((a) => page('use', ART[a].title, ART[a].render, { full: true, art: true })))

  const pages = [page('cover', 'Cover', () => <Cover />, { full: true, cover: true })]
  const sections = []
  const body = []
  // Two pages of front matter come before the first section.
  groups.forEach((g, i) => {
    sections.push({ name: g.name, at: 2 + body.length })
    if (g.pages.length > 1) body.push({ ...page(g.pages[0].part, g.name, () => <Divider index={i + 1} title={g.name} blurb={BLURB[g.name]} tone={i} />), full: true, cover: true, divider: true, section: g.name })
    body.push(...g.pages.map((p) => ({ ...p, section: g.name, index: i + 1 })))
  })
  const last = []
  if (kit.rules?.length) last.push(page('rules', 'Using it', () => <Rules />))
  if (groups.length > 1) last.push(page('rules', 'On one page', () => <Reference />, { lede: 'For the wall next to the desk.' }))
  if (last.length) sections.push({ name: 'Quick reference', at: 2 + body.length })
  body.push(...last.map((p) => ({ ...p, section: 'Quick reference' })))
  pages.push(page('cover', 'Contents', ({ onGo }) => <Contents sections={sections} onGo={onGo} />))
  pages.push(...body, page('cover', 'Back cover', () => <Back />, { full: true, cover: true }))
  return { pages, sections, count: sentence(pages.length, 'page', 'pages') }
}
