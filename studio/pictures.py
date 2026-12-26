"""The demo project's references, rendered in 3D. python pictures.py [name ...]"""
import random
from kit import *

DEEP, SEA, KELP, SUN, RUST, SAND, CREAM = '#12303a', '#1f4e5a', '#51693a', '#e9a23b', '#b5532f', '#e9d8b9', '#f6efe1'


def leaves(toward, at, n=90, spread=2.2, size=.3, seed=3):
    """Foliage out of shot, so the sun arrives dappled."""
    rnd = random.Random(seed); m = Mat('#30402a'); vs, fs = [], []
    d = Vector(toward).normalized(); a = d.orthogonal().normalized(); b = d.cross(a)
    for _ in range(n):
        c = Vector(at) + a * rnd.gauss(0, spread) + b * rnd.gauss(0, spread) + d * rnd.uniform(-1, 1)
        t = rnd.uniform(0, 6.28); u = (a * math.cos(t) + b * math.sin(t)) * size * rnd.uniform(.6, 1.5); w = (b * math.cos(t) - a * math.sin(t)) * size * .42
        k = len(vs); vs += [c + u * math.cos(q * math.pi / 4) + w * math.sin(q * math.pi / 4) * (1 - .3 * math.cos(q * math.pi / 4)) for q in range(8)]; fs.append(tuple(range(k, k + 8)))
    o = mesh('leaves', vs, fs, m); o.visible_camera = False; return o


def upright(o, z, y=0, x=0, lean=0, turn=0):
    o.rotation_euler = (math.radians(90 - lean), 0, math.radians(turn)); o.location = (x, y, z); return o


def bricks(c1='#8a4a35', c2='#a35f45', mortar='#b9ada0', scale=2.2):
    m = Mat(c1, .9)
    mp = m.n('Mapping'); mp.inputs['Rotation'].default_value[0] = math.radians(90); m.link(m.coord.outputs['Object'], mp.inputs[0])
    b = m.n('TexBrick', Color1=lin(c1), Color2=lin(c2), Mortar=lin(mortar), Scale=scale, Mortar_Size=.012, Mortar_Smooth=.4, Bias=-.1, Brick_Width=.5, Row_Height=.17)
    m.link(mp.outputs[0], b.inputs['Vector'])
    dirt = m.ramp(m.noise(freq=1.3, detail=9, rough=.7), [(.3, '#8f877f'), (.65, '#ffffff')]); fine = m.noise(freq=26, detail=6)
    m.color(m.mul(m.mul(b.outputs['Color'], dirt, .8), m.ramp(fine, [(.3, '#b8b0a8'), (.6, '#ffffff')]), .7))
    m.bump(fine, .3, .02); m.bump(m.ramp(b.outputs[1], [(0, 1), (1, 0)]), .7, .03); return m


def harbour_poster():
    reset(900, 1200, 110, exposure=0); hdri('courtyard', .55, 120)
    wall = grid('wall', lambda u, v: ((u - .5) * 12, .03 * noise.noise((u * 8, v * 8, 1)), (v - .5) * 14), 40, 40, concrete('#b7b1a6', '#928c82', '#cdc8bd'))
    m = paper(CREAM, .75); m.print('poster.png')
    upright(sheet(3, 4, m, .02, .008, 4, .03, 90), 0, -.05)
    for x, z in ((-1.43, 1.93), (1.43, 1.93), (-1.43, -1.93), (1.43, -1.93)):
        lathe([(0, .05), (.03, .045), (.045, .02), (.05, 0)], Mat('#c9c9c6', .25, Metallic=1), (x, -.06, z), 24).rotation_euler[0] = math.radians(90)
    d = (.55, .8, -.62); sun(d, 4.6, .7); k = Vector(d).normalized() * 7
    frond(d, Vector((-3.4, 0, 2.6)) - k, (1, 0, -.35), 6.5, 2.2, bow=-.4); frond(d, Vector((-3.2, 0, -.3)) - k, (1, 0, -.62), 5.5, 1.8, bow=.5)
    camera((-.5, -11, -.1), (0, 0, 0), 84, 5.6); shoot('harbour-poster')


def sea_horizon():
    s = reset(1400, 900, 120, 'AgX', -1.0)
    nt = s.world.node_tree; sky = nt.nodes.new('ShaderNodeTexSky')
    sky.sun_elevation = math.radians(4.5); sky.sun_rotation = math.radians(14); sky.sun_disc = True; sky.sun_size = math.radians(1.6); sky.sun_intensity = .25
    nt.links.new(sky.outputs[0], next(n for n in nt.nodes if n.type == 'BACKGROUND').inputs[0]); next(n for n in nt.nodes if n.type == 'BACKGROUND').inputs[1].default_value = .32
    bpy.ops.mesh.primitive_plane_add(); o = bpy.context.object; oc = o.modifiers.new('o', 'OCEAN')
    oc.geometry_mode = 'GENERATE'; oc.repeat_x = oc.repeat_y = 11; oc.resolution = oc.viewport_resolution = 12; oc.spatial_size = 42; oc.wave_scale = .42; oc.choppiness = 1.1; oc.wind_velocity = 7; oc.wave_scale_min = .02; oc.wave_alignment = .25; oc.wave_direction = 1.2; oc.random_seed = 4
    o.location = (-200, 2, 0)
    w = Mat('#0b2a33', .09, IOR=1.33); w.bump(w.noise(freq=2.4, detail=8, rough=.62), .25, .05); o.data.materials.append(w.m)
    for x, y, wd, h, sd in ((-190, 420, 260, 34, 2), (80, 560, 420, 42, 7)):
        m = Mat('#2c4550' if sd == 2 else '#5b6f78', 1)
        grid('hill', lambda u, v: (x + (u - .5) * wd, y + v * 60, max(-1, h * math.sin(u * math.pi) ** .8 * (.55 + .6 * noise.fractal((u * 4 + sd, v, sd), 1, 2, 6)) * min(1, v * 3))), 220, 12, m)
    camera((0, -20, 3.4), (8, 200, 3.2), 42); shoot('sea-horizon')


def bag_front():
    reset(900, 1100, 110, exposure=.15); hdri('studio', .4, 30)
    seamless(Mat('#c3d3ce', .85), 6)
    # One ink, straight on to the kraft.
    for x, y, t, sd in ((-.3, 0, -24, 1), (1.05, 1.5, 16, 6)):
        k = kraft(); k.print('bag-print.png', k.stock)
        coffee_bag(k, pos=(x, y, 0), turn=t, seed=sd)
    beans = Mat('#2f1a10', .32); rnd = random.Random(2)
    for i in range(17):
        a = rnd.uniform(0, 6.28); r = abs(rnd.gauss(0, .3)); x, y = -1.0 + r * math.cos(a), -1.0 + r * .7 * math.sin(a)
        g = grid('bean', lambda u, v: (.1 * math.cos(u * 6.283) * math.sin(v * math.pi), .068 * math.sin(u * 6.283) * math.sin(v * math.pi), max(-.012, .05 * math.cos(v * math.pi)) - (.018 * math.exp(-(math.sin(u * 6.283) * math.sin(v * math.pi) * 7) ** 2) if v < .5 else 0)), 40, 24, beans)
        g.location = (x, y, .014); g.rotation_euler = (rnd.uniform(-.2, .2), rnd.uniform(-.2, .2), rnd.uniform(0, 6))
    area((-5, -4, 6), (0, 0, 1), 1.6, 620, '#fff0dd'); area((6, -5, 3), (0, 0, 1), 5, 90, '#dfe9ff')
    camera((.1, -11, 2.7), (.22, 0, 1.2), 92, 4, (0, -.4, 1.2)); shoot('bag-front')


def wave_pattern():
    reset(1000, 1000, 80, 'Standard'); ambient('#ffffff', .62)
    m = Mat('#ffffff', .7); i = m.image('waves.png', clip=False); grain = m.noise(freq=130, detail=4)
    m.color(m.mul(i.outputs[0], m.ramp(grain, [(.3, '#cfcfcf'), (.62, '#ffffff')]), .5)); m.bump(grain, .25, .006)
    sheet(4, 4, m, 0, .004, 2, .05, 120); area((-5, 3, 3.2), (0, 0, 0), 2, 260)
    c = camera((0, 0, 10), (0, 0, 0)); c.data.type = 'ORTHO'; c.data.ortho_scale = 3.9; shoot('wave-pattern')


def type_specimen():
    reset(1100, 800, 110, exposure=.1); ambient('#dfe6ee', .35)
    box((30, 30, .2), (0, 0, -.13), wood('#6a5038', '#8d6e50', '#a78866'), 0)
    m = paper('#f3ecdd', .85, .3); i = m.print('specimen.png')
    m.bump(m.ramp(i.outputs['Alpha'], [(0, 1), (1, 0)]), .9, .02)
    o = sheet(4.5, 3.3, m, .02, .05, 1, .015); o.rotation_euler[2] = math.radians(-7); o.location = (.1, 0, .04)
    o2 = sheet(4.5, 3.3, paper('#efe6d4', .85, .3), .02, .05, 3, .015); o2.rotation_euler[2] = math.radians(5); o2.location = (.5, .5, -.015)
    area((-4.5, 2.4, 1.7), (0, 0, 0), .7, 170, '#fff1de')
    camera((-.4, -3.9, 6.4), (.1, .02, 0), 59, 4, (-.6, 0, 0)); shoot('type-specimen')


def cup_overhead():
    reset(1000, 1000, 120, exposure=.1); hdri('interior', .5, 0)
    t = wood('#3d2616', '#6b4629', '#8d6240', rough=.5)
    for i in range(-4, 5): box((1.16, 14, .3), (i * 1.18 + .3, .7 * (i % 3), -.15), t, .02).data.update()
    c = Mat(CREAM, .22, Coat_Weight=.5); c.bump(c.noise(freq=3), .04, .02)
    lathe(rounded([(0, .06), (.75, .06), (.8, .02), (.85, .03), (1.45, .17), (1.5, .2), (1.44, .22), (.9, .11), (0, .1)], .03), c)
    lathe(rounded([(0, .1), (.55, .1), (.62, .16), (.92, .5), (1.02, 1.0), (.97, 1.01), (.88, .6), (.6, .22), (0, .2)], .05), c)
    # Black filter coffee: thin and amber at the rim, with a window lying in it.
    cof = Mat('#1c0c05', .03, IOR=1.34)
    g = cof.n('TexGradient'); g.gradient_type = 'SPHERICAL'; mp = cof.n('Mapping'); mp.inputs['Location'].default_value = (0, 0, -.86 / .97); mp.inputs['Scale'].default_value = (1 / .97,) * 3
    cof.link(cof.coord.outputs['Object'], mp.inputs[0]); cof.link(mp.outputs[0], g.inputs[0]); cof.color(cof.ramp(g.outputs[0], [(0, '#8a4a1c'), (.07, '#4a220c'), (.22, '#1f0d05')]))
    cof.bump(cof.noise(freq=2.2, detail=2), .05, .02)
    grid('coffee', lambda u, v: ((u * 2 - 1) * .95 * math.sqrt(1 - (v * 2 - 1) ** 2 / 2), (v * 2 - 1) * .95 * math.sqrt(1 - (u * 2 - 1) ** 2 / 2), .86), 40, 40, cof)
    rnd = random.Random(8); bub = Mat('#c08a4e', .08, Transmission_Weight=.6, IOR=1.2)
    for _ in range(26):
        t = rnd.gauss(2.3, .42); rr = .925 - rnd.random() ** 2 * .07; q = rnd.uniform(.008, .02)
        lathe([(q, 0), (q * .9, q * .45), (q * .55, q * .8), (0, q)], bub, (rr * math.cos(t), rr * math.sin(t), .86), 16)
    for x in (-.16, .16):
        w = Mat(); w.b.inputs['Emission Color'].default_value = lin('#eaf2ff'); w.b.inputs['Emission Strength'].default_value = 5
        o = box((1.15, 2.1, .02), (0, 0, 0), w, 0); o.location = (-1.15 + x * 4.2, 2.35, 9.6); o.visible_camera = o.visible_diffuse = o.visible_shadow = False
    h = grid('handle', lambda u, v: ((1.0 + .42 * math.sin(v * math.pi)) + .07 * math.cos(u * 6.283) * math.sin(v * math.pi), .1 * math.sin(u * 6.283), .35 + .5 * v + .06 * math.cos(u * 6.283) * math.cos(v * math.pi)), 24, 40, c); h.rotation_euler[2] = math.radians(-32)
    st = Mat('#d8d4cc', .18, Metallic=1)
    sp = grid('spoon', lambda u, v: ((u - .5) * (.07 + .27 * math.exp(-((v - .1) / .1) ** 2)) , v * 1.75, .3 - .06 * math.exp(-((v - .1) / .09) ** 2) * (1 - (2 * u - 1) ** 2) + .05 * math.sin(v * 3)), 16, 90, st)
    sp.modifiers.new('s', 'SOLIDIFY').thickness = .025; sp.location = (-1.25, -.95, -.02); sp.rotation_euler[2] = math.radians(24)
    area((-5, 4, 4.4), (0, 0, .3), 1.3, 520, '#fff3e3'); camera((0, -.5, 9), (.06, .0, .3), 82, 4.5, (0, 0, 1)); shoot('cup-overhead')


def badge_marks():
    reset(1300, 560, 100, exposure=.1); ambient('#e6ecf2', .4)
    l = Mat('#d9cdb8', .95); wv = l.n('TexWave', Scale=26); wv.bands_direction = 'X'; wv2 = l.n('TexWave', Scale=26); wv2.bands_direction = 'Y'
    for w in (wv, wv2): l.link(l.coord.outputs['Object'], w.inputs[0])
    l.bump(wv.outputs[1], .35, .01); l.bump(wv2.outputs[1], .35, .01); l.bump(l.noise(freq=1.1), .5, .1); box((20, 20, .2), (0, 0, -.1), l, 0)
    for x, y, r, art, col in ((-2.25, .05, -9, 'mark.png', '#f4eddf'), (.03, -.1, 6, 'mark-cream.png', RUST), (2.3, .1, 13, 'mark-kelp.png', '#f4eddf')):
        m = paper(col, .85, .35); i = m.print(art); m.bump(m.ramp(i.outputs['Alpha'], [(0, 1), (1, 0)]), .7, .015)
        o = lathe(rounded([(0, 0), (1.02, 0), (1.02, .1), (0, .1)], .015), m, (x, y, 0)); o.rotation_euler[2] = math.radians(r)
        for p in o.data.polygons:
            for li, vi in zip(p.loop_indices, p.vertices): q = o.data.vertices[vi].co; o.data.uv_layers[0].data[li].uv = (q.x / 1.85 + .5, q.y / 1.85 + .5)
    area((-5, 3, 2.6), (0, 0, 0), 1, 300, '#fff0dc'); camera((0, -2.6, 9), (0, .02, 0), 48); shoot('badge-marks')


def menu_board():
    reset(900, 1200, 110, exposure=.2); hdri('interior', .5, 60)
    grid('w', lambda u, v: ((u - .5) * 14, 0, (v - .5) * 14), 1, 1, bricks('#d6cfc3', '#e2dcd1', '#c6beb1'))
    box((3.34, .14, 4.34), (0, -.12, 0), wood('#5b3d25', '#8a6240', '#a97e57', along='x'), .02)
    m = Mat(DEEP, .5); i = m.image('menu.png'); chalk = m.noise(freq=2, detail=8, rough=.7)
    m.color(m.mul(i.outputs[0], m.ramp(chalk, [(.35, '#9aa3a3'), (.7, '#c4cccc')]), .03, 'SCREEN')); m.rough(m.ramp(chalk, [(.3, .4), (.7, .7)]))
    upright(sheet(3.06, 4.06, m, 0, .01), 0, -.215)
    area((-4, -4.5, 5.5), (0, 0, 0), .9, 480, '#ffe6c4'); camera((.35, -10.5, -.25), (0, 0, 0), 76, 4.5); shoot('menu-board')


def shop(night=False):
    """A shopfront: panelled timber, glass, a room behind it."""
    wallm = bricks('#6e5a4c', '#85705f', '#9c8f80') if not night else bricks('#57504b', '#6a605a', '#7d746c')
    def wall(x0, x1, z0, z1): box((x1 - x0, .5, z1 - z0), ((x0 + x1) / 2, .25, (z0 + z1) / 2), wallm, 0)
    return wall


def pane(x, z, w, h, y=.12):
    g = Mat('#ffffff', .02, Transmission_Weight=1, IOR=1.05, Specular_IOR_Level=.8); return box((w, .015, h), (x, y, z), g, 0)


def frame(x, z, w, h, mat, t=.11, bars=0, y=.08, d=.16):
    for a in (-1, 1):
        box((t, d, h + t), (x + a * w / 2, y, z), mat, .008); box((w - t, d, t), (x, y + .012, z + a * h / 2), mat, .004)
    for i in range(bars): box((.05, d * .7, h), (x - w / 2 + (i + 1) * w / (bars + 1), y, z), mat, .008)


def room(x, z0, w, h, depth=3.2, glow='#ffcf8a', power=130, seed=1):
    m = Mat('#e7cfa6', .9); y = .5
    box((w, .1, h), (x, y + depth, z0 + h / 2), m, 0); box((.1, depth, h), (x - w / 2, y + depth / 2, z0 + h / 2), m, 0); box((.1, depth, h), (x + w / 2, y + depth / 2, z0 + h / 2), m, 0)
    box((w, depth, .1), (x, y + depth / 2, z0 + h), m, 0); box((w, depth, .1), (x, y + depth / 2, z0), wood(), 0)
    rnd = random.Random(seed); wd = wood('#4a2f1c', '#6f4a2c', '#8a6040')
    for k in range(3):
        zz = z0 + h * (.36 + k * .2); box((w * .86, .35, .06), (x, y + depth - .25, zz), wd, .01); xx = x - w * .4
        while xx < x + w * .38:
            s = rnd.uniform(.12, .24); hh = rnd.uniform(.16, .36); c = Mat(rnd.choice([RUST, CREAM, SEA, '#b98d5c', SUN, '#d8d0c0', KELP]), .6)
            box((s, .18, hh), (xx + s / 2, y + depth - .28, zz + .03 + hh / 2), c, .02); xx += s + rnd.uniform(.03, .16)
    box((w * .7, .5, h * .3), (x + w * .08, y + depth * .55, z0 + h * .15), wd, .02)
    for i in (-1, 0, 1):
        px = x + i * w * .27; box((.015, .015, h * .3), (px, y + .8, z0 + h * .85), Mat('#111111'), 0)
        lathe([(.02, .26), (.05, .25), (.2, .05), (.22, 0), (.2, 0), (.03, .2)], Mat('#1c1c1c', .35, Metallic=.6), (px, y + .8, z0 + h * .56), 40)
        e = Mat(); e.b.inputs['Emission Color'].default_value = lin('#ffdca0'); e.b.inputs['Emission Strength'].default_value = 22
        lathe([(0, 0), (.05, .02), (.07, .07), (.04, .13), (0, .14)], e, (px, y + .8, z0 + h * .56), 24)
    area((x, y + 1.2, z0 + h - .1), (x, y + 1.4, z0), w * .7, power, glow, 1.2)


def awning():
    reset(1200, 800, 120, 'AgX', .55); hdri('courtyard', .75, 200)
    wall = shop(); wall(-7, 7, 4.3, 8); wall(-7, -4.2, 0, 4.3); wall(4.2, 7, 0, 4.3)
    p = Mat(DEEP, .42, Coat_Weight=.25); p.bump(p.noise((1, 1, .08), 12), .12, .01)
    box((8.4, .3, .95), (0, .1, .47), p, .01); box((8.6, .42, .95), (0, 0, 4.55), p, .02); box((8.8, .6, .12), (0, -.05, 5.06), p, .02)
    for x in (-4.15, -.95, 1.15, 4.15): box((.26, .36, 4.2), (x, .05, 2.1), p, .015)
    for x, w in ((-2.55, 2.9), (2.65, 2.7)):
        frame(x, 2.5, w, 2.9, p, bars=1); pane(x, 2.5, w, 2.9); room(x, .95, w + .2, 3.2, power=150, seed=int(x * 9)); 
        for k in range(2): box((w * .42, .06, .42), (x - w * .23 + k * w * .46, -.07, .47), p, .03)
    k = Mat('#5a7040', .45, Coat_Weight=.2); k.bump(k.noise((1, 1, .08), 12), .12, .01)
    box((1.75, .08, 3.95), (.1, .1, 2), k, .01); room(.1, 0, 1.7, 4, power=60)
    box((1.15, .04, 1.9), (.1, .055, 2.7), Mat('#e6c88e', .15, Emission_Strength=.5, Emission_Color=lin('#ffcf8a')), .01); box((1.2, .05, .8), (.1, .05, .85), k, .04)
    box((.05, .1, .55), (.78, -.02, 1.75), Mat('#c9973f', .25, Metallic=1), .02)
    cv = Mat(CREAM, .85); i = cv.image('stripes.png'); cv.color(i.outputs[0]); cv.bump(cv.noise(freq=50), .2, .01); cv.b.inputs['Subsurface Weight'].default_value = .1
    grid('awn', lambda u, v: ((u - .5) * 8.7, -2.0 * (1 - v) - .25, 3.35 + 1.0 * v - .07 * math.sin(v * math.pi) + .012 * math.sin(u * 80)), 160, 30, cv)
    val = Mat(CREAM, .85); vi = val.image('stripes.png'); val.color(vi.outputs[0])
    grid('val', lambda u, v: ((u - .5) * 8.7, -2.25 + .02 * math.sin(u * 30), 3.35 - (1 - v) * (.2 + .1 * abs(math.sin(u * 12 * math.pi)))), 240, 6, val)
    st = concrete('#a8a39a', '#85807a', '#bfbab1'); box((30, 9, .3), (0, -4.4, -.15), st, 0)
    pot = Mat('#a9583a', .8)
    for x in (-1.5, 1.7):
        lathe(rounded([(0, 0), (.24, 0), (.34, .5), (.38, .5), (.38, .58), (.3, .58), (.28, .5), (0, .5)], .02), pot, (x, -.6, 0), 48)
        rnd = random.Random(int(x * 10)); vs, fs = [], []
        for _ in range(170):
            a, r = rnd.uniform(0, 6.28), abs(rnd.gauss(0, .24)); c = Vector((x + r * math.cos(a), -.6 + r * math.sin(a), rnd.uniform(.6, 1.5) - r * .6)); d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.uniform(.1, 1.3))).normalized() * .22; q = d.orthogonal().normalized() * .06
            b = len(vs); vs += [c, c + d * .5 + q, c + d, c + d * .5 - q]; fs.append((b, b + 1, b + 2, b + 3))
        mesh('leaf', vs, fs, Mat('#4b6a3a', .5))
    d = (.62, .75, -.55); sun(d, 4.2, .6); leaves(d, (-6.5, -9, 9.5), 70, 2.6, .5, 8)
    camera((-2.2, -15.5, 1.75), (-.15, 0, 2.62), 55); shoot('awning')


def night_window():
    s = reset(1400, 800, 160, 'AgX', .9); hdri('night', .5, 80)
    wall = shop(True); X, Z, W, H = .3, 2.35, 2.5, 2.5
    wall(-9, X - W / 2, 0, 7); wall(X + W / 2, 9, 0, 7); wall(X - W / 2, X + W / 2, Z + H / 2, 7); wall(X - W / 2, X + W / 2, 0, Z - H / 2)
    p = Mat('#20343a', .45); frame(X, Z, W - .08, H - .08, p, .1, 1); box((W, .1, .05), (X, .08, Z + .35), p, .01); box((W + .35, .35, .12), (X, -.08, Z - H / 2 - .05), concrete(), .02); pane(X, Z, W, H)
    room(X, Z - H / 2 - .2, W + .3, H + .5, 3, power=330, seed=5)
    g = Mat('#1d2226', .2); w = g.noise(freq=.5, detail=5); g.rough(g.ramp(w, [(.42, .05), (.62, .55)])); g.bump(g.noise(freq=20, detail=6), .12, .02); box((30, 12, .2), (0, -5.9, -.1), g, 0)
    box((.09, .12, 7), (-4.4, -.12, 3.5), Mat('#1c2426', .4, Metallic=.5), .03)
    box((2.2, .5, .08), (-2.6, -.6, .95), wood(), .02); [box((.08, .4, .92), (x, -.6, .46), Mat('#1b1b1b', .4), .01) for x in (-3.5, -1.7)]
    area((-9, -9, 9), (0, 0, 2), 6, 5200, '#6f90cc'); camera((-2.3, -13, 1.6), (-.5, 0, 2.25), 50); shoot('night-window')


def colour_chips():
    reset(1200, 500, 100, exposure=.1); ambient('#e8edf2', .45)
    box((20, 20, .2), (0, 0, -.1), concrete('#cfcabf', '#b4afa4', '#dedad1'), 0)
    for i, c in enumerate([DEEP, SEA, KELP, SUN, RUST, SAND]):
        x = (i - 2.5) * 1.5; r = [-4, 3, -2, 5, -3, 4][i]; y = [.05, -.08, .06, -.03, .08, -.06][i]
        o = sheet(1.36, 2.7, paper('#fbf9f4', .6), .03, .012, i); o.location = (x, y, .02 + i * .004); o.rotation_euler[2] = math.radians(r)
        k = Mat(c, .5); k.bump(k.noise((1, .2, 1), 60), .16, .006); q = sheet(1.36, 2.0, k, 0, .003, i); q.parent = o; q.location = (0, .35, .012)
        for v in q.data.vertices: v.co.z += .03 * ((abs(v.co.x / .68)) ** 3 * .5 + max(0, (v.co.y + .35) / 1.35) ** 3 * .5)
    area((-6, 3.5, 3.2), (0, 0, 0), 1, 420, '#fff0dc'); camera((0, -1.6, 10), (0, .0, 0), 37); shoot('colour-chips')


def label_sheet():
    reset(1300, 760, 100, exposure=.1); ambient('#e6ecf2', .4)
    box((20, 20, .2), (0, 0, -.1), wood('#8c7355', '#b2977a', '#c9b092', rough=.6, along='x'), 0)
    for i, n in enumerate(('kenya', 'peru', 'sumatra')):
        m = paper(CREAM, .5, .06); m.print(f'label-{n}.png'); o = sheet(2, 3, m, .05, .01, i, .01); o.location = ((i - 1) * 2.22, [.05, -.06, .08][i], .03); o.rotation_euler[2] = math.radians([-2.5, 1.5, -1][i])
    m = kraft(); q = sheet(2.4, 1.5, m, .02, .01, 5); q.location = (3.9, -1.6, .012); q.rotation_euler[2] = .3
    d = (.75, -.45, -.62); sun(d, 3.2, 1.6); k = Vector(d).normalized() * 6; frond(d, Vector((-4.6, 2.2, 0)) - k, (1, -.28, 0), 7, 2.0)
    camera((0, -2.2, 9.5), (0, -.02, 0), 47); shoot('label-sheet')


def tote():
    reset(900, 1050, 110, exposure=.1); hdri('studio', .4, 0)
    grid('w', lambda u, v: ((u - .5) * 16, 0, (v - .5) * 16), 1, 1, Mat(SUN, .9))
    cv = Mat('#e9dfca', .95, Sheen_Weight=.2); a = cv.n('TexWave', Scale=30); a.bands_direction = 'X'; b = cv.n('TexWave', Scale=30); b.bands_direction = 'Z'
    for w in (a, b): cv.link(cv.coord.outputs['Object'], w.inputs[0])
    i = cv.print('tote-print.png'); cv.bump(a.outputs[1], .22, .008); cv.bump(b.outputs[1], .22, .008)
    def body(u, v, side=-1):
        x = (u - .5) * 2.6 * (1 - .06 * (v) ** 2); z = v * 2.9 - 2.35; e = (1 - (2 * u - 1) ** 6) * (1 - max(0, 1 - v * 7) ** 2)
        f = noise.noise((x * 1.1 + 2, z * .8, 4)); pull = math.exp(-((abs(x) - .62) / .2) ** 2) * v ** 2; fold = (1 - abs(noise.noise((x * 2.2 + z * .5, z * .55, 8)))) ** 5
        return x, side * e * (.13 + .12 * (1 - v) + .07 * f + .06 * pull + .05 * fold * v) - .16, z - .06 * (1 - abs(math.cos((x / 1.3) * math.pi))) * v ** 6
    o = grid('tote', body, 150, 160, cv); back = grid('toteb', lambda u, v: body(u, v, .35), 80, 80, cv)
    for ob in (back,): 
        for l in ob.data.uv_layers[0].data: l.uv = (-1, -1)
    for p in o.data.polygons:
        for li, vi in zip(p.loop_indices, p.vertices): q = o.data.vertices[vi].co; o.data.uv_layers[0].data[li].uv = (q.x / 1.95 + .5, (q.z + 1.0) / 1.95 + .5)
    def strap(u, v, y=-.3):
        t = v * math.pi; k = 1 - math.sin(t) ** .7; x = -.62 * math.cos(t) * (1 - .82 * math.sin(t) ** 3); z = .42 + 1.42 * math.sin(t) ** .62
        return x + (u - .5) * .19 * (1 if True else 0), y + .2 * math.sin(t) + .02 * noise.noise((x * 3, z * 3, 2)), z
    for y in (-.33, -.2):
        s = grid('strap', lambda u, v, y=y: strap(u, v, y), 6, 90, cv); s.modifiers.new('s', 'SOLIDIFY').thickness = .025
        for l in s.data.uv_layers[0].data: l.uv = (-1, -1)
    pg = lathe(rounded([(0, 0), (.09, 0), (.09, .42), (.13, .44), (.13, .5), (0, .5)], .02), wood('#7a5233', '#a47a50', '#bd9468'), (0, 0, 1.72), 40); pg.rotation_euler[0] = math.radians(90)
    d = (.6, .72, -.55); sun(d, 3.1, 1.5); area((5, -6, 1), (0, 0, 0), 5, 90, '#ffe8c8')
    camera((.1, -12, -.1), (0, 0, -.27), 86); shoot('tote')


def kelp():
    reset(800, 1100, 110, exposure=.1); ambient('#eaf0ee', .5)
    box((14, 14, .2), (0, 0, -.1), paper('#cfe0dc', .9, .3), 0)
    def cut(pts, col, z):
        m = paper(col, .9, .35); o = mesh('cut', [(x, y, 0) for x, y in pts], [tuple(range(len(pts)))], m, smooth=False); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02; o.location[2] = z; return o
    rnd = random.Random(4)
    for x0, col, d, z in ((0, SEA, -1, .05), (-1.25, KELP, 1, .16), (1.3, '#6f8a4a', 1, .1), (.35, RUST, 1, .24)):
        short = col == RUST; n = 60; L = 3.0 if short else 5.6; spine = [(x0 + .42 * d * math.sin(t / n * 5.2 + x0) * (t / n + .25), -3.0 + t / n * L) for t in range(n + 1)]; q = [.13 * (1 - .75 * t / n) for t in range(n + 1)]
        cut([(x - w, y) for (x, y), w in zip(spine, q)] + [(x + w, y) for (x, y), w in reversed(list(zip(spine, q)))], col, z)
        for k in range(3 if short else 7):
            x, y = spine[min(n, 10 + k * (13 if short else 7))]; sd = 1 if k % 2 else -1; l = rnd.uniform(.75, 1.0) * (1 - k * .06); a = math.radians(38 + rnd.uniform(-8, 8))
            leaf = []
            for t in range(25): u = t / 24; leaf.append((u, .2 * math.sin(u * math.pi) ** .8 * (1 - .35 * u)))
            leaf += [(u, -w * .8) for u, w in reversed(leaf[1:-1])]
            cut([(x + sd * (u * math.cos(a) - w * math.sin(a)) * l, y + (u * math.sin(a) + w * math.cos(a)) * l) for u, w in leaf], col, z + .03 + .012 * k)
    area((-4.5, 3.4, 3.8), (0, 0, 0), .8, 330, '#fff2e0'); camera((0, 0, 12), (0, 0, 0), 88); shoot('kelp-illustration')


ALL = dict(poster=harbour_poster, sea=sea_horizon, bag=bag_front, wave=wave_pattern, type=type_specimen, awning=awning, cup=cup_overhead, badge=badge_marks, menu=menu_board, night=night_window, chips=colour_chips, label=label_sheet, tote=tote, kelp=kelp)
if __name__ == '__main__':
    import traceback
    for n in sys.argv[1:] or ALL:
        try: ALL[n]()
        except Exception: traceback.print_exc()
