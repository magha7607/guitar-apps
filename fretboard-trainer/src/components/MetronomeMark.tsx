export function MetronomeIcon() {
  return (
    <svg className="metro-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M7.2 20.2h9.6L19.4 5.2H4.6L7.2 20.2Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M12 16.4V7.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12 8.1 16.6 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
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
