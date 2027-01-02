import { MAX_BPM, METERS, MIN_BPM, SUBDIVISIONS, metronome } from "../audio/metronome";
import { MetronomeMark } from "../components/MetronomeMark";
import { Chip, ChipGroup, setTempo } from "../components/ui";
import { toggleMetronome, useBeat, useMetroRunning, usePrefs, type SetStore } from "../hooks";
import type { Store } from "../storage/progress";

export function MetronomeView({ store, setStore, onClose }: { store: Store; setStore: SetStore; onClose: () => void }) {
  const setPrefs = usePrefs(setStore);
  const beat = useBeat();
  const running = useMetroRunning();
  const p = store.prefs;
  const set = (bpm: number) => setTempo(setPrefs, bpm);
  return (
    <section className="panel metronome-view">
      <div className="row">
        <div>
          <p className="kicker metro-kicker"><MetronomeMark /></p>
          <h1>Keep the time honest</h1>
        </div>
        <button type="button" className="quiet" onClick={onClose}>Back</button>
      </div>
      <div className="metro-full">
        <div className="metro-readout">
          <div className="bpm-xl">{p.metroBpm}</div>
          <p className="stats">BPM</p>
        </div>
        <div className="stack metro-controls">
          <div className="beat-row" role="img" aria-label={running ? `Beat ${beat} of ${p.metroMeter}` : `${p.metroMeter} beats per bar`}>
            {Array.from({ length: p.metroMeter }, (_, i) => <span key={i} className={beat === i + 1 ? "on" : ""}>{i + 1}</span>)}
          </div>
          <div className="tempo-steps">
            {[-5, -1, 1, 5].map((d) => (
              <Chip key={d} label={`${d < 0 ? "Slower" : "Faster"} by ${Math.abs(d)} BPM`} onClick={() => set(p.metroBpm + d)}>{d < 0 ? `−${-d}` : `+${d}`}</Chip>
            ))}
          </div>
          <label className="slider stats">
            Tempo
            <input type="range" min={MIN_BPM} max={MAX_BPM} value={p.metroBpm} aria-valuetext={`${p.metroBpm} BPM`} onChange={(e) => set(Number(e.target.value))} />
          </label>
          <div className="metro-actions">
            <button type="button" className="chip" onClick={() => setPrefs({ metroBpm: metronome.tap() })}>Tap tempo</button>
            <button type="button" className="primary" onClick={toggleMetronome} aria-label={running ? "Pause metronome" : "Play metronome"}>
              <MetronomeMark label={running ? "Pause" : "Play"} />
            </button>
          </div>
          <ChipGroup label="Time signature">
            {METERS.map((m) => <Chip key={m.label} on={p.metroMeter === m.beats} onClick={() => setPrefs({ metroMeter: m.beats })}>{m.label}</Chip>)}
            <Chip on={p.metroAccent} onClick={() => setPrefs({ metroAccent: !p.metroAccent })}>Accent beat 1</Chip>
          </ChipGroup>
          <ChipGroup label="Subdivision">
            {SUBDIVISIONS.map((s) => <Chip key={s.value} on={p.metroSubdivision === s.value} onClick={() => setPrefs({ metroSubdivision: s.value })}>{s.label}</Chip>)}
          </ChipGroup>
          <label className="slider stats">
            Volume
            <input type="range" min={0} max={1} step={0.05} value={p.metroVolume} aria-valuetext={`${Math.round(p.metroVolume * 100)}%`} onChange={(e) => setPrefs({ metroVolume: Number(e.target.value) })} />
          </label>
          <div className="trainer-box stack">
            <div className="row">
              <h2>Speed trainer</h2>
              <Chip on={p.trainerOn} onClick={() => setPrefs({ trainerOn: !p.trainerOn, trainerTarget: !p.trainerOn && p.trainerTarget <= p.metroBpm ? Math.min(MAX_BPM, p.metroBpm + 30) : p.trainerTarget })}>
                {p.trainerOn ? "On" : "Off"}<span className="sr-only"> speed trainer</span>
              </Chip>
            </div>
            <p className="stats">Raises the tempo by {p.trainerStep} BPM every {p.trainerBars} bars until it reaches {p.trainerTarget} BPM.</p>
            {p.trainerOn ? (
              <div className="trainer-fields">
                <label className="stats">Step
                  <select value={p.trainerStep} onChange={(e) => setPrefs({ trainerStep: Number(e.target.value) })}>
                    {[2, 4, 5, 10].map((v) => <option key={v} value={v}>+{v} BPM</option>)}
                  </select>
                </label>
                <label className="stats">Every
                  <select value={p.trainerBars} onChange={(e) => setPrefs({ trainerBars: Number(e.target.value) })}>
                    {[1, 2, 4, 8, 16].map((v) => <option key={v} value={v}>{v} {v === 1 ? "bar" : "bars"}</option>)}
                  </select>
                </label>
                <label className="stats">Up to
                  <select value={p.trainerTarget} onChange={(e) => setPrefs({ trainerTarget: Number(e.target.value) })}>
                    {[...new Set([p.trainerTarget, ...Array.from({ length: 19 }, (_, i) => 60 + i * 10)])].sort((a, b) => a - b).map((v) => <option key={v} value={v}>{v} BPM</option>)}
                  </select>
                </label>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
