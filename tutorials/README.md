# The films on /learn

Each film is a script that uses the real app, so when the app changes, the films can be made again instead of filmed again.

- `record.mjs`: what happens in each film, and what the captions say.
- `camera.mjs`: drives the browser and records what it paints, where the pointer goes and where to look.
- `compose.py`: turns a recording into a 1600 × 900 MP4 with captions (WebVTT) and a poster.
- `voice.py`: prints the script to record, then lays the recorded voice over each film, line by line.

## Making them again

You need the API and web app running, Playwright with Chromium, ffmpeg, and Python with `opencv-python-headless` and `numpy`.

```bash
# 1. An account to film in, with the demo project
cd backend
DEMO_OFFLINE=1 DEMO_EMAIL=film@moodloom.test npm run demo:seed

# 2. Record. Leave the names out for all eight.
cd ../tutorials
node record.mjs start threads

# 3. Compose into the web app
python3 compose.py recordings ../frontend/public/films ../frontend/src/learn/films.json start threads
```

`start` makes the project that `threads` uses, so record it first. Set `APP`, `DEMO_EMAIL`, `DEMO_PASSWORD` or `OUT` to film somewhere else.

## The voice

```bash
python3 voice.py script ../frontend/src/learn/films.json              # what to say
python3 voice.py mix silent takes ../frontend/public/films ../frontend/src/learn/films.json
```

Copy the silent films and their `.vtt` files into `silent/` first. `takes/` holds one recording per film and the times each line starts and ends in it; the top of `voice.py` shows the format. Composing a film again takes its voice off, so mix again afterwards.

Look at every film before you commit it. If a script can't find a button it stops and leaves `stopped-here.png` in that film's folder.

The words in a caption have to be true of what's on screen while it shows, and long enough on screen to read.
