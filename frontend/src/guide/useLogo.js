import { useEffect, useState } from 'react'

// Looks at a logo file once: does it have a transparent background, and
// where inside the file is the artwork? Clear space has to be measured from
// the drawing, not from whatever empty margin the file was exported with.
const cache = new Map()

export function inspect(src) {
  if (cache.has(src)) return cache.get(src)
  const job = new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onerror = () => resolve(null)
    img.onload = () => {
      const natural = { w: img.naturalWidth || 600, h: img.naturalHeight || 300 }
      const k = 240 / Math.max(natural.w, natural.h)
      const w = Math.max(1, Math.round(natural.w * k))
      const h = Math.max(1, Math.round(natural.h * k))
      const whole = { alpha: false, aspect: natural.w / natural.h, box: { x: 0, y: 0, w: 1, h: 1 } }
      try {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, w, h)
        const { data } = ctx.getImageData(0, 0, w, h)
        let [x0, y0, x1, y1, clear] = [w, h, -1, -1, 0]
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const a = data[(y * w + x) * 4 + 3]
            if (a < 16) clear++
            else {
              x0 = Math.min(x0, x)
              x1 = Math.max(x1, x)
              y0 = Math.min(y0, y)
              y1 = Math.max(y1, y)
            }
          }
        }
        if (x1 < 0 || clear / (w * h) < 0.04) return resolve(whole)
        const box = { x: x0 / w, y: y0 / h, w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h }
        resolve({ alpha: true, aspect: (box.w * natural.w) / (box.h * natural.h), box })
      } catch {
        resolve(whole)
      }
    }
    img.src = src
  })
  cache.set(src, job)
  return job
}

export function useLogo(src) {
  const [state, setState] = useState({ src: null, info: null })
  useEffect(() => {
    if (!src) return
    let live = true
    inspect(src).then((info) => live && setState({ src, info }))
    return () => {
      live = false
    }
  }, [src])
  return state.src === src ? state.info : null
}

// The logo in one flat ink. Drawn once at a size that stays sharp in print;
// a CSS mask would be lighter, but PDFs show a hairline round its edge.
const inks = new Map()
function tint(src, ink) {
  const key = `${ink} ${src}`
  if (!inks.has(key)) {
    inks.set(key, new Promise((resolve) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onerror = () => resolve(null)
      img.onload = () => {
        const [w, h] = [img.naturalWidth || 600, img.naturalHeight || 300]
        const k = 1600 / Math.max(w, h)
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(w * k)
        canvas.height = Math.round(h * k)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        ctx.globalCompositeOperation = 'source-in'
        ctx.fillStyle = ink
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        try {
          canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : null))
        } catch {
          resolve(null)
        }
      }
      img.src = src
    }))
  }
  return inks.get(key)
}

export function useInk(src, ink) {
  const key = src && ink ? `${ink} ${src}` : null
  const [state, setState] = useState({})
  useEffect(() => {
    if (!key) return
    let live = true
    tint(src, ink).then((url) => live && setState({ key, url: url || src }))
    return () => {
      live = false
    }
  }, [key, src, ink])
  return state.key === key ? state.url : null
}
