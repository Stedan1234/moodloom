// Some files only a browser can draw. When one is added, this makes a picture
// of it for the card. If anything goes wrong the card just stays plain.
const WIDTH = 960
const toBlob = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))

async function ofModel(file) {
  const { showModel } = await import('./model')
  const canvas = document.createElement('canvas')
  const view = await showModel(canvas, await file.arrayBuffer(), { width: WIDTH, height: 760, live: false })
  try {
    // The card has no checkerboard behind a model, so give it the studio sweep.
    const out = document.createElement('canvas')
    out.width = canvas.width
    out.height = canvas.height
    const g = out.getContext('2d')
    const sweep = g.createLinearGradient(0, 0, 0, out.height)
    sweep.addColorStop(0, '#eceeea')
    sweep.addColorStop(1, '#cfd4cd')
    g.fillStyle = sweep
    g.fillRect(0, 0, out.width, out.height)
    g.drawImage(canvas, 0, 0)
    return await toBlob(out)
  } finally {
    view.dispose()
  }
}

async function ofLottie(file) {
  const { readLottie, playLottie } = await import('./lottie')
  const doc = await readLottie(await file.arrayBuffer())
  const holder = document.createElement('div')
  holder.style.cssText = `position:fixed;left:-9999px;width:${doc.w}px;height:${doc.h}px`
  document.body.append(holder)
  const player = await playLottie(holder, doc, { autoplay: false, loop: false })
  try {
    if (!player.isLoaded) await new Promise((resolve) => player.addEventListener('DOMLoaded', resolve))
    player.goToAndStop(Math.floor(player.totalFrames * 0.4), true)
    const svg = holder.querySelector('svg')
    svg.setAttribute('width', doc.w)
    svg.setAttribute('height', doc.h)
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = Math.min(1600, Math.round((WIDTH * doc.h) / doc.w))
    const g = canvas.getContext('2d')
    g.fillStyle = '#fcfcfa'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await toBlob(canvas)
  } finally {
    player.destroy()
    holder.remove()
  }
}

async function ofPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, enableXfa: false })
  try {
    const doc = await task.promise
    const page = await doc.getPage(1)
    const viewport = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width })
    const canvas = document.createElement('canvas')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
    return await toBlob(canvas)
  } finally {
    task.destroy()
  }
}

async function ofVideo(file) {
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  try {
    Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: url })
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve
      video.onerror = reject
    })
    await new Promise((resolve) => {
      video.onseeked = resolve
      video.currentTime = Math.min(1, (video.duration || 1) * 0.2)
    })
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = Math.round((WIDTH * video.videoHeight) / video.videoWidth)
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    return await toBlob(canvas)
  } finally {
    URL.revokeObjectURL(url)
    video.removeAttribute('src')
  }
}

const MAKERS = { model: ofModel, lottie: ofLottie, pdf: ofPdf, video: ofVideo }

export async function makeStill(file, mediaType) {
  const maker = MAKERS[mediaType]
  if (!maker) return null
  const slow = new Promise((resolve) => setTimeout(resolve, 20000, null))
  return Promise.race([maker(file).catch(() => null), slow])
}
