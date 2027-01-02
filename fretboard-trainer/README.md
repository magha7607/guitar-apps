# Guitar Fretboard Trainer

Studio-direction redesign of the fretboard trainer. This is a static React + TypeScript + Vite app. It does not depend on Grok hosting.

## Run locally

```bash
cd fretboard-trainer
npm ci
npm run dev
```

## What is included

- Explore, Train, Practice, Tuner, Scales, Chords, Circle, Tabs, and Progress
- Name the note and Find the fret, with the original scoring rules
- The six practice lessons and their teaching copy
- Karplus-Strong note playback and a lookahead metronome
- Dark and light Studio themes
- Local progress, streaks, and preferences, with no account
- Installable PWA shell

Phase 1 audit and concepts remain in `AUDIT.md`, `RECOMMENDATION.md`, and `concepts/`.

## Deploy

See [DEPLOYMENT.md](DEPLOYMENT.md). Recommended host: Cloudflare Pages. Do not publish without approval.

## QA

See [QA.md](QA.md).
