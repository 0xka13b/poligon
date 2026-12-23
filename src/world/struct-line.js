// The covered firing point: 32 x 7 m, eight lanes, open downrange.
import * as THREE from 'three';
import { box, cyl, lathe, ext, sheet, surf, rod, join, xf, R, SINE } from './struct-kit.js';
import * as P from './struct-props.js';
import { LAYOUT } from './layout.js';
import { rng, fbm2 } from '../core/math.js';
const { PAINT } = P, F = LAYOUT.firingLine;
export const SLAB_Y = 0.018, roofY = (z) => 3.12 - 0.05 * z; // underside of the sheeting
export const LAMPS = [];
const ibeam = (h, w, t = 0.012, tw = 0.009) => [[-w / 2, 0], [w / 2, 0], [w / 2, t], [tw / 2, t + 0.004], [tw / 2, h - t - 0.004], [w / 2, h - t], [w / 2, h], [-w / 2, h], [-w / 2, h - t], [-tw / 2, h - t - 0.004], [-tw / 2, t + 0.004], [-w / 2, t]];

export function buildLine(p, bags, A) {
  /* slab: cast bays with open joints */
  const X = [-16.3, -14.4, -10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8, 14.4, 16.3], z0 = -0.75, z1 = 7.35;
  for (let i = 0; i < X.length - 1; i++) for (const [a, b] of [[z0, 3.2], [3.2, z1]]) p.tint('#c4bfb2').vary(0.07).box('concreteDirty', X[i + 1] - X[i] - 0.014, 0.3, b - a - 0.014, (X[i] + X[i + 1]) / 2, SLAB_Y - 0.15 + (R() - 0.5) * 0.003, (a + b) / 2, 0.008);
  p.tint('#2a261f').box('concreteDirty', 32.5, 0.1, z1 - z0 - 0.1, 0, SLAB_Y - 0.064, (z0 + z1) / 2); p.collide(32.5, 0.3, z1 - z0, 0, SLAB_Y - 0.15, (z0 + z1) / 2); // boots stand on the slab, not in it
  p.contact(34.6, 10.2, 0, 3.3, 1, 0.01); p.collide(32.6, 2 * SLAB_Y, z1 - z0, 0, 0, (z0 + z1) / 2, { surface: 'concrete' }); // feet stand on the slab, not in it
  for (let i = 0; i < 4; i++) p.label('stencil', A.line, 8.0, 0.09, -12 + i * 8, SLAB_Y + 0.003, -0.32, [-90, 0, 0]);
  for (const x of [-7.2, 0, 7.2]) p.label('stencil', A.lineText, 1.5, 0.19, x, SLAB_Y + 0.003, -0.52, [-90, 0, 0]);
  F.lanes.forEach((x, i) => p.label('stencil', A.floor[i], 0.62, 0.73, x - 1.18, SLAB_Y + 0.003, 2.55, [-90, 0, 0]));
  for (let i = 0; i < 15; i++) { const s = 0.7 + R() * 1.7; p.label('stencil', A.splash, s, s, -15 + R() * 30, SLAB_Y + 0.002, 0.3 + R() * 6, [-90, 0, R() * 360]); }

  /* frame */
  const st = p.tint('#a29c93'), posts = [-16.05, -10.8, -3.6, 3.6, 10.8, 16.05];
  for (const x of posts) for (const z of [0, 6.9]) {
    const h = roofY(z) - 0.29; st.vary(0.08).box('metalPainted', 0.12, h, 0.12, x, h / 2 + 0.02, z, 0.009); st.box('metalPainted', 0.26, 0.014, 0.26, x, SLAB_Y + 0.007, z, 0.003);
    for (const a of [-1, 1]) { for (const b of [-1, 1]) { p.cyl('metalBare', 0.013, 0.014, x + a * 0.1, SLAB_Y + 0.021, z + b * 0.1, { seg: 6 }); p.cyl('rust', 0.007, 0.03, x + a * 0.1, SLAB_Y + 0.034, z + b * 0.1, { seg: 6 }); } st.geo('metalPainted', ext([[0, 0], [0.065, 0], [0, 0.11]], 0.008), x + a * 0.06, SLAB_Y + 0.014, z, 0, a > 0 ? 0 : 180); st.box('metalPainted', 0.26, 0.012, 0.16, x, h + 0.02, z, 0.002); }
    for (const r of [0, 90, 180, 270]) { const s = Math.sin(r * Math.PI / 180), c = Math.cos(r * Math.PI / 180); p.label('stencil', A.haz, 0.12, 0.42, x + s * 0.0612, 0.3, z + c * 0.0612, [0, r, 0]); }
    p.collide(0.14, 3, 0.14, x, 1.5, z); p.contact(0.5, 0.5, x, z, 1, SLAB_Y + 0.003);
  }
  // front and rear header beams, knee braces, rafters
  for (const z of [0, 6.9]) { st.geo('metalPainted', ext(ibeam(0.2, 0.1), 32.3, { b: 0 }), 0, roofY(z) - 0.27, z, 0, 90); for (const x of posts) for (const s of [-1, 1]) if (Math.abs(x + s * 0.5) < 16.05) st.rod('metalPainted', [x + s * 0.03, roofY(z) - 0.78, z], [x + s * 0.5, roofY(z) - 0.27, z], 0.021, 8); }
  const roof = p.sub(0, roofY(0), 0, 0, 2.862, 0), rs = roof.tint('#a29c93'); // tilted frame: y=0 is the sheet underside
  for (const x of [-16.05, -14.4, -10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8, 14.4, 16.05]) rs.vary(0.06).geo('metalPainted', ext([[-0.028, 0], [0.028, 0], [0.028, 0.008], [0.004, 0.008], [0.004, 0.092], [0.028, 0.092], [0.028, 0.1], [-0.028, 0.1], [-0.028, 0.092], [-0.004, 0.092], [-0.004, 0.008], [-0.028, 0.008]], 8.1), x, -0.164, 3.15);
  for (let i = 0; i < 9; i++) p.sub(0, roofY(0), 0, 0, 2.862, 0).tint('#8d8270').vary(0.1).box('timber', 32.8, 0.06, 0.055, 0, -0.032, -0.86 + i * 1.02, 0.004);
  /* sheeting: opaque sheets with one translucent panel over each lane */
  const cols = [[-15.65, 1.35, 0], [15.65, 1.35, 0], [-14.7, 0.75, 0], [14.7, 0.75, 0]]; for (const x of F.lanes) cols.push([x - 1.15, 1.42, 0], [x, 1.1, 1], [x + 1.15, 1.42, 0]);
  cols.sort((a, b) => a[0] - b[0]); let n = 0;
  for (const [x, w, tr] of cols) { const lift = tr ? 0.006 : (n++ % 2) * 0.004, len = 8.36 + (R() - 0.5) * 0.03, q = tr ? roof.tint(new THREE.Color(1, 1, 1)).vary(0.12) : roof.tint(new THREE.Color().setHSL(0.09, 0.08 + R() * 0.12, 0.5).multiplyScalar(1.6)).vary(0.14); q.geo(tr ? 'translucent' : 'corrugated', sheet(w, len, 0.08, 0.018), x, lift, 3.12, 0, (R() - 0.5) * 0.12, 0); }
  // drip flashing along the front edge
  roof.tint('#8c8f7c').geo('metalPainted', ext([[-0.012, -0.075], [0, -0.075], [0, 0], [0.09, 0], [0.09, 0.004], [-0.004, 0.004]], 32.9), 0, -0.004, -1.035, 0, -90);

  /* end walls: block plinth, girts, vertical sheets */
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) p.vary(0.1).box('concreteDirty', 0.2, 0.42, 2.26, s * 16.18, 0.2, 1.23 + k * 2.28, 0.012); p.collide(0.3, 3, 6.9, s * 16.2, 1.5, 3.5);
    for (const y of [0.55, 1.65, 2.6]) st.box('metalPainted', 0.05, 0.05, 6.8, s * 16.12, y, 3.45, 0.004);
    for (let k = 0; k < 6; k++) { const z = 0.62 + k * 1.14, h = roofY(z) - 0.42 - 0.04, g = sheet(1.18, h, 0.08, 0.018); p.tint(new THREE.Color().setHSL(0.09, 0.1, 0.5).multiplyScalar(1.55)).vary(0.14).geo('corrugated', xf(g, [0, 0, 0], [90, 0, 0]), s * (16.16 + (k % 2) * 0.004), 0.42 + h / 2, z, 0, 90 * s); }
  }
  /* rear: two boarded bays; the middle stays open to the base */
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x = s * (4.27 + k * 1.22); if (k === 2 && s > 0) continue; p.tint('#a9a294').vary(0.12).box('plywood', 1.2, 2.1, 0.018, x, 1.12, 6.93, 0.002); if (!k) { p.collide(7.3, 2.2, 0.2, s * 7.25, 1.1, 6.93); for (const y of [0.35, 1.9]) p.box('timber', 7.0, 0.09, 0.04, s * 7.22, y, 6.965, 0.004); } }
  p.tint('#a9a294').box('plywood', 1.2, 2.1, 0.018, 6.71, 1.12, 6.93, 0.002);

  /* lane dividers: waist-high, none at x=0 so the central lanes stay open */
  for (const x of [-14.4, -10.8, -7.2, -3.6, 3.6, 7.2, 10.8, 14.4]) {
    const q = p.sub(x, SLAB_Y, 0.95), f = q.tint('#a29c93'); q.tint(['#7d8468', '#8a8b72'][Math.abs(Math.round(x / 3.6)) % 2]).vary(0.1).box('plywood', 0.018, 0.78, 1.5, 0, 0.55, 0, 0.002);
    for (const z of [-0.77, 0.77]) { f.box('metalPainted', 0.04, 1.0, 0.04, 0, 0.5, z, 0.004); f.box('metalPainted', 0.42, 0.02, 0.05, 0, 0.012, z, 0.003); } f.box('metalPainted', 0.044, 0.04, 1.58, 0, 0.98, 0, 0.005); f.box('metalPainted', 0.03, 0.03, 1.5, 0, 0.14, 0, 0.003); q.collide(0.12, 1.0, 1.6); q.contact(0.3, 1.8, 0, 0, 1, 0.003);
    const li = F.lanes.findIndex((l) => l > x); if (li > 0) { p.label('sign', A.lane[li - 1], 0.26, 0.26, x - 0.0105, 0.78, 1.42, [0, -90, 0]); } if (li >= 0) p.label('sign', A.lane[li], 0.26, 0.26, x + 0.0105, 0.78, 1.42, [0, 90, 0]);
  }
  /* lanes */
  F.lanes.forEach((x, i) => {
    const q = p.sub(x, SLAB_Y, F.benchZ); P.bench(q, bags, A, i);
    p.tint('#a8a8a0').vary(0.1).box('rubber', 1.7, 0.012, 0.95, x + (R() - 0.5) * 0.06, SLAB_Y + 0.006, 1.62, 0.004, [0, (R() - 0.5) * 2, 0]);
    p.label('sign', A.lane[i], 0.3, 0.3, x, roofY(0) - 0.17, 0.137); p.label('sign', A.lane[i], 0.3, 0.3, x, roofY(0) - 0.17, -0.056, [0, 180, 0]); // on the header, both faces
    const lz = 1.72, ly = roofY(lz) - 0.164; P.cagedLamp(p.sub(x, ly, lz)); LAMPS.push(new THREE.Vector3(x, ly - 0.12, lz)); p.cyl('gunmetal', 0.008, 0.14, x, ly + 0.07, lz, { seg: 8 });
  });
  p.rod('gunmetal', [-15.9, roofY(1.72) - 0.15, 1.72], [15.9, roofY(1.72) - 0.15, 1.72], 0.011, 8); p.rod('gunmetal', [-15.9, roofY(0.12) - 0.12, 0.12], [15.9, roofY(0.12) - 0.12, 0.12], 0.011, 8); for (const x of posts.slice(1, 5)) p.tint(PAINT.grey).box('paint', 0.12, 0.12, 0.07, x + 0.25, roofY(0.12) - 0.12, 0.11, 0.008);

  /* dressing, lane by lane. Lane 4 (-3.6..0) is the player's: only things on its bench */
  const on = (lane, dx, dz, ry = 0) => p.sub(F.lanes[lane] + dx, SLAB_Y + 0.803, F.benchZ + dz, ry), fl = (x, z, ry = 0) => p.sub(x, SLAB_Y, z, ry);
  P.ammoCan(on(3, -0.6, 0.02, 12), A, { open: true }); P.earMuffs(p.sub(-3.53, 0.9, 1.35, 90)); P.spottingScope(on(4, 0.56, 0.05, 8)); P.ammoCan(on(4, 0.6, -0.27, 82), A);
  P.ammoCrate(on(2, 0.45, 0.05, -6), A, { v: 0, open: true }); P.ammoCan(on(5, -0.55, 0.1, -14), A); P.ammoCan(on(6, 0.56, 0.02, 4), A, { open: true }); P.spottingScope(on(1, -0.55, 0.05, -5)); P.ammoCrate(on(7, 0.4, 0, 9), A, { v: 1 });
  // clipboard with the score sheet
  const cb = on(4, -0.33, 0.17, 14); cb.tint('#8a6a45').box('plywood', 0.235, 0.004, 0.33, 0, 0.004, 0, 0.0012); cb.label('sign', A.sheet, 0.205, 0.287, 0, 0.0075, 0.012, [-90, 0, 0]); cb.box('metalBare', 0.1, 0.012, 0.03, 0, 0.012, -0.148, 0.003); cb.tint('#2b3f7a').cyl('paint', 0.004, 0.14, 0.07, 0.013, 0.06, { rot: [90, 24, 0], seg: 8 });
  // loose rounds on the player's bench
  for (let k = 0; k < 9; k++) on(3, -0.33 + (k % 5) * 0.022 + R() * 0.006, 0.18 + Math.floor(k / 5) * 0.03).geo('brass', lathe([[0, 0], [0, 0.0048], [0.0365, 0.0045], [0.04, 0.0032], [0.0447, 0.0032], [0.0447, 0.0028], [0.053, 0.0018], [0.0574, 0]], 10));
  for (const [x, i] of [[-10.8, 0], [-7.2, 1], [3.6, 2], [7.2, 0], [10.8, 1]]) P.earMuffs(p.sub(x + 0.07, 0.9, 1.3 + i * 0.1, 90), ['#8d2f1c', '#3d4434', '#26272a'][i]);
  P.bucket(fl(3.05, 1.7)); P.bucket(fl(-7.75, 2.0)); P.bucket(fl(10.2, 1.9)); // brass buckets, filled below
  for (const [x, z] of [[3.05, 1.7], [-7.75, 2.0], [10.2, 1.9]]) for (let k = 0; k < 46; k++) { const a = R() * 6.28, r = Math.sqrt(R()) * 0.105; p.cyl(k % 4 ? 'brass' : 'metalBare', 0.0048, 0.043, x + Math.cos(a) * r, SLAB_Y + 0.17 + R() * 0.03 + (0.1 - r) * 0.2, z + Math.sin(a) * r, { rot: [R() * 180, R() * 180, 70 + R() * 40], seg: 7 }); }
  // stores along the boarded bays
  const stack = (x, z, ry, k) => { for (let i = 0; i < k; i++) P.ammoCrate(p.sub(x + (R() - 0.5) * 0.04, SLAB_Y + i * 0.176, z + (R() - 0.5) * 0.03, ry + (R() - 0.5) * 7), A, { v: i + k }); p.collide(0.52, 0.176 * k, 0.4, x, 0.09 * k, z); p.contact(0.9, 0.75, x, z, 1, SLAB_Y + 0.003); };
  stack(-4.6, 6.55, 180, 4); stack(-5.2, 6.52, 180, 3); stack(-5.82, 6.55, 180, 5); stack(9.4, 6.5, 180, 3); stack(10.0, 6.5, 180, 2); stack(-13.9, 6.4, 170, 4);
  P.transitCase(fl(-7.6, 6.42, 180), A, 1.2, 0.62, 0.62, 0); P.transitCase(fl(-9.5, 6.4, 176), A, 1.35, 0.78, 0.7, 1, '#7f866a'); P.transitCase(p.sub(-9.42, SLAB_Y + 0.78, 6.42, 183), A, 0.8, 0.42, 0.5, 2);
  P.reel(fl(13.6, 5.7, 70), 0.42, 0.42); p.collide(0.8, 0.84, 0.8, 13.6, 0.42, 5.7); p.contact(1.2, 1.2, 13.6, 5.7, 1, SLAB_Y + 0.003); P.reel(fl(14.7, 6.3, 20), 0.28, 0.3); p.collide(0.5, 0.56, 0.5, 14.7, 0.28, 6.3);
  P.fieldChair(fl(-6.6, 4.9, 150)); P.fieldChair(fl(5.2, 5.2, 200)); P.fieldChair(fl(-12.2, 4.4, 160)); P.jerrycan(fl(12.2, 6.5, 172)); P.jerrycan(fl(12.62, 6.48, 186), PAINT.dark);
  // long bench along the boarded wall
  for (const x of [6.9, -12.0]) { for (const z of [-0.09, 0.09]) p.tint('#9b8b6d').vary(0.1).box('timber', 1.9, 0.04, 0.16, x, 0.47, 6.42 + z, 0.005); for (const s of [-0.75, 0.75]) p.tint('#7d8461').box('timber', 0.05, 0.44, 0.32, x + s, 0.23, 6.42, 0.005); p.collide(1.9, 0.5, 0.36, x, 0.25, 6.42); }
  // boards on the rear wall, facing the shooters
  p.label('sign', A.rules, 1.2, 1.6, 5.35, 1.4, 6.915, [0, 180, 0]); p.label('sign', A.map, 0.8, 1.08, 7.05, 1.5, 6.915, [0, 180, 0]); p.label('sign', A.board, 1.1, 0.79, 8.5, 1.55, 6.915, [0, 180, 0]); p.label('sign', A.rules, 1.2, 1.6, -7.2, 1.42, 6.99, [0, 0, 0]);
  fireBoard(p.sub(-10.0, 0, 6.985), A); 
  // hanging clipboard + phone box on the front post by the player
  const pb = p.sub(3.6, 1.42, 0.062); pb.tint(PAINT.dark).box('paint', 0.17, 0.24, 0.075, 0, 0, 0.04, 0.008); pb.tint('#141412').box('rubber', 0.045, 0.2, 0.04, -0.03, 0.0, 0.1, 0.012); pb.pipe('rubber', [[-0.03, -0.1, 0.1], [-0.05, -0.24, 0.08], [0.03, -0.3, 0.05], [0.06, -0.1, 0.04]], 0.004, { curved: true, seg: 20 });
  const ex = p.sub(-3.6, 0.72, 0.13); ex.tint('#8f2418').geo('paint', lathe([[-0.24, 0], [-0.24, 0.05], [-0.22, 0.057], [0.13, 0.057], [0.18, 0.035], [0.2, 0.02], [0.2, 0]], 18)); ex.cyl('gunmetal', 0.018, 0.06, 0, 0.22, 0, { seg: 10 }); ex.box('gunmetal', 0.02, 0.014, 0.12, 0, 0.26, 0.03, 0.003); ex.pipe('rubber', [[0, 0.22, 0.02], [0.06, 0.18, 0.05], [0.075, 0.0, 0.03], [0.07, -0.14, 0.01]], 0.009, { curved: true, seg: 16 });
}
/** The classic red fire board: shovel, hook, axe, cone bucket */
export function fireBoard(p, A) {
  p.tint('#8f2a1a').box('plywood', 1.3, 1.1, 0.03, 0, 1.25, 0.02, 0.004); p.label('sign', A.fire, 1.0, 0.26, 0, 1.94, 0.02); const q = p.sub(0, 0, 0.06);
  q.tint('#8b8271').cyl('timber', 0.017, 0.95, -0.45, 1.28, 0.01, { seg: 8 }); q.tint('#8f2a1a').geo('paint', surf((u, v) => [(u - 0.5) * 0.22 * (1 - v * v * 0.5), 0.82 - v * 0.27, 0.01 + 0.03 * Math.cos((u - 0.5) * 2.6)], 6, 5, 0.2, 0.3), -0.45, 0.02, 0);
  q.tint('#8b8271').cyl('timber', 0.014, 0.6, 0.02, 1.2, 0.01, { seg: 8 }); q.tint('#8f2a1a').geo('paint', ext([[0, -0.05], [0.1, -0.09], [0.12, 0.05], [0, 0.03]], 0.02, { b: 0.004 }), 0.01, 1.47, 0.01); q.rod('rust', [-0.22, 0.85, 0.01], [-0.22, 1.68, 0.01], 0.01, 8); q.pipe('rust', [[-0.22, 1.66, 0.01], [-0.17, 1.72, 0.01], [-0.13, 1.64, 0.01]], 0.009, { curved: true, seg: 8 });
  q.tint('#a02c1a').geo('paint', lathe([[0, 0.0], [0.3, 0.14], [0.31, 0.146], [0.31, 0.14], [0.02, 0]], 20), 0.42, 1.06, 0.09); q.pipe('metalBare', [[0.29, 1.36, 0.09], [0.35, 1.5, 0.06], [0.42, 1.55, 0.03], [0.49, 1.5, 0.06], [0.55, 1.36, 0.09]], 0.003, { curved: true, seg: 14 });
}

/** Armoury: work table with a rifle rack and sign. Local +Z faces the visitor. */
export function buildArmoury(p, A) {
  const w = 3.0, h = 0.9, d = 0.72, q = p.sub(0, SLAB_Y, 0), wood = q.tint('#a3957b'), st = q.tint('#a29c93');
  for (let k = 0; k < 4; k++) wood.vary(0.12).box('timber', w, 0.045, d / 4 - 0.004, 0, h - 0.0225, -d / 2 + d / 4 * (k + 0.5), 0.005); for (const x of [-1.38, 0, 1.38]) for (const z of [-0.28, 0.28]) st.box('metalPainted', 0.05, h - 0.045, 0.05, x, (h - 0.045) / 2, z, 0.005); for (const z of [-0.28, 0.28]) { st.box('metalPainted', w - 0.24, 0.04, 0.04, 0, h - 0.066, z, 0.004); } wood.box('timber', w - 0.2, 0.025, 0.5, 0, 0.24, 0, 0.004);
  q.collide(w, 1.0, d); q.contact(w + 0.3, d + 0.4, 0, 0, 1, 0.003); q.collide(w + 0.1, 2.2, 0.3, 0, 1.1, -0.62);
  /* rack */
  const r = q.sub(0, 0, -0.62), fr = r.tint('#8b8f74'); for (const x of [-1.5, 1.5]) fr.box('metalPainted', 0.06, 2.62, 0.06, x, 1.31, 0, 0.006); fr.box('metalPainted', 2.94, 0.05, 0.05, 0, 2.24, 0, 0.005); r.tint('#6d7058').box('plywood', 2.94, 1.42, 0.018, 0, 1.52, -0.02, 0.002);
  r.tint('#8f7f62').box('timber', 2.92, 0.05, 0.2, 0, 0.86, 0.11, 0.006); r.tint('#8f7f62').box('timber', 2.92, 0.07, 0.03, 0, 0.925, 0.205, 0.006); r.tint('#8f7f62').box('timber', 2.92, 0.035, 0.09, 0, 1.47, 0.04, 0.005);
  const GUNS = [P.rifleAR, P.rifleAK, P.rifleBolt, P.shotgun, P.rifleAR, (x) => P.rifleAK(x, '#33322d'), P.shotgun, P.rifleAK, P.rifleBolt];
  GUNS.forEach((g, i) => { const x = -1.28 + i * 0.32; for (const s of [-0.05, 0.05]) r.tint('#8f7f62').box('timber', 0.022, 0.03, 0.09, x + s, 1.475, 0.125, 0.004); g(r.sub(x, 0.886, 0.125, 0, -4.5, 0).sub(0, 0, 0, 90 + (R() - 0.5) * 9)); });
  r.label('sign', A.arm, 2.2, 0.46, 0, 2.44, 0.034); r.tint('#444').box('metalPainted', 2.24, 0.5, 0.012, 0, 2.44, 0.026, 0.002); r.label('sign', A.arm, 2.2, 0.46, 0, 2.44, 0.019, [0, 180, 0]);
  for (const x of [-1.24, 1.24]) { const y = 2.2, z = 0.69; r.pipe('gunmetal', [[x, 2.24, 0.02], [x, 2.32, 0.3], [x, 2.3, z], [x, y + 0.02, z]], 0.009, { curved: true, seg: 14 }); r.tint(PAINT.olive).geo('paint', lathe([[-0.075, 0.155], [-0.07, 0.158], [-0.02, 0.07], [0.02, 0.045], [0.04, 0.02], [0.04, 0], [0.018, 0.04], [-0.022, 0.065], [-0.075, 0.155]], 24), x, y, z); r.geo('lamp', lathe([[-0.075, 0], [-0.07, 0.022], [-0.045, 0.034], [-0.01, 0.018]], 14), x, y, z); }
  /* on the table */
  const t = q.sub(0, h, 0); t.tint('#767a62').box('rubber', 1.15, 0.006, 0.5, -0.15, 0.004, 0.03, 0.002); P.pistol(t.sub(-0.45, 0.008, 0.08, 24)); P.pistol(t.sub(-0.12, 0.008, -0.02, 168)); P.pistol(t.sub(0.2, 0.008, 0.1, 15));
  for (let i = 0; i < 4; i++) t.sub(0.62 + i * 0.045, 0, 0.12, 90 + (R() - 0.5) * 9).tint(i % 2 ? '#3a3c33' : '#777').geo('gunmetal', ext([[-0.03, 0], [0.03, 0], [0.03, 0.08], [0.012, 0.18, 0.004], [-0.048, 0.165, 0.004], [-0.03, 0.08]], 0.024, { b: 0.003 }), 0, 0.012, 0, 90, 0, 0);
  P.ammoCan(t.sub(1.12, 0, -0.08, 8), A, { open: true }); P.ammoCan(t.sub(1.32, 0, -0.02, -3), A); P.ammoCrate(t.sub(-1.12, 0, -0.06, 5), A, { v: 0, open: true });
  t.tint('#6e2c1c').cyl('paint', 0.035, 0.12, 0.98, 0.06, 0.2, { ch: 0.006 }); t.tint('#9a8f77').geo('canvas', surf((u, v) => [(u - 0.5) * 0.34, 0.012 + 0.012 * fbm2(u * 6, v * 6, 3, 2) + 0.006, (v - 0.5) * 0.24], 14, 10, 0.34, 0.24), 0.42, 0.004, 0.2, 0, 20, 0); t.rod('metalBare', [-0.75, 0.012, 0.26], [0.05, 0.012, 0.29], 0.0032, 6); t.tint('#8d2f1c').cyl('paint', 0.012, 0.1, -0.8, 0.013, 0.258, { rot: [0, 0, 90], ch: 0.003 });
  for (const [x, v] of [[-0.95, 1], [-0.4, 2], [0.3, 0]]) P.ammoCrate(q.sub(x, 0.253, 0, (R() - 0.5) * 8), A, { v }); for (const x of [0.75, 0.96, 1.17]) P.ammoCan(q.sub(x, 0.253, 0.02), A);
}

/** Spent cases: instanced per calibre, denser to the right of every bench and swept against the dividers. */
export function buildBrass(ctx, parent, mats) {
  const r = rng(99), kinds = [
    { n: 210, l: 0.0447, r: 0.0048, m: mats.brass, c: '#c49a4a', g: [[0, 0], [0, 0.0044], [0.0004, 0.0048], [0.0012, 0.0048], [0.0016, 0.0041], [0.0028, 0.0041], [0.0034, 0.0047], [0.0365, 0.0045], [0.0395, 0.0032], [0.0447, 0.0032], [0.0447, 0.0028], [0.03, 0.0028], [0.03, 0]] },
    { n: 130, l: 0.0387, r: 0.0056, m: mats.brass, c: '#6c6a4c', g: [[0, 0], [0, 0.005], [0.0004, 0.0056], [0.0014, 0.0056], [0.0018, 0.0048], [0.0032, 0.0048], [0.0038, 0.0055], [0.0305, 0.005], [0.0335, 0.0043], [0.0387, 0.0043], [0.0387, 0.0039], [0.024, 0.0039], [0.024, 0]] },
    { n: 150, l: 0.0191, r: 0.005, m: mats.brass, c: '#b8873a', g: [[0, 0], [0, 0.0046], [0.0004, 0.005], [0.0012, 0.005], [0.0016, 0.0043], [0.0026, 0.0043], [0.0032, 0.0049], [0.0191, 0.0048], [0.0191, 0.0044], [0.007, 0.0044], [0.007, 0]] },
    { n: 46, l: 0.062, r: 0.0108, m: mats.hull, c: '#ffffff', hull: 1, g: [[0, 0], [0, 0.0105], [0.0014, 0.0112], [0.002, 0.0103], [0.018, 0.0103], [0.0182, 0.0101], [0.06, 0.0101], [0.062, 0.0104], [0.062, 0.0095], [0.02, 0.0095], [0.02, 0]] },
  ], out = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  for (const k of kinds) {
    const g = lathe(k.g, 9), n = g.attributes.position.count, col = new Float32Array(n * 3).fill(1); if (k.hull) for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i); c.set(y < 0.0181 ? '#c49a4a' : '#8e1d14'); col.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.translate(0, -k.l / 2, 0);
    const im = new THREE.InstancedMesh(g, k.m, k.n);
    for (let i = 0; i < k.n; i++) {
      const lane = F.lanes[Math.floor(r() * 8)], far = r() < 0.16; let x = far ? -15.5 + r() * 31 : lane + 0.75 + r.gauss() * 0.62, z = far ? 0.2 + r() * 5.5 : 1.55 + r.gauss() * 0.75; const w = Math.round(x / 3.6) * 3.6; if (w && Math.abs(x - w) < 0.05 && z < 1.8) x = w + (x < w ? -0.03 : 0.03); z = Math.max(-0.6, z);
      const mat = Math.abs(x - lane) < 0.82 && z > 1.17 && z < 2.07; e.set((r() - 0.5) * 0.04, r() * 6.28, Math.PI / 2, 'YXZ'); M.compose(v.set(x, SLAB_Y + k.r + (mat ? 0.012 : 0), z), q.setFromEuler(e), s); im.setMatrixAt(i, M); im.setColorAt(i, c.set(k.c).multiplyScalar(0.9 + r() * 0.8));
    }
    im.castShadow = false; im.receiveShadow = true; im.name = 'line:brass'; im.computeBoundingSphere(); parent.add(im); out.push(im);
  } return out;
}
