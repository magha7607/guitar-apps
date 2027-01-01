# Deploy Fretboard Trainer

The app is a static Vite build. It has no server, no database, and no dependency on Grok hosting. Progress stays in the browser's `localStorage`.

Do not deploy until you choose a host. These instructions do not change any live site.

## Build

```bash
cd fretboard-trainer
npm ci
npm test
npm run build
```

The production files are written to `fretboard-trainer/dist`.

Local check:

```bash
npm run preview
```

Hash routes (`#/train`, `#/practice`, `#/progress`) mean the host does not need SPA rewrite rules.

## Cloudflare Pages

Recommended host for this app.

1. In Cloudflare Pages, create a project from this repository.
2. Set the project root to `fretboard-trainer`.
3. Build command: `npm ci && npm run build`
4. Output directory: `dist`
5. Node version: 22 or newer
6. Deploy. No environment variables are required.

Cloudflare serves the static files from its CDN. The free plan is enough for this app.

## Vercel

1. Import the repository in Vercel.
2. Set the root directory to `fretboard-trainer`.
3. Framework preset: Vite
4. Build command: `npm run build`
5. Output directory: `dist`
6. Deploy. No environment variables are required.

## Recommendation

Use **Cloudflare Pages**.

The finished app is a static bundle of HTML, CSS, JavaScript, fonts, and icons. It does not use server rendering, API routes, or a database. Cloudflare Pages matches that shape: static hosting, low cost, and a global CDN. Vercel can host the same `dist` folder if you already use Vercel, but it does not add anything this app needs.

## After deploy

- Confirm `https://your-domain/` loads Explore.
- Confirm the manifest and service worker load from the same origin.
- Install the PWA from the browser menu if you want offline practice after the first visit.
- Progress remains on that device and browser. Clearing site data clears it.
