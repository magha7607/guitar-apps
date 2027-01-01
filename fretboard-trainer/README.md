# Guitar Fretboard Trainer

Phase 1 of the redesign: audit the current app and compare three visual directions. The full rebuild waits until a direction is chosen.

## Current app

- Live: https://guitar-fretboard-trainer-uirg.pages.grok.bot/
- Archived source: [`current/trainer.canvas.tsx`](current/trainer.canvas.tsx)
- Audit: [`AUDIT.md`](AUDIT.md)

## Concepts

Open [`concepts/index.html`](concepts/index.html) locally:

```bash
cd fretboard-trainer/concepts
python3 -m http.server 8765
```

Then visit `http://127.0.0.1:8765/`.

| Concept | Folder | Desktop | Mobile |
| --- | --- | --- | --- |
| A · The Studio | `concepts/a-studio/` | `concepts/screenshots/a-studio-desktop.png` | `concepts/screenshots/a-studio-mobile.png` |
| B · The Modern Musician | `concepts/b-modern/` | `concepts/screenshots/b-modern-desktop.png` | `concepts/screenshots/b-modern-mobile.png` |
| C · The Performance Lab | `concepts/c-lab/` | `concepts/screenshots/c-lab-desktop.png` | `concepts/screenshots/c-lab-mobile.png` |

Each concept is a real training screen: interactive SVG fretboard, Name the note controls, and a compact metronome. These are mockups, not the finished app.

Recommendation: [`RECOMMENDATION.md`](RECOMMENDATION.md) — Concept A, The Studio.

## Out of scope for this phase

- Full redesign and feature rebuild
- Deploy, publish, or hosting changes
- Anything under `fret-path/`

Later hosting target: static files on Cloudflare Pages or Vercel. No Grok hosting dependency.
