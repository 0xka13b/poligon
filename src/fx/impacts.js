// Bullet impacts: what each surface throws at you. Particles, holes and tracers live in impact-*.js; this file is the choreography.
//   ctx.impactFx.burst(kind, point, normal, {dir, energy, exit, out})   an impact without a bullet (other systems, tests)
import * as THREE from 'three';
import { CALIBERS } from '../data/calibers.js';
import { clamp, lerp } from '../core/math.js';
import { U, CELL, warmDraw } from './impact-gl.js';
import { floorHeight } from './muzzle-rigid.js';
import { createDust, createDebris, createSparks } from './impact-particles.js';
import { createDecals } from './impact-decals.js';
import { createTracers } from './impact-tracers.js';
const V = () => new THREE.Vector3(), R = Math.random, rnd = (a, b) => a + (b - a) * R(), C = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
/** airborne powder: washed out against its source */
const A = (h) => { const c = C(h), l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; return c.map((x) => x + (l - x) * 0.38); };

// dust: airborne colour | solid: colours of the pieces | hole: atlas cell, size in m at rifle energy, relief
const K = {
  dirt:     { dust: A('#8a7a66'), solid: [C('#3b2f24'), C('#55463a'), C('#6b5a46')], hole: ['dirt', 0.24, 0.20] },
  mud:      { dust: A('#6d5f4e'), solid: [C('#2f261d'), C('#40352a'), C('#4d4032')], hole: ['dirt', 0.26, 0.20], wet: 1 },
  grass:    { dust: A('#7d7160'), solid: [C('#3b2f24'), C('#55483a'), C('#7a6d42'), C('#5d5a33')], hole: ['dirt', 0.20, 0.18] },
  gravel:   { dust: A('#a39a8a'), solid: [C('#77716a'), C('#918a7e'), C('#5c5750'), C('#a49b8b')], hole: ['dirt', 0.20, 0.18] },
  sand:     { dust: A('#a99b80'), solid: [C('#94815f'), C('#ab9770')], hole: ['dirt', 0.24, 0.18] },
  sandbag:  { grain: C('#d9c9a2'), dust: A('#a4967c'), solid: [C('#94815f'), C('#a8946d')], hole: ['sandbag', 0.066, 0.16] },
  concrete: { dust: A('#a5a095'), solid: [C('#8d897f'), C('#a5a096'), C('#6f6b64')], hole: ['concrete', 0.17, 0.17] },
  plaster:  { dust: A('#bab3a5'), solid: [C('#bdb5a5'), C('#d2cabb'), C('#8e887c')], hole: ['plaster', 0.19, 0.12] },
  brick:    { dust: A('#a07a69'), solid: [C('#8f4c36'), C('#a86247'), C('#6c3a2b')], hole: ['brick', 0.15, 0.17] },
  wood:     { dust: A('#a8946f'), solid: [C('#ad9468'), C('#c4ad82'), C('#7a664c')], hole: ['wood', 0.085, 0.16] },
  char:     { dust: A('#3b3632'), solid: [C('#1d1a18'), C('#2c2724'), C('#4a3a2c')], hole: ['wood', 0.075, 0.16] },
  steel:    { dust: A('#77787a'), solid: [C('#8c8e92'), C('#5f6165')], hole: ['splash', 0.10, 0.05] },
  metal:    { dust: A('#8b8882'), solid: [C('#77797b'), C('#5a4a3e'), C('#4d5546')], hole: ['metal', 0, 0.12] },
  glass:    { dust: A('#c9d2d0'), solid: [C('#b9c9c6'), C('#8ea6a1'), C('#dfe8e6')], hole: ['glass', 0.30, 0.02] },
  rubber:   { dust: A('#4c4946'), solid: [C('#161514'), C('#22201e')], hole: ['rubber', 0.055, 0.16] },
  plastic:  { dust: A('#8f8f88'), solid: [C('#6e7064'), C('#8c8d84')], hole: ['cloth', 0, 0.06] },
  paper:    { dust: A('#d6cebd'), solid: [C('#cfc6b2'), C('#b89a6c')], hole: ['cloth', 0, 0.05] },
  fabric:   { dust: A('#8c8468'), solid: [C('#5a573f'), C('#77725a')], hole: ['cloth', 0, 0.05] },
  water:    { dust: A('#c3cac9'), solid: [C('#9aa6a6'), C('#c3cccb')], hole: ['ripple', 0.9, 0] },
  flesh:    { dust: A('#c9b79a'), solid: [C('#c7a77c')], hole: null },
};
const byMaterial = [[/brick/, 'brick'], [/plaster/, 'plaster'], [/charred/, 'char'], [/hesco/, 'sandbag'], [/mud/, 'mud'], [/gravel/, 'gravel'], [/sand/, 'sand']];
const TARGET_OWN = { paper: 1, plate: 1, steel: 1, popup: 1, mover: 1 }; // these paint their own hits

export function createImpactFx(ctx) {
  const root = new THREE.Group(); root.name = 'impactFx'; root.matrixAutoUpdate = false; ctx.scene.add(root);
  const dust = createDust(1300), debris = createDebris(2600), sparks = createSparks(900), decals = createDecals(ctx, 640), tracers = createTracers(ctx, root); root.add(dust.mesh, debris.mesh, sparks.mesh, decals.pool.mesh);
  const quality = () => ({ low: 0.45, medium: 0.75, high: 1, ultra: 1.25 })[ctx.settings?.data.quality] ?? 1, world = ctx.world, gh = (x, z) => floorHeight(ctx, x, z);

  // ------------------------------------------------------------ context of the current burst
  const P = V(), N = V(), D = V(), F = V(), T = V(), B = V(), v = V(), o = V(), wind = V(), t0 = V(), lightP = new THREE.Vector3(1e9, 0, 0); let sun = 1, sky = 1, planeD = 0, lod = 1, far = 0, xfar = 0, dens = 1, lightT = -9, now = 0, softPlane = true;
  function begin(point, normal, dir) {
    now = ctx.time; P.copy(point); N.copy(normal).normalize(); D.copy(dir ?? N).normalize(); if (!dir) D.negate(); T.set(0, 1, 0); if (Math.abs(N.y) > 0.9) T.set(1, 0, 0); T.cross(N).normalize(); B.crossVectors(N, T); planeD = N.dot(P); softPlane = true;
    if (ctx.env?.windAt) ctx.env.windAt(P, now, wind); else wind.set(0.8, 0, 0.3);
    const d = P.distanceTo(ctx.camera.position); lod = d / Math.max(1, ctx.handling?.zoom || 1); far = clamp((d - 40) / 150); xfar = clamp((d - 190) / 200); dens = quality();
    // is the burst in the sun, is there a roof over it? Two rays, remembered for hits close together
    if (P.distanceToSquared(lightP) > 0.6 || now - lightT > 4 || now < lightT) { lightP.copy(P); lightT = now; t0.copy(P).addScaledVector(N, 0.08); const S = ctx.env?.sunDir; sun = S && world.raycast(t0, S, 45) ? 0.12 : 1; sky = world.raycast(t0, UP, 7) ? 0.45 : 1; }
  }
  const UP = new THREE.Vector3(0, 1, 0);
  /** random direction in a cone round `axis`; spread 0..1 (1 = hemisphere) */
  function cone(axis, spread, out) { const a = R() * 6.2832, z = 1 - R() * spread, s = Math.sqrt(Math.max(0, 1 - z * z)); if (Math.abs(axis.y) > 0.9) t1.set(1, 0, 0); else t1.set(0, 1, 0); t1.cross(axis).normalize(); t2.crossVectors(axis, t1); return out.copy(axis).multiplyScalar(z).addScaledVector(t1, Math.cos(a) * s).addScaledVector(t2, Math.sin(a) * s); }
  const t1 = V(), t2 = V();

  // ------------------------------------------------------------ emitters of single particles
  /** wide > 0 turns the sprite into a jet of that width/length ratio */
  function puff(pos, vel, s0, s1, life, c, alpha, { drag = 4, fall = 0, cell = (R() * 4) | 0, wide = 0, delay = 0, w = 1, shade = 1 } = PUFF) {
    const O = dust.data, i = dust.alloc(now + delay + life), k = shade * rnd(0.88, 1.12);
    O[i] = pos.x; O[i + 1] = pos.y; O[i + 2] = pos.z; O[i + 3] = now + delay; O[i + 4] = vel.x; O[i + 5] = vel.y; O[i + 6] = vel.z; O[i + 7] = life; O[i + 8] = s0; O[i + 9] = s1; O[i + 10] = R() * 6.2832; O[i + 11] = wide;
    O[i + 12] = c[0] * k; O[i + 13] = c[1] * k; O[i + 14] = c[2] * k; O[i + 15] = alpha; O[i + 16] = drag; O[i + 17] = fall; O[i + 18] = cell; O[i + 19] = 0;
    if (softPlane) { O[i + 20] = N.x; O[i + 21] = N.y; O[i + 22] = N.z; O[i + 23] = planeD - 0.02; } else { O[i + 20] = 0; O[i + 21] = 0; O[i + 22] = 0; O[i + 23] = -1e3; }
    O[i + 24] = wind.x * w; O[i + 25] = wind.z * w; O[i + 26] = sun; O[i + 27] = sky;
  }
  const PUFF = {};
  const kE = (k, t) => (1 - Math.exp(-k * t)) / k;
  /** time at which the flight reaches the ground (terrain, or the level surface it started from) */
  function landing(pos, vel, k, level) {
    let t = 0.4, y = level; const g = 9.81; for (let j = 0; j < 7; j++) {
      const e = kE(k, t), f = pos.y + vel.y * e - g * (t - e) / k - y, d = vel.y * Math.exp(-k * t) - g * (1 - Math.exp(-k * t)) / k; if (j === 1 || j === 4) { const x = pos.x + vel.x * e, z = pos.z + vel.z * e, gy = gh(x, z); y = N.y > 0.7 && level > gy && Math.hypot(x - P.x, z - P.z) < 0.6 ? level : gy; }
      if (d < -0.05) t = clamp(t - f / d, 0.01, 6); else t += Math.max(0.15, vel.y / g);
    } return t;
  }
  function chip(pos, vel, sx, sy, sz, c, life, { rough = 0.92, metal = 0, drag = 1.2, bounce = 0.25, spin = 30, delay = 0 } = PUFF) {
    const O = debris.data, i = debris.alloc(now + delay + life), k = rnd(0.75, 1.25), a = R() * 6.2832, z = R() * 2 - 1, s = Math.sqrt(1 - z * z);
    O[i] = pos.x; O[i + 1] = pos.y; O[i + 2] = pos.z; O[i + 3] = now + delay; O[i + 4] = vel.x; O[i + 5] = vel.y; O[i + 6] = vel.z; O[i + 7] = life; O[i + 8] = sx; O[i + 9] = sy; O[i + 10] = sz; O[i + 11] = R();
    O[i + 12] = c[0] * k; O[i + 13] = c[1] * k; O[i + 14] = c[2] * k; O[i + 15] = metal ? -rough : rough; O[i + 16] = Math.cos(a) * s; O[i + 17] = z; O[i + 18] = Math.sin(a) * s; O[i + 19] = rnd(0.3, 1) * spin; O[i + 20] = drag; O[i + 21] = landing(pos, vel, drag, P.y); O[i + 22] = bounce; O[i + 23] = 0;
  }
  function spark(pos, vel, life, heat, power, width, drag = 3) { const O = sparks.data, i = sparks.alloc(now + life); O[i] = pos.x; O[i + 1] = pos.y; O[i + 2] = pos.z; O[i + 3] = now; O[i + 4] = vel.x; O[i + 5] = vel.y; O[i + 6] = vel.z; O[i + 7] = life; O[i + 8] = heat; O[i + 9] = power; O[i + 10] = width; O[i + 11] = 0; O[i + 12] = drag; O[i + 13] = landing(pos, vel, drag, P.y); O[i + 14] = 0; O[i + 15] = 0; }
  function glow(pos, radius, life, heat, power) { const O = sparks.data, i = sparks.alloc(now + life); O.fill(0, i, i + 16); O[i] = pos.x; O[i + 1] = pos.y; O[i + 2] = pos.z; O[i + 3] = now; O[i + 7] = life; O[i + 8] = heat; O[i + 9] = power; O[i + 11] = radius; }

  // ------------------------------------------------------------ building blocks
  const pick = (a) => a[(R() * a.length) | 0], num = (n) => { n *= dens; return (n | 0) + (R() < n % 1 ? 1 : 0); }, JET = { cell: 4, wide: 0.5, drag: 9, fall: 5, delay: 0, shade: 1, w: 1 }, DUST = { drag: 4, fall: 0, delay: 0, shade: 1, w: 1, cell: 0, wide: 0 }, BIT = { rough: 0.92, metal: 0, drag: 1.2, bounce: 0.25, spin: 30, delay: 0 };
  /** soil or powder thrown out as a sheaf of jets along `axis` */
  function jets(n, axis, spread, len, life, c, alpha, cell, wide, shade = 1, fall = 5) { for (let i = num(n); i > 0; i--) { cone(axis, spread, v); JET.cell = cell + ((R() * (cell === 4 ? 4 : cell === 8 ? 2 : 1)) | 0); JET.wide = wide * rnd(0.75, 1.3); JET.fall = fall; JET.drag = rnd(7, 13); JET.shade = shade; JET.w = 0.6; puff(o.copy(P).addScaledVector(N, 0.01), v, 0, len * rnd(0.55, 1.12), life * rnd(0.7, 1.25), c, alpha, JET); } }
  /** cloud: starts dense and small, blooms, then leans with the wind */
  function cloud(n, axis, spread, speed, s0, s1, life, c, alpha, drag = 5, cell = 0, fall = 0) { for (let i = num(n); i > 0; i--) { cone(axis, spread, v).multiplyScalar(speed * rnd(0.3, 1.15)); DUST.drag = drag * rnd(0.8, 1.25); DUST.fall = fall; DUST.cell = cell + ((R() * (cell === 0 ? 4 : cell === 10 ? 2 : 1)) | 0); puff(o.copy(P).addScaledVector(N, s0 * 0.5), v, s0 * rnd(0.7, 1.3), s1 * rnd(0.65, 1.2), life * rnd(0.6, 1.25), c, alpha * rnd(0.75, 1.1), DUST); } }
  /** low skirt running out along the surface */
  function skirt(n, speed, s0, s1, life, c, alpha) { for (let i = num(n), a = R() * 6; i > 0; i--) { a += 6.2832 / Math.max(1, n) * rnd(0.6, 1.4); v.copy(T).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).addScaledVector(N, 0.16).multiplyScalar(speed * rnd(0.6, 1.2)); DUST.drag = 6; DUST.fall = 0; DUST.cell = 10 + ((R() * 2) | 0); puff(o.copy(P).addScaledVector(N, 0.03), v, s0, s1 * rnd(0.7, 1.2), life * rnd(0.7, 1.2), c, alpha, DUST); } }
  function bits(n, axis, spread, v0, v1, size, c, { flat = 1, long = 1, life = 4, rough = 0.92, metal = 0, drag = 1.2, bounce = 0.25, spin = 30, lift = 0 } = PUFF) {
    if (lod > 45 && size < 0.004) return; if (lod > 90) n *= 0.6; BIT.rough = rough; BIT.metal = metal; BIT.bounce = bounce; BIT.spin = spin;
    for (let i = num(n); i > 0; i--) { const s = size * (0.35 + 1.3 * R() * R()), q = R(); cone(axis, spread, v).multiplyScalar(lerp(v1, v0, Math.sqrt(q))); v.y += lift; BIT.drag = drag * Math.min(4, 0.006 / s + 0.4); chip(o.copy(P).addScaledVector(N, 0.006), v, s * long * rnd(0.7, 1.2), s * flat, s * rnd(0.6, 1), pick(c), life * rnd(0.6, 1.3), BIT); }
  }
  function sparkle(n, axis, spread, v0, v1, life, heat, power, width = 0.0011) { for (let i = num(n); i > 0; i--) { cone(axis, spread, v).multiplyScalar(rnd(v0, v1)); spark(o.copy(P).addScaledVector(N, 0.004), v, life * (0.25 + R() * R() * 1.2), heat * rnd(0.75, 1.05), power * rnd(0.4, 1.2), width * rnd(0.7, 1.3)); } }

  // ------------------------------------------------------------ slow leaks: sand out of a bag
  const LEAKS = 24, leaks = Array.from({ length: LEAKS }, () => ({ t: 0, dur: 0, acc: 0, p: V(), n: V(), k: 1, c: null, sun: 1, sky: 1 })); let li = 0;
  function leak(c, dur, k) { const l = leaks[li]; li = (li + 1) % LEAKS; l.t = 0; l.dur = dur; l.acc = 0; l.k = k; l.c = c; l.p.copy(P); l.n.copy(N); l.sun = sun; l.sky = sky; }
  function runLeaks(dt) {
    if (dt <= 0) return; for (const l of leaks) {
      if (l.dur <= 0) continue; l.t += dt; const f = 1 - l.t / l.dur; if (f <= 0) { l.dur = 0; continue; } P.copy(l.p); N.copy(l.n); l.acc += dt * 190 * l.k * f * dens; BIT.rough = 0.95; BIT.metal = 0; BIT.bounce = 0.05; BIT.spin = 5; BIT.drag = 1.5;
      while (l.acc >= 1) { l.acc--; v.copy(N).multiplyScalar(rnd(0.25, 0.6) * (0.5 + f)); v.x += rnd(-0.06, 0.06); v.z += rnd(-0.06, 0.06); v.y -= 0.1; const s = rnd(0.0011, 0.0024); BIT.delay = -R() * dt; chip(o.copy(P).addScaledVector(N, 0.008).addScaledVector(UP, rnd(-0.006, 0.002)), v, s, s, s, l.c.grain, rnd(1.6, 3), BIT); } BIT.delay = 0;
      if (R() < dt * 26 * f) { v.copy(N).multiplyScalar(0.22 * f + 0.05); v.y -= 1; JET.cell = 14; JET.wide = 0.055; JET.fall = 3.5; JET.drag = 7; JET.shade = 1; JET.w = 0; softPlane = false; sun = l.sun; sky = l.sky; puff(o.copy(P).addScaledVector(N, 0.012), v, 0, rnd(0.25, 0.5), rnd(0.25, 0.45), l.c.dust, 0.6 * Math.min(1, f * 2), JET); softPlane = true; }
      if (R() < dt * 9 * f) { v.set(0, -0.7, 0).addScaledVector(N, 0.15); DUST.drag = 2; DUST.fall = 1; DUST.cell = 10; softPlane = false; wind.set(0.3, 0, 0.1); puff(P, v, 0.02, 0.12, 0.9, l.c.dust, 0.16, DUST); softPlane = true; }
    }
  }

  // ------------------------------------------------------------ the surfaces. k: size by energy (1 = 5.56 at the muzzle), O: main direction of ejecta
  const O = V(), up = V();
  const soil = (m, k, s) => {
    const c = m.dust, dk = m.solid[0], big = far, tall = 1 + 0.7 * big; up.copy(O); // seen from far away the plume must read: denser, longer lived
    jets(5 * s.jet, up, 0.10, 0.95 * k * s.h * tall, 0.62 * Math.sqrt(k), dk, 0.95, 4, 0.42, 1.25); jets(4 * s.jet, up, 0.38, 0.55 * k * s.h, 0.5, m.solid[1], 0.9, 4, 0.6, 1.15); jets(3 + 2 * big, up, 0.05, 1.25 * k * s.h * tall, 0.7 + 0.5 * big, c, 0.5 + 0.4 * big, 14, 0.4 + 0.25 * big, 1 + 0.8 * big);
    cloud(4, up, 0.25, 5.5 * k, 0.05 * k, 0.34 * k * s.d, 1.0, m.mid ?? m.solid[1], 0.7, 6, 0, 1.5); DUST.shade = 1 + 0.6 * big + 0.15 * xfar; cloud(7 * lerp(s.dust, 1, big), up, 0.6, 3.4 * k * (1 + 0.5 * xfar), 0.09 * k, (0.62 + 1.05 * big + 0.8 * xfar) * k * s.d, lerp(2.6, 4.6, big) * lerp(s.life, 1, big), c, lerp(0.34, 1.4, big) * lerp(s.a, 1, big), 3.6); DUST.shade = 1; skirt(6 * s.dust, 3.6 * k, 0.06 * k, 0.42 * k * s.d, 1.5 * s.life, c, 0.32 * s.a);
    bits(16 * s.bits, up, 0.35, 2, 7.5 * Math.sqrt(k), 0.011 * k * s.size, m.solid, { life: 7 }); bits(26 * s.bits, up, 0.5, 1.5, 9 * Math.sqrt(k), 0.0038, m.solid, { life: 3, drag: 1.6 });
  };
  const S1 = { jet: 1, h: 1, d: 1, dust: 1, life: 1, a: 1, bits: 1, size: 1 }, SOIL = { dirt: { ...S1, jet: 1.35, h: 1.22, a: 1.25, bits: 1.2 }, mud: { ...S1, jet: 1.5, h: 1.15, dust: 0.45, life: 0.5, a: 0.6, bits: 1.4 }, grass: { ...S1, h: 0.85, dust: 0.8, a: 0.85 }, gravel: { ...S1, jet: 0.45, h: 0.7, dust: 0.9, bits: 0.6 }, sand: { ...S1, h: 1.05, d: 1.2, dust: 1.3, a: 1.25, life: 1.1, bits: 0.7, size: 0.35 } };
  const FX = {
    dirt: (m, k) => soil(m, k, SOIL.dirt), sand: (m, k) => soil(m, k, SOIL.sand),
    grass(m, k) { soil(m, k, SOIL.grass); bits(16, O, 0.6, 1, 5, 0.008, [m.solid[2], m.solid[3]], { long: 2.6, flat: 0.12, drag: 4, life: 5, spin: 14 }); },
    mud(m, k, e) { soil(m, k, SOIL.mud); if (e.wet > 0.72 && N.y > 0.7) { jets(4, up.copy(O).lerp(UP, 0.5).normalize(), 0.12, 0.85 * k, 0.5, K.water.dust, 0.55, 8, 0.45); bits(18, O, 0.4, 2, 6, 0.004, K.water.solid, { rough: 0.08, drag: 0.8, bounce: 0, life: 1.4 }); } },
    gravel(m, k) { soil(m, k, SOIL.gravel); bits(20, O, 0.55, 3, 13 * Math.sqrt(k), 0.010, m.solid, { life: 8, drag: 0.4, bounce: 0.45, spin: 60 }); if (R() < 0.35) sparkle(3, O, 0.4, 4, 14, 0.12, 0.8, 9); },
    concrete(m, k, e) {
      const thr = e.exit ? 1.5 : 1; jets(4 * thr, N, 0.05, 0.62 * k, 0.42, m.dust, 0.75, 14, 0.5, 1, 2); jets(4, O, 0.30, 0.38 * k, 0.36, m.solid[1], 0.8, 4, 0.7, 1, 3); cloud(3, N, 0.15, 6 * k, 0.03, 0.22 * k, 0.7, m.dust, 0.85, 9);
      cloud(8 * thr, N, 0.55, 2.6 * k, 0.06, 0.48 * k, 2.6, m.dust, 0.40, 4.4, 0, 0.10); skirt(5, 2.6 * k, 0.05, 0.30 * k, 1.0, m.dust, 0.34);
      bits(14 * thr, O, 0.55, 2, 9 * Math.sqrt(k), 0.0085, m.solid, { life: 9, flat: 0.55, bounce: 0.4, drag: 0.8, spin: 50 }); bits(26 * thr, O, 0.7, 2, 12, 0.0030, m.solid, { life: 4, drag: 1.4, bounce: 0.3 }); if (!e.exit && R() < 0.5) sparkle(4, O, 0.5, 4, 14, 0.10, 0.85, 8);
    },
    plaster(m, k, e) { FX.concrete(m, k, e); bits(7, N, 0.5, 0.6, 3.4, 0.016, m.solid, { life: 10, flat: 0.18, bounce: 0.15, drag: 1.2, spin: 18 }); cloud(3, N, 0.6, 1.2, 0.08, 0.6 * k, 3.4, m.dust, 0.26, 4, 0, 0.1); },
    brick(m, k, e) { FX.concrete(m, k, e); },
    wood(m, k, e) {
      const x = e.exit ? 2 : 1; jets(2 * x, N, 0.06, 0.34 * k, 0.32, m.dust, 0.6, 14, 0.4, 1, 2); cloud(3 * x, N, 0.45, 2.2, 0.03, 0.22 * k, 1.4, m.dust, 0.34, 5); cloud(1, N, 0.2, 0.6, 0.04, 0.26, 2.2, K.steel.dust, 0.12, 3, 10);
      bits(17 * x, O, 0.5, 1.5, 7.5, 0.0052, m.solid, { long: e.exit ? 6.5 : 4.2, flat: 0.32, life: 9, drag: 1.4, bounce: 0.2, spin: 34 }); bits(24 * x, O, 0.7, 1, 6, 0.0026, m.solid, { long: 2, life: 4, drag: 2.6 });
    },
    char(m, k, e) { FX.wood(m, k, e); cloud(4, N, 0.6, 1.8, 0.05, 0.42 * k, 2.4, m.dust, 0.5, 4); },
    steel(m, k, e) {
      glow(o.copy(P).addScaledVector(N, 0.02), 0.20 * k, 0.045, 1, 26 * Math.min(1.3, k)); glow(o, 0.05 * k, 0.07, 1, 90);
      // most of the bullet leaves as a flat disc of splash, the rest follows the reflection
      const n = num((e.ap ? 60 : 42) * Math.min(1.6, k)); for (let i = 0; i < n; i++) { const a = R() * 6.2832; v.copy(T).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).addScaledVector(N, rnd(0.05, 0.4)).multiplyScalar(rnd(5, 30) * Math.sqrt(k)); spark(o.copy(P).addScaledVector(N, 0.004), v, 0.05 + 0.30 * R() * R(), rnd(0.7, 1), rnd(10, 30), rnd(0.0007, 0.0016), 5); }
      sparkle((e.ap ? 40 : 24) * k, O, 0.14, 6, 34, 0.42, 1, 26, 0.0013); if (!e.ap) sparkle(4, O, 0.6, 1.5, 7, 0.9, 0.85, 16, 0.0016);
      jets(2, N, 0.2, 0.24 * k, 0.22, m.dust, 0.5, 14, 0.7, 1, 1); cloud(4, N, 0.7, 1.7, 0.03, 0.26 * k, 1.5, m.dust, 0.30, 5, 0, -0.1); skirt(5, 3.4, 0.03, 0.20 * k, 0.5, m.dust, 0.30); bits(8, O, 0.8, 3, 16, 0.0024, m.solid, { metal: 1, rough: 0.45, life: 3, drag: 1.6, flat: 0.5 }); splashDust(k);
    },
    metal(m, k, e) {
      sparkle((e.exit ? 16 : 11) * k, e.exit ? D : O, 0.35, 4, 22, 0.24, 0.95, 18, 0.0011); if (!e.exit) glow(o.copy(P).addScaledVector(N, 0.01), 0.10 * k, 0.04, 0.95, 14);
      jets(2, N, 0.08, 0.22 * k, 0.24, m.dust, 0.4, 14, 0.5, 1, 1); cloud(3, N, 0.5, 1.6, 0.025, 0.20 * k, 1.2, m.dust, 0.26, 5, 10); bits(7, O, 0.7, 1.5, 7, 0.0032, m.solid, { flat: 0.14, long: 1.5, life: 5, drag: 2.4, spin: 60 }); bits(3, O, 0.6, 3, 10, 0.0022, K.steel.solid, { metal: 1, rough: 0.4, life: 4 });
    },
    sandbag(m, k) { jets(4, N, 0.10, 0.40 * k, 0.40, m.dust, 0.75, 4, 0.55, 1, 4); jets(2, N, 0.05, 0.5 * k, 0.45, m.dust, 0.5, 14, 0.4, 1, 3); cloud(7, N, 0.5, 2.6 * k, 0.05, 0.42 * k, 2.3, m.dust, 0.38, 4.4, 0, 0.1); bits(34, O, 0.45, 1, 5.5, 0.0019, m.solid, { life: 2.5, drag: 1.3, bounce: 0.05 }); if (N.y < 0.75) leak(m, rnd(1.1, 2.1), clamp(k, 0.5, 1.4)); },
    glass(m, k, e) { const x = e.exit ? 1.8 : 1; jets(2, N, 0.1, 0.24 * k, 0.28, m.dust, 0.5, 15, 0.6, 1.2, 2); cloud(3, N, 0.5, 2, 0.025, 0.18 * k, 0.9, m.dust, 0.26, 6); bits(16 * x, O, 0.6, 1, 6.5, 0.0060, m.solid, { flat: 0.16, long: 1.4, rough: 0.06, life: 10, drag: 0.8, bounce: 0.35, spin: 40 }); bits(28 * x, O, 0.7, 1, 8, 0.0020, m.solid, { flat: 0.3, rough: 0.06, life: 6, drag: 1.4, bounce: 0.35, spin: 60 }); },
    rubber(m, k) { cloud(3, N, 0.4, 1.6, 0.03, 0.17 * k, 1.1, m.dust, 0.34, 5); bits(9, O, 0.6, 1, 5, 0.0038, m.solid, { life: 7, drag: 1, bounce: 0.6, spin: 40 }); },
    plastic(m, k) { cloud(2, N, 0.4, 1.8, 0.02, 0.14 * k, 0.7, m.dust, 0.28, 6); bits(9, O, 0.6, 1, 6, 0.0042, m.solid, { flat: 0.25, life: 7, rough: 0.6, drag: 1.4, spin: 45 }); },
    paper(m, k, e) { cloud(2, N, 0.3, 1.3, 0.016, 0.085, 0.8, m.dust, 0.42, 6, 12); cloud(1, N, 0.3, 0.9, 0.015, 0.07, 0.6, m.dust, 0.22, 6); bits(5, N, 0.6, 0.4, 2.2, 0.0022, m.solid, { flat: 0.12, life: 3.5, drag: 5, spin: 16 }); },
    fabric(m, k) { cloud(2, N, 0.4, 1.5, 0.02, 0.13, 0.9, m.dust, 0.4, 6, 12); cloud(3, N, 0.5, 1.4, 0.03, 0.22 * k, 1.5, m.dust, 0.26, 5); bits(5, N, 0.6, 0.4, 2, 0.0025, m.solid, { flat: 0.2, long: 2, life: 4, drag: 5 }); },
    flesh(m, k) { cloud(2, N, 0.3, 2, 0.015, 0.09, 0.4, m.dust, 0.3, 7); bits(6, O, 0.4, 1, 5, 0.003, m.solid, { rough: 0.15, life: 2 }); },
    water(m, k) { up.copy(UP); jets(6, up, 0.05, 1.05 * k, 0.62, m.dust, 0.8, 8, 0.34, 1.1, 8); jets(7, up, 0.5, 0.45 * k, 0.45, m.dust, 0.7, 8, 0.6, 1, 7); cloud(4, up, 0.4, 2.4, 0.06, 0.42 * k, 1.1, m.dust, 0.26, 4, 0, 0.6); skirt(6, 2.6, 0.05, 0.28, 0.6, m.dust, 0.3); bits(26, up, 0.3, 2, 6.5, 0.0036, m.solid, { rough: 0.05, bounce: 0, drag: 0.7, life: 1.8 }); },
  };
  /** lead that sprays off a hanging plate stitches the dirt under it */
  function splashDust(k) { const y = gh(P.x, P.z), h = P.y - y; if (Math.abs(N.y) > 0.5 || h > 1.9 || h < 0.1 || lod > 160) return; const keep = planeD, px = P.x, py = P.y, pz = P.z, nx = N.x, ny = N.y, nz = N.z; N.set(0, 1, 0); for (let i = num(4); i > 0; i--) { P.set(px + nx * 0.12 + rnd(-0.25, 0.25), 0, pz + nz * 0.12 + rnd(-0.25, 0.25)); P.y = gh(P.x, P.z); planeD = P.y; DUST.drag = 5; DUST.fall = 0; DUST.cell = (R() * 4) | 0; DUST.delay = 0.012 + h * 0.01; v.set(rnd(-0.3, 0.3), rnd(0.5, 1.3), rnd(-0.3, 0.3)); puff(o.copy(P).setY(P.y + 0.02), v, 0.03, 0.17 * k, rnd(0.8, 1.6), K.dirt.dust, 0.34, DUST); } DUST.delay = 0; P.set(px, py, pz); N.set(nx, ny, nz); planeD = keep; }

  // ------------------------------------------------------------ entry points
  const E = { exit: false, ap: false, wet: 0, through: false }, sample = [];
  function burst(kind, point, normal, { dir = null, energy = 1700, exit = false, out = null, ap = false, through = false } = PUFF) {
    const m = K[kind] ?? K.concrete; begin(point, normal, dir); let k = clamp(Math.cbrt(energy / 1700), 0.13, 2.1); if (through && !exit) k *= 0.8;
    if (exit) O.copy(D).lerp(N, 0.35).normalize(); else if (out) O.copy(out).lerp(N, 0.35).normalize(); else { const g = D.dot(N); O.copy(D).addScaledVector(N, -2 * g).lerp(N, 0.62).normalize(); }
    if (N.y > 0.6) O.lerp(UP, 0.45).normalize(); const keep = dens; if (k < 0.35) dens *= 0.22; else if (k < 0.55) dens *= 0.6; E.exit = exit; E.ap = ap; E.through = through; E.wet = 0; if (kind === 'mud') { world.groundSample?.(P.x, P.z, sample); E.wet = sample[1] ?? 0; } FX[kind](m, k, E); dens = keep; return k;
  }
  const OPT = { dir: null, energy: 0, exit: false, out: null, ap: false, through: false }, HO = { depth: 0.12, alpha: 1, r: 1, g: 1, bl: 1, grain: false, grow: 0, clip: true, angle: undefined };
  const kindCache = new Map();
  function kindOf(h) {
    let s = h.surface ?? 'concrete'; const name = h.object?.name ?? ''; if (name.startsWith('terrain')) return K[s] ? s : 'dirt'; const mat = h.object?.material, key = mat?.name || name; if (!key) return K[s] ? s : 'concrete';
    const ck = s + key; let r = kindCache.get(ck); if (r) return r; r = K[s] ? s : 'concrete'; if (s === 'concrete' || s === 'wood' || s === 'dirt' || s === 'sandbag') for (const [re, k] of byMaterial) if (re.test(key)) { r = k; break; } kindCache.set(ck, r); return r;
  }
  function hole(h, kind, k) {
    const ob = h.object, tg = h.target; if (!ob?.isMesh || ob.userData.noDecal || ob.userData.ownHoles || (tg && (TARGET_OWN[tg.kind] || tg.userData?.ownHoles))) return; if (tg?.kind === 'breakable' && kind !== 'steel' && kind !== 'metal' && kind !== 'rubber' && kind !== 'wood') return;
    const m = K[kind], st = h.stats, br = (CALIBERS[st?.caliber]?.dims.br ?? 0.0039) * (st?.ammoId === 'buck' ? 0.452 : st?.ammoId === 'bird' ? 0.14 : 1); if (!m.hole) return; let [cell, size, depth] = m.hole; size *= clamp(k, 0.2, 1.7); HO.alpha = 1; HO.grain = false; HO.grow = 0; HO.angle = undefined; HO.upright = false; HO.r = HO.g = HO.bl = 1;
    const terrain = ob.name.startsWith('terrain'); HO.clip = !terrain && size + br > 0.012 && !(st?.ammo?.pellets > 9);
    if (kind === 'steel' && (h.through || h.exit)) { cell = 'steelHole'; size = br * 11; depth = 0.2; } else if (kind === 'metal') { cell = h.exit ? 'metalExit' : 'metal'; size = br * (h.exit ? 12.5 : 11.5); if (!h.through && !h.exit) { cell = 'splash'; size = 0.05 * k; depth = 0.1; } }
    else if (cell === 'cloth') { size = br * 8.2; if (kind === 'plastic') { HO.r = HO.g = HO.bl = 0.85; } if (kind === 'fabric') { HO.r = 0.45; HO.g = 0.42; HO.bl = 0.32; } } else if (kind === 'wood' || kind === 'char') { HO.grain = true; size = Math.max(size, br * 9); if (h.exit) { cell = 'woodExit'; size *= 1.7; } if (kind === 'char') HO.r = HO.g = HO.bl = 0.45; }
    else if (kind === 'sandbag') { HO.upright = true; HO.angle = rnd(-0.2, 0.2); } else if (cell === 'concrete' && R() < 0.5) cell = 'concrete2'; else if (kind === 'sand' ) { HO.r = 2.1; HO.g = 2.0; HO.bl = 1.75; } else if (kind === 'gravel') { HO.r = HO.g = HO.bl = 1.45; } else if (kind === 'grass') { HO.r = 0.72; HO.g = 0.76; HO.bl = 0.78; } else if (kind === 'mud') { HO.r = HO.g = HO.bl = 0.7; }
    if (h.exit && (kind === 'concrete' || kind === 'brick' || kind === 'plaster')) size *= 1.5; if (kind === 'water') { HO.grow = 1.8; HO.clip = false; }
    // a skipping round ploughs a longer, shallower scar
    if (h.ricochet && kind !== 'steel') { depth *= 0.55; size *= 1.15; } HO.depth = depth; decals.add(h, CELL[cell], Math.max(size, 0.012), HO);
  }
  function onImpact(h) {
    if (!h?.point || !h.normal) return; const kind = kindOf(h), st = h.stats; OPT.dir = h.dir ?? null; OPT.energy = h.energy ?? 1700; if (h.travel === undefined && st?.ammo?.pellets) OPT.energy /= st.ammo.pellets;
    // the exit hole carries what the wall took out of the bullet, not what is left in it
    OPT.exit = !!h.penetrated; if (OPT.exit) OPT.energy = Math.max(OPT.energy, (st?.energy ?? 1700) / (st?.ammo?.pellets ?? 1) * 0.6); OPT.out = h.ricochet ? h.out ?? null : null; OPT.ap = st?.ammoId === 'ap'; OPT.through = !!h.through; const k = burst(kind, h.point, h.normal, OPT); hole(h, kind, k);
    if (h.tracer && !h.penetrated && !h.ricochet && h.travel > 15 && h.travel < 800 && kind !== 'paper') { sparkle(10, O, 0.8, 1, 9, 0.6, 0.7, 24, 0.0018); }
  }
  /** a round that skipped past the camera: a curl of disturbed air, and dust if it passed low */
  function onFlyby({ pos }) { if (!pos) return; const y = gh(pos.x, pos.z); if (pos.y - y > 0.45) return; v.set(pos.x, y, pos.z); begin(v, UP, null); cloud(4, UP, 0.6, 0.8, 0.05, 0.4, 1.4, K.dirt.dust, 0.16, 4); }
  ctx.bus.on('bullet:impact', onImpact); ctx.bus.on('bullet:flyby', onFlyby);
  ctx.bus.on('targets:reset', () => decals.remove((ob) => !!ob.userData.target));

  let warmed = false; const px = new THREE.Vector2(), fx = {
    burst, dust, debris, sparks, decals, tracers, kinds: Object.keys(K), cells: CELL,
    /** one frame behind the loading screen with every pool switched on (targets lend theirs): the first impact must not hitch. Runs by itself if nobody calls it. */
    prewarm() { warmed = true; warmDraw(ctx, [dust.mesh, debris.mesh, sparks.mesh, decals.pool.mesh, tracers.streaks.mesh, tracers.wake.mesh, tracers.cones, ...Object.values(tracers.meshes), ...(ctx.targets?.warm ?? [])]); },
    update(dt) {
      if (!warmed) fx.prewarm();
      U.uTime.value = ctx.time; const slow = ctx.timeScale ?? 1; U.uExpo.value = slow / 120; U.uSlow.value += ((slow < 1 ? 1 : 0) - U.uSlow.value) * Math.min(1, (ctx.realDt || 0.016) * 8); ctx.renderer.getDrawingBufferSize(px); U.uRes.value.copy(px);
      now = ctx.time; runLeaks(dt); decals.update(dt); tracers.update(dt); dust.flush(now); debris.flush(now); sparks.flush(now); decals.pool.flush(now); tracers.streaks.flush(now); tracers.wake.flush(now);
    },
    clear() { dust.clear(); debris.clear(); sparks.clear(); decals.clear(); tracers.clear(); for (const l of leaks) l.dur = 0; },
  };
  return fx;
}
