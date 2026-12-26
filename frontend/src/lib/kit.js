// Whether a brand guide has anything in it yet. Layout settings alone don't
// count: a grid with no brand is still an empty guide.
export function isKitEmpty(kit) {
  if (!kit) return true
  const { style, typeScale, layout, applications, drafts, ...said } = kit // eslint-disable-line no-unused-vars
  return !Object.values(said).some((v) => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.values(v).some((x) => (Array.isArray(x) ? x.length : x)) : v))
}
