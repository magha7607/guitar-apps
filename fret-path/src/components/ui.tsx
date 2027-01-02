"use client";

import { useEffect, useRef, useState } from "react";
import { playSound, setMetronome, startMetronome, stopMetronome, stopPlayback } from "@/lib/audio";
import type { Sound } from "@/lib/exercises";
import { share, type SharePayload, type ShareResult } from "@/lib/share";
import { MAX_BPM, MIN_BPM, clampBpm } from "@/lib/tempo";

export function ShareButton({ payload, label = "Share" }: { payload: SharePayload; label?: string }) {
  const [result, setResult] = useState<ShareResult | null>(null);
  useEffect(() => {
    if (result !== "copied") return;
    const t = setTimeout(() => setResult(null), 4000);
    return () => clearTimeout(t);
  }, [result]);
  return (
    <div className="share">
      <button type="button" className="ghost wide" onClick={async () => setResult(await share(payload, navigator))}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
        {result === "copied" ? "Link copied" : label}
      </button>
      <p className="share-status" role="status">
        {result === "copied" ? "Copied to your clipboard. Paste it anywhere." : result === "manual" ? "Copy this to share:" : ""}
      </p>
      {result === "manual" && (
        <input className="share-field" readOnly aria-label="Text to share" value={`${payload.text} ${payload.url}`} onFocus={(e) => e.target.select()} autoFocus />
      )}
    </div>
  );
}

export function PlayButton({ sound, label, soundOn, autoPlay = false, onStep }: {
  sound: Sound[];
  label: string;
  soundOn: boolean;
  autoPlay?: boolean;
  /** Follows playback step by step and turns the button into a stop control. */
  onStep?: (step: number | null) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mounted = useRef(true);
  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  const stop = () => {
    clear();
    stopPlayback();
    setPlaying(false);
    onStep?.(null);
  };
  const start = async () => {
    clear();
    const length = await playSound(sound);
    if (!length || !mounted.current) return;
    setPlaying(true);
    if (onStep) sound.forEach((e, i) => timers.current.push(setTimeout(() => onStep(i), e.at * 1000 + 50)));
    timers.current.push(setTimeout(() => { setPlaying(false); onStep?.(null); }, length * 1000));
  };
  useEffect(() => {
    mounted.current = true;
    if (autoPlay && soundOn) void start();
    return () => {
      mounted.current = false;
      clear();
      stopPlayback();
    };
    // Runs once per mount. Parents key this component by exercise.
  }, []);
  if (!soundOn) return <p className="muted small center">Sound is off. You can turn it on in the You tab.</p>;
  const stoppable = playing && Boolean(onStep);
  return (
    <button type="button" className="ghost wide" onClick={() => (stoppable ? stop() : void start())}>
      <span aria-hidden="true">{stoppable ? "■" : "▶"}</span> {stoppable ? "Stop" : label}
    </button>
  );
}

export function useMetronome(bpm: number, subdivision = 1, onBeat?: (beat: number) => void) {
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0);
  const cb = useRef(onBeat);
  useEffect(() => {
    cb.current = onBeat;
  });
  useEffect(() => setMetronome(bpm, subdivision), [bpm, subdivision]);
  useEffect(() => () => stopMetronome(), []);
  const stop = () => {
    stopMetronome();
    setRunning(false);
    setBeat(0);
  };
  const start = () => {
    setRunning(true);
    setBeat(0);
    void startMetronome(bpm, (b) => { setBeat(b); cb.current?.(b); }, subdivision);
  };
  return { running, beat, stop, toggle: running ? stop : start };
}

export function TempoControl({ bpm, setBpm }: { bpm: number; setBpm: (bpm: number) => void }) {
  const set = (v: number) => setBpm(clampBpm(v));
  return (
    <div className="tempo">
      <div className="bpm-row">
        <button type="button" className="icon-btn" onClick={() => set(bpm - 4)} disabled={bpm <= MIN_BPM} aria-label="Slower">−</button>
        <output className="bpm" aria-live="polite"><strong>{bpm}</strong> BPM</output>
        <button type="button" className="icon-btn" onClick={() => set(bpm + 4)} disabled={bpm >= MAX_BPM} aria-label="Faster">+</button>
      </div>
      <input type="range" min={MIN_BPM} max={MAX_BPM} value={bpm} onChange={(e) => set(Number(e.target.value))} aria-label="Tempo" aria-valuetext={`${bpm} beats per minute`} />
    </div>
  );
}

export function Beats({ beat, running }: { beat: number; running: boolean }) {
  return (
    <div className="beats" role="img" aria-label={running ? "Metronome running" : "Metronome stopped"}>
      {[0, 1, 2, 3].map((i) => <span key={i} className={running && beat % 4 === i ? "on" : ""}>{i + 1}</span>)}
    </div>
  );
}

export function Metronome({ bpm, setBpm }: { bpm: number; setBpm: (bpm: number) => void }) {
  const metro = useMetronome(bpm);
  return (
    <div className="card">
      <TempoControl bpm={bpm} setBpm={setBpm} />
      <Beats beat={metro.beat} running={metro.running} />
      <button type="button" className="ghost wide" onClick={metro.toggle}>{metro.running ? "Stop click" : "Start click"}</button>
    </div>
  );
}
