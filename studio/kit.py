"""Shared pieces for the Moodloom photo studio: materials, lights, objects.

Everything is modelled here and photographed with Blender's path tracer, so
paper has grain, folds catch the light and shadows land where they should.
Units are decimetres-ish: a coffee bag is about 2.4 high.
"""
import json, math, os, sys
import bpy
bpy.utils  # noqa
sys.path.append(os.path.join(bpy.utils.system_resource('SCRIPTS'), 'addons_core'))
import cycles as _cycles
if not hasattr(bpy.types.Scene, 'cycles'):
    _cycles.register()
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('STUDIO_OUT', os.path.join(HERE, 'out'))
DRAFT = os.environ.get('DRAFT')
os.makedirs(OUT, exist_ok=True)
D = bpy.data


def lin(hexa):
    v = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in v) + (1,)


def reset(w, h, spp=96, look='Khronos PBR Neutral', exposure=0.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    k = 0.4 if DRAFT else 1
    s.render.resolution_x, s.render.resolution_y = int(w * k), int(h * k)
    s.render.resolution_percentage = 100
    s.cycles.samples = 24 if DRAFT else int(spp * .32)
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 8
    s.render.use_persistent_data = True
    s.view_settings.view_transform = look
    s.view_settings.exposure = exposure
    if look == 'AgX': s.view_settings.look = 'AgX - Punchy'
    s.world = D.worlds.new('w')
    s.world.use_nodes = True
    return s


def hdri(name, strength=1.0, turn=0.0):
    nt = bpy.context.scene.world.node_tree
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = D.images.load(os.path.join(bpy.utils.system_resource('DATAFILES'), 'studiolights', 'world', name + '.exr'))
    mp, tc = nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexCoord')
    mp.inputs['Rotation'].default_value[2] = math.radians(turn)
    nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], env.inputs[0])
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    nt.links.new(env.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength


def ambient(color, strength):
    bg = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = lin(color); bg.inputs[1].default_value = strength


def look_at(ob, target):
    ob.rotation_euler = (Vector(target) - ob.location).to_track_quat('-Z', 'Y').to_euler()


def camera(pos, target, lens=70, fstop=None, focus=None, shift=(0, 0)):
    c = D.objects.new('cam', D.cameras.new('cam'))
    bpy.context.scene.collection.objects.link(c)
    c.location = pos; look_at(c, target); c.data.lens = lens
    c.data.shift_x, c.data.shift_y = shift
    if fstop:
        c.data.dof.use_dof = True; c.data.dof.aperture_fstop = fstop
        c.data.dof.focus_distance = (Vector(focus or target) - c.location).length
    bpy.context.scene.camera = c
    return c


def area(pos, target, size, power, color='#ffffff', size_y=None):
    l = D.lights.new('a', 'AREA'); l.energy = power; l.color = lin(color)[:3]
    l.shape = 'RECTANGLE'; l.size = size; l.size_y = size_y or size
    o = D.objects.new('a', l); bpy.context.scene.collection.objects.link(o)
    o.location = pos; look_at(o, target)
    return o


def sun(direction, strength, angle=1.0, color='#fff1dc'):
    l = D.lights.new('s', 'SUN'); l.energy = strength; l.angle = math.radians(angle); l.color = lin(color)[:3]
    o = D.objects.new('s', l); bpy.context.scene.collection.objects.link(o)
    o.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return o


# ── materials ───────────────────────────────────────────────────────────
class Mat:
    """A principled material with a few chained helpers."""
    def __init__(self, color='#ffffff', rough=.6, **more):
        self.m = D.materials.new('m'); self.m.use_nodes = True
        self.t = self.m.node_tree; self.b = next(n for n in self.t.nodes if n.type == 'BSDF_PRINCIPLED')
        self.b.inputs['Base Color'].default_value = lin(color); self.b.inputs['Roughness'].default_value = rough
        for k, v in more.items():
            self.b.inputs[k.replace('_', ' ')].default_value = v
        self.normal = None; self.coord = self.t.nodes.new('ShaderNodeTexCoord')

    def n(self, kind, **inputs):
        n = self.t.nodes.new('ShaderNode' + kind)
        for k, v in inputs.items():
            n.inputs[k.replace('_', ' ')].default_value = v
        return n

    def link(self, a, b): self.t.links.new(a, b); return self

    def noise(self, scale=(1, 1, 1), freq=5, detail=6, rough=.6, space='Object'):
        mp = self.n('Mapping', Scale=scale); self.link(self.coord.outputs[space], mp.inputs[0])
        nz = self.n('TexNoise', Scale=freq, Detail=detail, Roughness=rough); self.link(mp.outputs[0], nz.inputs['Vector'])
        return nz.outputs[0]

    def ramp(self, fac, stops):
        r = self.n('ValToRGB'); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for el, (p, c) in zip(e, stops):
            el.position = p; el.color = lin(c) if isinstance(c, str) else (c, c, c, 1)
        self.link(fac, r.inputs[0]); return r.outputs[0]

    def color(self, out): return self.link(out, self.b.inputs['Base Color'])
    def rough(self, out): return self.link(out, self.b.inputs['Roughness'])

    def bump(self, height, strength=.2, distance=.02):
        b = self.n('Bump', Strength=strength, Distance=distance); self.link(height, b.inputs['Height'])
        if self.normal: self.link(self.normal, b.inputs['Normal'])
        self.normal = b.outputs[0]; return self.link(self.normal, self.b.inputs['Normal'])

    def mul(self, a, b, fac=1.0, mode='MULTIPLY'):
        m = self.t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = mode
        col = [i for i in m.inputs if i.type == 'RGBA']; m.inputs[0].default_value = fac
        self.link(a, col[0])
        if isinstance(b, str): col[1].default_value = lin(b)
        else: self.link(b, col[1])
        if not isinstance(fac, (int, float)): self.link(fac, m.inputs[0])
        return next(o for o in m.outputs if o.type == 'RGBA')

    def image(self, path, space='UV', clip=True):
        i = self.n('TexImage'); i.image = D.images.load(path if os.path.isabs(path) else os.path.join(HERE, 'art', path))
        i.extension = 'CLIP' if clip else 'REPEAT'; i.interpolation = 'Cubic'
        self.link(self.coord.outputs[space], i.inputs[0]); return i

    def print(self, path, base=None, tooth=.12):
        """Ink on whatever is underneath: artwork multiplies the stock."""
        i = self.image(path)
        under = base or self.b.inputs['Base Color'].default_value
        if base is None:
            c = self.n('RGB'); c.outputs[0].default_value = under; base = c.outputs[0]
        fac = i.outputs['Alpha']
        ink = self.mul(i.outputs['Color'], self.ramp(self.noise(freq=70, detail=3), [(.3, '#e6e6e6'), (.7, '#ffffff')]), .6)  # ink sits in the grain
        m = self.t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'
        col = [x for x in m.inputs if x.type == 'RGBA']
        self.link(fac, m.inputs[0]); self.link(base, col[0]); self.link(ink, col[1])
        self.color(next(o for o in m.outputs if o.type == 'RGBA')); return i


def paper(color='#f7f3ea', rough=.72, grain=.12):
    m = Mat(color, rough); m.bump(m.noise(freq=90, detail=4), grain, .004); m.bump(m.noise(freq=5, detail=2), .12, .01)
    return m


def kraft(color='#b8946a'):
    m = Mat(color, .7)
    fibre = m.noise((1, 1, .3), 150, 5, .75); fleck = m.noise((1, 1, .6), 260, 3, .7); cloud = m.noise(freq=1.6, detail=5)
    a = m.ramp(fibre, [(.3, '#aa8860'), (.7, '#c4a27a')]); b = m.ramp(fleck, [(.27, '#7d5f40'), (.36, '#ffffff')])
    c = m.mul(m.mul(a, b, .5), m.ramp(cloud, [(.3, '#e4dcd1'), (.7, '#ffffff')]), .8)
    m.stock = c; m.color(c); m.bump(fibre, .1, .004)
    m.bump(m.ramp(m.noise(freq=2.6, detail=2, rough=.4), [(.47, 0), (.5, 1), (.53, 0)]), .16, .03)   # handling creases
    return m


def wood(dark='#4a2f1c', mid='#7a5233', light='#9b6d45', plank=1.4, along='y', rough=.45):
    m = Mat(mid, rough)
    s = (1, .06, 1) if along == 'y' else (.06, 1, 1)
    g = m.noise(s, 9, 8, .65); f = m.noise(s, 55, 6, .7); w = m.noise(s, 2.2, 3)
    c = m.mul(m.ramp(g, [(.3, dark), (.5, mid), (.72, light)]), m.ramp(f, [(.32, '#8a7a6c'), (.55, '#ffffff')]), .75)
    c = m.mul(c, m.ramp(w, [(.3, '#b9ab9d'), (.7, '#ffffff')]), .8)
    m.color(c); m.rough(m.ramp(g, [(.3, rough + .15), (.8, rough - .05)])); m.bump(f, .16, .006); m.stock = c
    return m


def concrete(base='#a7a6a0', dark='#84837d', light='#bdbcb6'):
    m = Mat(base, .88)
    a = m.noise(freq=1.1, detail=10, rough=.68); b = m.noise(freq=14, detail=8, rough=.7); pit = m.noise(freq=34, detail=2)
    c = m.mul(m.ramp(a, [(.32, dark), (.68, light)]), m.ramp(b, [(.3, '#c9c7c1'), (.65, '#ffffff')]), .7)
    c = m.mul(c, m.ramp(pit, [(.24, '#6d6b66'), (.3, '#ffffff')]), .6)
    m.color(c); m.bump(b, .25, .03); m.bump(m.ramp(pit, [(.24, 0), (.32, 1)]), .4, .03); m.stock = c
    return m


# ── objects ─────────────────────────────────────────────────────────────
def link(ob):
    bpy.context.scene.collection.objects.link(ob); return ob


def mesh(name, verts, faces, mat=None, uvs=None, smooth=True):
    me = D.meshes.new(name); me.from_pydata(verts, [], faces); me.validate(); me.update()
    if uvs:
        l = me.uv_layers.new()
        for p in me.polygons:
            for li, vi in zip(p.loop_indices, p.vertices): l.data[li].uv = uvs[vi]
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if mat: me.materials.append(mat.m)
    return link(D.objects.new(name, me))


def grid(name, fn, nu, nv, mat=None, uv=True):
    vs, uvs = [], []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u, v = i / nu, j / nv; vs.append(tuple(fn(u, v))); uvs.append((u, v))
    w = nu + 1
    fs = [(j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i) for j in range(nv) for i in range(nu)]
    return mesh(name, vs, fs, mat, uvs if uv else None)


def box(size, pos, mat, bevel=.01, rot=(0, 0, 0), segs=3):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh('box', v, f, mat, smooth=False); o.location = pos; o.rotation_euler = [math.radians(r) for r in rot]
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = segs; b.limit_method = 'NONE'; b.harden_normals = True
        o.data.polygons.foreach_set('use_smooth', [True] * 6)
    return o


def slab(w, h, t, r, mat, bevel=.03, pos=(0, 0, 0), rot=(0, 0, 0)):
    """A rounded rectangle lying in XY: phones, tablets, tins."""
    pts = [(sx * (w / 2 - r) + r * math.cos(a0 + k * math.pi / 32), sy * (h / 2 - r) + r * math.sin(a0 + k * math.pi / 32))
           for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, math.pi * 1.5)) for k in range(17)]
    n = len(pts); v = [(x, y, -t / 2) for x, y in pts] + [(x, y, t / 2) for x, y in pts]
    f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    o = mesh('slab', v, f, mat); o.location = pos; o.rotation_euler = [math.radians(a) for a in rot]
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 5; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50); b.harden_normals = True
    return o


def frond(toward, at, rib, length=6, blade=2.0, n=24, width=.1, bow=.5):
    """A palm leaf held out of shot, for the shadow it throws."""
    d = Vector(toward).normalized(); r = Vector(rib); r = (r - d * r.dot(d)).normalized(); q = d.cross(r)
    vs, fs = [], []
    for k in range(n):
        t = k / (n - 1); base = Vector(at) + r * t * length + q * bow * t * t * length * .3
        for side in (-1, 1):
            a = math.radians(62 - 34 * t); ln = blade * math.sin(math.pi * (.12 + .8 * t)) ** .7
            u = (r * math.cos(a) + q * side * math.sin(a)); w = u.cross(d).normalized() * width; droop = r * -.18 * ln
            i = len(vs); vs += [base, base + u * ln * .4 + w, base + u * ln + droop, base + u * ln * .4 - w]; fs.append((i, i + 1, i + 2, i + 3))
        if k: i = len(vs); p = Vector(at) + r * (t - 1 / (n - 1)) * length + q * bow * (t - 1 / (n - 1)) ** 2 * length * .3; e = q * .035; vs += [p - e, p + e, base + e, base - e]; fs.append((i, i + 1, i + 2, i + 3))
    o = mesh('frond', vs, fs, Mat('#30402a')); o.visible_camera = False; return o


def lathe(profile, mat, pos=(0, 0, 0), n=128, uv=None):
    k = len(profile)
    def fn(u, v):
        i = v * (k - 1); a = min(int(i), k - 2); t = i - a
        r = profile[a][0] * (1 - t) + profile[a + 1][0] * t; z = profile[a][1] * (1 - t) + profile[a + 1][1] * t
        an = u * 2 * math.pi - math.pi / 2; return r * math.cos(an), r * math.sin(an), z
    o = grid('lathe', fn, n, k - 1, mat); o.location = pos; return o


def rounded(points, r=.03, steps=6):
    """Round the corners of a profile so edges catch light."""
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        A, B, C = Vector(a), Vector(b), Vector(c); d1, d2 = (A - B), (C - B)
        q = min(r, d1.length / 2.1, d2.length / 2.1); p, s = B + d1.normalized() * q, B + d2.normalized() * q
        out += [tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * B + t * t * s) for t in [i / steps for i in range(steps + 1)]]
    return out + [points[-1]]


def sheet(w, h, mat, curl=0.0, thick=.004, seed=0, wrinkle=0.0, n=60):
    """A piece of paper lying in XY, artwork the right way up along +Y."""
    def fn(u, v):
        x, y = (u - .5) * w, (v - .5) * h
        z = curl * ((abs(u - .5) * 2) ** 3 * .5 + (abs(v - .5) * 2) ** 3 * .5) * (1 + .5 * noise.noise((u * 2 + seed, v * 2, seed)))
        if wrinkle: z += wrinkle * noise.noise((x * 1.4 + seed, y * 1.4, 3.1)) + wrinkle * .35 * abs(noise.noise((x * 4 + seed, y * 4, 7)))
        return x, y, z
    o = grid('sheet', fn, n, n, mat)
    s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = thick; s.offset = -1
    e = o.modifiers.new('e', 'EDGE_SPLIT'); e.split_angle = math.radians(40)   # a cut edge, not a pillow
    return o


def seamless(mat, back=7, high=9, wide=40, r=2.5):
    """A photographer's paper sweep."""
    pts = [(-30, 0)] + [(back - r + r * math.sin(a), r - r * math.cos(a)) for a in [i / 16 * math.pi / 2 for i in range(17)]] + [(back, high)]
    k = len(pts)
    return grid('sweep', lambda u, v: ((u - .5) * wide, pts[round(v * (k - 1))][0], pts[round(v * (k - 1))][1]), 1, k - 1, mat)


def coffee_bag(stock, w=1.55, h=2.35, d=.86, pos=(0, 0, 0), turn=0, seed=1):
    """A block-bottom bag: full at the base, sides folded in, rolled at the top."""
    NU, NV = 240, 200
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    def section(t, v):
        dep = d * (1 - .88 * max(0, (v - .42) / .58) ** 1.25); wid = w * (1 + .025 * math.sin(v * math.pi))
        k = t * 4; i = int(k) % 4; f = k - int(k)                 # front, right side, back, left side
        (ax, ay), (bx, by) = corners[i], corners[(i + 1) % 4]
        x, y = (ax + (bx - ax) * f) * wid / 2, (ay + (by - ay) * f) * dep / 2
        e = 1 - abs(2 * f - 1)                                    # 0 at a corner, 1 mid-panel
        if i in (1, 3):
            fold = max(0, v - .1) ** .8 * .3 * e                  # the gusset, creased down its middle
            x -= math.copysign(fold * wid * .5, x)
        else:
            swell = math.sin(min(1, v * 1.15) * math.pi) * .085 * (1 - (2 * f - 1) ** 2)
            y += math.copysign(swell, y)
        return x, y, v * h, e, i
    def fn(u, v):
        x, y, z, e, i = section(min(u, .99999), v)
        p = Vector((x * 1.1 + seed, y * 1.1 + seed, z * .9))
        soft = noise.noise(p) * .03 + noise.noise(p * 2.3) * .012
        # Folds that start at the roll and the corners and die out into the panel.
        ridge = (1 - abs(noise.noise(Vector((x * 2.6 + z * .9 + seed, z * .7, seed))))) ** 9 * .05 * (.25 + v)
        out = (soft + ridge) * min(1, e * 3) * (.4 + .6 * min(1, v * 6))
        return (x, y + math.copysign(out, y), z) if i in (0, 2) else (x + math.copysign(out * .5, x), y, z)
    o = grid('bag', fn, NU, NV, stock)
    # Front panel artwork: planar from the front.
    uv = o.data.uv_layers[0]
    for p in o.data.polygons:
        front = p.index % NU < NU // 4
        for li, vi in zip(p.loop_indices, p.vertices):
            c = o.data.vertices[vi].co
            uv.data[li].uv = ((c.x / w + .5, c.z / h) if front else (-1, -1))
    o.location = pos; o.rotation_euler[2] = math.radians(turn)
    # The top, folded over twice: a flat band with a soft edge.
    def roll(u, v):
        a = v * 2 * math.pi; x = (u - .5) * w * .99
        cy, sy = math.cos(a), math.sin(a)
        y = math.copysign(abs(cy) ** .5, cy) * (.052 + .006 * noise.noise((x * 2, 1, seed))); z = math.copysign(abs(sy) ** .35, sy) * .17
        return x, y + .02 * noise.noise((x * 1.6, 2, seed)), z + .012 * noise.noise((x * 1.3, 5, seed))
    r = grid('roll', roll, 100, 64, stock); r.parent = o; r.location = (0, -.05, h + .02)
    for p in r.data.polygons:
        for li in p.loop_indices: r.data.uv_layers[0].data[li].uv = (-1, -1)
    return o


def paper_cup(body, sleeve, lid, pos=(0, 0, 0), h=2.0, turn=0):
    r0, r1 = .5, .72
    R = lambda z: r0 + (r1 - r0) * z / h
    c = lathe(rounded([(0, .05), (r0 - .03, .05), (r0 - .03, 0), (r0, 0), (r1, h)], .015), body, pos)
    z0, z1 = h * .27, h * .74
    s = lathe(rounded([(R(z0), z0), (R(z0) + .028, z0), (R(z1) + .028, z1), (R(z1), z1)], .008), sleeve, pos)
    l = lathe(rounded([(r1 - .02, h - .06), (r1 + .06, h - .05), (r1 + .065, h + .05), (r1 + .01, h + .09), (r1 - .04, h + .23), (r1 - .1, h + .24), (r1 - .13, h + .17), (0, h + .17)], .02), lid, pos)
    for o in (c, s, l): o.rotation_euler[2] = math.radians(turn)
    return R, (z0, z1), (c, s, l)


# ── taking the picture ──────────────────────────────────────────────────
def shoot(name, quality=90):
    s = bpy.context.scene
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('shot', name, flush=True)


def project(points):
    """World points to 0..1 image coordinates, y down."""
    from bpy_extras.object_utils import world_to_camera_view as w2c
    s = bpy.context.scene; bpy.context.view_layer.update()
    out = []
    for p in points:
        c = w2c(s, s.camera, Vector(p)); out.append((round(c.x, 5), round(1 - c.y, 5)))
    return out


def surface(fn, nu, nv):
    """A patch artwork can be printed on: its grid as seen by the camera."""
    return {'nu': nu, 'nv': nv, 'xy': [c for p in project([fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]) for c in p]}
