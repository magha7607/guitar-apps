# Fret Path

A mobile-first guitar practice path: fretboard notes, technique with a metronome, and short Guns N' Roses and Pearl Jam excerpts. A separate Intermediate path covers intervals, the number system, triads, chord tones, pentatonic positions, modes, ear training, lead technique and phrasing with original exercises. The Practice tab adds weak-note review, skill drills, a tempo trainer and a scale explorer.

Progress is saved per signed-in viewer. Local development uses a simulated viewer and an on-disk PGlite database.

```bash
npm install
npm run dev
```

The dev server listens on port 43123.

## Tests

```bash
npm test          # unit tests, including the database migration on in-memory PGlite
npm run build
npm start         # in-memory database; restart before each e2e run
npm run test:e2e  # browser checks; set CHROME_PATH if Chrome is not at /usr/bin/google-chrome
```

`npm run icons` redraws the icons and the link preview image from `scripts/make-art.mjs`.

## Data

Migrations live in `migrations/` and run during `npm run build`. `002_extras.sql` adds two columns with defaults to `learner_progress`: `extras` (practice history, best tempos, best streak, placement) and `revision` (guards concurrent saves).
