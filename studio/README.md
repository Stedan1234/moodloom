# The studio

Where Moodloom's own pictures are made. Nothing here runs in the app; it is
kept so any picture can be taken again.

- `artwork.cjs` draws the flat artwork (labels, posters, menus) into `art/`.
- `kit.py` holds the materials, lights and objects: paper, kraft, timber, concrete, a coffee bag, a cup.
- `pictures.py` photographs the demo project's references.
- `mockups.py` photographs blank things for the guide's "In use" pages, with a
  paint map and the shape of each printable surface. `frontend/src/guide/press.js`
  prints a brand onto them in the browser.
- `develop.py` puts the results where the app expects them.

```bash
python3 -m venv .venv && .venv/bin/pip install bpy numpy pillow   # Blender as a Python module
node studio/artwork.cjs                     # needs Playwright
.venv/bin/python studio/pictures.py cup     # one picture; no name means all
.venv/bin/python studio/mockups.py packaging
.venv/bin/python studio/develop.py
```

`DRAFT=1` gives a small, quick render for checking light and framing. Renders
go to `studio/out`, or to `STUDIO_OUT`.

The light in some scenes comes from the skies that ship with Blender, made by
Greg Zaal (Poly Haven) and released as CC0. Everything else is modelled here.
