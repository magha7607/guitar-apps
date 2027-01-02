# Cook by Eight

A cooking planner for busy Toronto weeknights. It asks what you want to eat, fits meals into the time between getting home and dinner, builds a grocery list with search links for GTA stores, and writes calendar invites. Saved data stays on the device and there is no account. The only server code is a small stateless worker that builds calendar files for iPhones.

It is hosted on Cloudflare Pages at https://cook.murtazaagha.com. The owner deploys it; do not publish without approval.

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

The production files land in `dist/`. Base path is `/`. The build writes its asset list into `dist/sw.js` so the app works offline. The service worker is only registered in production builds. The build also writes `dist/_worker.js` and `dist/_routes.json`, so upload the whole `dist/` folder.

## What it does

- Plan the whole week or just today: cuisines, proteins, servings, cooking days, dislikes. A week plan starts today and covers the next seven days, not dates that have already passed
- Remember the last answers as defaults, with a one-tap "Build the plan now"
- Ask when you get home, when you can shop, and dinner time (default 8:00 PM)
- Show the time math, for example: home at 7:15, 10 minutes to settle, start cooking by 7:30 for a 30-minute meal
- Suggest batch cooking on a free evening when the next night is tight
- Swap, lock, or mark a meal cooked
- "Something quicker" for a shorter meal, and "Extra for lunch" to cook tomorrow's lunch too
- An easy vegetable side suggested for dishes that are light on vegetables, which can be added to the grocery list
- A weekly summary of meals cooked, average protein, and hands-on time
- Cook mode with per-step timers that keep running outside cook mode, a chime, scaled ingredients, and a screen wake lock
- Recipe search with cuisine, protein, and quick filters
- Grocery list as an aisle map or a plain list, with pantry chips, a store picker, and search links
- Favourite GTA stores, a default store used for each new plan, custom stores, and a Near me Maps search
- `.ics` files for Apple Calendar with a 10-minute reminder, plus Google Calendar template links
- Light and dark themes, text size, installable PWA

## Store search links

- Loblaws: `https://www.loblaws.ca/en/search?search-bar=ITEM`
- No Frills: `https://www.nofrills.ca/en/search?search-bar=ITEM`
- Real Canadian Superstore: `https://www.realcanadiansuperstore.ca/en/search?search-bar=ITEM`
- Fortinos: `https://www.fortinos.ca/en/search?search-bar=ITEM`
- Food Basics: `https://www.foodbasics.ca/search?filter=ITEM`
- Metro: `https://www.metro.ca/en/online-grocery/search?filter=ITEM`
- Sobeys: `https://www.sobeys.com/?query=ITEM&tab=products`
- FreshCo: `https://www.freshco.com/?query=ITEM&tab=products`
- Walmart: `https://www.walmart.ca/en/search?q=ITEM`
- Costco: `https://www.costco.ca/s?keyword=ITEM`
- Farm Boy: `https://www.farmboy.ca/?s=ITEM`
- T&T: `https://www.tntsupermarket.com/eng/search.html?query=ITEM`
- Iqbal Foods: `https://iqbalfoods.ca/shop?query=ITEM`

Longo's, Adonis, Nations Fresh Foods, and Btrust use a web search for the item and store name. Custom store links must be http or https.

## Calendar files

iOS Safari opens an `.ics` file in its Add to Calendar sheet when the file comes from a real URL as `text/calendar` with `Content-Disposition: inline` and the link has no `download` attribute.

`src/worker.ts` is bundled into `dist/_worker.js`, which Cloudflare Pages runs for both Wrangler and drag-and-drop uploads. `_routes.json` limits it to `/cal/*`. The link carries a compact copy of the plan (`src/lib/calendarLink.ts`); the worker rebuilds the events and stores nothing. `npm run dev` and `npm run preview` serve the same routes.

- iOS Safari: a plain link to `/cal/<name>.ics`. "Other ways to add" offers a subscription, sharing, and a download.
- Installed iOS app and other iOS browsers: "Open in Safari" uses the undocumented `x-safari-https://` scheme (iOS 17+) to open `/cal/open` in Safari, so the app itself never navigates away. Fallbacks are copying the link, a `webcal://` subscription, Google Calendar, and sharing the file.
- If `/cal/ping` does not answer (offline or a static-only host), Safari gets a normal download and the installed app offers sharing and Google Calendar links.
- Everywhere else: a normal file download built in the browser.

## Proteins and variety

The library has original recipes across Pakistani/Desi, Indian, Italian, Mexican, Middle Eastern, East Asian, Mediterranean, American, and Canadian comfort cooking. Vegetarian means paneer, eggs, lentils, beans, and vegetables. Tofu is its own choice. Beef stays mince or burgers. Chicken and seafood are in the library and stay off until selected. A week plan uses only the selected proteins and never relaxes dislikes. It balances proteins across the week, avoids repeating a dish when it can, and steers away from recipes in recent plans. When nothing fits an evening, it first uses the 10-minute settling buffer, then picks one of the quickest options. Dinner moves later only when the meal takes longer than the whole time between getting home and dinner.

Nutrition figures are estimates calculated from each recipe's ingredients. Every dinner has at least 450 kcal and 22 g protein per serving. `tests/recipes.test.ts` and `tests/diet.test.ts` check times, nutrition ranges, and protein tags.

## Data

Preferences, the current plan, grocery checks, stores, theme, and text size live in `localStorage` under `cook-by-eight-v1`. Older saves are migrated on load by `src/lib/storage.ts`. If an ingredient is renamed, add the old grocery key to `RENAMED` in `src/lib/grocery.ts` so pantry choices carry over. Recipe ids and the side ids in `src/data/sides.ts` must stay stable. Cook mode progress lives separately under `cook-by-eight-cooking` and expires after six hours.
