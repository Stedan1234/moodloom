// Lottie files come as plain JSON or as .lottie, a zip of the same JSON with
// its pictures alongside. Either way this returns the animation document.
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif' }

export async function readLottie(bytes) {
  const data = new Uint8Array(bytes)
  let doc
  if (data[0] === 0x50 && data[1] === 0x4b) {
    const { unzipSync, strFromU8 } = await import('fflate')
    const files = unzipSync(data, { filter: (f) => f.originalSize < 40 * 1024 * 1024 })
    const path = Object.keys(files).find((p) => /^(animations|a)\/.+\.json$/.test(p))
    if (!path) throw new Error('No animation in this file')
    doc = JSON.parse(strFromU8(files[path]))
    for (const asset of doc.assets || []) {
      if (!asset.p || asset.e === 1) continue
      const key = Object.keys(files).find((p) => /^(images|i)\//.test(p) && p.endsWith(`/${asset.p}`))
      if (!key) continue
      let bin = ''
      files[key].forEach((b) => (bin += String.fromCharCode(b)))
      Object.assign(asset, { u: '', e: 1, p: `data:${MIME[key.split('.').pop().toLowerCase()] || 'image/png'};base64,${btoa(bin)}` })
    }
  } else {
    doc = JSON.parse(new TextDecoder().decode(data))
  }
  if (!Array.isArray(doc.layers)) throw new Error('Not a Lottie animation')
  return doc
}

// The build without expression support: an animation can't carry code in.
export async function playLottie(container, doc, options = {}) {
  const { default: lottie } = await import('lottie-web/build/player/lottie_light')
  return lottie.loadAnimation({ container, renderer: 'svg', loop: true, autoplay: true, animationData: structuredClone(doc), ...options })
}
