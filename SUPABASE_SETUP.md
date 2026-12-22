# Me&Me live progress sharing setup

Me&Me stores the planner locally in the browser. Live sharing publishes a deliberately limited progress payload to Supabase; it does not upload the full planner.

## 1. Create a Supabase project

Create a separate Supabase project for Me&Me (or use a project you control). In **Project Settings → API**, copy:
- Project URL
- anon/public key

Do not use the service_role key.

## 2. Create the database functions

Open **SQL Editor**, paste the complete contents of `supabase/live-progress.sql`, and run it.

The SQL creates a table with direct client access disabled. Viewers can only read a row when they know its long random link token. Owners publish and revoke using a separate random owner secret; only its SHA-256 hash is stored.

## 3. Configure the static app

Edit `supabase-config.js` and set:

```js
window.MEME_SUPABASE = {
  url: "https://YOUR_PROJECT_REF.supabase.co",
  anonKey: "YOUR_SUPABASE_ANON_PUBLIC_KEY"
};
```

This file is loaded by `index.html`. The anon/public key is designed for browser use; never put a service_role key here.

## 4. Create and use a link

1. Open Me&Me → Settings → Data.
2. Choose **Create live link**.
3. Share the copied URL. The public page refreshes every 30 seconds.
4. Changes saved in the owner’s planner are published automatically (debounced).
5. Choose **Revoke link** to make the URL stop working.

## What is shared

The published payload contains the optional display name, task titles, task status, priority, estimated duration, due-date label, last-seven-day focus total, active-day count, topics-held count, and completed-task total.

It does not contain private task notes, checklist contents, spaced-repetition prompts/answers, timer state, settings, or the raw daily log.

## Important limitations

- This is a public bearer link: anyone with the URL can view it. Treat it like an unlisted private link, not an access-controlled invitation.
- The owner secret is stored in that browser’s local storage. Clearing site data or moving to another browser loses the ability to update/revoke that link from the app. Keep a backup of the browser profile if link management matters.
- The app remains local-first. Supabase stores only the share snapshot, not a synchronised copy of the planner.
- After configuring Supabase, redeploy the static site so the browser can load the configured file.
