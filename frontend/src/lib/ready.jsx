import { lazy } from 'react'

// Like React.lazy, except that once the code is here the component renders
// straight away. (lazy always waits a tick the first time, which is long
// enough for a card to have nothing to turn into.)
export function readyWhen(load) {
  let Loaded = null
  const fetchIt = () =>
    load().then((m) => {
      Loaded = m.default
      return m
    })
  const Waiting = lazy(fetchIt)
  function Ready(props) {
    const Part = Loaded || Waiting
    return <Part {...props} />
  }
  Ready.preload = () => (Loaded ? Promise.resolve() : fetchIt().catch(() => {}))
  return Ready
}
