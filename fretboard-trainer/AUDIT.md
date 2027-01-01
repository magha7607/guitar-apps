# Current Guitar Fretboard Trainer — audit

Live app: https://guitar-fretboard-trainer-uirg.pages.grok.bot/  
Source archived at `current/trainer.canvas.tsx`.  
This audit covers the Grok canvas page as it exists today. Phase 1 does not change that app.

## What exists

The app is a single long page with three stacked regions: fretboard trainer, practice exercises, and metronome. There is no routing, no local persistence, and no installable shell. Hosting is a Grok canvas page inside a sandboxed iframe, with Grok chrome around it (Download PDF, Copy link, Try Grok Bot).

### Musical model

- Standard tuning, strings ordered low E to high E.
- Open MIDI notes: 40, 45, 50, 55, 59, 64.
- Frets 0 through 15: 96 positions.
- Pitch class is `(openMidi + fret) % 12`.
- Naturals use letter names. Accidentals default to sharps. “Show flats too” renders `C#/Db` style pairs, not a flats-only spelling.
- Frequency is equal temperament from A4 = 440 Hz.
- Verified mapping examples: D string fret 5 = G; A string C = frets 3 and 15; E minor pentatonic box 1 at fret 12 is E G A B D.

### Trainer modes

**Explore**
- Show all notes, natural notes only, or hide notes.
- Tap a fret to select it, label it, and play it.
- Optional flats toggle.

**Name the note**
- Random string and fret from the enabled set, avoiding an immediate repeat when possible.
- Prompt names the string and fret. The target is marked `?`.
- Twelve pitch-class buttons. One attempt, then feedback, then Next or Skip.
- Score, streak, and best streak for the current visit only.

**Find the fret**
- Prompt asks for a note on a named string.
- Only taps on that string count. Any fret on that string with the same pitch class is correct, so A string C at fret 3 or 15 both count.
- After an answer, every matching fret on that string is revealed.

Shared quiz filters:
- Per-string toggles. At least one string must stay on.
- Presets: Low E and A only, or all strings.
- Fret ranges: 0–5, 5–12, 7–12, 0–12, 12–15, 0–15.
- Out-of-range frets are dimmed. Score reset.

### Practice exercises

These are guided diagrams, not scored drills. Marked notes play on tap.

1. Find every occurrence of a chosen note, frets 0–12, with a per-string list.
2. Octave shapes: two strings over, two frets up from low E or A; three frets up from D or G.
3. Chromatic 1-2-3-4 on the low E string, positions 1–9, with finger numbers and down/up picking.
4. E minor pentatonic box 1 at frets 12–15, plus the same shape open.
5. Alternate picking: eight open low E notes, down/up, counted 1 and 2 and…
6. A 20-minute routine: 5 min notes, 3 min chromatic, 4 min technique/scales, 8 min Guns N’ Roses or Pearl Jam.

The written teaching copy is specific and worth keeping: octave rule across the G–B major third, pentatonic roots, picking advice, and the daily routine.

### Audio and metronome

- One shared `AudioContext`.
- Note playback is Karplus-Strong synthesis, about 1.6 seconds, with a short fade. It is a plucked-string model, not a sample library.
- A Note sounds toggle mutes playback.
- Metronome: 40–200 BPM, default 70, ±1 / ±5, slider, start/stop.
- Fixed 4/4. Beat 1 is a higher square-wave click.
- Scheduling uses Web Audio lookahead (25 ms timer, ~120 ms horizon). Visual beats are delayed with `setTimeout` to the scheduled audio time. That is the right architecture, even though the wooden needle animation is only loosely tied to it.

### Interaction and access

- Fret cells are clickable and keyboard-activatable with Enter or Space.
- Most controls meet a 44 px target. Reset, Skip, and metronome Start are shorter.
- The main neck is SVG, not a flat image.
- Exercise mini-necks are horizontal; the trainer neck is vertical.

## UX problems

These are the issues the redesign has to solve.

1. **Desktop wastes the width.** Content sits in a ~700 px column. At 1440 px, most of the screen is empty, and the neck is only ~520 px wide.
2. **The trainer neck is taller than the viewport.** Frets 0–15 in a vertical column run about 930 px. The whole neck is never visible at once on a laptop or in phone landscape.
3. **Quiz layout splits the task.** On desktop, the prompt sits above the neck and the answer buttons sit ~900 px below it. On mobile, quiz configuration fills the first screen; the prompt, neck, and answers each require more scrolling. A person holding a guitar cannot see the question, the marked fret, and the answers together.
4. **Find the fret feedback is off-screen.** After a tap, the explanation appears below the full neck.
5. **Light-theme labels fail.** String names and fret numbers on the main neck use theme text colors that disappear against the light page. Dark theme shows them. The caption still says the fret numbers are on the left.
6. **The page is a document, not an instrument.** Trainer, six exercises, and metronome are one ~6,000 px scroll. There is no persistent nav, no compact metronome during a drill, and no way to resume.
7. **Landscape is unusable.** At 844×390 the first screen is title and mode buttons. The neck and answers are far below.
8. **Scores die with the visit.** The page itself says so. There is no history, heatmap, or daily goal.
9. **Metronome is buried and thin.** No tap tempo, volume, time signatures, pause, or persistent player. Beat 1 accent exists; the rest of a first-class metronome does not.
10. **Explore does not light every occurrence of a note.** That behavior exists only in the “Find every C” exercise, and only through fret 12.
11. **Grok hosting chrome** frames the trainer as a shared canvas page, not a standalone instrument app.

## What must be preserved

- All 96 positions, standard tuning, and the current pitch-class math.
- Enharmonic display behavior, including the dual sharp/flat labels, unless a later phase deliberately adds a flats-only spelling.
- Explore filters: all / natural / hidden, plus tap-to-hear.
- Name the note and Find the fret, including string filters, the two presets, the six fret ranges, skip, one-attempt scoring, streak, and best streak.
- Find the fret’s rule that any same-pitch fret on the named string is correct, and that other strings do not count.
- Karplus-Strong (or better) immediate playback, and the sound toggle.
- The six practice exercises and their teaching text, including the 20-minute routine.
- Octave-shape exception for shapes starting on D or G.
- Metronome range, accent on beat 1, and Web Audio lookahead scheduling.
- Keyboard access to frets and readable names for string/fret/note.

## Audio notes for the rebuild

Keep low-latency synthesis. Improve the guitar tone if possible, but do not drop playback. Keep one audio context for notes and clicks. Rebuild the metronome as a persistent player with tap tempo, volume, meter, and visuals locked to the audio clock. Scores and preferences should move to local storage.

## Hosting note

The current app depends on Grok canvas hosting. The redesign should be a static site for Cloudflare Pages or Vercel, with no Grok runtime. Do not change production hosting in this phase.
