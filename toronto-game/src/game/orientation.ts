import type { Vec2 } from "./types";

// World axes: +z is north. Three.js is right-handed, so facing north puts
// east on the -x side. yaw 0 faces north and positive yaw turns toward +x.

/** Unit direction for movement input. `right` is +1 for D, `forward` is +1 for W. */
export function moveDirection(yaw: number, right: number, forward: number): Vec2 {
  const len = Math.hypot(right, forward);
  if (len === 0) return { x: 0, z: 0 };
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const r = right / len;
  const f = forward / len;
  return { x: f * sin - r * cos, z: f * cos + r * sin };
}

/** Projects a world point onto a north-up, east-right minimap. */
export function toMinimap(x: number, z: number, width: number, height: number): { x: number; y: number } {
  return {
    x: ((80 - x) / 260) * width,
    y: height - ((z + 50) / 250) * height,
  };
}

/** Canvas rotation (clockwise) for an up-pointing arrow showing `yaw`. */
export function minimapArrowRotation(yaw: number): number {
  return -yaw;
}
