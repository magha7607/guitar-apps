import { useEffect, useState } from "react";
import { metronome } from "../audio/metronome";
import { MetronomeMark } from "../components/MetronomeMark";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM, type BandSong } from "../tabs/content";
import type { Store } from "../storage/progress";
import type { Dispatch, SetStateAction } from "react";

type TabSection = "patterns" | "campfire" | "pearl" | "guns";

function meterBeats(meter: string) {
  if (meter === "3/4") return 3;
  if (meter === "6/8") return 6;
  return 4;
}

export function TabsView({
  store,
  setStore,
  beat,
  running,
  onToggleMetro,
}: {
  store: Store;
  setStore: Dispatch<SetStateAction<Store>>;
  beat: number;
  running: boolean;
  onToggleMetro: () => void;
}) {
  const [section, setSection] = useState<TabSection>("patterns");
  const [patternId, setPatternId] = useState(PATTERNS[0].id);
  const [songId, setSongId] = useState(CAMPFIRE[0].id);
  const [slot, setSlot] = useState(0);
  const pattern = PATTERNS.find((item) => item.id === patternId) ?? PATTERNS[0];
  const song = CAMPFIRE.find((item) => item.id === songId) ?? CAMPFIRE[0];

  useEffect(() => {
    if (!running) return;
    const beats = meterBeats(pattern.meter);
    metronome.meter = beats;
    setStore((prev) => (prev.prefs.metroMeter === beats ? prev : { ...prev, prefs: { ...prev.prefs, metroMeter: beats } }));
  }, [pattern.meter, running, setStore]);

  useEffect(() => {
    if (!running) {
      setSlot(0);
      return;
    }
    const eighths = pattern.meter === "6/8" ? 1 : 2;
    const off = metronome.onBeat((nextBeat) => {
      const base = (nextBeat - 1) * eighths;
      setSlot(base % pattern.strokes.length);
      if (eighths === 2) {
        window.setTimeout(() => setSlot((base + 1) % pattern.strokes.length), (60 / store.prefs.metroBpm) * 500);
      }
    });
    return () => {
      off();
    };
  }, [pattern, running, store.prefs.metroBpm]);

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Tabs</p>
          <h1>Patterns, campfire songs, and study lists</h1>
        </div>
      </div>
      <div className="chips" role="tablist" aria-label="Tabs sections">
        {([
          ["patterns", "Strumming"],
          ["campfire", "Campfire"],
          ["pearl", "Pearl Jam"],
          ["guns", "Guns N' Roses"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className="chip" role="tab" aria-selected={section === id} aria-pressed={section === id} onClick={() => setSection(id)}>
            {label}
          </button>
        ))}
      </div>

      {section === "patterns" ? (
        <section className="panel">
          <div className="chips">
            {PATTERNS.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={item.id === pattern.id} onClick={() => setPatternId(item.id)}>
                {item.name}
              </button>
            ))}
          </div>
          <h2>{pattern.name}</h2>
          <p>{pattern.note} Meter {pattern.meter}. Current metronome beat {running ? beat : "stopped"}.</p>
          <div className="strum-grid" style={{ gridTemplateColumns: `repeat(${pattern.counts.length}, minmax(0, 1fr))` }} aria-label={`${pattern.name} strumming pattern`}>
            {pattern.counts.map((count, index) => (
              <div key={count + index} className={running && slot === index ? "strum-cell on" : "strum-cell"}>
                <b>{pattern.strokes[index]}</b>
                <span>{count}</span>
              </div>
            ))}
          </div>
          <button type="button" className="primary" onClick={() => {
            const beats = meterBeats(pattern.meter);
            metronome.meter = beats;
            setStore((prev) => ({ ...prev, prefs: { ...prev.prefs, metroMeter: beats } }));
            onToggleMetro();
          }} aria-label={running ? "Stop metronome" : "Play with metronome"}><MetronomeMark label={running ? "Stop metronome" : "Play with metronome"} /></button>
        </section>
      ) : null}

      {section === "campfire" ? (
        <section className="song-layout">
          <div className="chord-list">
            {CAMPFIRE.map((item) => (
              <button key={item.id} type="button" className="chip" aria-pressed={item.id === song.id} onClick={() => {
                setSongId(item.id);
                setPatternId(item.patternId);
              }}>
                {item.title}
              </button>
            ))}
          </div>
          <article className="panel">
            <p className="kicker">{song.origin}</p>
            <h2>{song.title}</h2>
            <p className="stats">Pattern: {PATTERNS.find((item) => item.id === song.patternId)?.name}</p>
            <div className="lyric-sheet">
              {song.lines.map((line) => (
                <p key={line.lyric}>
                  <span className="chord-line">{line.chords}</span>
                  <span>{line.lyric}</span>
                </p>
              ))}
            </div>
            <h3>Short intro</h3>
            <pre className="tab-block">{song.intro.join("\n")}</pre>
          </article>
        </section>
      ) : null}

      {section === "pearl" ? <BandList title="Top 10 Pearl Jam" songs={PEARL_JAM} /> : null}
      {section === "guns" ? <BandList title="Top 10 Guns N' Roses" songs={GUNS_N_ROSES} /> : null}
    </div>
  );
}

function BandList({ title, songs }: { title: string; songs: BandSong[] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>Study notes only. These songs are copyrighted, so the full tabs and lyrics are not reproduced here. Use the search links to find a licensed tab.</p>
      <div className="band-list">
        {songs.map((song) => (
          <article key={song.title} className="band-card">
            <h3>{song.title}</h3>
            <p className="stats">{song.key} · {song.tuning} · {song.difficulty}</p>
            <p><b>Chords.</b> {song.chords}</p>
            <p><b>Feel.</b> {song.feel}</p>
            <p><b>Tip.</b> {song.tip}</p>
            <p className="band-links">
              <a href={song.songsterr} target="_blank" rel="noreferrer">Songsterr</a>
              <a href={song.ultimate} target="_blank" rel="noreferrer">Ultimate Guitar</a>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
