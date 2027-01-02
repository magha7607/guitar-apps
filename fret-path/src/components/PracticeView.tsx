"use client";

import { useState } from "react";
import { Metronome } from "@/components/Metronome";
import type { Lesson } from "@/lib/exercises";
import { masteryOf, plural, type Mastery, type Progress } from "@/lib/progress";
import { drillSession, earSession, reviewSession, reviewSpots } from "@/lib/session";
import { STRING_LABELS, STRING_SHORT, midiAt, noteKey, noteLabel } from "@/lib/theory";

const RANGES: { label: string; range: [number, number] }[] = [
  { label: "0–5", range: [0, 5] },
  { label: "5–12", range: [5, 12] },
  { label: "0–12", range: [0, 12] },
  { label: "12–17", range: [12, 17] },
];

export function PracticeView({ progress, today, onOpen }: { progress: Progress; today: string; onOpen: (lesson: Lesson) => void }) {
  const weak = reviewSpots(progress.noteStats, today);
  const [strings, setStrings] = useState([0, 1, 2, 3, 4, 5]);
  const [rangeIndex, setRangeIndex] = useState(2);
  const [naturalsOnly, setNaturalsOnly] = useState(false);
  const [bpm, setBpm] = useState(80);
  const [fretMin, fretMax] = RANGES[rangeIndex].range;

  return (
    <section className="stack-lg" aria-labelledby="practice-title">
      <h1 id="practice-title">Practice</h1>

      <div className="card">
        <h2>Review weak notes</h2>
        {weak.length ? (
          <>
            <p>{plural(weak.length, "note")} {weak.length === 1 ? "is" : "are"} due. No hearts at stake here.</p>
            <ul className="chips" aria-label="Notes due">
              {weak.slice(0, 6).map((spot) => (
                <li key={noteKey(spot.string, spot.fret)}>
                  <strong>{noteLabel(midiAt(spot.string, spot.fret))}</strong> · {STRING_LABELS[spot.string]} string, {spot.fret === 0 ? "open" : `fret ${spot.fret}`}
                </li>
              ))}
              {weak.length > 6 && <li>+{weak.length - 6} more</li>}
            </ul>
          </>
        ) : (
          <p className="muted">Nothing is due. Notes you miss in lessons come back here, and each correct review pushes the next one further out.</p>
        )}
        <button className="primary" disabled={!weak.length} onClick={() => onOpen(reviewSession(progress.noteStats, today))}>
          Start review
        </button>
      </div>

      <div className="card">
        <h2>Fretboard drill</h2>
        <p className="muted small">Ten fresh questions on the part of the neck you choose.</p>
        <fieldset>
          <legend>Strings</legend>
          <div className="segmented six">
            {STRING_SHORT.map((label, string) => (
              <button
                key={string}
                aria-pressed={strings.includes(string)}
                aria-label={`${STRING_LABELS[string]} string`}
                onClick={() => setStrings(strings.includes(string) ? strings.filter((s) => s !== string) : [...strings, string])}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Frets</legend>
          <div className="segmented">
            {RANGES.map((item, i) => (
              <button key={item.label} aria-pressed={rangeIndex === i} onClick={() => setRangeIndex(i)}>
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={naturalsOnly} onChange={(event) => setNaturalsOnly(event.target.checked)} />
          <span>Natural notes only</span>
        </label>
        <button className="primary" disabled={!strings.length} onClick={() => onOpen(drillSession({ strings, fretMin, fretMax, naturalsOnly }))}>
          {strings.length ? "Start drill" : "Pick at least one string"}
        </button>
      </div>

      <div className="card">
        <h2>Ear training</h2>
        <p className="muted small">
          {progress.soundOn ? "Ten questions mixing intervals and chord qualities." : "Turn sound on in the You tab to train your ear."}
        </p>
        <button className="primary" disabled={!progress.soundOn} onClick={() => onOpen(earSession())}>
          Start ear training
        </button>
      </div>

      <MasteryMap progress={progress} />

      <div>
        <h2 className="section-title">Tempo builder</h2>
        <p className="muted small">A metronome for anything you're working on. Let it climb a little every few bars.</p>
        <Metronome bpm={bpm} onBpm={setBpm} soundOn={progress.soundOn} />
      </div>
    </section>
  );
}

const MASTERY: { id: Mastery; label: string; glyph: string }[] = [
  { id: "solid", label: "Solid", glyph: "✓" },
  { id: "learning", label: "Learning", glyph: "•" },
  { id: "weak", label: "Needs work", glyph: "!" },
  { id: "unseen", label: "Not tried", glyph: "" },
];

function MasteryMap({ progress }: { progress: Progress }) {
  const frets = Array.from({ length: 13 }, (_, i) => i);
  const totals: Record<Mastery, number> = { solid: 0, learning: 0, weak: 0, unseen: 0 };
  const rows = [5, 4, 3, 2, 1, 0].map((string) => {
    const cells = frets.map((fret) => masteryOf(progress.noteStats[noteKey(string, fret)]));
    cells.forEach((c) => totals[c]++);
    const solid = cells.filter((c) => c === "solid").length;
    const weak = cells.filter((c) => c === "weak").length;
    return { string, cells, summary: `${STRING_LABELS[string]} string: ${solid} solid, ${weak} need work` };
  });
  return (
    <div className="card">
      <h2>Fretboard map</h2>
      <p className="muted small">How well you know frets 0 to 12, laid out like tab.</p>
      <div className="map">
        {rows.map((row) => (
          <div className="map-row" key={row.string} role="img" aria-label={row.summary}>
            <b>{STRING_SHORT[row.string]}</b>
            {row.cells.map((cell, fret) => (
              <i key={fret} className={cell} title={`${STRING_LABELS[row.string]}, fret ${fret}: ${noteLabel(midiAt(row.string, fret))}`}>
                {MASTERY.find((m) => m.id === cell)?.glyph}
              </i>
            ))}
          </div>
        ))}
        <div className="map-row axis" aria-hidden="true">
          <b />
          {frets.map((fret) => (
            <i key={fret}>{[0, 3, 5, 7, 9, 12].includes(fret) ? fret : ""}</i>
          ))}
        </div>
      </div>
      <ul className="map-legend">
        {MASTERY.map((m) => (
          <li key={m.id}>
            <i className={m.id} aria-hidden="true">
              {m.glyph}
            </i>
            {m.label} ({totals[m.id]})
          </li>
        ))}
      </ul>
    </div>
  );
}
