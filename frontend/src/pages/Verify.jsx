import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { navigate } from '../router'
import { ErrorNote, Spinner, Wordmark } from '../ui'

// Opened from the emailed confirmation link. Works signed in or not.
export default function Verify({ token }) {
  const [state, setState] = useState('checking')
  const [error, setError] = useState(null)
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    api
      .verifyEmail(token)
      .then(() => setState('done'))
      .catch((err) => {
        setError(err.message)
        setState('failed')
      })
  }, [token])
  return (
    <div className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-sm">
        <Wordmark />
        <h1 className="text-3xl mt-8 mb-5">{state === 'done' ? 'Your email is confirmed' : state === 'failed' ? 'That didn’t work' : 'Checking the link'}</h1>
        {state === 'checking' && <Spinner />}
        <ErrorNote>{error}</ErrorNote>
        {state !== 'checking' && (
          <button className="btn btn-primary mt-4" onClick={() => navigate('/', { replace: true })}>
            Go to Moodloom
          </button>
        )}
      </div>
    </div>
  )
}
