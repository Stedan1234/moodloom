"""The darkroom: takes what the camera made (studio/out) to where it is used.

python studio/develop.py [folder of renders]
"""
import glob, os, shutil, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'studio', 'out')
DEMO, LAND, MOCK = (os.path.join(ROOT, p) for p in ('backend/src/scripts/demo/art', 'frontend/public/landing', 'frontend/public/mockups'))
os.makedirs(MOCK, exist_ok=True)

for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    name = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGB')
    if name.endswith('-paint'):
        im.save(f'{MOCK}/{name}.webp', lossless=True, method=6)
    elif os.path.exists(f'{f[:-4]}.json'):
        im.save(f'{MOCK}/{name}.webp', quality=92, method=6)
        shutil.copy(f'{f[:-4]}.json', f'{MOCK}/{name}.json')
    else:
        # A touch of film grain; renders are otherwise too clean to believe.
        a = np.asarray(im).astype('float32')
        g = np.random.default_rng(7).normal(0, 1, a.shape[:2])
        g = (g + np.roll(g, 1, 0) + np.roll(g, 1, 1)) / 1.7
        light = a.mean(2) / 255
        a += (g * (2.2 + 5 * light * (1 - light)))[..., None]
        im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
        im.save(f'{DEMO}/{name}.jpg', quality=90, optimize=True, progressive=True)
        im.thumbnail((720, 720), Image.LANCZOS)
        im.save(f'{LAND}/{name}.webp', quality=82, method=6)
    print(name)
