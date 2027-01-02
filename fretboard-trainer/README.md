# Guitar Fretboard Trainer

Studio-direction redesign of the fretboard trainer. This is a static React + TypeScript + Vite app. It does not depend on Grok hosting.

## Run locally

```bash
cd fretboard-trainer
npm ci
npm run dev
```

```bash
npm test        # unit and component tests
npm run build   # type check and production build in dist/
npm run brand   # redraw the icons and share image (needs Chrome)
```

## What is included

- Explore, Train, Practice, Tuner, Scales, Chords, Circle, Tabs, Progress, and Metronome
- Name the note and Find the fret with the original scoring rules, plus Intervals and Play it, which listens through the microphone
- Weak-spot drills, automatic advance, and a half-step-down option for Explore and Train
- Nine practice lessons, including power chord roots, bend targets, triads, and a timed 20-minute routine
- A microphone tuner with 14 tunings, string locking, and exact reference tones
- Five pentatonic boxes in every key, a whole-neck view, interval labels, and original licks
- A searchable chord library, the circle of fifths, and progressions with original solos
- Strum patterns, seven original rock studies with tempo tracking, and study notes for Guns N' Roses and Pearl Jam songs
- In-tune Karplus-Strong playback and a lookahead metronome with subdivisions and a speed trainer
- Dark and light Studio themes and four text sizes
- Local progress, streaks, and preferences with backup and restore, and no account
- Sharing through the system share sheet, or by copying a link
- An installable, offline-capable PWA that asks before applying an update

## Code layout

- `src/views/` holds one component per screen. `src/App.tsx` holds navigation, settings, and persistence.
- `src/audio/` holds pitch detection, the tuner pipeline, the microphone, synthesis, and the metronome.
- `src/music/`, `src/practice/`, and `src/tabs/` hold theory and content.
- `src/storage/progress.ts` reads, migrates, and saves progress.
- `public/sw.js` and `src/pwa/updates.ts` handle offline use and updates.
- `build/` holds the service worker build step and the icon and share image generator.

Phase 1 audit and concepts remain in `AUDIT.md`, `RECOMMENDATION.md`, and `concepts/`.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md). Recommended host: Cloudflare Pages. Do not publish without approval.

## QA

See [QA.md](QA.md).
