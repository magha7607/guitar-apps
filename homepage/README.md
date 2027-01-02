# murtazaagha.com homepage

Personal landing page for Murtaza Agha's projects. It's a static Vite site with no server, no trackers, and no third-party requests. The page is prerendered to HTML at build time, and all art is SVG drawn in code.

## Run it

```bash
cd homepage
npm ci
npm run dev      # local dev server
npm test
npm run build    # writes dist/
npm run preview  # serves dist/
```

## Add a project

Add an entry to `src/projects.js`. The card, its share button, and the ship-streak counter update on the next build. Set `isNew: true` for a "New" badge.

Each card's `art` is a key in `src/art/thumbs.js`. Draw a new 640x360 thumbnail there, or leave `art` out to get the default supply crate.

Then run `npm run og` to refresh the project count on the social card, and commit the updated `public/og-image.png`.

## Where things live

- `src/content.js`: page title, description, operator stats, Dad mode, squad, and about copy
- `src/render.js`: page markup and meta tags
- `src/art/scene.js`: the hero illustration
- `src/main.js`, `src/share.js`: intro, toggles, and sharing
- `scripts/make-images.mjs`: generates `og-image.png` (1200x630) and the icons

The intro plays once per browser session and can be skipped. It is off for visitors who prefer reduced motion, and anyone can turn motion off in the footer.

## Host on Cloudflare Pages

Do not deploy without approval.

1. Create a Pages project from this repository.
2. Root directory: `homepage`
3. Build command: `npm run build`
4. Output directory: `dist`
5. Node version: 22 or newer. No environment variables are needed.
6. Attach `murtazaagha.com` as the custom domain.

The build uses base path `/`. `public/_headers` sets caching and security headers, and `404.html` is the not-found page.
