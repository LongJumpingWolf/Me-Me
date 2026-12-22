# Me&Me Supabase setup

Me&Me uses Supabase for two optional features: **sync across your own devices** and **read-only live progress links**. Each has its own SQL file. Run the ones you want; they are independent and safe to re-run.

- [Sync across devices](#sync-across-devices) (supabase/sync.sql)
- [Live progress links](#live-progress-links) (supabase/live-progress.sql)

## Sync across devices

1. In Supabase, open **SQL Editor**, paste the complete contents of `supabase/sync.sql`, and run it. Re-running is safe.
2. Make sure `supabase-config.js` has your project URL and anon key (see below).
3. In Me&Me open **Settings → Sync across devices → Turn on sync** and save the code it shows.
4. On another device choose **I have a sync code** (or open the link from **Add a device**).

How it works: the sync code never leaves your devices. It is expanded (HKDF) into a vault id, an auth secret and an AES-GCM key. Your planner is encrypted on the device before upload, so the database only ever holds ciphertext and cannot read your tickets. Devices merge per ticket, newest edit wins, and deletions are remembered. Anyone with the code can read the plan, so keep it private. If you lose the code and every synced device, the encrypted copy cannot be recovered; keep a backup (Settings → Export backup).

## Live progress links

Me&Me stores the planner locally in the browser. Live sharing publishes a deliberately limited progress payload to Supabase; it does not upload the full planner.

Me&Me stores the planner locally in the browser. Live sharing publishes a deliberately limited progress payload to Supabase; it does not upload the full planner.

### 1. Create a Supabase project

Create a separate Supabase project for Me&Me (or use a project you control). In **Project Settings → API**, copy:
- Project URL
- anon/public key

Do not use the service_role key.

### 2. Create the database functions

Open **SQL Editor**, paste the complete contents of `supabase/live-progress.sql`, and run it.

The SQL creates a table with direct client access disabled. Viewers can only read a row when they know its long random link token. Owners publish and revoke using a separate random owner secret; only its SHA-256 hash is stored.

### 3. Configure the static app

Edit `supabase-config.js` and set:

```js
window.MEME_SUPABASE = {
  url: "https://YOUR_PROJECT_REF.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_PUBLIC_KEY"
};
```

This file is loaded by `index.html`. The anon/public key is designed for browser use; never put a service_role key here.

### 4. Create and use a link

1. Open Me&Me → Settings → Data.
2. Choose **Create live link**.
3. Share the copied URL. The public page refreshes every 30 seconds.
4. Changes saved in the owner’s planner are published automatically (debounced).
5. Choose **Revoke link** to make the URL stop working.

### What is shared

The published payload contains the optional display name, task titles, task status, priority, estimated duration, due-date label, last-seven-day focus total, active-day count, and completed-task total.

It does not contain private task notes, checklist contents, timer state, settings, or the raw daily log.

### Important limitations

- This is a public bearer link: anyone with the URL can view it. Treat it like an unlisted private link, not an access-controlled invitation.
- The owner secret is stored in that browser’s local storage. Clearing site data or moving to another browser loses the ability to update/revoke that link from the app. Keep a backup of the browser profile if link management matters.
- The live link stores only the share snapshot. Full planner sync is the separate, encrypted feature above.
- After configuring Supabase, redeploy the static site so the browser can load the configured file.
