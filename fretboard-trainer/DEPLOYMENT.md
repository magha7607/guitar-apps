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

The production files are written to `fretboard-trainer/dist`. The upload set includes `_headers` and does not include source maps.

Local check:

```bash
npm run preview
```

The production build uses base path `/`, so it is meant to be served at the root of the site, including `https://trainer.murtazaagha.com/`. Hash routes (`#/train`, `#/practice`, `#/tuner`, `#/scales`, `#/chords`, `#/circle`, `#/tabs`, `#/progress`, `#/metronome`) mean the host does not need SPA rewrite rules. The build includes a Cloudflare Pages `_headers` file. It does not include `_redirects`.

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

## Updates and offline use

Each build stamps `dist/sw.js` with a hash of the built files and the list of files to cache, so there is no cache version to bump by hand. Players who have the app open see an "A new version is ready" prompt. Copies older than this flow switch over on their own at the next visit.

## Share image and icons

`npm run brand` redraws the icons and `public/og-image.png` from `build/brand-assets.mjs`. Set `CHROME_PATH` if Chrome is not on the path as `google-chrome`. Commit the generated files. The tags in `index.html` use absolute `https://trainer.murtazaagha.com` URLs, so link previews show the new image only after a deploy to that domain.

## After deploy

- Confirm `https://trainer.murtazaagha.com/` loads Explore.
- Confirm `/manifest.webmanifest`, `/sw.js`, the icons, and `https://trainer.murtazaagha.com/og-image.png` load from that origin.
- Install the PWA from the browser menu if you want offline practice after the first visit.
- Progress remains on that device and browser. Clearing site data clears it. Players can download a backup from Progress.
