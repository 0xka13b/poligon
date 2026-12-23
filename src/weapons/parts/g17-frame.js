/**
 * Moulded polymer frame of the G17 as ONE continuous skin. Authored in MILLIMETRES, [z, y] silhouette, returned in metres.
 * The silhouette is inflated: rd = how far the edge rounding reaches inward, rx = how much of the half-width it eats.
 * halfW(z, y, side) gives the half-width in between, so the guard, grip, rail and recesses flow out of the same moulding.
 */
import * as THREE from 'three';
import * as K from '../kit.js';
const MM = 0.001, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export const TAN = Math.tan(22 * Math.PI / 180);

// [z, y, corner radius, rd, rx, tag of the edge that follows]
// finger grooves: a straight 21 degree strap with two swells. It runs past the floor line and is cut there, so the section stays round to the very edge.
const STRAP = 12, FLOOR = [[39.6, -113.4], [86.6, -107.2]], floorY = (z) => FLOOR[0][1] + (z - FLOOR[0][0]) * (FLOOR[1][1] - FLOOR[0][1]) / (FLOOR[1][0] - FLOOR[0][0]);
const GROOVES = range(-57.5, -136, -1.75).map((y) => [17.4 + (-50 - y) * 0.352 - 2.1 * (Math.exp(-(((y + 73) / 5.4) ** 2)) + Math.exp(-(((y + 92) / 5.4) ** 2))) - 0.5 * ss(-104, -112, y), y, 0, STRAP, 11.2]);
const OUT = [
  [70.4, -11.9, 1.0, 1.0, 1.0, 'top'], [-113.2, -11.9, 0.9, 0.45, 0.45, 'nose'], [-113.2, -23.6, 0, 0.6, 0.6], [-113.2, -30.5, 1.8, 0.7, 0.7],
  [-81.4, -30.5, 0.5, 0.22, 0.22], [-81.4, -27.6, 0, 0.22, 0.22], [-76.4, -27.6, 0, 0.22, 0.22], [-76.4, -30.5, 0.5, 0.22, 0.22],
  [-50.6, -30.9, 5.0, 1.6, 1.8], [-46.3, -45.0, 26, 1.8, 2.0], [-49.6, -60.0, 2.4, 1.2, 1.6], [-40.0, -60.9, 5.0, 2.0, 2.2],
  [2.0, -56.6, 14, 1.8, 2.2], [14.2, -51.4, 6.5, 1.9, 3.0],
  [18.0, -54.6, 0, 6.0, 7.0], ...GROOVES, [56, -170, 30, 11, 10.5],
  [103.0, -160.0, 30, 11, 10.5],
  [85.2, -97.0, 14, 11, 10.5], [79.2, -76.0, 26, STRAP, 11.2], [69.8, -52.0, 30, STRAP, 11], [64.4, -36.0, 15, 10.5, 10], [64.8, -26.2, 9, 7.5, 8.5], [75.0, -20.4, 4.2, 3.0, 5.0], [73.6, -12.5, 3.2, 1.6, 2.8],
];
const HOLE = [[-39.6, -29.8, 5.5, 1.8, 2.4], [7.0, -29.4, 4.5, 1.8, 2.6], [11.0, -40.0, 14, 1.9, 2.8], [9.4, -49.4, 6.5, 1.7, 2.6], [-37.6, -55.4, 7, 1.8, 2.0], [-40.2, -44.0, 24, 1.8, 2.0]];
export const WELL = { x: 11.5, front: [43.8, -112.85], rear: [82.0, -107.81] }, TROUGH = { nose: 8.2, rear: 11.3, step: -2, back: 60, floor: -25 };

/** half-width of the skin before the edge rounding */
export function halfW(z, y, s) {
  let w = mix(12.35, 13.1, ss(-62, -48, z));
  const grip = 14.1 + 0.95 * Math.exp(-(((y + 74) / 24) ** 2)) - 1.0 * ss(-42, -24, y) * ss(34, 58, z), below = ss(-24.5, -35, y);
  w = mix(w, grip, ss(0, 13, z + (y + 40) * 0.25) * below + ss(24, 60, z) * (1 - below) * 0.75);
  if (z > -58) w = mix(w, mix(5.7, 6.5, ss(-30, -47, z)), ss(-25.5, -33.5, y) * (1 - ss(-3, 12, z + (y + 30) * 0.25)));
  if (z < -57) w = y > -23.2 ? w : y > -23.45 ? mix(w, 9.7, (-23.2 - y) / 0.25) : y > -26.1 ? 9.7 : y > -26.35 ? mix(9.7, 11.0, (-26.1 - y) / 0.25) : y > -28.3 ? 11.0 : mix(11.0, 9.5, Math.min(1, (-28.3 - y) / 1.5));
  else if (z < -56.4 && y < -23.2) w = mix(9.7, w, (z + 57) / 0.6);
  const box = (z0, z1, y0, y1, d, e = 0.25) => d * Math.min(1, Math.max(0, Math.min(z - z0, z1 - z, y - y0, y1 - y) / e));
  w -= box(-39.0, -26.8, -19.3, -12.9, 1.5);                              // takedown lever windows
  if (s < 0) w -= 1.75 * ss(-7.0, -5.3, z) * (1 - ss(30.2, 32.2, z)) * ss(-19.6, -18.0, y); // slide stop bed: scooped, open at the top
  const e = Math.hypot((z - 31) / 19, (y + 31.5) / 7.5); w -= 0.6 * (1 - ss(0.1, 1, e)); // thumb rest
  const c = Math.hypot((z - 23) / 11, (y + 44.2) / 9); w -= (s < 0 ? 1.0 : 0.7) * (1 - ss(0.35, 1, c)); // scallop round the magazine catch
  return w;
}
const LZ = [...range(-112, -58, 6), -57, -56.7, -56.4, -53, -50, -47, -44, -42, -39, -38.75, -33, -27.05, -26.8, -23, -18, -12, ...range(-7, -5.2, 0.45), -3, -1, ...range(1, 35, 1.8), 30.2, 32.2, ...range(37, 73, 3), 76, 80, 84], LY = [-12.9, -13.15, -15, ...range(-18, -19.7, -0.4), -19.05, -19.3, -21.5, -23.2, -23.45, -24.7, -26.1, -26.35, -27.4, -28.3, ...range(-29.8, -36, -1.2), ...range(-37.3, -56, -1.8), ...range(-58.5, -118, -3)];
function range(a, b, d) { const o = []; for (let v = a; d > 0 ? v <= b : v >= b; v += d) o.push(v); return o; }

function trace(V, step, ccw) {
  const P = [], n = V.length, put = (z, y, a, tag) => { const l = P.at(-1); if (l && Math.hypot(l.z - z, l.y - y) < 0.02) { l.tag = tag; return; } P.push({ z, y, rd: a[0], rx: a[1], tag }); };
  const cut = V.map((v, i) => { const A = V[(i + n - 1) % n], B = V[(i + 1) % n], a = [A[0] - v[0], A[1] - v[1]], b = [B[0] - v[0], B[1] - v[1]], la = Math.hypot(...a), lb = Math.hypot(...b), th = Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / la / lb))), t = v[2] ? Math.min(v[2] / Math.tan(th / 2), la * 0.49, lb * 0.49) : 0; return { s: [v[0] + a[0] / la * t, v[1] + a[1] / la * t], e: [v[0] + b[0] / lb * t, v[1] + b[1] / lb * t], th, t }; });
  V.forEach((v, i) => {
    const c = cut[i], N = V[(i + 1) % n], d = cut[(i + 1) % n], at = [v[3], v[4]], tag = v[5] ?? 'skin', m = c.t ? Math.max(2, Math.min(12, Math.ceil(Math.max((Math.PI - c.th) / 0.2, c.t * 2 / 2.2)))) : 0;
    for (let k = 0; k < m; k++) { const t = k / m, u = 1 - t; put(u * u * c.s[0] + 2 * u * t * v[0] + t * t * c.e[0], u * u * c.s[1] + 2 * u * t * v[1] + t * t * c.e[1], at, k < m / 2 ? (V[(i + n - 1) % n][5] ?? 'skin') : tag); }
    const L = Math.hypot(d.s[0] - c.e[0], d.s[1] - c.e[1]), q = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < q; k++) { const t = k / q; put(mix(c.e[0], d.s[0], t), mix(c.e[1], d.s[1], t), [mix(v[3], N[3], t), mix(v[4], N[4], t)], tag); }
  });
  let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p.z * q.y - q.z * p.y; });
  if ((A > 0) !== ccw) { const tags = P.map((p) => p.tag); P.reverse(); P.forEach((p, i) => { p.tag = tags[(P.length - 2 - i + P.length) % P.length]; }); }
  P.forEach((p, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length]; let tz = b.z - p.z, ty = b.y - p.y, l = Math.hypot(tz, ty), uz = p.z - a.z, uy = p.y - a.y; const m = Math.hypot(uz, uy); tz = tz / l + uz / m; ty = ty / l + uy / m; l = Math.hypot(tz, ty); p.nz = -ty / l; p.ny = tz / l; });
  return P;
}
const outer = trace(OUT, 2.2, true), hole = trace(HOLE, 2.1, false), RINGS = 5;
const inset = (p, k) => { const th = k / RINGS * Math.PI / 2, d = p.rd * (1 - Math.cos(th)); return [p.z + p.nz * d, p.y + p.ny * d, p.rx * (1 - Math.sin(th))]; };

/** x of the finished skin at [z,y] on side s, including the edge rounding */
export function skinX(z, y, s) {
  let best = 1e9, bp = null; for (const L of [outer, hole]) for (const p of L) { const d = (p.z - z) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; bp = p; } }
  const d = Math.min(1, Math.max(0, ((z - bp.z) * bp.nz + (y - bp.y) * bp.ny) / bp.rd)); return halfW(z, y, s) - bp.rx * (1 - Math.sqrt(1 - (1 - d) ** 2));
}

const slope = (z, y, s, h = 0.12) => [(halfW(z + h, y, s) - halfW(z - h, y, s)) / (2 * h), (halfW(z, y + h, s) - halfW(z, y - h, s)) / (2 * h)];
export function frameSkin() { // skin vertices are [x, y, z, normal]: the analytic normal hides the triangulation of the flats
  const pos = [], wear = [], nrm = [], seg = [], put = (a, b, c, w) => { for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); nrm.push(p[3] ?? 0, p[4] ?? 0, p[5] ?? 0); } wear.push(w, w, w); }, over = (p) => p[1] - floorY(p[2]);
  const tri = (a, b, c, w = 0) => { // everything below the floor line is cut away; the cut is remembered for the rim
    if (a[1] > -100 && b[1] > -100 && c[1] > -100) return put(a, b, c, w); const P = [a, b, c], out = [], cut = [];
    P.forEach((p, i) => { const q = P[(i + 1) % 3], dp = over(p), dq = over(q); if (dp >= 0) out.push(p); if (dp * dq < 0) { const t = dp / (dp - dq), m = p.map((v, k) => v + (q[k] - v) * t); out.push(m); cut.push(m); } });
    for (let i = 1; i < out.length - 1; i++) put(out[0], out[i], out[i + 1], w); if (cut.length === 2) seg.push(cut); };
  const quad = (a, b, c, d, w) => { tri(a, b, c, w); tri(a, c, d, w); };
  // flats: triangulate inside the last ring, then slice along the grid so that halfW can bend and step
  const i2 = [outer, hole].map((L) => L.map((p) => new THREE.Vector2(...inset(p, RINGS)))), all = i2.flat(), faces = THREE.ShapeUtils.triangulateShape(i2[0], [i2[1]]);
  const slice = (polys, ax, lines) => polys.flatMap((poly) => {
    const lo = Math.min(...poly.map((q) => q[ax])), hi = Math.max(...poly.map((q) => q[ax])), out = []; let rest = poly;
    for (const l of [...lines].sort((a, b) => a - b)) { if (l <= lo + 1e-6 || l >= hi - 1e-6) continue; const A = [], B = [];
      rest.forEach((q, i) => { const r = rest[(i + 1) % rest.length], dq = q[ax] - l, dr = r[ax] - l; if (dq <= 0) A.push(q); if (dq >= 0) B.push(q); if (dq * dr < 0) { const t = dq / (dq - dr), m = [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t]; m[ax] = l; A.push(m); B.push(m); } });
      if (A.length > 2) out.push(A); rest = B; }
    if (rest.length > 2) out.push(rest); return out;
  });
  let cells = faces.map((f) => { const t = f.map((i) => [all[i].x, all[i].y]), a = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1]); return a < 0 ? t.reverse() : t; });
  cells = slice(slice(cells, 0, LZ), 1, LY);
  for (const s of [1, -1]) {
    const v = (z, y) => { const [gz, gy] = slope(z, y, s), l = Math.hypot(1, gy, gz); return [s * halfW(z, y, s), y, z, s / l, -gy / l, -gz / l]; },
      rim = (p, k) => { const [z, y, dx] = inset(p, k), [gz, gy] = slope(z, y, s), S = Math.sin(k / RINGS * Math.PI / 2), C = Math.cos(k / RINGS * Math.PI / 2), gn = gz * p.nz + gy * p.ny, gt = gz * p.ny - gy * p.nz, a = -(gn * S + p.rx / p.rd * C), b = -gt * S, l = Math.hypot(S, a, b); return [s * (halfW(z, y, s) - dx), y, z, s * S / l, (a * p.ny - b * p.nz) / l, (a * p.nz + b * p.ny) / l]; }, T = s < 0 ? tri : (a, b, c, w) => tri(a, c, b, w);
    for (const c of cells) for (let i = 1; i < c.length - 1; i++) T(v(...c[0]), v(...c[i]), v(...c[i + 1]));
    for (const L of [outer, hole]) L.forEach((p, i) => { const q = L[(i + 1) % L.length], w = Math.max(p.rd, q.rd) < 1.4 ? 0.8 : 0; for (let k = 0; k < RINGS; k++) { const a = rim(p, k), b = rim(q, k), c = rim(q, k + 1), d = rim(p, k + 1); T(a, b, c, w); T(a, c, d, w); } });
  }
  // edge walls between the two halves; open where the frame is open
  const edge = (p, s) => { const [z, y, dx] = inset(p, 0); return [s * (halfW(z, y, s) - dx), y, z]; };
  for (const L of [outer, hole]) L.forEach((p, i) => {
    const q = L[(i + 1) % L.length], a = edge(p, 1), b = edge(q, 1), c = edge(q, -1), d = edge(p, -1);
    const mid = (p.z + q.z) / 2, lim = p.tag === 'well' ? WELL.x : p.tag === 'nose' ? TROUGH.nose : p.tag === 'top' && mid < TROUGH.back ? (mid < TROUGH.step ? TROUGH.nose : TROUGH.rear) : 0;
    if (!lim) return quad(a, b, c, d); const I = (e, s) => [s * lim, e[1], e[2]]; quad(a, b, I(b, 1), I(a, 1)); quad(I(a, -1), I(b, -1), c, d);
  });
  // rim of the magazine well
  const [wf, wr] = [WELL.front[0], WELL.rear[0]], rim = (p, q) => { const s = Math.sign(p[0] + q[0]) || 1, m = (p[2] + q[2]) / 2, x = m > wf && m < wr ? s * WELL.x : 0, a = [x, p[1], p[2]], b = [x, q[1], q[2]], up = ((q[2] - p[2]) * (a[0] - p[0])) > 0; up ? (put(p, a, b, 0.3), put(p, b, q, 0.3)) : (put(p, b, a, 0.3), put(p, q, b, 0.3)); };
  for (const [p, q] of seg) { let list = [[p, q]]; for (const l of [wf, wr]) list = list.flatMap(([a, b]) => { const t = (l - a[2]) / (b[2] - a[2]); if (!(t > 1e-4 && t < 1 - 1e-4)) return [[a, b]]; const m = a.map((v, k) => v + (b[k] - v) * t); return [[a, m], [m, b]]; }); list.forEach((e) => rim(...e)); }
  return finish(pos, wear, 38, nrm);
}
function finish(pos, wear, crease, nrm) {
  const P = [], W = [], N = [], e = 1e-9; for (let i = 0; i < pos.length; i += 9) { const p = pos.slice(i, i + 9), u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (c[0] ** 2 + c[1] ** 2 + c[2] ** 2 > e) { P.push(...p); W.push(...wear.slice(i / 3, i / 3 + 3)); if (nrm) N.push(...nrm.slice(i, i + 9)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.map((v) => v * MM)), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(W), 1)); K.prep(g, { crease }); if (!nrm) return g;
  const n = g.attributes.normal; for (let i = 0; i < P.length; i += 9) { const u = [P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]], v = [P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]], f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...f);
    for (let k = i; k < i + 9; k += 3) if (N[k] * f[0] + N[k + 1] * f[1] + N[k + 2] * f[2] > 0.72 * l) n.setXYZ(k / 3, N[k], N[k + 1], N[k + 2]); }
  return g;
}

/** what you see looking into the frame: slide channel with the spring cradle, magazine well */
export function frameLiner() {
  const pos = [], wear = [], q = (a, b, c, d, n) => { const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], f = x[0] * n[0] + x[1] * n[1] + x[2] * n[2]; pos.push(...(f > 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c])); wear.push(0, 0, 0, 0, 0, 0); };
  const { nose: a, rear: b, step: S, back: B, floor: F } = TROUGH, T = -11.9, N = -113.2, arc = Array.from({ length: 13 }, (_, i) => { const t = -i / 12 * Math.PI; return [a * Math.cos(t), -15.2 + 8.4 * Math.sin(t)]; });
  const U = [[a, T], ...arc, [-a, T]]; U.slice(1).forEach((p, i) => { const o = U[i]; q([o[0], o[1], N], [p[0], p[1], N], [p[0], p[1], S], [o[0], o[1], S], [-(o[0] + p[0]), -(o[1] + p[1]) / 2 - 15.2 + 0.01, 0]); });
  for (const s of [1, -1]) for (let i = 1; i < 7; i++) { const o = arc[s > 0 ? i - 1 : 13 - i], p = arc[s > 0 ? i : 12 - i], c = [s * a, F + 1.4, N]; q([...o, N], [...p, N], c, c, [0, 0, -1]); } // corners beside the cradle
  for (const s of [1, -1]) {
    q([s * b, T, S], [s * b, F, S], [s * b, F, B], [s * b, T, B], [-s, 0, 0]);
    q([s * a, T, S], [s * b, T, S], [s * b, F, S], [s * a, F, S], [0, 0, 1]); q([s * a, F, S], [s * a, -15.2, S], [0, F, S], [0, F, S], [0, 0, 1]);
  }
  const [f, r] = [WELL.front, WELL.rear], up = (p) => [p[0] - (F - p[1]) * TAN, F], uf = up(f), ur = up(r), x = WELL.x;
  q([-b, F, S], [b, F, S], [b, F, uf[0]], [-b, F, uf[0]], [0, 1, 0]); q([-b, F, ur[0]], [b, F, ur[0]], [b, F, B], [-b, F, B], [0, 1, 0]); q([-b, T, B], [b, T, B], [b, F, B], [-b, F, B], [0, 0, -1]);
  const P = (p, s) => [s * x, p[1], p[0]]; q(P(f, 1), P(f, -1), P(uf, -1), P(uf, 1), [0, 0, 1]); q(P(r, 1), P(r, -1), P(ur, -1), P(ur, 1), [0, 0, -1]); for (const s of [1, -1]) q(P(f, s), P(r, s), P(ur, s), P(uf, s), [-s, 0, 0]);
  return finish(pos, wear, 30);
}

/** Gen4 texture: rows of small raised frusta that follow the skin on the side panels and wrap round both straps */
export function gripStuds() {
  const pos = [], wear = [], V = THREE.Vector3, n = new V(), t = new V(), b = new V(), c = new V();
  const stud = (C, N, T, sz = 0.76, h = 0.40) => {
    n.fromArray(N).normalize(); t.fromArray(T); t.addScaledVector(n, -t.dot(n)).normalize(); b.crossVectors(n, t); c.fromArray(C);
    const at = (u, v, r, k) => c.clone().addScaledVector(t, u * r).addScaledVector(b, v * r).addScaledVector(n, k).toArray(), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]], lo = q.map(([u, v]) => at(u, v, sz, -0.2)), hi = q.map(([u, v]) => at(u, v, sz * 0.5, h));
    const f = (a, d, e, w) => { pos.push(...a, ...d, ...e); wear.push(w, w, w); }; f(hi[0], hi[1], hi[2], 0.25); f(hi[0], hi[2], hi[3], 0.25); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f(lo[i], lo[j], hi[j], 0); f(lo[i], hi[j], hi[i], 0); }
  };
  const PITCH = 2.1, D = [Math.sin(22 * Math.PI / 180), -Math.cos(22 * Math.PI / 180)], E = [Math.cos(7.5 * Math.PI / 180), Math.sin(7.5 * Math.PI / 180)]; // columns run down the rake, rows run along the floor line, so the panel has clean borders
  for (const s of [1, -1]) for (let i = 0; i < 27; i++) for (let j = -1; j < 14; j++) {
    if (i < 3 && j < 2 - i) continue; const z = 32.4 + D[0] * i * PITCH + E[0] * j * PITCH, y = -55.0 + D[1] * i * PITCH + E[1] * j * PITCH;
    const X = skinX(z, y, s), h = 0.4, gz = (skinX(z + h, y, s) - skinX(z - h, y, s)) / (2 * h), gy = (skinX(z, y + h, s) - skinX(z, y - h, s)) / (2 * h);
    stud([s * X, y, z], [s, -gy, -gz], [0, D[1], D[0]]);
  }
  const strap = (y0, y1, isFront, half) => {
    let acc = 0; const L = isFront ? outer : [...outer].reverse(); for (let i = 0; i < L.length - 1; i++) { const p = L[i], q = L[i + 1]; if (p.z < 14 || p.y > y0 || p.y < y1 || (isFront ? p.nz < 0.35 : p.nz > -0.35 || p.z < 50)) continue; const l = Math.hypot(q.z - p.z, q.y - p.y);
      while (acc < l) { const k = acc / l, z = mix(p.z, q.z, k), y = mix(p.y, q.y, k), nz = mix(p.nz, q.nz, k), ny = mix(p.ny, q.ny, k), rd = mix(p.rd, q.rd, k), rx = mix(p.rx, q.rx, k);
        for (const s of [1, -1]) { let th = 0, u = 0; for (let m = 0; m < half; m++) { const w = halfW(z, y, s) - rx, want = (m + 0.5) * PITCH; while (u < want - w && th < 1.2) { th += 0.01; u += 0.01 * Math.hypot(rd * Math.sin(th), rx * Math.cos(th)); } if (th >= 0.92) break;
          const flat = want <= w, x = flat ? want : w + rx * Math.sin(th), d = flat ? 0 : rd * (1 - Math.cos(th)), N = flat ? [0, -ny, -nz] : [s * Math.sin(th) / rx, -ny * Math.cos(th) / rd, -nz * Math.cos(th) / rd]; stud([s * x, y + ny * d, z + nz * d], N, [0, q.y - p.y, q.z - p.z]); } }
        acc += PITCH; } acc -= l; }
  };
  strap(-60, -106, true, 6); strap(-50, -101.5, false, 6);
  return finish(pos, wear, 20);
}
