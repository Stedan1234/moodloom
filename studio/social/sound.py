"""The sound under the social films, made here from nothing: plucked strings
(Karplus-Strong), a rope being pulled, paper landing. No samples, so there is
nothing to license.

    python sound.py <film.json from render.mjs> <silent.mp4> <voice.mp3 or -> <out.mp4>
"""
import json, os, subprocess, sys
import numpy as np

R = 48000
info = json.load(open(sys.argv[1]))
total = int(info['seconds'] * R)
rng = np.random.default_rng(7)


def lowpass(x, hz):
    f = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / R)
    return np.fft.irfft(f / (1 + (q / hz) ** 4), len(x))


def highpass(x, hz):
    f = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / R)
    return np.fft.irfft(f * (q / hz) ** 4 / (1 + (q / hz) ** 4), len(x))


def pluck(hz, long=2.4, soft=2600):
    n = int(R * long); p = int(R / hz)
    buf = lowpass(rng.uniform(-1, 1, p * 4), soft)[:p]; out = np.empty(n)
    rows = n // p + 1; keep = 0.996 ** (220 / hz)
    for r in range(rows):
        a = r * p; m = min(p, n - a)
        if m <= 0: break
        out[a:a + m] = buf[:m]
        buf = keep * 0.5 * (buf + np.roll(buf, 1))
    out *= np.linspace(1, 0, n) ** 0.6
    out[:48] *= np.linspace(0, 1, 48)
    return out / (np.abs(out).max() + 1e-9)


# D major with an added sixth: warm, unresolved, never jolly.
SCALE = [146.83, 220.0, 293.66, 329.63, 440.0, 493.88, 587.33]


def noise(long, lo, hi, shape):
    n = int(R * long); t = np.linspace(0, 1, n)
    return highpass(lowpass(rng.normal(0, 1, n), hi), lo) * shape(t)


def rope(long=0.62):
    n = int(R * long); t = np.linspace(0, 1, n)
    grain = 0.55 + 0.45 * np.sign(np.sin(2 * np.pi * np.cumsum(38 + 60 * np.sin(np.pi * t)) / R))
    x = noise(long, 260, 2200, lambda u: np.sin(np.pi * u) ** 1.6) * lowpass(grain, 900)
    return x / np.abs(x).max()


def paper():
    x = noise(0.13, 900, 6500, lambda u: np.exp(-u * 9) * np.minimum(1, u * 60))
    n = len(x); x = x / np.abs(x).max() * 0.7 + 0.6 * np.sin(2 * np.pi * 120 * np.arange(n) / R) * np.exp(-np.arange(n) / R * 48)
    return x / np.abs(x).max()


def thud():
    n = int(R * 0.4); t = np.arange(n) / R
    x = np.sin(2 * np.pi * (62 * t + 1.6 * (1 - np.exp(-t * 34)))) * np.exp(-t * 13)
    x[:int(R * .13)] += 0.25 * paper()[:int(R * .13)]
    return x / np.abs(x).max()


def click():
    x = noise(0.03, 1500, 7000, lambda u: np.exp(-u * 12)); return x / np.abs(x).max()


def pop():
    n = int(R * 0.12); t = np.arange(n) / R
    return np.sin(2 * np.pi * (340 * t + 900 * t * t)) * np.exp(-t * 36) * np.minimum(1, t * 900)


LEVEL = {'rope': 0.10, 'paper': 0.13, 'thud': 0.34, 'click': 0.08, 'pop': 0.10, 'pluck': 0.26, 'chord': 0.24}
mix = np.zeros((2, total + R * 6))


def put(x, at, gain, pan=0.0):
    i = max(0, int(at * R)); m = min(len(x), mix.shape[1] - i)
    mix[0, i:i + m] += x[:m] * gain * (1 - pan) ** 0.5; mix[1, i:i + m] += x[:m] * gain * (1 + pan) ** 0.5


# The bed: slow, sparse, a pattern of eight over four chords.
voice = sys.argv[3] != '-'
# Off unless asked for: most people add a track in the app they post from.
if voice and os.environ.get('STRINGS'):
    beat = 60 / 92 / 2; chords = [[0, 2, 4, 3], [0, 1, 4, 5], [1, 3, 5, 6], [0, 2, 3, 5]]; t = 0.0; i = 0
    end = info['seconds'] - 1.2
    while t < end:
        c = chords[(i // 8) % 4]; step = i % 8
        if step in (0, 2, 3, 5, 6) and not (i < 8 and step in (3, 6)):
            hz = SCALE[c[[0, 1, 1, 2, 3, 3, 2, 1][step]]] * (0.5 if step == 0 else 1)
            put(pluck(hz, 2.6, 1500), t + rng.normal(0, 0.006), 0.085 if step else 0.12, [-.35, .3, 0, .2, -.2, .35, -.3, 0][step])
        t += beat; i += 1
for s in info['sounds']:
    at, kind = s[0], s[1]; pan = float(rng.uniform(-.3, .3))
    if kind in ('pluck', 'chord') and voice and not os.environ.get('STRINGS'): continue
    if kind == 'pluck': put(pluck(SCALE[s[2]], 3), at, LEVEL['pluck'], pan * .5)
    elif kind == 'chord':
        for k, d in ((0, 0), (1, .03), (2, .06), (4, .1)): put(pluck(SCALE[k], 4.5), at + d, LEVEL['chord'] * .6, (k - 2) * .15)
    elif kind == 'rope': put(rope(0.62 * (s[2] if len(s) > 2 else 1)), at - 0.12, LEVEL['rope'], pan)
    else: put({'paper': paper, 'thud': thud, 'click': click, 'pop': pop}[kind](), at, LEVEL[kind] * (s[2] if len(s) > 2 else 1), pan)
# a small room, so the strings aren't inside your ear
n = int(R * 1.1); room = np.stack([rng.normal(0, 1, n), rng.normal(0, 1, n)]) * np.exp(-np.arange(n) / R * 6.5); room[:, :int(R * .012)] = 0
size = mix.shape[1] + n
for c in (0, 1):
    wet = np.fft.irfft(np.fft.rfft(mix[c], size) * np.fft.rfft(lowpass(room[c], 3800), size), size)[:mix.shape[1]]
    mix[c] += wet * 0.02
mix = mix[:, :total]

if voice:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[3], '-f', 'f32le', '-ac', '1', '-ar', str(R), '-'], capture_output=True, check=True).stdout
    v = np.frombuffer(raw, np.float32).astype(float); v = highpass(v, 75)
    v *= 0.11 / np.sqrt(np.mean(v[np.abs(v) > 0.02] ** 2))
    line = np.zeros(total); i = int(info['lead'] * R); m = min(len(v), total - i); line[i:i + m] = v[:m]
    # everything else steps back while someone talks, and returns in the gaps
    loud = lowpass(np.abs(line), 3); duck = 1 / (1 + 40 * np.maximum(0, loud))
    under = mix * duck * 0.65; said = np.abs(lowpass(np.abs(line), 12)) > 0.02
    db = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
    print(f'strings sit {db(line[said]) - db(under[0][said]):.0f} dB under the voice')
    mix = under + line
mix[:, -int(R * .5):] *= np.linspace(1, 0, int(R * .5)) ** 1.5
wav = sys.argv[4] + '.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(R), '-i', '-', wav], input=mix.T.astype(np.float32).tobytes(), check=True)
# measured first, then set: one steady gain, not a pumping one
m = subprocess.run(['ffmpeg', '-i', wav, '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
m = json.loads(m[m.rindex('{'):m.rindex('}') + 1])
f = f"loudnorm=I=-15:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']},aresample={R}"
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', sys.argv[2], '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', f, '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', sys.argv[4]], check=True)
os.remove(wav)
