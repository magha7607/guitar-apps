import { useEffect, useState } from "react";
import { strum } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { Chip, ChipGroup, MetroButton, TabBlock, TempoStepper, setTempo } from "../components/ui";
import { usePrefs, useSequence, type SetStore } from "../hooks";
import { chordForName, chordsInText } from "../music/chords";
import { hrefFor } from "../router";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM, type BandSong, type Stroke } from "../tabs/content";
import { STUDIES, parseTab, studyTab } from "../tabs/studies";
import type { SongStatus, Store } from "../storage/progress";

const SECTIONS = [
  ["patterns", "Strumming"],
  ["studies", "Rock studies"],
  ["guns", "Guns N' Roses"],
  ["pearl", "Pearl Jam"],
  ["campfire", "Campfire"],
] as const;
type TabSection = (typeof SECTIONS)[number][0];
const isSection = (v: unknown): v is TabSection => SECTIONS.some(([id]) => id === v);

const STROKE: Record<Stroke, { glyph: string; name: string }> = {
  D: { glyph: "↓", name: "down" },
  U: { glyph: "↑", name: "up" },
  "·": { glyph: "·", name: "rest" },
};

function meterBeats(meter: string) {
  if (meter === "3/4") return 3;
  if (meter === "6/8") return 6;
  return 4;
}

export function TabsView({ store, setStore, running, initial }: { store: Store; setStore: SetStore; running: boolean; initial?: string | null }) {
  const setPrefs = usePrefs(setStore);
  const [section, setSection] = useState<TabSection>(isSection(initial) ? initial : "patterns");
  const [patternId, setPatternId] = useState(PATTERNS[0].id);
  const [songId, setSongId] = useState(CAMPFIRE[0].id);
  const [studyId, setStudyId] = useState(STUDIES[0].id);
  const [audible, setAudible] = useState(false);
  const [slot, setSlot] = useState(0);
  const seq = useSequence(store.prefs.sound);
  const { stop } = seq;
  const pattern = PATTERNS.find((item) => item.id === patternId) ?? PATTERNS[0];
  const song = CAMPFIRE.find((item) => item.id === songId) ?? CAMPFIRE[0];
  const study = STUDIES.find((item) => item.id === studyId) ?? STUDIES[0];
  const bpm = store.prefs.metroBpm;
  const best = store.tempos?.[study.id];

  useEffect(() => {
    if (isSection(initial)) setSection(initial);
  }, [initial]);
  useEffect(() => stop(), [section, songId, studyId, stop]);

  const syncMeter = () => {
    const beats = meterBeats(pattern.meter);
    metronome.meter = beats;
    if (store.prefs.metroMeter !== beats) setPrefs({ metroMeter: beats });
  };

  useEffect(() => {
    if (running && section === "patterns") syncMeter();
  }, [pattern.meter, running, section]);

  useEffect(() => {
    if (!running || section !== "patterns") {
      setSlot(0);
      return;
    }
    const perBeat = pattern.meter === "6/8" ? 1 : 2;
    const shape = chordForName("G")!.strings.map((s) => s.fret);
    const timers = new Set<number>();
    const hit = (i: number) => {
      const index = i % pattern.strokes.length;
      setSlot(index);
      const stroke = pattern.strokes[index];
      if (audible && store.prefs.sound && stroke !== "·") strum(shape, 0.012, stroke === "U");
    };
    const off = metronome.onBeat((nextBeat) => {
      const base = (nextBeat - 1) * perBeat;
      hit(base);
      if (perBeat === 2) {
        const id = window.setTimeout(() => {
          timers.delete(id);
          hit(base + 1);
        }, 30000 / metronome.bpm);
        timers.add(id);
      }
    });
    return () => {
      off();
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [pattern, running, section, audible, store.prefs.sound]);

  const playNotes = (id: string, notes: { s: number; f: number; at: number }[]) => {
    if (seq.playing === id) return seq.stop();
    seq.play(id, notes.map((n) => ({ s: n.s, f: n.f, ms: (n.at * 60000) / bpm })), 600);
  };

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Tabs</p>
          <h1>Patterns, rock studies, and songs</h1>
        </div>
      </div>
      <ChipGroup label="Tabs sections" scroll>
        {SECTIONS.map(([id, label]) => <Chip key={id} on={section === id} onClick={() => setSection(id)}>{label}</Chip>)}
      </ChipGroup>

      {section === "patterns" ? (
        <section className="panel">
          <ChipGroup label="Strumming patterns" scroll>
            {PATTERNS.map((item) => <Chip key={item.id} on={item.id === pattern.id} onClick={() => setPatternId(item.id)}>{item.name}</Chip>)}
          </ChipGroup>
          <h2 className="spaced">{pattern.name}</h2>
          <p>{pattern.note} Meter {pattern.meter}.</p>
          <ol className="strum-grid" style={{ gridTemplateColumns: `repeat(${pattern.counts.length}, minmax(0, 1fr))` }} aria-label={`${pattern.name} strumming pattern`}>
            {pattern.counts.map((count, index) => (
              <li key={count + index} className={running && slot === index ? "strum-cell on" : "strum-cell"} aria-label={`${count === "&" ? "and" : count}: ${STROKE[pattern.strokes[index]].name}`}>
                <b aria-hidden="true">{STROKE[pattern.strokes[index]].glyph}</b>
                <span aria-hidden="true">{count}</span>
              </li>
            ))}
          </ol>
          <div className="chips">
            <MetroButton primary start="Play with metronome" stop="Stop metronome" before={syncMeter} />
            <TempoStepper bpm={bpm} setStore={setStore} />
            <Chip on={audible} onClick={() => setAudible((v) => !v)}>Hear strums</Chip>
          </div>
        </section>
      ) : null}

      {section === "studies" ? (
        <section className="song-layout">
          <div className="chord-list" role="group" aria-label="Rock studies">
            {STUDIES.map((item) => <Chip key={item.id} on={item.id === study.id} onClick={() => setStudyId(item.id)}>{item.title}</Chip>)}
          </div>
          <article className="panel">
            <p className="kicker">{study.style} · {study.skill}</p>
            <h2>{study.title}</h2>
            <p>{study.tip}</p>
            <TabBlock text={studyTab(study)} label={`${study.title} tab`} />
            <p className="stats spaced">Start at {study.bpm} BPM · goal {study.goal} BPM{best ? ` · your best ${best} BPM` : ""}</p>
            <div className="meter" role="progressbar" aria-label="Progress toward goal tempo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.max(0, Math.min(1, ((best ?? 0) - study.bpm) / (study.goal - study.bpm))) * 100)}>
              <i style={{ width: `${best ? Math.max(4, Math.min(100, ((best - study.bpm) / (study.goal - study.bpm)) * 100)) : 0}%` }} />
            </div>
            <div className="chips spaced">
              <button type="button" className="primary" disabled={!store.prefs.sound} onClick={() => playNotes(study.id, study.notes)}>{seq.playing === study.id ? "Stop" : "Hear it"}</button>
              <TempoStepper bpm={bpm} setStore={setStore} />
              <MetroButton before={() => { metronome.meter = 4; setPrefs({ metroMeter: 4, metroSubdivision: study.id === "triplet-run" ? 3 : 1 }); }} />
            </div>
            <div className="chips spaced">
              <Chip onClick={() => setTempo(setPrefs, best ?? study.bpm)}>{best ? `Go to ${best} BPM` : `Start at ${study.bpm} BPM`}</Chip>
              <Chip disabled={Boolean(best && best >= bpm)} onClick={() => setStore((s) => ({ ...s, tempos: { ...s.tempos, [study.id]: bpm } }))}>I played it clean at {bpm}</Chip>
            </div>
            <p className="stats spaced">Original exercise written for this app.</p>
          </article>
        </section>
      ) : null}

      {section === "campfire" ? (
        <section className="song-layout">
          <div className="chord-list" role="group" aria-label="Campfire songs">
            {CAMPFIRE.map((item) => (
              <Chip key={item.id} on={item.id === song.id} onClick={() => { setSongId(item.id); setPatternId(item.patternId); }}>{item.title}</Chip>
            ))}
          </div>
          <article className="panel">
            <p className="kicker">{song.origin}</p>
            <h2>{song.title}</h2>
            <p className="stats">Pattern: {PATTERNS.find((item) => item.id === song.patternId)?.name}</p>
            <ChordLinks names={chordsInText(song.lines.map((l) => l.chords).join(" "))} />
            <div className="lyric-sheet">
              {song.lines.map((line, i) => (
                <p key={i}>
                  <span className="chord-line">{line.chords}</span>
                  <span>{line.lyric}</span>
                </p>
              ))}
            </div>
            <div className="row">
              <h3>Short intro</h3>
              <div className="chips">
                <button type="button" className="quiet" disabled={!store.prefs.sound} onClick={() => playNotes(song.id, parseTab(song.intro))}>{seq.playing === song.id ? "Stop" : "Hear intro"}</button>
                <MetroButton before={() => { const p = PATTERNS.find((item) => item.id === song.patternId); if (p) { setPatternId(p.id); metronome.meter = meterBeats(p.meter); setPrefs({ metroMeter: meterBeats(p.meter) }); } }} />
              </div>
            </div>
            <div className="spaced"><TabBlock text={song.intro.join("\n")} label={`${song.title} intro tab`} /></div>
          </article>
        </section>
      ) : null}

      {section === "pearl" ? <BandList key="pearl" title="Top 10 Pearl Jam" songs={PEARL_JAM} store={store} setStore={setStore} /> : null}
      {section === "guns" ? <BandList key="guns" title="Top 10 Guns N' Roses" songs={GUNS_N_ROSES} store={store} setStore={setStore} /> : null}
    </div>
  );
}

function ChordLinks({ names }: { names: string[] }) {
  return (
    <div className="chips chord-links" role="group" aria-label="Chord diagrams">
      {names.map((n) => <a key={n} className="chip link-btn" href={hrefFor("chords", n)} aria-label={`${n} chord diagram`}>{n}</a>)}
    </div>
  );
}

function BandList({ title, songs, store, setStore }: { title: string; songs: BandSong[]; store: Store; setStore: SetStore }) {
  const [filter, setFilter] = useState("All");
  const status = store.songs ?? {};
  const learned = songs.filter((s) => status[s.title] === "learned").length;
  const shown = songs.filter((s) => filter === "All" || s.difficulty === filter || (filter === "Learning" && status[s.title] === "learning") || (filter === "Learned" && status[s.title] === "learned"));
  const mark = (song: string, value: SongStatus) =>
    setStore((s) => {
      const next = { ...s.songs };
      if (next[song] === value) delete next[song];
      else next[song] = value;
      return { ...s, songs: next };
    });
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>Study notes only. These songs are copyrighted, so the full tabs and lyrics are not reproduced here. Use the search links to find a licensed tab.</p>
      <p className="stats">{learned} of {songs.length} learned</p>
      <ChipGroup label="Filter songs" scroll>
        {["All", "Beginner", "Intermediate", "Advanced", "Learning", "Learned"].map((f) => <Chip key={f} on={filter === f} onClick={() => setFilter(f)}>{f}</Chip>)}
      </ChipGroup>
      {!shown.length ? <p className="spaced">No songs here yet.</p> : null}
      <div className="band-list spaced">
        {shown.map((song) => (
          <article key={song.title} className="band-card">
            <h3>{song.title}</h3>
            <p className="stats">{song.key} · {song.tuning} · {song.difficulty}</p>
            <p><b>Chords.</b> {song.chords}</p>
            {song.tuningId === "open-g" ? null : <ChordLinks names={chordsInText(song.chords)} />}
            <p><b>Feel.</b> {song.feel}</p>
            <p><b>Tip.</b> {song.tip}</p>
            <div className="chips">
              <a className="quiet link-btn" href={hrefFor("tuner", song.tuningId)}>Tune: {song.tuning}</a>
              {song.tuningId === "open-g" ? null : <a className="quiet link-btn" href={hrefFor("scales", `${song.scale.kind}:${song.scale.key}`)}>Solo scale: {song.scale.key} {song.scale.kind}</a>}
            </div>
            <div className="chips spaced" role="group" aria-label={`Status for ${song.title}`}>
              <Chip on={status[song.title] === "learning"} onClick={() => mark(song.title, "learning")}>Learning</Chip>
              <Chip on={status[song.title] === "learned"} onClick={() => mark(song.title, "learned")}>Learned</Chip>
            </div>
            <p className="band-links">
              <a href={song.songsterr} target="_blank" rel="noreferrer" aria-label={`${song.title} on Songsterr (opens in a new tab)`}>Songsterr ↗</a>
              <a href={song.ultimate} target="_blank" rel="noreferrer" aria-label={`${song.title} on Ultimate Guitar (opens in a new tab)`}>Ultimate Guitar ↗</a>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
