import { createContext, useContext, useState } from 'react'
import { copyText } from '../lib/util'
import { useInk, useLogo } from './useLogo'

// Everything a page needs to draw itself: the kit, its theme, its fonts and
// a way to look up board items.
export const GuideContext = createContext(null)
export const useGuide = () => useContext(GuideContext)

export const itemSrc = (item) => (item ? (item.is_upload && item.media_type === 'image' ? item.source_url : item.thumbnail_url) : null)

/**
 * The logo, drawn to fit a box given in em. `ink` recolours it to one flat
 * colour, which only works for a file with a transparent background; others
 * are shown as they are. With no logo chosen yet, the name stands in, set in
 * the headline face.
 */
export function Logo({ entry, w = 20, h = 8, ink, style, className = '' }) {
  const { kit, name, itemsById, fonts, theme } = useGuide()
  const logo = entry || kit.logos?.[0]
  const src = itemSrc(itemsById.get(logo?.itemId))
  const info = useLogo(src)
  const flat = Boolean(ink && info?.alpha)
  const inked = useInk(flat ? src : null, ink)
  const shown = flat ? inked : src
  if (!src) {
    const size = Math.min(h * 0.78, (w / Math.max(4, name.length)) * 1.75)
    return (
      <span className={`g-name ${className}`} style={{ fontFamily: fonts.display, fontSize: `${size}em`, color: ink || theme.lead, ...style }}>
        {name}
      </span>
    )
  }
  const aspect = info?.aspect || 2
  const width = Math.min(w, h * aspect)
  const box = info?.box || { x: 0, y: 0, w: 1, h: 1 }
  const place = { position: 'absolute', width: `${100 / box.w}%`, height: `${100 / box.h}%`, left: `${(-box.x / box.w) * 100}%`, top: `${(-box.y / box.h) * 100}%` }
  return (
    <span className={`g-logo ${className}`} role="img" aria-label={`${name} logo`} style={{ width: `${width}em`, height: `${width / aspect}em`, opacity: info ? 1 : 0, ...style }}>
      {shown && <img src={shown} alt="" crossOrigin="anonymous" style={{ ...place, maxWidth: 'none' }} />}
    </span>
  )
}

// A value that copies itself when clicked.
export function Copy({ value, children, className = '', style, as = 'button' }) {
  const [done, setDone] = useState(false)
  const Tag = as
  return (
    <Tag
      type="button"
      className={`g-copy ${className}`}
      style={style}
      title={`Copy ${value}`}
      onClick={async () => {
        if (await copyText(value)) {
          setDone(true)
          setTimeout(() => setDone(false), 1100)
        }
      }}
    >
      {done ? 'Copied' : children || value}
    </Tag>
  )
}

export function Picture({ id, className = '', style }) {
  const { itemsById } = useGuide()
  const item = itemsById.get(id)
  const src = itemSrc(item)
  if (!src) return null
  return <img src={src} alt={item.title || ''} className={className} style={{ objectFit: 'cover', ...style }} />
}
