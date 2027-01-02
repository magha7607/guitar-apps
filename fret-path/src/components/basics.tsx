export function Bar({ value, max, label, tone = "" }: { value: number; max: number; label: string; tone?: string }) {
  const clamped = Math.max(0, Math.min(max, value));
  return (
    <div className={`bar ${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={clamped}>
      <span style={{ width: `${max ? (clamped / max) * 100 : 0}%` }} />
    </div>
  );
}

export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
