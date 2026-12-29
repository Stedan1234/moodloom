import { useEffect, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { api } from '../api'
import { linkProps } from '../router'
import { ErrorNote, Field, Spinner, useAsync, useToast, Wordmark } from '../ui'
import { formatBytes } from '../lib/util'

const day = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const when = (d) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function Section({ title, hint, children }) {
  return (
    <section className="sheet px-5 sm:px-8 py-7 mb-6">
      <h2 className="text-[1.35rem]">{title}</h2>
      {hint && <p className="hint mt-1 mb-5 max-w-xl">{hint}</p>}
      {children}
    </section>
  )
}

function Months({ value, onChange, forever }) {
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      {[1, 3, 6, 12].map((n) => <option key={n} value={n}>{plural(n, 'month')}</option>)}
      {forever && <option value="none">No end date</option>}
    </select>
  )
}

function Give({ onDone }) {
  const [email, setEmail] = useState('')
  const [months, setMonths] = useState('3')
  const [error, setError] = useState(null)
  return (
    <form className="mb-6" onSubmit={async (e) => {
      e.preventDefault()
      setError(null)
      try { await api.ownerGrant(email, months === 'none' ? null : Number(months)); onDone(`Done. ${email.trim()} has it now.`); setEmail('') } catch (err) { setError(err.message) }
    }}>
      <div className="grid sm:grid-cols-[1fr_11rem_auto] gap-3 items-end">
        <Field label="Their email"><input className="field" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Free for"><Months value={months} onChange={setMonths} forever /></Field>
        <button className="btn btn-primary">Give it</button>
      </div>
      <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>
    </form>
  )
}

function NewCode({ onDone }) {
  const [code, setCode] = useState('')
  const [months, setMonths] = useState('3')
  const [maxUses, setMaxUses] = useState('20')
  const [lastDay, setLastDay] = useState('')
  const [error, setError] = useState(null)
  return (
    <form className="mb-6" onSubmit={async (e) => {
      e.preventDefault()
      setError(null)
      try { await api.ownerAddCode({ code, months: Number(months), maxUses: Number(maxUses), lastDay: lastDay || null }); onDone('Code made. It works now.'); setCode('') } catch (err) { setError(err.message) }
    }}>
      <div className="grid grid-cols-2 lg:grid-cols-[1fr_9rem_8rem_10rem_auto] gap-3 items-end">
        <div className="col-span-2 lg:col-span-1"><Field label="Code"><input className="field uppercase" required minLength={4} maxLength={30} placeholder="FOUNDERS" value={code} onChange={(e) => setCode(e.target.value)} /></Field></div>
        <Field label="Free for"><Months value={months} onChange={setMonths} /></Field>
        <Field label="How many people"><input className="field" type="number" min="1" max="10000" required value={maxUses} onChange={(e) => setMaxUses(e.target.value)} /></Field>
        <Field label="Last day (optional)"><input className="field" type="date" value={lastDay} onChange={(e) => setLastDay(e.target.value)} /></Field>
        <button className="btn btn-primary">Make it</button>
      </div>
      <div className="mt-2"><ErrorNote>{error}</ErrorNote></div>
    </form>
  )
}

export default function Owner() {
  const toast = useToast()
  const page = useAsync(() => api.owner(), [])
  const [waiting, setWaiting] = useState(false)
  const d = page.data
  const act = async (fn, said) => {
    try { await fn(); if (said) toast(said); page.reload() } catch (err) { toast(err.message, 'error') }
  }
  // After "Back up now", look again until there's something newer to show.
  const latest = d ? Math.max(...[d.backup.last?.at, d.backup.problem?.at].map((t) => (t ? new Date(t).getTime() : 0))) : 0
  useEffect(() => {
    if (!waiting) return
    if (latest > waiting) return setWaiting(false)
    const t = setInterval(page.reload, 3000)
    return () => clearInterval(t)
  }, [waiting, latest]) // eslint-disable-line react-hooks/exhaustive-deps

  if (page.loading && !d) return <div className="min-h-screen grid place-items-center"><Spinner /></div>
  if (!d) {
    return (
      <div className="min-h-screen grid place-items-center p-8 text-center">
        <div>
          <h1 className="text-3xl mb-2">Nothing at this address</h1>
          <p className="text-mute mb-5">The link may be mistyped, or the page has moved.</p>
          <a {...linkProps('/')} className="btn btn-primary">Go to your projects</a>
        </div>
      </div>
    )
  }
  return (
    <div className="min-h-screen">
      <header className="flex items-center gap-3 px-5 sm:px-10 py-4">
        <a {...linkProps('/account')} className="btn btn-quiet btn-icon !w-auto !px-1.5" aria-label="Back to your account"><ChevronLeft size={18} /></a>
        <Wordmark />
      </header>
      <main className="max-w-5xl mx-auto px-5 sm:px-10 pb-20">
        <h1 className="text-[clamp(2rem,4.5vw,3rem)] mt-4 mb-2">Owner</h1>
        <p className="text-mute mb-6">
          {plural(d.people.length, 'person has', 'people have')} signed up. {plural(d.withoutAccount, 'board was', 'boards were')} started without an account. AI goes used this month, by everyone: {d.ai.used} of {d.ai.limit}.
        </p>

        <Section title="People" hint="Give someone free time and it starts now, on top of any they have left. When it ends they’re back on the free plan and keep everything they made. Free time comes with 20 AI goes a month, which you pay for.">
          <Give onDone={(said) => { toast(said); page.reload() }} />
          <ul className="divide-y divide-line border-t border-line">
            {d.people.map((p) => (
              <li key={p.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold break-all">{p.email}</span>
                <span className="chip">{p.planLabel}{p.until ? ` until ${day(p.until)}` : ''}</span>
                <span className="text-sm text-mute">Joined {day(p.joined)}, {plural(p.projects, 'project')}, {plural(p.ai, 'AI go', 'AI goes')} this month</span>
                {p.plan !== 'free' && !p.isOwner && (
                  <button className="text-sm underline text-madder ml-auto" onClick={() => window.confirm(`Put ${p.email} back on the free plan now?`) && act(() => api.ownerEndGrant(p.id), 'Back on the free plan.')}>End it now</button>
                )}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Promo codes" hint="People type a code in Account, under Plan and usage. Each person can use a code once.">
          <NewCode onDone={(said) => { toast(said); page.reload() }} />
          {d.codes.length > 0 && (
            <ul className="divide-y divide-line border-t border-line">
              {d.codes.map((c) => {
                const over = c.expires_at && new Date(c.expires_at) < new Date()
                return (
                  <li key={c.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="font-semibold">{c.code}</span>
                    <span className="chip">{!c.active ? 'Off' : over ? 'Finished' : c.uses >= c.max_uses ? 'All used' : 'On'}</span>
                    <span className="text-sm text-mute">{plural(c.months, 'month')} free, used {c.uses} of {c.max_uses}{c.expires_at ? `, last day ${new Date(c.expires_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}` : ''}</span>
                    <button className="text-sm underline ml-auto" onClick={() => act(() => api.ownerSetCode(c.id, !c.active))}>{c.active ? 'Turn off' : 'Turn on'}</button>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        <Section title="Backups" hint="Every night the whole database and any new files are copied to separate storage, then read back to check. A week of copies is kept.">
          {!d.backup.on ? <p>No backup storage is set up on this server.</p> : (
            <>
              {d.backup.last
                ? <p className="mb-2">Last good copy: <strong>{when(d.backup.last.at)}</strong>. {plural(d.backup.last.rows, 'record')} ({formatBytes(d.backup.last.bytes)}) and {plural(d.backup.last.files, 'file')}.</p>
                : <p className="mb-2">No copy yet.</p>}
              {d.backup.problem && <div className="mb-3"><ErrorNote>The one on {when(d.backup.problem.at)} failed: {d.backup.problem.error}</ErrorNote></div>}
              <button className="btn btn-plain mt-2" disabled={Boolean(waiting)} onClick={() => act(async () => { await api.ownerBackup(); setWaiting(latest || 1) })}>{waiting ? 'Copying…' : 'Back up now'}</button>
            </>
          )}
        </Section>
        <Section title="Email" hint="Password resets and “confirm your email” go out by email.">
          {d.mail.on
            ? <button className="btn btn-plain" onClick={() => act(async () => { const r = await api.ownerTestEmail(); toast(`Sent to ${r.to}. Check spam too.`) })}>Send me a test</button>
            : <p>No email service is set up, so nobody can reset a password by themselves yet.</p>}
        </Section>
      </main>
    </div>
  )
}
