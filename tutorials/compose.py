"""Turns a recording from camera.mjs into a film: smooth pointer, clicks that
show, a camera that leans in, captions as WebVTT, and a poster frame.

  python3 compose.py <recordings> <public/learn> <films.json> [id ...]
"""
import bisect, json, os, subprocess, sys
import cv2
import numpy as np

SRC, OUT, INDEX = sys.argv[1:4]
W, H, FPS = 1600, 900, 30
VW = 1280.0
SS = 3  # pointer is drawn large, then shrunk

def pointer():
    s = 34 * SS
    im = np.zeros((s, s, 4), np.float32)
    p = np.array([[4, 3], [4, 25], [10, 19.6], [14.2, 28.6], [18.4, 26.7], [14.3, 17.9], [22.4, 17.4]]) * SS
    shade = np.zeros((s, s), np.uint8)
    cv2.fillPoly(shade, [(p + [2 * SS, 3 * SS]).astype(np.int32)], 255, cv2.LINE_AA)
    shade = cv2.GaussianBlur(shade, (0, 0), 2.2 * SS).astype(np.float32) / 255 * 0.42
    edge = np.zeros((s, s), np.uint8); body = np.zeros((s, s), np.uint8)
    cv2.polylines(edge, [p.astype(np.int32)], True, 255, int(3.4 * SS), cv2.LINE_AA)
    cv2.fillPoly(edge, [p.astype(np.int32)], 255, cv2.LINE_AA)
    cv2.fillPoly(body, [p.astype(np.int32)], 255, cv2.LINE_AA)
    e, b = edge.astype(np.float32) / 255, body.astype(np.float32) / 255
    a = np.maximum(shade * (1 - e), 0) + e
    ink, paper = np.array([29, 32, 22.]), np.array([250, 252, 252.])
    col = (e[..., None] * (b[..., None] * ink + (1 - b[..., None]) * paper)) / np.maximum(a, 1e-4)[..., None]
    im[..., :3], im[..., 3] = col, a
    return im

POINTER = pointer()

def stamp(img, x, y, scale):
    size = max(8, int(round(34 * scale)))
    ptr = cv2.resize(POINTER, (size, size), interpolation=cv2.INTER_AREA)
    ox, oy = int(round(x - 4 * scale)), int(round(y - 3 * scale))
    x0, y0, x1, y1 = max(ox, 0), max(oy, 0), min(ox + size, W), min(oy + size, H)
    if x1 <= x0 or y1 <= y0: return
    part = ptr[y0 - oy:y1 - oy, x0 - ox:x1 - ox]; a = part[..., 3:]
    img[y0:y1, x0:x1] = (img[y0:y1, x0:x1] * (1 - a) + part[..., :3] * a).astype(np.uint8)

def ring(img, x, y, t, scale):
    r = (6 + 24 * (1 - (1 - t) ** 3)) * scale; a = 0.75 * (1 - t)
    pad = int(r + 6 * scale); x0, y0, x1, y1 = max(int(x) - pad, 0), max(int(y) - pad, 0), min(int(x) + pad, W), min(int(y) + pad, H)
    if x1 <= x0 or y1 <= y0: return
    roi = img[y0:y1, x0:x1]; over = roi.copy()
    c = (int((x - x0) * 16), int((y - y0) * 16))
    cv2.circle(over, c, int(r * 16), (11, 185, 240), -1, cv2.LINE_AA, 4)
    img[y0:y1, x0:x1] = cv2.addWeighted(over, a, roi, 1 - a, 0)

def clock(t): return f'{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{t % 60:06.3f}'

def make(id):
    d = os.path.join(SRC, id); log = json.load(open(os.path.join(d, 'log.json')))
    cuts = sorted(log['cuts']); t0 = log['start']
    def film_time(t):
        return t - t0 - sum(max(0, min(t, b) - a) for a, b in cuts if a < t)
    total = film_time(log['end'])
    frames = [(film_time(t), n) for t, n in log['frames']]
    ft = [f[0] for f in frames]
    path = [(film_time(t), x, y) for t, x, y in log['path']]; pt = [p[0] for p in path]
    clicks = [film_time(c) for c in log['clicks']]
    looks = [(film_time(t), x, y, s) for t, x, y, s in log['looks']]
    ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '25', '-pix_fmt', 'yuv420p', '-tune', 'animation', '-g', '90', '-movflags', '+faststart', os.path.join(OUT, id + '.mp4')], stdin=subprocess.PIPE)
    cam = np.array([VW / 2, VW * 9 / 32, 1.0]); vel = np.zeros(3)
    held, img, poster, last = None, None, None, None
    n = int(total * FPS); poster_at = int(n * 0.62)
    for i in range(n):
        t = i / FPS
        k = max(0, bisect.bisect_right(ft, t + 0.001) - 1)
        if k != held:
            held = k; img = cv2.imread(os.path.join(d, frames[k][1]))
            px = img.shape[1] / VW
        want = np.array([VW / 2, VW * 9 / 32, 1.0])
        for lt, x, y, s in looks:
            if lt <= t + 0.15: want = np.array([x, y, s])
        # a critically damped spring, so the camera never overshoots
        w = 4.2; dt = 1 / FPS
        for _ in range(2):
            vel += (w * w * (want - cam) - 2 * w * vel) * dt / 2; cam += vel * dt / 2
        s = max(1.0, cam[2]); vw, vh = VW / s, VW * 9 / 16 / s
        cx = min(max(cam[0], vw / 2), VW - vw / 2); cy = min(max(cam[1], vh / 2), VW * 9 / 16 - vh / 2)
        z = W / vw
        M = np.array([[z / px, 0, W / 2 - cx * z], [0, z / px, H / 2 - cy * z]], np.float32)
        key = (k, round(cx, 2), round(cy, 2), round(s, 4))
        if key != last: base = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_AREA if z < px else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); last = key
        out = base.copy()
        j = bisect.bisect_right(pt, t)
        if j == 0: x, y = path[0][1:]
        elif j == len(path): x, y = path[-1][1:]
        else:
            a, b = path[j - 1], path[j]; f = (t - a[0]) / max(1e-6, b[0] - a[0]); f = f if b[0] - a[0] < 0.2 else 0
            x, y = a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f
        X, Y = (x - cx) * z + W / 2, (y - cy) * z + H / 2
        size = 1.25 * (1 + (s - 1) * 0.5); press = 1.0
        for c in clicks:
            if 0 <= t - c < 0.5: ring(out, X, Y, (t - c) / 0.5, size)
            if -0.08 < t - c < 0.14: press = 0.86
        stamp(out, X, Y, size * press)
        if i == poster_at: poster = out.copy()
        ff.stdin.write(out.tobytes())
    ff.stdin.close(); ff.wait()
    steps = [{'t': round(max(0, film_time(t)), 2), 'text': x} for t, x in log['steps']]
    with open(os.path.join(OUT, id + '.vtt'), 'w') as f:
        f.write('WEBVTT\n\n')
        for a, b in zip(steps, steps[1:] + [{'t': total}]):
            f.write(f"{clock(a['t'])} --> {clock(b['t'] - 0.05)}\n{a['text']}\n\n")
    cv2.imwrite(os.path.join(OUT, id + '.webp'), cv2.resize(poster, (1120, 630), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 82])
    size = os.path.getsize(os.path.join(OUT, id + '.mp4')) / 1e6
    print(f'{id}: {total:.0f}s, {size:.1f} MB, {len(frames) / total:.0f} painted frames a second', flush=True)
    return {'seconds': round(total, 1), 'steps': steps}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    ids = sys.argv[4:] or sorted(os.listdir(SRC))
    index = json.load(open(INDEX)) if os.path.exists(INDEX) else {}
    for id in ids: index[id] = make(id)
    json.dump(index, open(INDEX, 'w'), indent=1, ensure_ascii=False)
