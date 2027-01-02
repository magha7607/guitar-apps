# Cook by Eight

A static cooking planner for busy Toronto weeknights. It asks what you want to eat, fits meals into the time between getting home and dinner, builds a grocery list for Loblaws or Food Basics, and writes calendar invites. Everything stays on the device. There is no account and no server.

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
- Light and dark themes, text size, installable PWA

## Store search links

- Loblaws: `https://www.loblaws.ca/en/search?search-bar=ITEM`  
  (`https://www.loblaws.ca/search?search-bar=ITEM` redirects here.)
- Food Basics: `https://www.foodbasics.ca/search?filter=ITEM`

## Proteins and variety

The library has original recipes across Pakistani/Desi, Indian, Italian, Mexican, Middle Eastern, East Asian, Mediterranean, American, and Canadian comfort cooking. Vegetarian means paneer, eggs, lentils, beans, and vegetables. Tofu is its own choice. Beef stays mince or burgers. Chicken and seafood are in the library and stay off until selected. A week plan does not repeat a cooked dish, uses only the selected proteins, and rotates those proteins when it can.

## Data

Preferences, the current plan, grocery checks, stores, theme, and text size live in `localStorage` under `cook-by-eight-v1`. Older saves are migrated on load.
