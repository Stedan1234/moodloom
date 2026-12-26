"""Straight lengths of the same yarn, one per dye, for edges and transitions."""
import os, sys
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
sys.argv = [sys.argv[0], out, '0', '0']
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'weave.py')).read())
s.render.resolution_x, s.render.resolution_y = 1600, 84
cam = s.camera; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 9.2
cam.location = (0, 0, 10); cam.rotation_euler = (0, 0, 0)
ground.hide_render = True
for y in ups + [weft]: y.lay(None, False)
for name, dye in dict(weld='#f2b705', madder='#c4472e', woad='#2f5fa8', moss='#5e8b3a', cochineal='#b5578a', verdigris='#2e8c87', spruce='#1b443b', logwood='#6b5ba8').items():
    y = Yarn(dye, 5)
    y.lay(lambda u: np.column_stack([-5 + u * 10, u * 0, u * 0 + R]))
    s.render.filepath = os.path.join(out, name + '.png'); bpy.ops.render.render(write_still=True)
    y.lay(None, False)
    # The light falls off to one side. Level it, and dissolve one end into the
    # other, so the rope can repeat for ever without a join.
    img = bpy.data.images.load(s.render.filepath); w, h = img.size
    a = np.array(img.pixels[:], np.float32).reshape(h, w, 4); bpy.data.images.remove(img)
    x = np.arange(w); lum = (a[..., :3].mean(2) * a[..., 3]).sum(0) / np.maximum(a[..., 3].sum(0), 1)
    a[..., :3] *= (lum.mean() / np.polyval(np.polyfit(x / w, lum, 3), x / w))[None, :, None]
    lap = 200; k = np.linspace(0, 1, lap)[None, :, None]
    b = a[:, :w - lap].copy(); b[:, :lap] = a[:, w - lap:] * (1 - k) + a[:, :lap] * k
    new = bpy.data.images.new(name, w - lap, h, alpha=True); new.pixels = np.clip(b, 0, 1).ravel()
    new.filepath_raw = s.render.filepath; new.file_format = 'PNG'; new.save(); bpy.data.images.remove(new)
