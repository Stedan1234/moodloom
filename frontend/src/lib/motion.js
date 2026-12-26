import { flushSync } from 'react-dom'

// Moving things, rather than swapping them. Both helpers use the browser's
// own View Transitions; where that's missing, or someone has asked for less
// motion, the change simply happens.
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const can = () => typeof document.startViewTransition === 'function' && !still()

function run(update, before, after, kind) {
  const root = document.documentElement
  before()
  root.dataset.moving = kind
  const t = document.startViewTransition(() => {
    flushSync(update)
    after()
  })
  t.finished
    .catch(() => {})
    .finally(() => {
      delete root.dataset.moving
      document.querySelectorAll('[data-vt]').forEach((el) => {
        el.style.viewTransitionName = ''
        delete el.dataset.vt
      })
    })
}

const name = (el, value) => {
  if (!el) return
  el.style.viewTransitionName = value
  if (value) el.dataset.vt = '1'
  else delete el.dataset.vt
}

/** One thing becomes another: a card opening into the viewer, and back. */
export function morph(from, to, update) {
  const source = can() ? from() : null
  if (!source) return update()
  run(
    update,
    () => name(source, 'ml-hero'),
    () => {
      name(source, '')
      name(to(), 'ml-hero')
    },
    'morph'
  )
}

/** The same cards in a new arrangement: each one travels to its new place. */
export function rearrange(update) {
  if (!can()) return update()
  const onScreen = () =>
    [...document.querySelectorAll('[data-card]')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.bottom > -100 && r.top < window.innerHeight + 100 && r.right > 0 && r.left < window.innerWidth
      })
      .slice(0, 48)
  const label = () => onScreen().forEach((el) => name(el, `ml-card-${el.dataset.card}`))
  run(
    update,
    label,
    () => {
      document.querySelectorAll('[data-vt]').forEach((el) => name(el, ''))
      label()
    },
    'rearrange'
  )
}

/** One section of a project to another: only the yellow bead travels. */
export function slide(update) {
  if (!can()) return update()
  const bead = () => [...document.querySelectorAll('.tab-bead')].find((el) => el.getClientRects().length)
  run(
    update,
    () => name(bead(), 'ml-bead'),
    () => name(bead(), 'ml-bead'),
    'slide'
  )
}
