# Changelog

## 4.0 — December 2026

From a place that holds references to one that carries them through to a finished guide.

**New**
- **Brand guide.** The brand kit is now a designed document: cover, contents, story, voice, logo, colour, type, layout, imagery, the brand in use, and a quick reference, in three styles. It fills itself from the board and the brief, checks its own colour contrast, presents full screen, prints to PDF and can be shared. With an AI key it can draft the words.
- **The brand on real things.** Letterhead, cards, a laptop and phones, posters on a street, a bag, a box and a cup, a shopfront: realistic 3D mockups that your own logo, colours, type and pictures are printed onto, folds and shadows included.
- **The table.** Lay references out freely, or by thread, colour or shape. Yarn joins what shares a thread. Hold several side by side, in grey or out of focus.
- **3D and motion files.** GLB models turn, in clay or wireframe; Lottie files play and scrub. TikTok and Instagram play beside YouTube and Vimeo, and a film can start at the second that matters.
- **What the words keep returning to**, in Direction: the words your passages share.
- **Photos** straight from a phone's camera to the board.
- **A front page** that follows one project from loose threads to a guide, with its references as prints that bend and catch the light.
- **Eight short films** at `/learn`, recorded in the app itself, with a voice, captions and steps.
- **Movement.** Cards open into the viewer, travel to new arrangements, and stay still for anyone who asked for less motion.
- **Sign-up and log-in pages** of their own, at `/signup` and `/login`. Projects started without an account come along.
- **Nightly backups** of the database and every file to a separate bucket, read back each time, with a command to restore them.
- **Owner page** at `/owner`: give someone free time, make promo codes, see how the backups are doing.
- **Promo codes** in Account. Free time ends by itself and nothing is deleted.
- Moodloom keeps its own copy of a saved link's picture, so Instagram posts don't go blank when the address runs out.
- **Save from an iPhone’s Share menu**, with a shortcut to add from Account.
- **Emails that arrive** on hosts that block mail servers, through Resend, with a test button on the owner page. Without an email service, Moodloom says so instead of promising a link, and reset links stay out of a live server's logs.
- A back-to-top button on long pages and boards.
- Link previews when Moodloom is shared; client links stay out of search engines.

**Changed**
- Sessions live in a cookie page scripts can't read. Older sessions move over by themselves.
- File addresses are signed and expire.
- Saved accounts confirm their email address.
- AI requests go through Anthropic's own SDK, with room for models that think first, and say plainly when a key is refused.
- The container copes with a disk that belongs to root, and a first deploy on Render needs no address typed in.

**Fixed**
- A `frontend/.env` left over from version 1 no longer stops anyone logging in. The web app always talks to its own address, and `VITE_API_BASE` is gone.
- Selecting text in a PDF no longer runs on to the end of the page between lines.
- A note being typed in Sketch is kept when you press elsewhere.
- Renaming a thread is saved when you click away.

## 3.0 — November 2026

The full product: identity, the AI layer, sharing, and everything around the board.

**New**
- Moodloom's own visual identity across the web app, extension and installable app (see docs/BRAND.md).
- Welcome screen; projects with cover collages; search across every project (Ctrl/Cmd K).
- Board: any file type (images incl. AVIF, video, PDF, fonts, design source files held for download), passages of text, drag and drop, drag to reorder, per-reference notes and tags, filter, threads (categories) with dye colours.
- Reference viewer: colours with names and proportions, "more like this", suggested thread, PDF reader with "pin this passage", live font specimens.
- Brief with project stages; Direction (shared palette, suggested groupings, optional AI direction notes with cited references); Sketch pad that pins to the board; Brand kit builder with print/PDF.
- Sharing: revocable view links with per-section switches, invitation links, viewer and editor roles.
- Account: profile, password change, sign out everywhere, ZIP export of everything, account deletion, plan and usage.
- Phone: installable (PWA), Android share target.
- Extension 0.3: configurable server address, right-click "Save to Moodloom", notes on capture.
- Demo seed (`npm run demo:seed`), CI workflow, Dockerfile, Render blueprint.

**Changed**
- All API routes now live under `/api`. The web app and API are served from one origin in production.
- Sessions can be revoked: changing or resetting a password, or "sign out everywhere", invalidates every earlier token.
- Uploads are identified by their bytes, not their name; executables and HTML are refused; every upload is served under a sandboxing policy.
- Embed HTML is no longer stored or sent; the web app builds players from a validated video id.

**Security**
- Strict Content-Security-Policy for the app, a locked-down one for the API and a sandboxing one for uploaded files; security headers via helmet.
- SSRF-guarded remote fetching (DNS-level private-address refusal, manual redirects, size and time caps).
- Request validation on every route; rate limits per route group; share and invite tokens stored only as hashes.
- 58 automated API tests, including authorisation, upload and rate-limit cases.

## 1.x — September to October 2026

MVP: projects, fixed-grid then masonry board, browser extension with pairing codes, notes, categories, uploads and paste, account saving, password reset, lightbox navigation, collapsible board, rich-text notes.

## 3.0.1 — 14 November 2026

- Sketch: fixed the text tool (the box closed before you could type). Added select and move, rectangle, ellipse, arrow and frames (Phone, Desktop, Square post, Story, A4). Undo now restores deletions and moves.
- Warmer interface: rounder cards and pill buttons, cards land with a bounce and lean on hover, tags and the active thread take dye colours, a greeting on the projects page, friendlier empty board.

## 3.0.2 — 14 November 2026

- **Import links:** paste a list, or choose folders from a browser's bookmarks export, and bring up to 300 links at a time onto a thread. Previews fill in afterwards.
- **First-run walkthrough:** four steps that point at the real controls the first time a board is opened; "Show me around" in the project menu brings it back.
- **Comments on references**, with a count on each card. Anyone on a shared project can comment, including viewers.
- **`npm run ai:eval-real`:** measures "more like this" on your own folder of labelled references and writes `docs/ai/RESULTS-REAL.md`.

## 3.0.3 — 14 November 2026

- Sketch: frames, placed references, rectangles and ellipses resize from their corners with the select tool; arrows from either end. References keep their proportions. A newly placed frame is selected straight away.

## 3.0.4 — 14 November 2026

- Sketch: frames, rectangles and ellipses take a solid fill (Line / Fill switch above the colours; the first colours come from the board's own palette). Clicking a colour also recolours whatever is selected.
- Sketch: a frame holds what sits inside it. Move the frame and its contents move with it; drag something out and it's free again.
