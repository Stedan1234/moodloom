# Films and posts for social media

Everything here is made from the real app and the demo project, so it can be made again when the app changes.

- `shoot.mjs`: films short takes of the app at phone and desktop shape, and photographs every page of the brand guide.
- `weave.py`, `rope.py`: the mark woven from real yarn, and lengths of rope in the brand's dyes (Blender).
- `clock.json`: when each word fell in the recording the sounds were placed by. A new take of the same words moves the sounds and the length with it.
- `stage.html`, `stage.js`: the stage. Draws any moment of a film exactly, so nothing depends on how fast the computer is.
- `films.js`: the films. Cuts are tied to spoken words, so a new recording re-cuts its own film.
- `posts.html`, `posts.js`: carousels, single posts, profile pictures and covers.
- `render.mjs`: turns films into MP4 and posts into PNG.
- `sound.py`: strings, rope and paper, made from nothing, mixed under the voice.

## Making them again

You need the app running with the demo project (see `tutorials/README.md`), Playwright with Chromium, ffmpeg, and Python with `bpy` and `numpy`.

```bash
export OUT=work/shots SHOTS=work/shots WEAVE=work/weave ROPE=work/rope VOICE=work/voice
node shoot.mjs                                   # the app, and the guide's pages
python weave.py work/weave                       # 166 pictures, about 10 seconds each
python rope.py work/rope
node render.mjs explainer V work/explainer.mp4   # V tall, H wide, S square
python sound.py work/explainer.json work/explainer.mp4 work/voice/explainer.mp3 explainer.mp4
node render.mjs posts - work/posts               # add names to make only some
```

`work/voice/<film>.mp3` is the voice and `<film>.json` is its words with their times: `[["You", 0.1, 0.24], …]`.

`FIGURE` is optional: a folder of pictures from an animated figure, one sub-folder per move (`walk/000.png` …), 600 by 720 with a clear background, 15 a second. `cast` in `films.js` says who turns up, when and what he does. Without it the films are the same with nobody in them. The figure himself isn't in this repository, because he's modelled on a real person.

`work/weave/big.png` is one large picture of the finished mark: `SIZE=2160 SPP=32 python weave.py <folder> 165 166`.

## Before the app opens

Every film ends with "Follow along. It opens soon." Change `ask` in `ending()` in `films.js`, and `last()` in `posts.js`, once there is an address.

The café in the pictures, Tide & Timber, is made up. The photographs are AI-generated, with its real artwork printed on afterwards; the phones, laptop and stationery are 3D renders. Say so if anyone asks, and switch on the AI label when you post.
