# QA — Fretboard Trainer

## Tuner, updates, practice tools, sharing, and mobile layout

Tested against the production build on a local server that mimics Cloudflare Pages. Nothing was deployed.

### Verified
- `npm test` passed, 129 tests in 15 files. `npm run build` succeeded.
- Synthesized guitar plucks with harmonics, noise, hum, string stiffness, and decay track every string in standard and half-step-down tuning. High B and E hold steady with bright, weak-fundamental, and quiet signals.
- A fake microphone in Chrome read E4 in tune, B3 at −15 cents, and Eb4 and Eb2 in half-step-down tuning.
- Service worker in Chrome: the new worker replaced the live `fretboard-studio-v12` worker and kept progress. The app reloaded offline and opened a lazy-loaded screen. Two later updates waited for the prompt and applied on request. A fresh install showed no prompt.
- An end-to-end pass at 390×844 covered every screen in Chromium and WebKit, including sharing, cancelling the share sheet, copying the link, backup and restore, and settings that survive a reload.
- axe-core found no WCAG 2.2 A or AA violations across 30 screen states at 390×844 in both themes and at 1366×800 in light.
- No horizontal overflow at 390×844 (default and extra-large text), 320×640, 844×390, or 1366×800. Controls at 390×844 are at least 44px, apart from individual fret cells.
- Safe-area insets were simulated with the `--safe-*` variables.

### Not verified
- A real iPhone, a real guitar, or an installed home-screen app.
- Firefox, screen readers, and vibration.
- Link previews on the live domain.

## Tuner hold and high strings, plus Pentatonic Scales

Tested against the production build at `http://127.0.0.1:4173/`. Nothing was deployed.

### Verified
- High E at 329.6 Hz showed E4, In tune, and the E4 string. After the injected level dropped, the reading stayed on E4 and In tune.
- B3 at 246.9 Hz showed B3 in tune. A fretted E5 at 659.3 Hz showed E5.
- Scales is in the scrolling nav. A minor position 1 shows roots in gold, other notes in teal, and finger numbers. Major pentatonic, blues, E minor, and G major switch the board.
- Chrome layouts checked: 1440×900, 390×844 light, and 844×390. The nine nav labels fit without page overflow.
- `npm test` passed, 47 tests. The build wrote `_headers` with `Permissions-Policy: microphone=(self)` and no source maps. The service worker cache is `fretboard-studio-v11`.

### Not verified
- A real iPhone microphone or Safari permission prompt.
- Audible scale playback.
- The live HTTPS site. Nothing was deployed.

## Tuner

Tested against the production build at `http://127.0.0.1:4173/`. Nothing was deployed.

### Navigation
Tuner is its own destination in the scrolling nav, between Practice and Chords. The header is already crowded with sound, tempo, and theme, and portrait uses the bottom bar rather than the header links. A nav destination keeps the tuner reachable in portrait, landscape, and desktop.

### Verified
- Idle screen shows Start tuner, the six standard strings with note, octave, and Hz, grouped tunings (Standard and lowered, Drop, Open), and A4 at 440.
- The picker includes Standard, Half step down, Full step down / D standard, Half step up, C standard, Drop D, Double drop D, Drop C, Drop B, Open D, Open G, Open E, Open C, and DADGAD.
- A fake media stream playing 82.4 Hz showed E2, +0 to +2 cents, a teal in-tune needle, and the E2 string highlighted.
- The same stream shifted to 87.3 Hz showed Tune down, with the needle at the sharp end of the strip.
- A 110 Hz stream showed A2 in tune. A 104 Hz stream showed Tune up.
- Drop B detected B1 from a 61.7 Hz stream. C standard detected C2 from a 65.4 Hz stream. Open G string targets showed D2 G2 D3 G3 B3 D4.
- Tunings persist in localStorage. The production `_headers` file includes `Permissions-Policy: microphone=(self)`.
- Chrome layouts checked: 1440×900, 390×844 light, and 844×390. Landscape shows Progress and the Auto theme button.
- `npm test` passed, 34 tests, including the note frequency of every string in every tuning. The build wrote `_headers` and no source maps. The service worker cache is `fretboard-studio-v10`.

### Not verified
- A real iPhone microphone, Safari permission prompts, or an installed PWA.
- Audible reference tones and whether speaker bleed moves the needle.
- The live HTTPS site. Nothing was deployed.

## Circle of Fifths

Tested against the production build at `http://127.0.0.1:4173/`. Nothing was deployed.

### Navigation
The bottom bar already had Explore, Train, Practice, Chords, Tabs, and Progress. Circle was added as its own destination, and the mobile tab bar and the landscape header scroll horizontally so every label stays full size. The current destination scrolls into view.

### Verified
- The SVG circle shows 12 major keys outside and relative minors inside. G shows 1 sharp, F#, relative minor Em, neighbors C and D, and diatonic chords I G through vii° F#dim. Each chord has a Diagram link. Bm opened the Bm diagram in Chords.
- Progressions include Pop, Folk, Sensitive, Jazz turnaround, 12-bar blues, 50s doo-wop, Minor rock, and Andalusian. Pop defaults to G: G D Em C, with the Campfire strum. Changing the key to C rewrote the chords to C G Am F.
- Play with metronome kept G highlighted across the first bar.
- Each progression has an original 4-bar solo, tab, note names, a scale box, and Play solo.
- Chrome layouts checked: 1440×900 dark and light, 390×844, and 844×390. Wheel labels did not overlap. The page did not overflow horizontally.
- `npm test` passed, 26 tests. `npm run build` wrote `_headers` and no source maps. The service worker cache is `fretboard-studio-v9`.
- Explore, Train, Practice, Chords, Tabs, and Progress still open.

### Not verified
- Audible chord and solo timing by ear.
- Safari, Firefox, real phones, and screen readers.

## Filter sheet Apply

- Explore and Train are the only sections with a Filters sheet. Practice, Chords, Tabs, and Progress have none.
- On mobile portrait and landscape, the sheet ends with a full-width Apply button. Chip changes apply immediately. Apply closes the sheet and returns to the fretboard.
- The chip list scrolls inside the sheet. Apply stays above the bottom tab bar.
- Desktop Explore still shows the filter chips inline. Desktop Train still opens Strings and frets inline, without the mobile sheet.

## Chords and Tabs

Tested against the production build at `http://127.0.0.1:4173/`. Nothing was deployed.

### Verified
- Navigation includes Explore, Train, Practice, Chords, Tabs, and Progress on desktop and in the mobile tab bar.
- Chords shows diagrams with fingers 1–4 and T, muted and open strings, barres, and a starting fret. Filtering by type keeps the detail panel on a chord in that filter.
- Selecting a chord highlights its fretted and open strings on the existing fretboard. Strum uses the Karplus-Strong player.
- The campfire pattern is notated `D · D · U U D U` with counts `1 & 2 & 3 & 4 &`. Play with metronome starts the clock, highlights a slot, and sets the meter to match the pattern.
- Campfire songs show chords over public-domain lyrics and a six-line intro tab. Pearl Jam and Guns N' Roses lists show study notes and Songsterr / Ultimate Guitar search links, with no lyric sheet or tab block.
- Chrome layouts checked: 1440×900, 390×844, 844×390, and light theme. Those views had no horizontal overflow.
- `npm test` passed, 20 tests. `npm run build` wrote `_headers` and no source maps. The service worker cache is `fretboard-studio-v6`.
- Explore, Train, Practice, and Progress still open.

### Not verified
- Audible strum timing and metronome click by ear.
- Songsterr and Ultimate Guitar pages themselves. Only the search URLs were checked.
- Safari, Firefox, real phones, and screen readers.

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
