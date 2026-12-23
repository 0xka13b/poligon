// Procedural geometry and textures for breakables: lathed bottles/cans/jugs, pre-fractured shards and chunks, label atlases.
import * as THREE from 'three';
import { rng, fbm2, lerp, clamp, smooth } from '../core/math.js';
const V2 = (r, y) => new THREE.Vector2(r, y), TAU = Math.PI * 2, FONT = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';

class Tri { // small non-indexed triangle soup
  constructor() { this.p = []; this.n = []; this.u = []; }
  v(p, n, u) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u[0], u[1]); }
  t(a, b, c, na, nb, nc, ua, ub, uc) { this.v(a, na, ua); this.v(b, nb, ub); this.v(c, nc, uc); }
  flat(a, b, c, ua, ub, uc) { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); this.t(a, b, c, n, n, n, ua, ub, uc); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.computeBoundingSphere(); return g; }
}
/** Recentre a piece; meta: where it sat in the intact object, its outward direction and rest thickness. */
function piece(g, out, thin) { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()), s = g.boundingBox.getSize(new THREE.Vector3()); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); g.computeBoundingBox(); return { geo: g, off: c, out: out.clone().normalize(), r: g.boundingSphere.radius, thin: thin ?? Math.min(s.x, s.y, s.z) / 2 }; }
const clip2 = (P, nx, ny, d) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d; if (da <= 0) o.push(a); if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
const densify = (P, step) => { const o = []; P.forEach((a, i) => { const b = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); }); return o; };
const centroid = (P) => { let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return [x / P.length, y / P.length]; };

// ---- profiles, [radius, y] from the bottom centre
export const PROFILE = {
  beer: [[0, 0.005], [0.022, 0.001], [0.028, 0], [0.0305, 0.004], [0.031, 0.01], [0.031, 0.122], [0.0302, 0.136], [0.0265, 0.153], [0.0195, 0.171], [0.0155, 0.187], [0.0138, 0.205], [0.0131, 0.221], [0.0143, 0.2225], [0.0145, 0.229], [0.0132, 0.231]],
  vodka: [[0, 0.007], [0.026, 0.001], [0.032, 0], [0.0355, 0.005], [0.036, 0.012], [0.036, 0.168], [0.0345, 0.182], [0.0285, 0.196], [0.019, 0.206], [0.0148, 0.216], [0.014, 0.25], [0.0156, 0.2515], [0.0156, 0.258], [0.014, 0.26]],
  wine: [[0, 0.03], [0.012, 0.024], [0.026, 0.002], [0.033, 0], [0.0365, 0.004], [0.0375, 0.012], [0.0375, 0.188], [0.0355, 0.206], [0.028, 0.224], [0.0185, 0.237], [0.0145, 0.252], [0.0135, 0.291], [0.0152, 0.2925], [0.0152, 0.299], [0.0135, 0.301]],
  jug: [[0, 0.012], [0.04, 0.006], [0.062, 0], [0.074, 0.008], [0.079, 0.022], [0.08, 0.04], [0.0765, 0.048], [0.08, 0.056], [0.08, 0.075], [0.0765, 0.083], [0.08, 0.091], [0.08, 0.182], [0.0765, 0.19], [0.08, 0.198], [0.079, 0.215], [0.068, 0.245], [0.047, 0.268], [0.026, 0.281], [0.0225, 0.286], [0.0225, 0.296]],
};
const evalProfile = (P) => { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const f = (s) => { s = clamp(s, 0, S.at(-1)); let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1]), a = P[i - 1], b = P[i], l = S[i] - S[i - 1]; return { r: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), nr: (b[1] - a[1]) / l, ny: -(b[0] - a[0]) / l }; }; f.len = S.at(-1); f.at = (y) => { let i = 5; while (i < P.length - 1 && P[i][1] < y) i++; return S[i - 1] + (S[i] - S[i - 1]) * clamp((y - P[i - 1][1]) / (P[i][1] - P[i - 1][1] || 1)); }; return f; };
export function lathe(P, seg = 32, cy = 0) { return new THREE.LatheGeometry(P.map(([r, y]) => V2(Math.max(r, 1e-5), y - cy)), seg); }
/** Contents of a lathed vessel up to `fill`, with a flat surface on top. */
export function liquid(P, fill, cy, inset = 0.0022, seg = 28) {
  const o = []; for (let i = 0; i < P.length; i++) { const [r, y] = P[i]; if (y > fill) { const [pr, py] = P[i - 1], t = (fill - py) / (y - py); o.push([lerp(pr, r, t) - inset, fill]); break; } o.push([Math.max(0, r - inset), y + inset]); }
  const e = o.at(-1); o.push([e[0] - 1e-4, fill], [0, fill]); return lathe(o, seg, cy);
}

/** Glass shell shards of a lathed bottle: jagged base cup, neck ring and Voronoi pieces of the wall, finer where theta = 0 (the bullet side). */
export function bottleShards(P, cy, { n = 22, th = 0.0026, y0 = 0.016, y1 = 0.2, seed = 1 }) {
  const f = evalProfile(P), r = rng(seed), R = P[5][0], s0 = f.at(y0), s1 = f.at(y1), out = [], up = new THREE.Vector3(0, 1, 0), UV = [0, 0];
  const j0 = (a) => 0.011 + 0.026 * fbm2(Math.cos(a) * 3 + seed, Math.sin(a) * 3, 3, seed), j1 = (a) => -0.008 + 0.024 * fbm2(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + seed, 3, seed + 4);
  const map = (a, s, inner) => { const q = f(s), k = inner ? th : 0, rr = Math.max(0.0008, q.r - q.nr * k), sg = inner ? -1 : 1; return [new THREE.Vector3(Math.sin(a) * rr, q.y - q.ny * k - cy, Math.cos(a) * rr), new THREE.Vector3(Math.sin(a) * q.nr * sg, q.ny * sg, Math.cos(a) * q.nr * sg)]; };
  const warp = (a, v) => { const t = clamp((v - s0) / (s1 - s0)); return v + j0(a) * (1 - t) + j1(a) * t; };
  const shellGrid = (lo, hi, na, ns, edgeHi) => {
    const T = new Tri();
    for (let i = 0; i < na; i++) for (let k = 0; k < ns; k++) for (const inn of [false, true]) { const A = i / na * TAU, B = (i + 1) / na * TAU, q = (a, kk) => map(a, lerp(lo(a), hi(a), kk / ns), inn), a = q(A, k), b = q(B, k), c = q(B, k + 1), d = q(A, k + 1); if (inn) { T.t(a[0], d[0], c[0], a[1], d[1], c[1], UV, UV, UV); T.t(a[0], c[0], b[0], a[1], c[1], b[1], UV, UV, UV); } else { T.t(a[0], b[0], c[0], a[1], b[1], c[1], UV, UV, UV); T.t(a[0], c[0], d[0], a[1], c[1], d[1], UV, UV, UV); } }
    for (let i = 0; i < na; i++) { const A = i / na * TAU, B = (i + 1) / na * TAU, e = edgeHi ? hi : lo, a = map(A, e(A))[0], b = map(B, e(B))[0], c = map(B, e(B), true)[0], d = map(A, e(A), true)[0]; if (edgeHi) { T.flat(a, b, c, UV, UV, UV); T.flat(a, c, d, UV, UV, UV); } else { T.flat(a, c, b, UV, UV, UV); T.flat(a, d, c, UV, UV, UV); } } return T.geo();
  };
  out.push({ ...piece(shellGrid(() => 0.0005, (a) => s0 + j0(a), 26, 4, true), up.clone().negate(), y0 * 0.7), base: true });
  out.push({ ...piece(shellGrid((a) => s1 + j1(a), () => f.len, 22, 5, false), up, 0.014), neck: true });
  const C = TAU * R, sites = []; for (let i = 0; i < n; i++) { const front = i < n * 0.6; sites.push([(front ? r.gauss() * 0.65 : r.range(-Math.PI, Math.PI)) * R, front ? lerp(s0, s1, clamp(0.42 + r.gauss() * 0.17, 0.05, 0.95)) : r.range(s0, s1)]); }
  sites.forEach(([u, v], i) => {
    let G = [[u - C / 2, s0], [u + C / 2, s0], [u + C / 2, s1], [u - C / 2, s1]];
    for (let j = 0; j < n && G.length; j++) for (const sh of [-C, 0, C]) { if (j === i && !sh) continue; const x = sites[j][0] + sh, y = sites[j][1], nx = x - u, ny = y - v; G = clip2(G, nx, ny, nx * (x + u) / 2 + ny * (y + v) / 2); } if (G.length < 3) return;
    G = densify(G, 0.011).map(([x, y]) => { const a = x / R; return [a, warp(a, y)]; }); const c = centroid(G), T = new Tri(), m = G.length;
    for (const inn of [false, true]) { const ce = map(c[0], c[1], inn), O = G.map((g) => map(g[0], g[1], inn)), M = G.map((g) => map(lerp(c[0], g[0], 0.55), lerp(c[1], g[1], 0.55), inn)), q = (a, b, d) => (inn ? T.t(a[0], d[0], b[0], a[1], d[1], b[1], UV, UV, UV) : T.t(a[0], b[0], d[0], a[1], b[1], d[1], UV, UV, UV)); for (let k = 0; k < m; k++) { const l = (k + 1) % m; q(ce, M[k], M[l]); q(M[k], O[k], O[l]); q(M[k], O[l], M[l]); } }
    for (let k = 0; k < m; k++) { const l = (k + 1) % m, a = map(...G[k])[0], b = map(...G[l])[0], d = map(...G[l], true)[0], e = map(...G[k], true)[0]; T.flat(a, d, b, UV, UV, UV); T.flat(a, e, d, UV, UV, UV); }
    out.push(piece(T.geo(), map(c[0], c[1])[1], 0.0022));
  }); return out;
}
export function sliver(seed) { const r = rng(seed), T = new Tri(), P = [0, 1, 2, 3].map((i) => { const a = i / 4 * TAU + r() * 0.9, q = r.range(0.0025, 0.0075); return [Math.cos(a) * q, Math.sin(a) * q]; }), t = 0.001, A = P.map(([x, z]) => new THREE.Vector3(x, t, z)), B = P.map(([x, z]) => new THREE.Vector3(x, -t, z)), u = [0, 0]; T.flat(A[0], A[2], A[1], u, u, u); T.flat(A[0], A[3], A[2], u, u, u); T.flat(B[0], B[1], B[2], u, u, u); T.flat(B[0], B[2], B[3], u, u, u); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; T.flat(A[i], A[j], B[j], u, u, u); T.flat(A[i], B[j], B[i], u, u, u); } return { ...piece(T.geo(), new THREE.Vector3(0, 1, 0), 0.0015), off: new THREE.Vector3() }; }

// ---- fruit
const SURF = {
  melon: (d, o) => { const k = 1 + 0.012 * fbm2(d.x * 3 + 5, d.y * 3 + d.z * 2, 2, 3); return o.set(d.x * 0.118 * k, d.y * 0.112 * k, d.z * 0.118 * k); },
  pumpkin: (d, o) => { const a = Math.atan2(d.x, d.z), rib = Math.abs(Math.sin(a * 5 + 0.3 * Math.sin(a * 2))) ** 0.55, h = Math.hypot(d.x, d.z), k = 0.135 * (0.86 + 0.14 * rib * smooth(h * 1.4)) * (1 + 0.05 * Math.sin(a + 1)); return o.set(d.x * k, d.y * 0.104 * (1 - 0.3 * Math.exp(-h * h * 9)), d.z * k); },
};
const dirUV = (d, row, near) => { let u = Math.atan2(d.x, d.z) / TAU + 0.5; if (near !== undefined) u += Math.round(near - u); return [u, 1 - (row + clamp(Math.acos(clamp(d.y, -1, 1)) / Math.PI, 0.01, 0.99)) / 5]; };
export function fruit(kind) {
  const f = SURF[kind], row = kind === 'melon' ? 0 : 2, g = new THREE.SphereGeometry(1, 48, 28), p = g.attributes.position, uv = g.attributes.uv, d = new THREE.Vector3(), o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); f(d, o); p.setXYZ(i, o.x, o.y, o.z); uv.setXY(i, uv.getX(i), 1 - (row + clamp(1 - uv.getY(i), 0.01, 0.99)) / 5); }
  // SphereGeometry: x = -cos(u), z = sin(u), so atan2(x, z) / TAU + 0.5 equals u + 0.25: the skin lines up with the chunks
  for (let i = 0; i < p.count; i++) uv.setX(i, uv.getX(i) + 0.25);
  g.computeVertexNormals(); return g;
}
export function stem(kind) {
  const P = kind === 'melon' ? [[0.0045, 0], [0.003, 0.012], [0.0026, 0.03], [0, 0.031]] : [[0.02, -0.004], [0.012, 0.01], [0.0095, 0.03], [0.012, 0.042], [0, 0.044]], g = lathe(P, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + y * y * (kind === 'melon' ? 12 : 6)); }
  g.translate(0, kind === 'melon' ? 0.111 : 0.072, 0); g.computeVertexNormals(); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.9 + uv.getX(i) * 0.05, 1 - 4.2 / 5); return g;
}
/** Wet chunks: spherical Voronoi cones with skin outside and torn flesh on the sides. */
export function fruitChunks(kind, n = 14, seed = 2) {
  const f = SURF[kind], row = kind === 'melon' ? 0 : 2, hollow = kind === 'pumpkin', r = rng(seed), S = [], out = [], e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + r() * 0.8, h = Math.sqrt(1 - y * y); S.push(new THREE.Vector3(Math.cos(a) * h + r.gauss() * 0.16, y + r.gauss() * 0.16, Math.sin(a) * h + r.gauss() * 0.16).normalize()); }
  const P = (d, k) => f(d, new THREE.Vector3()).multiplyScalar(k), N = (d) => { const b1 = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), b2 = d.clone().cross(b1), a = P(d, 1), b = P(d.clone().addScaledVector(b1, 0.02).normalize(), 1), c = P(d.clone().addScaledVector(b2, 0.02).normalize(), 1); return b.sub(a).cross(c.sub(a)).normalize(); };
  for (const s of S) {
    e1.set(Math.abs(s.y) > 0.9 ? 1 : 0, Math.abs(s.y) > 0.9 ? 0 : 1, 0).cross(s).normalize(); e2.crossVectors(s, e1); let G = [[-3, -3], [3, -3], [3, 3], [-3, 3]];
    for (const q of S) { if (q === s) continue; const nx = q.x - s.x, ny = q.y - s.y, nz = q.z - s.z; G = clip2(G, nx * e1.x + ny * e1.y + nz * e1.z, nx * e2.x + ny * e2.y + nz * e2.z, -(nx * s.x + ny * s.y + nz * s.z)); } if (G.length < 3) continue;
    G = densify(G, 0.24); const T = new Tri(), D = G.map(([x, y]) => s.clone().addScaledVector(e1, x).addScaledVector(e2, y).normalize()), m = D.length, u0 = dirUV(s, row)[0], core = hollow ? 0.72 : r.range(0.12, 0.38);
    const uo = (d) => dirUV(d, row, u0), Md = D.map((d) => d.clone().lerp(s, 0.5).normalize()), No = D.map(N), Nm = Md.map(N), n0 = N(s);
    for (let k = 0; k < m; k++) { const l = (k + 1) % m; T.t(P(s, 1), P(Md[k], 1), P(Md[l], 1), n0, Nm[k], Nm[l], uo(s), uo(Md[k]), uo(Md[l])); T.t(P(Md[k], 1), P(D[k], 1), P(D[l], 1), Nm[k], No[k], No[l], uo(Md[k]), uo(D[k]), uo(D[l])); T.t(P(Md[k], 1), P(D[l], 1), P(Md[l], 1), Nm[k], No[l], Nm[l], uo(Md[k]), uo(D[l]), uo(Md[l])); }
    // torn walls: rows from skin to core, jittered
    const K = hollow ? [1, 0.93, 0.82, core] : [1, 0.94, 0.75, 0.55, core], J = D.map(() => K.map((_, i) => (i ? r.gauss() * 0.045 * Math.min(1, i / 1.5) : 0))), W = D.map((d, i) => K.map((k, q) => P(q ? d.clone().lerp(s, 0.02 + Math.abs(J[i][q]) * 2).normalize() : d, k + J[i][q])));
    const uf = (i, q) => [u0 + i / m * 0.35, 1 - (row + 1 + clamp(1 - K[q] + J[i % m][q] * 0.5, 0.015, 0.98)) / 5], last = K.length - 1, ce = P(s, core * (hollow ? 1.05 : 1.5));
    for (let k = 0; k < m; k++) { const l = (k + 1) % m; for (let q = 0; q < last; q++) { T.flat(W[k][q], W[l][q + 1], W[l][q], uf(k, q), uf(k + 1, q + 1), uf(k + 1, q)); T.flat(W[k][q], W[k][q + 1], W[l][q + 1], uf(k, q), uf(k, q + 1), uf(k + 1, q + 1)); } T.flat(W[k][last], ce, W[l][last], uf(k, last), uf(k, last - 1), uf(k + 1, last)); }
    out.push(piece(T.geo(), s, 0.028));
  } return out;
}

// ---- flat round things: axis Y
const DISC = { clay: { R: 0.054, th: 0.004, h: (q) => 0.02 * (1 - smooth((q - 0.55) / 0.35)) + (q < 0.4 ? 0.003 : 0), cell: 0 }, plate: { R: 0.118, th: 0.0042, h: (q) => 0.017 * smooth((q - 0.55) / 0.4), cell: 1 } };
const discUV = (kind, x, z, R) => [(DISC[kind].cell + 0.02 + 0.96 * (x / R * 0.5 + 0.5)) / 4, 1 - (4.02 + 0.96 * (z / R * 0.5 + 0.5)) / 5];
export function disc(kind) { const { R, th, h } = DISC[kind], P = []; for (let i = 0; i <= 14; i++) P.push([R * i / 14, h(i / 14)]); const top = [...P].reverse().map(([r, y]) => [r, y + th]), g = lathe([...P, [R * 1.005, h(1) + th / 2], ...top], 44), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, ...discUV(kind, p.getX(i), p.getZ(i), R)); return g; }
export function discShards(kind, n, seed) {
  const { R, th, h, cell } = DISC[kind], r = rng(seed), S = [], out = [], edge = [(cell + 2.5) / 4, 1 - 4.6 / 5]; for (let i = 0; i < n; i++) { const a = r() * TAU, q = i < n * 0.5 ? R * 0.42 * Math.sqrt(r()) : R * Math.sqrt(r.range(0.2, 1)); S.push([Math.cos(a) * q, Math.sin(a) * q]); }
  const circle = Array.from({ length: 30 }, (_, i) => [Math.cos(i / 30 * TAU) * R, Math.sin(i / 30 * TAU) * R]);
  S.forEach(([u, v], i) => {
    let G = circle; S.forEach(([x, y], j) => { if (j !== i && G.length) G = clip2(G, x - u, y - v, (x * x - u * u + y * y - v * v) / 2); }); if (G.length < 3) return;
    G = densify(G, R * 0.22); const c = centroid(G), m = G.length, T = new Tri(), P = ([x, z], t) => new THREE.Vector3(x, h(Math.hypot(x, z) / R) + t, z), U = ([x, z]) => discUV(kind, x, z, R), M = G.map((g) => [lerp(c[0], g[0], 0.5), lerp(c[1], g[1], 0.5)]);
    for (let k = 0; k < m; k++) { const l = (k + 1) % m; for (const t of [th, 0]) { const q = (a, b, d) => (t ? T.flat(P(a, t), P(d, t), P(b, t), U(a), U(d), U(b)) : T.flat(P(a, t), P(b, t), P(d, t), U(a), U(b), U(d))); q(c, M[k], M[l]); q(M[k], G[k], G[l]); q(M[k], G[l], M[l]); } const a = P(G[k], th), b = P(G[l], th), d = P(G[l], 0), e = P(G[k], 0); T.flat(a, b, d, edge, edge, edge); T.flat(a, d, e, edge, edge, edge); }
    out.push(piece(T.geo(), new THREE.Vector3(c[0], 0.01, c[1]), th * 0.7));
  }); return out;
}

// ---- cans, tyres, drum, tank. attribute aPart: 0 printed label, 1 bare metal
const part = (g, f) => { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = f(p.getX(i), p.getY(i), p.getZ(i)); g.setAttribute('aPart', new THREE.BufferAttribute(a, 1)); return g; };
export function tin(R, H) {
  const P = [[0, 0.003], [R * 0.5, 0.003], [R * 0.52, 0.002], [R * 0.82, 0.002], [R * 0.86, 0.004], [R * 0.95, 0.004], [R * 0.97, 0], [R * 1.02, 0.0003], [R * 1.03, 0.0025], [R, 0.0042]], top = P.map(([r, y]) => [r, H - y]).reverse(), n = 14;
  for (let i = 0; i <= n; i++) P.push([R - (i > 3 && i < n - 3 && i % 2 ? 0.0006 : 0), lerp(0.0055, H - 0.0055, i / n)]);
  const g = lathe([...P, ...top], 32, H / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setY(i, clamp((p.getY(i) + H / 2 - 0.0055) / (H - 0.011), 0.004, 0.996)); return part(g, (x, y, z) => (Math.abs(y) > H / 2 - 0.0053 || Math.hypot(x, z) < R * 0.96 ? 1 : 0));
}
/** bottle label (slightly larger open cylinder) and cap */
export function trim(R, y0, y1, arc, cap, cy) { const a = new THREE.CylinderGeometry(R + 0.00045, R + 0.00045, y1 - y0, 28, 1, true, -arc / 2, arc); a.translate(0, (y0 + y1) / 2 - cy, 0); return [part(a, () => 0), part(lathe(cap, 24, cy), () => 1)]; }
export function tyre() {
  const P = [[0.205, -0.082], [0.2, -0.088], [0.212, -0.094], [0.24, -0.1], [0.275, -0.1], [0.3, -0.092], [0.314, -0.08], [0.32, -0.06], [0.323, 0], [0.32, 0.06], [0.314, 0.08], [0.3, 0.092], [0.275, 0.1], [0.24, 0.1], [0.212, 0.094], [0.2, 0.088], [0.205, 0.082], [0.225, 0.08], [0.27, 0.08], [0.292, 0.06], [0.297, 0], [0.292, -0.06], [0.27, -0.08], [0.225, -0.08], [0.205, -0.082]];
  const g = lathe(P, 56), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i), k = i % P.length; uv.setXY(i, uv.getX(i) * 6, k > 16 ? 0.97 : Math.abs(y) < 0.081 && r > 0.3 ? 0.5 + y / 0.16 * 0.49 : 0.77 + clamp((0.318 - r) / 0.12) * 0.18); } g.rotateX(Math.PI / 2); return g;
}
export function drum(R = 0.288, H = 0.88) {
  const cap = [[0, 0.012], [R * 0.93, 0.012], [R * 0.95, 0], [R * 1.012, 0], [R * 1.015, 0.012], [R, 0.018]], mid = []; for (const y of [0.31, 0.57]) mid.push([R, y - 0.02], [R + 0.004, y - 0.012], [R + 0.0105, y], [R + 0.004, y + 0.012], [R, y + 0.02]); for (const y of [0.09, 0.16, 0.23, 0.37, 0.44, 0.51, 0.63, 0.7, 0.77]) mid.push([R, y]); mid.sort((a, b) => a[1] - b[1]);
  const g = lathe([...cap, ...mid, ...cap.map(([r, y]) => [r, H - y]).reverse()], 40, H / 2), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.hypot(x, z) < R * 0.96) uv.setXY(i, 0.75 + x / R * 0.12, 0.125 + z / R * 0.12); else uv.setY(i, 0.27 + clamp(p.getY(i) / H + 0.5) * 0.72); } return g;
}
export function tank(R = 0.15, H = 0.46) { const P = [[0, 0.03]]; for (let i = 1; i <= 7; i++) { const a = i / 14 * Math.PI; P.push([Math.sin(a) * R, 0.03 + 0.085 * (1 - Math.cos(a))]); } for (let i = 1; i < 6; i++) P.push([R, lerp(0.115, H - 0.12, i / 6)]); for (let i = 7; i >= 0; i--) { const a = i / 14 * Math.PI; P.push([Math.sin(a) * R, H - 0.035 - 0.085 * (1 - Math.cos(a))]); } const g = lathe(P, 36, H / 2), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setY(i, 0.27 + clamp(p.getY(i) / H + 0.5) * 0.72); return g; }

// ---- textures
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const tex = (c, srgb = true, rep = false) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = THREE.RepeatWrapping; return t; };
export const LABELS = ['lager', 'velvet', 'dark', 'spirit', 'wine', 'stew', 'beans', 'milk', 'paint', 'water', 'sprats', 'peas'];
export function labelAtlas() {
  const [c, g] = canvas(2048, 2048), CW = 1024, CH = 340, r = rng(5), T = (s, x, y, size, col, w = 700) => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }, bg = (col) => { g.fillStyle = col; g.fillRect(0, 0, CW, CH); }, T2 = (t, y, size, col) => { for (const x of [256, 768]) T(t, x, y, size, col); }, bar = (col, y, h) => { g.fillStyle = col; g.fillRect(0, y, CW, h); };
  const D = [
    () => { bg('#d9d2ba'); bar('#23452f', 26, 54); bar('#23452f', 262, 50); T2('ПОЛИГОН', 172, 128, '#23452f'); T2('СВЕТЛОЕ ПИВО 0.5 Л', 54, 42, '#d9d2ba'); T2('АЛК. 4.5 %', 288, 38, '#d9d2ba'); },
    () => { bg('#a87c30'); for (const x of [256, 768]) { g.fillStyle = '#ddd2b4'; g.beginPath(); g.ellipse(x, 170, 205, 138, 0, 0, 7); g.fill(); g.strokeStyle = '#6e2a1e'; g.lineWidth = 8; g.stroke(); } T2('СТРЕЛКОВОЕ', 150, 96, '#6e2a1e'); T2('СОЛОДОВОЕ', 230, 46, '#3a2417'); },
    () => { bg('#1d1a17'); g.strokeStyle = '#b39a5e'; g.lineWidth = 6; for (const x of [56, 568]) g.strokeRect(x, 24, 400, 292); T2('СТАУТ № 7', 150, 118, '#cdb57a'); T2('ТЁМНОЕ', 250, 50, '#cdb57a'); },
    () => { bg('#d6d4cb'); bar('#25466e', 0, 22); bar('#25466e', 318, 22); T2('ДИСТИЛЛЯТ', 140, 112, '#25466e'); T2('ТЕХНИЧЕСКИЙ', 216, 46, '#25466e'); T2('НЕ ДЛЯ ПИТЬЯ', 270, 46, '#7d2c21'); },
    () => { bg('#d8cdb0'); T('Каберне', 512, 130, 140, '#4a1420'); g.fillStyle = '#4a1420'; g.fillRect(312, 200, 400, 4); T('КРАСНОЕ СУХОЕ', 512, 246, 52, '#4a1420', 500); },
    () => { bg('#4c5a34'); bar('#8f3d28', 212, 78); for (const x of [256, 768]) { T('ТУШЁНКА', x, 118, 136, '#e2d9b8'); T('ГОВЯДИНА · ВЫСШИЙ СОРТ', x, 252, 50, '#e2d9b8'); } },
    () => { bg('#7c2c20'); bar('#d6c9a4', 70, 130); for (const x of [256, 768]) { T('ФАСОЛЬ', x, 138, 132, '#5a1c12'); T('В ТОМАТНОМ СОУСЕ', x, 260, 56, '#e4d6ae'); } },
    () => { bg('#dfe2e0'); g.fillStyle = '#2f5f93'; for (let x = 0; x < CW; x += 64) for (const [a, b] of [[0, 70], [CH, CH - 60]]) { g.beginPath(); g.moveTo(x, a); g.lineTo(x + 32, b); g.lineTo(x + 64, a); g.fill(); } for (const x of [256, 768]) { T('МОЛОКО', x, 138, 110, '#2f5f93'); T('СГУЩЁННОЕ С САХАРОМ', x, 226, 50, '#2f5f93'); } },
    () => { bg('#8f938f'); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '110,66,34' : '60,50,40'},${r.range(0.1, 0.45)})`; g.beginPath(); g.ellipse(r() * CW, r() * CH, r.range(10, 90), r.range(6, 40), r(), 0, 7); g.fill(); } },
    () => { bg('#d8dee0'); bar('#3f6f92', 230, 60); T('ВОДА', 512, 122, 190, '#2c5676'); T('ПИТЬЕВАЯ · 5 Л', 512, 262, 50, '#e8ecec'); },
    () => { bg('#23262a'); bar('#b08d3c', 60, 14); bar('#b08d3c', 262, 14); for (const x of [256, 768]) { T('ШПРОТЫ', x, 150, 128, '#c9a65a'); T('В МАСЛЕ', x, 226, 50, '#c9a65a'); } },
    () => { bg('#d6d2b2'); g.fillStyle = '#4e7a35'; g.beginPath(); for (let x = 0; x <= CW; x += 8) g.lineTo(x, 226 + Math.sin(x / CW * TAU * 4) * 16); g.lineTo(CW, CH); g.lineTo(0, CH); g.fill(); for (const x of [256, 768]) T('ГОРОШЕК', x, 122, 130, '#355a22'); },
  ];
  D.forEach((f, i) => { g.save(); g.translate((i % 2) * CW, (i >> 1) * CH); g.beginPath(); g.rect(0, 0, CW, CH); g.clip(); f(); for (let k = 0; k < 240; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,30,18' : '235,228,205'},${r() * 0.22})`; g.fillRect(r() * CW, r() * CH, r.range(1, 16), r.range(1, 3)); } const q = g.createLinearGradient(0, 0, 0, CH); q.addColorStop(0, 'rgba(50,36,18,.3)'); q.addColorStop(0.12, 'rgba(50,36,18,0)'); q.addColorStop(0.85, 'rgba(50,36,18,0)'); q.addColorStop(1, 'rgba(50,36,18,.35)'); g.fillStyle = q; g.fillRect(0, 0, CW, CH); g.restore(); });
  return tex(c);
}
/** uv offset of a label; its size in uv is LABEL_UV */
export const LABEL_UV = [0.5, 340 / 2048];
export const labelCell = (name) => { const i = LABELS.indexOf(name); return [(i % 2) / 2, 1 - ((i >> 1) + 1) * 340 / 2048]; };
/** 5 rows: melon skin, melon flesh, pumpkin skin, pumpkin flesh, misc cells (clay, plate, clay edge, stem + plate edge) */
export function organicAtlas() {
  const W = 1024, R = 400, [c, g] = canvas(W, R * 5), im = g.createImageData(W, R * 5), d = im.data, r = rng(8), px = (x, y, a) => { const i = (y * W + x) * 4; d[i] = a[0]; d[i + 1] = a[1]; d[i + 2] = a[2]; d[i + 3] = 255; }, mix = (a, b, t) => { t = clamp(t); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
  const nz = (x, y, s, sd, o) => fbm2(Math.cos(x / W * TAU) * s, Math.sin(x / W * TAU) * s + y / R * s * 1.7, o, sd), RIM = [58, 84, 130];
  for (let y = 0; y < R; y++) for (let x = 0; x < W; x++) {
    const v = y / R, pole = Math.sin(v * Math.PI), n = nz(x, y, 7, 1, 3), n2 = nz(x, y, 26, 5, 2), f = nz(x, y, 12, 9, 2), st = Math.abs(Math.sin(x / W * Math.PI * 10 + n * 0.9 + n2 * 0.55)), w = 0.42 + n * 0.35 + (1 - pole) * 0.2;
    px(x, y, mix(mix([146, 160, 92], [34, 62, 30], smooth((w - st + 0.12) / 0.26)), [186, 178, 110], smooth((n2 - 0.2) * 2) * 0.3));
    let m = v < 0.05 ? mix([70, 96, 44], [196, 206, 150], v / 0.05) : v < 0.14 ? mix([206, 214, 168], [218, 128, 104], (v - 0.05) / 0.09) : mix([204, 62, 48], [186, 34, 30], (v - 0.14) * 1.6 + f * 0.6); px(x, y + R, mix(m, [236, 120, 96], smooth(f * 2.2 - 0.35) * 0.5));
    m = mix([132, 66, 24], [180, 100, 38], Math.abs(Math.sin(x / W * Math.PI * 10)) ** 0.5); m = mix(m, [214, 142, 66], smooth(n * 1.6) * 0.6); px(x, y + 2 * R, mix(m, [112, 84, 40], smooth(n2 * 3 - 0.8) * 0.5 + (1 - pole) ** 3 * 0.7));
    m = v < 0.04 ? [186, 104, 36] : mix([222, 156, 62], [206, 122, 40], v * 2 + f); px(x, y + 3 * R, mix(m, [240, 196, 110], smooth(Math.sin(y * 0.9 + n * 16) * 0.5 + n2) * 0.4));
    const cell = x >> 8, q = Math.hypot((x & 255) / 256 - 0.5, v - 0.5) * 2 / 0.96; m = cell === 0 ? (q < 0.42 ? [168, 76, 38] : q < 0.72 ? [158, 70, 34] : [150, 64, 32]) : cell === 1 ? ((q > 0.78 && q < 0.83) || (q > 0.9 && q < 0.96) ? RIM : [214, 210, 198]) : cell === 2 ? [128, 52, 26] : v < 0.4 ? [92, 84, 44] : [226, 220, 206];
    px(x, y + 4 * R, mix(m, [90, 80, 66], clamp(n2 * 0.5 + 0.1) * 0.4 + (cell === 0 && Math.abs(Math.sin(q * 60)) < 0.12 ? 0.1 : 0)));
  }
  g.putImageData(im, 0, 0); const seed = (y, col, a, b) => { g.save(); g.translate(r() * W, y); g.rotate(r.range(-0.6, 0.6)); g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(-2, -b * 0.6, 2, 5); g.restore(); };
  for (let i = 0; i < 70; i++) seed(R + R * r.range(0.24, 0.6), '#17110d', 6, 11); for (let i = 0; i < 40; i++) seed(3 * R + R * r.range(0.2, 0.32), '#e4d6a4', 7, 13); return tex(c, true, true);
}
export function tyreTexture() {
  const [c, g] = canvas(512, 1024), r = rng(3); g.fillStyle = '#242322'; g.fillRect(0, 0, 512, 1024); g.fillStyle = '#0a0a0a';
  for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { g.save(); g.translate(k * 64 + 32, 512 + s * 145); g.transform(1, 0, s * 0.35, 1, 0, 0); g.fillRect(-9, -100, 16, 200); g.restore(); } for (const y of [430, 512, 594]) g.fillRect(0, y - 9, 512, 18);
  g.fillStyle = 'rgba(120,104,80,.35)'; for (let i = 0; i < 900; i++) g.fillRect(r() * 512, r() * 1024, r.range(1, 7), r.range(1, 3)); g.fillStyle = 'rgba(98,84,62,.28)'; g.fillRect(0, 250, 512, 524); g.fillStyle = '#3b3936'; g.font = `700 60px ${FONT}`; g.textAlign = 'center'; g.fillText('185/75 R16', 256, 150); g.fillRect(0, 60, 512, 5); g.fillRect(0, 205, 512, 4); return tex(c, true, true);
}
export function vesselTexture(kind) {
  const [c, g] = canvas(1024, 768), r = rng(kind.length), red = kind === 'drum' ? '#6b241b' : '#74261d', bone = '#d8cfb4'; g.fillStyle = red; g.fillRect(0, 0, 1024, 768); const T = (s, x, y, z) => { g.font = `700 ${z}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = bone; g.fillText(s, x, y); };
  for (const x of [256, 768]) if (kind === 'drum') { T('ОГНЕОПАСНО', x, 290, 88); g.save(); g.translate(x, 440); g.rotate(Math.PI / 4); g.fillStyle = bone; g.fillRect(-62, -62, 124, 124); g.fillStyle = red; g.fillRect(-54, -54, 108, 108); g.restore(); g.fillStyle = bone; g.beginPath(); g.moveTo(x - 24, 474); g.bezierCurveTo(x - 46, 436, x - 14, 424, x - 12, 390); g.bezierCurveTo(x + 14, 404, x + 10, 424, x + 18, 430); g.bezierCurveTo(x + 24, 424, x + 22, 418, x + 24, 412); g.bezierCurveTo(x + 44, 446, x + 30, 468, x + 22, 474); g.fill(); } else T('ПРОПАН', x, 300, 150);
  for (let i = 0; i < 260; i++) { const x = r() * 1024, y = r() < 0.5 ? r() * 768 : r.pick([20, 180, 380, 540, 560]) + r.gauss() * 14, s = r.range(2, 16); g.fillStyle = `rgba(${r() < 0.6 ? '62,34,20' : '120,110,100'},${r.range(0.3, 0.85)})`; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; g.lineTo(x + Math.cos(a) * s * r.range(0.4, 1.3), y + Math.sin(a) * s * r.range(0.3, 0.8)); } g.fill(); if (r() < 0.25) { const q = g.createLinearGradient(0, y, 0, y + 90); q.addColorStop(0, 'rgba(70,36,18,.45)'); q.addColorStop(1, 'rgba(70,36,18,0)'); g.fillStyle = q; g.fillRect(x - 2, y, r.range(3, 9), 90); } }
  return tex(c, true, true);
}
/** 2x2 atlas of splashes, white on transparent */
export function splatTexture() {
  const [c, g] = canvas(512, 512), r = rng(6);
  for (let q = 0; q < 4; q++) { const ox = (q % 2) * 256 + 128, oy = (q >> 1) * 256 + 128; g.save(); g.beginPath(); g.rect(ox - 128, oy - 128, 256, 256); g.clip(); g.fillStyle = '#fff'; g.filter = 'blur(1.5px)'; g.beginPath(); for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, R = (i % 2 ? 44 : 62) + r.range(-14, 28); g.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R); } g.fill(); for (let i = 0; i < 26; i++) { const a = r() * TAU, R = r.range(60, 116), s = r.range(1.5, 9) * (1.3 - R / 130); g.beginPath(); g.ellipse(ox + Math.cos(a) * R, oy + Math.sin(a) * R, s * 1.7, s, a, 0, 7); g.fill(); } g.restore(); }
  return tex(c, false);
}
