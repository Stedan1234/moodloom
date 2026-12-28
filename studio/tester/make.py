"""The testers' PDF: guide.html printed, with real boxes to type in on top.

    python make.py <picture of the figure.png> <out.pdf>
"""
import io, os, subprocess, sys, json, tempfile
from pypdf import PdfReader, PdfWriter
from reportlab.pdfgen import canvas
from reportlab.lib.colors import Color

here = os.path.dirname(os.path.abspath(__file__)); fig, out = map(os.path.abspath, sys.argv[1:3])
html = open(here + '/guide.html').read().replace('FONTS', 'file://' + os.path.abspath(here + '/../../frontend/node_modules')).replace('FIGURE', 'file://' + fig)
tmp = tempfile.mkdtemp(); open(tmp + '/g.html', 'w').write(html)
open(tmp + '/p.cjs', 'w').write('''const { chromium } = require('playwright'); (async () => { const b = await chromium.launch(), p = await b.newPage(); await p.goto('file://%s/g.html'); await p.evaluate(() => document.fonts.ready);
const r = await p.evaluate(() => { const mm = 72 / 96, out = []; document.querySelectorAll('section').forEach((s, i) => { const a = s.getBoundingClientRect(); if (s.scrollHeight > s.clientHeight + 1) console.log('too long', i);
const foot = s.querySelector('.foot'), kids = [...s.children].filter((k) => k !== foot && !k.matches('.me')); out.push({ page: i, spare: foot ? foot.getBoundingClientRect().top - Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)) : 0, boxes: [...s.querySelectorAll('.f')].map((f) => { const q = f.getBoundingClientRect(); return { n: f.dataset.n, kind: 'tick' in f.dataset ? 'tick' : 'line' in f.dataset ? 'line' : 'text', x: (q.left - a.left) * mm, y: (q.top - a.top) * mm, w: q.width * mm, h: q.height * mm, tip: (f.parentElement.querySelector('h3, p') || f).textContent }; }) }); }); return out; });
await p.pdf({ path: '%s/g.pdf', preferCSSPageSize: true, printBackground: true }); console.log(JSON.stringify(r)); await b.close(); })();''' % (tmp, tmp))
pages = json.loads(subprocess.run(['node', tmp + '/p.cjs'], capture_output=True, text=True, check=True).stdout.strip().split('\n')[-1])
base = PdfReader(tmp + '/g.pdf'); H = float(base.pages[0].mediabox.height); buf = io.BytesIO(); c = canvas.Canvas(buf, pagesize=(float(base.pages[0].mediabox.width), H))
clear = Color(1, 1, 1, 0); ink = Color(.09, .13, .11)
for p in pages:
    for b in p['boxes']:
        k = dict(name=b['n'], tooltip=b['tip'], x=b['x'] + 2, y=H - b['y'] - b['h'] + 2, borderWidth=0, fillColor=None, borderColor=None, textColor=ink, forceBorder=False)
        if b['kind'] == 'tick': c.acroForm.checkbox(**k, size=b['h'] - 4, buttonStyle='check')
        else: c.acroForm.textfield(**k, width=b['w'] - 4, height=b['h'] - 4, fontSize=11, fontName='Helvetica', maxlen=5000, fieldFlags='multiline' if b['kind'] == 'text' else '')
    c.showPage()
c.save(); buf.seek(0)
form = PdfReader(buf); w = PdfWriter(clone_from=form)
for page, under in zip(w.pages, base.pages): page.merge_page(under, over=False)
w.add_metadata({'/Title': 'Testing Moodloom', '/Author': 'Stedan'}); w.compress_identical_objects(); w.write(out)
print(len(base.pages), 'pages', os.path.getsize(out) // 1024, 'KB; room left:', [round(p['spare']) for p in pages], 'fields:', len(PdfReader(out).get_fields()))
