// Areas covered by the game. Boxes are [south, west, north, east].
export const REGION_BOX = [43.6, -79.55, 43.95, -78.85];

/**
 * origin: [lat, lon] of the local (0, 0). tilt: degrees the street grid leans west of north.
 * scale: game units per real metre. bounds: playable [x0, z0, x1, z1] in local units.
 * offset: where the area sits in the shared game world.
 * squeeze: bands [z0, z1, k] of uncompressed local z that are shortened by k.
 */
export const AREAS = [
  { id: "downtown", box: [43.628, -79.402, 43.664, -79.368], origin: [43.648, -79.382], tilt: 16.8, scale: 0.2, bounds: [-184, -200, 112, 240], offset: [0, 0], highway: "Gardiner Expressway" },
  { id: "ridge", box: [43.868, -79.452, 43.884, -79.424], origin: [43.8755, -79.4335], tilt: 9.5, scale: 0.2, bounds: [-136, -104, 128, 100], offset: [0, -3000] },
  // Downtown Whitby and Port Whitby are 3 km apart, so the stretch between them is shortened.
  { id: "whitby", box: [43.846, -78.952, 43.886, -78.926], origin: [43.8798, -78.942], tilt: 17.3, scale: 0.2, bounds: [-124, -64, 64, 330], offset: [3000, 0], highway: "Highway 401", squeeze: [[64, 272, 0.08], [350, 420, 0.35]] },
];

export function projector(a) {
  const [la0, lo0] = a.origin, kx = 111320 * Math.cos((la0 * Math.PI) / 180), kz = 110574;
  const t = (a.tilt * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return (lat, lon) => {
    const e = (lon - lo0) * kx, n = (lat - la0) * kz;
    // Rotate clockwise by tilt so that grid north points to -z.
    const x = (e * c + n * s) * a.scale;
    let z = -(n * c - e * s) * a.scale;
    let cut = 0;
    for (const [z0, z1, k] of a.squeeze ?? []) cut += Math.max(0, Math.min(z, z1) - z0) * (1 - k);
    z -= cut;
    return [x, z];
  };
}
