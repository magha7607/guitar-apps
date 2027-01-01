import { describe, expect, it } from "vitest";
import { allMarkerPairsClear, layoutNeck, markerClearance } from "../src/music/neckGeometry";

const sizes: [number, number][] = [
  [360, 280],
  [390, 520],
  [844, 180],
  [1024, 320],
  [1440, 420],
];

describe("fret markers never cover inlays", () => {
  it("keeps every string clear of single and double dots on horizontal necks", () => {
    for (const [w, h] of sizes) {
      const layout = layoutNeck("horizontal", w, h);
      expect(allMarkerPairsClear(layout)).toBe(true);
      const d5 = markerClearance(layout, 2, 5);
      expect(d5?.clear).toBe(true);
      expect(d5!.distance).toBeGreaterThan(d5!.required);
    }
  });

  it("keeps every string clear of inlays on vertical necks", () => {
    for (const [w, h] of sizes) {
      const layout = layoutNeck("vertical", w, Math.max(h, 520));
      expect(allMarkerPairsClear(layout)).toBe(true);
      const d5 = markerClearance(layout, 2, 5);
      expect(d5?.clear).toBe(true);
    }
  });

  it("places the fret-5 dot between the D and G strings, not on the D string", () => {
    const layout = layoutNeck("horizontal", 1200, 320);
    const dot = layout.inlays(5)[0];
    const d = layout.center(2, 5);
    const g = layout.center(3, 5);
    expect(dot.y).toBeGreaterThan(Math.min(d.y, g.y));
    expect(dot.y).toBeLessThan(Math.max(d.y, g.y));
    expect(Math.abs(dot.y - d.y)).toBeGreaterThan(layout.ringR);
  });
});
