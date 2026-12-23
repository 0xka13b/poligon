// The fought-over quarter of the range: wrecks, trench, ruin, pillbox, obstacles, smoke. Built from battle-*.js.
import { THREE, rng, Batch, Inst, mat4, chunk, prep, jitter, sandbagGeo, box, tf, lathe, worldMat } from './battle-kit.js';
import { buildTank, buildBtr, buildSedan } from './battle-vehicles.js';
import { buildHouse } from './battle-house.js';
import { buildTrench, buildNest, buildPillbox, hedgehog, tooth, coilGeo, wireRun, stump, fallenTrunk, buildPoles, groundStains, shellGeo, bagWall } from './battle-works.js';
import { buildAir } from './battle-air.js';
import { lodOf } from './struct-lod.js';
import { LAYOUT } from './layout.js';
import { trenchDist } from './heightfield.js';
const TANK = [59, -31.5, 38], BTR = [77.5, -57.5, -118], CAR = [39.5, -10.5, 62], HOUSE = [83.5, -24.5], PILL = [50.5, -73.5, 8];

/** Bullet hole in thin painted sheet: dark centre, bright torn rim. */
function holeMesh(ctx, list) {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); let g = x.createRadialGradient(32, 32, 7, 32, 32, 30); g.addColorStop(0, 'rgba(150,140,130,1)'); g.addColorStop(0.35, 'rgba(120,100,85,.95)'); g.addColorStop(0.6, 'rgba(70,38,22,.6)'); g.addColorStop(1, 'rgba(60,34,20,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); x.fillStyle = '#050505'; x.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 9 + (i * 7 % 5) * 0.7; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.036, 0.036), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.computeBoundingSphere(); m.receiveShadow = true; m.name = 'bf:holes'; ctx.world.root.add(m); lodOf(ctx).add(m, { hide: 25 });
}

export async function buildBattlefield(ctx) {
  const G = ctx.world.groundHeight, r = rng(2024), root = ctx.world.root, all = new Batch(ctx, 'all'), holes = [], side = (x) => (x < 53 ? 0 : x < 72 ? 1 : 2);
  const brick = prep(new THREE.BoxGeometry(0.25, 0.066, 0.12)), clod = (() => { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1, 0.7, 0.85); jitter(g, 0.22, 4); return prep(g); })();
  const bags = new Inst(ctx, 'bags', sandbagGeo(), 'sandbag', { surface: 'sandbag', cells: side, lod: { low: sandbagGeo(9, 5), lowAt: 9, shadow: 55 } }), bricks = new Inst(ctx, 'bricks', brick, worldMat('plaster', { color: '#5c4139', triplanar: true, macro: false }), { lod: { shadow: 25 } }), chunks = new Inst(ctx, 'chunks', chunk(1, 3), 'concreteDirty', { lod: { shadow: 15 } }), clods = new Inst(ctx, 'clods', clod, 'mud', { shadow: false, lod: { hide: 45 } }), coils = new Inst(ctx, 'wire', coilGeo(18), new THREE.MeshStandardMaterial({ color: '#6b625a', roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }), { lod: { low: coilGeo(9, 0), lowAt: 16, shadow: 8 } }), shells = new Inst(ctx, 'cases', shellGeo(), new THREE.MeshStandardMaterial({ color: '#5a4a2c', roughness: 0.6, metalness: 0.7, side: THREE.DoubleSide }), { surface: 'metal', thickness: 0.004, lod: { hide: 25, shadow: 8 } });

  const tank = all; buildTank(ctx, tank, [TANK[0], G(TANK[0], TANK[1]) - 0.06, TANK[1]], TANK[2]);
  const btr = all; buildBtr(ctx, btr, [BTR[0], G(BTR[0], BTR[1]) - 0.02, BTR[1]], BTR[2]);
  const car = all; buildSedan(ctx, car, [CAR[0], G(CAR[0], CAR[1]), CAR[1]], CAR[2], { add: (m) => holes.push(m) }); holeMesh(ctx, holes);

  const h = all, H = buildHouse(ctx, h, ...HOUSE, { bricks, chunks });
  bagWall(ctx, bags, [[HOUSE[0] - 3.9, HOUSE[1] - 3.35], [HOUSE[0] - 2.6, HOUSE[1] - 3.35]], 4, { base: () => H.floor2, seed: 4 }); bagWall(ctx, bags, [[HOUSE[0] - 1.0, HOUSE[1] - 3.35], [HOUSE[0] + 0.3, HOUSE[1] - 3.35]], 5, { base: () => H.floor2, seed: 5 });

  const tr = all; buildTrench(ctx, tr, { bags });

  const w = all; buildPillbox(ctx, w, PILL[0], PILL[1], PILL[2]);
  buildNest(ctx, w, bags, 35.5, -36.5, 4, { seed: 3, shells }); buildNest(ctx, w, bags, 66.5, -79.5, -6, { seed: 6 }); buildNest(ctx, w, bags, 89.5, -62, 12, { seed: 8, shells }); buildNest(ctx, w, bags, 51, -5.5, 10, { seed: 11, rows: 6 });
  for (let i = 0; i < 23; i++) for (const o of [0, 1]) { const x = 41 + i * 2.25 + o * 1.1 + r.range(-0.12, 0.12), z = -105.5 - o * 2.1 + Math.sin(i * 0.4) * 1.2; if (LAYOUT.craters.some(([a, c, R]) => Math.hypot(x - a, z - c) < R * 0.85)) continue; tooth(ctx, w, x, z, r); }
  for (const [x, z, s] of [[44.5, -92.5], [48.2, -94], [52.4, -92.2], [56.5, -94.6], [66, -93.6], [70, -95.8], [81, -94], [85.6, -92.4], [89.5, -94.4], [33.5, -21.5], [31.6, -26.2], [47.6, -19.4], [69, -6.5], [72.5, -8.2], [20.8, -57.5, 0.95], [-21, -58.5, 0.95], [22, -118], [-21.5, -142]]) hedgehog(ctx, w, x, z, r() * 360, s ?? 1);
  wireRun(ctx, w, coils, [38, -88.6], [62, -87.4], 5); wireRun(ctx, w, coils, [64.5, -87.6], [91, -86.2], 6); wireRun(ctx, w, coils, [32.5, -66], [44.5, -69], 7); wireRun(ctx, w, coils, [30.5, -2.5], [30.5, 5], 8);
  for (const [x, z, hh, R] of [[45.5, -24.5, 2.9, 0.22], [50.8, -36, 1.1, 0.25], [64.4, -55.5, 3.6, 0.2], [67.5, -26, 0.8, 0.24], [73, -36.5, 2.5, 0.19], [79, -40.2, 4.1, 0.23], [87.5, -42, 1.4, 0.26], [42.5, -78, 3.3, 0.21], [60, -83.5, 1.7, 0.2], [82, -78, 3.8, 0.22], [91.5, -76, 1.0, 0.25], [37, -52.5, 2.2, 0.18], [62.5, -13.5, 2.0, 0.2], [73.5, -101, 2.6, 0.2], [55, -98.5, 1.3, 0.23], [33.5, -83, 4.4, 0.2]]) if (trenchDist(x, z) > 2.6) stump(ctx, w, x, z, r, { h: hh, R });
  for (const [x, z, a, L] of [[48.2, -23.4, 70, 5.2], [81.6, -43.5, 20, 6.4], [44.4, -80.5, 115, 5], [84.6, -80.6, 48, 6.6], [36, -86, 160, 6]]) fallenTrunk(ctx, w, x, z, a, L, r);
  buildPoles(ctx, w, [[33, -14.5, 3, 2], [51.5, -13, -7, 4], [70.5, -12.2, 4, -9, 3.4], [92.4, -15.5, 9, 3], [92.8, -40, -4, -6], [93.2, -66, 12, 5]]);
  // tyres half sunk in the mud, plank and board litter
  const tyre = () => lathe([[0.2, 0.09], [0.3, 0.11], [0.345, 0.07], [0.345, -0.07], [0.3, -0.11], [0.2, -0.09], [0.21, 0], [0.2, 0.09]], { seg: 22 }); for (const [x, z, a, b2] of [[43.2, -13.4, 4, 3], [44, -12.8, 12, 0], [31.8, -8, 80, 10], [62, -40, 7, 9], [71, -29.6, 84, 0], [26.5, -52, 5, 0]]) { w.add(tyre().map?.((q) => q) ?? tf(tyre(), [x, G(x, z) + (a > 45 ? 0.27 : 0.08), z], [a, r() * 360, b2]), 'rubber', { thickness: 0.03, tint: 0.85 }); }
  for (let i = 0; i < 60; i++) { const c = r.pick([[83.5, -24.5, 9], [59, -31, 7], [50, -72, 6], [77, -57, 7], [40, -11, 5], [66, -44, 6]]), x = c[0] + r.gauss() * c[2] * 0.6, z = c[1] + r.gauss() * c[2] * 0.6; if (trenchDist(x, z) < 1.6 || (Math.abs(x - HOUSE[0]) < 5.4 && Math.abs(z - HOUSE[1]) < 4.4)) continue; w.add(box(r.range(0.4, 1.7), 0.025, r.range(0.08, 0.2), [x, G(x, z) + 0.03, z], [r.range(-5, 5), r() * 360, r.range(-5, 5)], { jit: 0.01, seed: i }), i % 3 ? 'timber' : 'charred', { tint: r.range(0.55, 1) }); }
  all.build();

  // clods thrown out of the craters, chunks round the pillbox and the teeth
  for (const [x, z, R] of LAYOUT.craters) for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = R * (0.75 + 1.3 * r() ** 1.6), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (trenchDist(X, Z) < 1.4) continue; const s = r.range(0.03, 0.16) * (1.25 - d / R / 2.6); clods.add(mat4([X, G(X, Z) + s * 0.25, Z], [r() * 360, r() * 360, r() * 360], [s, s * r.range(0.6, 1), s * r.range(0.8, 1.3)]), r.range(0.6, 1.05)); }
  for (let i = 0; i < 90; i++) { const x = i < 40 ? PILL[0] + r.gauss() * 2.8 : r.range(41, 92), z = i < 40 ? PILL[1] + r.gauss() * 2.6 : -106.5 + r.gauss() * 1.6, s = r.range(0.04, 0.2); if (i < 40 && Math.hypot(x - PILL[0], z - PILL[1]) < 2.2) continue; chunks.add(mat4([x, G(x, z) + s * 0.3, z], [r() * 360, r() * 360, r() * 360], s), r.range(0.7, 1)); }
  for (const I of [bags, bricks, chunks, clods, coils, shells]) I.build();

  const st = LAYOUT.craters.map(([x, z, R]) => [x, z, R * 1.9, 0]); st.push([TANK[0], TANK[1], 6.2, 1], [BTR[0], BTR[1], 6.6, 1], [CAR[0] - 0.8, CAR[1] - 0.6, 3.0, 1], [HOUSE[0] - 7, HOUSE[1] - 1, 4.5, 2], [HOUSE[0] - 1, HOUSE[1] + 6.4, 4.2, 2], [35.8, -35, 3.4, 2], [66.5, -77.6, 3.4, 2], [89.5, -60, 3.4, 2], [33.6, -19.6, 3.6, 2], [86.6, -74.4, 3.8, 2], [50.5, -69, 3.6, 2]); groundStains(ctx, st);

  // smoke sources and the fire sit on the wrecks
  const at = (x, y, z, [px, pz, yaw]) => { const a = yaw * Math.PI / 180; return [px + x * Math.cos(a) + z * Math.sin(a), G(px, pz) + y, pz - x * Math.sin(a) + z * Math.cos(a)]; };
  buildAir(ctx, { fire: at(0.35, 1.9, 2.0, BTR), sources: [{ p: at(0.3, 2.1, 1.8, BTR), h: 34, w: 1.7, dark: 1, n: 46 }, { p: at(0, 1.5, 2.3, TANK), h: 20, w: 0.9, dark: 0.55, n: 34 }, { p: [HOUSE[0] + 3, H.y0 + 1.2, HOUSE[1] + 1.6], h: 13, w: 0.8, dark: 0.15, n: 24 }], crows: [66, 0, -52] }); void root;
}
