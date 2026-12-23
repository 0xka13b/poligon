/**
 * Hard-surface modelling kit. All geometry is authored in GUN SPACE (metres, real dimensions):
 *   -Z = muzzle direction, +Y = up, +X = the shooter's right.  y=0 is the BORE AXIS, z=0 is the trigger face, x=0 centre plane.
 * Every function returns a prepared BufferGeometry (non-indexed; position, normal, uv, wear).
 *   uv   = box projection in METRES (so material detail maps have constant scale)
 *   wear = 1 on bevels/edges, 0 on flats; the materials use it for edge wear
 */
import * as THREE from 'three';
import { Evaluator, Brush, SUBTRACTION, ADDITION, INTERSECTION } from 'three-bvh-csg';
import { CALIBERS } from '../data/calibers.js';
const V = THREE.Vector3;

/* ---------- normals, uv, wear ---------- */
/** Vertex ids by quantised position: q = trunc(x * mul + add). Returns {ids, n}. Integer hashing: string keys here used to be half of the build time of a gun. */
function weld(d, n, quant) {
  let size = 16; while (size < n * 2) size <<= 1; const mask = size - 1, slot = new Int32Array(size).fill(-1), ids = new Int32Array(n), K3 = new Int32Array(n * 3); let m = 0;
  for (let i = 0, o = 0; i < n; i++, o += 3) {
    const x = quant(d[o]) | 0, y = quant(d[o + 1]) | 0, z = quant(d[o + 2]) | 0; let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791); h = (h ^ (h >>> 15)) & mask;
    for (;;) { const j = slot[h]; if (j < 0) { slot[h] = m; K3[m * 3] = x; K3[m * 3 + 1] = y; K3[m * 3 + 2] = z; ids[i] = m++; break; } if (K3[j * 3] === x && K3[j * 3 + 1] === y && K3[j * 3 + 2] === z) { ids[i] = j; break; } h = (h + 1) & mask; }
  }
  return { ids, n: m };
}
const Q20 = (v) => Math.round(v * 5e4), Q1 = (v) => v * 1e6 + 0.5;
/** Face-weighted normals: big flats stay flat, bevels shade round. crease in degrees. */
export function weightedNormals(geo, crease = 50) {
  const d = geo.attributes.position.array, n = geo.attributes.position.count, cosC = Math.cos(crease * Math.PI / 180), F = new Float64Array(n), U = new Float64Array(n); // per face: area vector and its unit vector
  for (let i = 0; i < n * 3; i += 9) {
    const ax = d[i], ay = d[i + 1], az = d[i + 2], bx = d[i + 3] - ax, by = d[i + 4] - ay, bz = d[i + 5] - az, cx = d[i + 6] - ax, cy = d[i + 7] - ay, cz = d[i + 8] - az, k = i / 3;
    const x = by * cz - bz * cy, y = bz * cx - bx * cz, z = bx * cy - by * cx, l = Math.sqrt(x * x + y * y + z * z) || 1; F[k] = x; F[k + 1] = y; F[k + 2] = z; U[k] = x / l; U[k + 1] = y / l; U[k + 2] = z / l;
  }
  const { ids, n: m } = weld(d, n, Q20), head = new Int32Array(m + 1), list = new Int32Array(n), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) head[ids[i] + 1]++; for (let i = 0; i < m; i++) head[i + 1] += head[i]; const fill = head.slice(0, m); for (let i = 0; i < n; i++) list[fill[ids[i]]++] = i - i % 3;
  for (let i = 0; i < n; i++) {
    const s = i - i % 3, ux = U[s], uy = U[s + 1], uz = U[s + 2]; let x = 0, y = 0, z = 0;
    for (let j = head[ids[i]], e = head[ids[i] + 1]; j < e; j++) { const f = list[j]; if (U[f] * ux + U[f + 1] * uy + U[f + 2] * uz >= cosC) { x += F[f]; y += F[f + 1]; z += F[f + 2]; } }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return geo;
}
export function boxUV(geo) {
  const d = geo.attributes.position.array, n = geo.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i += 9) {
    const ax = d[i], ay = d[i + 1], az = d[i + 2], bx = d[i + 3] - ax, by = d[i + 4] - ay, bz = d[i + 5] - az, cx = d[i + 6] - ax, cy = d[i + 7] - ay, cz = d[i + 8] - az;
    const x = Math.abs(by * cz - bz * cy), y = Math.abs(bz * cx - bx * cz), z = Math.abs(bx * cy - by * cx), m = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
    for (let o = i, j = i / 3 * 2; o < i + 9; o += 3, j += 2) { uv[j] = m === 0 ? -d[o + 2] : d[o]; uv[j + 1] = m === 1 ? -d[o + 2] : d[o + 1]; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
/** Normalise any geometry into kit form. wear: number | (faceNormal:Vector3, altitude:number)=>number */
export function prep(geo, { crease = 50, wear = 0, normals = true } = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'wear'].includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {}; g.clearGroups();
  if (!g.attributes.wear) {
    const p = g.attributes.position, w = new Float32Array(p.count);
    if (typeof wear === 'function') {
      const a = new V(), b = new V(), c = new V(), e = new V();
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
        const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)); b.sub(a); c.sub(a); e.copy(b).cross(c); const alt = e.length() / (L || 1); e.normalize();
        w.fill(wear(e, alt), i, i + 3);
      }
    } else w.fill(wear);
    g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
  }
  if (normals) weightedNormals(g, crease);
  return boxUV(g);
}
const M4 = () => new THREE.Matrix4();
/** transform a geometry in place: p [x,y,z] metres, r [x,y,z] DEGREES (XYZ order), s number|[x,y,z] */
export function xf(geo, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) {
  const sc = Array.isArray(s) ? s : [s, s, s], m = M4().compose(new V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r.map((d) => d * Math.PI / 180))), new V(...sc));
  geo.applyMatrix4(m);
  if (sc[0] * sc[1] * sc[2] < 0) flip(geo); // mirrored: restore winding
  return geo;
}
function flip(g) { for (const k in g.attributes) { const A = g.attributes[k], n = A.itemSize, d = A.array; for (let i = 0; i < A.count; i += 3) for (let c = 0; c < n; c++) { const t = d[(i + 1) * n + c]; d[(i + 1) * n + c] = d[(i + 2) * n + c]; d[(i + 2) * n + c] = t; } } }
export const mirrorX = (geo) => xf(geo.clone(), { s: [-1, 1, 1] });
export function merge(list) {
  list = list.flat(9).filter(Boolean); const n = list.reduce((s, g) => s + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
  for (const [k, sz] of [['position', 3], ['normal', 3], ['uv', 2], ['wear', 1]]) { const d = new Float32Array(n * sz); let o = 0; for (const g of list) { d.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(d, sz)); }
  return out;
}

/* ---------- 2D shapes ---------- */
/** Closed shape from points [a,b] or [a,b,radius] (radius = corner fillet). holes: array of the same, or {c:[a,b], r} circles */
export function shape(pts, holes = []) {
  const trace = (S, P) => {
    const n = P.length; let first = true;
    for (let i = 0; i < n; i++) {
      const [x, y, r = 0] = P[i];
      if (r > 0) {
        const A = P[(i + n - 1) % n], B = P[(i + 1) % n]; let ax = A[0] - x, ay = A[1] - y, bx = B[0] - x, by = B[1] - y; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
        const th = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))), t = Math.min(r / Math.tan(th / 2), la * (A[2] ? 0.5 : 0.98), lb * (B[2] ? 0.5 : 0.98));
        if (first) S.moveTo(x + ax * t, y + ay * t); else S.lineTo(x + ax * t, y + ay * t);
        S.quadraticCurveTo(x, y, x + bx * t, y + by * t);
      } else if (first) S.moveTo(x, y); else S.lineTo(x, y);
      first = false;
    }
    S.closePath(); return S;
  };
  const s = trace(new THREE.Shape(), pts);
  for (const h of holes) s.holes.push(h.c ? new THREE.Path().absarc(h.c[0], h.c[1], h.r, 0, Math.PI * 2, true) : trace(new THREE.Path(), h));
  return s;
}
export const rect = (a0, b0, a1, b1, r = 0) => [[a0, b0, r], [a1, b0, r], [a1, b1, r], [a0, b1, r]];
export const ngon = (r, n = 6, rot = 0) => Array.from({ length: n }, (_, i) => [Math.cos(rot + i / n * 2 * Math.PI) * r, Math.sin(rot + i / n * 2 * Math.PI) * r]);
/** How many chords an arc needs so that nobody sees them: 0.035 mm of sagitta (a sixth of a pixel at arm's length), and shading steps below the crease angle. */
const TOL = 3.5e-5, chords = (r, ang, crease, max) => Math.min(max, Math.max(Math.ceil(ang / (0.0131 * crease)), Math.ceil(ang / 2 / Math.sqrt(2 * TOL / Math.max(r, 1e-5)))));
/** like shape(), but the fillets are flattened here, each with the chords it needs: a 0.4 mm fillet does not deserve the ten segments of a 10 mm one */
function flat(pts, holes, seg, crease = 50) {
  const trace = (P) => {
    const n = P.length, out = [];
    for (let i = 0; i < n; i++) {
      const [x, y, r = 0] = P[i]; if (!(r > 0)) { out.push(new THREE.Vector2(x, y)); continue; }
      const A = P[(i + n - 1) % n], B = P[(i + 1) % n]; let ax = A[0] - x, ay = A[1] - y, bx = B[0] - x, by = B[1] - y; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
      const th = Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by))), h = Math.tan(th / 2), t = Math.min(r / h, la * (A[2] ? 0.5 : 0.98), lb * (B[2] ? 0.5 : 0.98)), k = Math.max(1, chords(t * h, Math.PI - th, crease, seg));
      for (let j = 0; j <= k; j++) { const u = j / k, p = (1 - u) * (1 - u) * t, q = u * u * t; out.push(new THREE.Vector2(x + ax * p + bx * q, y + ay * p + by * q)); }
    }
    return out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length]; return Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1e-7; });
  };
  const s = new THREE.Shape(trace(pts));
  for (const h of holes) if (h.c) { const n = Math.max(3, chords(h.r, Math.PI * 2, crease, seg * 2)); s.holes.push(new THREE.Path(Array.from({ length: n }, (_, i) => new THREE.Vector2(h.c[0] + Math.cos(i / n * 2 * Math.PI) * h.r, h.c[1] - Math.sin(i / n * 2 * Math.PI) * h.r)))); } else s.holes.push(new THREE.Path(trace(h)));
  return s;
}
const asShape = (s, holes, seg, crease) => (s instanceof THREE.Shape ? s : flat(s, holes, seg, crease));
function extrudeRaw(s, depth, bevel, seg, bseg) {
  const b = Math.min(bevel, depth * 0.49), g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: bseg, curveSegments: seg });
  g.translate(0, 0, b - depth / 2); return g;
}
const bevelWear = (e) => (Math.abs(e.z) > 0.1 && Math.abs(e.z) < 0.97 ? 1 : 0);
/** SIDE PROFILE: points are [z, y] in gun space, extruded to `width` across X, centred on x. The workhorse for receivers, slides, stocks. */
export function side(pts, width, { bevel = 0.0008, holes = [], x = 0, seg = 10, bseg = 1, crease } = {}) {
  const g = prep(extrudeRaw(asShape(pts, holes, seg, crease), width, bevel, seg, bseg), { wear: bevelWear, normals: false });
  g.applyMatrix4(M4().set(0, 0, -1, x, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)); weightedNormals(g, crease); return boxUV(g);
}
/** FRONT CROSS-SECTION: points [x, y], swept from z0 to z1. For handguards, rails, barrels with flats. */
export function front(pts, z0, z1, { bevel = 0.0005, holes = [], seg = 12, bseg = 1, crease } = {}) {
  const g = prep(extrudeRaw(asShape(pts, holes, seg, crease), Math.abs(z1 - z0), bevel, seg, bseg), { wear: bevelWear, normals: false });
  g.translate(0, 0, (z0 + z1) / 2); weightedNormals(g, crease); return boxUV(g);
}
/** TOP PROFILE: points [x, z], extruded in Y from y0 to y1. */
export function top(pts, y0, y1, { bevel = 0.0005, holes = [], seg = 12, bseg = 1, crease } = {}) {
  const g = prep(extrudeRaw(asShape(pts, holes, seg, crease), Math.abs(y1 - y0), bevel, seg, bseg), { wear: bevelWear, normals: false });
  g.applyMatrix4(M4().set(1, 0, 0, 0, 0, 0, -1, (y0 + y1) / 2, 0, 1, 0, 0, 0, 0, 0, 1)); weightedNormals(g, crease); return boxUV(g);
}
/** Bevelled box, w=X h=Y l=Z, centred at p. */
export const box = (w, h, l, { bevel = 0.0006, p = [0, 0, 0], r = [0, 0, 0] } = {}) => xf(front(rect(-w / 2, -h / 2, w / 2, h / 2), -l / 2, l / 2, { bevel }), { p, r });

/* ---------- round things ---------- */
/** Lathe around the Z axis. profile: [[z, r], ...]; go from one end to the other, r may be 0. */
export function lathe(profile, { seg = 40, crease = 35, p = [0, 0, 0], r = [0, 0, 0], phi0 = 0, phi = Math.PI * 2 } = {}) {
  let R = 0; for (const q of profile) if (q[1] > R) R = q[1]; seg = chords(R, phi, crease, seg);
  const g0 = new THREE.LatheGeometry(profile.map(([z, rad]) => new THREE.Vector2(Math.max(rad, 0), z)), seg, phi0, phi);
  g0.rotateX(Math.PI / 2);
  let g = g0.toNonIndexed(); g = dropDegenerate(g); if (signedVolume(g) < 0) flip(g);
  g = prep(g, { crease, wear: (e, alt) => (alt < 0.0016 && Math.abs(e.z) > 0.15 && Math.abs(e.z) < 0.95 ? 1 : 0) });
  return xf(g, { p, r });
}
function dropDegenerate(g) {
  const s = g.attributes.position.array, d = new Float32Array(s.length); let m = 0;
  for (let i = 0; i < s.length; i += 9) {
    const ax = s[i], ay = s[i + 1], az = s[i + 2], bx = s[i + 3] - ax, by = s[i + 4] - ay, bz = s[i + 5] - az, cx = s[i + 6] - ax, cy = s[i + 7] - ay, cz = s[i + 8] - az, x = by * cz - bz * cy, y = bz * cx - bx * cz, z = bx * cy - by * cx;
    if (x * x + y * y + z * z > 1e-20) for (let k = 0; k < 9; k++) d[m++] = s[i + k];
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(d.slice(0, m), 3)); return o;
}
export function signedVolume(g) { const d = g.attributes.position.array; let s = 0; for (let i = 0; i < d.length; i += 9) s += d[i] * (d[i + 4] * d[i + 8] - d[i + 5] * d[i + 7]) + d[i + 1] * (d[i + 5] * d[i + 6] - d[i + 3] * d[i + 8]) + d[i + 2] * (d[i + 3] * d[i + 7] - d[i + 4] * d[i + 6]); return s; }
/** Solid cylinder along Z from z0 to z1 with chamfered ends. */
export function cyl(r, z0, z1, { ch = 0.0005, seg = 40, p, r: rot } = {}) { const a = Math.min(z0, z1), b = Math.max(z0, z1); ch = Math.min(ch, r * 0.5, (b - a) * 0.45); return lathe([[a, 0], [a, r - ch], [a + ch, r], [b - ch, r], [b, r - ch], [b, 0]], { seg, p, r: rot }); }
/** Hollow tube along Z (muzzles, barrels, buffer tubes). */
export function tube(ro, ri, z0, z1, { ch = 0.0005, seg = 40, p, r } = {}) { const a = Math.min(z0, z1), b = Math.max(z0, z1); ch = Math.min(ch, (ro - ri) * 0.45); return lathe([[a, ri], [a, ro - ch], [a + ch, ro], [b - ch, ro], [b, ro - ch], [b, ri], [a, ri]], { seg, p, r }); }
/** Cross pin / screw head along X, centred at [y,z], spanning width w. */
export const pin = (r, w, y, z, { ch = 0.0003, seg = 20, x = 0 } = {}) => xf(cyl(r, -w / 2, w / 2, { ch, seg }), { r: [0, 90, 0], p: [x, y, z] });
/** Slotted / hex screw head on a side face. sideSign +1 = right face. */
export function screw(r, x, y, z, { sideSign = 1, h = 0.0012, hex = true } = {}) {
  const s = front(ngon(r, r < 0.003 ? 18 : 24), 0, h, { bevel: 0.00025, holes: hex ? [ngon(r * 0.5, 6)] : [rect(-r * 0.72, -r * 0.13, r * 0.72, r * 0.13)] }), bed = cyl(r * 0.85, 0, h * 0.35, { ch: 0, seg: 16 });
  return xf(merge([s, bed]), { r: [0, 90 * sideSign, 0], p: [x, y, z] });
}
/** Tube following a path of [x,y,z] points: slings, wire stocks, springs. */
export const pipe = (pts, r, { seg = 60, rad = 10, closed = false, tension = 0.5 } = {}) => prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new V(...q)), closed, 'catmullrom', tension), seg, r, rad, closed), { crease: 60 });
export function spring(r, wire, z0, z1, turns = 12) { const P = [], n = turns * 11; for (let i = 0; i <= n; i++) { const t = i / n; P.push([Math.cos(t * turns * 6.2832) * r, Math.sin(t * turns * 6.2832) * r, z0 + (z1 - z0) * t]); } return pipe(P, wire, { seg: n, rad: 6 }); }

/* ---------- organic: loft ---------- */
/**
 * Loft through superellipse sections: pistol grips, stocks, curved magazines.
 * section: { p:[x,y,z], w, h, n=2.5 (2 ellipse, 4+ boxy), a=0 (section plane tilt around X in degrees), hb (half-height below centre if different), nb }
 *   a=0  : section lies in the XY plane  (loft runs along Z; h is measured along Y)
 *   a=90 : section lies in the XZ plane  (loft runs along Y, e.g. a pistol grip; h is measured along Z)
 * sub: spline subdivisions between sections. caps: rounded fan caps.  wear: constant wear value.
 */
export function loft(sections, { seg = 36, sub = 6, crease = 60, caps = true, wear = 0, linear = false } = {}) {
  const S = sections.map((s) => ({ x: s.p[0], y: s.p[1], z: s.p[2], w: s.w, h: s.h, hb: s.hb ?? s.h / 2, ht: s.hb != null ? s.h - s.hb : s.h / 2, n: s.n ?? 2.5, a: s.a ?? 0 }));
  const K = Object.keys(S[0]), rings = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < sub + (i === S.length - 2 ? 1 : 0); k++) { const t = k / sub, o = {}; for (const q of K) o[q] = linear ? S[i][q] + (S[i + 1][q] - S[i][q]) * t : cr(S[Math.max(i - 1, 0)][q], S[i][q], S[i + 1][q], S[Math.min(i + 2, S.length - 1)][q], t); rings.push(o); }
  const ring = (o) => { const c = Math.cos(o.a * Math.PI / 180), s = Math.sin(o.a * Math.PI / 180), e = 2 / Math.max(o.n, 0.5), out = []; for (let j = 0; j < seg; j++) { const th = j / seg * 2 * Math.PI, C = Math.cos(th), Q = Math.sin(th), u = Math.sign(C) * Math.abs(C) ** e * o.w / 2, v = Math.sign(Q) * Math.abs(Q) ** e * (Q > 0 ? o.ht : o.hb); out.push([o.x + u, o.y + v * c, o.z + v * s]); } return out; };
  const R = rings.map(ring), d = [], tri = (a, b, c) => d.push(...a, ...b, ...c);
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; tri(R[i][j], R[i][k], R[i + 1][k]); tri(R[i][j], R[i + 1][k], R[i + 1][j]); }
  if (caps) for (const [r, o, rev] of [[R[0], rings[0], true], [R.at(-1), rings.at(-1), false]]) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg, c = [o.x, o.y, o.z]; rev ? tri(c, r[k], r[j]) : tri(c, r[j], r[k]); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(d), 3)); g = dropDegenerate(g); if (signedVolume(g) < 0) flip(g);
  return prep(g, { crease, wear });
}

/* ---------- CSG ---------- */
const ev = new Evaluator(); ev.attributes = ['position', 'normal', 'uv', 'wear']; ev.useGroups = false;
/** stand-in for the HalfEdgeMap of three-bvh-csg, which hashes vertices and edges as strings (half of all CSG time). Same 1 micron grid, same pairing rule. */
class Edges {
  updateFrom(geo) {
    const p = geo.attributes.position, n = Math.min(p.count, geo.drawRange.count), { ids } = weld(p.array, n, Q1), data = (this.data = new Int32Array(p.count).fill(-1));
    let size = 16; while (size < n * 2) size <<= 1; const mask = size - 1, A = new Int32Array(size).fill(-1), B = new Int32Array(size), E = new Int32Array(size); // E = -2: taken, already paired
    for (let i = 0; i < n; i++) {
      const u = ids[i], v = ids[i % 3 === 2 ? i - 2 : i + 1]; let h = (Math.imul(v, 0x9e3779b1) ^ Math.imul(u, 0x85ebca6b)); h = (h ^ (h >>> 15)) & mask; let hit = -1;
      while (A[h] !== -1) { if (A[h] === v && B[h] === u) { hit = h; break; } h = (h + 1) & mask; }
      if (hit >= 0 && E[hit] >= 0) { const o = E[hit]; data[i] = o; data[o] = i; E[hit] = -2; continue; }
      h = (Math.imul(u, 0x9e3779b1) ^ Math.imul(v, 0x85ebca6b)); h = (h ^ (h >>> 15)) & mask; while (A[h] !== -1 && !(A[h] === u && B[h] === v)) h = (h + 1) & mask; A[h] = u; B[h] = v; E[h] = i;
    }
  }
  getSiblingTriangleIndex(t, e) { const o = this.data[t * 3 + e]; return o < 0 ? -1 : (o / 3) | 0; }
  getSiblingEdgeIndex(t, e) { const o = this.data[t * 3 + e]; return o < 0 ? -1 : o % 3; }
}
const brush = (g) => { const B = new Brush(g); g.halfEdges = new Edges(); B.updateMatrixWorld(); return B; };
const span = (g) => { const d = g.attributes.position.array, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < d.length; i += 3) for (let k = 0; k < 3; k++) { const v = d[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } return b; };
const apart = (a, b, e = 2e-5) => { for (let k = 0; k < 3; k++) if (a[k] > b[k + 3] + e || b[k] > a[k + 3] + e) return true; return false; };
/** cutters that do not touch each other go in one pass; those that miss the body are dropped */
function passes(a, list) {
  const A = span(a), out = []; for (const g of list) { const b = span(g); if (apart(A, b)) continue; const p = out.find((q) => q.box.every((c) => apart(b, c))); p ? (p.geo.push(g), p.box.push(b)) : out.push({ geo: [g], box: [b] }); }
  return out.map((p) => (p.geo.length > 1 ? merge(p.geo) : p.geo[0]));
}
/** results by content of the operands, so a second build of a gun with other options only computes what changed. Least recently used go first. */
const made = new Map(), MADE_MAX = 72e6; let madeBytes = 0;
function digest(list, op) {
  let a = 0x811c9dc5, b = 0x1b873593; const eat = (arr) => { const w = new Uint32Array(arr.buffer, arr.byteOffset, arr.length); a = Math.imul(a ^ w.length, 0x01000193); for (let i = 0; i < w.length; i++) { a = Math.imul(a ^ w[i], 0x01000193); a ^= a >>> 15; b = Math.imul(b + w[i], 0xcc9e2d51); b = (b << 13) | (b >>> 19); } };
  for (const g of list) { eat(g.attributes.position.array); eat(g.attributes.wear.array); } return `${op}${list.length}:${list[0].attributes.position.count}:${a >>> 0}:${b >>> 0}`;
}
const fromArrays = (c) => { const g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['wear', 1]]) g.setAttribute(k, new THREE.BufferAttribute(c[k].slice(), s)); return g; };
/** Boolean on closed geometries in the same space. op: 'sub' | 'add' | 'int'. b may be an array. Avoid exactly coplanar faces: overshoot cutters by 0.1 mm+. */
export function csg(a, b, op = 'sub') {
  const list = [b].flat(9).filter(Boolean), key = digest([a, ...list], op), hit = made.get(key); if (hit) { made.delete(key); made.set(key, hit); return fromArrays(hit); }
  const plain = (g) => { const o = new THREE.BufferGeometry(); for (const k of ev.attributes) o.setAttribute(k, g.attributes[k]); return o; }; // the evaluator hangs its caches on the geometry: keep them off the caller's
  let A = brush(plain(a));
  for (const g of op === 'sub' ? passes(a, list) : list) { const r = ev.evaluate(A, brush(plain(g)), { sub: SUBTRACTION, add: ADDITION, int: INTERSECTION }[op]); r.geometry.setDrawRange(0, Infinity); r.geometry.halfEdges = new Edges(); A = r; A.updateMatrixWorld(); }
  let g = A.geometry; g = g.index ? g.toNonIndexed() : g; const o = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['wear', 1]]) o.setAttribute(k, new THREE.BufferAttribute(new Float32Array(g.attributes[k].array), s));
  boxUV(weightedNormals(o)); const c = {}; let bytes = 0; for (const k of ev.attributes) { c[k] = o.attributes[k].array.slice(); bytes += c[k].byteLength; } c.bytes = bytes;
  made.set(key, c); madeBytes += bytes; for (const [k, v] of made) { if (madeBytes <= MADE_MAX) break; made.delete(k); madeBytes -= v.bytes; } return o;
}

/* ---------- firearm standards ---------- */
/** MIL-STD-1913 rail along Z from z0 (rear) to z1 (front). Top surface at y=0 of the piece, growing down `h`. Place with xf / Part.add {p,r}. */
export function rail(length, { h = 0.0055, slots = true, z = 0 } = {}) {
  const w = 0.0212 / 2, n = 0.0157 / 2, cross = [[-n + 0.0002, 0], [n - 0.0002, 0], [w, -0.0027], [w, -0.0032], [n - 0.0001, -0.0056 + 0.0002], [n - 0.0001, -h], [-n + 0.0001, -h], [-n + 0.0001, -0.0056 + 0.0002], [-w, -0.0032], [-w, -0.0027]];
  const low = [[-w + 0.003, -0.003], [w - 0.003, -0.003], [n - 0.0001, -0.0054], [n - 0.0001, -h], [-n + 0.0001, -h], [-n + 0.0001, -0.0054]], out = [], pitch = 0.01001, gap = 0.00523;
  if (!slots) return front(cross, z - length / 2, z + length / 2, { bevel: 0.0003 });
  const N = Math.max(1, Math.floor((length + gap) / pitch)), used = N * pitch - gap, s0 = z - used / 2;
  const lug = front(cross, 0, pitch - gap, { bevel: 0.0003 });
  for (let i = 0; i < N; i++) out.push(boxUV(lug.clone().translate(0, 0, s0 + i * pitch)));
  out.push(front(low, z - length / 2, z + length / 2, { bevel: 0.0002 })); return merge(out);
}
/** Rounded slot outline (M-LOK etc.) for use as a hole: centre [a,b], length along a. */
export const slotHole = (a, b, len, w) => [[a - len / 2, b - w / 2, w / 2.05], [a + len / 2, b - w / 2, w / 2.05], [a + len / 2, b + w / 2, w / 2.05], [a - len / 2, b + w / 2, w / 2.05]];
/** Parallel grooves (slide serrations, grip lines) as a cutter list for csg or as raised ribs. */
export const ribs = (n, pitch, make) => Array.from({ length: n }, (_, i) => make((i - (n - 1) / 2) * pitch, i));
/** Cartridge pointing to -Z, origin at the case head. Returns {case, bullet, primer} geometries. */
export function cartridge(cal, { fired = false } = {}) {
  const d = CALIBERS[cal].dims, k = d.cr;
  if (cal === '12ga') return { case: lathe([[0, 0], [0, k], [-0.0015, k], [-0.0018, d.sr], [-0.018, d.sr + 0.0002], [-0.018, d.sr - 0.001], [-0.017, 0]].reverse(), { seg: 28 }), hull: lathe([[-0.0178, 0], [-0.0178, d.sr], [-d.cl + 0.002, d.sr - 0.0002], [-d.cl, d.sr - 0.0018], ...(fired ? [[-d.cl, d.sr - 0.0022], [-0.03, d.sr - 0.0012], [-0.03, 0]] : [[-d.cl + 0.0025, d.sr - 0.004], [-d.cl + 0.003, 0]])].reverse(), { seg: 28 }), primer: lathe([[0.0002, 0], [0.0002, 0.0028], [-0.001, 0.0028], [-0.001, 0]].reverse(), { seg: 16 }) };
  const sh = d.shoulder, body = [[0, 0], [0, k * 0.92], [-0.0004, k], [-0.0011, k], [-0.0014, k * 0.88], [-0.0026, k * 0.88], [-0.0032, k * 0.985]];
  if (sh) body.push([-sh, k * 0.94], [-sh - 0.0035, d.sr]);
  body.push([-d.cl, d.sr], [-d.cl, d.br * 0.97]); if (fired) body.push([-0.006, d.br * 0.9], [-0.006, 0]); else body.push([-d.cl + 0.001, 0]);
  const L = d.L, og = L - d.cl, bul = [[-d.cl + 0.001, 0], [-d.cl + 0.001, d.br]]; for (let i = 0; i <= 8; i++) { const t = i / 8, round = sh ? 1 - t ** 1.9 * 0.86 : Math.sqrt(1 - t * t * 0.9); bul.push([-(d.cl + og * (0.12 + 0.88 * t)), d.br * round]); } bul.push([-L - 0.0002, 0]);
  return { case: lathe(body.reverse(), { seg: 24 }), bullet: lathe(bul.reverse(), { seg: 24 }), primer: lathe([[0.0001, 0], [0.0001, k * 0.42], [-0.0008, k * 0.42], [-0.0008, 0]].reverse(), { seg: 14 }) };
}
/** Engraved/painted text as a thin decal plane. Returns a Mesh (add with part.mesh). Faces +Z; height in metres. */
export function marking(text, { h = 0.003, color = '#c9c7bd', font = '600 64px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif', opacity = 0.75 } = {}) {
  const lines = text.split('\n'), c = document.createElement('canvas'), x = c.getContext('2d'); x.font = font; const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 8, H = 72 * lines.length;
  c.width = Math.ceil(w); c.height = H; x.font = font; x.fillStyle = color; x.textBaseline = 'middle'; lines.forEach((l, i) => x.fillText(l, 4, 36 + i * 72));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * lines.length * w / H, h * lines.length), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity, roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); m.userData.decal = true; m.userData.mark = m.material; m.geometry.addEventListener('dispose', () => t.dispose()); return m;
}
/** All markings of a part in one draw call: canvases stacked into one texture, opacity in the vertex colour. */
export function bakeMarks(list, mats = null) {
  const P = 6; let W = 0, H = P; for (const m of list) { const c = m.material.map.image; W = Math.max(W, c.width); H += c.height + P; } W += P * 2; if (list.length < 2 || W > 4096 || H > 4096) return list;
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H; const pos = [], nor = [], uv = [], col = [], v = new V(), nm = new THREE.Matrix3(); let y = P, order = 0;
  for (const [i, m] of list.entries()) {
    const c = m.material.map.image, X = mats ? mats[i] : (m.updateMatrix(), m.matrix), g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, a = g.attributes; x.drawImage(c, P, y); nm.getNormalMatrix(X); order = Math.max(order, m.renderOrder);
    for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(X); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); uv.push((P + a.uv.getX(i) * c.width) / W, 1 - (y + (1 - a.uv.getY(i)) * c.height) / H); col.push(1, 1, 1, a.color ? a.color.getW(i) : m.material.opacity); }
    y += c.height + P;
  }
  const g = new THREE.BufferGeometry(); for (const [k, d, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(d), s)); g.computeBoundingSphere();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; g.addEventListener('dispose', () => t.dispose());
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, transparent: true, vertexColors: true, roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })); m.userData.decal = true; m.renderOrder = order; m.receiveShadow = true; m.name = 'markings'; m.userData.mark = m.material; return [m];
}

/* ---------- parts ---------- */
/**
 * A movable piece of the gun. Geometry is authored in gun space; `pivot` (gun space) becomes the local origin, so animating
 * part.group.position / rotation moves it about its real hinge. Call build() once; geometries are merged per material.
 */
export class Part {
  constructor(name, { pivot = [0, 0, 0] } = {}) { this.name = name; this.pivot = pivot; this.items = new Map(); this.extra = []; this.group = new THREE.Group(); this.group.name = name; this.group.position.set(...pivot); }
  /** add(geometry | nested array, material, {p,r,s}) */
  add(geo, mat, t) { for (const g0 of [geo].flat(9)) { if (!g0) continue; const g = t ? xf(g0.clone(), t) : g0; if (!mat?.isMaterial) throw new Error(`${this.name}.add: missing material`); (this.items.get(mat) ?? this.items.set(mat, []).get(mat)).push(g); } return this; }
  /** add an existing Object3D (decal, lens), positioned in gun space with r in degrees */
  mesh(obj, { p = [0, 0, 0], r = [0, 0, 0] } = {}) { obj.position.set(p[0] - this.pivot[0], p[1] - this.pivot[1], p[2] - this.pivot[2]); obj.rotation.set(...r.map((d) => d * Math.PI / 180)); this.extra.push(obj); return this; }
  build(parent) {
    for (const [mat, list] of this.items) { const g = merge(list); g.translate(-this.pivot[0], -this.pivot[1], -this.pivot[2]); boxUV(g); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.name = `${this.name}:${mat.name}`; this.group.add(m); }
    const mark = (o) => o.userData.mark && o.userData.mark === o.material && !o.children.length && o.visible, marks = this.extra.filter(mark);
    for (const o of [...this.extra.filter((q) => !mark(q)), ...bakeMarks(marks)]) this.group.add(o); parent?.add(this.group); this.items.clear(); return this.group;
  }
}
/** Named empty in gun space (or under a moving part: pass the part and give gun-space coords). r in degrees. */
export function anchor(parent, name, p, r = [0, 0, 0], userData = {}, part = null) {
  const o = new THREE.Object3D(); o.name = `@${name}`; const q = part ? part.pivot : [0, 0, 0]; o.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); o.rotation.set(...r.map((d) => d * Math.PI / 180)); Object.assign(o.userData, userData); (part ? part.group : parent).add(o); return o;
}
