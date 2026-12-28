"""Turns three pictures of blank things into guide mockups any brand can be
printed on: the picture, a map of what takes which paint, and where artwork sits.

    python blanks.py blanks ../../frontend/public/mockups

The pictures are AI-generated, with nobody and no lettering in them. All
measurements are pixels in the 1536 x 864 originals. See frontend/src/guide/press.js."""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw

SRC, OUT = sys.argv[1:3]
W, H, S = 1536, 864, 4
WHITE = .8148  # how bright press.js expects a blank to be, in linear light


def mask(*shapes, cut=()):
    im = Image.new('L', (W * S, H * S)); d = ImageDraw.Draw(im)
    for on, group in ((255, shapes), (0, cut)):
        for kind, p in group:
            p = [(x * S, y * S) for x, y in p]
            getattr(d, kind)(p, fill=on)
    return np.asarray(im.resize((W, H), Image.BOX)) / 255


rect = lambda x0, y0, x1, y1: ('rectangle', [(x0, y0), (x1, y1)])
poly = lambda *p: ('polygon', p)
quad = lambda x0, y0, x1, y1: grid(1, 1, lambda u, v: (x0 + (x1 - x0) * u, y1 + (y0 - y1) * v))


def grid(nu, nv, at):  # v runs up from the bottom, as press.js has it
    xy = [at(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    return {'nu': nu, 'nv': nv, 'xy': [round(c, 5) for x, y in xy for c in (x / W, y / H)]}


def save(name, src, paint, surfaces, white):
    """white: how bright the blanks are in this picture's full light."""
    im = np.asarray(Image.open(f'{SRC}/m-{src}.jpg').convert('RGB')) / 255
    lit = np.clip((im ** 2.2) * WHITE / white, 0, 1) ** (1 / 2.2)
    pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('uint8')).resize((2000, 1125), Image.LANCZOS)
    pic(lit).save(f'{OUT}/{name}.webp', quality=84, method=6)
    none = np.zeros((H, W))
    pic(np.dstack([p if p is not None else none for p in paint])).save(f'{OUT}/{name}-paint.webp', quality=92, method=6)
    json.dump({'w': 2000, 'h': 1125, 'surfaces': surfaces}, open(f'{OUT}/{name}.json', 'w'))


# The shop. Only the white woodwork takes paint: brass, gaps and glass don't.
im = np.asarray(Image.open(f'{SRC}/m-shop.jpg').convert('RGB')).astype(float)
wood = np.clip((im.min(2) - 34) / 26, 0, 1) * np.clip((78 - (im.max(2) - im.min(2))) / 25, 0, 1)
glass = [rect(190, 223, 588, 609), rect(631, 229, 836, 277), rect(877, 222, 1283, 610), rect(653, 316, 813, 556)]
door = mask(rect(631, 294, 836, 729), cut=[glass[3]])
front = mask(rect(101, 67, 1371, 206), rect(116, 204, 1354, 743), cut=glass)
save('shopfront', 'shop', [np.clip(front - door, 0, 1) * wood, door * wood, mask(('ellipse', [(1420, 125), (1492, 253)]))], {
    'fascia': quad(120, 84, 1358, 199), 'window': quad(190, 224, 588, 321), 'sign': quad(1421, 126, 1479, 252)}, .80)

# The packages. Two whites, and a bag that is printed straight on.
def sleeve(u, v):
    a = (u - .5) * 2 * 1.32
    cx, r = 1166.5 + 1.5 * v, 109.5 + 18.5 * v
    return cx + r * math.sin(a), (626 + (442 - 626) * v) + (10 - v) * math.cos(a)

edge = lambda v: [(1166.5 + 1.5 * v + (109.5 + 18.5 * v) * math.sin(t / 40 * math.pi - math.pi / 2), 626 - 184 * v + (10 - v) * math.cos(t / 40 * math.pi - math.pi / 2)) for t in range(41)]
save('packaging', 'pack', [None, mask(poly((617, 282), (932, 282), (933, 735), (617, 735))), mask(poly(*edge(1), *edge(0)[::-1]))], {
    'bag': quad(240, 262, 508, 642), 'front': quad(617, 288, 933, 735), 'sleeve': grid(32, 4, sleeve)}, .74)

# The street. Three posters behind glass.
frames = [(199, 127, 533, 597), (601, 127, 935, 597), (1003, 127, 1338, 597)]
save('street', 'street', [mask(*[rect(*f) for f in frames]), None, None], {k: quad(*f) for k, f in zip('abc', frames)}, .80)
