"""Prints the café's real artwork on photographs of blank things.
   python press.py blanks ../art ../../backend/src/scripts/demo/art
The blanks are AI-generated photographs with nobody and no lettering in them.
Ink is multiplied in linear light, so shadows, creases and grain stay on top."""
import sys, numpy as np
from PIL import Image, ImageFilter
G, A, OUT = sys.argv[1:4]
load = lambda n: Image.open(f'{G}/g-{n}.jpg').convert('RGB')
lin = lambda im: (np.asarray(im).astype(float) / 255) ** 2.2
blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))) / 255
CREAM = (246, 238, 225)

def art(name, pad=None, on=None):
    im = Image.open(f'{A}/{name}.png')
    if pad:  # stretch the ground, not the type, to the paper's proportions
        im = im.convert('RGB'); w, h = im.size; H = round(w / pad)
        o = Image.new('RGB', (w, H), im.getpixel((3, 3))); o.paste(im, (0, (H - h) // 2)); im = o
    return im.convert('RGBA')

def quad(p):  # picture -> unit square
    src = [(0, 0), (1, 0), (1, 1), (0, 1)]; M = []; b = []
    for (x, y), (u, v) in zip(p, src):
        M += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; b += [u, v]
    h = np.linalg.solve(np.array(M, float), np.array(b, float))
    def f(x, y):
        d = h[6] * x + h[7] * y + 1
        return (h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d
    return f
box = lambda x, y, w, h: quad([(x, y), (x + w, y), (x + w, y + h), (x, y + h)])

def put(img, a, f, paper=None, bend=0, soft=.6):
    """img: linear picture. paper: how bright the blank is in full light."""
    H, W = img.shape[:2]; S = 2
    y, x = (np.mgrid[0:H * S, 0:W * S] + .5) / S
    if bend:  # follow the folds
        l = blur((img @ [.21, .72, .07]) ** .45, 6); gy, gx = np.gradient(l)
        x = x + bend * np.kron(gx, np.ones((S, S))); y = y + bend * np.kron(gy, np.ones((S, S)))
    u, v = f(x, y); ok = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    aw = a.resize((max(1, a.width // 2), max(1, a.height // 2)), Image.LANCZOS) if a.width > 1.6 * W else a
    t = np.asarray(aw).astype(float) / 255; col = np.zeros((H * S, W * S, 3)); al = np.zeros((H * S, W * S))
    iy, ix = (v[ok] * t.shape[0]).astype(int), (u[ok] * t.shape[1]).astype(int)
    al[ok] = t[iy, ix, 3]; col[ok] = t[iy, ix, :3] ** 2.2 * t[iy, ix, 3:4]
    al = al.reshape(H, S, W, S).mean((1, 3)); col = col.reshape(H, S, W, S, 3).mean((1, 3))
    al = blur(al, soft); col = np.dstack([blur(col[..., i] ** .4545, soft) ** 2.2 for i in range(3)])
    # ink never goes fully black, and takes a little less evenly where the paper is rough
    ink = col * .93 + .018 * al[..., None]
    light = img / (paper or np.percentile(img[al > .5], 80))
    return img * (1 - al[..., None]) + np.clip(light, 0, 1.25) * ink

def save(img, name, crop, size):
    im = Image.fromarray((np.clip(img, 0, 1) ** .4545 * 255).astype('uint8')) if isinstance(img, np.ndarray) else img
    x, y, w, h = crop; im = im.crop((x, y, x + w, y + h)).resize(size, Image.LANCZOS)
    im.save(f'{OUT}/{name}.jpg', quality=88); return im

p = lin(load('badge'))
for (cx, cy, r), n in zip([(286, 504, 172), (763, 503, 172), (1241, 504, 172)], ['mark', 'mark-rust', 'mark-kelp']):
    p = put(p, art(n), box(cx - r * 1.077, cy - r * 1.077, r * 2.154, r * 2.154))
save(p, 'badge-marks', (0, 172, 1536, 663), (1300, 560))
# twice the size first, so the small type on the poster stays sharp, and the pins go back on top of the ink
b = load('poster'); b = b.resize((b.width * 2, b.height * 2), Image.LANCZOS); p = lin(b)
q = put(p, art('poster', .712), quad([(x * 2, y * 2) for x, y in [(334.6, 372.4), (617.6, 372.4), (617.6, 770), (334.6, 770)]]))
y, x = np.mgrid[0:b.height, 0:b.width] / 2
for cx, cy in [(345.6, 383.4), (606.4, 383.4), (606, 758.3), (346, 758.3)]:
    m = np.clip(5 - np.hypot(x - cx, y - cy), 0, 1)[..., None]; q = q * (1 - m) + p * m
save(q, 'harbour-poster', (292, 290, 1320, 1760), (900, 1200))
p = lin(load('menu')); s = 960 / 555
save(put(p, art('menu', .67), quad([(69 * s, 52 * s), (486 * s, 52 * s), (486 * s, 672.5 * s), (69 * s, 672.5 * s)])), 'menu-board', (0, 0, 960, 1280), (900, 1200))
p = lin(load('labels')); s = 1536 / 700
for x, n in zip([85.5, 272, 458], ['kenya', 'peru', 'sumatra']): p = put(p, art('label-' + n), box(x * s, 111 * s, 157.5 * s, 238.5 * s))
save(p, 'label-sheet', (110, 120, 1316, 769), (1300, 760))
p = lin(load('tote')); s = 1024 / 592
save(put(p, art('tote-print'), box((295 - 112) * s, (482 - 112) * s, 224 * s, 224 * s), bend=60), 'tote', (0, 45, 1024, 1195), (900, 1050))
p = lin(load('spec')); s = 1280 / 700
save(put(p, art('specimen'), box(47 * s, 40 * s, 590 * s, 438 * s)), 'type-specimen', (0, 14, 1280, 930), (1100, 800))
p = lin(load('bag'))
save(put(p, art('bag-print'), box(499 - 185, 610 - 260, 370, 555), bend=60), 'bag-front', (0, 28, 1024, 1252), (900, 1100))
save(load('awning'), 'awning', (0, 0, 1536, 1024), (1200, 800))
save(load('chips'), 'colour-chips', (0, 183, 1536, 640), (1200, 500))
save(load('kelp'), 'kelp-illustration', (0, 0, 931, 1280), (800, 1100))
save(load('night'), 'night-window', (12, 0, 1512, 864), (1400, 800))
save(load('sea'), 'sea-horizon', (0, 20, 1536, 987), (1400, 900))
p = lin(load('linen'))
save(put(p, art('waves').crop((0, 0, 1000, 1000)), box(0, 0, 1024, 1024), bend=260, soft=.8), 'wave-pattern', (22, 22, 980, 980), (1000, 1000))
