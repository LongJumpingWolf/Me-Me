# Me&Me

A study planner for timetables that never survive contact with real life. The schedule is not stored: every time you open the app it is rebuilt from what is still unfinished and how much of the day is left, so a missed block never breaks anything.

- **Today**: a plan built from live state. Overdue and due-today work first, then must-do, then a daily slice of every deadline, then flexible work until your capacity runs out. Breaks are inserted automatically.
- **Three priorities**: *Must today* stays on every plan until finished. *Deadline* work is divided by days left and cannot be postponed. *Flexible* work can slide, and is flagged after repeated postponements.
- **Board**: a rolling seven-day planner. Drag tickets between days; unscheduled tickets wait in a parking lot.
- **Focus timer** with resumable sessions, **checklists**, **repeating tickets**, **undo and redo** for everything (Ctrl+Z, or the header buttons on a phone), and a command palette (Ctrl+K).
- **Schedule many**: add the same tickets across days, weeks, months or years in one go (daily, weekly on chosen days, monthly, yearly, or a list of dates), with skip dates, a live preview and one-tap undo. Up to 10,000 tickets per batch. Future tickets stay off today's plan until their day, and missed ones can be dropped instead of piling up.
- **Progress** measured against your own past, never against anyone else.
- **Safe backup import**: validates the complete Me&Me JSON backup before changes, previews its contents, merges instead of replacing, skips duplicate tickets/history days, remaps conflicting IDs, and keeps local settings. Import is undoable.
- **Sync across devices**: end-to-end encrypted. Phone and laptop share one plan; changes merge per ticket, so editing on two devices never loses work.
- **Installable and offline**: works as an app on phone and desktop, and keeps working with no connection.
- **Live read-only progress link** (optional) so a parent or mentor can follow along.

Your data lives in your browser's local storage. Nothing leaves the device unless you turn on sync (encrypted before upload) or create a live link. Use Settings → Export backup now and then.

## Running it

It is a static site with no build step. Serve the folder with any static server and open it over `http://localhost` or HTTPS (the service worker, install prompt and sync need a secure context).

## Sync

Run `supabase/sync.sql` once in your Supabase SQL editor, then **Settings → Sync across devices → Turn on sync**. See [SUPABASE_SETUP.md](SUPABASE_SETUP.md) for the details and the security model.

## Tests

```
npm test
```

No dependencies to install; it needs Chrome or Edge (set `CHROME=/path/to/chrome` if it is not found). It runs five suites:

| Suite | What it covers |
|---|---|
| `tests/static.js` | Files exist, the service worker caches what the page loads, the manifest is valid, nothing third-party is loaded, secrets are ignored |
| `tests/contrast.js` | WCAG AA contrast for every colour pairing, in light and dark |
| `tests/e2e.js` | A real headless Chrome: every view at desktop and phone width, creating, undoing and timing tickets, the welcome flow, accessibility (names, labels, focus), offline, headers and CSP |
| `tests/bulk.js` | Schedule many: the date generator (month-ends, leap years, skips), planner rules, undo, lapse, and 10,000-ticket speed and size |
| `tests/sync.js` | Two simulated devices against an in-memory stand-in for Supabase: encryption, merge, conflicts, deletions, undo, wrong code, offline |

The test server applies the headers from `vercel.json` (including the Content-Security-Policy), so a change that would break on production fails here first. Tests never contact the real Supabase project.

## Deploying (Vercel)

The repository is connected to Vercel: every push to `main` deploys to production. `vercel.json` sets security headers (CSP, frame denial, nosniff), serves `sw.js` uncached so updates ship, and sets the manifest MIME type. When you add or rename a file the page loads, add it to `ASSETS` in `sw.js` and bump `VERSION`.

## Design system

The look is called **Cockpit**: your day as an instrument panel. `styles.css` is organised around tokens with two themes, **Night** (default on dark systems) and **Day**. Capacity is an LED meter, the day is a timeline bar with a live "now" needle, and every board and upcoming day carries a small load meter (lime is fine, amber is nearly full, red is over). Figures and labels are JetBrains Mono, words are Inter Tight (both self-hosted in `fonts/`). Lime is the single primary action, and every colour pairing meets WCAG AA in both themes (`tests/contrast.js`). Phones get a bottom navigation bar, bottom-sheet dialogs and 44px touch targets.

## Layout

```
index.html              markup shell and application script
styles.css              the design system and all component styles
fonts/                  Inter Tight and JetBrains Mono variable (SIL Open Font License)
sw.js                   offline cache and notification handling
manifest.webmanifest    install metadata and shortcuts
supabase-config.js      public Supabase URL + anon key
supabase/               sync.sql and live-progress.sql
icons/                  app icons and the brand kit (icons/brand: the Rising mark)
tools/                  make-icons.js regenerates every icon from the one mark
tests/                  static, contrast, browser and sync tests (no dependencies)
```
