// Draws the flat artwork that gets printed on the objects in the studio:
// labels, posters, menus. Run from the repo root: node studio/artwork.cjs
const fs = require('fs'), path = require('path')
const { chromium } = require('playwright')
const demo = path.join(__dirname, '../backend/src/scripts/demo')
const b64 = (f) => fs.readFileSync(path.join(demo, f)).toString('base64')
const svg = (f, ink) => { let s = fs.readFileSync(path.join(demo, f), 'utf8'); if (ink) s = s.replace(/#12303a/gi, ink); return `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}` }
const C = { rust: '#b5532f', sand: '#e9d8b9', cream: '#f6efe1', sea: '#1f4e5a', deep: '#12303a', kelp: '#51693a', sun: '#e9a23b', ink: '#1b1a17' }
const img = (f, w, css = '', ink) => `<img src="${svg(f, ink)}" style="width:${w}px;${css}">`
const wave = (w, n, gap, color, sw, step = 40, amp = 9) => `<svg width="${w}" height="${n * gap}" style="display:block">${Array.from({ length: n }, (_, i) => `<path d="M${-step} ${(i + .5) * gap} ${Array.from({ length: Math.ceil(w / step) + 2 }, (_, k) => `q${step / 2} ${k % 2 ? amp * 2 : -amp * 2} ${step} 0`).join(' ')}" fill="none" stroke="${color}" stroke-width="${sw}"/>`).join('')}</svg>`
const label = (col, name, alt, notes) => `<div style="position:absolute;inset:0;background:${C.cream};color:${C.ink}"><div style="background:${col};height:34%;display:grid;place-items:center">${img('mark.svg', 210, '', C.cream)}</div><p class=d style="font-size:98px;text-align:center;margin:62px 0 0">${name}</p><p style="text-align:center;font-size:32px;margin:14px 0 34px">${alt}</p>${`<div style="margin:0 70px;border-top:4px solid ${col}"></div>`}<p style="text-align:center;font-size:36px;line-height:1.45;margin:36px 80px 0">${notes}</p><div style="position:absolute;left:70px;right:70px;bottom:56px;display:flex;justify-content:space-between;font-size:28px"><span>250 g</span><span>Harbour Road</span></div></div>`
const items = ['Filter 3', 'Flat white 3.6', 'Cortado 3.4', 'Cold brew 4', 'Cardamom bun 3.2', 'Toast, salted butter 2.8']
const ART = {
  'bag-print': [1000, 1500, `<div style="position:absolute;inset:0;text-align:center;color:${C.deep}">${img('mark.svg', 560, 'margin-top:420px')}<p class=d style="font-size:74px;margin:70px 0 0">Tide &amp; Timber</p><p style="font-size:38px;margin:14px 0">Small batch, slow roast</p></div>`, true],
  'tote-print': [1000, 1000, `<div style="position:absolute;inset:0;display:grid;place-items:center">${img('mark.svg', 760)}</div>`, true],
  'label-kenya': [800, 1200, label(C.rust, 'Kenya', 'Washed, 1,900 m', 'Blackcurrant,<br>brown sugar')],
  'label-peru': [800, 1200, label(C.sea, 'Peru', 'Washed, 1,750 m', 'Red apple,<br>toasted almond')],
  'label-sumatra': [800, 1200, label(C.kelp, 'Sumatra', 'Wet-hulled, 1,400 m', 'Cedar, dark<br>chocolate')],
  poster: [1200, 1600, `<div style="position:absolute;inset:0;background:${C.rust};color:${C.cream}"><p class=d style="font-size:640px;letter-spacing:-.03em;margin:0;position:absolute;left:-46px;top:210px;line-height:1">Tide</p><div style="position:absolute;left:0;right:0;top:0;height:120px"></div><div style="position:absolute;left:90px;right:90px;top:1010px;border-top:7px solid"></div><p class=d style="position:absolute;left:90px;top:1044px;font-size:86px;line-height:1.05;margin:0">Harbour<br>festival</p><p style="position:absolute;left:90px;bottom:90px;margin:0;font-size:42px;line-height:1.35">Harbour Road<br>Open from six</p><div style="position:absolute;right:96px;bottom:96px;width:230px;height:230px;border-radius:50%;background:${C.sun}"></div></div>`],
  menu: [1200, 1600, `<div style="position:absolute;inset:0;background:${C.deep};color:${C.cream};padding:110px 110px"><div style="display:flex;justify-content:space-between;align-items:end"><p class=d style="font-size:150px;margin:0;line-height:1">Today</p>${img('mark.svg', 170, '', C.cream)}</div><div style="border-top:6px solid ${C.sun};margin:56px 0 40px"></div>${items.map((t) => { const m = t.match(/(.*) (\S+)$/); return `<p style="display:flex;justify-content:space-between;margin:0;padding:29px 0;font-size:68px" class=d><span>${m[1]}</span><span>${m[2]}</span></p>` }).join('')}</div>`],
  specimen: [1500, 1100, `<div style="position:absolute;inset:0;color:${C.ink}"><p class=d style="font-size:660px;line-height:1;margin:0;position:absolute;left:90px;top:60px">Rg</p><div class=d style="position:absolute;right:110px;top:200px;font-size:104px;line-height:1.25"><span style="color:${C.rust}">Roast</span><br>Grind<br><span style="color:${C.sea}">Pour</span></div><div style="position:absolute;left:110px;right:110px;bottom:240px;border-top:5px solid"></div><p class=d style="position:absolute;left:110px;bottom:92px;font-size:50px;margin:0;line-height:1.35">ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz 0123456789</p></div>`, true],
  stripes: [1200, 600, `<div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,${C.rust} 0 100px,${C.cream} 100px 200px)"></div>`],
  fascia: [2400, 300, `<div style="position:absolute;inset:0;display:grid;place-items:center"><div style="display:flex;align-items:center;gap:60px">${img('mark.svg', 190, '', C.cream)}<p class=d style="margin:0;font-size:170px;color:${C.cream};line-height:1">Tide &amp; Timber</p></div></div>`, true],
  waves: [1600, 1600, `<div style="position:absolute;inset:0;background:${C.sea}">${wave(1600, 24, 1600 / 24, '#cfe0dc', 13, 50, 13)}</div>`],
  mark: [1000, 1000, `<div style="position:absolute;inset:0;display:grid;place-items:center">${img('mark.svg', 940, '')}</div>`, true],
  'mark-rust': [1000, 1000, `<div style="position:absolute;inset:0;display:grid;place-items:center">${img('mark.svg', 940, '', C.rust)}</div>`, true],
  'mark-kelp': [1000, 1000, `<div style="position:absolute;inset:0;display:grid;place-items:center">${img('mark.svg', 940, '', C.kelp)}</div>`, true],
  'mark-cream': [1000, 1000, `<div style="position:absolute;inset:0;display:grid;place-items:center">${img('mark.svg', 940, '', C.cream)}</div>`, true],
}
;(async () => {
  const out = path.join(__dirname, 'art'); fs.mkdirSync(out, { recursive: true })
  const b = await chromium.launch(); const p = await b.newPage()
  for (const [name, [w, h, html, clear]] of Object.entries(ART)) {
    await p.setViewportSize({ width: w, height: h })
    await p.setContent(`<style>@font-face{font-family:Y;src:url(data:font/woff2;base64,${b64('YoungSerif-Regular.woff2')})}@font-face{font-family:H;src:url(data:font/woff2;base64,${b64('HankenGrotesk-Variable.woff2')});font-weight:100 900}*{box-sizing:border-box}body{margin:0;font-family:H;font-weight:500}.d{font-family:Y;font-weight:400}</style>${html}`)
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: path.join(out, name + '.png'), omitBackground: Boolean(clear) })
  }
  await b.close()
})()
