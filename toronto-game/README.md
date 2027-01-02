# Toronto Dreams

A kid-friendly 3D city adventure in a stylised Toronto, built for iPhone and iPad Safari first and also playable with a keyboard and mouse. Shop on a budget, film videos, fix a TV show, solve puzzles, and play your way onto the stage. There is no combat, no chat, and no data collection. Progress stays in the browser.

This is a static Vite + TypeScript + Three.js app. Do not publish it without approval.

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

The production files land in `dist/`. Base path is `/`, for hosting at the root of `torontodreams.murtazaagha.com`.

## Controls

- **Touch:** left thumb moves (push fully to run), drag on the right to look, pinch to zoom, and tap the big buttons to interact, ride, or jump. A left-handed layout is in Settings.
- **Keyboard:** WASD to move, Shift to run, ← → or drag to look, Space to jump, E to interact, F to ride, G to emote, J for the phone, M for the map, Esc to pause. In the concert, use D F J K.

Layouts target iPhone landscape and both iPad orientations. iPhone portrait also works.

## Missions

Each new game rolls a seed, and players choose Relaxed, Classic, or Expert.

1. **Concert Budget** builds an outfit within budget and works out the sale prices.
2. **Viral Video** asks for riddle-described shots in the right order.
3. **Showtime Route** delivers VIP bags in timetable order around the region.
4. **Lights, Camera, Maple!** fixes a TV schedule and edits an episode of *Rooftop Rangers*.
5. **Backstage Code** collects three clues and solves a multi-step sum.
6. **Lantern Grove** repeats light patterns, sometimes backwards.
7. **Rising Star** earns followers through gigs.
8. **Starlight Social** is a rhythm game on stage.

After the finale there are encores, remix puzzles, the 401 Grand Tour race, and badges to collect.

Stand-in names are used for landmarks and the headline act. Richmond Hill appears as Ridge Hill.

## Code

- `src/core/` holds the rules, puzzles, map, and saves, with no rendering. Tests are in `tests/`.
- `src/render/` builds the city, characters, and concert from code.
- `src/ui/` and `src/game.ts` connect them to the screen.
- `scripts/make-art.mjs` redraws the icons and link preview card (`CHROME=/path/to/chrome npm run art`).

## Data

Three save slots live in `localStorage` as `toronto-dreams-save-1` to `-3`, and settings in `toronto-dreams-settings`. A save from the first release (`toronto-dreams-v1`) is imported once and left in place. The Share button shares or copies only the game's public link.
