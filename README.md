# Me&Me

A study planner for timetables that never survive contact with real life. The schedule is not stored: every time you open the app it is rebuilt from what is still unfinished and how much of the day is left, so a missed block never breaks anything.

- **Today**: a plan built from live state. Overdue and due-today work first, then must-do, then a daily slice of every deadline, then flexible work until your capacity runs out. Breaks are inserted automatically.
- **Three priorities**: *Must today* stays on every plan until finished. *Deadline* work is divided by days left and cannot be postponed. *Flexible* work can slide, and is called out at two postponements.
- **Board**: a rolling seven-day planner. Drag tickets between days; unscheduled tickets wait in a parking lot.
- **Focus timer** with resumable sessions, **checklists**, **repeating tickets**, **undo/redo** for everything (Ctrl+Z), and a command palette (Ctrl+K).
- **Progress** measured against your own past, never against anyone else.
- **Installable and offline**: works as an app on phone and desktop, and keeps working with no connection.
- **Live read-only progress link** (optional, via Supabase) so a parent or mentor can follow along.

All data lives in your browser's local storage. Nothing leaves the device unless you create a live link. Use Settings → Export backup regularly.

## Running it

It is a static site with no build step. Open `index.html`, or serve the folder with any static server. The service worker and install prompt need `http://localhost` or HTTPS.

## Tests

```
npm test            # static checks + end-to-end checks in a real headless Chrome
node tests/static.js
node tests/e2e.js   # needs Chrome or Edge; set CHROME=/path/to/chrome if it is not found
```

No dependencies to install. The e2e run serves the site with the headers from `vercel.json` (including the Content-Security-Policy), so a change that would break on production fails here first.

## Deploying (Vercel)

The repository is connected to Vercel: every push to `main` deploys to production. `vercel.json` sets security headers (CSP, frame denial, nosniff), serves `sw.js` uncached so updates ship, and sets the manifest MIME type. When you change any file listed in `ASSETS` inside `sw.js`, bump `VERSION` there so installed copies refresh.

## Live progress links

See [SUPABASE_SETUP.md](SUPABASE_SETUP.md). `supabase-config.js` holds the project URL and the **public** anon key, which is designed to be exposed. Never put a `service_role` key in this repo.

## Layout

```
index.html              the whole app (markup, styles, script)
sw.js                   offline cache and notification handling
manifest.webmanifest    install metadata and shortcuts
supabase-config.js      public Supabase URL + anon key
supabase/               SQL for live progress links
icons/                  app icons
tests/                  static + browser tests (no dependencies)
```
