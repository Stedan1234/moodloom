"""The mark, woven out of real yarn: three threads drop, one runs through.

  python weave.py <out folder> [first] [last] [step]

166 pictures with a clear background and their shadow kept, so they can sit on
any light colour. 0-20, 20-40 and 40-60 drop the three upright threads,
60-150 runs the yellow one over, under, over. The rest lets it settle.
"""
import math, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import *
import numpy as np

out = sys.argv[1]
first, last, step = [int(a) for a in sys.argv[2:5]] + [0, 166, 1][len(sys.argv[2:5]):]
os.makedirs(out, exist_ok=True)

SIZE = int(os.environ.get('SIZE', 1080))
R = .215          # thickness of a thread; the drawn mark is 4.2 wide in 32
PLIES, FIBRES, POINTS = 4, 9, 260
smooth = lambda t: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, t)))


def bez(p, n=80):
    t = np.linspace(0, 1, n)[:, None]
    p = [np.array(q, float) for q in p]
    return (1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t ** 2 * p[2] + t ** 3 * p[3]


# From the drawn mark, 32 across, to the scene: 10 to 1, y up, middle at 0.
flat = np.vstack([
    bez([(-46, 40), (-30, 46), (-3.5, 30), (2, 16)], 160)[:-1],
    bez([(2, 16), (6, 6), (10, 6), (16, 16)])[:-1],
    bez([(16, 16), (22, 26), (26, 26), (30, 16)])[:-1],
    bez([(30, 16), (32, 11), (36, 4), (40, -6)])])
track = np.column_stack([(flat[:, 0] - 16) / 10, (16 - flat[:, 1]) / 10])
far = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(track, axis=0).T))])
def along(d): return np.column_stack([np.interp(d, far, track[:, 0]), np.interp(d, far, track[:, 1])])
start = far[159]; end = far[159 + 79 * 2]
LONG = end - start


def height(x):
    # Over the first, under the second, over the third.
    bump = lambda c: np.exp(-((x - c) / .3) ** 2)
    return R + 2 * R * .86 * (bump(-.8) + bump(.8))


class Yarn:
    def __init__(self, colour, seed):
        self.r = np.random.default_rng(seed)
        self.mats = []
        for k in (.82, 1, 1.13):
            c = [min(1, v * k) for v in lin(colour)[:3]] + [1]
            m = D.materials.new('yarn'); m.use_nodes = True
            b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            b.inputs['Base Color'].default_value = c
            b.inputs['Roughness'].default_value = .85
            b.inputs['Sheen Weight'].default_value = .45
            b.inputs['Sheen Tint'].default_value = c
            # Combed fibre: fine streaks that run with the strand.
            nt = m.node_tree; uv = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (70, 26, 1)
            tex = nt.nodes.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value = 1; tex.inputs['Detail'].default_value = 5
            bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = .55; bump.inputs['Distance'].default_value = .02
            nt.links.new(uv.outputs['UV'], mp.inputs[0]); nt.links.new(mp.outputs[0], tex.inputs['Vector'])
            nt.links.new(tex.outputs[0], bump.inputs['Height']); nt.links.new(bump.outputs[0], b.inputs['Normal'])
            self.mats.append(m)
        self.curves = [self._curve(.044, POINTS, self.mats[i % 3]) for i in range(PLIES * FIBRES)]
        self.wild = self.r.random((PLIES * FIBRES, 4))
        self.hairs = [self._curve(0.0026, 7, self.mats[2]) for _ in range(260)]
        self.hs = self.r.random((260, 6))

    def _curve(self, bevel, n, m):
        c = D.curves.new('fibre', 'CURVE'); c.dimensions = '3D'
        c.bevel_depth = bevel; c.bevel_resolution = 2; c.use_fill_caps = True
        s = c.splines.new('POLY'); s.points.add(n - 1); c.materials.append(m)
        o = D.objects.new('fibre', c); bpy.context.scene.collection.objects.link(o)
        return o

    def lay(self, centre, show=True):
        """centre(u) gives where the middle of the yarn is, u from 0 to 1."""
        for o in self.curves + self.hairs: o.hide_render = not show
        if not show: return
        u = np.linspace(0, 1, POINTS); c = centre(u)
        d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
        side = np.cross(d, [0, 0, 1.]); side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9
        up = np.cross(side, d)
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
        # The ends are cut, so they round off a little.
        close = np.minimum(length, length[-1] - length)
        full = np.sqrt(np.clip(close / .16, .12, 1))
        around = lambda a, r: side * (np.cos(a) * r)[:, None] + up * (np.sin(a) * r)[:, None]
        for i, o in enumerate(self.curves):
            ply, f = divmod(i, FIBRES); w = self.wild[i]
            a = ply / PLIES * 2 * np.pi + length * 5.2
            p = c + around(a, R * .52 * full)
            if f:
                b = f / (FIBRES - 1) * 2 * np.pi - length * 9 + w[0]
                wob = R * (.37 + .035 * np.sin(length * (9 + 5 * w[1]) + w[2] * 9))
                p = p + around(b, wob * full)
            self._set(o, p)
        for h, o in zip(self.hs, self.hairs):
            k = int(h[0] * (POINTS - 24)) + 6
            idx = np.clip(np.arange(7) * 3 + k, 0, POINTS - 1)
            a = h[1] * 6.28 + np.linspace(0, 1.4 * (h[2] - .5), 7)
            lift = R * .92 + np.linspace(0, 1, 7) ** 1.6 * .13 * h[3]
            p = c[idx] + side[idx] * (np.cos(a) * lift)[:, None] + up[idx] * (np.sin(a) * lift)[:, None]
            self._set(o, p)

    def _set(self, o, p):
        o.data.splines[0].points.foreach_set('co', np.column_stack([p, np.ones(len(p))]).ravel())
        o.data.update_tag()


s = reset(SIZE, SIZE, 100, 'Standard')
s.cycles.samples = int(os.environ.get('SPP', 24)); s.cycles.max_bounces = 3
s.cycles.denoising_prefilter = 'FAST'; s.cycles.denoising_quality = os.environ.get('CLEAN', 'BALANCED')
s.render.film_transparent = True
s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
ambient('#dfe6ea', .62)
bpy.ops.mesh.primitive_plane_add(size=60); ground = bpy.context.object; ground.is_shadow_catcher = True
area((-4.5, 5.5, 7), (0, 0, 0), 2.6, 560, '#fff4e4')
area((6, -3, 6), (0, 0, 0), 5, 90, '#dcebff')
camera((0, -1.15, 11.5), (0, -.02, .1), 90)

ups = [Yarn('#1b443b', i + 1) for i in range(3)]
weft = Yarn('#f2b705', 9)

for f in range(first, last, step):
    for i, y in enumerate(ups):
        t = (f - i * 20) / 20
        x = (i - 1) * .8
        def centre(u, t=t, x=x, i=i):
            k = min(1, max(0, t)); drop = (1 - k) ** 2.2
            v = 1.2 - 2.4 * u
            sway = drop * .55 * np.sin(u * 5 + i * 2 + 2) + .05 * (1 - smooth((t - 1) / 1.2)) * np.sin(u * 7 + t * 9) * (t > .4)
            z = R + drop * 2.6 + drop * .5 * np.sin(u * 4 + i)
            # The yellow one goes beneath the middle, which rides up over it.
            return np.column_stack([x + sway, v + drop * 5.2, z + 2 * R * .8 * np.exp(-(v / .34) ** 2) * (i == 1) * smooth((f - 92) / 18)])
        y.lay(centre, t > 0)
    t = (f - 60) / 90
    # In steps: a pull for each crossing.
    pull = lambda t: sum(smooth((t - a) / .3) * w for a, w in ((0, .5), (.28, .2), (.56, .3)))
    k = pull(min(1, max(0, t)))
    if 1 < t < 1.3: k += .006 * math.sin((t - 1) * 42) * (1.3 - t) / .3
    head = start * .1 + (end - start * .1) * k
    def centre(u):
        d = head - LONG + u * LONG
        p = along(np.clip(d, 0, None)); q = np.clip(-d, 0, None)
        p[:, 0] -= q
        slack = (1 - smooth((t - .75) / .3))
        p[:, 1] += slack * .1 * np.sin(u * 9 + 6 * k)
        lead = np.clip(1 - (head - d) / .5, 0, 1) * (1 - smooth((t - .8) / .2))
        return np.column_stack([p, height(p[:, 0]) + lead * .12])
    weft.lay(centre, t > 0)
    s.render.filepath = os.path.join(out, f'{f:03d}.png')
    bpy.ops.render.render(write_still=True)
