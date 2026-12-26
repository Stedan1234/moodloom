import { useEffect, useState } from 'react'
import { api } from '../api'
import { linkProps, navigate } from '../router'
import { Wordmark } from '../ui'
import { AuthForm } from '../AuthDialog'

// Only ever carry on to a page of our own.
const inside = (next) => (next && /^\/(?![/\\])/.test(next) ? next : '/')

// The sign-up and log-in pages.
export default function Enter({ mode: page, next, onSession }) {
  const [mode, setMode] = useState(page)
  const [account, setAccount] = useState(null)
  const signup = mode === 'signup'
  const onward = next ? `?next=${encodeURIComponent(next)}` : ''

  // Someone may already be working here, with or without an account.
  useEffect(() => {
    if (!api.hasSession()) return
    let gone = false
    api.account().then((a) => !gone && setAccount(a)).catch(() => {})
    return () => { gone = true }
  }, [])

  function done() {
    onSession()
    navigate(inside(next), { replace: true })
  }

  return (
    <div className="enter">
      <main>
        <a {...linkProps('/')} aria-label="Moodloom home"><Wordmark /></a>
        <div className="enter-form">
          <h1>{signup ? 'Create your account' : mode === 'forgot' ? 'Reset your password' : 'Log in'}</h1>
          {account?.claimed ? (
            <>
              <p>You’re logged in as <strong>{account.email}</strong>.</p>
              <a {...linkProps('/')} className="btn btn-primary w-full mt-6">Go to your projects</a>
            </>
          ) : (
            <>
              {signup && <p>{account?.usage?.projects ? 'The projects you’ve started in this browser come with you.' : 'Free to start. No card.'}</p>}
              {mode === 'login' && <p>New here? <a {...linkProps(`/signup${onward}`)} className="underline">Create an account</a></p>}
              <div className="mt-7">
                <AuthForm
                  mode={mode}
                  setMode={(m) => (m === 'login' && page === 'signup' ? navigate(`/login${onward}`) : setMode(m))}
                  onClose={() => (page === 'login' ? setMode('login') : navigate('/login'))}
                  onDone={done}
                  allowSave={false}
                />
              </div>
              {account && !account.claimed && mode === 'login' && account.usage?.projects > 0 && (
                <p className="hint mt-5">This browser has projects without an account. Logging in leaves them behind. To keep them, <a {...linkProps(`/signup${onward}`)} className="underline">create an account</a> first.</p>
              )}
            </>
          )}
        </div>
      </main>
      <div className="enter-wall" aria-hidden="true">
        <div>
        {['cup-overhead', 'harbour-poster', 'type-specimen', 'colour-chips', 'tote', 'wave-pattern'].map((n) => (
          <img key={n} src={`/landing/${n}.webp`} alt="" />
        ))}
        </div>
      </div>
    </div>
  )
}
