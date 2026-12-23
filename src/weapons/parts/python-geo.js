/**
 * Relief solids for forged and hand-fitted shapes: a side outline whose two faces are height fields, so a trigger guard can swell
 * into a frame and a recoil shield without a step. Outlines are [z,y] in MILLIMETRES, the result is a watertight kit geometry in metres.
 */
import * as THREE from 'three';
import { Evaluator, Brush, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';
import * as K from '../kit.js';

/* ---------- curves ---------- */
/** smooth closed curve through [z,y]; a point with a third value is a corner of that radius, and two corners in a row keep a straight line between them */
export function spline(points, step = 1) {
  const P = [], n = points.length, un = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  points.forEach((p, i) => { if (p[2] == null) return P.push([p[0], p[1], 0]); const r = p[2], a = un(p, points[(i + n - 1) % n]), b = un(p, points[(i + 1) % n]), A = [p[0] + a[0] * r, p[1] + a[1] * r], B = [p[0] + b[0] * r, p[1] + b[1] * r]; P.push([...A, 1]); for (const t of [0.25, 0.5, 0.75]) P.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p[1] + t * t * B[1], 3]); P.push([...B, 2]); });
  const N = P.length, out = [];
  for (let i = 0; i < N; i++) {
    const a = P[(i + N - 1) % N], b = P[i], c = P[(i + 1) % N], d = P[(i + 2) % N], L = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.max(1, Math.ceil(L / step)), line = b[2] === 2 && c[2] === 1, fil = b[2] === 3 || c[2] === 3;
    const T = [Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3, Math.sqrt(L) || 1e-3, Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1])) || 1e-3];
    for (let j = 0; j < k; j++) { const t = j / k, q = [0, 1].map((m) => { if (line || fil) return b[m] + (c[m] - b[m]) * t; const m1 = b[2] === 2 ? (b[m] - a[m]) / Math.hypot(b[0] - a[0], b[1] - a[1]) * L : T[1] * ((b[m] - a[m]) / T[0] - (c[m] - a[m]) / (T[0] + T[1]) + (c[m] - b[m]) / T[1]), m2 = c[2] === 1 ? (d[m] - c[m]) / Math.hypot(d[0] - c[0], d[1] - c[1]) * L : T[1] * ((c[m] - b[m]) / T[1] - (d[m] - b[m]) / (T[1] + T[2]) + (d[m] - c[m]) / T[2]); const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[m] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[m] + (t3 - t2) * m2; }); out.push(q); }
  }
  return tidy(out, step);
}
function tidy(out, step) {
  let keep = [out[0]]; for (const p of out) { const q = keep.at(-1); if (Math.hypot(p[0] - q[0], p[1] - q[1]) > step * 0.2) keep.push(p); } if (Math.hypot(keep[0][0] - keep.at(-1)[0], keep[0][1] - keep.at(-1)[1]) < step * 0.2) keep.pop();
  let A = 0; keep.forEach((p, i) => { const q = keep[(i + 1) % keep.length]; A += p[0] * q[1] - q[0] * p[1]; }); return A < 0 ? keep.reverse() : keep;
}
/** corner list [z,y,r] -> closed polyline with segments no longer than `step`, counter-clockwise in (z,y) */
export function loop(corners, step = 1) {
  const s = K.shape(corners), raw = s.getPoints(10), out = [];
  if (raw[0].distanceTo(raw.at(-1)) < 1e-4) raw.pop();
  for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length], n = Math.max(1, Math.ceil(a.distanceTo(b) / step)); for (let k = 0; k < n; k++) out.push([a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n]); }
  return tidy(out, step);
}
export function inside(loops, z, y) { let c = false; for (const L of loops) for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > y) !== (b[1] > y) && z < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
export function distTo(L, z, y, closed = true) {
  let m = 1e9; for (let i = 0; i < L.length - (closed ? 0 : 1); i++) { const a = L[i], b = L[(i + 1) % L.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((z - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), ex = z - a[0] - dx * t, ey = y - a[1] - dy * t, d = ex * ex + ey * ey; if (d < m) m = d; }
  return Math.sqrt(m);
}
/** exact distance to a set of segments; each 4 mm cell keeps only the segments that can be the closest inside it */
export function nearest(segs) {
  const C = 4, R = C * Math.SQRT1_2, cells = new Map(), one = (s, z, y) => distTo(s, z, y, false);
  return (z, y) => {
    const i = Math.floor(z / C), j = Math.floor(y / C), k = i * 4096 + j; let list = cells.get(k);
    if (!list) { const cz = (i + 0.5) * C, cy = (j + 0.5) * C, d = segs.map((s) => one(s, cz, cy)), lim = Math.min(...d) + 2 * R + 1e-6; cells.set(k, (list = segs.filter((_, n) => d[n] <= lim))); }
    let m = 1e9; for (const s of list) { const v = one(s, z, y); if (v < m) m = v; } return m;
  };
}
export const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
export const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** how far a quarter-round edge of radius r drops at distance d from the outline */
export const drop = (d, r) => (d >= r ? 0 : r - Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))));

/* ---------- Delaunay (Bowyer-Watson, walking insertion) ---------- */
export function delaunay(P) {
  const n = P.length, X = P.map((p) => p[0]), Y = P.map((p) => p[1]), B = 1e4; X.push(-B, B, 0); Y.push(-B, -B, B);
  const V = [[n, n + 1, n + 2]], N = [[-1, -1, -1]], dead = [false]; let last = 0;
  const orient = (a, b, x, y) => (X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]);
  const inC = (t, x, y) => { const [a, b, c] = V[t], ax = X[a] - x, ay = Y[a] - y, bx = X[b] - x, by = Y[b] - y, cx = X[c] - x, cy = Y[c] - y; return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0; };
  for (let i = 0; i < n; i++) {
    const x = X[i], y = Y[i]; let t = last, g = 0;
    walk: while (g++ < 1e5) { const v = V[t]; for (let e = 0; e < 3; e++) if (orient(v[e], v[(e + 1) % 3], x, y) < 0 && N[t][e] >= 0) { t = N[t][e]; continue walk; } break; }
    const cav = [t], seen = new Set(cav), edge = [];
    for (let q = 0; q < cav.length; q++) { const c = cav[q]; for (let e = 0; e < 3; e++) { const m = N[c][e]; if (seen.has(m)) continue; if (m >= 0 && inC(m, x, y)) { seen.add(m); cav.push(m); } else edge.push([V[c][e], V[c][(e + 1) % 3], m, c]); } }
    for (const c of cav) dead[c] = true; const byStart = new Map(), made = [];
    for (const [a, b, m, c] of edge) { const id = V.length; V.push([a, b, i]); N.push([m, -1, -1]); dead.push(false); if (m >= 0) for (let e = 0; e < 3; e++) if (N[m][e] === c && V[m][e] === b) N[m][e] = id; byStart.set(a, id); made.push(id); }
    for (const id of made) { const o = byStart.get(V[id][1]); N[id][1] = o; N[o][2] = id; } last = made[0];
  }
  return V.filter((v, t) => !dead[t] && v[0] < n && v[1] < n && v[2] < n);
}

/**
 * loops: [outer, ...holes] polylines from loop(); h(z,y,d) -> [xLeft, xRight] in mm, d = distance to the outline.
 * dense: slope above which the inner grid is halved
 * band: distances of the edge rings (first is 0), grid: spacing of inner points, wear: ring index range that counts as an edge
 */
export function relief({ loops, h, band = [0, 0.12, 0.36, 0.72, 1.2], grid = 1.3, wearTo = 3, edgeFlat = false, dense = 0 }) {
  const rings = [], pos = [], nor = [], wear = [], end = band.at(-1), e = 0.03, sd = nearest(loops.flatMap((L) => L.map((p, i) => [p, L[(i + 1) % L.length]])));
  loops.forEach((L, li) => {
    const n = L.length, nrm = L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = li ? -1 : 1; return [dy / l * s, -dx / l * s]; });
    rings.push(band.map((d) => L.map((p, i) => ({ z: p[0] - nrm[i][0] * d, y: p[1] - nrm[i][1] * d, d, o: nrm[i] }))));
  });
  const face = (v, s) => { // position and analytic normal on one side
    if (v[s]) return v[s]; const k = s === 'L' ? 0 : 1, sg = k ? 1 : -1, H = (z, y, d) => h(z, y, d)[k], x = H(v.z, v.y, v.d); let N3;
    if (v.d === 0 && !edgeFlat) N3 = [0, v.o[1], v.o[0]]; else { const D = (z, y) => (v.far ? v.d : sd(z, y)), a = (H(v.z, v.y + e, D(v.z, v.y + e)) - H(v.z, v.y - e, D(v.z, v.y - e))) / (2 * e), b = (H(v.z + e, v.y, D(v.z + e, v.y)) - H(v.z - e, v.y, D(v.z - e, v.y))) / (2 * e), l = Math.hypot(1, a, b); N3 = [sg / l, -a * sg / l, -b * sg / l]; }
    return (v[s] = { p: [x, v.y, v.z], n: N3 });
  };
  const put = (a, b, c, w) => { for (const v of [a, b, c]) { pos.push(v.p[0] / 1000, v.p[1] / 1000, v.p[2] / 1000); nor.push(...v.n); wear.push(w); } };
  const tri = (a, b, c, w) => { for (const s of ['L', 'R']) { const A = face(a, s), B = face(b, s), C = face(c, s), nx = (B.p[1] - A.p[1]) * (C.p[2] - A.p[2]) - (B.p[2] - A.p[2]) * (C.p[1] - A.p[1]); (nx > 0) === (s === 'R') ? put(A, B, C, w) : put(A, C, B, w); } };
  for (const R of rings) for (let i = 0, n = R[0].length; i < n; i++) {
    const j = (i + 1) % n; for (let k = 0; k < band.length - 1; k++) { const w = k < wearTo ? 1 : 0, a = R[k][i], b = R[k][j], c = R[k + 1][j], d = R[k + 1][i]; tri(a, b, c, w); tri(a, c, d, w); }
    const a = R[0][i], b = R[0][j], W = (v, s) => ({ p: face(v, s).p, n: [0, v.o[1], v.o[0]] }), aL = W(a, 'L'), aR = W(a, 'R'), bL = W(b, 'L'), bR = W(b, 'R');
    for (const [p, q, r] of [[aL, bL, bR], [aL, bR, aR]]) { const ux = q.p.map((x, m) => x - p.p[m]), vx = r.p.map((x, m) => x - p.p[m]), ny = ux[2] * vx[0] - ux[0] * vx[2], nz = ux[0] * vx[1] - ux[1] * vx[0]; ny * a.o[1] + nz * a.o[0] > 0 ? put(p, q, r, 0) : put(p, r, q, 0); }
  }
  const pts = [], inner = rings.map((R) => R.at(-1).map((v) => { pts.push(v); return [v.z, v.y]; })), O = loops[0], z0 = Math.min(...O.map((p) => p[0])), z1 = Math.max(...O.map((p) => p[0])), y0 = Math.min(...O.map((p) => p[1])), y1 = Math.max(...O.map((p) => p[1]));
  let row = 0; for (let y = y0; y < y1; y += grid * 0.866, row++) { const L = []; for (let z = z0 + (row & 1) * grid / 2; z < z1; z += grid) { if (!inside(loops, z, y)) continue; const d = sd(z, y); if (d < end + grid * 0.62) continue; const f = Math.sin(z * 91.7 + y * 47.3) * 0.004; const far = d > end + 0.1 && h.edge != null && d > h.edge, H = (a, b) => h(a, b, d)[1], steep = dense && d > end + grid && Math.hypot(H(z + 0.4, y) - H(z - 0.4, y), H(z, y + 0.4) - H(z, y - 0.4)) > 0.8 * dense, q = grid / 4; if (steep) for (const [a, b] of [[-q, -q * 0.87], [q, -q * 0.87], [0, q * 0.87], [2 * q, q * 0.87]]) L.push({ z: z + f + a, y: y - f + b, d: sd(z + f + a, y - f + b), far }); else L.push({ z: z + f, y: y - f, d, far }); } if (row & 1) L.reverse(); pts.push(...L); }
  for (const [a, b, c] of delaunay(pts.map((p) => [p.z, p.y]))) { const A = pts[a], B = pts[b], C = pts[c]; if (inside(inner, (A.z + B.z + C.z) / 3, (A.y + B.y + C.y) / 3)) tri(A, B, C, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1)); return K.boxUV(g);
}

/* ---------- brushing direction ---------- */
/** U is the direction of the polishing lines. 'forged': along the flanks and round the contour, 'long': down a barrel, 'turned': round the axis (x=0, y=cy) */
export function polishUV(group, mats, mode, cy = 0) {
  for (const o of group.children) {
    if (!o.isMesh || !mats.includes(o.material) || !o.geometry.attributes.uv) continue; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, uv = o.geometry.attributes.uv;
    for (let i = 0; i < p.count; i += 3) {
      const nx = Math.min(Math.abs(n.getX(i)), Math.abs(n.getX(i + 1)), Math.abs(n.getX(i + 2))), ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3, nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2)) / 3; let a0 = 0;
      for (let k = i; k < i + 3; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k); let u, v;
        if (mode === 'forged') { if (nx > 0.18) { u = -z; v = y; } else if (ny >= nz) { u = -z; v = x; } else { u = y; v = x; } }
        else { if (nz > 0.7) { u = x; v = y; } else { let a = Math.atan2(y - cy, x); if (k === i) a0 = a; else if (a - a0 > Math.PI) a -= 2 * Math.PI; else if (a0 - a > Math.PI) a += 2 * Math.PI; if (mode === 'turned') { u = a * 0.0197; v = z; } else { u = -z; v = a * 0.0095; } } }
        uv.setXY(k, u, v);
      }
    }
    uv.needsUpdate = true;
  }
}

/* ---------- booleans that keep the authored normals ---------- */
const ev = new Evaluator(); ev.attributes = ['position', 'normal', 'uv', 'wear']; ev.useGroups = false;
export function bool(a, b, op = 'sub') {
  const A = new Brush(a), B = new Brush(Array.isArray(b) ? K.merge(b) : b); A.updateMatrixWorld(); B.updateMatrixWorld();
  const g0 = ev.evaluate(A, B, { sub: SUBTRACTION, add: ADDITION, int: INTERSECTION }[op]).geometry, n = g0.drawRange.count === Infinity ? g0.attributes.position.count : g0.drawRange.count, src = g0.index?.array, out = new THREE.BufferGeometry();
  const N = src ? Math.min(n, src.length) : n; for (const k of ev.attributes) { const s = g0.attributes[k], z = s.itemSize, d = new Float32Array(N * z); for (let i = 0; i < N; i++) { const j = src ? src[i] : i; for (let c = 0; c < z; c++) d[i * z + c] = s.array[j * z + c]; } out.setAttribute(k, new THREE.BufferAttribute(d, z)); }
  return K.boxUV(out);
}

/* ---------- surface dressing ---------- */
/** Cut checkering: pyramids riding on x = surf(z,y) (mm). poly: convex border [z,y]; ang: long axis of the diamonds in the z,y plane (deg) */
export function checker({ surf, poly, side, ang = 0, hl = 1.2, hw = 0.68, rise = 0.32, skip }) {
  const ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180), cz = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length, pos = [], U = (z, y) => [(z - cz) * ca + (y - cy) * sa, -(z - cz) * sa + (y - cy) * ca], Z = (u, v) => [cz + u * ca - v * sa, cy + u * sa + v * ca];
  const Q = poly.map((p) => U(...p)); let A = 0; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; A += p[0] * q[1] - q[0] * p[1]; }); if (A < 0) Q.reverse();
  const clip = (T) => { for (let i = 0; i < Q.length && T.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], f = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), O = []; for (let k = 0; k < T.length; k++) { const p = T[k], q = T[(k + 1) % T.length], fp = f(p), fq = f(q); if (fp >= 0) O.push(p); if (fp * fq < 0) { const t = fp / (fp - fq); O.push(p.map((x, m) => x + (q[m] - x) * t)); } } T = O; } return T; };
  const us = Q.map((p) => p[0]), vs = Q.map((p) => p[1]), pt = (p) => { const [z, y] = Z(p[0], p[1]); return [(surf(z, y) + p[2]) * side / 1000, y / 1000, z / 1000]; };
  for (let i = Math.floor(Math.min(...us) / hl) - 1; i <= Math.max(...us) / hl + 1; i++) for (let j = Math.floor(Math.min(...vs) / hw) - 1; j <= Math.max(...vs) / hw + 1; j++) {
    if ((i + j) & 1) continue; const u = i * hl, v = j * hw; if (skip?.(...Z(u, v), u, v)) continue; const c = [[u + hl, v, 0], [u, v + hw, 0], [u - hl, v, 0], [u, v - hw, 0]], top = [u, v, rise];
    for (let k = 0; k < 4; k++) { const T = clip([c[k], c[(k + 1) % 4], top]); for (let m = 1; m < T.length - 1; m++) { const t = [pt(T[0]), pt(T[m]), pt(T[m + 1])]; if (side > 0) t.reverse(); for (const p of t) pos.push(...p); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return K.prep(g, { crease: 12, wear: 0.35 });
}
/** A narrow strip lying on x = surf(z,y): seams (dark) and raised borders. path in mm */
export function strip({ surf, path, side, w = 0.2, lift = 0.02, closed = false, round = 0 }) {
  const n = path.length, pos = [], nrm = path.map((p, i) => { const a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const cols = round ? [[-1, 0], [-0.5, 1], [0.5, 1], [1, 0]] : [[-1, 0], [1, 0]], at = (i, [s, r]) => { const z = path[i][0] + nrm[i][0] * s * w / 2, y = path[i][1] + nrm[i][1] * s * w / 2; return [(surf(z, y) + lift + r * round) * side / 1000, y / 1000, z / 1000]; };
  for (let i = 0; i < (closed ? n : n - 1); i++) { const j = (i + 1) % n; for (let c = 0; c < cols.length - 1; c++) { const a = at(i, cols[c]), b = at(j, cols[c]), d = at(i, cols[c + 1]), e = at(j, cols[c + 1]), nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]); if (nx * side > 0) pos.push(...a, ...b, ...e, ...a, ...e, ...d); else pos.push(...a, ...e, ...b, ...a, ...d, ...e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return K.prep(g, { crease: 60, wear: round ? 0.5 : 0 });
}
/** Wrap a kit.marking() decal round the bore axis: r mm, deg = where its middle sits (180 = left, 0 = right) */
export function wrapMark(m, r, deg, z, y0 = 0) {
  const { width: w, height: h } = m.geometry.parameters, g = new THREE.PlaneGeometry(w, h, 1, 8), p = g.attributes.position, left = Math.cos(deg * Math.PI / 180) < 0 ? -1 : 1;
  for (let i = 0; i < p.count; i++) { const a = deg * Math.PI / 180 + left * p.getY(i) / (r / 1000); p.setXYZ(i, Math.cos(a) * r / 1000, y0 / 1000 + Math.sin(a) * r / 1000, z / 1000 - left * p.getX(i)); } g.computeVertexNormals(); m.geometry.dispose(); m.geometry = g; return m;
}
