import { useEffect, useRef, useState, type ReactNode } from "react";
import { clampBpm, metronome } from "../audio/metronome";
import { toggleMetronome, useMetroRunning, usePrefs, type SetStore } from "../hooks";
import { shareOrCopy, type SharePayload, type ShareResult } from "../share";
import { MetronomeMark } from "./MetronomeMark";

export function Chip({ on, onClick, children, label, disabled }: { on?: boolean; onClick: () => void; children: ReactNode; label?: string; disabled?: boolean }) {
  return (
    <button type="button" className="chip" aria-pressed={on} aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

export function ChipGroup({ label, children, scroll }: { label: string; children: ReactNode; scroll?: boolean }) {
  return (
    <div className={scroll ? "chips chip-scroll" : "chips"} role="group" aria-label={label}>
      {children}
    </div>
  );
}

export function MetroButton({ primary, start = "Start metronome", stop = "Pause metronome", before }: { primary?: boolean; start?: string; stop?: string; before?: () => void }) {
  const running = useMetroRunning();
  return (
    <button
      type="button"
      className={primary ? "primary" : "quiet"}
      onClick={() => {
        if (!running) before?.();
        toggleMetronome();
      }}
    >
      <MetronomeMark label={running ? stop : start} />
    </button>
  );
}

export function setTempo(setPrefs: (p: { metroBpm: number }) => void, bpm: number) {
  const next = clampBpm(bpm);
  metronome.setBpm(next);
  setPrefs({ metroBpm: next });
}

export function TempoStepper({ bpm, setStore, step = 5 }: { bpm: number; setStore: SetStore; step?: number }) {
  const setPrefs = usePrefs(setStore);
  return (
    <div className="stepper" role="group" aria-label="Tempo">
      <button type="button" className="chip" aria-label={`Slower by ${step} BPM`} onClick={() => setTempo(setPrefs, bpm - step)}>−</button>
      <output aria-live="polite">{bpm} BPM</output>
      <button type="button" className="chip" aria-label={`Faster by ${step} BPM`} onClick={() => setTempo(setPrefs, bpm + step)}>+</button>
    </div>
  );
}

export function TabBlock({ text, label }: { text: string; label: string }) {
  return (
    <pre className="tab-block" tabIndex={0} role="group" aria-label={label}>
      {text}
    </pre>
  );
}

const SHARE_MESSAGE: Record<ShareResult, string> = {
  shared: "",
  cancelled: "",
  copied: "Link copied",
  failed: "Couldn't copy. Share trainer.murtazaagha.com",
};

export function ShareIcon() {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M8 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ShareButton({ payload, label = "Share", compact }: { payload: () => SharePayload; label?: string; compact?: boolean }) {
  const [message, setMessage] = useState("");
  const timer = useRef<number>(0);
  const busy = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onClick = async () => {
    if (busy.current) return;
    busy.current = true;
    const result = await shareOrCopy(payload());
    busy.current = false;
    window.clearTimeout(timer.current);
    setMessage(SHARE_MESSAGE[result]);
    if (SHARE_MESSAGE[result]) timer.current = window.setTimeout(() => setMessage(""), result === "failed" ? 6000 : 2600);
  };
  return (
    <>
      <button type="button" className={compact ? "icon-btn share-btn" : "quiet share-btn"} aria-label={compact ? label : undefined} onClick={() => void onClick()}>
        <ShareIcon />
        {compact ? null : <span>{label}</span>}
      </button>
      <span className={message ? "toast" : "sr-only"} role="status">{message}</span>
    </>
  );
}
