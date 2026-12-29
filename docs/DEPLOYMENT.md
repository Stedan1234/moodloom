# Deployment

Moodloom deploys as **one web service and one PostgreSQL database**. The service runs the API, which also serves the built web app and the uploaded files.

The container has been built and run for real, behind HTTPS, with a new database and a disk owned by root. The Render blueprint has not been run on Render itself; expect to adjust small things on the first deploy.

## What you need

- A host that runs a Docker container or Node 22 (Render, Railway, Fly.io, a VPS).
- PostgreSQL 14+.
- A **persistent disk** for uploads. Without one, every redeploy deletes users' files.
- A domain with HTTPS (the host usually provides it).

## Settings

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | from the host. Add `DATABASE_SSL=true` if it requires TLS. |
| `JWT_SECRET` | 48+ random bytes. Never reuse the local one. |
| `APP_URL` | `https://your-domain` |
| `PUBLIC_BASE_URL` | the same `https://your-domain` |
| `ALLOWED_ORIGINS` | the same, unless the web app is hosted elsewhere |
| `UPLOADS_DIR` | the disk's mount path, e.g. `/data/uploads` |
| `TRUST_PROXY` | `1` on hosts that put a proxy in front (Render, Railway, Fly) |
| `ENFORCE_PLAN_LIMITS` | `true` once you want free-plan limits to apply |
| `RESEND_API_KEY`, `MAIL_FROM` | so password resets arrive. See “Email” below. `SMTP_*` works too, where the host allows it |
| `MAIL_REPLY_TO` | optional; where replies go |
| `ANTHROPIC_API_KEY` | optional; turns on direction notes and guide drafting |
| `AI_MONTHLY_RUNS` | optional; the most AI runs the whole server pays for in a month (100) |
| `AI_MODEL`, `AI_EFFORT` | optional; which model writes and how hard it thinks |

## With Railway, for free (to collect opinions)

Good for a couple of weeks of testers. Follow the steps under "With Railway" below, with these differences:

- **Step 1:** don't choose Hobby. A new account gets a one-off $5 of credit for up to 30 days, with no card. After that, the Free plan includes $5 of use a month. That's what Railway's pricing pages said in December 2026; check them before you count on it.
- **Step 4:** add `AI_MONTHLY_RUNS=60`. It caps AI writing for everybody together, so testers can’t run up your Anthropic bill. With `ENFORCE_PLAN_LIMITS=true` each tester also has to save their account before using AI, and gets five goes a month. Set a monthly limit in the Anthropic console too. The key goes in Railway's **Variables**, nowhere else.
- **Step 6:** turn **serverless** on for the Moodloom service. It sleeps when nobody's using it, which saves the credit. The first visit after a quiet spell is slow.
- **Step 8:** email works here too, through Resend. Until it's set up, tell testers to keep their password somewhere.
- **Step 9:** skip it. The Free plan has no custom domains, so you share the `something.up.railway.app` address.

What the Free plan limits: one project, three services (you need two), 0.5 GB of memory each (Moodloom has used up to about 210 MB) and 0.5 GB of uploads. Add `MAX_VIDEO_MB=15` and `MAX_FILE_MB=15` so one video doesn't fill it.

**If the credit runs out, the site stops.** Railway deletes the stored files 30 days after that, so move to Hobby or save what you need before then. Look at the usage page every few days.

## With Railway (when you're ready to pay)

It keeps the server running, so nobody waits for it to wake, and it has a data centre in Amsterdam, which is the closest it offers to Accra. The Hobby plan is $5 a month and includes $5 of use. The server starts in about half a second and has used up to about 210 MB of memory in tests, so expect somewhere between $5 and $15 a month while it's small; Railway's usage page shows the real figure after a day or two, and you can set a spending limit there.

These steps come from Railway's documentation. They haven't been run on a Railway account yet, so a button may have moved.

1. Sign up at railway.com with GitHub and choose **Hobby**.
2. **New Project → Deploy from GitHub repo → moodloom**. In the service's settings, set the branch to `v3`. It finds the `Dockerfile` by itself. The first build fails or stops until step 4; that's fine.
3. In the same project: **Create → Database → PostgreSQL**. Then on the Moodloom service, add a **volume** with the mount path `/data`.
4. On the Moodloom service, open **Variables → Raw editor** and paste:

   ```
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   JWT_SECRET=<a new long random string>
   TRUST_PROXY=1
   ENFORCE_PLAN_LIMITS=true
   PORT=3001
   ```

   Make the secret on your own computer with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Don't reuse the one in `backend/.env`.
5. **Settings → Networking → Generate domain**, port 3001. The app reads that address by itself.
6. **Settings → Deploy**: health check path `/api/health`, region **EU West (Amsterdam)**, one replica, and leave **serverless** (app sleeping) off. Put the database in the same region.
7. Deploy. Open `/api/health`: it should say `"ok":true`. Then sign up, add a picture, redeploy, and check the picture is still there. That last step proves the volume works.
8. Before you share the address: set up email (below), or nobody can reset a password. Railway blocks `SMTP_*` below its Pro plan, so use Resend. Add `ANTHROPIC_API_KEY` if you want AI on.
9. For your own domain, add it under **Networking**, then set `APP_URL` and `PUBLIC_BASE_URL` to it.

### If the first deploy fails

- **"No package.json", or it wants to "deploy the backend folder".** It's building `main`, which is older and has no `Dockerfile`. Set the branch to `v3` and leave the root directory empty. The backend folder alone would run without the web pages.
- **"Pre-deploy command failed".** Clear the pre-deploy, build and start commands. The container prepares the database by itself each time it starts.
- **It can't reach the database.** The `DATABASE_URL` in `backend/.env` says `localhost`, which means your own computer. Railway needs its own database (step 3) and `${{Postgres.DATABASE_URL}}`, typed exactly like that. `Postgres` is the name of the database box on the canvas; if yours has another name, use that.
- **"must be an https:// URL".** Remove any `APP_URL`, `PUBLIC_BASE_URL` or `ALLOWED_ORIGINS` copied from `.env`, and generate the domain (step 5).

### Why not Vercel?

Vercel is a good host, and the portfolio belongs there. Moodloom is a different kind of app: one server that stays running, with a database and a disk for people's files.

- **Files.** Vercel runs short functions with no lasting disk, and a request can carry 4.5 MB by default. Moodloom takes much bigger uploads and keeps them on disk, so the upload code would need rewriting to use separate file storage.
- **Database.** It would come from another company, with its own account and limits.
- **Money.** Vercel's free plan is for personal, non-commercial use. Once Moodloom earns anything it needs Pro, which is $20 a month (December 2026).

Putting only the web pages on Vercel and the server on Railway works, but it's two things to run and doesn't stop the server sleeping.

Why not Render's free plan: it goes to sleep after 15 quiet minutes, takes about a minute to come back, and deletes its free database after 30 days (plus 14 to upgrade).

## With Render

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, pick the repository. `render.yaml` describes the service, database and disk.
3. It asks for `ANTHROPIC_API_KEY`: paste yours, or leave it empty and add it later. The first deploy uses the address Render gives it. When you add your own domain, set `APP_URL` and `PUBLIC_BASE_URL` to it.
4. Open `/api/health`. Set up email (below), or nobody can reset a password. Then open the site, start a board, save your account.

## With Docker anywhere

```bash
docker build -t moodloom .
docker run -p 3001:3001 -v moodloom_uploads:/data \
  -e DATABASE_URL=... -e JWT_SECRET=... \
  -e APP_URL=https://your-domain -e PUBLIC_BASE_URL=https://your-domain \
  moodloom
```

The container applies the schema on every start, then serves.

## After it's up

- **Extension:** pair it using your domain as the Moodloom address. To publish it in the Chrome Web Store you'll need a developer account (one-off fee) and a privacy policy URL.
- **Phone:** open the site, log in, "Add to Home Screen". Android then offers Moodloom in the share menu. An iPhone or iPad needs the shortcut under Account. It has the site’s address inside it, so after changing address, make a new shortcut and update `frontend/src/lib/iphone.js`.
- **Backups:** see below. A database without its files is half a backup, so this copies both.
- **Owner page:** sign up on the site, set `OWNER_EMAILS` to that address and restart. That account has no limits, and `/owner` lets it give people free time, make promo codes and check the backups.
- **Monitoring:** point an uptime check at `/api/health`.

## Email

Moodloom sends two emails: password resets and "confirm your email". Without a service it says it can't send them, and nobody can reset a password.

1. Make an account at resend.com. The free plan covers 100 emails a day and 3,000 a month (checked December 2026).
2. **Domains → Add domain.** Use a part of a domain you own, such as `mail.your-domain`, so your ordinary email isn't touched. Copy the DNS records it shows into wherever that domain's DNS is run, and wait for "Verified".
3. **API keys → Create**, with permission to send only. Put it in the host's variables as `RESEND_API_KEY`, and nowhere else.
4. Set `MAIL_FROM` to an address on that domain, such as `Moodloom <hello@mail.your-domain>`. The server won't start with a key and no `MAIL_FROM`.
5. Open `/owner` and press **Send me a test**. If something's wrong, it shows Resend's reason.

After a change of domain, verify the new one and change `MAIL_FROM`.

## Backups

Railway's own backups need its Pro plan (December 2026), so Moodloom makes its own. Give it an S3-compatible bucket and each night, soon after 2am UTC, it copies the whole database and any new files there, then reads the copy back and counts it. Database copies are kept for a week. A file someone deletes goes from the bucket a week later.

On Railway: add a **Bucket** to the project, then set these on the Moodloom service, using the bucket's own name in place of `moodloom-backups`:

```
BACKUP_ENDPOINT=${{moodloom-backups.ENDPOINT}}
BACKUP_BUCKET=${{moodloom-backups.BUCKET}}
BACKUP_REGION=${{moodloom-backups.REGION}}
BACKUP_ACCESS_KEY_ID=${{moodloom-backups.ACCESS_KEY_ID}}
BACKUP_SECRET_ACCESS_KEY=${{moodloom-backups.SECRET_ACCESS_KEY}}
```

To put a backup back, point `DATABASE_URL` at a **new, empty** database and `UPLOADS_DIR` at the files folder, keep the same `BACKUP_*` settings, then:

```bash
npm run migrate
npm run restore-backup                  # the newest
npm run restore-backup -- 2026-12-28    # or one from that day
```

It refuses to touch a database that already has accounts in it. People log in with the same email and password. If `JWT_SECRET` changed, they log in once more.

A bucket in the same Railway project covers a broken database or a bad update. It doesn't cover losing the Railway account, so before you launch keep a copy somewhere else too: any S3-compatible bucket works.

## Costs to expect

A small web instance, a small database and a few GB of disk: check the host's current prices for its smallest paid tier, since free ones have no disk. Drafts are billed by the AI provider per note; the free plan's five-a-month cap exists to bound that.

## When one server stops being enough

Move uploads to object storage (S3, R2; the app already signs its file addresses); move rate limits and the job queue to Redis; run analysis in a separate worker; move vectors to pgvector. Each has a single seam in the code (`lib/storage.js`, `middleware/rateLimit.js`, `lib/jobs.js`, `services/ai/similarity.js`).
