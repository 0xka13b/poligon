// Frame, crane, barrel, sights, latch, trigger and hammer of the Colt Python.
import * as THREE from 'three';
import * as K from '../kit.js';
import { D, mz, rodTip } from './python-dims.js';
import { loop, spline, relief, bool, smax, sstep, drop, strip, checker } from './python-geo.js';
const mm = (pts) => pts.map((p) => p.map((v) => v / 1000)), m = (v) => v / 1000, memo = {}, once = (k, f) => (memo[k] ??= f());

/* ---------- frame ---------- */
const FRAME = [[-46, 15.2, 1.4], [16, 15.2, 3], [23, 10.6], [31, 2.4], [38.5, -6.6], [43.6, -13.6], [44.2, -19], [41.9, -26.5], [41.8, -35], [46, -47], [54, -61], [65, -77], [78, -92], [88.5, -103, 1.4], [84, -107, 1.4], [70, -92], [55, -76], [41, -60], [32.5, -50], [25, -47.6], [20.8, -55.5], [16.6, -64.6], [8, -72.2], [-5, -75.2], [-18, -73.6], [-27.8, -67.2], [-33.4, -57], [-35, -47], [-38, -39.6], [-41.4, -32.5], [-44.4, -27.2], [-46, -22.4, 1.4]];
const WINDOW = [[-36.3, -33.4, 1.6], [6, -33.4, 1.6], [6, 8, 1.6], [-36.3, 8, 1.6]];
const GUARD = [[-26, -42.4, 2.6], [12, -42.4, 2.6], [16.5, -49], [15.9, -57], [11.4, -65], [3, -70.3], [-7, -71.7], [-18, -69.8], [-25.8, -63.6], [-29.7, -54], [-29.6, -46]];
const R0 = 1.2;
export function halfWidth(z, y) {
  let w = 8.1; w -= 0.9 * sstep(5, 10, y);
  const guard = sstep(-41, -48, y) * (1 - sstep(20, 27, z)); w = w * (1 - guard) + (5.1 + 0.5 * sstep(-30, -20, z)) * guard;
  const strap = sstep(24, 38, z) * sstep(-20, -34, y); w = w * (1 - strap) + 6.4 * strap;
  if (z < -34) { const q = 9.7 * 9.7 - y * y; if (q > 0) w = smax(w, Math.sqrt(q), 1.2); }
  if (z > 4) { const t = Math.min(1, Math.max(0, z - 7) / 25), R = 18.9 * Math.sqrt(1 - 0.86 * t * t), u = Math.abs(y - D.axisY) / R; w = smax(w, R * (u < 0.8 ? Math.sqrt(1 - u * u) : 0.6 - (u - 0.8) / 0.75) - 7.5 * t * t, 7); } // past 0.8 the circle goes on as its tangent: a height field cannot follow a vertical wall
  return w;
}
const edgeR = (z, y) => R0 + 1.0 * sstep(11.4, 12.6, y) + 1.9 * sstep(30, 42, z) * sstep(-8, -22, y) + 0.7 * sstep(-44, -52, y) * (1 - sstep(18, 26, z));
const fh = (z, y, d) => { const w = halfWidth(z, y) - drop(d, edgeR(z, y)); return [-w, w]; }; fh.edge = 3.2;
export const surfW = (z, y) => halfWidth(z, y);
const solid = () => once('solid', () => relief({ loops: [spline(FRAME, 1.35), loop(WINDOW, 1.4), spline(GUARD, 1.35)], h: fh, band: [0, 0.12, 0.4, 0.95, 1.9], grid: 1.45, dense: 0.45 }));
/** what the crane takes out of the front left of the frame, cross-section in x,y */
const craneCut = (g) => { const p = [[-24, -6.8 + g], [0, -6.8 + g]]; for (let i = 1; i <= 10; i++) { const a = Math.PI / 2 - i / 10 * (Math.PI / 2 + 0.15); p.push([Math.cos(a) * (5.9 + g), D.axisY + Math.sin(a) * (5.9 + g)]); } for (let i = 0; i <= 8; i++) { const a = -0.05 - i / 8 * (Math.PI / 2 - 0.05); p.push([D.hinge[0] + Math.cos(a) * (5.5 + g), D.hinge[1] + Math.sin(a) * (5.5 + g)]); } p.push([-24, D.hinge[1] - 5.5 - g]); return mm(p); };
export function frame() {
  return once('frame', () => {
    const cuts = [
      K.front(craneCut(0.1), m(-48), m(-35.2), { bevel: 0 }),
      K.side(mm([[15.8, 10.4], [15.8, -28], [32, -28], [38, -20], [54, -4], [64, 24], [30, 24], [21, 12]]), 0.0074, { bevel: 0 }),
      K.side(mm([[-2, -39], [-2, -46], [12, -46], [12, -36], [2, -36]]), 0.0092, { bevel: 0 }),
      K.cyl(m(3.2), m(5), m(6.35), { ch: 0, seg: 32 }), K.cyl(m(6.2), m(5), m(7.4), { ch: 0, seg: 36, p: [0, m(D.axisY), 0] }),
      K.cyl(m(6.75), m(-48), m(-34), { ch: 0, seg: 48 }),
      ...K.ribs(24, 0.0011, (z) => K.side([[z - 0.00036, 0.0156], [z, 0.01488], [z + 0.00036, 0.0156]], 0.0098, { bevel: 0, crease: 5 })).map((g) => K.xf(g, { p: [0, 0, m(-28)] })),
    ]; let g = solid(); for (const c of cuts.slice(0, 6)) g = bool(g, c); return bool(g, cuts.slice(6));
  });
}
export const recoilPlate = () => [K.tube(m(3.15), m(0.95), m(6.02), m(7), { seg: 32, ch: 0.0002 })];
export function crane() {
  return once('crane', () => {
    const slab = bool(solid(), K.front(craneCut(-0.05), m(-46.3), m(-35.9), { bevel: 0.0001 }), 'int');
    return [slab, K.cyl(m(6.6), m(-36.4), m(-35.5), { p: [0, m(D.axisY), 0], seg: 44 }), K.tube(m(4.5), m(2.65), m(-36), m(1.5), { p: [0, m(D.axisY), 0], seg: 36 }), K.lathe(mm([[-10, 0], [-10, 3.4], [-10.8, 4.1], [-13, 4.1], [-13, 3.3], [-15, 3.3], [-15, 4.1], [-37, 4.1], [-37, 0]]), { p: [m(D.hinge[0]), m(D.hinge[1]), 0], seg: 32 })];
  });
}
/** side-plate and crane seams, screw recesses */
export function frameSeams() {
  const plate = loop([[-20, -35.4, 2], [-20, -41.2, 2], [14, -40.9, 3], [22, -43.5, 4], [34, -36, 8], [38, -22, 8], [32, -11, 6], [22, -14, 8], [14, -32, 9], [8, -35.4, 6]], 1);
  const s = [strip({ surf: surfW, path: plate, side: -1, w: 0.16, lift: 0.025, closed: true })];
  for (const [z, y, sd] of [[-14, -38.2, -1], [30.5, -31.5, -1], [-25, -38.6, 1]]) s.push(K.xf(K.tube(m(2.98), m(2.7), 0, m(0.1), { ch: 0, seg: 32 }), { r: [0, 90 * sd, 0], p: [m(sd * (surfW(z, y) - 0.06)), m(y), m(z)] })); return s;
}
export const frameScrews = () => [[-14, -38.2, -1, 24], [30.5, -31.5, -1, -38], [-25, -38.6, 1, 61]].map(([z, y, sd, a]) => screwHead(2.75, sd * (surfW(z, y) - 0.5), y, z, sd, a));
export function screwHead(r, x, y, z, sd, turn = 0) {
  const g = bool(K.lathe(mm([[-0.6, 0], [-0.6, r], [0.45, r], [0.75, r * 0.82], [0.85, r * 0.4], [0.88, 0]]), { seg: 32 }), K.box(m(r * 2.4), m(0.62), m(1.1), { bevel: 0, p: [0, 0, m(0.75)] }));
  return K.xf(K.xf(g, { r: [0, 0, turn] }), { r: [0, 90 * sd, 0], p: [m(x), m(y), m(z)] });
}

/* ---------- barrel ---------- */
function barrelSection() {
  const a = D.barR, b = D.lugR, q = -D.lugY, f = 14, d1 = a + f, d2 = b + f, u = (d1 * d1 - d2 * d2 + q * q) / (2 * q), hx = Math.sqrt(d1 * d1 - u * u), R = [];
  const t1 = Math.atan2(-u, hx), t2 = Math.atan2(q - u, hx); // directions from each circle to the fillet centre
  for (let i = 0; i <= 14; i++) { const t = Math.PI / 2 + (t1 - Math.PI / 2) * i / 14; R.push([Math.cos(t) * a, Math.sin(t) * a]); }
  for (let i = 1; i < 6; i++) { const t = (Math.PI + t1) + ((Math.PI + t2) - (Math.PI + t1)) * i / 6; R.push([hx + Math.cos(t) * f, -u + Math.sin(t) * f]); }
  for (let i = 0; i <= 14; i++) { const t = t2 + (-Math.PI / 2 - t2) * i / 14; R.push([Math.cos(t) * b, -q + Math.sin(t) * b]); }
  return [...R, ...R.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
}
export const rodSlotEnd = (snub) => rodTip(snub) - 1.6;
export function barrel(snub) {
  return once('barrel' + snub, () => {
    const Z = mz(snub), back = D.frameFront - 0.05, tip = rodSlotEnd(snub), sec = barrelSection();
    let body = K.front(mm(sec), m(Z), m(back), { bevel: 0.0011, bseg: 4, crease: 40 });
    const slot = K.side(mm([[-40, D.axisY - 4.3], [tip, D.axisY - 4.3, 4.2], [tip, D.axisY + 4.3, 4.2], [-40, D.axisY + 4.3]]), m(26), { x: m(-9.1), bevel: 0.0026, bseg: 5, seg: 12 });
    const crown = K.lathe(mm([[Z - 1, 0], [Z - 1, 7.4], [Z + 0.55, 6.3], [Z + 0.75, 5.6], [Z + 1.7, D.bore + 0.04], [back + 3, D.bore + 0.04], [back + 3, 0]]), { seg: 56 });
    body = bool(bool(body, slot), crown);
    const holes = snub ? [[-62, -83]] : [[-60, -83], [-95, -118], [-130, -153]], ribBack = back, ribF = Z + 0.6;
    const web = bool(K.side(mm([[ribBack, 7.6], [ribBack, 13.1], [ribF, 13.1], [ribF, 7.6]]), m(5.8), { bevel: 0.0003 }), holes.map(([a, b]) => K.side(mm([[b, 8.7, 1.9], [a, 8.7, 1.9], [a, 12.72, 1.9], [b, 12.72, 1.9]]), m(9), { bevel: 0, seg: 10 })));
    const w = D.ribW / 2, plate = [[-w, 12.7], [w, 12.7], [w, 14.8], [w - 0.4, 15.2]]; for (let i = 0; i < 7; i++) { const x = 2.7 - i * 0.9; plate.push([x + 0.3, 15.2], [x, 14.92], [x - 0.3, 15.2]); } plate.push([-w + 0.4, 15.2], [-w, 14.8]);
    const rib = K.front(mm(plate), m(ribF), m(ribBack), { bevel: 0.0003, crease: 20 });
    const shank = K.lathe(mm([[back - 1, D.bore], [back - 1, 6.65], [D.barrelBack - 0.25, 6.65], [D.barrelBack, 6.4], [D.barrelBack, 5.6], [D.barrelBack - 4, D.bore], [back - 1, D.bore]]), { seg: 48 });
    return { body: [body, web, rib, shank], bore: rifling(Z + 1.5, back - 0.5) };
  });
}
/** six lands turning left, one turn in 14 inches: a dark groove tube and the bright lands standing in it */
function rifling(z0, z1) {
  const n = 28, w = Math.PI / 9, P = (t, r, z) => { const a = t + z / 355.6 * Math.PI * 2; return [Math.cos(a) * r / 1000, Math.sin(a) * r / 1000, z / 1000]; }, geo = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); return K.prep(g, { crease: 30 }); }, quad = (out, t0, r0, t1, r1, a, b) => out.push(P(t0, r0, a), P(t0, r0, b), P(t1, r1, b), P(t0, r0, a), P(t1, r1, b), P(t1, r1, a));
  const R = D.bore + 0.02, r = R - 0.24, groove = [], land = [];
  for (let k = 0; k < n; k++) { const a = z0 + (z1 - z0) * (k / n) ** 1.6, b = z0 + (z1 - z0) * ((k + 1) / n) ** 1.6; for (let i = 0; i < 48; i++) quad(groove, i / 48 * 2 * Math.PI, R, (i + 1) / 48 * 2 * Math.PI, R, a, b); for (let j = 0; j < 6; j++) { const t = j / 6 * 2 * Math.PI; quad(land, t, R, t + 0.04, r, a, b); for (let i = 0; i < 3; i++) quad(land, t + 0.04 + (w - 0.08) * i / 3, r, t + 0.04 + (w - 0.08) * (i + 1) / 3, r, a, b); quad(land, t + w - 0.04, r, t + w, R, a, b); } }
  return { groove: geo(groove), land: geo(land) };
}

/* ---------- sights ---------- */
export function frontSight(snub) {
  const Z = mz(snub), k = snub ? 0.82 : 1, P = (z, y) => [Z + z * k, y], top = D.sightY, slope = (t) => [Z + (7 + (21 - 7) * t) * k, top + (16.3 - top) * t];
  const blade = [K.side(mm([P(1.6, 15), P(2.6, 18.6), [...P(4.8, top), 1.6], P(7, top), P(21, 16.3), P(23.5, 15.8), P(23.5, 15)]), m(3.3), { bevel: 0.00018 }), K.side(mm([P(1.1, 15), P(1.5, 16.1), P(23.8, 16.1), P(25, 15)]), m(5.6), { bevel: 0.0003 }), K.pin(m(0.75), m(3.36), m(17.4), m(Z + 7.5 * k)), K.pin(m(0.75), m(3.36), m(17), m(Z + 14 * k))];
  for (let i = 0; i < 6; i++) { const [z, y] = slope(0.62 + i * 0.062); blade.push(K.pin(m(0.26), m(2.7), m(y + 0.02), m(z), { seg: 6 })); }
  const a = slope(0.05), b = slope(0.55), n = [0.38, 0.92], q = (p, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
  return { blade, insert: K.side(mm([q(a, 0.05), q(b, 0.05), q(b, -1.6), q(a, -1.6)]), m(3.33), { bevel: 0.00008 }) };
}
export function rearSight() {
  const T = D.sightY, w = 7.3, n = 2.5, d = 3.4, zb = 16.8;
  const body = [K.side(mm([[-9, 15], [-9, 15.9], [-4, 16.6], [7, 17.9], [15, 17.9], [15, 15]]), m(10), { bevel: 0.0004, bseg: 2 }),
    K.front(mm([[-w, 16.4], [w, 16.4], [w, T - 1.2], [w - 1.2, T], [n, T], [n, T - d], [-n, T - d], [-n, T], [-w + 1.2, T], [-w, T - 1.2]]), m(14.2), m(zb), { bevel: 0.00016 }),
    K.xf(screwHead(1.7, 0, 0, 0, 1, 20), { r: [0, 0, 90], p: [0, m(16.75), m(-3)] }), K.xf(K.cyl(m(1.5), 0, m(0.5), { seg: 20 }), { r: [0, 90, 0], p: [m(6.9), m(18.9), m(15.5)] }), K.pin(m(0.7), m(10.9), m(16.3), m(4))];
  const t = 0.5, o = 0.3, U = [[-n - o - t, T - 0.25], [-n - o, T - 0.25], [-n - o, T - d - o], [n + o, T - d - o], [n + o, T - 0.25], [n + o + t, T - 0.25], [n + o + t, T - d - o - t], [-n - o - t, T - d - o - t]];
  return { body, outline: K.front(mm(U), m(zb - 0.1), m(zb + 0.035), { bevel: 0 }) };
}
/** low adapter plate that takes the place of the rear sight; its top is the optic seat */
export const mountTop = 18.6;
export function mount() {
  return [K.side(mm([[-33, 15.1], [-33, 17.4], [-30, mountTop], [12, mountTop], [15, 17.4], [15, 15.1]]), m(21), { bevel: 0.0007, bseg: 2 }), ...[-29.5, 9.5].map((z) => K.xf(screwHead(2.1, 0, 0, 0, 1, 35), { r: [0, 0, 90], p: [0, m(mountTop - 0.45), m(z)] }))];
}

/* ---------- lockwork you can touch ---------- */
export function latch() {
  return once('latch', () => {
    const h = (z, y, d) => { const lip = 1 - sstep(25.5, 31, z), dish = Math.max(0, 1 - ((y + 14.9) / 5) ** 2); return [-(9.6 + 4.6 * lip * (0.75 + 0.25 * dish) - drop(d, 1.5) * 1.15), -7.4]; }, L = loop([[23.4, -9.6, 4], [23.4, -20.2, 4], [31, -20, 4], [38.4, -14.8, 3], [31.4, -9.8, 4]], 0.7);
    const g = relief({ loops: [L], h, band: [0, 0.18, 0.5, 0.95, 1.5], grid: 0.8 }), surf = (z, y) => 9.6 + 4.6 * (1 - sstep(25.5, 31, z)) * (0.75 + 0.25 * Math.max(0, 1 - ((y + 14.9) / 5) ** 2));
    return [g, checker({ surf, side: -1, poly: [[25.2, -11.6], [25.2, -18.2], [31, -17.9], [31, -11.9]], ang: 90, hl: 0.72, hw: 0.5, rise: 0.26 })];
  });
}
export function trigger() {
  return once('trigger', () => { const P = (o) => mm([[1, -36], [-1.8 + o, -43, 3], [0.9 + o, -50, 7], [1.0 + o, -56.5, 8], [-1.8 + o, -62.6, 6], [-5.0 + o, -65.6, 0.8], [-4.2, -66.9, 0.9], [0.9, -64.6, 5], [5.2, -57.5, 8], [6.8, -50, 8], [11, -43, 4], [11.2, -36]]), out = [K.side(P(0.36), m(8), { bevel: 0.0005, bseg: 2 })]; for (let i = 0; i < 6; i++) out.push(K.side(P(0), m(0.78), { x: m((i - 2.5) * 1.22), bevel: 0.00026 })); return out; });
}
export function hammer() {
  return once('hammer', () => {
    const L = loop([[15.95, 9.4, 1.4], [15.95, -9, 2], [19, -14, 3], [19.4, -24, 4], [25, -27.4, 4], [31, -23, 4], [33.5, -10, 9], [36.5, 0.5, 10], [45, 7.4, 7], [51.4, 10.9, 1.1], [50.6, 14.4, 1.1], [41.5, 12.9, 9], [33, 9.6, 8], [25, 9.4, 5]], 0.8), w = (z) => 3.3 + 1.9 * sstep(36.5, 44.5, z);
    const g = relief({ loops: [L], h: Object.assign((z, y, d) => { const v = w(z) - drop(d, 0.8); return [-v, v]; }, { edge: 0.8 }), band: [0, 0.1, 0.3, 0.8], grid: 1.2, wearTo: 2 }), out = [g];
    const A = [42, 13.05], B = [50, 14.35]; for (let i = 0; i < 9; i++) { const t = i / 8, z = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t + 0.05 - 0.35 * Math.sin(t * Math.PI); out.push(K.xf(K.side(mm([[-0.55, -0.3], [0, 0.42], [0.55, -0.3]]), m(2 * w(z) - 1.6), { bevel: 0.00005, crease: 10 }), { r: [-9, 0, 0], p: [0, m(y), m(z)] })); }
    return out;
  });
}
