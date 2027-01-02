# Toronto Dreams

A kid-friendly 3D city adventure on a stylised map of real Toronto, built for iPhone and iPad Safari first and also playable with a keyboard and mouse. Shop on a budget, film videos, fix a TV show, solve puzzles, and play your way onto the stage. There is no combat, no chat, and no data collection. Progress stays in the browser.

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

After the finale there are encores, remix puzzles, the Grand City Tour race, and badges to collect.

## World

The streets, building heights, parks, and shoreline come from real map data, scaled to about one fifth and simplified for play.

- **Downtown Toronto** runs from Yonge and Dundas to Harbourfront. A subway hop links the square with Union Station.
- **Richmond Hill** covers the old village around Yonge Street, Town Park, and the station.
- **Whitby** covers the Four Corners and Port Whitby, with part of the stretch between them shortened.

Take the Lake Line train or a highway ramp to travel between them. The trip follows the real rail lines or the 401, 404, and Don Valley Parkway on a regional map.

Streets and neighbourhoods keep their real names. Businesses, venues, and the headline act use stand-in names:

| In the game | Inspired by |
| --- | --- |
| Sky Needle | CN Tower |
| Spark Square | Sankofa Square (formerly Yonge-Dundas Square) |
| Sparkle Galleria | Eaton Centre |
| Lakeside Arena | Scotiabank Arena |
| Maple Dome | Rogers Centre |
| Channel Maple Studios | CBC Broadcast Centre |
| Lake Line | GO Transit |

## Code

- `src/core/` holds the rules, puzzles, map, and saves, with no rendering. Tests are in `tests/`.
- `src/render/` builds the city, characters, and concert from code.
- `src/ui/` and `src/game.ts` connect them to the screen.
- `scripts/map/` builds the map data offline (see below).
- `scripts/make-art.mjs` redraws the icons and link preview card (`CHROME=/path/to/chrome npm run art`).

## Data

Three save slots live in `localStorage` as `toronto-dreams-save-1` to `-3`, and settings in `toronto-dreams-settings`. A save from the first release (`toronto-dreams-v1`) is imported once and left in place. The Share button shares or copies only the game's public link.

## Map data

`public/map-data.json` holds the whole map. It is bundled into the game and also served as a file, and the game never contacts a map provider. Each town is built in 3D the first time it is visited. Buildings are grouped into chunks that get detail up close and a single plain mesh farther away. Trees, houses, and lamps are instanced.

To rebuild it, download the sources into `.map-cache/` and run the builder:

```bash
node scripts/map/fetch.mjs                    # OpenStreetMap, through Overpass
node scripts/map/massing.mjs <unzipped dir>   # City of Toronto 3D Massing 2025; the URL is in the script
python3 scripts/map/overture.py               # Overture buildings; needs `pip install duckdb`
node scripts/map/build.mjs
npm test
```

`scripts/map/config.mjs` sets the areas and scale. `scripts/map/layout.mjs` places landmarks, mission spots, and races. The only names taken from the sources are street names that pass the filter in `scripts/map/extract.mjs`.

### Credits and license

`public/map-data.json` is a derivative database available under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It was simplified, rotated, scaled, and edited for gameplay.

- Contains information from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, which is made available here under the Open Database License (ODbL).
- Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Building shapes and heights come from the [City of Toronto 3D Massing](https://open.toronto.ca/dataset/3d-massing/) model (2025), provided for illustrative purposes only. The City of Toronto does not endorse this game.
- © OpenStreetMap contributors, [Overture Maps Foundation](https://docs.overturemaps.org/attribution/). Global ML Building Footprints. Licensed by Microsoft under the Open Database License.

The in-game notices are in `src/core/credits.ts`. The Credits screen links to these sources in a new tab. They are the only external links in the game.
