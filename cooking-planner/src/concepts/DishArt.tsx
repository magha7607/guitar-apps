import type { Cuisine } from "../lib/types";

const PALETTE: Record<Cuisine, [string, string, string]> = {
  pakistani: ["#C9842A", "#7A2E2A", "#F3D7A1"],
  indian: ["#D06A2B", "#8C3A1E", "#F6C98A"],
  italian: ["#C44536", "#3F6B45", "#F0D7A8"],
  mexican: ["#D4572A", "#2F6B4F", "#F2C14E"],
  "middle-eastern": ["#C9842A", "#3E5C4A", "#E7D3A1"],
  "east-asian": ["#B5523A", "#2F4A3C", "#E8D7B0"],
  mediterranean: ["#3F6F8C", "#C9842A", "#E7E0C8"],
  american: ["#B5523A", "#C9A15B", "#F0E2C4"],
  canadian: ["#8C3A2A", "#C9A15B", "#E7D7B8"],
};

export function DishArt({ cuisine, title }: { cuisine: Cuisine; title: string }) {
  const [a, b, c] = PALETTE[cuisine];
  return (
    <svg className="dish-art" viewBox="0 0 160 120" role="img" aria-label={`${title} illustration`}>
      <rect width="160" height="120" rx="18" fill={c} />
      <ellipse cx="80" cy="78" rx="52" ry="16" fill={b} opacity="0.25" />
      <ellipse cx="80" cy="62" rx="46" ry="28" fill="#fffaf2" />
      <ellipse cx="80" cy="62" rx="34" ry="20" fill={a} />
      <circle cx="68" cy="58" r="6" fill={b} />
      <circle cx="86" cy="64" r="5" fill={c} />
      <circle cx="78" cy="54" r="4" fill="#fffaf2" opacity="0.8" />
      <path d="M104 40c8 2 12 10 8 16" fill="none" stroke={b} strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
