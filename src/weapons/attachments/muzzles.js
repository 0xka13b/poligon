/**
 * Muzzle devices. buildMuzzle(id, {M, spec, stats, boreR, threadR}) -> {root, tip, length}
 * Origin: the barrel's thread shoulder, growing to -Z. The barrel's own threaded nose sits inside, so every device is at least that long.
 * Dimensions here are in MILLIMETRES and scaled at the edge (lathe, ring, port, ...).
 */
import * as THREE from 'three';
import * as K from '../kit.js';
import { gear, boltHead } from './optics-parts.js';
import { wrap, temper, soot, joinBands } from './muzzle-decals.js';

const s = 1e-3, BOTH = [1, -1], NOSE = { ar: 14.5, ak: 14.3, scar: 15, roller: 12, pistol: 13.5, pump: 11, bolt: 18, belt: 15, revolver: 0 };
const lathe = (p, o) => K.lathe(p.map(([z, r]) => [z * s, r * s]), { seg: 48, ...o });
/** solid of revolution with a hole: outer profile + inner radius (or an inner profile running back the other way) */
const ring = (outer, ri, o) => { const inn = Array.isArray(ri) ? ri : [[outer.at(-1)[0], ri], [outer[0][0], ri]]; return lathe([...outer, ...inn, outer[0]], o); };
/** outer profile of a plain cylinder with chamfers, front to rear */
const drum = (r, z1, z0, c = 0.5) => [[z1, r - c], [z1 + c, r], [z0 - c, r], [z0, r - c]];
/** cutter: rounded slot seen from outside at `ang` degrees (0 right, 90 top): w across, z1..z0 along, from radius r0 to r1 */
const port = (ang, w, z1, z0, { r0 = 3, r1 = 24, fil = 0.48, lean = 0 } = {}) => {
  const c = (z0 + z1) / 2, l = z0 - z1, g = K.top(K.rect(-w / 2 * s, -l / 2 * s, w / 2 * s, l / 2 * s, Math.min(w, l) * fil * s), 0, (r1 - r0) * s, { bevel: 0, seg: 5 });
  return K.xf(K.xf(g, { r: [lean, 0, 0], p: [0, r0 * s, c * s] }), { r: [0, 0, ang - 90] });
};
const hole = (ang, r, z, o) => port(ang, r * 2, z - r, z + r, { fil: 0.499, ...o });
const flats = (d, z1, z0, side = true) => BOTH.map((k) => K.box((side ? 20 : 60) * s, (side ? 60 : 20) * s, (z0 - z1) * s, { bevel: 0, p: side ? [k * (d / 2 + 10) * s, 0, (z0 + z1) / 2 * s] : [0, k * (d / 2 + 10) * s, (z0 + z1) / 2 * s] }));
const teeth = (r, n, depth, z1, z0, ri, o) => gear(r * s, n, depth * s, z1 * s, z0 * s, { hole: ri * s, ...o });
/** boolean on a turned part (cutters go in as one brush, so they must not overlap inside the metal): slivers left by the cut must not break the shading of the cylinder they belong to */
function turned(a, cuts) {
  const g = K.csg(a, K.merge(cuts)), P = g.attributes.position, N = g.attributes.normal, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), F = new THREE.Vector3(), V = [A, B, C];
  for (let i = 0; i < P.count; i += 3) {
    V.forEach((v, k) => v.fromBufferAttribute(P, i + k)); F.crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize(); const h = Math.hypot(F.x, F.y); if (Math.abs(F.z) > 0.02) continue;
    const d = V.map((v) => (v.x * F.x + v.y * F.y) / (h * Math.hypot(v.x, v.y) || 1)); if (Math.min(...d.map(Math.abs)) < 0.994) continue; V.forEach((v, k) => { const l = Math.sign(d[k]) / Math.hypot(v.x, v.y); N.setXYZ(i + k, v.x * l, v.y * l, 0); });
  }
  return g;
}
const washer = (r, ri) => ring([[-2.1, r - 1.1], [-1.9, r - 0.7], [-1.1, r], [-0.9, r], [-0.1, r - 0.9], [0, r - 1.2]], ri);
/** shell with ports plus a sooty liner that carries the same ports, so light never leaks through a wall */
function ported(p, M, metal, shell, cuts, liner) { p.add(turned(shell, cuts), metal); if (liner) { const [r, z1, z0, ends = []] = liner; const L = ring([[z1, r], [z0, r]], r - 0.15), list = [K.csg(L, K.merge(cuts)), ...ends.map(([z, hr, w = 2.4]) => ring(drum(r - 0.05, z - w, z, 0.2), hr))]; p.add(list, M.bore); } }
/** what the eye finds down the bore of a long device: a dark throat with a glint of the rifled crown behind it */
const throat = (p, M, r, z1, z0) => p.add([ring([[z1, r + 0.35], [z0, r + 0.35]], r), K.cyl((r + 0.3) * s, (z0 - 0.4) * s, z0 * s, { ch: 0, seg: 24 })], M.bore);

/* ---------- thread protectors ---------- */
function none(p, { M, spec, t, b, nose }) {
  const a = spec.action, z = -(nose + 0.7);
  if (a === 'revolver') return 0;
  if (a === 'pump') { const r = 10.7; p.add(ring([[z, r - 1.1], [z + 0.3, r - 0.5], [z + 0.9, r], [-0.4, r], [0, r - 0.3]], [[0, t - 0.2], [-nose, t - 0.2], [-nose - 0.1, b + 0.25], [z + 0.4, b + 0.25], [z, b + 0.7]]), M.blued); return -z; }
  if (a === 'ak') { // muzzle nut: detent notches at the rear, a smooth sleeve, open front
    const r = t + 1.6; let g = ring([[z, r - 1.3], [z + 0.4, r - 0.6], [z + 1.2, r], [-4.2, r], [-4, r - 0.45], [-3.4, r - 0.45], [-3.2, r], [-0.3, r], [0, r - 0.4]], [[0, t - 0.1], [z + 1.6, t - 0.1], [z + 1.2, t - 2.6], [z + 0.3, t - 2.6], [z, t - 2.1]]);
    g = K.csg(g, [...[45, 135, 225, 315].map((q) => port(q, 3.2, -2.4, 1, { r0: t + 0.2, fil: 0.3 })), ...flats(2 * r - 1.7, z - 1, z + 4.6)]); p.add(g, M.steel); return -z;
  }
  const bolt = a === 'bolt', r = bolt ? 12 : Math.max(t + 1.55, 7.6), k0 = z + (bolt ? 4 : 2.6), k1 = bolt ? -5 : -2.6, open = t - (bolt ? 1.4 : 0.8);
  p.add([ring([[z, open + 0.9], [z + 0.25, r - 0.9], [z + 1, r - 0.1], [k0 - 0.5, r - 0.1], [k0, r - 0.6]], [[k0, t - 0.1], [z + 0.6, open], [z, open + 0.5]]), teeth(r, bolt ? 44 : 30, 0.45, k0, k1, t - 0.1, { bevel: 0.0001 }), ring([[k1, r - 0.6], [k1 + 0.5, r - 0.1], [-0.4, r - 0.1], [0, r - 0.6]], t - 0.1)], spec.sidearm ? M.blued : M.steel);
  return -z;
}

/* ---------- flash hiders ---------- */
function flash(p, c) {
  const { M, spec, t, b } = c, a = spec.action;
  if (a === 'ak') return prongs(p, c);
  if (a === 'roller') return lug3(p, c);
  // A2 birdcage; closed at the bottom so a prone shooter raises no dust. The belt gun has the older six-slot pattern, open all round.
  const belt = a === 'belt', big = t > 7.5, R = big ? 12.2 : belt ? 11.3 : 11, L = big ? 56 : belt ? 50 : 44.5, z1 = -L, s1 = z1 + 5, s0 = z1 + (big ? 27 : 24.5), in1 = R - 2.5, w = big ? 5 : 4.3;
  p.add(washer(R - 0.6, t + 0.2), M.steel);
  const angs = belt ? [30, 90, 150, 210, 270, 330] : [-4, 43, 90, 137, 184];
  const shell = ring([[z1, R - 1.5], [z1 + 0.5, R - 0.7], [z1 + 1.6, R], [-13.4, R], [-12.8, R - 0.55], [-3.6, R - 0.55], [-3, R - 0.2], [-2.2, R - 1]], [[-2.2, t], [s0 - 1, t], [s0 - 1.6, b + 1.2], [s0 - 3, b + 1.4], [s0 - 7, in1], [z1 + 0.9, in1 + 0.2], [z1, in1 + 0.7]]);
  ported(p, M, M.steel, shell, [...angs.map((q) => port(q, w, s1, s0, { r0: 6 })), ...flats(2 * R - 3.1, -12.6, -3.8, false)], [in1 + 0.12, z1 + 2, s0 - 7]);
  p.add(ring([[s0 - 2.6, in1], [s0 - 1.8, in1]], b + 1.3), M.bore); p.mesh(soot(R - 0.5, in1 + 0.2, z1 - 0.05, 0.8)); return L;
}
/** four long prongs on a wide threaded collar (AK) */
function prongs(p, { M, t }) {
  const z1 = -72, R = 11.4, C = t + 1.5;
  let col = ring([[-19, R - 0.4], [-17.4, C - 0.9], [-16.6, C], [-5, C], [-4.7, C - 0.4], [-4.1, C - 0.4], [-3.8, C], [-0.3, C], [0, C - 0.4]], [[0, t - 0.1], [-15.2, t - 0.1], [-15.8, 6.4], [-19, 6.4]]); col = K.csg(col, [45, 135, 225, 315].map((q) => port(q, 3.2, -2.6, 1, { r0: t + 0.2, fil: 0.3 }))); p.add(col, M.steel);
  const shell = ring([[z1, R + 0.7], [z1 + 0.8, R + 1.3], [z1 + 5, R + 1.1], [z1 + 16, R - 0.4], [-33, R - 0.4], [-31, R - 1.1], [-22, R - 1.1], [-18.8, R - 0.4]], [[-18.8, 6.4], [-29, 4.4], [-31, 4.4], [-38, 7.8], [z1 + 5, 8.4], [z1, 9.9]]);
  ported(p, M, M.steel, shell, [45, 135, 225, 315].map((q) => port(q, 5.2, z1 - 6, -36, { r0: 4, fil: 0.45 })), [8.35, z1 + 6, -38]);
  p.add(ring([[-37, 8.2], [-36.2, 8.2]], 3.8), M.bore); p.mesh(temper([[-34, R - 0.4], [-46, R - 0.4]], 0.5)); return -z1;
}
/** HK pattern: a quick-detach ring behind a slim cage with five long, narrow slots */
function lug3(p, { M, t, b }) {
  const z1 = -52, R = 11;
  p.add(teeth(R + 1.6, 26, 0.6, -13, -4, t + 0.3, { bevel: 0.0002 }), M.steel); p.add(ring([[-14.2, R], [-13, R + 1], [-13, R], [-4, R], [-4, R + 1], [-2.6, R + 1.1], [-0.4, R + 0.4], [0, R - 0.6]], t), M.steel);
  const shell = ring([[z1, R - 1.6], [z1 + 0.7, R - 0.6], [z1 + 1.7, R - 0.3], [-21, R - 0.3], [-20.7, R - 0.9], [-19.3, R - 0.9], [-19, R - 0.3], [-14, R - 0.3]], [[-14, t], [-19, b + 0.8], [-22, b + 0.8], [-27, R - 2.7], [z1 + 0.8, R - 2.7], [z1, R - 2.2]]);
  ported(p, M, M.steel, shell, [90, 162, 234, 306, 18].map((q) => port(q, 3.1, z1 + 4.6, -25, { r0: 6 })), [R - 2.6, z1 + 1.5, -26]);
  p.add(K.pipe(Array.from({ length: 22 }, (_, i) => { const q = 0.25 + i / 21 * 5.8; return [Math.cos(q) * (R - 0.55) * s, Math.sin(q) * (R - 0.55) * s, -20 * s]; }), 0.55 * s, { seg: 44, rad: 6 }), M.bolt); p.mesh(soot(R - 1, R - 2.3, z1 - 0.05, 0.7)); return -z1;
}

/* ---------- compensators ---------- */
function comp(p, c) {
  const { M, spec, t, b } = c; if (spec.sidearm) return pistolComp(p, c);
  const big = t > 7.5, k = big ? 1.12 : 1, R = 11 * k, z = (v) => v * k, L = z(58), Z = -L, ch = R - 2.6, w1 = [z(-32), z(-19)], w2 = [z(-48), z(-36)];
  p.add(washer(R - 0.6, t + 0.2), M.steel);
  const shell = ring([[Z, R - 2.4], [Z + 2, R - 0.3], [Z + 2.6, R], [-14, R], [-13.5, R - 0.5], [-4, R - 0.5], [-3.2, R], [-2.2, R - 0.9]], [[-2.2, t], [z(-15.6), t], [z(-16.4), ch], [z(-51), ch], [z(-51.4), b + 1.3], [Z + 1.4, b + 1.3], [Z, b + 3.2]]);
  ported(p, M, M.steel, shell, [...[0, 180].flatMap((q) => [port(q, 13 * k, ...w1, { r0: 4, fil: 0.3 }), port(q, 13 * k, ...w2, { r0: 4, fil: 0.3 })]), ...[58, 90, 122].flatMap((q) => [hole(q, 1.75, z(-22), { r0: 5 }), hole(q, 1.75, z(-29), { r0: 5 }), hole(q, 1.75, z(-39), { r0: 5 }), hole(q, 1.75, z(-45), { r0: 5 })]), ...[0, 60, 120, 180, 240, 300].map((q) => port(q + 30, 2.2, Z - 2, Z + 3.4, { r0: 4.8, fil: 0.35 })), ...flats(2 * R - 3, -13.3, -4.2, false)], [ch + 0.1, z(-51), z(-16.5)]);
  p.add([ring(drum(ch, z(-36), z(-32), 0.5), b + 1.1), ring(drum(ch, z(-18.6), z(-16.6), 0.4), b + 1.1)], M.steel); p.mesh(soot(R - 2.2, b + 1.4, Z - 0.05, 0.9)); p.mesh(temper([[z(-52), R], [z(-33), R], [z(-17), R]], 0.32));
  p.mesh(wrap(big ? '7.62 COMP' : '5.56 COMP', R * s, -8.7 * s, -90, { h: 0.0026 })); return L;
}
/** block that carries the slide's outline forward */
function pistolComp(p, { M, spec, t, b }) {
  const z1 = -37, z0 = -0.6, g45 = spec.caliber === '45', arc = (r, cy, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const out = g45 ? [...arc(11.7, -0.3, 0, 180, 30), [-11.7, -8, 3], ...arc(9.6, -15.2, 190, 350, 20), [11.7, -8, 3]] : [[8.6, 10.5, 1.2], [12.75, 6.4, 1.2], [12.75, -14, 1.5], [9.2, -21, 2.5], [-9.2, -21, 2.5], [-12.75, -14, 1.5], [-12.75, 6.4, 1.2], [-8.6, 10.5, 1.2]];
  let g = K.front(out.map((q) => q.map((v) => v * s)), z1 * s, z0 * s, { bevel: 0.0009, bseg: 2, crease: 32 }); 
  const cut = [K.cyl((b + 1.3) * s, (z1 - 1) * s, -9 * s, { ch: 0, seg: 40 }), K.cyl((t + 0.2) * s, -15 * s, 1 * s, { ch: 0, seg: 40 }), lathe([[z1 - 0.2, 0], [z1 - 0.2, b + 3], [z1 + 1.8, b + 1.2], [z1 + 1.8, 0]]),
    K.merge([-20.5, -29.5].map((z) => K.xf(K.top(K.rect(-0.0062, -0.0029, 0.0062, 0.0029, 0.0016), 0, 0.03, { bevel: 0, seg: 5 }), { r: [-14, 0, 0], p: [0, 0.0005, (z + 1.2) * s] }))), K.merge([-20.5, -29.5].flatMap((z) => BOTH.map((k) => port(k > 0 ? 0 : 180, 5.6, z - 2.6, z + 2.6, { r0: 2, fil: 0.4 })))),
    K.merge(BOTH.flatMap((k) => K.ribs(4, 0.0024, (d) => K.xf(K.box(0.0011, 0.030, 0.0009, { bevel: 0 }), { r: [-12, 0, 0], p: [k * (g45 ? 11.8 : 12.85) * s, -0.004, -8.5 * s + d] })))), K.cyl(0.0021, -0.03, -0.0155, { ch: 0, seg: 20, p: [0, 0, -9 * s], r: [-90, 0, 0] })];
  p.add(K.csg(g, cut), M.receiver); p.add(K.xf(boltHead(0.0020, 0, 0.0016), { r: [90, 0, 0], p: [0, (g45 ? -23.4 : -19.6) * s, -9 * s] }), M.steel);
  p.mesh(soot(b + 5, b + 2.4, z1 - 0.05, 0.9)); const m = K.marking(g45 ? '.45 ACP' : '9×19', { h: 0.0026 }); p.mesh(m, { p: [-(g45 ? 0.01172 : 0.01278), 0.0005, -14 * s], r: [0, -90, 0] }); return -z1;
}

/* ---------- brakes ---------- */
function brake(p, c) { const a = c.spec.action; return a === 'ak' ? brakeAK(p, c) : a === 'bolt' ? brakeMagnum(p, c) : a === 'pump' ? brakeBreach(p, c) : a === 'scar' ? brakePWS(p, c) : brakeAR(p, c); }
/** AK-74: threaded collar, slim first chamber with three stagger-drilled vents, round front chamber with two big side windows */
function brakeAK(p, { M, t }) {
  const C = t + 1.5, z1 = -84, R1 = 11.1, R2 = 13.4;
  const shell = ring([[z1, R2 - 1.9], [z1 + 0.5, R2 - 0.9], [z1 + 1.6, R2 - 0.3], [z1 + 3.2, R2], [-59, R2], [-57.6, R2 - 0.7], [-55, R1 + 0.2], [-53.5, R1], [-24, R1], [-22.5, R1 + 0.3], [-18.2, C - 0.6], [-17.2, C], [-5.4, C], [-5.1, C - 0.5], [-4.4, C - 0.5], [-4.1, C], [-0.3, C], [0, C - 0.5]],
    [[0, t - 0.1], [-15.4, t - 0.1], [-16.2, 5.2], [-20, 5.2], [-22, 8.6], [-52, 8.6], [-53.4, 3.8], [-57.4, 3.8], [-58.6, 10.9], [z1 + 4.2, 10.9], [z1 + 3.6, 3.9], [z1 + 0.6, 3.9], [z1, 4.5]]);
  const win = [0, 180].flatMap((q) => [port(q, 17.5, z1 + 5, -60, { r0: 2, fil: 0.12 })]);
  const cuts = [...win, hole(62, 1.9, -30, { r0: 4 }), hole(38, 1.9, -36.5, { r0: 4 }), hole(62, 1.9, -43, { r0: 4 }), ...[45, 135, 225, 315].map((q) => port(q, 3.2, -2.8, 1, { r0: t + 0.2, fil: 0.3 })), ...[90, 270].map((q) => port(q, 5, z1 - 3, z1 + 1.5, { r0: 5.6, fil: 0.2 }))];
  p.add(turned(shell, cuts), M.steel); p.add([K.csg(ring([[z1 + 4.4, 10.95], [-58.8, 10.95]], 10.8), K.merge(win)), K.csg(ring([[-51.6, 8.65], [-22.4, 8.65]], 8.5), K.merge(cuts.slice(2, 5))), ring([[-59, 10.7], [-58.7, 10.7]], 3.9), ring([[z1 + 4.3, 10.7], [z1 + 4.6, 10.7]], 4)], M.bore);
  p.mesh(soot(R2 - 2, 4.6, z1 - 0.05, 1)); p.mesh(temper([[-59.2, R2], [-66, R2]], 0.35)); p.mesh(temper([[-28, R1], [-53, R1]], 0.5)); p.mesh(wrap('△  7 4', C * s, -11 * s, 180, { h: 0.0032, opacity: 0.55 })); return -z1;
}
/** magnum tank brake: clamp collar, squared body, four swept baffles open from side to side */
function brakeMagnum(p, { M, t, b }) {
  const z0 = -17, z1 = -98, W = 21, H = 14.5, n = 4, pitch = 17.2;
  let body = K.front([[-W, -H, 5.5], [W, -H, 5.5], [W, H, 5.5], [-W, H, 5.5]].map((q) => q.map((v) => v * s)), z1 * s, z0 * s, { bevel: 0.0014, bseg: 2, seg: 6 });
  const cut = [K.cyl((b + 1) * s, (z1 - 1) * s, (z0 + 1) * s, { ch: 0, seg: 40 }), lathe([[z1 - 0.2, 0], [z1 - 0.2, b + 4], [z1 + 2.6, b + 0.9], [z1 + 2.6, 0]])];
  for (const k of BOTH) cut.push(K.merge(Array.from({ length: n }, (_, i) => { const z = z0 - 14.2 - i * pitch; return K.xf(K.side([[-5.2, -10.2, 2], [5.2, -10.2, 2], [5.2, 10.2, 2], [-5.2, 10.2, 2]].map((q) => q.map((v) => v * s)), 0.040, { bevel: 0, seg: 5 }), { r: [0, k * -17, 0], p: [k * 0.0192, 0, (z + 4.2) * s] }); })));
  p.add(K.csg(body, cut), M.steel);
  const collar = K.csg(ring([[z0 - 1, 15.2], [z0 + 1, 15.2], [z0 + 1.6, 14.6], [-1, 14.6], [0, 13.6]], t - 0.05), [K.box(0.0016, 0.02, 0.022, { bevel: 0, p: [0, -0.016, -0.0095] })]); p.add(collar, M.steel);
  p.add(K.box(0.020, 0.0085, 0.0145, { bevel: 0.0012, p: [0, -0.0145, -0.0088] }), M.steel); p.add(K.box(0.0014, 0.0088, 0.0150, { bevel: 0, p: [0, -0.0146, -0.0088] }), M.bore); for (const z of [-5.4, -12.2]) p.add([K.xf(boltHead(0.0026, 0, 0.0016), { r: [0, 90, 0], p: [0.0098, -0.0150, z * s] }), K.xf(boltHead(0.0022, 0, 0.0009), { r: [0, -90, 0], p: [-0.0099, -0.0150, z * s] })], M.steel);
  throat(p, M, b + 0.5, -28, -18.2); p.mesh(soot(12, b + 4, z1 - 0.05, 1, 0.62)); const m = K.marking('.338 LM', { h: 0.0038, opacity: 0.6 }); p.mesh(m, { p: [0, (H + 0.05) * s, -31 * s + 0], r: [-90, 0, 0] }); return -z1;
}
/** three slab-sided chambers, vents on top to hold the muzzle down */
function brakeAR(p, { M, t, b }) {
  const R = 11.6, z1 = -63, z = [[-29.5, -21], [-43, -34.5], [-56.5, -48]];
  p.add(washer(R - 1.2, t + 0.2), M.steel);
  const shell = ring([[z1, R - 1.7], [z1 + 0.6, R - 0.6], [z1 + 1.4, R], [-15, R], [-13.6, R - 0.9], [-3.4, R - 0.9], [-2.2, R - 1.6]], [[-2.2, t], [-16, t], [-16.8, b + 1.2], [z1 + 1.6, b + 1.2], [z1, b + 2.9]]);
  const cuts = [...flats(20.4, z1 - 1, -17), ...flats(19, -12.8, -4.6, false), ...z.flatMap(([a, q]) => [0, 180].map((g) => port(g, 14.6, a, q, { r0: -1, fil: 0.28, lean: -13 }))), ...[-25.2, -38.7].flatMap((v) => [64, 90, 116].map((q) => hole(q, 1.5, v, { r0: 5 })))];
  p.add(turned(shell, cuts), M.steel); throat(p, M, b + 0.6, -20, -15.2); p.mesh(soot(R - 1.6, b + 3, z1 - 0.05, 1)); p.mesh(wrap('5.56 NATO  1/2-28', (R - 0.9) * s, -9 * s, 0, { h: 0.0022 })); return -z1;
}
/** SCAR-H: two side windows, a fan of top slots and a three-pronged nose */
function brakePWS(p, { M, t, b }) {
  const R = 12.3, z1 = -70, ch = 9.6; p.add(washer(R - 0.8, t + 0.2), M.steel);
  const shell = ring([[z1, R - 1.3], [z1 + 0.5, R - 0.5], [z1 + 1.3, R], [-15.8, R], [-15.2, R - 0.6], [-4.4, R - 0.6], [-3.6, R], [-2.2, R - 1]], [[-2.2, t], [-17, t], [-18, ch], [-48, ch], [-49, b + 1.3], [-53, b + 1.3], [-59, ch], [z1, ch + 0.5]]);
  const cuts = [...[0, 180].flatMap((q) => [port(q ? 174 : 6, 15, -32, -20.5, { r0: 3, fil: 0.34 }), port(q ? 174 : 6, 15, -46.5, -36.5, { r0: 3, fil: 0.34 })]), ...[66, 90, 114].map((q) => port(q, 2.6, -31.5, -21, { r0: 6 })), ...[90, 210, 330].map((q) => port(q, 8.4, z1 - 5, -57, { r0: 4, fil: 0.4 })), ...flats(2 * R - 3.4, -15, -4.6, false)];
  ported(p, M, M.steel, shell, cuts, [ch + 0.12, -48, -18]); p.add([ring(drum(ch, -36.5, -32, 0.5), b + 1.1), ring(drum(ch, -20.4, -18, 0.4), b + 1.1)], M.steel);
  p.mesh(temper([[-49, R], [-57, R]], 0.45)); p.mesh(wrap('PWS  7.62', (R - 0.6) * s, -9.8 * s, 0, { h: 0.0026 })); return -z1;
}
/** 12 gauge: oval ports and a crown of stand-off teeth */
function brakeBreach(p, { M, t, b }) {
  const R = 13.6, z1 = -66, ri = b + 1.1;
  const shell = ring([[z1, R - 0.8], [z1 + 0.6, R], [-14, R], [-13.2, R - 0.7], [-3, R - 0.7], [-2.2, R], [-0.6, R], [0, R - 0.6]], [[0, t - 0.1], [-12, t - 0.1], [-13, ri], [z1 + 1, ri], [z1, ri + 0.7]]);
  const cuts = [...[30, 90, 150].flatMap((q) => [port(q, 5.6, -33.5, -19, { r0: 5 }), port(q, 5.6, -52, -37.5, { r0: 5 })]), ...Array.from({ length: 8 }, (_, i) => port(i * 45 + 22.5, 5.2, z1 - 6, z1 + 5.2, { r0: 5, fil: 0.45 })), ...Array.from({ length: 6 }, (_, i) => port(i * 60, 2.4, -11, -5.2, { r0: R - 1.5, fil: 0.45 }))];
  ported(p, M, M.blued, shell, cuts, [ri + 0.1, z1 + 2, -14]); p.mesh(temper([[-15, R], [-35, R], [-55, R]], 0.35)); return -z1;
}

/* ---------- suppressors ---------- */
const bead = (z, R) => [[z - 0.95, R], [z - 0.6, R + 0.17], [z, R + 0.26], [z + 0.6, R + 0.17], [z + 0.95, R]];
const CANS = {
  '556':  { R: 19, L: 160, k: 112, text: 'SOCOM556-RC  CAL 5.56MM\nSN A41-07723   MADE IN USA' },
  '762n': { R: 20, L: 208, k: 140, text: 'SOCOM762-RC  CAL 7.62MM\nSN C18-02291   MADE IN USA' },
  '338':  { R: 22.5, L: 232, k: 170, text: '.338 LM   SN 0338-1147' },
  '545':  { R: 18.6, L: 172, k: 120, text: '5,45×39   № 3817' },
  '9mm':  { R: 16.6, L: 176, k: 118, text: '9MM ×19   SN 9M-20418\nMULTI-CAL MODULAR' },
  '45':   { R: 17.8, L: 188, k: 126, text: '.45 ACP   SN 45-08836\nMULTI-CAL MODULAR' },
};
function can(p, c, short) {
  const { M, spec, t, b } = c, D = CANS[spec.caliber] ?? CANS['556'], R = D.R, L = short ? D.k : D.L, z1 = -L, r = b + 1.15, a = spec.action, V = { M, p, R, L, z1, r, b, t, D, short };
  const len = a === 'ak' ? canPBS(V) : a === 'bolt' ? canMagnum(V) : spec.sidearm ? canPistol(V) : a === 'roller' ? canLug(V) : canRifle(V);
  throat(p, M, r - 0.4, z1 + 9, z1 + 34); p.mesh(soot(Math.min(R - 6, b + 7), r + 0.7, V.face - 0.06, 1)); return len;
}
/** dished front face with a chamfered bore: [outer profile front part], inner profile */
const nose = (V, R, dish = 2.2, rim = 3) => { V.face = V.z1 + dish; return [[V.z1 + dish + 12, V.r], [V.z1 + dish + 0.9, V.r], [V.z1 + dish, V.r + 0.8], [V.z1 + dish, R - rim - dish * 0.7], [V.z1 + 0.35, R - rim], [V.z1, R - rim + 0.5]]; };
/** quick-detach can: ratchet collar with a latch, two circumferential welds, spanner flats, a toothed front cap */
function canRifle(V) {
  const { M, p, R, L, z1, t, D, short } = V, m = R * 0.80, body0 = -22;
  p.add(ring([[-7, m - 2.2], [-6.6, m - 1.8], [-1, m - 1.8], [0, m - 2.8]], t + 0.1), M.steel);
  p.add(teeth(m + 0.7, 32, 0.8, -17.5, -7, t + 0.1, { duty: 0.6, bevel: 0.00025 }), M.steel); p.add(ring([[body0, m - 0.6], [-17.5, m - 0.6]], t + 0.1), M.steel);
  p.add(K.xf(K.merge([K.box(0.0070, 0.0034, 0.0110, { bevel: 0.0008, p: [0, m * s + 0.0006, -0.0128] }), ...K.ribs(4, 0.0019, (d) => K.box(0.0060, 0.0008, 0.0009, { bevel: 0.0002, p: [0, m * s + 0.0025, -0.0128 + d] }))]), { r: [0, 0, 28] }), M.steel);
  const w1 = body0 - 6, w2 = z1 + 15, shell = ring([[z1, R - 2], [z1 + 0.5, R - 1.2], [z1 + 1.8, R - 0.6], [z1 + 12, R - 0.6], [z1 + 12.6, R - 0.05], ...bead(w2, R), ...(short ? [] : bead((w1 + w2) / 2 - 16, R)), ...bead(w1, R), [body0 - 2, R], [body0 - 0.7, R - 0.5], [body0, R - 1.8]], [[body0, 5], ...nose(V, R - 0.6)]);
  const cuts = [...flats(2 * R - 3.6, z1 + 3.4, z1 + 10.6), ...Array.from({ length: 12 }, (_, i) => port(i * 30 + 15, 2.6, z1 - 3, z1 + 1.8, { r0: R - 4.4, fil: 0.3 }))]; if (short) cuts.push(...Array.from({ length: 10 }, (_, i) => port(i * 36 + 18, 3.6, w2 + 5, w2 + 40, { r0: R - 0.75 })));
  p.add(turned(shell, cuts), M.steel); p.add(ring([[V.face - 0.25, 11.5], [V.face + 0.5, 11.5]], V.r + 0.9), M.steel);
  p.mesh(temper([[w1 - 1.2, R], [w1 - 14, R], [w1 - 32, R]], 0.85)); p.mesh(temper([[w2 - 0.5, R], [w2 + (short ? 4 : 16), R]], 0.45)); p.mesh(wrap(D.text, R * s, (short ? w1 - 14 : w1 - 27) * s, 180, { h: short ? 0.0026 : 0.0034 })); p.mesh(wrap('CAUTION HOT', R * s, (w2 + (short ? 24 : 22)) * s, 0, { h: 0.0034 })); return L;
}
/** PBS pattern: threaded collar, two screwed shells, knurled front cap with four spanner notches */
function canPBS(V) {
  const { M, p, R, L, z1, t, D } = V, C = t + 1.6, mid = z1 * 0.56;
  p.add(K.csg(ring([[-20, C], [-0.4, C], [0, C - 0.5]], t - 0.1), [45, 135, 225, 315].map((q) => port(q, 3.2, -2.8, 1, { r0: t + 0.2, fil: 0.3 }))), M.steel);
  p.add(ring([[mid + 0.2, R - 0.9], [mid + 0.5, R], [-30, R], [-28.6, R - 0.4], [-17.4, C + 0.7], [-16.4, C - 0.2]], 7), M.blued); p.add(teeth(R + 0.5, 48, 0.5, mid - 7.5, mid, 8), M.blued);
  const shell = ring([[z1, R - 3.4], [z1 + 0.5, R - 2.2], [z1 + 3, R - 0.8], [z1 + 5, R - 0.3], [z1 + 5.6, R - 0.8], [z1 + 6.4, R - 0.8], [z1 + 7, R], [mid - 8, R], [mid - 7.4, R - 0.7]], [[mid - 7.4, 7], ...nose(V, R, 1.6, 5)]);
  p.add(turned(shell, [45, 135, 225, 315].map((q) => port(q, 4.2, z1 - 3, z1 + 3.4, { r0: R - 6.6, fil: 0.25 }))), M.blued); p.add([ring(drum(R + 0.25, mid - 9.2, mid - 8, 0.2), R - 0.5), ring(drum(R + 0.25, mid + 1, mid + 2.2, 0.2), R - 0.5)], M.blued);
  p.mesh(temper([[-31, R], [-44, R], [-62, R]], 0.7)); p.mesh(wrap(D.text, R * s, (mid + 24) * s, 180, { h: 0.0042, opacity: 0.6 })); return L;
}
/** magnum can under a laced mirage cover */
function canMagnum(V) {
  const { M, p, R, L, z1, t, D } = V, f0 = -64, f1 = z1 + 34;
  p.add(teeth(R - 4, 36, 0.7, -17, -5, t), M.steel); p.add(ring([[-20, R - 5], [-17, R - 5], [-17, R - 4.6], [-17, R - 5], [-5, R - 5], [-5, R - 4.4], [-1, R - 4.4], [0, R - 5.6]], t), M.steel);
  const shell = ring([[z1, R - 2.2], [z1 + 0.6, R - 1.2], [z1 + 2.4, R - 0.7], [z1 + 16, R - 0.7], [z1 + 16.8, R], ...bead(z1 + 20, R), ...bead(-32, R), [-21.4, R], [-20.4, R - 0.5], [-19.6, R - 1.8]], [[-19.6, 6], ...nose(V, R - 0.7, 3, 3.6)]);
  p.add(turned(shell, [...Array.from({ length: 6 }, (_, i) => port(i * 60, 13, z1 + 5, z1 + 14, { r0: R - 2, fil: 0.2 })), ...Array.from({ length: 8 }, (_, i) => hole(i * 45 + 22, 1.4, z1 + 26.5, { r0: R - 1 }))]), M.steel);
  // cover: stitched cordura sleeve, elastic bands, lace along the underside
  const fab = [[f1, R + 0.1], [f1 + 0.4, R + 1.2], [f1 + 2, R + 1.7]]; for (let i = 1; i < 14; i++) { const q = i / 14; fab.push([f1 + (f0 - f1) * q, R + 1.6 + 0.28 * Math.sin(i * 2.4) + 0.12 * Math.sin(i * 5.1)]); } fab.push([f0 - 2, R + 1.7], [f0 - 0.4, R + 1.2], [f0, R + 0.1]); p.add(ring(fab, R - 0.4, { crease: 80 }), M.fabric);
  for (const z of [f1 + 9, (f0 + f1) / 2, f0 - 9]) { p.add(ring([[z - 6, R + 1.6], [z - 5.6, R + 2.5], [z + 5.6, R + 2.5], [z + 6, R + 1.6]], R), M.rubber); p.add(K.box(0.012, 0.0022, 0.0150, { bevel: 0.0006, p: [0, -(R + 2.7) * s, z * s] }), M.polymerFine); }
  const lace = []; for (let i = 0; i <= 22; i++) lace.push([(i % 2 ? 1 : -1) * 0.0042, -(R + 2.2) * s, (f0 - 6 + (f1 - f0 + 12) * i / 22) * s]); p.add(K.pipe(lace, 0.0007, { seg: 160, rad: 6, tension: 0.2 }), M.rubber);
  p.mesh(temper([[-33.2, R], [-62, R]], 0.7)); p.mesh(wrap(D.text, R * s, -48.5 * s, 180, { h: 0.0034 })); return L;
}
/** modular pistol can: stacked segments with spanner notches, hexed piston housing */
function canPistol(V) {
  const { M, p, R, L, z1, t, D, short } = V, n = short ? 3 : 5, z0 = -24, step = (z0 - (z1 + 16)) / n;
  p.add(ring([[-5, t + 2.9], [-0.9, t + 2.9], [-0.4, t + 2.4]], t), M.steel); p.add(K.front(K.ngon((R - 1.2) * s, 6, Math.PI / 6), -0.0150, -0.0050, { bevel: 0.0008, holes: [{ c: [0, 0], r: t * s }] }), M.blued); p.add(teeth(R, 42, 0.45, z0 + 0.4, -15.2, 7), M.blued);
  const prof = []; for (let i = n - 1; i >= 0; i--) { const b = z0 - i * step, a = b - step; prof.push([a + 0.35, R - 0.55], [a + 0.75, R], [b - 0.75, R], [b - 0.35, R - 0.55]); }
  const cuts = []; for (let i = 0; i <= n; i++) for (const q of [0, 90, 180, 270]) cuts.push(hole(q + 45 * (i % 2), 1.25, z0 - i * step - (i === n ? 4 : 3.2) , { r0: R - 1.1 }));
  const shell = ring([[z1, R - 2.2], [z1 + 0.5, R - 1.2], [z1 + 1.6, R - 0.4], [z1 + 15.2, R - 0.4], [z1 + 15.6, R - 0.8], ...prof], [[z0 - 0.35, 7], ...nose(V, R - 0.4, 2, 2.6)]);
  p.add(turned(shell, [...cuts, ...Array.from({ length: 6 }, (_, i) => port(i * 60 + 30, 6.4, z1 + 2.6, z1 + 12, { r0: R - 1.6, fil: 0.45 }))]), M.blued); p.mesh(wrap(D.text, R * s, (z0 - step * 1.5) * s, 180, { h: 0.0029 })); p.mesh(temper([[z0 - 1.5, R], [z0 - step + 1.5, R]], 0.35)); return L;
}
/** three-lug can: bayonet collar with L-shaped lug tracks, one smooth tube */
function canLug(V) {
  const { M, p, R, L, z1, t, D } = V, C = 14;
  p.add(K.csg(ring([[-27, C], [-0.6, C], [0, C - 0.6]], t + 1.4), [90, 210, 330].flatMap((q) => [port(q, 5.4, -11, 1, { r0: t + 2, fil: 0.3 }), port(q + 14, 12, -14.5, -8.5, { r0: t + 2, fil: 0.45 })])), M.steel); p.add(ring([[-20, t + 2.2], [-0.8, t + 2.2]], t), M.bolt);
  p.add(teeth(C + 1.4, 30, 0.6, -25, -17, C - 1), M.steel); const f = [[-33, R], [-31.5, R - 0.4], [-27, C + 1.6], [-25.6, C + 0.6]];
  const shell = ring([[z1, R - 2.8], [z1 + 0.5, R - 1.7], [z1 + 2.5, R - 0.5], [z1 + 5, R], ...bead(z1 + 14, R), ...bead(-40, R), ...f], [[-25.6, 6], ...nose(V, R - 0.4, 1.8, 3.4)]);
  p.add(turned(shell, [0, 180].map((q) => hole(q, 2, V.z1 + 0, { r0: R - 1 }))), M.steel); p.mesh(temper([[-41.2, R], [-60, R]], 0.6)); p.mesh(wrap(D.text, R * s, -78 * s, 180, { h: 0.0032 })); return L;
}

const BUILD = { none, flash, comp, brake, supp: (p, c) => can(p, c, false), suppk: (p, c) => can(p, c, true) };
export function buildMuzzle(id, { M, spec, boreR = 0.0028, threadR = 0.0064 }) {
  const root = new THREE.Group(), p = new K.Part('muzzleDevice'), c = { M, spec, b: boreR * 1e3, t: threadR * 1e3, nose: spec.caliber === '45' ? 11 : NOSE[spec.action] ?? 14 };
  const L = (BUILD[id] ?? none)(p, c) * s; joinBands(p.build(root)); return { root, tip: K.anchor(root, 'tip', [0, 0, -L]), length: L };
}
