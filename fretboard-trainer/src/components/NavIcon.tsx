import type { Dest } from "../router";

const PATHS: Record<Dest | "more", string> = {
  explore: "M5 4v16M12 4v16M19 4v16M3 9h18M3 15h18",
  train: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  practice: "M4 19V9m5.3 10V5m5.4 14v-7M20 19v-4",
  tuner: "M4 17a9 9 0 0 1 16 0M12 17l3.5-6M12 5v2",
  scales: "M4 18h4v-4h4v-4h4V6h4",
  chords: "M6 4h12v16H6zM10 4v16M14 4v16M6 9.5h12M6 15h12",
  circle: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v4M21 12h-4M12 21v-4M3 12h4",
  tabs: "M4 6h16M4 10h16M4 14h16M4 18h16",
  progress: "M4 17l5-5 4 3 7-8M15 7h5v5",
  metronome: "M6 20h12l-4-16h-4zM12 16l6-9",
  more: "M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z",
};

export function NavIcon({ name }: { name: Dest | "more" }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
