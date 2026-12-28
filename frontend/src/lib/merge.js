// Putting two people's changes to the same thing together. `base` is what
// both started from. Where only one of them changed something, that change is
// kept; where both did, `mine` is.
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b)

export function mergeKeys(base = {}, mine = {}, theirs = {}) {
  const out = { ...theirs }
  for (const key of new Set([...Object.keys(base), ...Object.keys(mine)])) {
    if (same(base[key], mine[key])) continue
    if (mine[key] === undefined) delete out[key]
    else out[key] = mine[key]
  }
  return out
}

// For lists of things with an id, in the order `theirs` has them.
export function mergeById(base = [], mine = [], theirs = []) {
  const was = new Map(base.map((e) => [e.id, e]))
  const now = new Map(mine.map((e) => [e.id, e]))
  const have = new Set(theirs.map((e) => e.id))
  const kept = theirs.flatMap((e) => {
    const m = now.get(e.id)
    if (m) return [was.has(e.id) && same(was.get(e.id), m) ? e : m]
    return was.has(e.id) ? [] : [e] // I removed it, or it's new and theirs
  })
  // Mine that they don't have: new ones, and ones they removed but I changed.
  return [...kept, ...mine.filter((e) => !have.has(e.id) && !(was.has(e.id) && same(was.get(e.id), e)))]
}
