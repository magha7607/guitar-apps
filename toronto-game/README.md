# Toronto Dreams

A kid-friendly 3D city adventure in a stylised Toronto. Walk, ride a scooter or car, take the Lake Line, shop on a budget, film a viral clip, and solve a handful of missions on the way to a concert finale. There is no combat, no chat, and no data collection. Progress stays in the browser.

This is a static Vite + TypeScript + Three.js app. It is meant to be hosted later as a static site, the same way as the trainer and cook apps. Do not publish it without approval.

## Run locally

```bash
cd toronto-game
npm ci
npm run dev
```

```bash
npm test
npm run build
```

The production files land in `dist/`. Base path is `/`, so the build can sit at the root of a subdomain such as a future `*.murtazaagha.com` host.

## Controls

- **WASD** or arrow keys: move
- **Mouse**: look, after you click the city
- **Shift**: run
- **E**: talk, shop, ride, or Lake Line travel
- **R**: film at a gold photo ring
- **Esc**: pause

## Missions

1. **Concert budget** — Buy a top, bottoms, and shoes at Sparkle Galleria for $72 or less, with at least one Starlight piece. Sale prices need a little math.
2. **Viral video** — Film Sky Needle, Spark Square, then the west pier, facing each landmark.
3. **Showtime route** — Deliver VIP bags in showtime order: Ridge Hill, Whitby, then Lakeside Arena.
4. **Backstage beats** — Find three clue posters and solve members × harbour lights + encore song.
5. **Lantern Grove** — Repeat the light pattern at the Ridge Hill stage.
6. **Starlight Social** — Enter Lakeside Arena in the concert outfit with 100 followers.

Stand-in names are used for landmarks and the headline act. Richmond Hill appears as Ridge Hill. Lake Line is the fast-travel train.

## Data

Wallet, followers, mission progress, outfit colours, and position live in `localStorage` under `toronto-dreams-v1`.
