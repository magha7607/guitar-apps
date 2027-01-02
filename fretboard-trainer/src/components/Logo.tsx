/** Same mark as the app icons drawn by build/brand-assets.mjs. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="logo-wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3A2114" /><stop offset=".5" stopColor="#6E3F25" /><stop offset="1" stopColor="#341D12" />
        </linearGradient>
      </defs>
      <rect x="11" y="6" width="42" height="52" rx="6" fill="url(#logo-wood)" stroke="#D8AB63" strokeWidth="2" />
      <path d="M12 23h40M12 41h40" stroke="#D9D6CF" strokeWidth="2.2" />
      <path d="M22 7v50" stroke="#E2C79A" strokeWidth="3" />
      <path d="M32 7v50" stroke="#E2C79A" strokeWidth="2.2" />
      <path d="M42 7v50" stroke="#ECEEEF" strokeWidth="1.6" />
      <circle cx="22" cy="32" r="8" fill="#D8AB63" stroke="#1A140C" strokeWidth="1.8" />
      <circle cx="42" cy="14.8" r="6.8" fill="#38D9B4" stroke="#1A140C" strokeWidth="1.8" />
      <circle cx="22" cy="32" r="2.6" fill="#1A140C" />
    </svg>
  );
}
