import { useRef, useState } from "react";
import { setPrefs, type SetStore } from "../app/hooks";
import { hrefFor } from "../app/router";
import { Chip, ChipGroup } from "../components/Controls";
import { FRETS, STRING_NAMES, STRING_SHORT, noteLabel, pcOf } from "../music/theory";
import { accuracyOf } from "../music/training";
import { DRILLS } from "../practice/drills";
import { cellIndex, currentStreakDays, exportStore, importStore, masteryPercent, todayKey, weakestCells, type Store } from "../storage/progress";

const MODE_LABEL = { quiz: "Name the note", reverse: "Find the fret", practice: "Practice" } as const;

function duration(seconds: number) {
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function ProgressView({ store, setStore, onContinue }: { store: Store; setStore: SetStore; onContinue: () => void }) {
  const today = store.days[todayKey()] || 0;
  const goal = Math.max(1, store.prefs.dailyGoalMin * 60);
  const goalPct = Math.min(100, Math.round((today / goal) * 100));
  const weak = weakestCells(store);
  const recent = store.sessions.slice(0, 12).reverse();
  const mastery = masteryPercent(store);
  const drills = DRILLS.filter((d) => store.drills?.[d.id]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<Store | null>(null);
  const [note, setNote] = useState("");

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportStore(store)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `fretboard-progress-${todayKey()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote("Backup downloaded.");
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    const parsed = file.size < 5_000_000 ? importStore(await file.text()) : null;
    setPending(parsed);
    setNote(parsed ? `This backup has ${Math.round(parsed.totalSeconds / 60)} minutes and ${parsed.sessions.length} sessions. Replace the progress on this device?` : "That file is not a Fretboard Trainer backup.");
    if (fileRef.current) fileRef.current.value = "";
  };

  // High string on top, matching the horizontal neck and tab.
  const rows = [5, 4, 3, 2, 1, 0];

  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">Progress</p>
          <h1>Your practice, kept on this device</h1>
        </div>
        <button type="button" className="primary" onClick={onContinue}>Continue practicing</button>
      </div>
      <div className="metrics">
        <div><b>{mastery}%</b><span>Mastery</span></div>
        <div><b>{currentStreakDays(store)}</b><span>Day streak</span></div>
        <div><b>{Math.round(store.totalSeconds / 60)}</b><span>Minutes practiced</span></div>
        <div><b>{store.bestStreak}</b><span>Best answer streak</span></div>
      </div>
      <div className="progress-grid">
        <section className="panel">
          <h2>Fretboard mastery</h2>
          <div className="heat-frets" aria-hidden="true">{FRETS.map((f) => <span key={f}>{f}</span>)}</div>
          <div className="heat-wrap">
            <div className="heat-strings" aria-hidden="true">{rows.map((s) => <span key={s}>{STRING_SHORT[s]}</span>)}</div>
            <div className="heat" role="img" aria-label={`Mastery heatmap. ${mastery}% of positions mastered.`}>
              {rows.flatMap((s) => FRETS.map((f) => {
                const i = cellIndex(s, f);
                const asked = store.asked[i];
                const acc = asked ? store.right[i] / asked : 0;
                const title = `${STRING_NAMES[s]} string, fret ${f}: ${asked ? `${store.right[i]} of ${asked}` : "not tried"}`;
                return <i key={i} className={!asked ? "empty" : acc < 0.6 ? "low" : ""} style={asked && acc >= 0.6 ? { opacity: acc } : undefined} title={title} />;
              }))}
            </div>
          </div>
          <p className="legend heat-legend"><span><i className="swatch" /> 60% or better</span><span><i className="swatch low" /> Below 60%</span><span><i className="swatch empty" /> Not tried</span></p>
          <p className="stats">A position counts as mastered after two tries at 80% or better.</p>
        </section>
        <section className="panel stack">
          <h2>Today</h2>
          <p className="stats">{Math.floor(today / 60)} of {store.prefs.dailyGoalMin} minutes{goalPct >= 100 ? " · goal reached" : ""}</p>
          <div className="goal-bar" role="progressbar" aria-label="Daily goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPct}><i style={{ width: `${goalPct}%` }} /></div>
          <ChipGroup label="Daily goal">
            {[10, 20, 30].map((mins) => (
              <Chip key={mins} on={store.prefs.dailyGoalMin === mins} onClick={() => setPrefs(setStore, { dailyGoalMin: mins })}>{mins} min goal</Chip>
            ))}
          </ChipGroup>
          <h2>Recommended</h2>
          {weak.length ? (
            <>
              <ul className="history">
                {weak.map((w) => (
                  <li key={`${w.s}-${w.f}`}><span>{STRING_NAMES[w.s]} string, fret {w.f} ({noteLabel(pcOf(w.s, w.f), store.prefs.spelling)})</span><span>{Math.round(w.acc * 100)}%</span></li>
                ))}
              </ul>
              <a className="quiet link-btn" href={hrefFor("train", "weak")}>Drill weak spots</a>
            </>
          ) : <p className="stats">{store.asked.some((n) => n > 0) ? "No missed positions yet. Keep going and weak spots will show up here." : "Answer a few questions and weak spots will show up here."}</p>}
        </section>
      </div>
      <section className="panel stack">
        <h2>Rock drills</h2>
        {drills.length ? (
          <ul className="history">
            {drills.map((d) => {
              const r = store.drills![d.id];
              return <li key={d.id}><a href={hrefFor("practice", d.id)}>{d.title}</a><span>{r.bestBpm} / {d.goalBpm} BPM</span></li>;
            })}
          </ul>
        ) : <p className="stats">Log a clean pass in <a href={hrefFor("practice", "drills")}>Rock drills</a> to track your tempo here.</p>}
      </section>
      <section className="panel stack">
        <h2>Accuracy trend</h2>
        {recent.length ? (
          <div className="trend" role="img" aria-label={`Accuracy of recent sessions, oldest first: ${recent.map((s) => `${accuracyOf(s)}%`).join(", ")}`}>
            {recent.map((s) => <i key={s.id} style={{ height: `${Math.max(4, accuracyOf(s))}%` }} title={`${s.right}/${s.asked}`} />)}
          </div>
        ) : <p className="stats">End a training session to plot accuracy here.</p>}
        <h2>Personal records</h2>
        <p className="stats">Best accuracy {Math.round(store.bestAccuracy * 100)}% · Sessions saved {store.sessions.length}</p>
        <h2>Practice history</h2>
        {store.sessions.length ? (
          <ul className="history">
            {store.sessions.slice(0, 8).map((session) => (
              <li key={session.id}>
                <span>{new Date(session.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {MODE_LABEL[session.mode]}</span>
                <span>{session.right}/{session.asked} · {duration(session.seconds)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="stats">End a training session to save it here. Nothing leaves this device.</p>}
      </section>
      <section className="panel stack">
        <h2>Backup</h2>
        <p className="stats">Clearing browser data erases progress. Keep a backup file or move it to another device.</p>
        <div className="chips">
          <button type="button" className="chip" onClick={download}>Download backup</button>
          <button type="button" className="chip" onClick={() => fileRef.current?.click()}>Restore backup</button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file" onChange={(e) => void load(e.target.files?.[0])} />
        </div>
        <p className="stats" role="status">{note}</p>
        {pending ? (
          <div className="chips">
            <button type="button" className="primary" onClick={() => { setStore(pending); setPending(null); setNote("Progress restored."); }}>Replace my progress</button>
            <button type="button" className="quiet" onClick={() => { setPending(null); setNote(""); }}>Cancel</button>
          </div>
        ) : null}
      </section>
    </>
  );
}
