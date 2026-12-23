// Three wrecks, modelled in local frames: forward = -Z, +X = right side, y = 0 is the ground.
import { THREE, rng, mat4, box, cyl, lathe, side, slab, extr, skin, smoothN, pipe, jitter, wreckMat, tf } from './battle-kit.js';
import { clamp, smooth, invLerp, fbm2 } from '../core/math.js';
const PI = Math.PI;
/** wraps a local-space (x,y,z,n)->[paint,soot,mud] as the world-space tint a Batch wants */
const local = (b, f) => { const inv = b.m.clone().invert(), v = new THREE.Vector3(); return (x, y, z, nx, ny, nz) => { v.set(x, y, z).applyMatrix4(inv); return f(v.x, v.y, v.z, ny); }; };
const mud = (y, h = 0.7) => clamp(1 - y / h);
const mirror = (fn) => [-1, 1].map((s) => fn(s)).flat(9);

/* ================= main battle tank ================= */
function roadWheel(x, s, burnt = true) { // axis X, outer face towards s
  const g = [lathe([[0.1, 0.17], [0.27, 0.12], [0.31, 0.175], [0.35, 0.175], [0.35, 0.03], [0.31, 0.03], [0.31, -0.03], [0.35, -0.03], [0.35, -0.175], [0.31, -0.175], [0.27, -0.12], [0.1, -0.17]], { seg: 28, axis: 'x' }), lathe([[0, 0.235], [0.075, 0.235], [0.1, 0.2], [0.125, 0.17], [0.125, 0]], { seg: 14, axis: 'x' })];
  for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * PI; g.push(tf(box(0.05, 0.2, 0.06, [0.145, 0.2, 0]), undefined, [a * 180 / PI, 0, 0])); }
  for (let i = 0; i < 10; i++) { const a = i / 10 * 2 * PI; g.push(cyl(0.014, 0.014, 0.03, { seg: 6, axis: 'x', p: [0.19, Math.cos(a) * 0.1, Math.sin(a) * 0.1] })); }
  if (s < 0) g.forEach((q) => tf(q, undefined, [0, 180, 0]));
  return g;
}
function sprocket(s) { const g = [lathe([[0.08, 0.14], [0.22, 0.09], [0.25, 0.2], [0.285, 0.2], [0.285, 0.14], [0.25, 0.1], [0.25, -0.1], [0.285, -0.14], [0.285, -0.2], [0.25, -0.2], [0.2, -0.1], [0.08, -0.14]], { seg: 28, axis: 'x' }), lathe([[0, 0.24], [0.1, 0.24], [0.13, 0.19], [0.13, 0]], { seg: 14, axis: 'x' })];
  for (let i = 0; i < 14; i++) for (const x of [-0.17, 0.17]) g.push(tf(box(0.05, 0.075, 0.05, [x, 0.31, 0]), undefined, [i / 14 * 360, 0, 0])); if (s < 0) g.forEach((q) => tf(q, undefined, [0, 180, 0])); return g; }
const link = () => [box(0.56, 0.04, 0.105), box(0.2, 0.028, 0.03, [-0.15, -0.032, 0]), box(0.2, 0.028, 0.03, [0.15, -0.032, 0]), cyl(0.02, 0.02, 0.58, { seg: 6, axis: 'x', p: [0, 0, 0.066] }), box(0.03, 0.085, 0.07, [-0.055, 0.055, 0]), box(0.03, 0.085, 0.07, [0.055, 0.055, 0])];
/** Lay track links along a 3D polyline: +Y of the link = up vector side given by the path normal function. */
function layTrack(pts, up) {
  const P = pts.map((q) => new THREE.Vector3(...q)), out = []; let acc = 0; const pitch = 0.137, m = new THREE.Matrix4(), t = new THREE.Vector3(), u = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 1; i < P.length; i++) { const L = P[i].distanceTo(P[i - 1]); while (acc <= L) { const q = P[i - 1].clone().lerp(P[i], acc / L); t.subVectors(P[i], P[i - 1]).normalize(); u.set(...up(q, t, i)).addScaledVector(t, -u.dot(t)).normalize(); r.crossVectors(u, t).normalize(); m.makeBasis(r, u, t).setPosition(q); for (const g of link()) { g.applyMatrix4(m); out.push(g); } acc += pitch; } acc -= L; }
  return out;
}
/** Tank turret shell: flattened dome with full front cheeks. */
function turretShell() {
  const prof = [[-0.02, 0.93], [0.06, 1], [0.2, 1.015], [0.34, 0.985], [0.46, 0.92], [0.56, 0.81], [0.64, 0.66], [0.69, 0.48], [0.715, 0.25], [0.72, 0.02]], n = 40;
  const R = (a) => { const f = Math.cos(a); return 1.2 + 0.2 * Math.exp(-(((Math.abs(a) - 0.62) / 0.42) ** 2)) - 0.1 * Math.exp(-((a / 0.2) ** 2)) + 0.12 * Math.max(0, -f) ** 2; };
  return smoothN(skin(prof.map(([y, k]) => Array.from({ length: n }, (_, i) => { let a = i / n * 2 * PI; if (a > PI) a -= 2 * PI; const r = R(a) * k; return [Math.sin(a) * r, y - (1 - k) * 0.1 * Math.max(0, Math.cos(a)), -Math.cos(a) * r]; }))), 48);
}
export function buildTank(ctx, b, pos, yaw) {
  const W = wreckMat('#45452f'), ST = { surface: 'steel', thickness: 0.2 }, SH = { surface: 'metal', thickness: 0.002 }, r = rng(72);
  b.push(pos, [1.2, yaw, -3.2]); // settled on the side that lost its track
  const T = local(b, (x, y, z, ny) => [0.62 - 0.55 * smooth(invLerp(-0.8, 2.6, z)) - (y > 1.3 ? 0.18 : 0), clamp(0.12 + 0.75 * smooth(invLerp(0, 2.6, z)) * (y > 0.8 ? 1 : 0.5) + (Math.hypot(x, z) < 1.6 && y > 1.2 ? 0.45 : 0)), mud(y, 0.95)]);
  const Tw = local(b, (x, y, z) => [0.15, 0.25 + 0.35 * smooth(invLerp(0, 3, z)), mud(y, 0.7) * 0.9]), arm = { ...ST, tint: T }, sh = { ...SH, tint: T };
  // hull tub, glacis, deck
  b.add(side([[-3.36, 0.98], [-2.16, 1.42], [1.05, 1.42], [1.12, 1.37], [3.06, 1.35], [3.2, 0.98], [2.96, 0.5], [2.7, 0.45], [-2.62, 0.45], [-3.05, 0.6]], 2.16), W, arm);
  for (const s of [-1, 1]) {
    // glacis wings and fenders
    b.add(side([[-3.3, 1.0], [-2.2, 1.4], [-2.2, 1.06], [-3.3, 0.96]], 0.12, { x: s * 1.1 }), W, arm);
    b.add(box(0.7, 0.018, s > 0 ? 5.1 : 5.6, [s * 1.43, 1.075, s > 0 ? 0.55 : 0.3], [0, 0, s * -1.2]), W, sh);
    if (s < 0) b.add([box(0.68, 0.016, 0.5, [-1.43, 0.97, -2.72], [28, 3, 4]), box(0.66, 0.3, 0.014, [-1.43, 0.75, -2.96], [14, 4, 0])], W, sh); else b.add(box(0.68, 0.016, 0.62, [1.5, 1.3, -2.35], [-48, 8, -12]), W, sh); // bent front flaps
    // panniers: stowage bins and fuel cells with lids, straps, seams
    const bins = s > 0 ? [[-1.95, 0.7], [-1.18, 0.78], [-0.3, 0.9], [0.65, 0.92], [1.6, 0.9], [2.5, 0.8]] : [[-1.8, 0.95], [-0.8, 0.95], [0.2, 0.95], [2.15, 1.2]];
    bins.forEach(([z, l], i) => { const h = 0.29 + (i % 2) * 0.025, crush = r() < 0.4 ? 0.035 : 0.008; b.add([box(0.56, h, l - 0.05, [s * 1.45, 1.09 + h / 2, z], [r.range(-1, 1), r.range(-2, 2), 0], { jit: crush, seed: i + 3 }), box(0.6, 0.02, l - 0.02, [s * 1.45, 1.1 + h, z], [r.range(-2, 2), 0, r.range(-3, 3)], { jit: 0.01, seed: i }), box(0.585, h * 0.9, 0.03, [s * 1.455, 1.09 + h / 2, z - l * 0.25]), box(0.585, h * 0.9, 0.03, [s * 1.455, 1.09 + h / 2, z + l * 0.25]), box(0.02, 0.05, 0.05, [s * 1.745, 1.2, z])], W, sh); });
    // skirts: torn rubberised sheets, more left on one side
    for (let i = 0; i < 7; i++) { if (s > 0 ? [1, 4, 5].includes(i) : [0, 3].includes(i)) continue; const z = -2.0 + i * 0.75, hang = r.range(-10, 14); b.add(tf(box(0.012, 0.42, 0.71, [0, -0.21, 0], undefined, { jit: 0.02, seed: i + 20 }), [s * 1.765, 1.07, z], [r.range(-4, 4), r.range(-3, 3), s * hang]), W, sh); }
    // return rollers, swing arms, wheels
    for (const z of [-1.55, 0, 1.55]) b.add(cyl(0.11, 0.11, 0.16, { axis: 'x', seg: 14, p: [s * 1.2, 0.87, z] }), W, { ...ST, tint: Tw });
    for (let i = 0; i < 6; i++) { const z = -2.14 + i * 0.85; b.add(tf(box(0.09, 0.12, 0.42, [0, 0, 0.18]), [s * 1.11, 0.62, z - 0.32], [26, 0, 0]), W, { ...ST, tint: Tw }); if (s > 0 && i === 1) continue; b.add(roadWheel(0, s).map((g) => tf(g, [s * 1.42, 0.42 + (s > 0 ? r.range(-0.03, 0.05) : 0), z], [r.range(0, 60), 0, s > 0 ? r.range(-2, 2) : 0])), W, { ...ST, tint: Tw }); }
    b.add(sprocket(s).map((g) => tf(g, [s * 1.42, 0.74, 2.86])), W, { ...ST, tint: Tw });
    b.add([lathe([[0.08, 0.16], [0.2, 0.08], [0.24, 0.19], [0.28, 0.19], [0.28, -0.19], [0.24, -0.19], [0.2, -0.08], [0.08, -0.16]], { seg: 24, axis: 'x' }), ...[0, 1, 2, 3].map((i) => tf(box(0.16, 0.2, 0.05, [0, 0.13, 0]), undefined, [i * 90, 0, 0]))].map((g) => tf(g, [s * 1.42, 0.76, -2.98])), W, { ...ST, tint: Tw });
    // tow hooks, headlamp cages, final drive
    b.add([box(0.12, 0.1, 0.16, [s * 0.78, 0.95, -3.36]), pipe([[s * 0.78 - 0.05, 0.98, -3.43], [s * 0.78 - 0.05, 0.9, -3.52], [s * 0.78 + 0.05, 0.9, -3.52], [s * 0.78 + 0.05, 0.98, -3.43]], 0.02), cyl(0.27, 0.22, 0.32, { axis: 'x', seg: 20, p: [s * 1.1, 0.74, 2.86] })], W, arm);
    const lx = s * 0.82; b.add([cyl(0.09, 0.075, 0.12, { axis: 'z', seg: 14, p: [lx, 1.44, -2.55] }), ...[-0.13, 0, 0.13].map((o) => pipe([[lx + o, 1.24, -2.72], [lx + o, 1.52, -2.74], [lx + o * 0.9, 1.6, -2.55], [lx + o * 0.9, 1.4, -2.3]], 0.011, { rad: 5 })), pipe([[lx - 0.14, 1.47, -2.74], [lx + 0.14, 1.47, -2.74]], 0.011, { rad: 5 })], W, sh);
  }
  // splash board, driver's hatch (open), periscopes
  b.add([tf(box(1.0, 0.11, 0.02, [0.46, 0, 0]), [0, 1.27, -2.72], [-15, -17, 0]), tf(box(1.0, 0.11, 0.02, [-0.46, 0, 0]), [0, 1.27, -2.72], [-15, 17, 0]), cyl(0.3, 0.3, 0.05, { seg: 20, p: [0, 1.44, -1.72] }), cyl(0.25, 0.25, 0.045, { seg: 20, p: [0.42, 1.5, -1.55], r: [0, 0, 12] }), box(0.28, 0.08, 0.1, [0, 1.46, -2.06])], W, arm);
  // glacis reactive bricks, some blown off
  for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { if ([3, 9, 10, 16, 24].includes(i * 7 + j) || (i === 3 && (j === 3 || j === 2))) { b.add(box(0.05, 0.03, 0.05, [(j - 3) * 0.285 + 0.08, 1.05 + i * 0.105, -3.17 + i * 0.27], [-20, 0, 0]), W, arm); continue; } b.add(box(0.262, 0.075, 0.165, [(j - 3) * 0.285, 1.075 + i * 0.0995, -3.2 + i * 0.27], [-20 + r.range(-1.5, 1.5), r.range(-2, 2), r.range(-1, 1)], { jit: 0.004, seed: i * 9 + j }), W, arm); }
  // engine deck: louvres, panels, exhaust, unditching log, drum cradles
  for (let i = 0; i < 9; i++) b.add(box(1.75, 0.014, 0.085, [0, 1.385, 2.0 + i * 0.105], [38 + r.range(-6, 6), 0, r.range(-0.6, 0.6)]), W, sh);
  b.add([box(1.95, 0.03, 0.05, [0, 1.375, 1.92]), box(1.95, 0.03, 0.05, [0, 1.375, 2.98]), box(1.9, 0.025, 0.7, [0.12, 1.42, 1.5], [2.5, 4, 1.5], { jit: 0.012 }), box(0.32, 0.2, 0.55, [-1.5, 1.2, 1.18]), ...[0, 1, 2, 3].map((i) => box(0.05, 0.16, 0.02, [-1.76, 1.2, 0.98 + i * 0.12]))], W, sh);
  b.add(cyl(0.12, 0.11, 2.5, { axis: 'x', seg: 12, p: [0.05, 0.94, 3.36], r: [0, 1.5, 0.8] }), 'bark', { tint: (x, y, z) => { const k = 0.35 + 0.35 * fbm2(x * 3, z * 3); return [k, k, k]; } });
  for (const x of [-0.62, 0.62]) b.add([pipe([[x - 0.3, 1.33, 3.05], [x - 0.3, 1.14, 3.3], [x - 0.3, 1.1, 3.5], [x - 0.3, 1.2, 3.76], [x - 0.3, 1.45, 3.83]], 0.022), pipe([[x + 0.3, 1.33, 3.05], [x + 0.3, 1.14, 3.3], [x + 0.3, 1.1, 3.5], [x + 0.3, 1.2, 3.76], [x + 0.3, 1.45, 3.83]], 0.022)], W, sh);
  const drum = (p, rr) => { b.add([tf(lathe([[0, 0.44], [0.27, 0.44], [0.29, 0.45], [0.29, 0.42], [0.28, 0.4], [0.28, 0.15], [0.295, 0.14], [0.28, 0.13], [0.28, -0.13], [0.295, -0.14], [0.28, -0.15], [0.28, -0.4], [0.29, -0.42], [0.29, -0.45], [0.27, -0.44], [0, -0.44]], { seg: 22, axis: 'x' }), p, rr)], W, sh); };
  drum([-0.62, 1.4, 3.5], [0, 2, 1]);
  // left track still on; sags between return rollers
  const loop = []; const arc = (y, z, R, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; loop.push([-1.42, y + Math.cos(a) * R, z + Math.sin(a) * R]); } };
  arc(0.76, -2.98, 0.31, 0, -PI * 0.78, 10); loop.push([-1.42, 0.05, -2.2]); loop.push([-1.42, 0.05, 2.15]); arc(0.74, 2.86, 0.31, PI * 0.78, 0, 10);
  for (const [z, y] of [[2.2, 0.97], [1.55, 1.0], [0.8, 0.95], [0, 1.0], [-0.8, 0.945], [-1.55, 1.0], [-2.3, 0.98]]) loop.push([-1.42, y, z]); loop.push([-1.42, 1.07, -2.98]);
  b.add(layTrack(loop, (q, t) => { const z = Math.max(-2.98, Math.min(2.86, q.z)); return [0, (q.y > 0.6 ? 0.75 : 0.42) - q.y, (z - q.z)]; }), W, { ...ST, tint: Tw });
  // turret: knocked off its ring, twisted, one edge up
  b.with([0.24, 1.47, 0.02], [2.5, -31, 5.5], () => {
    b.add(turretShell(), W, arm); b.add(cyl(1.1, 1.1, 0.16, { seg: 36, p: [0, -0.06, 0] }), W, { ...ST, tint: [0, 1, 0] });
    // bricks on the cheeks: two rows of wedge boxes
    for (const s of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < 6; i++) { if ((s > 0 && [2, 7].includes(row * 6 + i)) || (s < 0 && row === 1 && i > 3) || (s < 0 && i === 1 && !row)) continue; const a = s * (0.27 + i * 0.205), R = 1.43 - 0.16 * Math.max(0, i - 3) * 0.7 - row * 0.12; b.add(tf(box(0.27, 0.16, 0.085, undefined, undefined, { jit: 0.005, seed: i + row * 7 }), [Math.sin(a) * R, 0.17 + row * 0.2, -Math.cos(a) * R], [18 + row * 22, -a * 180 / PI + r.range(-3, 3), r.range(-2, 2)]), W, arm); }
    // roof bricks
    for (let i = 0; i < 5; i++) if (i !== 2) b.add(box(0.27, 0.07, 0.17, [-0.68 + i * 0.3, 0.655 - Math.abs(i - 2) * 0.03, -0.72], [14, r.range(-4, 4), (2 - i) * 5]), W, arm);
    // mantlet, 125 mm barrel: sleeve sections, clamps, fume extractor, muzzle collar
    b.add([box(0.42, 0.36, 0.34, [0, 0.33, -1.32], [0, 0, 0], { jit: 0.02 }), cyl(0.2, 0.15, 0.3, { axis: 'z', seg: 20, p: [0, 0.33, -1.6] })], W, arm);
    b.with([0, 0.33, -1.3], [-7.5, 1.5, 0], () => {
      const rev = (prof) => lathe(prof.map(([a, z]) => [a, -z]), { seg: 22, axis: 'z' });
      b.add(rev([[0.13, 0.2], [0.115, 0.5], [0.108, 1.38], [0.118, 1.39], [0.118, 1.44], [0.105, 1.45], [0.103, 2.18], [0.12, 2.2], [0.145, 2.3], [0.145, 2.86], [0.12, 2.98], [0.098, 3.0], [0.096, 3.7], [0.107, 3.71], [0.107, 3.76], [0.094, 3.77], [0.09, 4.82], [0.1, 4.83], [0.1, 4.93], [0.0625, 4.93], [0.0625, 4.5]]), W, { ...ST, tint: local(b, (x, y, z) => [0.3 + 0.35 * smooth(invLerp(-1.5, -4.5, z)), 0.65 * smooth(invLerp(-3, -0.5, z)), 0]) });
      b.add(cyl(0.063, 0.063, 0.02, { axis: 'z', seg: 16, p: [0, 0, -4.4] }), W, { shoot: false, tint: [0, 3, 0] });
    });
    // cupola + open hatches + sights + searchlight
    b.add([lathe([[0.4, 0.6], [0.4, 0.76], [0.33, 0.8], [0.29, 0.8], [0.29, 0.66], [0, 0.66]], { seg: 24, p: [0.5, 0, 0.12] }), tf(lathe([[0, 0.03], [0.22, 0.03], [0.29, 0.0], [0.29, -0.03], [0, -0.03]], { seg: 22 }), [0.5, 1.04, 0.52], [68, 0, 0]), lathe([[0.31, 0.6], [0.31, 0.74], [0.25, 0.74], [0.25, 0.6]], { seg: 22, p: [-0.48, 0, 0.05] }), tf(lathe([[0, 0.025], [0.25, 0.025], [0.28, 0], [0.28, -0.025], [0, -0.025]], { seg: 22 }), [-0.62, 0.93, 0.33], [75, 14, 0]), box(0.3, 0.24, 0.36, [-0.5, 0.68, -0.48], [4, 0, 0], { jit: 0.01 }), box(0.18, 0.16, 0.2, [0.5, 0.86, -0.25]), ...[0, 1, 2, 3].map((i) => box(0.09, 0.07, 0.06, [0.5 + Math.sin(i * 1.3 - 2) * 0.36, 0.83, 0.12 - Math.cos(i * 1.3 - 2) * 0.36], [0, -(i * 1.3 - 2) * 57, 0]))], W, arm);
    b.add([cyl(0.3, 0.3, 0.03, { seg: 20, p: [0.5, 0.67, 0.12] }), cyl(0.25, 0.25, 0.03, { seg: 20, p: [-0.48, 0.73, 0.05] })], W, { shoot: false, tint: [0, 3, 0] });
    b.add([cyl(0.2, 0.2, 0.17, { axis: 'z', seg: 22, p: [0.52, 0.42, -1.44], r: [6, -14, 0] }), box(0.08, 0.2, 0.24, [0.48, 0.3, -1.28])], W, sh);
    // smoke dischargers, stowage bins, snorkel, bent MG mount and antenna base
    for (const s of [-1, 1]) for (let i = 0; i < (s > 0 ? 4 : 6); i++) b.add(cyl(0.045, 0.045, 0.24, { axis: 'z', seg: 10, p: [s * (0.95 + (i % 3) * 0.11), 0.47 + Math.floor(i / 3) * 0.12, -0.78 + (i % 3) * 0.13], r: [22, -s * 34, 0] }), W, sh);
    b.add([box(0.75, 0.32, 0.42, [-0.62, 0.3, 1.22], [0, 28, 3], { jit: 0.03, seed: 4 }), box(0.7, 0.3, 0.36, [0.3, 0.31, 1.36], [6, -9, -4], { jit: 0.045, seed: 9 }), box(0.72, 0.02, 0.4, [0.36, 0.52, 1.5], [-38, -9, 0], { jit: 0.015 }), box(0.4, 0.3, 0.6, [1.2, 0.3, 0.5], [0, 18, 0], { jit: 0.02, seed: 2 })], W, sh);
    b.add([cyl(0.13, 0.13, 1.05, { axis: 'x', seg: 16, p: [-0.35, 0.6, 1.25], r: [0, 14, 4] }), pipe([[0.86, 0.75, 0.2], [0.98, 1.0, 0.24], [0.9, 1.12, 0.1]], 0.025), cyl(0.016, 0.014, 1.15, { axis: 'z', seg: 8, p: [0.92, 1.1, -0.38], r: [-13, 8, 0] }), box(0.11, 0.13, 0.5, [0.9, 1.13, 0.08], [-13, 8, 0]), cyl(0.03, 0.045, 0.14, { seg: 10, p: [-0.85, 0.62, 0.55] }), pipe([[-0.85, 0.68, 0.55], [-0.87, 1.1, 0.6], [-0.75, 1.5, 0.8], [-0.4, 1.7, 1.1]], 0.006, { rad: 4 })], W, sh);
  });
  // colliders (hull, panniers, turret, barrel in steps)
  b.col([0, 0.75, 0], [1.75, 0.75, 3.15]); b.col([0, 0.6, -3.0], [1.1, 0.6, 0.4]); b.col([0.24, 1.85, 0.02], [1.3, 0.45, 1.3], -31 * PI / 180);
  b.with([0.24, 1.8, 0.02], [0, -31, 0], () => { for (let i = 0; i < 4; i++) b.col([0, -0.1 - i * 0.15, -2 - i * 1.15], [0.14, 0.2, 0.6]); });
  b.pop();
  // thrown right track on the ground, the lost wheel and turret bits: follow the terrain
  const G = ctx.world.groundHeight, w = (lx, lz) => { const a = yaw * PI / 180; return [pos[0] + lx * Math.cos(a) + lz * Math.sin(a), pos[2] - lx * Math.sin(a) + lz * Math.cos(a)]; };
  const lay = []; for (let i = 0; i <= 60; i++) { const t = i / 60, [x, z] = w(1.55 + 0.75 * smooth((t - 0.35) / 0.5) + 0.16 * Math.sin(t * 9), 3.0 - t * 8.4); lay.push([x, G(x, z) + 0.045 + 0.02 * Math.sin(t * 31) ** 2, z]); }
  const TG = (x, y, z) => [0.1, 0.1, 0.75]; b.add(layTrack(lay, () => [0, 1, 0]), W, { ...ST, tint: TG });
  { const [x, z] = w(3.3, -1.7); b.add(roadWheel(0, 1).map((g) => tf(g, [x, G(x, z) + 0.17, z], [12, 40, 84])), W, { ...ST, tint: TG }); }
  { const [x, z] = w(3.0, 3.4); b.push([x, G(x, z) + 0.27, z], [0, 50, 4]); drum([0, 0, 0], [30, 0, 0]); b.pop(); b.ctx.world.addCollider({ center: [x, G(x, z) + 0.25, z], half: [0.4, 0.28, 0.35] }); }
  for (let i = 0; i < 9; i++) { const [x, z] = w(r.range(-3.4, 3.8), r.range(-4.6, 4)); b.add(box(0.262, 0.075, 0.165, [x, G(x, z) + 0.03, z], [r.range(-25, 25), r.range(0, 360), r.range(-25, 25)], { jit: 0.006, seed: i }), W, { ...ST, tint: TG }); }
}

/* ================= 8x8 carrier ================= */
export function buildBtr(ctx, b, pos, yaw) {
  const W = wreckMat('#4b4a35'), P = { surface: 'metal', thickness: 0.008 }, r = rng(80);
  b.push([pos[0], pos[1] - 0.16, pos[2]], [-1.2, yaw, 2.2]); // burnt down onto its rims
  const T = local(b, (x, y, z) => [0.42 - 0.55 * smooth(invLerp(-2.6, 1.5, z)) - (y > 1.6 ? 0.1 : 0), clamp(0.25 + 0.8 * smooth(invLerp(-1.8, 1.2, z)) * clamp(y / 1.3)), mud(y, 0.8)]), o = { ...P, tint: T };
  const sec = (z, hb, hc, yb, yc, ht, yt) => [[-hb, yb, z], [-hc, yc, z], [-hc, yc + 0.2, z], [-ht, yt, z], [ht, yt, z], [hc, yc + 0.2, z], [hc, yc, z], [hb, yb, z]];
  // boat hull above the wheels: pointed bow, sloped sides, flat roof
  b.add(skin([sec(-3.82, 0.92, 1.12, 0.92, 0.98, 1.05, 1.19), sec(-3.2, 1.0, 1.4, 0.86, 0.95, 1.12, 1.52), sec(-2.35, 1.0, 1.44, 0.86, 0.95, 1.06, 1.9), sec(2.9, 1.0, 1.44, 0.86, 0.95, 1.06, 1.94), sec(3.65, 1.0, 1.36, 0.9, 0.98, 1.0, 1.72)]), W, o);
  b.add(side([[-3.8, 0.95], [-3.1, 0.5], [3.1, 0.48], [3.62, 0.95]], 1.75), W, o); // lower tub
  const Z = [-2.55, -1.2, 0.55, 1.9];
  for (const s of [-1, 1]) {
    const holes = []; // side skirt with four arches
    const pts = [[-3.55, 1.02], [3.45, 1.02]]; for (const z of [...Z].reverse()) for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; pts.push([z + Math.cos(a) * 0.62, 0.62 + Math.max(0, Math.sin(a) * 0.36)]); } pts.push([-3.3, 0.72]); pts.splice(2, 0, [3.3, 0.66]);
    b.add(side(pts, 0.05, { x: s * 1.41, holes }), W, o);
    for (let i = 0; i < 4; i++) { // burnt tyres collapse to the rim: wheels sit low, tilted, with shreds of cord
      const lost = s > 0 && i === 3, y = 0.5 + r.range(-0.03, 0.03); if (lost) { b.add(cyl(0.16, 0.16, 0.3, { axis: 'x', seg: 14, p: [s * 1.12, 0.42, Z[i]] }), W, { ...P, tint: [0, 0.6, 0.3] }); continue; }
      const g = [lathe([[0.05, 0.1], [0.12, 0.13], [0.2, 0.05], [0.27, 0.05], [0.29, 0.16], [0.34, 0.17], [0.34, 0.14], [0.31, 0.1], [0.31, -0.12], [0.34, -0.17], [0.27, -0.17], [0.2, -0.06], [0.05, -0.06]], { seg: 26, axis: 'x' }), lathe([[0, 0.2], [0.1, 0.2], [0.13, 0.12], [0.13, 0]], { seg: 12, axis: 'x' }), ...[0, 1, 2, 3, 4, 5, 6, 7].map((k) => cyl(0.015, 0.015, 0.04, { axis: 'x', seg: 6, p: [0.08, Math.cos(k * PI / 4) * 0.165, Math.sin(k * PI / 4) * 0.165] }))];
      if (s < 0) g.forEach((q) => tf(q, undefined, [0, 180, 0])); b.add(g.map((q) => tf(q, [s * 1.26, y, Z[i]], [r.range(0, 90), i < 2 ? -9 : r.range(-3, 3), s * r.range(0, 5)])), W, { ...P, tint: [0.02, 0.35, 0.35] });
      const tyre = lathe([[0.33, 0.15], [0.42, 0.16], [0.47, 0.1], [0.47, -0.1], [0.42, -0.16], [0.33, -0.15]], { seg: 18, axis: 'x' }), tp = tyre.attributes.position; for (let k = 0; k < tp.count; k++) { const Y = tp.getY(k); if (Y > -0.05) { const f = (r.int(0, 3) ? 0.82 : 1); tp.setY(k, Y * 0.74 * f); tp.setZ(k, tp.getZ(k) * 0.8); } else tp.setY(k, Math.max(Y, -0.33)); }
      b.add(tf(smoothN(tyre, 70), [s * 1.26, y, Z[i]], [0, i < 2 ? -9 : 0, 0]), 'charred', { surface: 'rubber', thickness: 0.05, tint: 0.8 });
    }
    // side details: folded trim, pistol ports, the two-leaf hatch between axles 2 and 3 (blown open), exhaust, handrails
    const face = (y) => 1.44 - (y - 1.15) * 0.5; const ang = s * 26.5;
    for (const z of [-1.85, 1.15, 1.95]) b.add([cyl(0.1, 0.09, 0.05, { axis: 'x', seg: 14, p: [s * (face(1.55) + 0.01), 1.55, z], r: [0, 0, ang] }), cyl(0.04, 0.04, 0.08, { axis: 'x', seg: 10, p: [s * (face(1.55) + 0.02), 1.55, z], r: [0, 0, ang] })], W, o);
    b.add(tf(box(0.02, 0.72, 0.78, [0, 0, 0]), [s * (face(1.52) + 0.004), 1.5, -0.32], [0, 0, ang]), W, { shoot: false, tint: [0, 3, 0] });
    b.add([tf(box(0.035, 0.36, 0.74, [s * 0.1, 0.18, 0], undefined, { jit: 0.01 }), [s * 1.14, 1.86, -0.32], [0, 0, s * -74]), tf(box(0.045, 0.34, 0.74, [0, -0.17, 0], undefined, { jit: 0.012 }), [s * 1.47, 1.14, -0.32], [0, 0, s * 16]), ...[-0.72, 0.08].map((z) => tf(box(0.05, 0.76, 0.05), [s * (face(1.52) + 0.015), 1.5, z], [0, 0, ang]))], W, o);
    b.add([cyl(0.1, 0.1, 1.05, { axis: 'z', seg: 14, p: [s * 1.2, 1.78, 2.72], r: [3, 0, 0] }), cyl(0.05, 0.05, 0.2, { axis: 'z', seg: 10, p: [s * 1.2, 1.78, 3.3] }), pipe([[s * 1.42, 1.22, 0.4], [s * 1.5, 1.25, 0.45], [s * 1.5, 1.25, 1.7], [s * 1.42, 1.22, 1.75]], 0.014, { rad: 5 }), box(0.03, 0.05, 6.4, [s * 1.45, 1.15, -0.05])], W, o);
    // bow: windscreen frames with armoured flaps, headlamps
    b.add(tf(box(0.62, 0.34, 0.02), [s * 0.46, 1.725, -2.76], [-66 + 90, 0, 0]), W, { shoot: false, tint: [0, 3, 0] });
    b.add([tf(box(0.68, 0.05, 0.05), [s * 0.46, 1.9, -2.42], [-24, 0, 0]), tf(box(0.66, 0.36, 0.03, [0, 0.18, 0]), [s * 0.46, 1.93, -2.42], [s > 0 ? -12 : 40, 0, 0]), cyl(0.1, 0.08, 0.12, { axis: 'z', seg: 14, p: [s * 0.95, 1.45, -3.42] }), pipe([[s * 0.8, 1.35, -3.5], [s * 0.8, 1.58, -3.52], [s * 1.1, 1.55, -3.5], [s * 1.12, 1.33, -3.42]], 0.012, { rad: 5 })], W, o);
  }
  // wave board, roof hatches, turret with 14.5 mm barrel, engine grilles
  b.add([box(1.7, 0.6, 0.025, [0, 1.3, -3.62], [-62, 0, 1.5], { jit: 0.015 }), box(2.1, 0.03, 0.06, [0, 1.94, 1.55]), ...[0, 1, 2, 3, 4, 5, 6].map((i) => box(0.8, 0.012, 0.09, [-0.45, 1.975, 1.75 + i * 0.13], [35, 0, 0])), box(0.75, 0.03, 0.9, [0.48, 1.97, 2.15], [4, 6, 2], { jit: 0.02 }), tf(box(0.62, 0.035, 0.62, [0, 0, 0.31]), [0.5, 1.96, 0.35], [-62, 0, 0]), box(0.55, 0.04, 0.5, [-0.5, 1.965, 0.65], [0, 8, 0]), box(0.5, 0.04, 0.5, [-0.45, 1.95, -1.95]), tf(box(0.5, 0.035, 0.5, [0, 0, 0.25]), [0.45, 1.94, -1.9], [-100, 0, 0])], W, o);
  b.add([box(0.6, 0.03, 0.6, [0.5, 1.945, 0.65])], W, { shoot: false, tint: [0, 3, 0] });
  b.with([0, 1.93, -0.85], [0, 38, 0], () => {
    b.add([lathe([[0.72, 0], [0.72, 0.05], [0.68, 0.08], [0.4, 0.42], [0.36, 0.45], [0, 0.46]], { seg: 20 }), box(0.34, 0.26, 0.4, [0, 0.27, -0.55], [-8, 0, 0]), cyl(0.06, 0.055, 0.5, { axis: 'z', seg: 12, p: [0, 0.29, -0.95], r: [-9, 0, 0] }), cyl(0.028, 0.024, 1.2, { axis: 'z', seg: 10, p: [0, 0.17, -1.72], r: [-9, 0, 0] }), cyl(0.045, 0.03, 0.09, { axis: 'z', seg: 10, p: [0, 0.075, -2.33], r: [-9, 0, 0] }), box(0.12, 0.16, 0.2, [0.32, 0.4, -0.2])], W, o);
    for (let i = 0; i < 6; i++) b.add(cyl(0.042, 0.042, 0.2, { axis: 'z', seg: 9, p: [-0.42 + i * 0.17, 0.4, 0.42], r: [30, 0, 0] }), W, o);
  });
  // weld seams, bolted access plates, side stowage, periscopes, slack tow rope
  for (const s of [-1, 1]) { const X = (y) => s * (1.44 - (y - 1.15) * 0.47); for (const z of [-2.3, -1.15, 0.75, 1.55, 2.6]) b.add(tf(box(0.014, 0.8, 0.022), [X(1.53), 1.53, z], [0, 0, s * 25.3]), W, { ...o, shoot: false }); b.add(tf(box(0.02, 0.4, 0.62, undefined, undefined, { jit: 0.006 }), [X(1.45), 1.45, 1.15], [0, 0, s * 25.3]), W, { ...o, shoot: false });
    for (let k = 0; k < 16; k++) b.add(cyl(0.014, 0.014, 0.03, { axis: 'x', seg: 6, p: [s * 1.445, 1.08, -2.9 + k * 0.4] }), W, { ...o, shoot: false }); for (let k = 0; k < 10; k++) { const u = k % 5, v = k < 5 ? 1.28 : 1.62; b.add(cyl(0.012, 0.012, 0.05, { axis: 'x', seg: 6, p: [X(v), v, 0.88 + u * 0.135], r: [0, 0, s * 25.3] }), W, { ...o, shoot: false }); }
    b.add([box(0.26, 0.24, 0.9, [s * 0.9, 2.02, -1.7 + (s > 0 ? 0 : 2.9)], [0, s * 4, s * -5], { jit: 0.025, seed: 5 + s }), box(0.12, 0.1, 0.12, [s * 0.3, 1.98, -2.15]), box(0.12, 0.1, 0.12, [s * 0.72, 1.96, -2.15])], W, o);
    b.add(pipe([[s * 1.46, 1.3, -2.4], [s * 1.5, 1.18, -1.6], [s * 1.5, 1.2, -0.9], [s * 1.47, 1.05, -0.75], [s * 1.5, 0.6, -0.72], [s * 1.52, 0.45, -0.66]], 0.016, { rad: 5 }), 'charred', { shoot: false }); }
  // sagging whip antenna, tow cable
  b.add([pipe([[0.8, 1.95, -1.2], [0.85, 2.6, -1.1], [1.0, 3.2, -0.7], [1.35, 3.6, 0]], 0.007, { rad: 4 }), pipe([[-0.9, 1.2, -3.75], [-0.4, 1.05, -3.95], [0.3, 0.98, -3.95], [0.9, 1.15, -3.78]], 0.018, { rad: 5 })], W, { ...o, shoot: false });
  b.col([0, 1.0, 0], [1.42, 0.98, 3.65]); b.col([0, 2.15, -0.85], [0.7, 0.25, 0.7]); b.pop();
  const G = ctx.world.groundHeight, a = yaw * PI / 180, x = pos[0] + 3.0 * Math.cos(a) + 2.4 * Math.sin(a), z = pos[2] - 3.0 * Math.sin(a) + 2.4 * Math.cos(a); // the lost wheel, tyre half burnt
  b.add([lathe([[0.05, 0.05], [0.27, 0.05], [0.29, 0.16], [0.34, 0.17], [0.31, 0.1], [0.31, -0.12], [0.34, -0.17], [0.27, -0.17], [0.05, -0.05]], { seg: 24 })].map((g) => tf(g, [x, G(x, z) + 0.14, z], [8, 0, 5])), W, { ...P, tint: [0.05, 0.3, 0.4] });
  b.add(smoothN(tf(lathe([[0.33, 0.13], [0.5, 0.15], [0.56, 0.08], [0.56, -0.08], [0.5, -0.15], [0.33, -0.13], [0.33, 0.13]], { seg: 24 }), [x, G(x, z) + 0.13, z], [8, 0, 5]), 50), 'rubber', { thickness: 0.06, tint: 0.7 });
  ctx.world.addCollider({ center: [x, G(x, z) + 0.13, z], half: [0.5, 0.16, 0.5] });
}

/* ================= shot-up saloon ================= */
export function buildSedan(ctx, b, pos, yaw, holes) {
  const W = wreckMat('#737a74', 'car'), P = { surface: 'metal', thickness: 0.001 }, r = rng(2106);
  b.push(pos, [0.6, yaw, -1.4]);
  const T = local(b, (x, y, z) => [0.6 + 0.12 * smooth(invLerp(0.35, 0.8, y)) - 0.25 * smooth(invLerp(-0.9, -1.6, z)) - (y > 1.3 ? 0.08 : 0), clamp(0.8 * smooth(invLerp(-0.5, -1.5, z)) * smooth(invLerp(0.3, 0.8, y))), clamp(mud(y, 0.62) * 1.15)]), o = { ...P, tint: T }, D = { shoot: false, tint: [0, 3, 0] };
  const ZF = -1.28, ZR = 1.16, belt = 0.9;
  // side: one stamped panel per side with arches; doors are separate plates with shut lines
  const arch = (z, R = 0.36) => Array.from({ length: 9 }, (_, i) => [z + Math.cos(PI - i / 8 * PI) * R, 0.3 + Math.sin(i / 8 * PI) * (R - 0.02)]);
  for (const s of [-1, 1]) {
    b.add([side([[-2.0, 0.34], ...arch(ZF), [-0.86, 0.3], [-0.78, 0.3], [-0.78, 0.84], [-2.02, 0.79]], 0.035, { x: s * 0.785, bevel: 0.01 }), side([[0.7, 0.3], ...arch(ZR), [2.02, 0.36], [2.05, 0.84], [0.72, belt]], 0.035, { x: s * 0.785, bevel: 0.01 })], W, o);
    const door = (z0, z1, sl) => [side([[z0 + 0.01, 0.29], [z1 - 0.01, 0.29], [z1 - 0.01 + sl, belt - 0.02], [z0 + 0.01, belt - 0.03]], 0.04, { bevel: 0.012 }), box(0.05, 0.025, z1 - z0 - 0.03, [s * 0.006, 0.6, (z0 + z1) / 2]), box(0.03, 0.03, 0.13, [s * 0.03, 0.78, z1 - 0.17])];
    const frame = (z0, z1, top0, top1) => [pipe([[0, belt - 0.03, z0], [-s * 0.13, 1.33, top0], [-s * 0.13, 1.345, top1], [0, belt - 0.02, z1]], 0.016, { rad: 4, curve: false, seg: 12 })];
    const F = [...door(-0.76, 0.02, 0), ...frame(-0.7, 0.0, -0.24, -0.02)], R = [...door(0.03, 0.7, 0), ...frame(0.04, 0.68, 0.0, 0.52)];
    if (s < 0) b.add(F.map((g) => tf(tf(g, [0, 0, 0.76]), [s * 0.795, 0, -0.76], [0, -58, 1.5])), W, o); else b.add(F.map((g) => tf(g, [s * 0.79, 0, 0])), W, o); b.add(R.map((g) => tf(g, [s * 0.79, 0, 0])), W, o);
    b.add([box(0.07, 0.09, 2.0, [s * 0.75, 0.27, -0.03]), pipe([[s * 0.72, 0.86, -0.82], [s * 0.6, 1.36, -0.2]], 0.024, { rad: 4, seg: 2 }), pipe([[s * 0.76, 0.86, 0.02], [s * 0.63, 1.36, 0.0]], 0.024, { rad: 4, seg: 2 }), pipe([[s * 0.6, 1.36, 0.56], [s * 0.72, 0.88, 1.06]], 0.035, { rad: 4, seg: 2 })], W, o);
    // rolled shoulder, arch lips, gutter, quarter pillar, trim strip, mirror
    b.add([box(0.055, 0.02, 1.2, [s * 0.765, 0.822, -1.4], [-2.4, 0, s * -38]), box(0.055, 0.02, 1.33, [s * 0.765, 0.878, 1.38], [2.6, 0, s * -38]), box(0.03, 0.03, 0.92, [s * 0.635, 1.36, 0.17]), extr([[0.62, 0.9], [1.16, 0.88], [0.72, 1.36], [0.5, 1.36]], 0.03, { holes: [[[0.74, 0.94], [0.98, 0.93], [0.74, 1.2]]] }).applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1).premultiply(new THREE.Matrix4().makeScale(1, 1, -1)).premultiply(new THREE.Matrix4().makeShear(0, 0, -s * 0.26, 0, 0, 0)).premultiply(new THREE.Matrix4().makeTranslation(s * 0.985, 0, 0)))], W, { ...o, shoot: false });
    for (const z of [ZF, ZR]) b.add(pipe(Array.from({ length: 9 }, (_, i) => [s * 0.808, 0.3 + Math.sin(i / 8 * PI) * 0.35, z + Math.cos(i / 8 * PI) * 0.37]), 0.012, { rad: 5 }), W, { ...o, shoot: false });
    b.add([box(0.012, 0.022, 1.12, [s * 0.812, 0.6, -1.43]), box(0.012, 0.022, 1.28, [s * 0.812, 0.6, 1.38])], 'metalBare', { shoot: false, tint: 0.6 }); if (s > 0) b.add([box(0.16, 0.1, 0.04, [0.93, 0.95, -0.62], [0, 14, 8]), box(0.1, 0.02, 0.02, [0.83, 0.92, -0.6])], 'charred', { shoot: false });
    // wheels: steel discs, tyres flat on the ground
    for (const z of [ZF, ZR]) { const y = 0.225, fl = s < 0 && z === ZF ? 16 : 0; b.add([lathe([[0, 0.05], [0.05, 0.07], [0.09, 0.03], [0.135, 0.045], [0.165, 0.07], [0.175, 0.08], [0.17, -0.07], [0, -0.03]], { seg: 20, axis: 'x' })].map((g) => tf(s < 0 ? tf(g, undefined, [0, 180, 0]) : g, [s * 0.7, y, z], [0, fl, 0])), W, { ...P, tint: [0.35, 0.1, 0.4] });
      const t = lathe([[0.16, 0.075], [0.25, 0.085], [0.285, 0.06], [0.285, -0.06], [0.25, -0.085], [0.16, -0.075]], { seg: 24, axis: 'x' }), p = t.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.215) { p.setX(i, p.getX(i) * 1.35); p.setY(i, -0.215); } b.add(tf(smoothN(t, 40), [s * 0.7, y, z], [0, fl, 0]), 'rubber', { thickness: 0.02, tint: 0.9 });
      b.add(lathe([[0.02, 0], [0.34, 0]], { seg: 14, axis: 'x', p: [s * 0.55, 0.32, z] }), W, D); }
  }
  // floor, bulkheads, bonnet (sprung open), boot, roof
  b.add([box(1.5, 0.03, 3.9, [0, 0.3, 0]), box(1.5, 0.55, 0.03, [0, 0.58, -0.8]), box(1.5, 0.5, 0.03, [0, 0.62, 1.02]), box(1.53, 0.03, 0.96, [0, 0.885, 1.52], [2, 0, 0]), box(1.52, 0.42, 0.03, [0, 0.62, 2.03]), tf(box(1.46, 0.025, 1.13, [0, 0, -0.56], undefined, { jit: 0.012 }), [0, 0.87, -0.85], [24, 0, 2]), box(1.56, 0.04, 0.12, [0, 0.86, -0.8]), box(1.53, 0.12, 0.05, [0, 0.76, -2.0]), box(1.5, 0.1, 0.05, [0, 0.42, -2.0]), box(0.52, 0.3, 0.6, [0, 0.55, -1.4], undefined, { jit: 0.05 }), box(0.3, 0.2, 0.2, [0.45, 0.6, -1.2]), cyl(0.12, 0.12, 0.08, { seg: 14, p: [-0.02, 0.76, -1.35] })], W, o);
  const roof = new THREE.BoxGeometry(1.26, 0.035, 0.86, 8, 1, 6); { const p = roof.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, p.getY(i) + 0.035 * (1 - (x / 0.63) ** 2) * (1 - (z / 0.5) ** 4) - 0.1 * Math.exp(-((x - 0.25) ** 2 + (z + 0.12) ** 2) / 0.045)); } } const rg = roof.toNonIndexed(); rg.deleteAttribute('uv'); smoothN(rg, 60); rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(rg.attributes.position.count * 2), 2)); b.add(tf(rg, [0, 1.375, 0.17]), W, o);
  // grille, lamps, bumpers (rear one hanging), exhaust, plates
  for (let i = 0; i < 5; i++) b.add(box(0.72, 0.012, 0.02, [0, 0.5 + i * 0.045, -2.02]), W, { ...P, tint: [0.2, 0.2, 0.1] }); b.add(box(1.45, 0.24, 0.02, [0, 0.59, -1.985]), W, D);
  for (const s of [-1, 1]) { for (const x of [0.46, 0.64]) b.add(lathe([[0.085, 0], [0.085, 0.05], [0.07, 0.05], [0.055, 0.0], [0, -0.02]], { seg: 16, axis: 'z', p: [s * x, 0.59, -2.02], r: [0, 180, 0] }), 'metalBare', { thickness: 0.001, tint: 0.55 }); b.add(box(0.3, 0.12, 0.03, [s * 0.58, 0.7, 2.05]), 'plastic', { tint: [1.8, 0.25, 0.12] }); }
  b.add([box(1.62, 0.1, 0.06, [0, 0.42, -2.12], [0, 0, 1]), tf(box(1.62, 0.1, 0.06, [0.8, 0, 0]), [-0.8, 0.44, 2.13], [0, 3, -9]), box(0.5, 0.11, 0.008, [0.1, 0.45, 2.17], [0, 0, -9])], 'metalBare', { thickness: 0.0015, tint: 0.62 });
  // interior: seats, dash, wheel
  for (const x of [-0.36, 0.36]) b.add([box(0.48, 0.14, 0.5, [x, 0.48, -0.16], undefined, { jit: 0.02 }), box(0.46, 0.56, 0.11, [x, 0.8, 0.13], [-14, 0, 0], { jit: 0.025 })], 'canvas', { thickness: 0.06, tint: [0.3, 0.25, 0.2] });
  b.add([box(1.3, 0.14, 0.44, [0, 0.48, 0.72], undefined, { jit: 0.02 }), box(1.3, 0.52, 0.1, [0, 0.78, 0.96], [-12, 0, 0], { jit: 0.02 })], 'canvas', { thickness: 0.06, tint: [0.28, 0.24, 0.2] }); b.add([box(1.4, 0.2, 0.26, [0, 0.82, -0.66], [8, 0, 0]), lathe([[0.18, 0.012], [0.195, 0], [0.18, -0.012], [0.165, 0], [0.18, 0.012]], { seg: 24, axis: 'z', p: [-0.36, 0.86, -0.42], r: [-28, 0, 0] }), box(0.34, 0.02, 0.015, [-0.36, 0.86, -0.42], [-28, 0, 0])], 'charred', { surface: 'plastic', thickness: 0.004, tint: 0.9 });
  // bullet holes: a cluster stitched along the right side, others on the tail and bonnet
  const hm = (p, rot, s) => holes.add(b.m.clone().multiply(mat4(p, rot, s))); for (let i = 0; i < 46; i++) { const z = clamp(r.gauss() * 0.7 + 0.1, -1.9, 1.95); const y = clamp(0.62 + 0.12 * z + r.gauss() * 0.1, 0.36, 0.85); if (Math.hypot(z - ZF, y - 0.3) < 0.4 || Math.hypot(z - ZR, y - 0.3) < 0.4) continue; hm([0.8125, y, z], [0, 90, r.range(0, 360)], r.range(0.8, 1.6)); }
  for (let i = 0; i < 14; i++) hm([r.range(-0.6, 0.6), r.range(0.5, 0.8), 2.0465], [0, 0, r.range(0, 360)], r.range(0.8, 1.4)); for (let i = 0; i < 8; i++) hm([-0.8125, r.range(0.4, 0.8), r.range(0.08, 0.66)], [0, -90, r.range(0, 360)], r.range(0.8, 1.4));
  b.col([0, 0.48, 0], [0.82, 0.45, 2.1]); b.col([0, 1.1, 0.2], [0.66, 0.3, 0.6]); b.pop();
}
