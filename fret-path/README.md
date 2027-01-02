# Fret Path

A mobile-first guitar practice path: fretboard notes, technique with a metronome, and short Guns N' Roses and Pearl Jam excerpts.

Progress is saved per signed-in viewer. Local development uses a simulated viewer and an on-disk PGlite database.

```bash
npm install
npm run icons
npm run dev
```

The dev server listens on port 43123.

## What's inside

- **Main path**: fretboard notes, core technique and short riffs, unlocked in order.
- **Skills**: intermediate lessons on intervals, harmony, triads, lead technique, rhythm, ear training and phrasing. All are open from the start.
- **Practice**: weak-note review, custom fretboard drills, ear training, a fretboard map and a tempo-building metronome.

Lesson content lives in `src/lib/curriculum.ts` and `src/lib/skills.ts`. Keep existing lesson ids stable, because saved progress refers to them.

## Tests

```bash
npm test          # unit tests, using an in-memory database
npm run typecheck
npm run build
```

`npm run verify:ui` drives the app in Chrome against a local server on port 43123. It writes progress, so run it against `npm start` without `DATABASE_URL`, which uses a throwaway in-memory database. Set `CHROME_PATH` if Chrome is installed elsewhere.
