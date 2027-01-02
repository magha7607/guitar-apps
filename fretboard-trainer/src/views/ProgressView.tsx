import { useRef, useState } from "react";
import { Chip, ChipGroup, ShareButton } from "../components/ui";
import { usePrefs, type SetStore } from "../hooks";
import { SHARPS, STRING_NAMES, pcOf } from "../music/theory";
import { hrefFor } from "../router";
import { appShare, milestoneShare } from "../share";
import { cellIndex, currentStreakDays, exportStore, importStore, masteryPercent, modeLabel, recentDays, todayKey, weakestCells, type Store } from "../storage/progress";
import { STUDIES } from "../tabs/studies";

export function ProgressView({ store, setStore, onContinue }: { store: Store; setStore: SetStore; onContinue: () => void }) {
  const setPrefs = usePrefs(setStore);
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<Store | null>(null);
  const [cell, setCell] = useState<number | null>(null);
  const today = store.days[todayKey()] || 0;
  const goal = store.prefs.dailyGoalMin * 60;
  const goalPct = Math.min(100, Math.round((today / Math.max(1, goal)) * 100));
  const weak = weakestCells(store);
  const recent = store.sessions.slice(0, 12).reverse();
  const week = recentDays(store);
  const weekMax = Math.max(store.prefs.dailyGoalMin, ...week.map((d) => d.minutes));
  const mastery = masteryPercent(store);
  const streak = currentStreakDays(store);
  const minutes = Math.round(store.totalSeconds / 60);
  const songs = Object.values(store.songs ?? {});
  const learned = songs.filter((s) => s === "learned").length;
  const learning = songs.length - learned;
  const tempos = STUDIES.filter((s) => store.tempos?.[s.id]);
  const describe = (i: number) => {
    const s = Math.floor(i / 16);
    const f = i % 16;
    return `${STRING_NAMES[s]} string, fret ${f} (${SHARPS[pcOf(s, f)]}): ${store.asked[i] ? `${store.right[i]} of ${store.asked[i]} correct` : "not asked yet"}`;
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportStore(store)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `fretboard-progress-${todayKey()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNote("Backup downloaded.");
  };

  const read = async (f: File | undefined) => {
    if (!f) return;
    const parsed = f.size < 2_000_000 ? importStore(await f.text()) : null;
    setPending(parsed);
    setNote(parsed ? `This backup has ${Math.round(parsed.totalSeconds / 60)} minutes and ${parsed.sessions.length} sessions. Replace the progress on this device?` : "That file isn't a Fretboard Trainer backup.");
  };

  return (
    <>
      <div className="row">
        <div>
          <p className="kicker">Progress</p>
          <h1>Your practice, kept on this device</h1>
        </div>
        <div className="head-actions">
          <ShareButton label="Share progress" payload={() => milestoneShare({ streakDays: streak, mastery, bestStreak: store.bestStreak, minutes, songsLearned: learned })} />
          <button type="button" className="primary" onClick={onContinue}>Continue practicing</button>
        </div>
      </div>
      <div className="metrics">
        <div><b>{mastery}%</b><span>Mastery</span></div>
        <div><b>{streak}</b><span>Day streak</span></div>
        <div><b>{minutes}</b><span>Minutes practiced</span></div>
        <div><b>{store.bestStreak}</b><span>Best answer streak</span></div>
      </div>
      <div className="progress-grid">
        <section className="panel">
          <h2>Fretboard mastery</h2>
          <div className="heat-frets" aria-hidden="true">{Array.from({ length: 16 }, (_, f) => <span key={f}>{f}</span>)}</div>
          <div className="heat-wrap">
            <div className="heat-strings" aria-hidden="true">{STRING_NAMES.map((nm) => <span key={nm}>{nm}</span>)}</div>
            <div className="heat" role="img" aria-label={`Mastery heatmap, low E at the top, frets 0 to 15. ${mastery}% mastered.`}>
              {Array.from({ length: 96 }, (_, i) => {
                const asked = store.asked[i];
                const acc = asked ? store.right[i] / asked : 0;
                return (
                  <i key={i} className={`${asked ? (acc < 0.5 ? "low" : "seen") : ""} ${cell === i ? "picked" : ""}`} style={asked ? { opacity: 0.45 + acc * 0.55 } : undefined} title={describe(i)} onClick={() => setCell(i)} />
                );
              })}
            </div>
          </div>
          <p className="stats heat-note">{cell != null ? describe(cell) : "Teal is solid, red needs work. Tap a square for details. A spot is mastered after two or more tries at 80%."}</p>
          <h2>Last 7 days</h2>
          <ol className="week">
            {week.map((d) => (
              <li key={d.key}>
                <span className="week-val">{d.minutes}</span>
                <span className="week-bar"><i className={d.minutes >= store.prefs.dailyGoalMin ? "met" : ""} style={{ height: `${(d.minutes / weekMax) * 100}%` }} /></span>
                <span>{d.date.toLocaleDateString(undefined, { weekday: "short" })}<span className="sr-only">, minutes</span></span>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel stack">
          <h2>Today</h2>
          <p className="stats">{Math.round(today / 60)} of {store.prefs.dailyGoalMin} minutes{goalPct >= 100 ? " · goal reached" : ""}</p>
          <div className="meter" role="progressbar" aria-label="Daily goal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPct}><i style={{ width: `${goalPct}%` }} /></div>
          <ChipGroup label="Daily goal">
            {[10, 20, 30, 45].map((mins) => <Chip key={mins} on={store.prefs.dailyGoalMin === mins} onClick={() => setPrefs({ dailyGoalMin: mins })}>{mins} min</Chip>)}
          </ChipGroup>
          <h2>Recommended</h2>
          {weak.length ? (
            <>
              <ul className="history">
                {weak.map((w) => <li key={cellIndex(w.s, w.f)}><span>{STRING_NAMES[w.s]} string, fret {w.f} ({SHARPS[pcOf(w.s, w.f)]})</span><span>{Math.round(w.acc * 100)}%</span></li>)}
              </ul>
              <div><a className="primary link-btn" href={hrefFor("train", "weak")}>Drill weak spots</a></div>
            </>
          ) : <p className="stats">{store.asked.some((n) => n > 0) ? "No missed positions yet. Keep going and weak spots will show up here." : "Answer a few questions and weak spots will show up here."}</p>}
          <h2>Repertoire</h2>
          <p className="stats">{learned} learned · {learning} in progress</p>
          {tempos.length ? (
            <ul className="history">{tempos.map((s) => <li key={s.id}><span>{s.title}</span><span>{store.tempos![s.id]} / {s.goal} BPM</span></li>)}</ul>
          ) : <p className="stats">Log a clean tempo on a rock study in Tabs to track it here.</p>}
        </section>
      </div>
      <section className="panel stack">
        <h2>Accuracy trend</h2>
        {recent.length ? (
          <div className="trend" role="img" aria-label={`Accuracy of recent sessions: ${recent.map((s) => `${s.asked ? Math.round((s.right / s.asked) * 100) : 0}%`).join(", ")}`}>
            {recent.map((s) => <i key={s.id} style={{ height: `${Math.max(3, s.asked ? (s.right / s.asked) * 100 : 0)}%` }} title={`${s.right}/${s.asked}`} />)}
          </div>
        ) : <p className="stats">Finish a training session to plot accuracy here.</p>}
        <h2>Personal records</h2>
        <p className="stats">Best accuracy {Math.round(store.bestAccuracy * 100)}% · Sessions saved {store.sessions.length}</p>
        <h2>Practice history</h2>
        {store.sessions.length ? (
          <ul className="history">
            {store.sessions.slice(0, 8).map((session) => (
              <li key={session.id}>
                <span>{new Date(session.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} · {modeLabel(session.mode)}</span>
                <span>{session.right}/{session.asked} · {session.seconds >= 60 ? `${Math.round(session.seconds / 60)}m` : `${session.seconds}s`}</span>
              </li>
            ))}
          </ul>
        ) : <p className="stats">Answer a few questions in Train and the session is saved here. Nothing leaves this device.</p>}
      </section>
      <section className="panel stack">
        <h2>Backup and sharing</h2>
        <p className="stats">Progress lives only in this browser. Download a backup to move it to another device.</p>
        <div className="chips">
          <button type="button" className="quiet" onClick={download}>Download backup</button>
          <button type="button" className="quiet" onClick={() => file.current?.click()}>Restore backup</button>
          <ShareButton label="Share the app" payload={appShare} />
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <p className="stats" role="status">{note}</p>
        {pending ? (
          <div className="chips">
            <button type="button" className="primary" onClick={() => { setStore(pending); setPending(null); setNote("Progress restored."); }}>Replace progress</button>
            <button type="button" className="quiet" onClick={() => { setPending(null); setNote(""); }}>Cancel</button>
          </div>
        ) : null}
      </section>
    </>
  );
}
