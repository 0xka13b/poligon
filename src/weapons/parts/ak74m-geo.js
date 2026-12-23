// Helpers for the AK-74M: ring skins (ribbed covers, swelling handguards, curved magazines), bent strips, rivets.
import * as THREE from 'three';
import * as K from '../kit.js';
const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-7;
/** Drop whole rows and columns of a ring grid that lie on the straight line between their kept neighbours: even sampling costs nothing where the surface is flat. */
export function thin(rings, tol = 3e-5, wt = 0.12) {
  const keep = (n, m, at) => {
    const on = (a, b, i) => { for (let j = 0; j < m; j++) { const A = at(a, j), B = at(b, j), P = at(i, j), x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], u = P[0] - A[0], v = P[1] - A[1], w = P[2] - A[2], l = x * x + y * y + z * z, t = l > 1e-14 ? Math.max(0, Math.min(1, (u * x + v * y + w * z) / l)) : 0, q = (A[3] ?? 0) * (1 - t) + (B[3] ?? 0) * t; if ((u - x * t) ** 2 + (v - y * t) ** 2 + (w - z * t) ** 2 > tol * tol || Math.abs((P[3] ?? 0) - q) > wt) return false; } return true; };
    const K = [0]; let a = 0; while (a < n - 1) { let b = a + 1; grow: while (b < n - 1) { for (let i = a + 1; i <= b; i++) if (!on(a, b + 1, i)) break grow; b++; } K.push(b); a = b; } return K;
  };
  const R = keep(rings.length, rings[0].length, (i, j) => rings[i][j]), r = R.map((i) => rings[i]), C = keep(r[0].length, r.length, (i, j) => r[j][i]); return r.map((q) => C.map((j) => q[j]));
}
/** Closed mesh through rings of equal length. point = [x,y,z,wear?] */
export function skin(rings0, { crease = 40, capA = true, capB = true } = {}) {
  const rings = thin(rings0);
  const d = [], w = [], n = rings[0].length;
  const tri = (a, b, c) => { if (same(a, b) || same(b, c) || same(a, c)) return; for (const p of [a, b, c]) { d.push(p[0], p[1], p[2]); w.push(p[3] ?? 0); } };
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, A = rings[i], B = rings[i + 1]; tri(A[j], A[k], B[k]); tri(A[j], B[k], B[j]); }
  const cap = (r0, rev) => {
    const r = r0.filter((p, i) => !same(p, r0[(i + 1) % n])); let nx = 0, ny = 0, nz = 0;
    r.forEach((p, i) => { const q = r[(i + 1) % r.length]; nx += (p[1] - q[1]) * (p[2] + q[2]); ny += (p[2] - q[2]) * (p[0] + q[0]); nz += (p[0] - q[0]) * (p[1] + q[1]); });
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), m = az >= ax && az >= ay ? [0, 1, nz] : ay >= ax ? [2, 0, ny] : [1, 2, nx];
    let c = r.map((p) => new THREE.Vector2(p[m[0]], p[m[1]])), idx = r.map((_, i) => i); if (m[2] < 0) { c.reverse(); idx.reverse(); }
    for (const [a, b, e] of THREE.ShapeUtils.triangulateShape(c, [])) { const t = [r[idx[a]], r[idx[b]], r[idx[e]]]; if ((m[2] < 0) !== rev) t.reverse(); tri(...t); }
  };
  if (capA) cap(rings[0], true); if (capB) cap(rings.at(-1), false);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(w), 1));
  if (K.signedVolume(g) < 0) for (const a of [g.attributes.position, g.attributes.wear]) { const s = a.itemSize, A = a.array; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const t = A[(i + 1) * s + c]; A[(i + 1) * s + c] = A[(i + 2) * s + c]; A[(i + 2) * s + c] = t; } }
  return K.prep(g, { crease });
}
/** Fillet an OPEN polyline of [a,b,r?]; every radius gives exactly n+1 points so sections stay compatible. Bend points get wear w. */
export function fil(P, n = 5) {
  const out = [];
  P.forEach((p, i) => {
    const r = p[2] ?? 0; if (!r || i === 0 || i === P.length - 1) { out.push([p[0], p[1], p[3] ?? 0]); return; }
    const A = P[i - 1], B = P[i + 1]; let ax = A[0] - p[0], ay = A[1] - p[1], bx = B[0] - p[0], by = B[1] - p[1]; const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb;
    const th = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))), t = Math.min(r / Math.tan(th / 2), la * 0.49, lb * 0.49);
    for (let k = 0; k <= n; k++) { const u = k / n, v = 1 - u; out.push([p[0] + ax * t * v * v + bx * t * u * u, p[1] + ay * t * v * v + by * t * u * u, p[3] ?? 0]); }
  }); return out;
}
/** right half (top centre -> bottom centre) mirrored into a closed [x,y,wear] section */
export const mirror = (h) => [...h, ...h.slice().reverse().filter((p) => Math.abs(p[0]) > 1e-6).map((p) => [-p[0], p[1], p[2]])];
export const ringZ = (sec, z, shear = 0) => sec.map((p) => [p[0], p[1], z + (typeof shear === 'function' ? shear(p[1]) : shear * p[1]), p[2] ?? 0]);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const zs = (a, b, n, extra = []) => [...Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), ...extra.filter((z) => z > Math.min(a, b) && z < Math.max(a, b))].sort((p, q) => p - q).filter((z, i, A) => !i || z - A[i - 1] > 2e-5);
/** piecewise-linear table lookup: T = [[x, v], ...] ascending */
export const tab = (T) => (x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], ss(0, 1, (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])) * 0.5 + 0.5 * (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T.at(-1)[1]; };
/** bent sheet strip: path [z,y] smoothed, thickness th in the side plane, width across x */
export function strip(path, th, width, { x = 0, n = 40, bevel = 0.0004, tension = 0.4, taper = null, smooth = true } = {}) {
  const c = new THREE.CatmullRomCurve3(path.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'catmullrom', tension), P = smooth ? c.getSpacedPoints(n) : c.points, L = [], R = [];
  P.forEach((p, i) => { const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), h = th / 2 * (taper ? taper(i / (P.length - 1)) : 1); L.push([p.x - dy / l * h, p.y + dx / l * h]); R.push([p.x + dy / l * h, p.y - dx / l * h]); });
  return K.side([...L, ...R.reverse()], width, { x, bevel });
}
/** domed rivet head on a side wall; sgn +1 = right */
export function rivet(sgn, x, y, z, r = 0.0029, h = 0.0010) {
  const g = K.lathe([[-0.0004, 0], [-0.0004, r], [h * 0.35, r * 0.96], [h * 0.75, r * 0.7], [h, r * 0.35], [h * 1.04, 0]], { seg: 20, crease: 60 }); soft(g, 0.35); return K.xf(g, { r: [0, 90 * sgn, 0], p: [sgn * x, y, z] });
}
/** flat pin head with a chamfer and centre dimple */
export function pinHead(sgn, x, y, z, r = 0.0027, h = 0.0012) { return K.xf(K.lathe([[-0.0004, 0], [-0.0004, r], [h - 0.0004, r], [h, r - 0.0004], [h, r * 0.42], [h - 0.0005, r * 0.3], [h - 0.0005, 0]], { seg: 20 }), { r: [0, 90 * sgn, 0], p: [sgn * x, y, z] }); }
/** annulus sector in the XY plane swept along z (sight ears, hoods); angles in degrees */
export function arcWall(ro, ri, a0, a1, z0, z1, { p = [0, 0], n = 22, bevel = 0.0004 } = {}) {
  const pt = (r, a) => [p[0] + Math.cos(a * Math.PI / 180) * r, p[1] + Math.sin(a * Math.PI / 180) * r], P = [];
  for (let i = 0; i <= n; i++) P.push(pt(ro, lerp(a0, a1, i / n))); for (let i = n; i >= 0; i--) P.push(pt(ri, lerp(a0, a1, i / n)));
  return K.front(P, z0, z1, { bevel });
}
/** magazine frame: s = distance down the curved spine, u = rearward, x = right */
export function magFrame({ z0, y0, straight, R }) { return (s, u, x, w = 0) => { const f = Math.max(0, s - straight) / R, c = Math.cos(f), q = Math.sin(f), y = y0 - Math.min(s, straight) - R * q, z = z0 - R * (1 - c); return [x, y - q * u, z + c * u, w]; }; }
/** sweep a [x,u,wear] section along the magazine spine; sec may be a function of s */
export const magSweep = (F, sec, s0, s1, n = 24, o) => skin(zs(s0, s1, n, o?.extra).map((s) => (typeof sec === 'function' ? sec(s) : sec).map((p) => F(s, p[1], p[0], p[2] ?? 0))), o);
/** chamfered bar for magSweep with tapered ends: raised rib of width w, height h on the side wall */
export const magRib = (F, sgn, x, u, w, h, s0, s1, n = 20) => { const e = 0.0014, sec = (s) => { const k = Math.min(1, Math.min(s - s0, s1 - s) / e), H = Math.max(h * k, 0.00002); return [[sgn * (x - 0.0006), u - w / 2], [sgn * (x + H * 0.55), u - w / 2, 0.4], [sgn * (x + H), u - w / 2 + H * 0.6, 1], [sgn * (x + H), u + w / 2 - H * 0.6, 1], [sgn * (x + H * 0.55), u + w / 2, 0.4], [sgn * (x - 0.0006), u + w / 2]]; }; return magSweep(F, sec, s0, s1, n, { extra: [s0 + e, s1 - e] }); };
/** tone down edge wear on broad or sheltered bevels */
export const soft = (g, k = 0.5) => { for (const q of [g].flat(9)) { const a = q.attributes.wear.array; for (let i = 0; i < a.length; i++) a[i] *= k; } return g; };
