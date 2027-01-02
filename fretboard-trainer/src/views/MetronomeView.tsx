import { useSyncExternalStore } from "react";
import { setPrefs, toggleMetronome, useBeat, useMetroRunning, type SetStore } from "../app/hooks";
import { MAX_BPM, METERS, MIN_BPM, SPEED_BARS, SPEED_STEP, clampBpm, metronome } from "../audio/metronome";
import { Chip, ChipGroup, MetroButton } from "../components/Controls";
import { MetronomeMark } from "../components/MetronomeMark";
import type { Store } from "../storage/progress";

export function MetronomeView({ store, setStore, onClose }: { store: Store; setStore: SetStore; onClose: () => void }) {
  const { metroBpm, metroMeter, metroAccent, metroVolume } = store.prefs;
  const beat = useBeat();
  const running = useMetroRunning();
  const ramp = useSyncExternalStore(metronome.onState, () => metronome.ramp);

  const setBpm = (value: number) => {
    const bpm = clampBpm(value);
    metronome.setBpm(bpm);
    setPrefs(setStore, { metroBpm: bpm });
  };

  return (
    <section className="panel metro-view">
      <div className="row">
        <div>
          <p className="kicker metro-kicker"><MetronomeMark /></p>
          <h1>Keep the time honest</h1>
        </div>
        <button type="button" className="quiet" onClick={onClose}>Back</button>
      </div>
      <div className="metro-full">
        <div className="metro-readout">
          <div className="bpm-xl">{metroBpm}</div>
          <p className="stats">BPM</p>
        </div>
        <div className="stack">
          <div className="beat-row" role="img" aria-label={running ? `Beat ${beat || 1} of ${metroMeter}` : `${metroMeter} beats per bar`}>
            {Array.from({ length: metroMeter }, (_, i) => (
              <span key={i} className={beat === i + 1 ? "on" : ""}>{i + 1}</span>
            ))}
          </div>
          <div className="chips">
            <MetroButton play="Play" stop="Pause" />
            <button type="button" className="chip" onClick={() => setBpm(metronome.tap())}>Tap tempo</button>
          </div>
          <div className="chips tempo-steps" role="group" aria-label="Adjust tempo">
            {[-5, -1, 1, 5].map((d) => (
              <Chip key={d} label={`${d > 0 ? `+${d}` : `−${-d}`} BPM`} onClick={() => setBpm(metroBpm + d)}>{d > 0 ? `+${d}` : `−${-d}`}</Chip>
            ))}
          </div>
          <label className="stats slider">
            Tempo
            <input type="range" min={MIN_BPM} max={MAX_BPM} value={metroBpm} aria-valuetext={`${metroBpm} BPM`} onChange={(e) => setBpm(Number(e.target.value))} />
          </label>
          <ChipGroup label="Time signature">
            {METERS.map((m) => (
              <Chip key={m.label} on={metroMeter === m.beats} onClick={() => setPrefs(setStore, { metroMeter: m.beats })}>{m.label}</Chip>
            ))}
            <Chip on={metroAccent} onClick={() => setPrefs(setStore, { metroAccent: !metroAccent })}>Accent beat 1</Chip>
          </ChipGroup>
          <div className="chips">
            <Chip on={ramp} onClick={() => {
              metronome.setRamp(!ramp);
              if (!ramp && !running) toggleMetronome();
            }}>Speed trainer</Chip>
          </div>
          <p className="stats">Speed trainer adds {SPEED_STEP} BPM every {SPEED_BARS} bars.</p>
          <label className="stats slider">
            Volume
            <input type="range" min={0} max={1} step={0.05} value={metroVolume} aria-valuetext={`${Math.round(metroVolume * 100)}%`} onChange={(e) => setPrefs(setStore, { metroVolume: Number(e.target.value) })} />
          </label>
        </div>
      </div>
    </section>
  );
}
