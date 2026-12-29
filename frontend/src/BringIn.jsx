import { useState } from 'react'
import { FileUp } from 'lucide-react'
import { api } from './api'
import { navigate } from './router'
import { ErrorNote, Modal, Spinner } from './ui'

// Makes new projects from a ZIP that Moodloom made: one project, or
// everything in an account. Says plainly what couldn't come along.
export default function BringIn({ onClose, onDone }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)
  const [over, setOver] = useState(false)

  async function bring(file) {
    if (!file || busy) return
    setError(null)
    if (!/\.zip$/i.test(file.name)) return setError('That isn’t a ZIP. Choose the file you downloaded from Moodloom, before it’s extracted.')
    setBusy(true)
    try {
      const result = await api.importProjects(file)
      onDone()
      const [only] = result.projects
      if (result.projects.length === 1 && !only.skipped.length) return navigate(`/p/${only.id}`)
      setDone(result)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  if (done) {
    const missing = done.projects.filter((p) => p.skipped.length)
    return (
      <Modal title={done.projects.length === 1 ? 'Your project is here' : `${done.projects.length} projects are here`} onClose={onClose}>
        <ul className="divide-y divide-line border border-line rounded-xl mb-4">
          {done.projects.map((p) => (
            <li key={p.id}>
              <button className="w-full flex justify-between gap-4 px-3.5 py-2.5 text-left hover:bg-ink/4" onClick={() => navigate(`/p/${p.id}`)}>
                <span className="underline break-words min-w-0">{p.name}</span>
                <span className="text-mute shrink-0">{p.items} {p.items === 1 ? 'reference' : 'references'}</span>
              </button>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <div className="mb-4 text-sm">
            <p className="font-semibold mb-1">These couldn’t come along:</p>
            <ul className="space-y-1 max-h-48 overflow-y-auto scroll-thin">
              {missing.flatMap((p) => p.skipped.map((s, i) => <li key={`${p.id}-${i}`} className="break-words"><strong className="font-medium">{s.title}</strong>{done.projects.length > 1 ? ` in ${p.name}` : ''}. {s.reason}</li>))}
            </ul>
          </div>
        )}
        {done.failed.length > 0 && <div className="mb-4"><ErrorNote>These projects couldn’t be brought in: {done.failed.join(', ')}.</ErrorNote></div>}
        <button className="btn btn-primary w-full" onClick={onClose}>Done</button>
      </Modal>
    )
  }

  return (
    <Modal title="Bring in a project" onClose={busy ? () => {} : onClose}>
      <p className="mb-4">From another Moodloom account, or a copy you kept. In that account, open the project’s ⋯ menu and choose <strong>Download project as ZIP</strong>. To bring everything at once, use <strong>Account</strong>, then <strong>Download everything</strong>.</p>
      {busy ? (
        <div className="border border-line rounded-xl p-8 grid place-items-center" aria-live="polite">
          <Spinner label="Working" />
          <p className="mt-3 text-sm">Bringing it in. Keep this page open.</p>
        </div>
      ) : (
        <label
          className={`block border-2 border-dashed rounded-xl p-8 text-center cursor-pointer focus-within:border-ink ${over ? 'border-ink bg-weld-soft' : 'border-line hover:border-ink'}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); bring(e.dataTransfer.files?.[0]) }}
        >
          <FileUp size={22} className="mx-auto mb-2" />
          <span className="font-semibold">Choose the ZIP</span>
          <span className="block text-sm text-mute">or drop it here. Don’t extract it first.</span>
          <input type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => { bring(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      )}
      <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>
      <p className="hint mt-3">You get a new copy, and the original stays where it is. Comments, share links and the people you invited don’t come along, and AI stays off until you turn it on.</p>
    </Modal>
  )
}
