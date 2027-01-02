export function MetronomeIcon() {
  return (
    <svg className="metro-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M6 20.2h12L14.2 4H9.8Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M12 16.4V8" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="m12 16.4 6-9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="12" cy="16.6" r="1.35" fill="currentColor" />
      <path d="M6.2 20.2h11.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function MetronomeMark({ label = "Metronome" }: { label?: string }) {
  return (
    <span className="metro-mark">
      <MetronomeIcon />
      <span>{label}</span>
    </span>
  );
}
