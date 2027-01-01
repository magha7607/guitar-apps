# guitar-apps

A monorepo of Murtaza's guitar apps. Each app lives in its own top-level folder and can be installed, built, and run independently.

## Apps

- [`fret-path/`](fret-path/) — Fret Path, a mobile guitar practice path for fretboard notes, technique, and short riffs. Progress is saved per signed-in viewer.
- `fretboard-trainer/` — Fretboard Trainer. This folder is not in the repo yet; it is being built on a separate branch.

## Fret Path

```bash
cd fret-path
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43123](http://127.0.0.1:43123). Local development uses a simulated viewer and an on-disk PGlite database.

Fret Path currently depends on Grok Build hosting for sign-in (`cursor/identity.js`, `cursor/identity.dev.js`) and for published Postgres storage (`cursor-app.json`, `DATABASE_URL`). Those pieces are kept intact so the app can keep running on Grok Build. Hosting it elsewhere, such as Cloudflare Pages, would need a different identity provider and database.
