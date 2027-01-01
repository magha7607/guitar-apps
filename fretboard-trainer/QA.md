# QA — Fretboard Trainer Phase 2

Tested against the production build served locally. Nothing was deployed.

## Verified

### Musical accuracy
- Unit tests cover all 96 positions, frets 0–15, standard tuning.
- Enharmonic labels: sharps, and dual spelling such as `C#/Db`.
- Equal temperament: high E fret 5 is 440 Hz.
- Find the fret accepts every same-pitch fret on the named string. A production check asked for C on the B string and accepted fret 1, then reported frets 1 and 13.

### Training
- Chrome: tapping D string fret 5 labels G.
- Enter on a focused fret activates it.
- A correct Name the note answer scores and explains the note.
- A wrong answer names the chosen note and the correct note.
- Beginner preset limited the next question to low E or A, frets 0–5.
- Find the fret prompt and scoring path work.
- Explore rendered all 96 note markers.

### Marker and inlay clearance
- Geometry tests check horizontal and vertical necks at phone, landscape, tablet, and desktop sizes.
- In Chrome, the D string fret 5 note marker cleared the fret 5 inlay by about 14.9 px.
- Explore screenshots show fret 5 and fret 12 inlays sitting between strings, beside the note markers.

### Layouts
Production screenshots were captured at:
- 1440×900 desktop
- 1024×768 tablet
- 820×1180 iPad portrait
- 390×844 mobile portrait
- 844×390 mobile landscape
- Light theme on desktop and mobile

Each of those viewports fit without horizontal overflow. Mobile Train keeps the question, focused neck, answers, and tab bar on one screen.

### Persistence, metronome, PWA, build
- Quiz results wrote to `localStorage` and were still there after reload.
- Metronome Play switched to Pause, and the expanded view showed tap tempo and 4/4.
- Production build succeeded. Preview returned the app, manifest, and service worker. The service worker registered.
- Practice lessons, including chromatic finger and picking labels, rendered.

## Not verified

- Safari, Firefox, and Edge. Only Chrome was available.
- Real iPhone, Android, or iPad hardware. Layouts were checked with Chrome viewport emulation.
- Audible metronome drift against a reference clock. Scheduling uses the Web Audio timeline; speaker timing was not measured.
- Haptic feedback. The code calls `navigator.vibrate` when enabled; this environment has no vibration hardware.
- Offline install after the first visit, beyond confirming that the service worker registered.
- Screen-reader output in VoiceOver, TalkBack, or NVDA. Labels and keyboard activation were checked in Chrome only.
