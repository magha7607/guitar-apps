import { useEffect, useRef, useState } from "react";
import { setPrefs, type SetStore } from "../app/hooks";
import { hrefFor } from "../app/router";
import { stopAllNotes, strumFrets } from "../audio/engine";
import { metronome } from "../audio/metronome";
import { BeatText, Chip, ChipGroup, MetroButton, SoundHint, TabBlock } from "../components/Controls";
import { chordForName } from "../music/chords";
import { CAMPFIRE, GUNS_N_ROSES, PATTERNS, PEARL_JAM, meterBeats, songChords, tuningIdFor, type BandSong, type Stroke } from "../tabs/content";
import type { Store } from "../storage/progress";

type TabSection = "patterns" | "campfire" | "pearl" | "guns";

const SECTIONS: [TabSection, string][] = [
  ["patterns", "Strumming"],
  ["campfire", "Campfire"],
  ["pearl", "Pearl Jam"],
  ["guns", "Guns N' Roses"],
];
const STROKE_NAME: Record<Stroke, string> = { D: "down", U: "up", "·": "miss" };
const DEMO_CHORDS = ["G", "C", "D", "Em", "A"];

function strumStroke(chord: string, stroke: Stroke, length: number) {
  if (stroke === "·") return;
  const shape = chordForName(chord);
  if (!shape) return;
  stopAllNotes();
  strumFrets(shape.strings.map((string) => string.fret), { up: stroke === "U", spread: 0.014, gain: stroke === "U" ? 0.4 : 0.55, length });
}

export function TabsView({ store, setStore, running }: { store: Store; setStore: SetStore; running: boolean }) {
  const [section, setSection] = useState<TabSection>("patterns");
  const [patternId, setPatternId] = useState(PATTERNS[0].id);
  const [songId, setSongId] = useState(CAMPFIRE[0].id);
  const [slot, setSlot] = useState(0);
  const [demo, setDemo] = useState<string | null>(null);
  const pattern = PATTERNS.find((item) => item.id === patternId) ?? PATTERNS[0];
  const song = CAMPFIRE.find((item) => item.id === songId) ?? CAMPFIRE[0];
  const demoRef = useRef<string | null>(null);
  demoRef.current = store.prefs.sound && section === "patterns" ? demo : null;

  const syncMeter = () => {
    const beats = meterBeats(pattern.meter);
    metronome.meter = beats;
    if (store.prefs.metroMeter !== beats) setPrefs(setStore, { metroMeter: beats });
  };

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
    let timer = 0;
    const hit = (index: number, seconds: number) => {
      const at = index % pattern.strokes.length;
      setSlot(at);
      if (demoRef.current) strumStroke(demoRef.current, pattern.strokes[at], seconds * 3);
    };
    const off = metronome.onBeat((nextBeat) => {
      const base = (nextBeat - 1) * eighths;
      const seconds = 60 / metronome.bpm / eighths;
      window.clearTimeout(timer);
      hit(base, seconds);
      if (eighths === 2) timer = window.setTimeout(() => hit(base + 1, seconds), seconds * 1000);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [pattern, running]);

  return (
    <div className="library">
      <div className="row">
        <div>
          <p className="kicker">Tabs</p>
          <h1>Patterns, campfire songs, and study lists</h1>
        </div>
      </div>
      <ChipGroup label="Tabs sections">
        {SECTIONS.map(([id, label]) => (
          <Chip key={id} on={section === id} onClick={() => setSection(id)}>{label}</Chip>
        ))}
      </ChipGroup>

      {section === "patterns" ? (
        <section className="panel">
          <ChipGroup label="Strumming patterns">
            {PATTERNS.map((item) => (
              <Chip key={item.id} on={item.id === pattern.id} onClick={() => setPatternId(item.id)}>{item.name}</Chip>
            ))}
          </ChipGroup>
          <h2>{pattern.name}</h2>
          <p>{pattern.note} Meter {pattern.meter}. <BeatText /></p>
          <ol className="strum-grid" style={{ gridTemplateColumns: `repeat(${pattern.counts.length}, minmax(0, 1fr))` }} aria-label={`${pattern.name} strumming pattern`}>
            {pattern.counts.map((count, index) => (
              <li key={count + index} className={running && slot === index ? "strum-cell on" : "strum-cell"}>
                <b aria-hidden="true">{pattern.strokes[index]}</b>
                <span>{count}</span>
                <span className="sr-only"> {STROKE_NAME[pattern.strokes[index]]}</span>
              </li>
            ))}
          </ol>
          <p className="stats">D is down, U is up, and a dot means the hand keeps moving without hitting the strings.</p>
          <MetroButton before={syncMeter} />
          <ChipGroup label="Hear it on a chord" caption className="chips strum-demo">
            <Chip on={demo == null} onClick={() => { setDemo(null); stopAllNotes(); }}>Click only</Chip>
            {DEMO_CHORDS.map((name) => (
              <Chip key={name} on={demo === name} onClick={() => setDemo(name)}>{name}</Chip>
            ))}
          </ChipGroup>
          {demo ? <SoundHint on={store.prefs.sound} /> : null}
        </section>
      ) : null}

      {section === "campfire" ? (
        <section className="song-layout">
          <ChipGroup label="Songs" className="chord-list">
            {CAMPFIRE.map((item) => (
              <Chip key={item.id} on={item.id === song.id} onClick={() => {
                setSongId(item.id);
                setPatternId(item.patternId);
              }}>
                {item.title}
              </Chip>
            ))}
          </ChipGroup>
          <article className="panel">
            <p className="kicker">{song.origin}</p>
            <h2>{song.title}</h2>
            <p className="stats">Pattern: {PATTERNS.find((item) => item.id === song.patternId)?.name}</p>
            <div className="chips song-chords" role="group" aria-label="Chords in this song">
              {songChords(song).filter((name) => chordForName(name)).map((name) => (
                <a key={name} className="chip link-chip" href={hrefFor("chords", name)} aria-label={`${name} chord diagram`}>{name}</a>
              ))}
              <button type="button" className="quiet" onClick={() => setSection("patterns")}>Practice the strum</button>
            </div>
            <div className="lyric-sheet">
              {song.lines.map((line, index) => (
                <p key={index}>
                  <span className="chord-line">{line.chords}</span>
                  <span>{line.lyric}</span>
                </p>
              ))}
            </div>
            <h3>Short intro</h3>
            <TabBlock text={song.intro.join("\n")} label={`${song.title} intro tab`} />
          </article>
        </section>
      ) : null}

      {section === "pearl" ? <BandList title="Top 10 Pearl Jam" songs={PEARL_JAM} drill="ar-dropd" /> : null}
      {section === "guns" ? <BandList title="Top 10 Guns N' Roses" songs={GUNS_N_ROSES} drill="hr-arpeggio" /> : null}
    </div>
  );
}

function BandList({ title, songs, drill }: { title: string; songs: BandSong[]; drill: string }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>Study notes only. These songs are copyrighted, so the full tabs and lyrics are not reproduced here. Use the search links to find a licensed tab.</p>
      <p><a className="chip link-chip" href={hrefFor("practice", drill)}>Warm up with original drills in this style</a></p>
      <div className="band-list">
        {songs.map((song) => (
          <article key={song.title} className="band-card">
            <h3>{song.title}</h3>
            <p className="stats">{song.key} · {song.tuning} · {song.difficulty}</p>
            <p><b>Chords.</b> {song.chords}</p>
            <p><b>Feel.</b> {song.feel}</p>
            <p><b>Tip.</b> {song.tip}</p>
            <p className="band-links">
              <a href={hrefFor("tuner", tuningIdFor(song.tuning))} aria-label={`Tune up for ${song.title}`}>Tune up</a>
              <a href={song.songsterr} target="_blank" rel="noreferrer" aria-label={`Songsterr search for ${song.title}, opens in a new tab`}>Songsterr</a>
              <a href={song.ultimate} target="_blank" rel="noreferrer" aria-label={`Ultimate Guitar search for ${song.title}, opens in a new tab`}>Ultimate Guitar</a>
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
