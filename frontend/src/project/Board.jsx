import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Camera, ChevronsLeft, ChevronsRight, Columns3, Import, Layers2, Maximize2, Minimize2, NotebookPen, Plus, Quote, Search, Upload, X } from 'lucide-react'
import { api } from '../api'
import { navigate } from '../router'
import { ErrorNote, Modal, Spinner, useToast } from '../ui'
import { threadFor } from '../lib/util'
import { readyWhen } from '../lib/ready'
import { morph, rearrange } from '../lib/motion'
import ItemCard from './ItemCard'
import Notes from './Notes'
import { tourSeen } from './Tour'

const ItemViewer = readyWhen(() => import('./ItemViewer'))
const Table = readyWhen(() => import('./Table'))
const ImportDialog = lazy(() => import('./ImportDialog'))
const SayWhy = readyWhen(() => import('./SayWhy'))
const Tour = lazy(() => import('./Tour'))

const VIEW_KEY = 'moodloom_view'
const LAYOUT_KEY = 'moodloom_layout'
function readLayout() {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY)
    return ['split', 'notes', 'board'].includes(saved) ? saved : 'split'
  } catch {
    return 'split'
  }
}

// The category tabs. Each category is a thread with its own dye colour.
function Threads({ categories, items, active, onSelect, canEdit, onCreate, onRename, onDelete }) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(null)
  const counts = useMemo(() => {
    const map = new Map()
    for (const it of items) map.set(it.category_id ?? 'loose', (map.get(it.category_id ?? 'loose') || 0) + 1)
    return map
  }, [items])
  const loose = counts.get('loose') || 0

  const tab = (key, label, count, color, extra) => {
    const on = active === key
    return (
      <span key={key} className="relative group/tab shrink-0">
        <button
          onClick={() => !on && onSelect(key)}
          onDoubleClick={extra?.onRename}
          className={`flex items-center gap-1.5 pl-2.5 pr-3 py-1.5 rounded-full text-sm whitespace-nowrap border-[1.5px] transition-transform active:scale-95 ${
            on ? 'font-semibold' : 'border-transparent text-mute hover:text-ink hover:bg-paper/60'
          }`}
          style={on ? { background: `${color}2e`, borderColor: color } : undefined}
          aria-pressed={on}
          title={extra ? 'Double-click to rename' : undefined}
        >
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color }} />
          {label}
          <span className={`text-xs ${on ? 'text-mute font-normal' : 'opacity-70'}`}>{count}</span>
        </button>
        {extra && canEdit && on && (
          <button
            onClick={extra.onDelete}
            className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-ink text-white grid place-items-center"
            title={`Remove the “${label}” thread. Its references stay on the board.`}
            aria-label={`Remove category ${label}`}
          >
            <X size={10} />
          </button>
        )}
      </span>
    )
  }

  return (
    <div className="flex items-center gap-1 overflow-x-auto scroll-thin py-2 -mx-1 px-1">
      {tab('all', 'Everything', items.length, '#16201d')}
      {categories.map((c, i) =>
        editing === c.id ? (
          <form
            key={c.id}
            onSubmit={(e) => {
              e.preventDefault()
              e.currentTarget.elements[0].blur()
            }}
          >
            <input autoFocus className="field !py-1 !w-44 !rounded-full text-sm" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} onBlur={() => { if (name.trim() && name.trim() !== c.name) onRename(c.id, name.trim()); setEditing(null) }} aria-label="Category name" />
          </form>
        ) : (
          tab(c.id, c.name, counts.get(c.id) || 0, threadFor(i), {
            onRename: canEdit ? () => { setEditing(c.id); setName(c.name) } : undefined,
            onDelete: () => onDelete(c),
          })
        )
      )}
      {loose > 0 && categories.length > 0 && tab('loose', 'Loose', loose, '#9aa29c')}
      {canEdit &&
        (adding ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              e.currentTarget.elements[0].blur()
            }}
          >
            <input autoFocus className="field !py-1 !w-44 !rounded-full text-sm" placeholder="Name the thread" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setAdding(false)} onBlur={() => { if (name.trim()) onCreate(name.trim()); setAdding(false); setName('') }} aria-label="New category name" />
          </form>
        ) : (
          <button className="btn btn-quiet btn-sm shrink-0" onClick={() => { setAdding(true); setName('') }}>
            <Plus size={14} /> Thread
          </button>
        ))}
    </div>
  )
}

function PassageDialog({ onClose, onSave }) {
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  return (
    <Modal title="Add a passage" onClose={onClose}>
      <form
        className="space-y-3.5"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await onSave({ text: text.trim(), title: title.trim() || undefined })
            onClose()
          } catch (err) {
            setError(err.message)
            setBusy(false)
          }
        }}
      >
        <p className="hint">A line from the brief, something the client said, a sentence from a book. Words belong on the wall too.</p>
        <textarea className="field !min-h-32" required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type or paste the words" />
        <input className="field" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} placeholder="Where it’s from (optional)" />
        <ErrorNote>{error}</ErrorNote>
        <button className="btn btn-primary w-full" disabled={busy || !text.trim()}>
          Add to board
        </button>
      </form>
    </Modal>
  )
}

export default function Board({ project, projectId, items, categories, canEdit, isOwner, loadItems, loadCategories, setItems, setCategories, pendingDeletes, openItemId }) {
  const toast = useToast()
  const [active, setActive] = useState('all')
  const [url, setUrl] = useState('')
  const [adding, setAdding] = useState(false)
  const [uploading, setUploading] = useState(null)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('')
  const [layout, setLayoutState] = useState(readLayout)
  const [view, setViewState] = useState(() => {
    try {
      return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'wall'
    } catch {
      return 'wall'
    }
  })
  const setView = (next) => {
    rearrange(() => setViewState(next))
    try {
      localStorage.setItem(VIEW_KEY, next)
    } catch {
      /* a convenience only */
    }
  }
  // Cards bounce in when the wall opens and when they're new, not every time
  // the wall is sorted.
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      setSettled(true)
      ItemViewer.preload()
      Table.preload()
    }, 900)
    return () => clearTimeout(t)
  }, [])
  const [dropping, setDropping] = useState(false)
  const [passage, setPassage] = useState(false)
  const [importing, setImporting] = useState(false)
  const [touring, setTouring] = useState(false)
  const [commentCounts, setCommentCounts] = useState({})
  const [answers, setAnswers] = useState({})
  const [saying, setSaying] = useState(false)
  const [dragId, setDragId] = useState(null)
  const [overId, setOverId] = useState(null)
  const fileRef = useRef(null)
  const cameraRef = useRef(null)
  const activeRef = useRef(active)
  activeRef.current = active

  const stopSaying = useCallback(() => setSaying(false), [])

  const setLayout = (next) => {
    setLayoutState(next)
    try {
      localStorage.setItem(LAYOUT_KEY, next)
    } catch {
      /* a convenience only */
    }
  }
  // Comment badges for the whole board in one request, refreshed with the board.
  useEffect(() => {
    let live = true
    api.commentCounts(projectId).then((c) => live && setCommentCounts(c)).catch(() => {})
    api.answers(projectId).then((a) => live && setAnswers(a)).catch(() => {})
    return () => {
      live = false
    }
  }, [projectId, items.length])

  // The first board someone opens gets a short walk round; "Show me around"
  // in the project menu brings it back.
  useEffect(() => {
    if (canEdit && !openItemId && !tourSeen()) setTouring(true)
    const again = () => setTouring(true)
    window.addEventListener('moodloom:tour', again)
    return () => window.removeEventListener('moodloom:tour', again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A 3D model, an animation, a PDF or a film can only be drawn by a browser,
  // so whoever has the board open makes the picture for its card. One at a
  // time, once each, whether it came from here, a phone or the extension.
  const drawn = useRef(new Set())
  const drawing = useRef(false)
  useEffect(() => {
    if (!canEdit || drawing.current) return
    const next = items.find((i) => i.is_upload && !i.thumbnail_url && ['model', 'lottie', 'pdf', 'video'].includes(i.media_type) && i.file_size < 80 * 1024 * 1024 && !drawn.current.has(i.id))
    if (!next) return
    drawing.current = true
    drawn.current.add(next.id)
    ;(async () => {
      try {
        const [{ makeStill }, res] = await Promise.all([import('../viewers/still'), fetch(next.source_url)])
        const still = res.ok && (await makeStill(await res.blob(), next.media_type))
        const saved = still && (await api.saveStill(projectId, next.id, still))
        drawing.current = false
        if (saved) setItems((prev) => (prev || []).map((i) => (i.id === saved.id ? saved : i)))
        else setItems((prev) => [...(prev || [])])
      } catch {
        drawing.current = false
      }
    })()
  }, [items, canEdit, projectId, setItems])

  const targetCategory = () => (typeof activeRef.current === 'number' ? activeRef.current : null)

  // A category deleted elsewhere shouldn't leave this tab pointing at nothing.
  useEffect(() => {
    if (typeof active === 'number' && !categories.some((c) => c.id === active)) setActive('all')
  }, [categories, active])

  async function addUrl(e) {
    e.preventDefault()
    const value = url.trim()
    if (!value) return
    setAdding(true)
    setError(null)
    try {
      const result = await api.capture(projectId, { sourceUrl: /^https?:\/\//i.test(value) ? value : `https://${value}`, categoryId: targetCategory() })
      setUrl('')
      if (result.alreadyOnBoard) toast('That’s already on this board.')
      await loadItems()
    } catch (err) {
      setError(err.message)
    } finally {
      setAdding(false)
    }
  }

  async function uploadFiles(files) {
    const list = Array.from(files || []).slice(0, 30)
    if (!list.length) return
    setError(null)
    let failed = 0
    let lastError = null
    for (let i = 0; i < list.length; i++) {
      setUploading({ done: i, total: list.length })
      try {
        await api.upload(projectId, list[i], { categoryId: targetCategory() })
      } catch (err) {
        failed++
        lastError = err.message
      }
    }
    setUploading(null)
    await loadItems()
    if (failed) setError(list.length === 1 ? lastError : `${failed} of ${list.length} files couldn’t be added. Last reason: ${lastError}`)
    else toast(list.length === 1 ? 'Added to the board.' : `${list.length} files added to the board.`)
  }
  const uploadRef = useRef(uploadFiles)
  uploadRef.current = uploadFiles

  // Paste a screenshot anywhere on the board. Not while typing in a field or
  // the notes: a paste there is text.
  useEffect(() => {
    if (!canEdit) return
    function onPaste(e) {
      const t = e.target
      if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable) return
      const files = Array.from(e.clipboardData?.items || [])
        .filter((it) => it.kind === 'file')
        .map((it) => it.getAsFile())
        .filter(Boolean)
      if (files.length) {
        e.preventDefault()
        uploadRef.current(files)
        return
      }
      const text = e.clipboardData?.getData('text/plain')?.trim()
      if (text && /^https?:\/\/\S+$/i.test(text)) {
        e.preventDefault()
        setUrl(text)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [canEdit])

  // A removed reference is off the wall at once but only deleted, file and all,
  // a few seconds later, so it can be put back.
  function removeItem(id) {
    const gone = items.find((i) => i.id === id)
    pendingDeletes.current.add(id)
    setItems((prev) => (prev || []).filter((i) => i.id !== id))
    const closing = () => api.deleteItemNow(projectId, id) // the page is going, so don't wait
    const timer = setTimeout(async () => {
      window.removeEventListener('pagehide', closing)
      try {
        await api.deleteItem(projectId, id)
      } catch (err) {
        toast(err.message, 'error')
      } finally {
        pendingDeletes.current.delete(id)
        loadItems({ quiet: true })
      }
    }, 6500)
    window.addEventListener('pagehide', closing)
    toast('Taken off the board.', 'ok', {
      label: 'Put it back',
      run: () => {
        clearTimeout(timer)
        window.removeEventListener('pagehide', closing)
        pendingDeletes.current.delete(id)
        if (gone) setItems((prev) => [...(prev || []).filter((i) => i.id !== id), gone])
      },
    })
  }
  async function createCategory(name) {
    try {
      const created = await api.createCategory(projectId, name)
      setCategories((prev) => [...prev, created])
      setActive(created.id)
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  async function renameCategory(id, name) {
    try {
      const updated = await api.updateCategory(projectId, id, { name })
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)))
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  async function deleteCategory(category) {
    if (!window.confirm(`Remove the “${category.name}” thread? Its references stay on the board, loose.`)) return
    setCategories((prev) => prev.filter((c) => c.id !== category.id))
    setActive('all')
    try {
      await api.deleteCategory(projectId, category.id)
      await loadItems()
    } catch (err) {
      toast(err.message, 'error')
      loadCategories()
    }
  }

  const threadOf = useMemo(() => new Map(categories.map((c, i) => [c.id, threadFor(i)])), [categories])
  const inCategory = active === 'all' ? items : active === 'loose' ? items.filter((i) => i.category_id === null) : items.filter((i) => i.category_id === active)
  const term = filter.trim().toLowerCase()
  const visible = term
    ? inCategory.filter((i) => [i.title, i.note, i.file_name, i.source_url, ...(i.tags || [])].some((v) => v && String(v).toLowerCase().includes(term)))
    : inCategory
  // Newest first reads better on a wall you keep adding to; position decides.
  const ordered = useMemo(() => [...visible].sort((a, b) => b.position - a.position || b.id - a.id), [visible])

  // Drag one card onto another to move it there.
  async function dropOn(targetId) {
    const moving = dragId
    setDragId(null)
    setOverId(null)
    if (!moving || moving === targetId || term) return
    const all = [...items].sort((a, b) => b.position - a.position || b.id - a.id)
    const from = all.findIndex((i) => i.id === moving)
    const to = all.findIndex((i) => i.id === targetId)
    if (from < 0 || to < 0) return
    const [moved] = all.splice(from, 1)
    all.splice(to, 0, moved)
    // Positions ascend from the bottom of the wall, so send the ids reversed.
    const idsAscending = all.map((i) => i.id).reverse()
    rearrange(() => setItems(all.map((it, index) => ({ ...it, position: all.length - 1 - index }))))
    try {
      await api.reorder(projectId, idsAscending)
    } catch (err) {
      toast(err.message, 'error')
      loadItems()
    }
  }

  const cardFace = (id) => document.querySelector(`[data-card="${id}"] img`)
  const stage = () => document.querySelector('[data-stage]')
  const goTo = (id) => navigate(`/p/${projectId}?item=${id}`, { replace: Boolean(openItemId) })
  const openItem = (id) => (openItemId ? goTo(id) : morph(() => cardFace(id), stage, () => goTo(id)))
  const closeItem = () => {
    const id = openItemId
    morph(() => (cardFace(id) ? stage() : null), () => cardFace(id), () => navigate(`/p/${projectId}`, { replace: true }))
  }
  const openIndex = openItemId ? ordered.findIndex((i) => String(i.id) === String(openItemId)) : -1
  // An item opened from search may sit outside the current tab or filter.
  const openedElsewhere = openItemId && openIndex < 0 ? items.find((i) => String(i.id) === String(openItemId)) : null
  const viewerList = openedElsewhere ? [openedElsewhere] : ordered
  const viewerIndex = openedElsewhere ? 0 : openIndex

  // Passages speak for themselves; everything else should say why it's here.
  const unsaid = canEdit ? ordered.filter((i) => i.media_type !== 'quote' && !i.note?.trim()) : []

  // On a phone the tools step aside while there's a link to add.
  const tools = url.trim() ? ' max-sm:hidden' : ''
  const cols = layout === 'board' ? 'columns-2 md:columns-3 xl:columns-4 2xl:columns-5' : 'columns-2 xl:columns-3'
  const boardHidden = layout === 'notes'
  const notesHidden = layout === 'board'

  return (
    <div
      className="h-full flex relative"
      onDragEnter={(e) => {
        if (canEdit && e.dataTransfer?.types?.includes('Files')) setDropping(true)
      }}
    >
      {/* the wall */}
      <section className={`min-w-0 flex-col ${boardHidden ? 'hidden md:flex md:w-12 md:flex-none' : 'flex flex-1'}`} aria-label="Reference board">
        {boardHidden ? (
          <button onClick={() => setLayout('split')} className="h-full w-12 flex flex-col items-center gap-3 pt-4 text-mute hover:text-ink hover:bg-paper/60 border-r border-line" title="Show the board">
            <ChevronsRight size={18} />
            <span className="text-xs [writing-mode:vertical-rl]">Board, {items.length} references</span>
          </button>
        ) : (
          <>
            <div className="px-3 sm:px-5 pt-3 no-print">
              {canEdit && (
                <form onSubmit={addUrl} className="flex gap-2" data-tour="add">
                  <input
                    className="field flex-1 min-w-0"
                    placeholder={window.innerWidth < 640 ? 'Paste a link' : 'Paste a link, or drop files anywhere on the board'}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    aria-label="Link to add"
                    inputMode="url"
                  />
                  <button className={`btn btn-primary ${url.trim() ? '' : 'max-sm:hidden'}`} disabled={adding || !url.trim()}>
                    {adding ? 'Adding…' : 'Add'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      uploadFiles(e.target.files)
                      e.target.value = ''
                    }}
                  />
                  <input
                    ref={cameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      uploadFiles(e.target.files)
                      e.target.value = ''
                    }}
                  />
                  <button type="button" className={`btn btn-plain hidden pointer-coarse:inline-flex !px-3${tools}`} onClick={() => cameraRef.current?.click()} disabled={Boolean(uploading)} title="Take a photo" aria-label="Take a photo">
                    <Camera size={17} />
                  </button>
                  <button type="button" className={`btn btn-plain pointer-coarse:!px-3${tools}`} onClick={() => fileRef.current?.click()} disabled={Boolean(uploading)} title="Images, video, PDF, fonts, design files">
                    <Upload size={16} />
                    <span className="hidden lg:inline">{uploading ? `Adding ${uploading.done + 1} of ${uploading.total}` : 'Upload'}</span>
                  </button>
                  <button type="button" className="btn btn-plain max-sm:hidden" onClick={() => setImporting(true)} title="Import a list of links or a bookmarks file">
                    <Import size={16} />
                    <span className="hidden 2xl:inline">Import</span>
                  </button>
                  <button type="button" className={`btn btn-plain${tools}`} onClick={() => setPassage(true)} title="Add a passage of text">
                    <Quote size={16} />
                    <span className="hidden xl:inline">Passage</span>
                  </button>
                </form>
              )}
              <div className="mt-2 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0" data-tour="threads">
                  <Threads
                    categories={categories}
                    items={items}
                    active={active}
                    onSelect={(key) => (view === 'wall' ? rearrange(() => setActive(key)) : setActive(key))}
                    canEdit={canEdit}
                    onCreate={createCategory}
                    onRename={renameCategory}
                    onDelete={deleteCategory}
                  />
                </div>
                <label className="relative hidden sm:block shrink-0">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" />
                  <input className="field !py-1.5 !pl-8 !w-40 focus:!w-56 transition-[width] text-sm" placeholder="Filter" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter this board" />
                </label>
                <div className="flex shrink-0 bg-wall-deep/70 rounded-full p-0.5" role="group" aria-label="How to see the board" data-tour="view">
                  {[
                    ['wall', 'Wall', Columns3],
                    ['table', 'Table', Layers2],
                  ].map(([id, label, Icon]) => (
                    <button key={id} aria-label={label} aria-pressed={view === id} onClick={() => view !== id && setView(id)} title={id === 'wall' ? 'Newest first, in columns' : 'Loose, to move around and compare'} className={`h-8 px-2.5 rounded-full text-sm inline-flex items-center gap-1.5 ${view === id ? 'bg-paper font-semibold shadow-sm' : 'text-mute hover:text-ink'}`}>
                      <Icon size={15} /> <span className="hidden lg:inline">{label}</span>
                    </button>
                  ))}
                </div>
                <div className="hidden md:flex shrink-0">
                  {layout === 'board' ? (
                    <button className="btn btn-quiet btn-icon" onClick={() => setLayout('split')} title="Show notes beside the board" aria-label="Show notes beside the board">
                      <Minimize2 size={16} />
                    </button>
                  ) : (
                    <>
                      <button className="btn btn-quiet btn-icon" onClick={() => setLayout('notes')} title="Tuck the board away" aria-label="Tuck the board away">
                        <ChevronsLeft size={16} />
                      </button>
                      <button className="btn btn-quiet btn-icon" onClick={() => setLayout('board')} title="Board only" aria-label="Board only">
                        <Maximize2 size={16} />
                      </button>
                    </>
                  )}
                </div>
                <button data-tour="notes-button" className="md:hidden btn btn-quiet btn-icon" onClick={() => setLayout('notes')} aria-label="Open notes">
                  <NotebookPen size={17} />
                </button>
              </div>
            </div>

            {view === 'table' && items.length > 0 && (
              <Suspense fallback={<div className="flex-1 grid place-items-center"><Spinner label="Clearing the table" /></div>}>
                <Table projectId={projectId} items={items} visible={ordered} categories={categories} threadOf={threadOf} canEdit={canEdit} setItems={setItems} setCategories={setCategories} onOpen={openItem} />
              </Suspense>
            )}
            <div className={`flex-1 overflow-y-auto scroll-thin px-3 sm:px-5 pt-2 pb-10 wall-dots ${settled ? 'is-settled' : ''} ${view === 'table' && items.length > 0 ? 'hidden' : ''}`}>
              {items.length === 0 && (
                <div className="max-w-md mt-10 mx-auto text-center">
                  {canEdit && (
                    <svg width="120" height="92" viewBox="0 0 120 92" fill="none" className="mx-auto mb-1" aria-hidden="true">
                      <path d="M96 86C104 52 78 30 44 34c-10 1-18 6-10 12 9 6 22-6 12-20C40 18 30 12 16 10" stroke="#17332d" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="7 6" />
                      <path d="M27 4 15 10l9 10" stroke="#17332d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                  <h2 className="text-2xl mb-2">A bare wall. <span className="swipe">Pin something up.</span></h2>
                  <p className="text-mute">
                    {canEdit
                      ? 'Paste a link above, drop in files, or paste a screenshot with Ctrl/Cmd + V. With the browser extension, one click on any page sends it here.'
                      : 'Nothing has been added to this board yet.'}
                  </p>
                </div>
              )}
              {items.length > 0 && ordered.length === 0 && (
                <p className="text-mute mt-8 text-center">{term ? `Nothing here matches “${filter.trim()}”.` : 'Nothing on this thread yet. What you add while it’s selected lands here.'}</p>
              )}
              {unsaid.length > 2 && (
                <button className="mb-3 text-sm text-left bg-weld-soft rounded-lg px-3 py-2 hover:bg-weld/40" onClick={() => setSaying(true)}>
                  {unsaid.length} of these don’t say why they’re here. <span className="underline font-semibold">Go through them</span>
                </button>
              )}
              <div className={`${cols} gap-4`}>
                {(view === 'table' ? [] : ordered).map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    thread={active === 'all' && item.category_id ? threadOf.get(item.category_id) : null}
                    canEdit={canEdit}
                    onOpen={openItem}
                    onDelete={removeItem}
                    dimmed={dragId === item.id}
                    target={overId === item.id && dragId !== item.id}
                    comments={commentCounts[item.id] || 0}
                    answers={answers[item.id]}
                    dragProps={
                      canEdit && !term
                        ? {
                            draggable: true,
                            onDragStart: (e) => {
                              e.dataTransfer.setData('application/x-moodloom-item', String(item.id))
                              e.dataTransfer.effectAllowed = 'move'
                              setDragId(item.id)
                            },
                            onDragEnd: () => {
                              setDragId(null)
                              setOverId(null)
                            },
                            onDragOver: (e) => {
                              if (!dragId) return
                              e.preventDefault()
                              if (overId !== item.id) setOverId(item.id)
                            },
                            onDrop: (e) => {
                              if (!dragId) return
                              e.preventDefault()
                              dropOn(item.id)
                            },
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      {/* notes beside it */}
      <aside
        className={`${notesHidden ? 'hidden' : layout === 'notes' ? 'flex flex-1' : 'hidden md:flex md:w-[380px] xl:w-[440px] md:flex-none'} min-w-0 flex-col border-l border-line bg-paper`}
        aria-label="Project notes"
        data-tour="notes"
      >
        <Notes projectId={projectId} canEdit={canEdit} wide={layout === 'notes'} onClose={layout === 'notes' ? () => setLayout('split') : null} />
      </aside>

      {dropping && (
        <div
          className="absolute inset-0 z-30 bg-spruce/90 text-paper grid place-items-center anim-fade"
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => e.target === e.currentTarget && setDropping(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDropping(false)
            uploadFiles(e.dataTransfer.files)
          }}
        >
          <div className="text-center pointer-events-none">
            <Upload size={34} className="mx-auto mb-3 text-weld" />
            <p className="display text-3xl">Drop to pin it up</p>
            <p className="opacity-80 mt-1">Images, video, PDF, fonts and design files</p>
          </div>
        </div>
      )}

      {passage && (
        <PassageDialog
          onClose={() => setPassage(false)}
          onSave={async (data) => {
            await api.addQuote(projectId, { ...data, categoryId: targetCategory() })
            await loadItems()
          }}
        />
      )}

      <Suspense fallback={null}>
        {importing && <ImportDialog projectId={projectId} categories={categories} defaultCategory={typeof active === 'number' ? active : ''} onClose={() => setImporting(false)} onDone={() => loadItems()} />}
        {saying && <SayWhy projectId={projectId} items={unsaid} onSaved={(updated) => setItems((prev) => (prev || []).map((i) => (i.id === updated.id ? updated : i)))} onClose={stopSaying} />}
        {touring && <Tour onClose={() => setTouring(false)} />}
      </Suspense>

      <Suspense fallback={<div className="fixed inset-0 z-50 bg-ink/80 grid place-items-center"><Spinner /></div>}>
        {viewerIndex >= 0 && (
          <ItemViewer
            key={viewerList[viewerIndex].id}
            project={project}
            projectId={projectId}
            list={viewerList}
            index={viewerIndex}
            allItems={items}
            categories={categories}
            canEdit={canEdit}
            isOwner={isOwner}
            answers={answers[viewerList[viewerIndex].id]}
            onCommentCount={(id, d) => setCommentCounts((prev) => ({ ...prev, [id]: Math.max(0, (prev[id] || 0) + d) }))}
            onGo={openItem}
            onClose={closeItem}
            onChanged={(updated) => setItems((prev) => (prev || []).map((i) => (i.id === updated.id ? updated : i)))}
            onDelete={(id) => {
              closeItem()
              removeItem(id)
            }}
            onAdded={() => loadItems()}
          />
        )}
      </Suspense>
    </div>
  )
}
