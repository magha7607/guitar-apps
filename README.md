# guitar-apps

A monorepo of Murtaza's guitar apps. Each app lives in its own top-level folder and can be installed, built, and run independently.

## Apps

- [`fret-path/`](fret-path/) — Fret Path, a mobile guitar practice path for fretboard notes, technique, and short riffs. Progress is saved per signed-in viewer.
- [`fretboard-trainer/`](fretboard-trainer/) — Studio redesign of the Guitar Fretboard Trainer. This is a static React + TypeScript + Vite app.
- [`cooking-planner/`](cooking-planner/) — Cook by Eight, a local-only weeknight cooking planner. Static React + TypeScript + Vite app.
- [`toronto-game/`](toronto-game/) — Toronto Dreams, a kid-friendly 3D city adventure. Static TypeScript + Vite + Three.js app.
- [`homepage/`](homepage/) — Personal landing page for murtazaagha.com that links to every project. Static Vite site.
- [`home-app/`](home-app/) — Home, a private dashboard for home devices and activity. React + TypeScript on Cloudflare Workers.

## Fret Path

```bash
cd fret-path
npm install
npm run dev
```

The dev server listens on [http://127.0.0.1:43123](http://127.0.0.1:43123). Local development uses a simulated viewer and an on-disk PGlite database.

Fret Path currently depends on Grok Build hosting for sign-in (`cursor/identity.js`, `cursor/identity.dev.js`) and for published Postgres storage (`cursor-app.json`, `DATABASE_URL`). Those pieces are kept intact so the app can keep running on Grok Build. Hosting it elsewhere, such as Cloudflare Pages, would need a different identity provider and database.

## Fretboard Trainer

```bash
cd fretboard-trainer
npm ci
npm run dev
```

The trainer is a static app. It does not depend on Grok hosting. Deployment notes are in [`fretboard-trainer/DEPLOYMENT.md`](fretboard-trainer/DEPLOYMENT.md). Nothing here changes production hosting.

## Cook by Eight

```bash
cd cooking-planner
npm ci
npm run dev
```

Cook by Eight is a static app. It stores the plan, grocery list, and settings on the device. Do not publish it without approval.

## Toronto Dreams

```bash
cd toronto-game
npm ci
npm run dev
```

Toronto Dreams is a static browser game. Progress stays in `localStorage`. Do not publish it without approval.

## Home

```bash
cd home-app
npm ci
npm run dev
```

Home runs locally in demo mode with simulated devices. Setup for Cloudflare Workers and each device is in [`home-app/README.md`](home-app/README.md). Do not deploy it without approval.
