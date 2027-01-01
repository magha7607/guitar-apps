export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <rect x="4" y="8" width="32" height="24" rx="3" fill="#2a1c14" stroke="#d8ab63" strokeWidth="1.2" />
      <line x1="10" y1="12" x2="10" y2="28" stroke="#e2c79a" strokeWidth="1.6" />
      <line x1="16" y1="12" x2="16" y2="28" stroke="#e2c79a" strokeWidth="1.3" />
      <line x1="22" y1="12" x2="22" y2="28" stroke="#eceeef" strokeWidth="1" />
      <line x1="28" y1="12" x2="28" y2="28" stroke="#eceeef" strokeWidth="0.8" />
      <circle cx="20" cy="20" r="2.4" fill="#f3ead6" />
    </svg>
  );
}
