import * as THREE from 'three';
import * as K from '../kit.js';
const { ShapeUtils, Vector2 } = THREE;

/** monotone cubic through [[x, a, b, ...]]: profiles never overshoot their keys */
export function curve(keys) {
  const n = keys.length, m = keys[0].length - 1, h = [], T = [];
  for (let i = 0; i < n - 1; i++) h.push(keys[i + 1][0] - keys[i][0]);
  for (let c = 1; c <= m; c++) {
    const d = h.map((s, i) => (keys[i + 1][c] - keys[i][c]) / s), t = new Array(n); t[0] = d[0]; t[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) { const a = h[i - 1], b = h[i]; t[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); }
    T.push(t);
  }
  return (x) => {
    let i = 0; while (i < n - 2 && x > keys[i + 1][0]) i++; const s = h[i], u = Math.min(1, Math.max(0, (x - keys[i][0]) / s)), u2 = u * u, u3 = u2 * u;
    return T.map((t, c) => (2 * u3 - 3 * u2 + 1) * keys[i][c + 1] + (u3 - 2 * u2 + u) * s * t[i] + (3 * u2 - 2 * u3) * keys[i + 1][c + 1] + (u3 - u2) * s * t[i + 1]);
  };
}
/** Closed solid through outlines ring(z) -> [[x,y],...] (constant count). Ends get a worn chamfer. edge(i) marks worn points of the outline. */
export function sweep(ring, zs, { chamfer = 0.0006, crease = 40, wear = null, endWear = 1 } = {}) {
  const inset = (P, d) => { // move along the averaged edge normals
    const n = P.length, ccw = ShapeUtils.area(P.map((p) => new Vector2(...p))) > 0 ? 1 : -1;
    return P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [p[0] - ccw * ty / l * d, p[1] + ccw * tx / l * d]; });
  };
  const s = Math.sign(zs.at(-1) - zs[0]), R = zs.map((z) => ({ z, P: ring(z), w: 0 }));
  if (chamfer) { const a = R[0], b = R.at(-1); R.unshift({ z: a.z, P: inset(a.P, chamfer), w: 0 }); a.z += s * chamfer; a.w = endWear; R.push({ z: b.z, P: inset(b.P, chamfer), w: endWear }); b.z -= s * chamfer; }
  const pos = [], w = [], tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); w.push(k, k, k); }, n = R[0].P.length;
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, A = R[i], B = R[i + 1], a = [...A.P[j], A.z], b = [...A.P[k], A.z], c = [...B.P[k], B.z], d = [...B.P[j], B.z], v = B.w || wear?.(j, A.z) || 0; tri(a, b, c, v); tri(a, c, d, v);
  }
  for (const [r, rev] of [[R[0], 1], [R.at(-1), 0]]) for (const f of ShapeUtils.triangulateShape(r.P.map((p) => new Vector2(...p)), [])) { const q = f.map((i) => [...r.P[i], r.z]); rev ? tri(q[2], q[1], q[0], 0) : tri(...q, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(w), 1));
  if (K.signedVolume(g) < 0) for (const k of ['position', 'wear']) { const A = g.attributes[k], q = A.itemSize, e = A.array; for (let i = 0; i < A.count; i += 3) for (let c = 0; c < q; c++) { const t = e[(i + 1) * q + c]; e[(i + 1) * q + c] = e[(i + 2) * q + c]; e[(i + 2) * q + c] = t; } }
  return K.prep(g, { crease });
}
/** open spline through 2D points, n samples per piece */
export const smooth = (pts, n = 6, tension = 0.5) => new THREE.CatmullRomCurve3(pts.map(([a, b]) => new THREE.Vector3(a, b, 0)), false, 'catmullrom', tension).getPoints((pts.length - 1) * n).map((v) => [v.x, v.y]);
export const span = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

/** Stock-like body: keys [z, top, bottom, width, exponent]. inset(z) shrinks a ring (grooves). Returns {geo, half(z,y)}. */
export function skin(keys, { seg = 48, n = 60, inset = null, zs = [], chamfer = 0.0006, crease = 40 } = {}) {
  const f = curve(keys), z0 = keys[0][0], z1 = keys.at(-1)[0], Z = [...new Set([...span(z0, z1, n), ...zs])].sort((a, b) => a - b);
  const ring = (z) => { const [t, b, w, e] = f(z), d = inset?.(z) ?? 0, h = (t - b) / 2 - d, c = (t + b) / 2, q = 2 / e; return Array.from({ length: seg }, (_, i) => { const a = i / seg * Math.PI * 2, C = Math.cos(a), S = Math.sin(a); return [Math.sign(C) * Math.abs(C) ** q * (w / 2 - d), c + Math.sign(S) * Math.abs(S) ** q * h]; }); };
  return { f, geo: sweep(ring, Z, { chamfer, crease }), half: (z, y) => { const [t, b, w, e] = f(z), u = Math.abs((y - (t + b) / 2) / ((t - b) / 2)); return u >= 1 ? 0 : w / 2 * (1 - u ** e) ** (1 / e); } };
}
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
/** Raised diamond checkering on both flanks of a skin, inside polygon [[z,y],...] (rounded), framed by a low bead */
export function checker(S, poly, { pitch = 0.0019, h = 0.0005, sides = [1, -1], bead = 0.0006 } = {}) {
  poly = new THREE.CatmullRomCurve3(poly.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, 'catmullrom', 0.35).getPoints(56).slice(0, -1).map((v) => [v.x, v.y]);
  const zs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), pos = [], a = pitch * 0.94, b = pitch * 0.56;
  const at = (z, y, o, s) => [s * (S.half(z, y) + o), y, z];
  for (const s of sides) for (let r = 0, y = y0; y < y1; y += b, r++) for (let z = z0 + (r % 2) * a; z < z1; z += 2 * a) {
    if (!inside(poly, z, y)) continue; const c = at(z, y, h, s), q = [at(z - a * 0.93, y, 0.00003, s), at(z, y + b * 0.93, 0.00003, s), at(z + a * 0.93, y, 0.00003, s), at(z, y - b * 0.93, 0.00003, s)];
    for (let k = 0; k < 4; k++) s > 0 ? pos.push(...c, ...q[k], ...q[(k + 1) % 4]) : pos.push(...c, ...q[(k + 1) % 4], ...q[k]);
  }
  if (bead) { // mitred three-sided strip along the outline
    const n = poly.length, cw = ShapeUtils.area(poly.map((p) => new Vector2(...p))) > 0 ? 1 : -1, N = poly.map((p, i) => { const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [cw * (b[1] - a[1]) / l, -cw * (b[0] - a[0]) / l]; });
    const row = (i, k, o, s) => at(poly[i][0] + N[i][0] * k * bead, poly[i][1] + N[i][1] * k * bead, o, s), prof = [[-1.6, -0.0001], [-0.7, h * 1.05], [0.7, h * 1.05], [1.6, -0.0001]];
    for (const s of sides) for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const j = (i + 1) % n, a = row(i, ...prof[k], s), b = row(j, ...prof[k], s), c = row(j, ...prof[k + 1], s), d = row(i, ...prof[k + 1], s); s * cw < 0 ? pos.push(...a, ...c, ...b, ...a, ...d, ...c) : pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); return K.prep(g, { crease: 20, wear: 0.25 });
}
/** half-width lookup for a loft of tilted superellipse sections (same keys as K.loft), so checkering can sit on a pistol grip */
export function loftHalf(S) {
  const R = S.map((s) => ({ y: s.p[1], z: s.p[2], c: Math.cos(s.a * Math.PI / 180), s: Math.sin(s.a * Math.PI / 180), w: s.w, b: s.hb ?? s.h / 2, t: s.hb != null ? s.h - s.hb : s.h / 2, n: s.n })), off = (r, z, y) => (z - r.z) * r.c - (y - r.y) * r.s;
  return { half(z, y) { let i = 0; while (i < R.length - 2 && off(R[i + 1], z, y) > 0) i++; const a = R[i], b = R[i + 1], d0 = off(a, z, y), d1 = off(b, z, y), k = Math.min(1, Math.max(0, d0 / (d0 - d1 || 1))), q = (f) => a[f] + (b[f] - a[f]) * k, v = (y - q('y')) * q('c') + (z - q('z')) * q('s'), u = Math.abs(v) / (v > 0 ? q('t') : q('b')); return u >= 1 ? 0 : q('w') / 2 * (1 - u ** q('n')) ** (1 / q('n')); } };
}
/** Straight cut across one flank: [through cutter, chamfer cutter]. r = [z0,z1,y0,y1], x0..x1 depth, xs = surface, side +-1 */
export function flankCut([z0, z1, y0, y1], rad, x0, x1, xs, side = 1, ch = 0.0007) {
  const w = x1 - x0, cut = [K.side(K.rect(z0, y0, z1, y1, rad), w, { bevel: 0, x: side * (x0 + x1) / 2, seg: 8 }), K.side(K.rect(z0 - ch, y0 - ch, z1 + ch, y1 + ch, rad + ch), 0.01, { bevel: ch, x: side * (xs - ch + 0.005), seg: 8 })]; for (const g of cut) { const e = g.attributes.wear.array; for (let i = 0; i < e.length; i++) e[i] *= 0.45; } return cut;
}
/** 12 gauge shell pointing to -Z, origin at the case head; live = star crimp, fired = open mouth */
export function shell(L, fired = false) {
  const r = 0.0102, H = 0.0165, brass = K.lathe([[0, 0.0042], [0, 0.0106], [-0.0004, 0.0111], [-0.0014, 0.0111], [-0.0019, 0.01045], [-0.0028, 0.01045], [-0.0034, 0.0107], [-0.0042, 0.01045], [-H + 0.0006, 0.01042], [-H, 0.01025], [-H, 0.0095], [-0.0010, 0.0095], [-0.0010, 0.0042], [0, 0.0042]], { seg: 24, crease: 32 });
  const ribs = []; for (let i = 0; i < 5; i++) { const z = -H - 0.0040 - i * 0.0028; ribs.push([z, r], [z - 0.0006, r - 0.0002], [z - 0.0012, r]); }
  const hull = K.lathe(fired ? [[-H + 0.001, r - 0.0009], [-H + 0.001, r], ...ribs, [-L + 0.003, r], [-L, r + 0.0002], [-L, r - 0.0007], [-0.012, r - 0.0009], [-0.012, 0]] : [[-H + 0.001, 0], [-H + 0.001, r], ...ribs, [-L + 0.0022, r], [-L + 0.0008, r - 0.0004], [-L, r - 0.0014], [-L + 0.0001, r - 0.0021], [-L + 0.0012, r - 0.0027], [-L + 0.003, 0]], { seg: 24, crease: 32 });
  const primer = K.lathe([[0.0001, 0], [0.0001, 0.0026], [-0.0002, 0.0030], [-0.0002, 0.0042], [-0.0011, 0.0043], [-0.0011, 0]], { seg: 24 });
  if (fired) return { brass, hull: [hull], primer };
  const pos = [], N = 36, M = 4, R0 = r - 0.0024, pt = (i, j) => { const q = i / M * R0, a = j / N * 2 * Math.PI, f = i / M, fold = Math.abs(((j / N * 6) % 1) * 2 - 1); return [Math.cos(a) * q, Math.sin(a) * q, -L + 0.0022 - 0.0016 * f ** 2 + 0.0011 * (1 - Math.min(1, (1 - fold) * 4)) * Math.sin(Math.PI * (0.15 + 0.8 * f))]; };
  for (let i = 0; i < M; i++) for (let j = 0; j < N; j++) { const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1); pos.push(...a, ...c, ...b); if (i) pos.push(...a, ...d, ...c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); return { brass, hull: [hull, K.prep(g, { crease: 35 })], primer };
}
