import { FRETS, MARKERS } from "./theory";

export const MARKER_CLEARANCE = 2.5;
export const RING_PAD = 3.2;

export type NeckLayout = {
  orientation: "horizontal" | "vertical";
  frets: number[];
  W: number;
  H: number;
  stringGap: number;
  inlayR: number;
  noteR: number;
  ringR: number;
  center: (s: number, f: number) => { x: number; y: number };
  inlays: (f: number) => { x: number; y: number }[];
};

export function radiiForGap(stringGap: number): { inlayR: number; noteR: number; ringR: number } {
  const half = Math.max(6, stringGap / 2);
  const budget = Math.max(5, half - MARKER_CLEARANCE - 1);
  // Compact necks give up inlay and ring space so note labels stay readable.
  const compact = budget < 18;
  let inlayR = Math.min(7.4, Math.max(2, budget * (compact ? 0.18 : 0.3)));
  let ringR = Math.min(budget - inlayR, 18.5);
  let noteR = Math.min(15.5, Math.max(4.8, ringR - (compact ? 1.6 : RING_PAD)));
  if (noteR + 1.6 > ringR) ringR = noteR + 1.6;
  if (ringR + inlayR > budget) {
    const scale = budget / (ringR + inlayR);
    ringR *= scale;
    inlayR *= scale;
    noteR = Math.max(4.2, ringR - Math.min(RING_PAD, ringR * 0.28));
  }
  return { inlayR, noteR, ringR };
}

export function horizontalFrame(width: number, height: number, frets: number[]) {
  const shown = frets.length ? frets : [...FRETS];
  const W = Math.max(320, width);
  const H = Math.min(Math.max(140, height), Math.max(240, Math.round(width * 0.42)));
  const compact = H < 210;
  const left = compact ? 40 : 46;
  const right = W - (compact ? 10 : 14);
  const top = compact ? 8 : 22;
  const bottom = H - (compact ? 16 : 24);
  const openW = Math.min(72, Math.max(48, W * 0.06));
  const nutX = shown[0] === 0 ? left + openW : left;
  const played = shown.filter((f) => f > 0);
  const fw = played.length ? (right - nutX) / played.length : right - nutX;
  const gap = (bottom - top) / 6;
  return { W, H, left, right, top, bottom, openW, nutX, played, fw, gap, compact };
}

export function layoutNeck(
  orientation: "horizontal" | "vertical",
  width: number,
  height: number,
  frets: number[] = [...FRETS],
): NeckLayout {
  const shown = frets.length ? frets : [...FRETS];
  if (orientation === "horizontal") {
    const frame = horizontalFrame(width, height, shown);
    const { W, H, left, openW, nutX, played, fw, gap, top } = frame;
    const sy = (s: number) => top + gap * (5 - s + 0.5);
    const fx = (f: number) => (f === 0 ? left + openW / 2 : nutX + fw * (played.indexOf(f) + 0.5));
    const radii = radiiForGap(gap);
    return {
      orientation,
      frets: shown,
      W,
      H,
      stringGap: gap,
      ...radii,
      center: (s, f) => ({ x: fx(f), y: sy(s) }),
      inlays: (f) => {
        if (f !== 12 && !MARKERS.includes(f as (typeof MARKERS)[number])) return [];
        if (!shown.includes(f)) return [];
        const x = fx(f);
        if (f === 12) return [{ x, y: (sy(1) + sy(2)) / 2 }, { x, y: (sy(3) + sy(4)) / 2 }];
        return [{ x, y: (sy(2) + sy(3)) / 2 }];
      },
    };
  }

  const W = Math.max(260, width);
  const header = 24;
  const H = Math.max(header + shown.length * 28 + 8, height);
  const left = 28;
  const right = W - 8;
  const rh = (H - header - 6) / shown.length;
  const cw = (right - left) / 6;
  const sx = (s: number) => left + cw * (s + 0.5);
  const topOf = (f: number) => header + shown.indexOf(f) * rh;
  const cy = (f: number) => topOf(f) + rh * 0.55;
  const radii = { ...radiiForGap(cw) };
  const rowCap = Math.max(4.2, rh / 2 - 1.5);
  if (radii.ringR > rowCap) {
    const scale = rowCap / radii.ringR;
    radii.ringR = rowCap;
    radii.noteR = Math.max(4, radii.noteR * scale);
    radii.inlayR = Math.max(2, radii.inlayR * scale);
  }
  return {
    orientation,
    frets: shown,
    W,
    H,
    stringGap: cw,
    ...radii,
    center: (s, f) => ({ x: sx(s), y: cy(f) }),
    inlays: (f) => {
      if (f !== 12 && !MARKERS.includes(f as (typeof MARKERS)[number])) return [];
      if (!shown.includes(f)) return [];
      const y = cy(f);
      if (f === 12) return [{ x: (sx(1) + sx(2)) / 2, y }, { x: (sx(3) + sx(4)) / 2, y }];
      return [{ x: (sx(2) + sx(3)) / 2, y }];
    },
  };
}

export function markerClearance(
  layout: NeckLayout,
  s: number,
  f: number,
): { distance: number; required: number; clear: boolean } | null {
  const dots = layout.inlays(f);
  if (!dots.length) return null;
  const c = layout.center(s, f);
  let nearest = Infinity;
  for (const dot of dots) {
    nearest = Math.min(nearest, Math.hypot(c.x - dot.x, c.y - dot.y));
  }
  const required = layout.ringR + layout.inlayR + MARKER_CLEARANCE;
  return { distance: nearest, required, clear: nearest + 0.01 >= required };
}

export function allMarkerPairsClear(layout: NeckLayout): boolean {
  for (const f of layout.frets) {
    if (!layout.inlays(f).length) continue;
    for (let s = 0; s < 6; s++) {
      const check = markerClearance(layout, s, f);
      if (check && !check.clear) return false;
    }
  }
  return true;
}
