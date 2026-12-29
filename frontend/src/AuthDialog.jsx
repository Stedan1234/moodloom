import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { api } from './api'
import { ErrorNote, Field, Modal } from './ui'

// The things someone does with an email and password:
//   signup make an account
//   save   attach them to the account this browser is already using
//   login  switch this browser to an account saved earlier
//   forgot ask for a reset link
const TITLES = { signup: 'Create your account', save: 'Save your account', login: 'Log in', forgot: 'Reset your password' }
const ACTIONS = { signup: 'Create account', save: 'Save account', login: 'Log in', forgot: 'Send reset link' }

export default function AuthDialog({ mode: initialMode = 'login', onClose, onDone, allowSave = true }) {
  const [mode, setMode] = useState(initialMode)
  return (
    <Modal title={TITLES[mode]} onClose={onClose}>
      <AuthForm mode={mode} setMode={setMode} onDone={onDone} allowSave={allowSave} />
    </Modal>
  )
}

export function AuthForm({ mode, setMode, onDone, allowSave = true }) {
  const making = mode === 'save' || mode === 'signup'
  const [show, setShow] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(null)

  async function submit(e) {
    e.preventDefault()
    setError(null)
    if (making && password.length < 8) return setError('Use at least 8 characters for the password.')
    setBusy(true)
    try {
      if (mode === 'save') {
        await api.claim(email.trim(), password)
        onDone('saved')
      } else if (mode === 'signup') {
        await api.signup(email.trim(), password)
        onDone('signed-up')
      } else if (mode === 'login') {
        await api.login(email.trim(), password)
        onDone('logged-in')
      } else {
        const res = await api.forgotPassword(email.trim())
        setSent(res.message)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {sent ? (
        <div className="space-y-4">
          <p>{sent}</p>
          <p className="hint">Open it and choose a new password, and you’ll be logged in there. To carry on here, log in with the new password. The link works once and lasts an hour. Check spam if it hasn’t arrived in a few minutes.</p>
          <button className="btn btn-primary w-full" onClick={() => { setSent(null); setPassword(''); setMode('login') }}>
            Back to log in
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          {mode === 'save' && (
            <p className="hint">
              Right now your projects live only in this browser. With an email and password you can open them anywhere, and get back in if this browser forgets you.
            </p>
          )}
          {mode === 'login' && allowSave && api.hasSession() && (
            <p className="hint">Logging in switches this browser to that account. Anything made here without an account stays behind.</p>
          )}
          <Field label="Email">
            <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {mode !== 'forgot' && (
            <Field label="Password" hint={making ? 'At least 8 characters.' : undefined}>
              <span className="relative block">
                <input
                  className="field"
                  style={{ paddingRight: '2.9rem' }}
                  type={show ? 'text' : 'password'}
                  required
                  autoComplete={making ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="absolute inset-y-0 right-0 w-11 grid place-items-center text-mute" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} onClick={() => setShow(!show)}>
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </Field>
          )}
          <ErrorNote>{error}</ErrorNote>
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'One moment…' : ACTIONS[mode]}
          </button>
          {making && (
            <p className="hint">
              By making an account you agree to the <a href="/terms" target="_blank" className="underline">terms</a>. The <a href="/privacy" target="_blank" className="underline">privacy page</a> says what we keep and why.
            </p>
          )}
          <div className="flex justify-between text-sm text-mute pt-1">
            {mode === 'login' ? (
              <>
                <button type="button" className="underline" onClick={() => { setMode('forgot'); setError(null) }}>
                  Forgot password?
                </button>
                {allowSave && api.hasSession() && (
                  <button type="button" className="underline" onClick={() => { setMode('save'); setError(null) }}>
                    Save this account instead
                  </button>
                )}
              </>
            ) : (
              <button type="button" className="underline" onClick={() => { setMode('login'); setError(null) }}>
                {making ? 'I already have an account' : 'Back to log in'}
              </button>
            )}
          </div>
        </form>
      )}
    </>
  )
}
