# QA — Fretboard Trainer Phase 2

Tested against the production build served locally at `http://127.0.0.1:4173/`. Nothing was deployed, published, or changed on any host.

## Verified

### Musical accuracy
- Chrome checked all 96 positions, frets 0–15, against standard-tuning aria labels. All 96 matched.
- Unit tests cover the same 96 positions, enharmonic spelling, and equal temperament. High E fret 5 is 440 Hz.
- Sharps and flats toggles the visible labels and the accessible names. A string, fret 1 becomes `A#/Bb`.
- Keyboard Enter on D string, fret 5 in Explore announced `D string, fret 5: G`.

### Training
- A wrong Name the note answer on D string, fret 5 said: `Not quite. You picked C. The answer is G.`
- A correct answer advanced the score to `1/2` and named the position.
- Beginner limited the next question to Low E or A, frets 0–5.
- Find the fret asked for a named note on one string.
- All six practice lessons opened, including the alternate-picking diagram.

### Marker and inlay clearance
- Geometry tests keep every note marker clear of single and double inlays on horizontal and vertical necks.
- Desktop Explore: the smallest gap between a note circle and an inlay was 14.9 px.
- Desktop Train, D string fret 5: the question ring cleared the fret-5 inlay by 12.2 px. The inlay sits between the D and G strings.
- Landscape Train, same question: clearance was 3.5 px. The marker and inlay do not overlap.
- Mobile full-neck Train, same question: clearance was 6.2 px.
- Screenshots show the fret-5 and fret-12 inlays between strings, beside the markers.

### Layouts and theme
Production screenshots were captured at:
- 1440×900 desktop, Explore, Train, Practice, Progress, and the D-string fret-5 question
- 1024×768 tablet Train
- 820×1180 iPad portrait Train
- 390×844 mobile portrait Explore, Train, and Practice
- 844×390 mobile landscape Train and Practice
- Light theme on desktop Explore, desktop Train, and mobile Train

Each of those viewports fit without horizontal overflow. The question and answer buttons stayed on screen. Mobile portrait and iPad portrait use a vertical neck. Mobile landscape uses a horizontal neck. Light-theme fret numbers and string names stay readable on the cream background.

Mobile Practice shows every C from frets 0–12 above the tab bar. Mobile Train can open the full neck; the neck scrolls and keeps the marked fret in view.

### Persistence, metronome, PWA, build
- Quiz results wrote asked/right counts to `localStorage` and those counts were still present after reload.
- A fresh Progress screen shows 0% mastery and asks the player to answer a few questions before recommending weak spots.
- Metronome Play switched to Pause, and the expanded view showed tap tempo.
- `npm test` passed, 14 tests. `npm run build` succeeded.
- Preview returned the app, manifest, service worker, and icons.

## Not verified

- Safari, Firefox, and Edge. Only Chrome was available.
- Real iPhone, Android, or iPad hardware. Layouts were checked with Chrome viewport emulation.
- Audible metronome drift against a reference clock. Scheduling uses the Web Audio timeline; speaker timing was not measured.
- Note playback by ear. The quiz and Explore paths call the existing Karplus-Strong player; this environment has no audio output check.
- Haptic feedback. The code calls `navigator.vibrate` when enabled; this environment has no vibration hardware.
- Offline install after the first visit, beyond confirming that the service worker and manifest are served.
- Screen-reader output in VoiceOver, TalkBack, or NVDA. Labels and keyboard activation were checked in Chrome only.
- A full WCAG 2.2 AA audit with assistive technology.
- Cloudflare Pages or Vercel themselves. Deployment instructions are written; no deploy was run.
