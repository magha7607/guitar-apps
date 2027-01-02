// Small geometry helpers. Points are [x, z].
export const area = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
export const bbox = (r) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; };
export function centroid(r) {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const k = r[j][0] * r[i][1] - r[i][0] * r[j][1]; a += k; cx += (r[j][0] + r[i][0]) * k; cz += (r[j][1] + r[i][1]) * k; }
  if (Math.abs(a) < 1e-9) return r[0];
  return [cx / (3 * a), cz / (3 * a)];
}
export function inside([x, z], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
export function segDist([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const length = (l) => l.reduce((s, p, i) => (i ? s + dist(p, l[i - 1]) : 0), 0);

export function simplify(l, tol) {
  if (l.length < 3) return l;
  const keep = new Uint8Array(l.length); keep[0] = keep[l.length - 1] = 1;
  const st = [[0, l.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = tol, k = -1;
    for (let i = a + 1; i < b; i++) { const d = segDist(l[i], l[a], l[b]); if (d > m) { m = d; k = i; } }
    if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return l.filter((_, i) => keep[i]);
}
export function simplifyRing(r, tol) {
  let far = 0; r.forEach((p, i) => { if (dist(p, r[0]) > dist(r[far], r[0])) far = i; });
  return [...simplify(r.slice(0, far + 1), tol).slice(0, -1), ...simplify([...r.slice(far), r[0]], tol).slice(0, -1)];
}
/** Sutherland–Hodgman clip of a ring to [x0,z0,x1,z1]. */
export function clipRing(r, [x0, z0, x1, z1]) {
  for (const [ax, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const out = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], ia = (a[ax] - v) * s >= 0, ib = (b[ax] - v) * s >= 0;
      if (ia) out.push(a);
      if (ia !== ib) { const t = (v - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    r = out;
    if (!r.length) break;
  }
  return r;
}
export function clipLine(l, [x0, z0, x1, z1]) {
  const out = []; let cur = null;
  for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1], dx = l[i][0] - ax, dz = l[i][1] - az;
    let t0 = 0, t1 = 1, ok = true;
    for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dz, az - z0], [dz, z1 - az]]) {
      if (p === 0) { if (q < 0) ok = false; continue; }
      const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (!ok || t0 > t1) { cur = null; continue; }
    const A = [ax + dx * t0, az + dz * t0], B = [ax + dx * t1, az + dz * t1];
    if (!cur || t0 > 0) { cur = [A]; out.push(cur); }
    cur.push(B);
    if (t1 < 1) cur = null;
  }
  return out;
}
/** Join open ways end to end. */
export function join(lines, tol = 0.01) {
  const pool = lines.filter((l) => l.length > 1).map((l) => [...l]), out = [];
  while (pool.length) {
    let cur = pool.pop(), grew = true;
    while (grew && dist(cur[0], cur.at(-1)) > tol) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const l = pool[i];
        if (dist(cur.at(-1), l[0]) <= tol) cur = cur.concat(l.slice(1));
        else if (dist(cur.at(-1), l.at(-1)) <= tol) cur = cur.concat(l.slice(0, -1).reverse());
        else if (dist(cur[0], l.at(-1)) <= tol) cur = l.concat(cur.slice(1));
        else if (dist(cur[0], l[0]) <= tol) cur = l.slice(1).reverse().concat(cur);
        else continue;
        pool.splice(i, 1); grew = true; break;
      }
    }
    out.push(cur);
  }
  return out;
}
/** Minimum-area oriented rectangle: {c, w, d, a}. */
export function obb(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a);
    const [x0, z0, x1, z1] = bbox(r.map(([x, z]) => [x * c + z * s, -x * s + z * c]));
    const A = (x1 - x0) * (z1 - z0);
    if (!best || A < best.A - 1e-6) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; best = { A, c: [mx * c - mz * s, mx * s + mz * c], w: x1 - x0, d: z1 - z0, a }; }
  }
  return best;
}
export const rectRing = ({ c, w, d, a }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [c[0] + (i * w / 2) * Math.cos(a) - (j * d / 2) * Math.sin(a), c[1] + (i * w / 2) * Math.sin(a) + (j * d / 2) * Math.cos(a)]);
