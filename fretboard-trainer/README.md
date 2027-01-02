# Guitar Fretboard Trainer

Studio-direction redesign of the fretboard trainer. This is a static React + TypeScript + Vite app. It does not depend on Grok hosting.

## Run locally

```bash
cd fretboard-trainer
npm ci
npm run dev
```

Run `npm test` for the test suite and `npm run build` for a production build. The service worker is only active in production builds (`npm run preview`).

## What is included

- Explore, Train, Practice, Tuner, Scales, Chords, Circle, Tabs, and Progress
- Name the note and Find the fret, with the original scoring rules, weak-spot drills, and auto-advance
- Twelve original rock drills in Guns N' Roses and Pearl Jam styles, with playback and a tempo ladder
- The six practice lessons and their teaching copy, under Practice → Fundamentals
- A microphone tuner with 14 tunings
- Karplus-Strong note playback and a lookahead metronome with a speed trainer
- Dark and light Studio themes
- Local progress, streaks, and preferences, with no account, plus backup and restore
- Installable PWA that works offline

## Layout

- `src/views/`: one component per screen
- `src/app/`: hash routing and shared hooks
- `src/audio/`: pitch detection, tuner tracking, microphone, synth, metronome, sequencer
- `src/music/`, `src/practice/`, `src/tabs/`: theory and teaching content
- `src/storage/`: saved progress and migration
- `sw/sw.js`, `src/pwa/`: service worker template and update flow

Drills live in `src/practice/drills.ts` in a compact text notation described at the top of that file.

Phase 1 audit and concepts remain in `AUDIT.md`, `RECOMMENDATION.md`, and `concepts/`.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md). Recommended host: Cloudflare Pages. Do not publish without approval.

## QA

See [QA.md](QA.md).
