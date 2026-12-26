"""Blank things to print a brand on, for the guide's "In use" pages.

Each scene is photographed with everything the brand will colour left white.
Three files come out: the photograph, a map of what gets painted (up to three
paints: red, green, blue), and the shape each piece of artwork takes in the
picture. The browser multiplies colour and artwork into the photograph, so
the light on the paper stays the light on the paper.
"""
from kit import *

WHITE = '#e9e9e9'
SURF = {}


def blank(rough=.65, **k):
    m = Mat(WHITE, rough, **k); m.bump(m.noise(freq=70, detail=4), .08, .004); return m


def paint(o, n):
    """Mark an object as painted by the brand: 1, 2 or 3."""
    for x in (o if isinstance(o, (list, tuple)) else [o]): x['paint'] = n
    return o


def flat(o, w, h, z=0, n=8):
    """The printable face of a sheet lying in its own XY plane."""
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh() if False else None
    return lambda u, v: o.matrix_world @ Vector(((u - .5) * w, (v - .5) * h, z))


def on_mesh(o, fn_uv, nu, nv):
    """Follow the vertices of a grid() object, so artwork bends with it."""
    def fn(u, v): return o.matrix_world @ o.data.vertices[round(v * nv) * (nu + 1) + round(u * nu)].co
    return fn


def finish(name, surfaces, w, h):
    s = bpy.context.scene; bpy.context.view_layer.update()
    shapes = {k: surface(fn, nu, nv) for k, (fn, nu, nv) in surfaces.items()}
    json.dump({'w': w, 'h': h, 'surfaces': shapes}, open(os.path.join(OUT, name + '.json'), 'w'), separators=(',', ':'))
    shoot(name)
    # The paint map: same camera, flat light, no lens blur.
    s.camera.data.dof.use_dof = False
    flatm = {}
    for i, c in enumerate(((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))):
        m = D.materials.new('p'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
        e, o = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value = (*c, 1); t.links.new(e.outputs[0], o.inputs[0]); flatm[i] = m
    for o in s.objects:
        if o.type == 'MESH':
            if o.get('clear'): o.hide_render = True; continue
            o.data.materials.clear(); o.data.materials.append(flatm[o.get('paint', 0)])
        elif o.type == 'LIGHT': o.hide_render = True
    ambient('#000000', 0); s.cycles.use_denoising = False; s.cycles.samples = 16; s.cycles.use_adaptive_sampling = False; s.view_settings.view_transform = 'Raw'; s.view_settings.exposure = 0
    s.cycles.max_bounces = 0; s.render.dither_intensity = 0
    shoot(name + '-paint')


W, H = 2000, 1125


def packaging():
    reset(W, H, 130, 'Standard', -.12); hdri('studio', .42, 40)
    paint(seamless(blank(.85)), 1)
    b = coffee_bag(kraft(), pos=(-2.35, 0, 0), turn=-22, seed=1)
    bpy.context.view_layer.update()
    def onbag(u, v):
        ok, hit, *_ = b.ray_cast(Vector(((u - .5) * 1.2, -3, .3 + v * 1.7)), Vector((0, 1, 0))); return b.matrix_world @ hit
    bx, by, bz = 1.4, .85, 2.15
    k = paint(box((bx, by, bz), (.05, .15, bz / 2), blank(.5), .012, (0, 0, -27)), 2); bpy.context.view_layer.update()
    mw = k.matrix_world.copy()
    R, (z0, z1), (c, s, l) = paper_cup(blank(.55), paint_mat := blank(.6), Mat('#f1efe9', .35), (2.35, -.35, 0), 2.0); paint(s, 3)
    cam = camera((0, -14, 3.7), (0, 0, 1.2), 60, 11, (0, -.4, 1))
    area((-6, -5, 7), (0, 0, 1), 2.4, 520, '#fff4e6'); area((6, -4, 3), (0, 0, 1), 4, 80, '#e6efff')
    q = Vector((2.35, -.35, 0)); a0 = math.atan2(cam.location.y - q.y, cam.location.x - q.x)
    def onsleeve(u, v): a = a0 + (u - .5) * 2.4; z = z0 + (z1 - z0) * v; r = R(z) + .029; return q + Vector((r * math.cos(a), r * math.sin(a), z))
    finish('packaging', {
        'bag': (onbag, 24, 30), 'front': (lambda u, v: mw @ Vector(((u - .5) * bx, -by / 2, (v - .5) * bz)), 1, 1),
        'side': (lambda u, v: mw @ Vector((bx / 2, (u - .5) * by, (v - .5) * bz)), 1, 1), 'sleeve': (onsleeve, 32, 4)}, W, H)


def stationery():
    reset(W, H, 130, 'Standard', .1); ambient('#eef0f1', .62)
    paint(box((40, 40, .2), (0, 0, -.1), blank(.9), 0), 1)
    turn = 14; S = {}
    def put(o, x, y, z=.0, r=0):
        o.location = (x, y, z); o.rotation_euler[2] = math.radians(turn + r); return o
    lw, lh = 4.2, 5.94
    put(sheet(lw, lh, blank(.75), .02, .008, 3), -2.75, .1, .012, 1.4); L = put(sheet(lw, lh, blank(.75), .05, .008, 1), -2.85, .05, .03)
    env = put(box((4.4, 2.2, .035), (0, 0, 0), blank(.7), .01), 2.5, 2.15, .02, -3); fl = sheet(4.36, 1.15, blank(.7), .01, .006, 2); put(fl, 2.5, 2.15, .045, -3); fl.hide_render = True
    cw, ch = 1.7, 1.1; cards = []
    for i in range(9): c = paint(put(box((cw, ch, .035), (0, 0, 0), blank(.55), .006), 1.35 + .012 * math.sin(i * 5), -.35 + .012 * math.cos(i * 7), .02 + i * .036, 2 * math.sin(i * 3)), 2)
    top = c
    for i in range(3): c2 = put(box((cw, ch, .035), (0, 0, 0), blank(.6), .006), 3.35 + .03 * i, -1.05 + .02 * i, .02 + i * .036, 11 + i * 3)
    st = paint(put(lathe(rounded([(0, 0), (.62, 0), (.62, .07), (0, .07)], .02), blank(.4)), .55, -2.15, 0, 0), 3)
    pen = put(lathe(rounded([(0, 0), (.02, .02), (.06, .22), (.065, .3), (.065, 2.7), (.05, 2.78), (0, 2.78)], .015), Mat('#1d1e1e', .3, Coat_Weight=.5)), 3.0, -2.6, .07, 0); pen.rotation_euler = (math.radians(90), 0, math.radians(68))
    d = (.62, -.42, -.55); sun(d, 2.0, 1.5, '#fff3e2')
    D9 = Vector(d).normalized() * 9
    frond(d, Vector((-7.2, 4.4, 0)) - D9, (1, -.42, 0), 7.5, 2.5); frond(d, Vector((-2.5, 6.2, 0)) - D9, (1, -.5, 0), 6.5, 2.0, bow=-.5)
    camera((0, -5.8, 11.6), (.1, -.05, 0), 35, 14, (0, 0, 0)); bpy.context.view_layer.update()
    f = lambda o, w, h, z: (lambda m: lambda u, v: m @ Vector(((u - .5) * w, (v - .5) * h, z)))(o.matrix_world.copy())
    finish('stationery', {'letter': (on_mesh(L, None, 60, 60), 20, 20), 'envelope': (f(env, 4.4, 2.2, .0175), 1, 1), 'card': (f(top, cw, ch, .0175), 1, 1), 'person': (f(c2, cw, ch, .0175), 1, 1), 'seal': (f(st, 1.24, 1.24, .07), 1, 1)}, W, H)


def screens():
    reset(W, H, 130, 'Standard', .1); hdri('studio', .45, 20)
    paint(seamless(blank(.8), 6), 1)
    al = Mat('#b4b6b8', .5, Metallic=1); dark = Mat('#070808', .12)
    box((5.6, 3.7, .12), (-1.35, -.6, .08), al, .05); box((5.0, 1.55, .01), (-1.35, .05, .142), Mat('#16181a', .6), .02)
    keys = Mat('#0c0d0e', .5)
    for r in range(5):
        for c in range(13): box((.31, .235, .03), (-1.35 + (c - 6) * .366, .62 - r * .29, .155), keys, .02, segs=2)
    box((1.9, 1.15, .006), (-1.35, -1.6, .142), Mat('#a9abad', .25, Metallic=1), .02)
    tilt = 14; lid = box((5.6, .09, 3.62), (0, 0, 0), al, .045); lid.location = (-1.35, 1.27 + .45, 1.93); lid.rotation_euler[0] = math.radians(-tilt)
    glass = box((5.42, .02, 3.44), (0, 0, 0), dark, .03); glass.parent = lid; glass.location = (0, -.045, 0)
    ph = slab(1.42, 2.9, .13, .22, Mat('#8d9093', .3, Metallic=1), .03, (2.75, -1.15, 1.44), (78, 0, -14))
    pg = slab(1.35, 2.83, .02, .19, dark, .004); pg.parent = ph; pg.location = (0, 0, .058)
    st = box((.9, .8, .1), (2.82, -.82, .05), Mat('#dcdcda', .5), .03); st.rotation_euler[2] = math.radians(-14); bk = box((.7, .07, 1.5), (2.9, -.72, .75), Mat('#dcdcda', .5), .03, (-18, 0, -14))
    area((-7, 1, 8), (0, 0, 1), 3, 430, '#fff6ea').visible_glossy = False; area((7, -5, 4), (1, 0, 1), 3, 160, '#e6efff').visible_glossy = False
    camera((.6, -13.5, 3.7), (.1, 0, 1.75), 49, 11, (0, 0, 1.5)); bpy.context.view_layer.update()
    f = lambda o, w, h, y: (lambda m: lambda u, v: m @ Vector(((u - .5) * w, y, (v - .5) * h)))(o.matrix_world.copy())
    finish('screens', {'laptop': (f(glass, 5.24, 3.275, -.011), 1, 1), 'phone': ((lambda m: lambda u, v: m @ Vector(((u - .5) * 1.27, (v - .5) * 2.75, .011)))(pg.matrix_world.copy()), 1, 1)}, W, H)


def feed():
    reset(W, H, 130, 'Standard', .1); ambient('#e8edf2', .4)
    paint(box((40, 40, .2), (0, 0, -.1), blank(.85), 0), 1)
    S = {}
    for i, (x, y, r) in enumerate(((-3.55, -.5, -14), (0, .35, -14), (3.55, -.35, -14))):
        ph = slab(2.3, 4.75, .24, .36, Mat('#8d9093', .3, Metallic=1), .05, (x, y, .2), (0, 0, r))
        gl = slab(2.2, 4.65, .02, .32, Mat('#050606', .1), .004, (x, y, .322), (0, 0, r)); bpy.context.view_layer.update(); mw = gl.matrix_world.copy()
        S['abc'[i]] = (lambda u, v, mw=mw: mw @ Vector(((u - .5) * 2.06, (v - .5) * 4.5, .011)), 1, 1)
        box((.05, .5, .1), (x + 1.16 * math.cos(math.radians(r)) - .7 * math.sin(math.radians(r)), y + 1.16 * math.sin(math.radians(r)) + .7 * math.cos(math.radians(r)), .2), Mat('#1b1c1e', .3, Metallic=.85), .015, (0, 0, r))
    d = (.62, -.42, -.55); sun(d, 2.6, 2.2, '#fff3e2').visible_glossy = False
    # a window's bars, thrown across the table
    m = Mat('#222222')
    for k in range(4):
        b = box((.32, 30, .05), (0, 0, 0), m, 0); b.location = Vector((k * 4.2 - 6.4, 0, 0)) - Vector(d) * 9; b.visible_camera = False; b.visible_glossy = False
    b = box((40, .32, .05), (0, 0, 0), m, 0); b.location = Vector((0, 2.6, 0)) - Vector(d) * 9; b.visible_camera = False; b.visible_glossy = False
    camera((0, -4.2, 12.5), (0, -.1, 0), 39, 16, (0, 0, .2)); finish('feed', S, W, H)


def street():
    reset(W, H, 130, 'Standard', -.25); hdri('courtyard', .45, 120)
    grid('wall', lambda u, v: ((u - .5) * 40, .02 * noise.noise((u * 20, v * 12, 1)), v * 14 - 1), 60, 30, concrete('#b9b4aa', '#99938a', '#cfcac0'))
    box((40, 8, .3), (0, -4.2, -.15), concrete('#8f8c86', '#736f69', '#a5a19a'), .02); box((40, 1.9, .16), (0, -.95, .08), concrete('#aeaaa1', '#918c84', '#c2beb5'), .03)
    al = Mat('#26282a', .4, Metallic=.7); S = {}
    for i, x in enumerate((-4.35, -.6, 3.15)):
        for a in (-1, 1): box((.1, .14, 4.7), (x + a * 1.68, -.09, 2.85), al, .015); box((3.26, .14, .1), (x, -.08, 2.85 + a * 2.3), al, .01)
        o = sheet(3.26, 4.5, blank(.55, Coat_Weight=.15), 0, .01, i + 2, .012); o.rotation_euler = (math.radians(90), 0, 0); o.location = (x, -.06, 2.85); paint(o, 1); bpy.context.view_layer.update()
        S['abc'[i]] = (lambda u, v, x=x: Vector((x + (u - .5) * 3.26, -.065, 2.85 + (v - .5) * 4.5)), 1, 1)
    # a plain bench
    wd = wood('#5b3d25', '#8a6240', '#a97e57', along='x')
    for k in range(3): box((3, .16, .07), (4.9, -1.5 - k * .2, .74), wd, .015)
    for x in (3.7, 6.1): box((.1, .6, .56), (x, -1.7, .43), al, .02)
    d = (.6, .68, -.6); sun(d, 2.1, .9, '#fff0da')
    k = Vector(d).normalized() * 11
    frond(d, Vector((-7.5, 0, 6.2)) - k, (1, 0, -.3), 9, 3, width=.13, bow=-.4); frond(d, Vector((1.6, 0, 6.6)) - k, (1, 0, -.55), 7.5, 2.6, width=.13)
    camera((-3.1, -15.5, 1.9), (-.35, 0, 2.55), 43, 16, (0, 0, 2.6)); finish('street', S, W, H)


def shopfront():
    from pictures import shop, frame, pane, room, leaves
    reset(W, H, 150, 'Standard', .3); hdri('courtyard', .6, 200)
    wall = shop(); wall(-14, 14, 5.4, 11); wall(-14, -6.2, 0, 5.4); wall(6.2, 14, 0, 5.4)
    p = Mat(WHITE, .42, Coat_Weight=.2); p.bump(p.noise((1, 1, .08), 12), .1, .01)
    P = lambda *a, **k: paint(box(*a, **k), 1)
    P((12.4, .3, .95), (0, .1, .47), p, .01); P((12.7, .42, 1.15), (0, 0, 4.85), p, .02); P((12.9, .62, .13), (0, -.06, 5.48), p, .02); P((12.7, .5, .09), (0, -.03, 4.24), p, .015)
    for x in (-6.15, -1.55, 1.35, 6.15): P((.28, .36, 4.3), (x, .05, 2.15), p, .015)
    for x, w in ((-3.85, 4.3), (3.75, 4.5)):
        frame(x, 2.55, w, 3.1, p, bars=2); paint([o for o in bpy.context.scene.objects if o.name.startswith('box') and 'paint' not in o and o.data.materials and o.data.materials[0] == p.m], 1)
        pane(x, 2.55, w, 3.1)['clear'] = 1; room(x, .95, w + .2, 3.35, power=95, seed=int(x * 9))
        for k in range(3): P((w * .28, .06, .42), (x + (k - 1) * w * .33, -.07, .47), p, .03)
    k = Mat(WHITE, .42, Coat_Weight=.2); k.bump(k.noise((1, 1, .08), 12), .1, .01)
    room(-.1, 0, 2.5, 4.1, power=45); Q = lambda *a, **kk: paint(box(*a, **kk), 2)
    for a in (-1, 1): Q((.28, .09, 4.05), (-.1 + a * 1.08, .1, 2.05), k, .012)
    Q((1.88, .09, .3), (-.1, .112, 3.92), k, .008); Q((1.88, .09, 1.35), (-.1, .112, .7), k, .008); Q((1.5, .05, .8), (-.1, .05, .7), k, .04); pane(-.1, 2.6, 1.9, 2.5)['clear'] = 1
    box((.05, .12, .7), (.98, -.02, 1.95), Mat('#c9973f', .25, Metallic=1), .02)
    mt = Mat('#1c1e1f', .4, Metallic=.6); box((.06, 1.5, .06), (7.3, -.75, 4.35), mt, .01)
    disc = lathe(rounded([(0, -.05), (.72, -.05), (.72, .05), (0, .05)], .02), blank(.45)); disc.rotation_euler = (math.radians(90), 0, math.radians(38)); disc.location = (7.3, -.85, 3.4); paint(disc, 3); box((.03, .03, .3), (7.3, -.85, 4.2), mt, 0)
    box((40, 9, .3), (0, -4.4, -.15), concrete('#a8a39a', '#85807a', '#bfbab1'), 0)
    d = (.62, .75, -.55); sun(d, 2.2, .9); leaves(d, (-11.5, -10, 12.4), 80, 2.3, .55, 8)
    camera((-2.4, -19, 1.75), (.3, 0, 3.0), 42, 16, (0, 0, 3)); bpy.context.view_layer.update(); mw = disc.matrix_world.copy()
    finish('shopfront', {'fascia': (lambda u, v: Vector(((u - .5) * 12.4, -.212, 4.85 + (v - .5) * 1.0)), 1, 1), 'window': (lambda u, v: Vector((-3.85 + (u - .5) * 4.1, .1, 1.1 + v * 1.0)), 1, 1), 'sign': (lambda u, v: mw @ Vector(((u - .5) * 1.44, (v - .5) * 1.44, .051)), 1, 1)}, W, H)


ALL = dict(packaging=packaging, stationery=stationery, screens=screens, feed=feed, street=street, shopfront=shopfront)
if __name__ == '__main__':
    import traceback
    for n in sys.argv[1:] or ALL:
        try: ALL[n]()
        except Exception: traceback.print_exc()
