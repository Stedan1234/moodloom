import { useEffect, useRef } from 'react'
import { api } from '../api'

// Looks every few seconds for a change someone else saved to `doc`, and calls
// `take` to bring it in, but only while `idle()` says there's nothing here
// half finished.
export function useElsewhere(projectId, doc, idle, take) {
  const now = useRef({})
  useEffect(() => { now.current = { idle, take } })
  useEffect(() => {
    let busy = false
    const look = async () => {
      if (busy || document.visibilityState !== 'visible' || !now.current.idle()) return
      busy = true
      try {
        if ((await api.changedElsewhere(projectId, doc)) && now.current.idle()) await now.current.take()
      } catch { /* offline for a moment: the next look tries again */ }
      busy = false
    }
    const timer = setInterval(look, 6000)
    return () => clearInterval(timer)
  }, [projectId, doc])
}
