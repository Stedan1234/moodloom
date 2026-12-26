"""Lays a recorded voice over the silent films, line by line.

  python3 voice.py script <films.json> [id ...]
      prints what to record for each film: one take, a blank line between steps

  python3 voice.py mix <silent> <takes> <public/films> <films.json> [id ...]
      <takes>/<id>.mp3   one take of the whole film
      <takes>/<id>.json  {"lines": [[start, end], ...]}, seconds in the take,
                         one pair for every step of the film

Each line starts just after its step does. If the voice needs longer than the
step lasts, the picture holds still until the line is finished, and the
captions and steps after it move along. <silent> holds the films as compose.py
made them, with the .vtt it wrote, so mixing twice never adds up.
"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

LEAD, REST, FADE = 0.25, 0.4, 0.03
# Written one way, said another.
SPOKEN = [('Ctrl or Cmd and V', 'Control or Command and V')]


def spoken(text):
    for a, b in SPOKEN:
        text = text.replace(a, b)
    return text


def clock(t):
    return f'{int(t // 3600):02d}:{int(t // 60) % 60:02d}:{t % 60:06.3f}'


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], capture_output=True, text=True, check=True)
    return float(out.stdout)


def read_vtt(path):
    steps = []
    for at, text in re.findall(r'([\d:.]+) --> [\d:.]+\n(.+)', open(path).read()):
        h, m, s = at.split(':')
        steps.append({'t': round(int(h) * 3600 + int(m) * 60 + float(s), 2), 'text': text})
    return steps


def mix(id, silent, takes, out):
    film, take = f'{silent}/{id}.mp4', f'{takes}/{id}.mp3'
    steps, lines = read_vtt(f'{silent}/{id}.vtt'), json.load(open(f'{takes}/{id}.json'))['lines']
    if len(steps) != len(lines):
        raise SystemExit(f'{id}: {len(steps)} steps but {len(lines)} lines')
    total, length = probe(film), probe(take)
    ends = [s['t'] for s in steps[1:]] + [total]
    holds = [max(0, LEAD + (b - a) + REST - (end - s['t'])) for (a, b), s, end in zip(lines, steps, ends)]
    holds = [round(h, 2) if h > 0.04 else 0 for h in holds]

    graph, starts, late = [], [], 0
    for i, (s, end, hold) in enumerate(zip(steps, ends, holds)):
        starts.append(round(s['t'] + late, 2))
        late += hold
    if late:
        for i, (s, end, hold) in enumerate(zip(steps, ends, holds)):
            graph.append(f"[0:v]trim={s['t'] if i else 0}:{end},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration={hold}[v{i}]")
        graph.append(''.join(f'[v{i}]' for i in range(len(steps))) + f'concat=n={len(steps)}:v=1:a=0,fps=30[v]')
    for i, ((a, b), at) in enumerate(zip(lines, starts)):
        # Breathe a little either side of the words, never into the next line.
        a = max(a - 0.08, (lines[i - 1][1] + a) / 2 if i else 0)
        b = min(b + 0.2, (b + lines[i + 1][0]) / 2 if i + 1 < len(lines) else length)
        ms = int((at + LEAD) * 1000)
        graph.append(f'[1:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d={FADE},afade=t=out:st={b - a - FADE:.3f}:d={FADE},adelay={ms}:all=1[a{i}]')
    graph.append(''.join(f'[a{i}]' for i in range(len(lines))) + f'amix=inputs={len(lines)}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=44100,apad[a]')
    video = ['-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-tune', 'animation', '-g', '90'] if late else ['-map', '0:v', '-c:v', 'copy']
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', film, '-i', take, '-filter_complex', ';'.join(graph), *video,
                    '-map', '[a]', '-ac', '1', '-c:a', 'aac', '-b:a', '96k', '-t', f'{total + late:.3f}', '-movflags', '+faststart', f'{out}/{id}.mp4'], check=True)

    moved = [{'t': t, 'text': s['text']} for t, s in zip(starts, steps)]
    with open(f'{out}/{id}.vtt', 'w') as f:
        f.write('WEBVTT\n\n')
        for a, b in zip(moved, moved[1:] + [{'t': total + late}]):
            f.write(f"{clock(a['t'])} --> {clock(b['t'] - 0.05)}\n{a['text']}\n\n")
    print(f'{id}: {total + late:.1f}s, held {late:.1f}s', flush=True)
    return {'seconds': round(total + late, 1), 'voice': True, 'steps': moved}


if __name__ == '__main__':
    if sys.argv[1] == 'script':
        films = json.load(open(sys.argv[2]))
        for id in sys.argv[3:] or films:
            print(f'── {id}\n' + '\n\n'.join(spoken(s['text']) for s in films[id]['steps']) + '\n')
    else:
        silent, takes, out, index = sys.argv[2:6]
        films = json.load(open(index))
        ids = sys.argv[6:] or [i for i in films if os.path.exists(f'{takes}/{i}.mp3')]
        with ThreadPoolExecutor(3) as pool:
            films.update(zip(ids, pool.map(lambda i: mix(i, silent, takes, out), ids)))
        json.dump(films, open(index, 'w'), indent=1, ensure_ascii=False)
