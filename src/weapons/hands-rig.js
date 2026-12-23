/**
 * Hand skeleton, forward kinematics and the glove surface.
 * BIND SPACE (right hand, metres, wrist joint = origin): +X along the fingers, +Y to the thumb, +Z out of the back of the hand. Flat, slightly spread,
 * so that the back and the palm are height fields over XY: that is what the glove artwork in hands-skin.js is drawn on.
 * The left hand is the same data mirrored in Y; every pose is solved for a right hand.
 */
import { Matrix4, Vector3 } from 'three';
const D = Math.PI / 180, { sqrt, min, max, abs, hypot } = Math, cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
/** index, middle, ring, little: joint, splay, phalanx lengths (the last one to the centre of the tip), gloved radii */
export const FINGERS = [
  { j: [0.0885, 0.0270, 0.0025], splay: 8, len: [0.0430, 0.0265, 0.0175], r: [0.0112, 0.0101, 0.0091, 0.0080] },
  { j: [0.0910, 0.0065, 0.0050], splay: 1, len: [0.0460, 0.0295, 0.0180], r: [0.0114, 0.0103, 0.0092, 0.0081] },
  { j: [0.0860, -0.0135, 0.0030], splay: -7, len: [0.0420, 0.0275, 0.0180], r: [0.0108, 0.0098, 0.0088, 0.0078] },
  { j: [0.0775, -0.0320, -0.0015], splay: -16, len: [0.0330, 0.0205, 0.0160], r: [0.0098, 0.0088, 0.0080, 0.0070] },
];
/** thumb: roll = how far its pad is turned towards the fingers */
export const THUMB = { j: [0.0200, 0.0190, -0.0070], splay: 47, len: [0.0440, 0.0335, 0.0215], r: [0.0150, 0.0127, 0.0114, 0.0094], roll: 52 };
for (const f of [...FINGERS, THUMB]) {
  f.a = [Math.cos(f.splay * D), Math.sin(f.splay * D), 0]; f.b = [-f.a[1], f.a[0], 0]; f.u = [0, f.len[0], f.len[0] + f.len[1], f.len[0] + f.len[1] + f.len[2]];
  f.at = (u, v = 0, z = 0) => [f.j[0] + f.a[0] * u + f.b[0] * v, f.j[1] + f.a[1] * u + f.b[1] * v, f.j[2] + z]; f.p = f.u.map((u) => f.at(u));
  f.rad = (u) => { for (let i = 0; i < 3; i++) if (u <= f.u[i + 1]) return f.r[i] + (f.r[i + 1] - f.r[i]) * max(0, (u - f.u[i]) / f.len[i]); return f.r[3]; };
}
export const FORE = 0.262, UPPER = 0.30; // wrist to elbow, elbow to shoulder
export const BONE = { upper: 0, elbow: 1, fore0: 2, fore1: 3, fore2: 4, wrist: 5, hand: 6, cup: 7, finger: 8, thumb: 32, count: 37 };

/* ---------- signed distance of the gloved hand ---------- */
function cone(px, py, pz, a, b, r1, r2) { // round cone, iq
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, qx = px - a[0], qy = py - a[1], qz = pz - a[2], y = qx * bx + qy * by + qz * bz, z = y - l2;
  const ex = qx * l2 - bx * y, ey = qy * l2 - by * y, ez = qz * l2 - bz * y, x2 = ex * ex + ey * ey + ez * ez, y2 = y * y * l2, z2 = z * z * l2, k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2; if (Math.sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1; return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
/** ellipsoid whose long axis is turned by (c,s) in the XY plane */
const ell = (x, y, z, cx, cy, cz, rx, ry, rz, c = 1, s = 0) => { x -= cx; y -= cy; z -= cz; const u = x * c + y * s, v = y * c - x * s, k0 = hypot(u / rx, v / ry, z / rz), k1 = hypot(u / (rx * rx), v / (ry * ry), z / (rz * rz)); return k0 * (k0 - 1) / k1; };
const CARP = FINGERS.map((f) => [0.010, f.j[1] * 0.60, 0.0005]), WEB = [[0.050, 0.030, -0.0025], [0.052, 0.046, -0.0060]];
export function sdHand(x, y, z) {
  // wrist: elliptic column that carries on up the sleeve
  const wx = max(x - 0.006, 0, -0.072 - x), wq = hypot(y / 0.0285, z / 0.0200), ws = (wq - 1) * wq / (hypot(y / (0.0285 * 0.0285), z / (0.0200 * 0.0200)) + 1e-6); let d = wx > 0 ? hypot(max(ws, 0), wx) + min(ws, 0) * 0.2 : ws;
  for (let i = 0; i < 4; i++) d = smin(d, cone(x, y, z, CARP[i], FINGERS[i].j, 0.0138, 0.0122), 0.012);
  d = smin(d, ell(x, y, z, 0.040, 0.0235, -0.0125, 0.034, 0.0165, 0.0140, 0.80, 0.60), 0.012); d = smin(d, ell(x, y, z, 0.038, -0.0255, -0.0100, 0.036, 0.0145, 0.0130), 0.012);
  d = smin(d, cone(x, y, z, THUMB.p[0], THUMB.p[1], THUMB.r[0], THUMB.r[1]), 0.014); d = smin(d, cone(x, y, z, WEB[0], WEB[1], 0.0085, 0.0075), 0.014);
  d = smin(d, smin(cone(x, y, z, THUMB.p[1], THUMB.p[2], THUMB.r[1], THUMB.r[2]), cone(x, y, z, THUMB.p[2], THUMB.p[3], THUMB.r[2], THUMB.r[3]), 0.002), 0.006);
  let o = 1; const palm = d;
  if (x > 0.05) for (const f of FINGERS) { let e = smin(cone(x, y, z, f.p[0], f.p[1], f.r[0], f.r[1]), cone(x, y, z, f.p[1], f.p[2], f.r[1], f.r[2]), 0.003); e = smin(e, cone(x, y, z, f.p[2], f.p[3], f.r[2], f.r[3]), 0.002); o = smin(o, smin(palm, e, 0.011), 0.0012); }
  return min(d, o);
}
/* ---------- skin weights ---------- */
const seg = (x, y, z, a, b) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], t = cl(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)); return hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t); };
const JW = [0.0130, 0.0106, 0.0090], TIP = [0.110, 0.03, 0];
/** splits w between the bone before a joint, its half-angle helper and the bone after it */
function joint(out, s, w, a, h, b) { if (s <= 0) return out(a, w); if (s >= 1) return out(b, w); if (s < 0.5) { out(a, w * (1 - 2 * s)); out(h, w * 2 * s); } else { out(h, w * (2 - 2 * s)); out(b, w * (2 * s - 1)); } }
function chain(out, f, u, z, w, root, first, widths) { // first: index of helper0
  const pal = cl(-z / f.r[0], -1, 1) * 0.0045, s = [0, 1, 2].map((i) => sm((u - f.u[i] - pal * (i ? 0.25 : 1)) / (2 * widths[i]) + 0.5)); let i = s[2] > 0 ? 2 : s[1] > 0 ? 1 : 0; if (i === 2 && s[1] < 1) i = 1;
  joint(out, s[i], w, i ? first + 2 * i - 1 : root, first + 2 * i, first + 2 * i + 1);
}
export function weigh(x, y, z) {
  const W = new Map(), out = (b, w) => { if (w > 1e-4) W.set(b, (W.get(b) ?? 0) + w); }, B = BONE;
  if (x < 0.018) { const s = sm((x + 0.020) / 0.038); if (x > 0.004) { /* thenar root also follows the thumb a little */ } joint(out, s, 1, B.fore2, B.wrist, B.hand); return W; }
  const T = THUMB, dT = min(seg(x, y, z, T.p[0], T.p[1]), seg(x, y, z, T.p[1], T.p[3])), dI = min(seg(x, y, z, [0.02, 0.004, 0], FINGERS[0].j), x > 0.075 ? seg(x, y, z, FINGERS[0].p[0], FINGERS[0].p[3]) : 9), ut = (x - T.j[0]) * T.a[0] + (y - T.j[1]) * T.a[1];
  const wt = sm((dI / (dI + dT + 1e-6) - 0.24) / 0.52) * sm((ut + 0.010) / 0.026) * sm((x - 0.012) / 0.02), rest = 1 - wt;
  if (wt > 0) { const s1 = sm((ut - T.u[1]) / 0.022 + 0.5), s2 = sm((ut - T.u[2]) / 0.018 + 0.5); if (s2 > 0) joint(out, s2, wt, B.thumb + 2, B.thumb + 3, B.thumb + 4); else joint(out, s1, wt, B.thumb, B.thumb + 1, B.thumb + 2); }
  if (rest > 1e-4) {
    const cup = sm((-y + 0.006) / 0.030) * sm((x - 0.02) / 0.04), d = FINGERS.map((f) => min(seg(x, y, z, f.p[0], f.p[1]), seg(x, y, z, f.p[1], f.p[3])) - 0.006), m = min(...d); let g = d.map((v) => Math.exp(-(v - m) / 0.0016)); const sum = g.reduce((a, b) => a + b);
    g = g.map((v) => v / sum); FINGERS.forEach((f, i) => { if (g[i] < 0.01) return; const u = (x - f.j[0]) * f.a[0] + (y - f.j[1]) * f.a[1], w = rest * g[i], tmp = []; chain((b, k) => tmp.push([b, k]), f, u, z - f.j[2], w, -1, B.finger + i * 6, JW); for (const [b, k] of tmp) if (b === -1) { out(B.hand, k * (1 - cup)); out(B.cup, k * cup); } else out(b, k); });
  }
  return W;
}
export function packWeights(list, n) { // [Map] -> skinIndex / skinWeight arrays
  const I = new Uint8Array(n * 4), V = new Float32Array(n * 4); list.forEach((W, i) => { const t = [...W].sort((a, b) => b[1] - a[1]).slice(0, 4); let s = 0; for (const e of t) s += e[1]; t.forEach((e, k) => { I[i * 4 + k] = e[0]; V[i * 4 + k] = e[1] / s; }); }); return { I, V };
}
/* ---------- surface nets ---------- */
export function meshHand(h = 0.00265) {
  const lo = [-0.070, -0.066, -0.036], hi = [0.200, 0.114, 0.0250], n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz);
  // rows far from the hand are skipped with a coarse probe
  const S = 4; for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
    const c = sdHand(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h), far = abs(c) > S * h * 1.6;
    for (let c2 = k; c2 < min(k + S, nz); c2++) for (let b = j; b < min(j + S, ny); b++) for (let a = i; a < min(i + S, nx); a++) F[(c2 * ny + b) * nx + a] = far ? c : sdHand(lo[0] + a * h, lo[1] + b * h, lo[2] + c2 * h);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], q = []; const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], g = new Float32Array(8), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) { g[c] = F[at(i + C[c][0], j + C[c][1], k + C[c][2])]; if (g[c] < 0) mask |= 1 << c; } if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if (((mask >> a) ^ (mask >> b)) & 1) { const t = g[a] / (g[a] - g[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; m++; }
    id[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) q.push(a, d, c, a, c, b); else q.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s); if (s !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const N = P.length / 3, nor = new Float32Array(N * 3), pos = Float32Array.from(P), e = 0.0006, grad = (o) => { const x = pos[o], y = pos[o + 1], z = pos[o + 2]; let a = sdHand(x + e, y, z) - sdHand(x - e, y, z), b = sdHand(x, y + e, z) - sdHand(x, y - e, z), c = sdHand(x, y, z + e) - sdHand(x, y, z - e); const l = hypot(a, b, c) || 1; nor[o] = a / l; nor[o + 1] = b / l; nor[o + 2] = c / l; };
  // relax the net on the surface: evens out the quads
  const nb = Array.from({ length: N }, () => []); for (let i = 0; i < q.length; i += 6) { const v = [q[i], q[i + 1], q[i + 2], q[i + 5] === q[i + 2] ? q[i + 4] : q[i + 5]]; for (let a = 0; a < 3; a++) nb[q[i + a]].push(q[i + (a + 1) % 3]); for (let a = 3; a < 6; a++) nb[q[i + a]].push(q[i + 3 + (a - 2) % 3]); }
  for (let it = 0; it < 3; it++) { const old = pos.slice(); for (let i = 0; i < N; i++) { const L = nb[i]; if (!L.length) continue; let x = 0, y = 0, z = 0; for (const m of L) { x += old[m * 3]; y += old[m * 3 + 1]; z += old[m * 3 + 2]; } const o = i * 3; pos[o] += (x / L.length - old[o]) * 0.5; pos[o + 1] += (y / L.length - old[o + 1]) * 0.5; pos[o + 2] += (z / L.length - old[o + 2]) * 0.5; } for (let i = 0; i < N; i++) { const o = i * 3; grad(o); const d = sdHand(pos[o], pos[o + 1], pos[o + 2]); pos[o] -= nor[o] * d; pos[o + 1] -= nor[o + 1] * d; pos[o + 2] -= nor[o + 2] * d; } }
  const ao = new Float32Array(N); for (let i = 0; i < N; i++) { const o = i * 3; grad(o); let s = 0; for (const t of [0.003, 0.006, 0.011]) s += max(0, t - sdHand(pos[o] + nor[o] * t, pos[o + 1] + nor[o + 1] * t, pos[o + 2] + nor[o + 2] * t)) / t; ao[i] = cl(1 - s * 0.42, 0.25, 1); }
  return { pos, nor, ao, index: q };
}
/* ---------- kinematics ---------- */
/** pose vector: [cup, 4 x (splay, mcp, pip, dip), thumb (palmar, adduct, roll, mcp, ip)] in degrees. splay is relative to parallel fingers. */
export const POSE_N = 22;
const m = new Matrix4(), t1 = new Matrix4(), t2 = new Matrix4(), hb = new Matrix4(), ax = new Vector3();
/** out *= rotation by the angle about axis k through p, optionally swollen (helper bones keep the volume of a bent joint) */
function rot(out, p, kx, ky, kz, ang, s = 1) { m.makeRotationAxis(ax.set(kx, ky, kz), ang * D); if (s !== 1) m.scale(ax.set(s, s, s)); const e = m.elements; e[12] = p[0] - (e[0] * p[0] + e[4] * p[1] + e[8] * p[2]); e[13] = p[1] - (e[1] * p[0] + e[5] * p[1] + e[9] * p[2]); e[14] = p[2] - (e[2] * p[0] + e[6] * p[1] + e[10] * p[2]); return out.multiply(m); }
const TK = (() => { const c = Math.cos(THUMB.roll * D), s = Math.sin(THUMB.roll * D); return [THUMB.b[0] * c, THUMB.b[1] * c, -s]; })();
/** M: Matrix4[BONE.count], fills hand, cup, fingers, thumb (skin matrices relative to the hand) */
export function pose(v, M) {
  const B = BONE; M[B.hand].identity(); rot(M[B.cup].identity(), [0.02, 0.004, 0], 1, 0, 0, v[0]);
  FINGERS.forEach((f, i) => {
    const o = 1 + i * 4, b = B.finger + i * 6, k = f.b, par = i > 1 ? M[B.cup] : M[B.hand], z = v[o] - f.splay; let up = par;
    for (let j = 0; j < 3; j++) { const a = v[o + 1 + j], h = M[b + 2 * j].copy(up), n = M[b + 2 * j + 1].copy(up); if (!j) { rot(h, f.p[0], 0, 0, 1, z * 0.5); rot(n, f.p[0], 0, 0, 1, z); } rot(h, f.p[j], k[0], k[1], 0, a * 0.5, 1 + 0.045 * min(1, abs(a) / 90)); rot(n, f.p[j], k[0], k[1], 0, a); up = n; }
  });
  const T = THUMB, b = B.thumb, o = 17, n = M[b].copy(M[B.hand]); rot(n, T.p[0], 0, 0, 1, -v[o + 1]); rot(n, T.p[0], T.b[0], T.b[1], 0, v[o]); rot(n, T.p[0], T.a[0], T.a[1], 0, -v[o + 2]);
  rot(M[b + 1].copy(n), T.p[1], ...TK, v[o + 3] * 0.5, 1.03); rot(M[b + 2].copy(n), T.p[1], ...TK, v[o + 3]); rot(M[b + 3].copy(M[b + 2]), T.p[2], ...TK, v[o + 4] * 0.5, 1.05); rot(M[b + 4].copy(M[b + 2]), T.p[2], ...TK, v[o + 4]);
  return M;
}
