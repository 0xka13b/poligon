// node tools/test-ballistics.mjs : solver against reference figures, then the live simulation in a small world made of the real createWorld.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeStats } from '../src/data/weapons.js';
import { solveZero, trajectory } from '../src/ballistics/solver.js';
import { penetrationDepth } from '../src/ballistics/terminal.js';
import { createBallistics } from '../src/ballistics/ballistics.js';
import { createWorld } from '../src/world/world.js';
import { createBus } from '../src/core/bus.js';

const load = (id, ammo, extra) => computeStats(id, { ammo, muzzle: 'none', ...extra }); let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} +-${tol}`);
const ideal = (mass, bc, mv, drag) => ({ mv, ammo: { mass, bc, drag } });

const YD = 0.9144, FPS = 0.3048, IN = 0.0254;
// "published": Lapua 4318017 metric chart (velocities) and the Federal GM308M chart (200 yd zero; its columns were read from a flattened copy of the table).
// "approx": round figures recalled from memory, no source at hand: a sanity check only, hence the wide tolerance. null = no figure.
const REF = [
  ['published .338 LM Scenar 250 gr, G7 .322', ideal(0.0162, 0.322, 905), 100, 0.05, 0.01, [[300, null, 762, null], [800, null, 551, null]]],
  ['published .308 168 gr SMK, G1 .462', ideal(0.01089, 0.462, 2650 * FPS, 'G1'), 200 * YD, 1.5 * IN, 0.01, [[100, 2.1, 2460], [200, 0, 2277], [300, -8.9, 2103], [400, -25.5, 1936], [500, -51.5, 1778]].map(([d, i, v]) => [d * YD, i * IN, v * FPS, null])],
  ['approx 5.56 M855, 948 m/s, G7 .151', ideal(0.00402, 0.151, 948), 100, 0.065, 0.06, [[300, -0.32, 645, 0.39], [400, -0.80, 560, 0.55], [500, -1.60, 485, 0.75]]],
  ['approx 9 mm 124 gr, 365 m/s, G1 .145', ideal(0.0080, 0.145, 365, 'G1'), 25, 0.02, 0.06, [[50, null, 325, 0.145], [100, null, 293, 0.31]]],
];
const cell = (x, ref, k) => `${x.toFixed(k).padStart(7)} ${ref === null ? '   -    ' : `(${ref.toFixed(k)})`.padEnd(8)}`;
console.log('\n load                                        m      drop, m (ref)   v, m/s (ref)     t, s (ref)');
for (const [name, st, zero, sh, tol, rows] of REF) for (const [d, dr, v, t] of rows) {
  const r = trajectory(st, { zero, sightHeight: sh, max: d, step: d })[1]; console.log(` ${name.padEnd(41)} ${d.toFixed(0).padStart(4)}  ${cell(r.drop, dr, 2)}${cell(r.v, v, 0)}${cell(r.t, t, 3)}`);
  near(r.v, v, v * tol, name + ' v'); if (dr !== null) near(r.drop, dr, 0.01 + Math.abs(dr) * tol * 2, name + ' drop'); if (t !== null) near(r.t, t, t * tol + 0.005, name + ' t');
}
console.log('');

test('zero solution crosses the sight line', () => { for (const [id, am] of [['m4a1', 'fmj'], ['ak74m', 'fmj'], ['awm', 'match'], ['g17', 'fmj'], ['r870', 'slug'], ['m4a1', 'sub']]) for (const z of [25, 100, 300]) { const st = load(id, am), r = trajectory(st, { zero: z, sightHeight: 0.06, max: z, step: z })[1]; near(r.drop, 0, 1e-3, `${id} ${am} @${z}`); } assert.ok(Number.isNaN(solveZero(load('r870', 'bird'), 800))); });
test('speed and energy only decay, energy = mv2/2', () => { const st = load('awm', 'match'), T = trajectory(st, { max: 800 }); for (let i = 1; i < T.length; i++) assert.ok(T[i].v < T[i - 1].v && T[i].energy < T[i - 1].energy && T[i].t > T[i - 1].t); near(T[0].energy, st.energy, 1, 'muzzle'); });
test('crosswind pushes downwind and grows faster than distance', () => { const T = trajectory(load('m4a1', 'fmj'), { wind: 4, max: 400, step: 100 }); assert.ok(T[1].windage > 0 && T[4].windage > 6 * T[1].windage); near(trajectory(load('m4a1', 'fmj'), { wind: -4, max: 400, step: 100 })[4].windage, -T[4].windage, 1e-9, 'symmetry'); });
test('penetration order ap > fmj > sub', () => { for (const id of ['m4a1', 'ak74m', 'scarh', 'awm']) for (const s of ['steel', 'wood', 'concrete']) { const [a, f, u] = ['ap', 'fmj', 'sub'].map((k) => { const st = load(id, k); return penetrationDepth(st, s, st.mv); }); assert.ok(a > f && f > u, `${id} ${s}`); } });

// ---------------------------------------------------------------- live simulation
function lab(build) {
  const bus = createBus(), ctx = { bus, scene: new THREE.Scene(), time: 0, env: { windAt: (p, t, o) => o.set(ctx.wind ?? 0, 0, 0) } }; ctx.world = createWorld(ctx); ctx.world.groundHeight = () => -500; const log = []; bus.on('bullet:impact', (h) => log.push(h)); ctx.log = log;
  ctx.box = (w, h, d, x, y, z, info, rx = 0, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ side })); m.position.set(x, y, z); m.rotation.x = rx; ctx.scene.add(m); m.updateMatrixWorld(true); return ctx.world.addShootable(m, info); };
  build?.(ctx); ctx.B = ctx.ballistics = createBallistics(ctx); ctx.shoot = (st, dir = [0, 0, -1], y = 1.5, pellet) => ctx.B.fire({ origin: new THREE.Vector3(0, y, 0), dir: new THREE.Vector3(...dir).normalize(), stats: st, pellet });
  ctx.run = (T, dt = 1 / 60) => { const k = Math.round(T / dt); for (let i = 0; i < k; i++) { ctx.time += dt; ctx.B.update(dt); } }; return ctx;
}
const wall = (z, info) => (c) => c.box(40, 60, 0.02, 0, 1.5, z, info);

test('same impact at 24, 60, 144 fps and in slow motion', () => { const st = load('awm', 'match'); let ref; for (const dt of [1 / 24, 1 / 60, 1 / 144, 0.05, 0.15 / 60]) { const c = lab(wall(-800, { surface: 'steel' })); c.wind = 3; c.shoot(st, [0, 0.006, -1]); c.run(1.6, dt); assert.equal(c.log.length, 1); const h = c.log[0]; ref ??= h; assert.ok(h.point.distanceTo(ref.point) < 1e-6, `dt ${dt}`); near(h.time, ref.time, 1e-9, 'time'); } console.log(`     800 m: ${ref.time.toFixed(3)} s, ${ref.velocity.toFixed(0)} m/s, wind drift ${ref.point.x.toFixed(2)} m`); near(ref.time, 1.15, 0.12, 'flight time'); });
test('real flight time: nothing arrives early', () => { const c = lab(wall(-800, { surface: 'steel' })); c.shoot(load('awm', 'match')); c.run(0.9); assert.equal(c.log.length, 0); assert.ok(c.B.active[0].pos.z < -550); });
test('live flight agrees with the solver', () => { const st = load('scarh', 'fmj'), el = solveZero(st, 300, 0.05), c = lab(wall(-300, { surface: 'steel' })); let y = 0; for (let i = 0; i < 40; i++) c.shoot(st, [0, Math.tan(el), -1]); c.run(0.7); for (const h of c.log) y += (h.point.y - 1.55) / 40; near(y, 0, 0.012, 'height at zero'); });
test('sheet: entry then exit, slower, target told once', () => { let hits = 0, got; const c = lab((q) => { q.box(2, 2, 0.02, 0, 1.5, -10, { surface: 'wood', thickness: 0.02, target: { onHit: (h) => { hits++; got = h; } } }); wall(-15, { surface: 'concrete' })(q); }); c.shoot(load('m4a1', 'fmj')); c.run(0.2); const [i, o, w] = c.log; assert.equal(c.log.length, 3); assert.equal(hits, 1); assert.ok(i.through && !i.penetrated && o.penetrated && o.exit && !w.penetrated); near(o.point.z, -10.01, 2e-3, 'exit face'); assert.ok(o.normal.z < -0.99 && o.velocity < i.velocity && w.velocity < o.velocity + 1 && got.penetrated && got.local && got.uv); assert.equal(c.B.lastShot.hit, i); });
test('live penetration: 12 cm of wood stops sub, passes fmj; 15 mm of steel passes only ap', () => { const holes = (am, surface, t) => { const c = lab((q) => q.box(2, 2, t, 0, 1.5, -10, { surface, thickness: t })); c.shoot(load('m4a1', am)); c.run(0.2); return c.log.filter((h) => h.exit).length; }; assert.deepEqual([holes('ap', 'wood', 0.12), holes('fmj', 'wood', 0.12), holes('sub', 'wood', 0.12)], [1, 1, 0]); assert.deepEqual([holes('ap', 'steel', 0.015), holes('fmj', 'steel', 0.015), holes('sub', 'steel', 0.015)], [1, 0, 0]); });
test('hollow body gets a hole in both sides', () => { const c = lab((q) => q.box(1.6, 1.4, 4, 0, 1.5, -10, { surface: 'metal', thickness: 0.001 })); c.shoot(load('m4a1', 'fmj')); c.run(0.3); const ex = c.log.filter((h) => h.exit); assert.equal(ex.length, 2); near(ex[1].point.z, -12, 0.01, 'far wall'); });
test('ricochet: shallow skips with less energy, square hits do not', () => { const run = (deg) => { const c = lab((q) => q.box(400, 1, 900, 0, -0.5, 0, { surface: 'concrete' })); for (let i = 0; i < 60; i++) c.shoot(load('m4a1', 'fmj'), [0, -Math.tan(deg * Math.PI / 180), -1]); c.run(2); return c.log; }; const lo = run(4).filter((h) => h.ricochet), hi = run(60).filter((h) => h.ricochet); assert.ok(lo.length > 40, `skips ${lo.length}`); assert.equal(hi.length, 0); for (const h of lo) assert.ok(h.outVelocity < h.velocity && h.out.dot(h.normal) > 0); });
test('no more than four solid objects', () => { const c = lab((q) => { for (let i = 0; i < 8; i++) q.box(3, 3, 0.02, 0, 1.5, -5 - i, { surface: 'wood', thickness: 0.02 }); }); c.shoot(load('awm', 'ap')); c.run(0.3); assert.equal(c.log.filter((h) => !h.exit).length, 4); assert.equal(c.B.active.length, 0); });
test('flyby only after a ricochet, close to the camera', () => { const c = lab((q) => q.box(20, 20, 0.05, 0, 1.5, -20, { surface: 'steel' }, 0)); let f = 0; c.bus.on('bullet:flyby', () => f++); c.camera = { position: new THREE.Vector3(0.2, 1.5, -8) }; c.shoot(load('m4a1', 'fmj')); c.run(0.1); assert.equal(f, 0); const b = c.shoot(load('m4a1', 'fmj')); b.bounced = true; c.run(0.1); assert.equal(f, 1); });
// median: the machine is shared, single frames get preempted
test('48 pellets, 300 meshes: cheap', () => { const st = load('r870', 'bird'), c = lab((q) => { for (let i = 0; i < 300; i++) q.box(1, 1, 1, (i % 20) * 6 - 60, 1, -20 - i, { surface: 'concrete' }); }); const ms = []; for (let v = 0; v < 6; v++) { for (let i = 0; i < 48; i++) c.shoot(st, [Math.sin(i) * 0.02, Math.cos(i * 1.7) * 0.02, -1], 1.5, i); for (let f = 0; f < 30; f++) { const t = performance.now(); c.B.update(1 / 60); if (v > 2) ms.push(performance.now() - t); } } ms.sort((a, b) => a - b); const mid = ms[ms.length >> 1]; console.log(`     median frame ${mid.toFixed(2)} ms`); assert.ok(mid < 4); });
console.log(`\n${n} tests passed`);
