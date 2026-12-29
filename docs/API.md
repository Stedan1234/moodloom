# API reference

Base path: `/api`. JSON in, JSON out. Send `Authorization: Bearer <token>` on everything except the routes marked *public*.

The web app uses a cookie instead: it sends `X-Moodloom-Client: web`, and every route below that answers with a `{ token }` sets an httpOnly cookie and answers `{ ok: true }`. With the cookie, requests that change anything must carry that header.

Errors are `{ "error": "a sentence a person can read", "code": "OPTIONAL_CODE" }` with a matching HTTP status. `401` means the token is missing, expired or revoked. A project you can't access answers `404`. `402` means a plan limit; `429` a rate limit.

Roles on a project: **owner**, **editor**, **viewer**. "Editor+" below means editor or owner.

## Accounts

| Method and path | Who | What |
|---|---|---|
| `POST /auth/anonymous` | public | New anonymous account. → `{ token }` |
| `POST /auth/claim` | any | `{ email, password }` Attach an email and password (8+ chars) to the current account. |
| `POST /auth/login` | public | `{ email, password }` → `{ token }` |
| `POST /auth/forgot-password` | public | `{ email }` Always the same answer, whether or not the email exists. |
| `POST /auth/reset-password` | public | `{ token, password }` → `{ token }`. Signs out every earlier session. |
| `POST /auth/session` | any | Swaps a bearer token for the cookie. |
| `POST /auth/logout` | public | Clears the cookie in this browser. |
| `POST /auth/resend-verification` | saved account | Sends the "confirm your email" link again. |
| `POST /auth/verify-email` | public | `{ token }` from that link. |
| `POST /auth/pairing-code` | any | → `{ code, expiresAt }` One-time, five minutes. |
| `POST /auth/pair` | public | `{ code }` → `{ token }` for the account that made the code. |
| `GET /account` | any | Email, name, plan, limits, usage, which AI features are available. |
| `PATCH /account` | any | `{ displayName }` |
| `POST /account/password` | saved account | `{ currentPassword, newPassword }` → `{ token }` |
| `POST /account/logout-all` | any | Revokes every other session. → `{ token }` |
| `GET /account/export` | any | ZIP of every project you own. |
| `DELETE /account` | any | `{ confirm: "DELETE", password? }` Removes the account, its projects and files. |

## Projects

| Method and path | Who | What |
|---|---|---|
| `GET /projects` | any | Yours and those shared with you, with role, item count and cover images. |
| `POST /projects` | any | `{ name }` Starts with four threads. |
| `GET /projects/:id` | viewer+ | |
| `PATCH /projects/:id` | owner | `{ name?, brief?, stage?, aiEnabled? }` `stage` is `brief`, `research`, `concepts`, `refine` or `deliver`. |
| `DELETE /projects/:id` | owner | |
| `POST /projects/import` | any | New projects from a ZIP Moodloom made (field `file`). Replies with what was made and what was left out. |
| `GET /projects/:id/export` | viewer+ | ZIP: one page to open first, files, notes, brief, brand kit, an index. |
| `GET /search?q=` | any | References matching a term across every project you can see. |

## Board (`/projects/:id/items`)

| Method and path | Who | What |
|---|---|---|
| `GET /` | viewer+ | Every reference. |
| `POST /` | editor+ | `{ sourceUrl, title?, note?, tags?, categoryId?, pageUrl? }` Saving the same URL twice returns the first with `alreadyOnBoard: true`. |
| `POST /upload` | editor+ | Multipart `file`, plus optional `title`, `note`, `categoryId`. |
| `POST /import` | editor+ | `{ links: [{ url, title? }], categoryId?, tag? }` Up to 300 links. → `{ added, alreadyOnBoard, repeated, invalid, overLimit }`. Previews are fetched in the background. |
| `POST /quote` | editor+ | `{ text, title?, tags?, categoryId?, fromItemId?, page? }` A passage of text. |
| `POST /reorder` | editor+ | `{ ids: [...] }` in ascending position. |
| `PUT /spots` | editor+ | `{ spots: [{ id, x, y, w, z }] }` Where references sit on the table. |
| `POST /:itemId/still` | editor+ | Multipart `file`: a picture of a 3D model, Lottie, PDF or video drawn by the browser, used on its card. |
| `PATCH /:itemId` | editor+ | `{ title?, note?, tags?, categoryId?, position? }` |
| `DELETE /:itemId` | editor+ | Also deletes its file. |
| `GET /:itemId/similar` | viewer+ | → `{ available, items }` nearest references by appearance. |
| `GET /comment-counts` | viewer+ | → `{ itemId: count }` for the whole board. |
| `GET /:itemId/comments` | viewer+ | Comments on one reference, oldest first. |
| `POST /:itemId/comments` | viewer+ | `{ body }` Viewers may comment. |
| `DELETE /:itemId/comments/:commentId` | viewer+ | Your own comment, or any if you own the project. |

A reference: `{ id, media_type, title, note, tags, source_url, thumbnail_url, width, height, palette: [{ hex, pct, name }], meta, is_upload, file_name, file_size, mime_type, position, category_id, analyzed, created_at }`. `media_type` is `image`, `video`, `link`, `pdf`, `font`, `model`, `lottie`, `file` or `quote`.

Threads: `GET/POST /projects/:id/categories`, `PATCH/DELETE /projects/:id/categories/:categoryId`. `POST` accepts `{ name, itemIds? }` to move references in as it's created.

## Notes, sketch, brand guide

| Path | Methods | Body |
|---|---|---|
| `/projects/:id/workspace` | `GET`, `PUT` | `{ content }` HTML, up to 1 MB |
| `/projects/:id/canvas` | `GET`, `PUT` | `{ scene: { elements, appState, files } }` up to 12 MB |
| `/projects/:id/brand` | `GET`, `PUT` | `{ data }` validated against the schema in `routes/brandKit.js` |
| `/projects/:id/brand/draft` | `POST` | `{ ai? }` A starting point from what the project holds. Saves nothing. With `ai: true` a model also writes the words, under the same switch as direction notes. |

## Direction (`/projects/:id/ai`)

| Method and path | Who | What |
|---|---|---|
| `GET /status` | viewer+ | What's available on this server and how much of the board is analysed. |
| `GET /digest?categoryId=` | viewer+ | Shared palette, traits and tags. No model involved. |
| `POST /groupings` | editor+ | Suggested groups among loose references. |
| `GET /suggest-category?itemId=` | editor+ | The thread a loose reference most resembles. |
| `GET /search?q=` | viewer+ | Rank images by a description (CLIP embedder only). |
| `GET /direction` | viewer+ | Saved direction notes. |
| `POST /direction` | editor+ | `{ categoryId?, focus? }` Needs an AI key on the server **and** `aiEnabled` on the project. |
| `DELETE /direction/:noteId` | editor+ | |

## Sharing

| Method and path | Who | What |
|---|---|---|
| `GET/POST /projects/:id/share-links` | owner | `{ includeBoard?, includeBrand?, includeBrief?, includeNotes?, askAnswers? }` Each reference’s own note goes only with `includeNotes`. |
| `GET /projects/:id/answers` | viewer+ | What people said through view links: `{ itemId: [{ verdict, line, at }] }`. |
| `PATCH/DELETE /projects/:id/share-links/:linkId` | owner | Change what's included, or turn it off. |
| `GET /projects/:id/members` | viewer+ | People and unused invitations. |
| `POST /projects/:id/invites` | owner | `{ role }` → `{ url }` shown once; single use, seven days. |
| `DELETE /projects/:id/invites/:inviteId` | owner | |
| `PATCH/DELETE /projects/:id/members/:userId` | owner | Change role or remove. A member may remove themselves. |
| `GET /share/:token` | public | The read-only view a link allows. |
| `PUT /share/:token/answers` | public | `{ itemId, visitor, verdict: "yes"\|"no"\|null, line? }` Only on links with `askAnswers`. `visitor` is a random id the browser makes; send it as `?visitor=` to `GET /share/:token` to get your own answers back. |
| `GET /invites/:token` | public | Project name and role, before accepting. |
| `POST /invites/:token/accept` | saved account | Join the project. |

## Other

`GET /api/health` → `{ ok: true }` when the database answers. Uploaded files are served from `/uploads/<key>?e=<expiry>&s=<signature>`. Don't store these addresses: they expire. Ask for the reference again to get a new one.

## Saving notes, the sketch and the guide

`PUT …/workspace`, `…/canvas` and `…/brand` each take an optional `base`: the `updated_at` you last read, or `null` if there was nothing. If someone else has saved since, the answer is `409 CHANGED_ELSEWHERE` and nothing is overwritten: read it again, put the two together, and save. Without `base` the save always goes through. `PATCH /projects/:id` changes only the brief fields you send.
