"use client";

import { useEffect, useRef, useState } from "react";
import { setMetronomeTempo, startMetronome, stopMetronome } from "@/lib/audio";
import { MAX_BPM, MIN_BPM, clampBpm, rampBpm, tapTempo } from "@/lib/session";

const SUBDIVISIONS = [
  { value: 1, label: "Quarters" },
  { value: 2, label: "Eighths" },
  { value: 3, label: "Triplets" },
  { value: 4, label: "16ths" },
];
const RAMP_BARS = 4;

export function Metronome({
  bpm,
  onBpm,
  initialSubdivision = 1,
  targetBpm,
  soundOn,
}: {
  bpm: number;
  onBpm: (bpm: number) => void;
  initialSubdivision?: number;
  targetBpm?: number;
  soundOn: boolean;
}) {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0);
  const [sub, setSub] = useState(initialSubdivision);
  const [ramp, setRamp] = useState(false);
  const target = targetBpm ?? clampBpm(bpm + 20);
  const [goal, setGoal] = useState(target);
  const taps = useRef<number[]>([]);
  const live = useRef({ bpm, ramp, goal, onBpm });
  live.current = { bpm, ramp, goal, onBpm };

  useEffect(() => setMetronomeTempo(bpm, sub), [bpm, sub]);

  useEffect(() => {
    if (!running) return;
    void startMetronome(
      live.current.bpm,
      (next) => {
        setBeat(next);
        const now = live.current;
        if (now.ramp && next > 0 && next % (RAMP_BARS * 4) === 0) {
          const faster = rampBpm(now.bpm, now.goal);
          if (faster !== now.bpm) now.onBpm(faster);
        }
      },
      sub,
    );
    return stopMetronome;
    // Tempo and subdivision changes reach the running click through setMetronomeTempo.
  }, [running, soundOn]);

  function tap() {
    const now = performance.now();
    const last = taps.current[taps.current.length - 1];
    taps.current = last !== undefined && now - last < 2000 ? [...taps.current.slice(-4), now] : [now];
    const tempo = tapTempo(taps.current);
    if (tempo) onBpm(tempo);
  }

  return (
    <div className="card metronome" role="group" aria-label="Metronome">
      <div className="bpm-row">
        <button className="icon-btn" onClick={() => onBpm(clampBpm(bpm - 4))} disabled={bpm <= MIN_BPM} aria-label="Slower">
          −
        </button>
        <span className="bpm">
          <strong>{bpm}</strong> BPM
        </span>
        <button className="icon-btn" onClick={() => onBpm(clampBpm(bpm + 4))} disabled={bpm >= MAX_BPM} aria-label="Faster">
          +
        </button>
      </div>
      <input
        type="range"
        min={MIN_BPM}
        max={MAX_BPM}
        value={bpm}
        onChange={(event) => onBpm(Number(event.target.value))}
        aria-label="Tempo"
        aria-valuetext={`${bpm} beats per minute`}
      />
      <div className="beats" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={running && beat % 4 === i ? "on" : ""}>
            {i + 1}
          </span>
        ))}
        <em>{running ? `Bar ${Math.floor(beat / 4) + 1}` : "Ready"}</em>
      </div>
      <div className="segmented" role="group" aria-label="Subdivision">
        {SUBDIVISIONS.map((item) => (
          <button key={item.value} aria-pressed={sub === item.value} onClick={() => setSub(item.value)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="ramp">
        <label className="check">
          <input
            type="checkbox"
            checked={ramp}
            onChange={(event) => {
              if (event.target.checked && goal <= bpm) setGoal(clampBpm(bpm + 20));
              setRamp(event.target.checked);
            }}
          />
          <span>Speed up 4 BPM every {RAMP_BARS} bars</span>
        </label>
        {(ramp || targetBpm) && (
          <label className="goal">
            Target
            <select value={goal} onChange={(event) => setGoal(Number(event.target.value))}>
              {[...new Set([goal, ...(targetBpm ? [targetBpm] : []), 80, 100, 120, 140, 160, 180, 200])]
                .sort((a, b) => a - b)
                .map((value) => (
                  <option key={value} value={value}>
                    {value} BPM
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      {!soundOn && <p className="muted small">Sound is off, so only the beat lights run.</p>}
      <div className="row">
        <button className="ghost" onClick={tap}>
          Tap tempo
        </button>
        <button
          className="primary"
          onClick={() => {
            setBeat(0);
            setRunning(!running);
          }}
        >
          {running ? "Stop click" : "Start click"}
        </button>
      </div>
    </div>
  );
}
