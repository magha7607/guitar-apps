# Cook by Eight

A static cooking planner for busy Toronto weeknights. It asks what you want to eat, fits meals into the time between getting home and dinner, builds a grocery list for GTA grocers, and writes calendar invites. Everything stays on the device. There is no account and no server.

This app is meant to be hosted later as a static site (for example on Cloudflare Pages). Do not publish it without approval.

## Who it is for

Murtaza, cooking around long office days. The usual proteins are vegetarian, tofu, and beef mince or burgers. Chicken and seafood can be turned on for a week, a day, or a single swap. Servings are easy to change for the weeks his daughter is home.

## Run locally

```bash
cd cooking-planner
npm ci
npm run dev
```

```bash
npm test
npm run build
```

The production files land in `dist/`. Base path is `/`.

## What it does

- Plan the whole week or just today: cuisines, proteins, servings, cooking days, dislikes. A week plan starts today and covers the next seven days, not dates that have already passed
- Remember the last answers as defaults
- Ask when you get home, when you can shop, and dinner time (default 8:00 PM)
- Show the time math, for example: home at 7:15, 10 minutes to settle, start cooking by 7:30 for a 30-minute meal
- Suggest batch cooking on a free evening when the next night is tight
- Swap, lock, or mark a meal cooked
- Grocery list as an aisle map or a plain list, with pantry chips, a store picker, and search links
- Favourite GTA stores, a default store, custom stores, and a Near me Maps search
- `.ics` files for Apple Calendar, plus Google Calendar template links
- Light and dark themes, text size, installable PWA that works offline after the first visit
- "Quicker" swaps a meal for a faster one; "Extra for lunch" adds a portion to the recipe and the grocery list
- Easy add-on suggestions for dishes light on vegetables, protein, or carbs, a week summary, and a reminder to thaw tomorrow's meat or fish
- Add any recipe to a night from its page; undo for swaps, replans, and clearing
- Cook mode with per-step timers that keep running between steps and survive the phone sleeping
- Share a recipe or the week's menu (native share sheet, or copy link)

## Store search links

Templates live in `src/lib/stores.ts`.

| Store | Search link |
| --- | --- |
| Loblaws | `https://www.loblaws.ca/en/search?search-bar=ITEM` |
| No Frills | `https://www.nofrills.ca/en/search?search-bar=ITEM` |
| Real Canadian Superstore | `https://www.realcanadiansuperstore.ca/en/search?search-bar=ITEM` |
| Fortinos | `https://www.fortinos.ca/en/search?search-bar=ITEM` |
| Food Basics | `https://www.foodbasics.ca/search?filter=ITEM` |
| Metro | `https://www.metro.ca/en/online-grocery/search?filter=ITEM` |
| Sobeys | `https://www.sobeys.com/?query=ITEM&tab=products` |
| FreshCo | `https://www.freshco.com/?query=ITEM&tab=products` |
| Walmart | `https://www.walmart.ca/en/search?q=ITEM` |
| Costco | `https://www.costco.ca/s?keyword=ITEM` |
| Longo's | Google search (no useful product search on the store site) |
| Farm Boy | `https://www.farmboy.ca/search/ITEM/?search_type=farmboy_products` |
| T&T | `https://www.tntsupermarket.com/eng/search.html?query=ITEM` |
| Adonis | Google search (no useful product search on the store site) |
| Nations Fresh Foods | Google search (no useful product search on the store site) |
| Iqbal Foods | `https://iqbalfoods.ca/shop?query=ITEM` |
| Btrust | Google search (no useful product search on the store site) |

## Sharing and link previews

Shared links carry their content in the URL, so they open on any device:

- `/?recipe=masoor-daal&servings=2` opens a recipe.
- `/?menu=20270104~0.masoor-daal~1.masoor-daal.l` opens a read-only menu the recipient can adopt. Each entry is a day offset and a recipe id; `.l` marks leftovers.

Keep recipe ids stable, because saved plans and shared links both use them.

Open Graph and Twitter tags are in `index.html` and point at `https://cook.murtazaagha.com`. The card image and icons are drawn by `scripts/make-brand-assets.mjs` and committed in `public/`.

## Calendar on iPhone

iOS Safari gets a plain `.ics` download link. The installed home screen app and other iOS browsers get a sheet with options to share or save the file, open it, or use Google Calendar. Other browsers download the file directly.

## Proteins and variety

The library has original recipes across Pakistani/Desi, Indian, Italian, Mexican, Middle Eastern, East Asian, Mediterranean, American, and Canadian comfort cooking. Vegetarian means paneer, eggs, lentils, beans, and vegetables. Tofu is its own choice. Beef stays mince or burgers. Chicken and seafood are in the library and stay off until selected. A week plan uses only the selected proteins, never includes a disliked ingredient, avoids repeats (including dishes cooked in the last two weeks), and rotates proteins when it can. Beef is held to about two nights when other proteins are chosen.

Calories and protein are estimates computed from the ingredient table in `src/data/nutrition.ts`. `tests/recipes.test.ts` fails if a recipe drifts from that table or breaks the diet rules.

## Data

Preferences, the current plan, grocery checks, stores, theme, and text size live in `localStorage` under `cook-by-eight-v1`. Older saves are migrated on load to version 2, and one untouched copy is kept under `cook-by-eight-v1-backup`.

The Outfit font is bundled under the SIL Open Font License (`src/fonts/OFL.txt`).
