import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Eye, Images, PencilLine, Pipette, Plus, Trash2, WandSparkles, X } from 'lucide-react'
import { api } from '../api'
import { mergeKeys } from '../lib/merge'
import { useElsewhere } from '../lib/elsewhere'
import { navigate } from '../router'
import { ErrorNote, Modal, Spinner, useToast } from '../ui'
import { itemLabel } from '../lib/util'
import { isKitEmpty } from '../lib/kit'
import Guide from '../guide/Guide'
import { DEFAULT_APPS, MISUSE_LABELS, shareOf } from '../guide/pages'
import { ART } from '../guide/applications'
import { isHex } from '../guide/color'
import Assistant from './Assistant'

// The editor's working copy keeps empty rows so there's something to type
// into; this is what's actually saved and shown.
function clean(kit) {
  const text = (v) => (typeof v === 'string' ? v.trim() : v)
  const out = {}
  for (const key of ['name', 'tagline', 'story', 'audience']) if (text(kit[key])) out[key] = text(kit[key])
  const named = (list) => (list || []).map((v) => ({ name: text(v.name) || '', ...(text(v.description) ? { description: text(v.description) } : {}) })).filter((v) => v.name)
  const strings = (list) => (list || []).map(text).filter(Boolean)
  if (named(kit.values).length) out.values = named(kit.values)
  const voice = kit.voice || {}
  const v = {}
  if (text(voice.summary)) v.summary = text(voice.summary)
  if (named(voice.traits).length) v.traits = named(voice.traits)
  if (strings(voice.weSay).length) v.weSay = strings(voice.weSay)
  if (strings(voice.weDontSay).length) v.weDontSay = strings(voice.weDontSay)
  if (Object.keys(v).length) out.voice = v
  const logos = (kit.logos || []).filter((l) => l.itemId).map((l) => ({ itemId: l.itemId, ...(text(l.label) ? { label: text(l.label) } : {}), ...(text(l.usage) ? { usage: text(l.usage) } : {}), ...(l.background ? { background: l.background } : {}) }))
  if (logos.length) out.logos = logos
  const lr = kit.logoRules || {}
  const rules = {}
  if (text(lr.clearSpace)) rules.clearSpace = text(lr.clearSpace)
  if (text(lr.minSize)) rules.minSize = text(lr.minSize)
  if (strings(lr.donts).length) rules.donts = strings(lr.donts)
  for (const key of ['clearRatio', 'minPx', 'minMm']) if (Number.isFinite(lr[key])) rules[key] = lr[key]
  if (lr.misuse) rules.misuse = lr.misuse
  if (Object.keys(rules).length) out.logoRules = rules
  const colors = (kit.colors || []).filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex || '')).map((c) => ({ hex: c.hex.toLowerCase(), ...(text(c.name) ? { name: text(c.name) } : {}), ...(c.role ? { role: c.role } : {}), ...(text(c.meaning) ? { meaning: text(c.meaning) } : {}), ...(text(c.usage) ? { usage: text(c.usage) } : {}), ...(c.share ? { share: c.share } : {}), ...(text(c.print) ? { print: text(c.print) } : {}) }))
  if (colors.length) out.colors = colors
  const type = (kit.typography || []).filter((t) => text(t.family) || t.itemId).map((t) => ({ family: text(t.family) || '', ...(t.role ? { role: t.role } : {}), ...(t.itemId ? { itemId: t.itemId } : {}), ...(text(t.weights) ? { weights: text(t.weights) } : {}), ...(text(t.usage) ? { usage: text(t.usage) } : {}), ...(text(t.sample) ? { sample: text(t.sample) } : {}) }))
  if (type.length) out.typography = type
  for (const key of ['style', 'typeScale', 'coverItemId']) if (kit[key]) out[key] = kit[key]
  for (const key of ['version', 'contact']) if (text(kit[key])) out[key] = text(kit[key])
  if (kit.layout) out.layout = { ...kit.layout, note: text(kit.layout.note) || undefined }
  if (kit.applications) {
    const a = { ...(kit.applications.show ? { show: kit.applications.show } : {}) }
    for (const key of ['line', 'url', 'person', 'role']) if (text(kit.applications[key])) a[key] = text(kit.applications[key])
    out.applications = a
  }
  if (kit.drafts?.length) out.drafts = kit.drafts
  for (const key of ['imagery', 'patterns']) {
    const s = kit[key] || {}
    const o = {}
    if (text(s.description)) o.description = text(s.description)
    if (s.itemIds?.length) o.itemIds = s.itemIds
    if (key === 'imagery' && text(s.avoid)) o.avoid = text(s.avoid)
    if (Object.keys(o).length) out[key] = o
  }
  const use = (kit.rules || []).filter((r) => text(r.text)).map((r) => ({ kind: r.kind === 'dont' ? 'dont' : 'do', text: text(r.text), ...(r.itemId ? { itemId: r.itemId } : {}) }))
  if (use.length) out.rules = use
  return out
}

function StringList({ label, values, onChange, placeholder, max = 10 }) {
  const list = values || []
  return (
    <div>
      <span className="label">{label}</span>
      <div className="space-y-1.5">
        {list.map((v, i) => (
          <div key={i} className="flex gap-1.5">
            <input className="field !py-1.5" value={v} maxLength={200} placeholder={placeholder} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} />
            <button className="btn btn-quiet btn-icon shrink-0" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove line"><X size={15} /></button>
          </div>
        ))}
        {list.length < max && (
          <button className="btn btn-quiet btn-sm" onClick={() => onChange([...list, ''])}><Plus size={14} /> Add a line</button>
        )}
      </div>
    </div>
  )
}

function NamedList({ values, onChange, namePlaceholder, descPlaceholder, max, addLabel }) {
  const list = values || []
  return (
    <div className="space-y-2">
      {list.map((v, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] gap-1.5 border-l-2 border-line pl-2.5">
          <input className="field !py-1.5" value={v.name || ''} maxLength={60} placeholder={namePlaceholder} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <button className="btn btn-quiet btn-icon" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove"><X size={15} /></button>
          <textarea className="field !py-1.5 !min-h-0 col-span-2" rows={2} value={v.description || ''} maxLength={400} placeholder={descPlaceholder} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
        </div>
      ))}
      {list.length < max && <button className="btn btn-quiet btn-sm" onClick={() => onChange([...list, { name: '', description: '' }])}><Plus size={14} /> {addLabel}</button>}
    </div>
  )
}

function ItemPicker({ title, items, kinds, multiple, selected = [], max = 12, onClose, onPick }) {
  const [chosen, setChosen] = useState(selected)
  const usable = items.filter((i) => kinds.includes(i.media_type) && (i.media_type === 'font' || i.thumbnail_url))
  return (
    <Modal
      title={title}
      wide
      onClose={onClose}
      footer={multiple ? <button className="btn btn-primary" onClick={() => onPick(chosen)}>Use {chosen.length} selected</button> : null}
    >
      {usable.length === 0 ? (
        <p className="text-mute">{kinds.includes('font') ? 'There are no font files on the board yet. Upload a .ttf, .otf or .woff2 to the board first.' : 'There are no images on the board yet.'}</p>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {usable.map((it) => {
            const on = chosen.includes(it.id)
            return (
              <button
                key={it.id}
                onClick={() => {
                  if (!multiple) return onPick([it.id])
                  setChosen(on ? chosen.filter((id) => id !== it.id) : chosen.length < max ? [...chosen, it.id] : chosen)
                }}
                aria-pressed={on}
                className={`aspect-square rounded overflow-hidden bg-wall grid place-items-center text-xs p-1 ${on ? 'ring-[3px] ring-weld' : 'hover:ring-2 ring-line'}`}
                title={itemLabel(it)}
              >
                {it.thumbnail_url ? <img src={it.thumbnail_url} alt={itemLabel(it)} loading="lazy" className="w-full h-full object-cover" /> : <span className="break-all">{itemLabel(it)}</span>}
              </button>
            )
          })}
        </div>
      )}
    </Modal>
  )
}

function PickedItems({ ids, itemsById, onRemove }) {
  if (!ids?.length) return null
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      {ids.map((id) => {
        const it = itemsById.get(id)
        return (
          <span key={id} className="relative w-20 h-20 rounded overflow-hidden bg-wall">
            {it?.thumbnail_url && <img src={it.thumbnail_url} alt="" className="w-full h-full object-cover" />}
            <button className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-ink/75 text-white grid place-items-center" onClick={() => onRemove(id)} aria-label="Remove image"><X size={11} /></button>
          </span>
        )
      })}
    </div>
  )
}


// Adds a draft to what's there without touching anything already written.
// Returns the merged kit and which of its parts changed.
function fillEmpty(kit, draft) {
  const empty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
  const out = { ...kit }
  const filled = []
  for (const [key, value] of Object.entries(draft)) {
    if (empty(kit[key])) {
      out[key] = value
      filled.push(key)
    } else if (key === 'colors') {
      const notes = new Map(value.map((c) => [c.hex.toLowerCase(), c]))
      let touched = false
      out.colors = kit.colors.map((c) => {
        const n = notes.get(c.hex.toLowerCase())
        const add = n ? Object.fromEntries(Object.entries(n).filter(([k, v]) => empty(c[k]) && !empty(v))) : {}
        if (Object.keys(add).length) touched = true
        return { ...c, ...add }
      })
      if (touched) filled.push(key)
    } else if (typeof value === 'object' && !Array.isArray(value)) {
      const add = Object.fromEntries(Object.entries(value).filter(([k, v]) => empty(kit[key][k]) && !empty(v)))
      if (Object.keys(add).length) {
        out[key] = { ...kit[key], ...add }
        filled.push(key)
      }
    }
  }
  return { kit: out, filled }
}

const PART_NAMES = { name: 'the name', tagline: 'the line', story: 'the story', audience: 'the audience', values: 'values', voice: 'voice', logos: 'logos', colors: 'colours', typography: 'typefaces', imagery: 'pictures', patterns: 'patterns', rules: 'rules' }
const listWords = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`)

function DraftDialog({ project, projectId, onClose, onDraft }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => {
    api.aiStatus(projectId).then(setStatus).catch(() => setStatus({ directionNotes: {} }))
  }, [projectId])
  const run = async (ai) => {
    setBusy(ai ? 'ai' : 'plain')
    setError(null)
    try {
      onDraft(await api.draftBrand(projectId, ai))
      onClose()
    } catch (err) {
      setError(err.message)
      setBusy(null)
    }
  }
  const hasKey = status?.directionNotes?.available
  const allowed = hasKey && status.aiEnabled
  return (
    <Modal title="Start from what you have" onClose={onClose}>
      <div className="space-y-5">
        <p className="text-mute">Either way, only empty fields are filled. Nothing you’ve written changes.</p>
        <div>
          <button className="btn btn-primary w-full" disabled={Boolean(busy)} onClick={() => run(false)}>{busy === 'plain' ? 'Gathering…' : 'Gather it from this project'}</button>
          <p className="hint mt-1.5">Colours from the wall, fonts and logos you’ve uploaded, audience and tone from the brief. Nothing leaves this server.</p>
        </div>
        <div className="border-t border-line pt-5">
          <button className="btn btn-plain w-full" disabled={Boolean(busy) || !allowed} onClick={() => run(true)}><WandSparkles size={15} /> {busy === 'ai' ? 'Writing, about half a minute…' : 'Write a first draft too'}</button>
          <p className="hint mt-1.5">
            {!status ? 'Checking…' : !hasKey ? 'This server has no AI key, so the words are yours to write.' : allowed ? 'A language model writes the story, values, voice and colour notes from your brief, notes and direction. Text only, no images are sent. Each part stays marked as a draft until you’ve checked it.' : (
              <>
                AI is off for this project.{' '}
                {project.role === 'owner' ? <button className="underline" onClick={() => navigate(`/p/${projectId}/direction`)}>Switch it on under Direction</button> : 'Its owner can switch it on.'}
              </>
            )}
          </p>
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Modal>
  )
}

const STYLES = [
  ['gridded', 'Gridded', 'Rules, columns, everything lined up.'],
  ['quiet', 'Quiet', 'Small titles, a lot of paper.'],
  ['loud', 'Loud', 'Full colour, enormous type.'],
]
function StyleThumb({ kind }) {
  return (
    <svg viewBox="0 0 64 36" className="w-full rounded-[3px] block" aria-hidden="true">
      {kind === 'gridded' && <><rect width="64" height="36" fill="#17332d" /><path d="M4 0v36M18 0v36M32 0v36M46 0v36M60 0v36" stroke="#fcfcfa" strokeOpacity=".25" strokeWidth=".5" /><path d="M4 5h9M32 5h10" stroke="#fcfcfa" strokeWidth="1.4" /><path d="M4 30h34" stroke="#fcfcfa" strokeWidth="6" /></>}
      {kind === 'quiet' && <><rect width="64" height="36" fill="#f3f2ec" /><circle cx="28" cy="17" r="3.4" fill="#17332d" /><path d="M34 17h7" stroke="#17332d" strokeWidth="2.6" /><path d="M4 32h8M52 32h8" stroke="#17332d" strokeWidth="1" /></>}
      {kind === 'loud' && <><rect width="64" height="36" fill="#f0b90b" /><circle cx="49" cy="10" r="20" fill="#17332d" /><path d="M3 29h40" stroke="#16201d" strokeWidth="9" /></>}
    </svg>
  )
}

const PARTS = [
  { id: 'brand', label: 'Brand', done: (k) => k.story && k.values?.length, title: 'The brand', hint: 'Why it exists, who it’s for, what it won’t trade away.' },
  { id: 'voice', label: 'Voice', done: (k) => k.voice?.summary && k.voice?.weSay?.length, title: 'Voice', hint: 'How it talks. Real lines do more than adjectives.' },
  { id: 'logo', label: 'Logo', done: (k) => k.logos?.length, title: 'Logo', hint: 'Upload the files to the board first. SVG or PNG with a transparent background lets the guide draw the reversed and one-ink versions for you.' },
  { id: 'colour', label: 'Colour', done: (k) => k.colors?.length > 1 && k.colors.some((c) => c.usage), title: 'Colour', hint: 'A colour without a job gets misused, so give each one a job and a share.' },
  { id: 'type', label: 'Type', done: (k) => k.typography?.length, title: 'Type', hint: 'Link the font files and the whole guide sets itself in them.' },
  { id: 'layout', label: 'Layout', done: (k) => k.layout, title: 'Layout', hint: 'The grid things hang from.' },
  { id: 'imagery', label: 'Pictures', done: (k) => k.imagery?.itemIds?.length || k.imagery?.description, title: 'Pictures and pattern', hint: 'What to look for, with examples from the board.' },
  { id: 'use', label: 'In use', done: (k) => k.applications?.show?.length, title: 'In use', hint: 'The identity on real things, drawn from everything above.' },
  { id: 'rules', label: 'Rules', done: (k) => k.rules?.length, title: 'Using it', hint: 'What someone needs to know when you’re not in the room.' },
  { id: 'cover', label: 'Cover', done: (k) => k.style, title: 'Look and cover', hint: 'How the guide itself is laid out.' },
]
// Which part a field belongs to, for clearing its draft mark once edited.
const DRAFTABLE = ['tagline', 'story', 'values', 'voice', 'colors', 'imagery', 'rules']

// The brand guide: a form on one side, the finished pages on the other.
export default function BrandKit({ project, projectId, items, canEdit }) {
  const toast = useToast()
  const [kit, setKit] = useState(null)
  const [error, setError] = useState(null)
  const [status, setStatus] = useState('idle')
  const [mode, setMode] = useState(canEdit ? 'edit' : 'view')
  const [part, setPart] = useState('brand')
  const [picker, setPicker] = useState(null)
  const [drafting, setDrafting] = useState(false)
  const [asking, setAsking] = useState(false)
  const timer = useRef(null)
  const latest = useRef(null)
  const synced = useRef({})
  const waiting = useRef(false)
  const preview = useRef(null)
  const itemCount = useRef(items.length)
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const cleaned = useMemo(() => (kit ? clean(kit) : null), [kit])
  // Typing stays instant; the pages catch up a beat later.
  const shown = useDeferredValue(cleaned) || cleaned

  useEffect(() => {
    let live = true
    api
      .brand(projectId)
      .then((res) => {
        if (!live) return
        latest.current = res.data || {}
        synced.current = latest.current
        setKit(latest.current)
        if (canEdit && itemCount.current > 0 && isKitEmpty(res.data)) setDrafting(true)
      })
      .catch((err) => live && setError(err.message))
    return () => {
      live = false
    }
  }, [projectId, canEdit])

  // Leaving the tab with a save still waiting sends it straight away.
  const flush = useRef(() => {})
  useEffect(() => () => flush.current(), [])

  async function takeTheirs() {
    const theirs = (await api.brand(projectId)).data || {}
    const both = mergeKeys(synced.current, latest.current, theirs)
    synced.current = theirs
    latest.current = both
    setKit(both)
  }
  useElsewhere(projectId, 'brand', () => latest.current && !waiting.current && !document.activeElement?.closest('input, textarea'), takeTheirs)

  function save(next) {
    latest.current = next
    waiting.current = true
    setKit(next)
    setStatus('saving')
    clearTimeout(timer.current)
    const send = async () => {
      flush.current = () => {}
      try {
        const put = async () => {
          const sent = latest.current
          await api.saveBrand(projectId, clean(sent))
          synced.current = sent
          waiting.current = latest.current !== sent
        }
        await put().catch(async (err) => {
          if (err.code !== 'CHANGED_ELSEWHERE') throw err
          await takeTheirs()
          await put()
          toast('Someone else changed the guide too. Both sets of changes are in.')
        })
        setStatus('saved')
        setError(null)
      } catch (err) {
        setStatus('error')
        setError(err.message)
      }
    }
    flush.current = () => {
      clearTimeout(timer.current)
      send()
    }
    timer.current = setTimeout(send, 800)
  }
  function update(changes) {
    const drafts = (latest.current.drafts || []).filter((d) => !(d in changes))
    save({ ...latest.current, ...changes, drafts })
  }

  function openPart(id) {
    setPart(id)
    if (mode === 'edit') setTimeout(() => preview.current?.querySelector(`[data-part="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)
  }

  function applyDraft({ kit: draft, from, model, drafted = [] }) {
    const merged = fillEmpty(latest.current, draft)
    if (!merged.filled.length) return toast('There was nothing new to fill in.')
    const defaults = {}
    if (!merged.kit.layout) defaults.layout = { columns: 12, margin: 6, gutter: 2 }
    if (!merged.kit.typeScale && merged.kit.typography?.length) defaults.typeScale = { base: 16, ratio: 1.33 }
    if (!merged.kit.applications?.show) defaults.applications = { ...merged.kit.applications, show: DEFAULT_APPS }
    if (!merged.kit.style) defaults.style = 'gridded'
    const drafts = [...new Set([...(latest.current.drafts || []), ...merged.filled.filter((f) => drafted.includes(f) && DRAFTABLE.includes(f))])]
    save({ ...merged.kit, ...defaults, drafts })
    const names = merged.filled.map((f) => PART_NAMES[f]).filter(Boolean)
    toast(model ? `Drafted ${listWords(names)}. Check each one before you share it.` : `Filled in ${listWords(names)}${from?.colors ? ', with colours read from the wall' : ''}.`)
  }

  // The assistant's changes go in like anyone else's; what they replaced comes
  // back so it can offer to undo.
  function applyAsked(changes) {
    const now = latest.current
    const before = Object.fromEntries([...Object.keys(changes), 'drafts'].map((k) => [k, now[k]]))
    save({ ...now, ...changes, drafts: 'drafts' in changes ? changes.drafts : [...new Set([...(now.drafts || []), ...Object.keys(changes).filter((k) => DRAFTABLE.includes(k))])] })
    return before
  }

  async function pullColours() {
    try {
      const digest = await api.digest(projectId)
      const have = new Set((latest.current.colors || []).map((c) => c.hex.toLowerCase()))
      const add = digest.palette.filter((c) => !have.has(c.hex.toLowerCase())).map((c) => ({ hex: c.hex, name: c.name }))
      if (!add.length) return setError(digest.palette.length ? 'The wall’s colours are already in the guide.' : 'There are no analysed images on the board to take colours from yet.')
      update({ colors: [...(latest.current.colors || []), ...add].slice(0, 16) })
    } catch (err) {
      setError(err.message)
    }
  }

  if (!kit) return <div className="h-full grid place-items-center">{error ? <ErrorNote>{error}</ErrorNote> : <Spinner />}</div>

  const empty = isKitEmpty(cleaned)
  const active = PARTS.find((p) => p.id === part)
  const done = PARTS.filter((p) => p.done(cleaned)).length
  const partDrafts = { brand: ['tagline', 'story', 'values'], voice: ['voice'], colour: ['colors'], imagery: ['imagery'], rules: ['rules'] }
  const flagged = (id) => (partDrafts[id] || []).filter((d) => kit.drafts?.includes(d))

  return (
    <div className="h-full flex flex-col print-flow">
      <div className="shrink-0 flex items-center gap-x-3 gap-y-2 flex-wrap px-4 sm:px-6 py-3 border-b border-line bg-paper no-print">
        <h2 className="text-[1.35rem] mr-1">Brand guide</h2>
        <span className="text-xs text-mute" aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : canEdit ? `${done} of ${PARTS.length} parts filled in` : ''}</span>
        <div className="flex-1" />
        {canEdit && (
          <>
            <button className="btn btn-plain btn-sm" onClick={() => setDrafting(true)}><Images size={14} /> Fill from the board</button>
            <button className="btn btn-plain btn-sm" onClick={() => setAsking(!asking)} aria-pressed={asking}><WandSparkles size={14} /> Say what to change</button>
            <div className="flex rounded-full border-[1.5px] border-line overflow-hidden bg-paper text-sm" role="group" aria-label="View">
              <button className={`px-3 h-8 flex items-center gap-1.5 transition-colors ${mode === 'edit' ? 'bg-spruce text-paper' : 'text-mute'}`} onClick={() => setMode('edit')} aria-pressed={mode === 'edit'}><PencilLine size={14} /> Edit</button>
              <button className={`px-3 h-8 flex items-center gap-1.5 transition-colors ${mode === 'view' ? 'bg-spruce text-paper' : 'text-mute'}`} onClick={() => setMode('view')} aria-pressed={mode === 'view'}><Eye size={14} /> Read</button>
            </div>
          </>
        )}
      </div>
      {error && <div className="px-4 sm:px-6 pt-3 no-print"><ErrorNote>{error}</ErrorNote></div>}

      {mode === 'view' ? (
        <div className="flex-1 min-h-0 overflow-y-auto scroll-thin print-flow">
          <div className="max-w-[1240px] mx-auto px-4 sm:px-8 py-6 print-bare">
            {empty ? <p className="text-mute py-16 text-center">Nothing has been written into this guide yet.</p> : (
              <>
                {canEdit && <p className="hint mb-4 max-w-[46rem] no-print">For a small client this can be the guide you send. For a bigger one, treat it as the building block: agree the decisions here, then draw the final guide in your own layout.</p>}
                <Guide kit={shown} itemsById={itemsById} fallbackName={project.name} />
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex print-flow">
          <div className="w-full lg:w-[430px] shrink-0 flex min-h-0 bg-paper lg:border-r border-line no-print">
            <nav className="w-[5.6rem] shrink-0 border-r border-line overflow-y-auto scroll-thin py-3 flex flex-col" aria-label="Parts of the guide">
              {PARTS.map((p, i) => {
                const on = p.id === part
                const ok = p.done(cleaned)
                return (
                  <button key={p.id} onClick={() => openPart(p.id)} aria-current={on || undefined} className={`relative text-left pl-6 pr-1 py-2 text-[13px] ${on ? 'font-semibold text-ink' : 'text-mute hover:text-ink'}`}>
                    {i < PARTS.length - 1 && <span className={`absolute left-[13px] top-1/2 h-full ${ok ? 'w-[2px] bg-weld' : 'stitch-v text-line'}`} />}
                    <span className={`absolute left-[9px] top-1/2 -translate-y-1/2 w-[10px] h-[10px] rounded-full border-2 transition-all ${ok ? 'bg-weld border-weld' : 'bg-paper border-line'} ${on ? 'ring-[3px] ring-weld/30' : ''}`} />
                    {p.label}
                    {flagged(p.id).length > 0 && <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-madder align-middle" title="Has a draft to check" />}
                  </button>
                )
              })}
            </nav>
            <div className="flex-1 min-w-0 overflow-y-auto scroll-thin px-4 py-4 pb-24">
              <div key={part} className="anim-rise">
                <h3 className="text-[1.45rem]">{active.title}</h3>
                <p className="hint mt-1 mb-4">{active.hint}</p>
                {flagged(part).length > 0 && (
                  <div className="bg-weld-soft rounded-lg px-3 py-2.5 mb-4 text-sm flex items-start gap-3">
                    <span className="flex-1">A language model wrote {listWords(flagged(part).map((d) => PART_NAMES[d]))}. Read it as a suggestion.</span>
                    <button className="btn btn-plain btn-sm shrink-0" onClick={() => save({ ...latest.current, drafts: kit.drafts.filter((d) => !flagged(part).includes(d)) })}><Check size={14} /> Checked</button>
                  </div>
                )}
                <PartForm part={part} kit={kit} project={project} items={items} itemsById={itemsById} update={update} setPicker={setPicker} pullColours={pullColours} />
              </div>
            </div>
          </div>
          <div ref={preview} className="hidden lg:block flex-1 min-w-0 overflow-y-auto scroll-thin print-flow">
            <div className="px-6 py-5 print-bare">
              {empty ? (
                <div className="h-[60vh] grid place-items-center text-center">
                  <p className="text-mute max-w-xs">The pages appear here as you fill in the left side. A page only exists once there’s something to put on it.</p>
                </div>
              ) : (
                <Guide kit={shown} itemsById={itemsById} fallbackName={project.name} rail={false} />
              )}
            </div>
          </div>
        </div>
      )}

      {asking && canEdit && (
        <Assistant
          project={project}
          projectId={projectId}
          current={() => clean(latest.current)}
          onApply={applyAsked}
          onShow={(id) => {
            setPart(id)
            setTimeout(() => document.querySelector(`.guide [data-part="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
          }}
          onClose={() => setAsking(false)}
        />
      )}
      {drafting && <DraftDialog project={project} projectId={projectId} onClose={() => setDrafting(false)} onDraft={applyDraft} />}
      {picker && (
        <ItemPicker
          {...picker}
          items={items}
          onClose={() => setPicker(null)}
          onPick={(ids) => {
            picker.onPick(ids)
            setPicker(null)
          }}
        />
      )}
    </div>
  )
}

function Num({ label, value, onChange, min, max, step = 1, unit }) {
  return (
    <label className="block">
      <span className="label flex justify-between"><span>{label}</span><span className="font-normal text-mute tabular-nums">{value}{unit}</span></span>
      <input type="range" className="ml-range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}
const Text = ({ label, value, onChange, area, ...rest }) => (
  <label className="block">
    <span className="label">{label}</span>
    {area ? <textarea className="field !min-h-24" value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} /> : <input className="field !py-1.5" value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest} />}
  </label>
)

function PartForm({ part, kit, project, itemsById, update, setPicker, pullColours }) {
  const voice = kit.voice || {}
  const setVoice = (c) => update({ voice: { ...voice, ...c } })
  const lr = kit.logoRules || {}
  const setLogo = (c) => update({ logoRules: { ...lr, ...c } })

  if (part === 'brand') {
    return (
      <div className="space-y-4">
        <Text label="Name" value={kit.name} maxLength={120} placeholder={project.name} onChange={(name) => update({ name })} />
        <Text label="Line that sums it up" value={kit.tagline} maxLength={200} onChange={(tagline) => update({ tagline })} />
        <Text area label="The story" value={kit.story} maxLength={3000} placeholder="Why it exists, in the plainest words you can find." onChange={(story) => update({ story })} />
        <Text area label="Who it’s for" value={kit.audience} maxLength={2000} onChange={(audience) => update({ audience })} />
        <div>
          <span className="label">What it stands for</span>
          <NamedList values={kit.values} onChange={(values) => update({ values })} namePlaceholder="A value" descPlaceholder="What that means in practice" max={8} addLabel="Add a value" />
        </div>
      </div>
    )
  }
  if (part === 'voice') {
    return (
      <div className="space-y-5">
        <Text area label="In a sentence or two" value={voice.summary} maxLength={1000} onChange={(summary) => setVoice({ summary })} />
        <div>
          <span className="label">Traits</span>
          <NamedList values={voice.traits} onChange={(traits) => setVoice({ traits })} namePlaceholder="Plain-spoken" descPlaceholder="Short words. No jargon the customer wouldn’t use." max={6} addLabel="Add a trait" />
        </div>
        <StringList label="We’d write" values={voice.weSay} onChange={(weSay) => setVoice({ weSay })} placeholder="A line the brand would write" />
        <StringList label="We wouldn’t" values={voice.weDontSay} onChange={(weDontSay) => setVoice({ weDontSay })} placeholder="A line it never would" />
      </div>
    )
  }
  if (part === 'logo') {
    const misuse = lr.misuse || Object.keys(MISUSE_LABELS)
    return (
      <div className="space-y-5">
        <div className="space-y-3">
          {(kit.logos || []).map((logo, i) => {
            const it = itemsById.get(logo.itemId)
            const set = (c) => update({ logos: kit.logos.map((l, j) => (j === i ? { ...l, ...c } : l)) })
            return (
              <div key={i} className="grid grid-cols-[5.5rem_1fr] gap-3 items-start border border-line rounded-lg p-2.5">
                <div>
                  <div className={`aspect-[4/3] rounded grid place-items-center p-2 ${logo.background ? '' : 'checker'}`} style={{ background: logo.background || undefined }}>
                    {it?.thumbnail_url ? <img src={it.thumbnail_url} alt="" className="max-w-full max-h-full object-contain" /> : <span className="text-[11px] text-mute text-center">Not on the board</span>}
                  </div>
                  <label className="flex items-center gap-1.5 text-xs text-mute mt-1.5">
                    <input type="color" value={logo.background || '#ffffff'} onChange={(e) => set({ background: e.target.value })} className="w-7 h-6 rounded border border-line bg-paper p-0.5" aria-label="Background colour" /> behind it
                  </label>
                </div>
                <div className="space-y-1.5 min-w-0">
                  <input className="field !py-1.5" value={logo.label || ''} maxLength={80} placeholder="Primary, Mark only…" onChange={(e) => set({ label: e.target.value })} aria-label="Which version" />
                  <input className="field !py-1.5" value={logo.usage || ''} maxLength={400} placeholder="When to use it" onChange={(e) => set({ usage: e.target.value })} aria-label="When to use it" />
                  <div className="flex justify-between text-xs text-mute">
                    {i > 0 ? <button className="underline" onClick={() => update({ logos: [logo, ...kit.logos.filter((_, j) => j !== i)] })}>Make it the main one</button> : <span>The main one</span>}
                    <button className="underline" onClick={() => update({ logos: kit.logos.filter((_, j) => j !== i) })}>Remove</button>
                  </div>
                </div>
              </div>
            )
          })}
          {(kit.logos || []).length < 12 && <button className="btn btn-plain btn-sm" onClick={() => setPicker({ title: 'Choose a logo from the board', kinds: ['image'], multiple: false, onPick: ([id]) => update({ logos: [...(kit.logos || []), { itemId: id }] }) })}><Plus size={14} /> Add a logo from the board</button>}
        </div>
        <Num label="Clear space, as a share of its height" value={Math.round((lr.clearRatio || 0.5) * 100)} unit="%" min={10} max={150} step={5} onChange={(v) => setLogo({ clearRatio: v / 100 })} />
        <div className="grid grid-cols-2 gap-4">
          <Num label="Smallest on screen" value={lr.minPx || 24} unit=" px" min={8} max={120} onChange={(minPx) => setLogo({ minPx })} />
          <Num label="Smallest in print" value={lr.minMm || 8} unit=" mm" min={3} max={40} onChange={(minMm) => setLogo({ minMm })} />
        </div>
        <Text label="Clear space, in your words" value={lr.clearSpace} maxLength={400} placeholder="Leave empty and the guide writes it from the sliders" onChange={(clearSpace) => setLogo({ clearSpace })} />
        <Text label="Smallest size, in your words" value={lr.minSize} maxLength={200} placeholder="14mm stamped, 28px on screen" onChange={(minSize) => setLogo({ minSize })} />
        <div>
          <span className="label">Mistakes to show</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(MISUSE_LABELS).map(([k, label]) => {
              const on = misuse.includes(k)
              return <button key={k} aria-pressed={on} onClick={() => setLogo({ misuse: on ? misuse.filter((m) => m !== k) : [...misuse, k] })} className={`chip transition-colors ${on ? '!bg-spruce text-paper' : ''}`}>{label.replace('Don’t ', '')}</button>
            })}
          </div>
        </div>
        <StringList label="Anything else it should never have done to it" values={lr.donts} onChange={(donts) => setLogo({ donts })} placeholder="Set it on a photograph" />
      </div>
    )
  }
  if (part === 'colour') {
    return (
      <div className="space-y-3">
        {(kit.colors || []).map((c, i) => {
          const set = (ch) => update({ colors: kit.colors.map((x, j) => (j === i ? { ...x, ...ch } : x)) })
          const move = (d) => {
            const next = [...kit.colors]
            next.splice(i + d, 0, next.splice(i, 1)[0])
            update({ colors: next })
          }
          return (
            <div key={i} className="border border-line rounded-lg p-2.5 space-y-1.5">
              <div className="grid grid-cols-[2.6rem_1fr_auto] gap-1.5 items-center">
                <input type="color" value={isHex(c.hex) ? c.hex : '#000000'} onChange={(e) => set({ hex: e.target.value })} className="w-10 h-9 rounded-lg border-[1.5px] border-line bg-paper p-0.5" aria-label="Colour" />
                <input className="field !py-1.5" value={c.name || ''} maxLength={60} placeholder="Name" onChange={(e) => set({ name: e.target.value })} aria-label="Colour name" />
                <button className="btn btn-quiet btn-icon" onClick={() => update({ colors: kit.colors.filter((_, j) => j !== i) })} aria-label="Remove colour"><X size={15} /></button>
              </div>
              <div className="flex items-center gap-2 text-xs text-mute tabular-nums">
                <input className="field !py-1 !px-2 !w-24 !text-xs" value={c.hex} maxLength={7} onChange={(e) => set({ hex: e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}` })} aria-label="Hex value" />
                <select className="field !py-1 !px-1.5 !w-28 !text-xs" value={c.role || ''} onChange={(e) => set({ role: e.target.value || undefined })} aria-label="Role">
                  <option value="">Role</option>
                  <option value="primary">Primary</option>
                  <option value="secondary">Secondary</option>
                  <option value="accent">Accent</option>
                  <option value="neutral">Neutral</option>
                </select>
                <span className="flex-1" />
                {i > 0 && <button className="underline" onClick={() => move(-1)}>Up</button>}
                {i < kit.colors.length - 1 && <button className="underline" onClick={() => move(1)}>Down</button>}
              </div>
              <input className="field !py-1.5" value={c.meaning || ''} maxLength={300} placeholder="What it stands for" onChange={(e) => set({ meaning: e.target.value })} aria-label="What it stands for" />
              <input className="field !py-1.5" value={c.usage || ''} maxLength={300} placeholder="Where it’s used" onChange={(e) => set({ usage: e.target.value })} aria-label="Where it’s used" />
              <div className="grid grid-cols-[1fr_8rem] gap-3 items-end">
                <Num label="Share of a layout" value={shareOf(c)} min={1} max={100} onChange={(share) => set({ share })} />
                <input className="field !py-1.5" value={c.print || ''} maxLength={40} placeholder="Print ink" title="A spot colour or paint reference, if there is one" onChange={(e) => set({ print: e.target.value })} aria-label="Print reference" />
              </div>
            </div>
          )
        })}
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-plain btn-sm" onClick={pullColours}><Pipette size={14} /> Take colours from the wall</button>
          {(kit.colors || []).length < 16 && <button className="btn btn-quiet btn-sm" onClick={() => update({ colors: [...(kit.colors || []), { hex: '#17332d' }] })}><Plus size={14} /> Add a colour</button>}
        </div>
      </div>
    )
  }
  if (part === 'type') {
    const scale = kit.typeScale || { base: 16, ratio: 1.25 }
    return (
      <div className="space-y-3">
        {(kit.typography || []).map((t, i) => {
          const set = (ch) => update({ typography: kit.typography.map((x, j) => (j === i ? { ...x, ...ch } : x)) })
          const font = t.itemId ? itemsById.get(t.itemId) : null
          return (
            <div key={i} className="border border-line rounded-lg p-2.5 space-y-1.5">
              <div className="grid grid-cols-[1fr_7.5rem] gap-1.5">
                <input className="field !py-1.5" value={t.family || ''} maxLength={80} placeholder="Typeface name" onChange={(e) => set({ family: e.target.value })} aria-label="Typeface name" />
                <select className="field !py-1.5 !px-2" value={t.role || ''} onChange={(e) => set({ role: e.target.value || undefined })} aria-label="Used for">
                  <option value="">Used for…</option>
                  <option value="display">Headlines</option>
                  <option value="body">Text</option>
                  <option value="accent">Accents</option>
                </select>
              </div>
              <input className="field !py-1.5" value={t.weights || ''} maxLength={120} placeholder="Weights (Regular, Semibold…)" onChange={(e) => set({ weights: e.target.value })} aria-label="Weights" />
              <input className="field !py-1.5" value={t.usage || ''} maxLength={400} placeholder="Rules: sizes, tracking, where it never goes" onChange={(e) => set({ usage: e.target.value })} aria-label="Rules" />
              <input className="field !py-1.5" value={t.sample || ''} maxLength={200} placeholder="Words to show it with" onChange={(e) => set({ sample: e.target.value })} aria-label="Sample" />
              <div className="flex items-center justify-between gap-2 text-xs text-mute">
                <span className="truncate">{font ? font.file_name || itemLabel(font) : 'No font file linked'}</span>
                <span className="flex gap-3 shrink-0">
                  <button className="underline" onClick={() => setPicker({ title: 'Choose a font file from the board', kinds: ['font'], multiple: false, onPick: ([id]) => set({ itemId: id, family: t.family || (itemsById.get(id)?.file_name || '').replace(/\.[a-z0-9]+$/i, '') }) })}>{font ? 'Change file' : 'Link the file'}</button>
                  <button aria-label="Remove typeface" onClick={() => update({ typography: kit.typography.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
                </span>
              </div>
            </div>
          )
        })}
        {(kit.typography || []).length < 6 && <button className="btn btn-plain btn-sm" onClick={() => update({ typography: [...(kit.typography || []), { family: '', role: ['display', 'body', 'accent'][kit.typography?.length || 0] }] })}><Plus size={14} /> Add a typeface</button>}
        <div className="pt-3 space-y-4 border-t border-line">
          <Num label="Text size" value={scale.base} unit=" px" min={12} max={22} onChange={(base) => update({ typeScale: { ...scale, base } })} />
          <Num label="Each size is this much bigger" value={scale.ratio} unit="×" min={1.1} max={1.6} step={0.01} onChange={(ratio) => update({ typeScale: { ...scale, ratio } })} />
        </div>
      </div>
    )
  }
  if (part === 'layout') {
    const l = kit.layout || { columns: 12, margin: 6, gutter: 2 }
    const set = (c) => update({ layout: { ...l, ...c } })
    return (
      <div className="space-y-5">
        <Num label="Columns" value={l.columns || 12} min={2} max={16} onChange={(columns) => set({ columns })} />
        <Num label="Margins" value={l.margin ?? 6} unit="%" min={1} max={15} step={0.5} onChange={(margin) => set({ margin })} />
        <Num label="Gutters" value={l.gutter ?? 2} unit="%" min={0} max={6} step={0.5} onChange={(gutter) => set({ gutter })} />
        <Text area label="How to use it" value={l.note} maxLength={600} placeholder="Things line up on columns. Leave some of them empty." onChange={(note) => set({ note })} />
        {!kit.layout && <button className="btn btn-plain btn-sm" onClick={() => set({})}><Plus size={14} /> Add this page to the guide</button>}
      </div>
    )
  }
  if (part === 'imagery') {
    return (
      <div className="space-y-7">
        {['imagery', 'patterns'].map((key) => {
          const s = kit[key] || {}
          const set = (ch) => update({ [key]: { ...s, ...ch } })
          return (
            <div key={key}>
              <Text area label={key === 'imagery' ? 'What pictures look like' : 'Pattern and texture'} value={s.description} maxLength={key === 'imagery' ? 1500 : 1000} placeholder={key === 'imagery' ? 'Natural light, people mid-task, never posed…' : 'Where the pattern comes from and how big it runs'} onChange={(description) => set({ description })} />
              <PickedItems ids={s.itemIds} itemsById={itemsById} onRemove={(id) => set({ itemIds: s.itemIds.filter((x) => x !== id) })} />
              <button className="btn btn-plain btn-sm mt-3" onClick={() => setPicker({ title: 'Choose examples from the board', kinds: ['image', 'link', 'video'], multiple: true, selected: s.itemIds || [], onPick: (itemIds) => set({ itemIds }) })}><Plus size={14} /> Choose from the board</button>
              {key === 'imagery' && <div className="mt-4"><Text label="Avoid" value={s.avoid} maxLength={800} placeholder="Stock handshakes, heavy filters…" onChange={(avoid) => set({ avoid })} /></div>}
            </div>
          )
        })}
      </div>
    )
  }
  if (part === 'use') {
    const a = kit.applications || {}
    const show = a.show || []
    const set = (c) => update({ applications: { ...a, ...c } })
    return (
      <div className="space-y-5">
        <div className="space-y-1">
          {Object.entries(ART).map(([k, art]) => {
            const on = show.includes(k)
            return (
              <label key={k} className="flex items-center gap-3 py-1.5 cursor-pointer">
                <input type="checkbox" className="w-4 h-4 accent-[#17332d]" checked={on} onChange={() => set({ show: on ? show.filter((x) => x !== k) : DEFAULT_APPS.filter((x) => x === k || show.includes(x)) })} />
                <span>{art.label}</span>
              </label>
            )
          })}
        </div>
        <Text label="Headline to use on them" value={a.line} maxLength={120} placeholder={kit.tagline || 'A line the brand would put on a poster'} onChange={(line) => set({ line })} />
        <Text label="Web address" value={a.url} maxLength={120} onChange={(url) => set({ url })} />
        <div className="grid grid-cols-2 gap-3">
          <Text label="Name on the card" value={a.person} maxLength={80} onChange={(person) => set({ person })} />
          <Text label="Their role" value={a.role} maxLength={80} onChange={(role) => set({ role })} />
        </div>
      </div>
    )
  }
  if (part === 'rules') {
    return (
      <div>
        <div className="space-y-2">
          {(kit.rules || []).map((r, i) => {
            const set = (ch) => update({ rules: kit.rules.map((x, j) => (j === i ? { ...x, ...ch } : x)) })
            return (
              <div key={i} className="grid grid-cols-[5.2rem_1fr_auto] gap-1.5">
                <select className="field !py-1.5 !px-2" value={r.kind} onChange={(e) => set({ kind: e.target.value })} aria-label="Do or don’t">
                  <option value="do">Do</option>
                  <option value="dont">Don’t</option>
                </select>
                <textarea rows={2} className="field !py-1.5 !min-h-0" value={r.text || ''} maxLength={300} onChange={(e) => set({ text: e.target.value })} placeholder={r.kind === 'do' ? 'Give the logo room' : 'Put text over faces'} aria-label="Rule" />
                <button className="btn btn-quiet btn-icon" onClick={() => update({ rules: kit.rules.filter((_, j) => j !== i) })} aria-label="Remove rule"><X size={15} /></button>
              </div>
            )
          })}
        </div>
        <div className="flex gap-2 mt-3">
          <button className="btn btn-plain btn-sm" onClick={() => update({ rules: [...(kit.rules || []), { kind: 'do', text: '' }] })}><Plus size={14} /> Add a do</button>
          <button className="btn btn-plain btn-sm" onClick={() => update({ rules: [...(kit.rules || []), { kind: 'dont', text: '' }] })}><Plus size={14} /> Add a don’t</button>
        </div>
      </div>
    )
  }
  const cover = itemsById.get(kit.coverItemId)
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Layout style">
        {STYLES.map(([id, label, hint]) => {
          const on = (kit.style || 'gridded') === id
          return (
            <button key={id} aria-pressed={on} onClick={() => update({ style: id })} className={`flex flex-col justify-start text-left rounded-lg p-1.5 border-[1.5px] transition-colors ${on ? 'border-ink' : 'border-line hover:border-mute'}`} title={hint}>
              <StyleThumb kind={id} />
              <span className="block text-sm font-semibold mt-1.5">{label}</span>
              <span className="block text-xs text-mute leading-snug">{hint}</span>
            </button>
          )
        })}
      </div>
      <div>
        <span className="label">Picture on the cover</span>
        {cover && <img src={cover.thumbnail_url} alt="" className="h-24 rounded mb-2" />}
        <div className="flex gap-2">
          <button className="btn btn-plain btn-sm" onClick={() => setPicker({ title: 'Choose a cover picture', kinds: ['image', 'link', 'video'], multiple: false, onPick: ([coverItemId]) => update({ coverItemId }) })}>{cover ? 'Change it' : 'Choose from the board'}</button>
          {cover && <button className="btn btn-quiet btn-sm" onClick={() => update({ coverItemId: null })}>No picture</button>}
        </div>
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Text label="Version" value={kit.version} maxLength={20} placeholder="1.0" onChange={(version) => update({ version })} />
        <Text label="Who to ask" value={kit.contact} maxLength={200} placeholder="An email address" onChange={(contact) => update({ contact })} />
      </div>
    </div>
  )
}
