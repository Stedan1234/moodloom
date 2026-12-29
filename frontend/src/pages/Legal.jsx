import { useEffect } from 'react'
import { linkProps } from '../router'
import { Wordmark } from '../ui'
import privacy from '../legal/privacy.md?raw'
import terms from '../legal/terms.md?raw'

const PAGES = { privacy, terms }

// **bold** and [links](…), which is all these two pages use.
function inline(text) {
  return text.split(/(\*\*.+?\*\*|\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (link) {
      const props = link[2].startsWith('/') ? linkProps(link[2]) : { href: link[2], target: '_blank', rel: 'noopener' }
      return <a key={i} {...props}>{link[1]}</a>
    }
    return part.startsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  })
}

function block(text, i) {
  if (text.startsWith('## ')) return <h2 key={i}>{text.slice(3)}</h2>
  if (text.startsWith('# ')) return <h1 key={i}>{text.slice(2)}</h1>
  if (text.startsWith('- ')) return <ul key={i}>{text.split('\n').map((line, n) => <li key={n}>{inline(line.slice(2))}</li>)}</ul>
  return <p key={i}>{inline(text)}</p>
}

export default function Legal({ page }) {
  useEffect(() => window.scrollTo(0, 0), [page])
  const other = page === 'privacy' ? 'terms' : 'privacy'
  return (
    <div className="legal">
      <header><a {...linkProps('/')} aria-label="Moodloom home"><Wordmark /></a></header>
      <main>{PAGES[page].trim().split(/\n\n+/).map(block)}</main>
      <footer className="no-print"><a {...linkProps(`/${other}`)}>{other === 'terms' ? 'Terms' : 'Privacy'}</a><a {...linkProps('/')}>Back to Moodloom</a></footer>
    </div>
  )
}
