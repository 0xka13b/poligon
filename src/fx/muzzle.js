/**
 * Everything that leaves the gun except the bullet: flash and its light, sparks, propellant smoke, port gas and suppressor blowback, dust off the ground,
 * smoke strands from hot steel, cases, links and dropped magazines. Listens to weapon:fire / weapon:eject / weapon:mech.
 *   ctx.muzzleFx: update(dt), particles, wisps, casings, flash; emits casing:land {pos, surface, caliber, speed, n, link} and mag:land {pos, surface, speed, n, weapon}
 */
import * as THREE from 'three';
import { clamp, damp, gauss, smooth } from '../core/math.js';
import { createLit, createParticles } from './particles.js';
import { createFlash, KIND } from './muzzle-flash.js';
import { createWisps } from './muzzle-wisps.js';
import { createCasings } from './muzzle-casings.js';
import { floorHeight } from './muzzle-rigid.js';
import { deviceOf, jetsOf } from './muzzle-devices.js';
import { warmDraw } from './impact-gl.js';
import { CALIBERS } from '../data/calibers.js';
const { TONGUE, BALL, GLOW } = KIND, R = Math.random, rr = (a, b) => a + (b - a) * R();
const GREY = [0.74, 0.745, 0.76], BLUE = [0.66, 0.69, 0.74], WARM = [0.70, 0.66, 0.60];
const T = {
  jet:    { tiles: [0, 12], life: [0.18, 0.42], size: [0.012, 0.15], tau: 0.05, rate: 0.12, drag: 4.2, slow: 1.5, wind: 0.5, lift: 0.1, turb: 0.10, alpha: 0.42, attack: 0.002, fade: 1.4, erode: 0.7, spin: 5, color: WARM },
  smoke:  { tiles: [0, 12], life: [1.3, 2.9], size: [0.03, 0.17], tau: 0.22, rate: 0.085, drag: 3.6, slow: 0.9, wind: 0.45, lift: 0.10, turb: 0.10, alpha: 0.23, attack: 0.03, fade: 1.5, erode: 0.8, spin: 0.9, color: GREY },
  haze:   { tiles: [0, 8], life: [2.6, 5.0], size: [0.10, 0.36], tau: 0.7, rate: 0.07, drag: 2.5, slow: 0.8, wind: 0.42, lift: 0.05, turb: 0.07, alpha: 0.075, attack: 0.25, fade: 1.3, erode: 0.7, spin: 0.35, color: BLUE },
  port:   { tiles: [0, 12], life: [0.30, 0.75], size: [0.006, 0.055], tau: 0.09, rate: 0.07, drag: 7, slow: 2, wind: 0.4, lift: 0.35, turb: 0.10, alpha: 0.30, attack: 0.004, fade: 1.7, erode: 0.9, spin: 2.5, color: GREY },
  dust:   { tiles: [12, 2], life: [0.7, 1.9], size: [0.05, 0.24], tau: 0.22, rate: 0.09, drag: 1.9, slow: 1.3, wind: 0.5, lift: -0.12, turb: 0.07, alpha: 0.40, attack: 0.02, fade: 1.6, erode: 0.7, spin: 0.8, floor: true, color: [0.4, 0.35, 0.28] },
  grit:   { tiles: [15, 1], life: [0.35, 0.8], size: [0.0016, 0.0016], tau: 1, drag: 0.10, lift: -9.8, alpha: 0.85, fade: 0.3, stretch: 0.006, floor: true, color: [0.2, 0.17, 0.13] },
  spark:  { tiles: [15, 1], life: [0.012, 0.06], size: [0.0006, 0.0006], tau: 1, drag: 1.3, slow: 1, lift: -5, alpha: 1, fade: 0.8, stretch: 0.0022, glow: 22, cool: 1.1, color: [1, 0.62, 0.26] },
};
const SOIL = { dirt: [0.29, 0.24, 0.18], mud: [0.19, 0.16, 0.12], gravel: [0.30, 0.29, 0.27], grass: [0.26, 0.23, 0.16], sand: [0.43, 0.36, 0.26], concrete: [0.40, 0.40, 0.37], wood: [0.30, 0.26, 0.20], sandbag: [0.36, 0.32, 0.24] };
const WISP = {
  bore: { rest: 0.024, every: 1 / 26, life: 1.65, w0: 0.0035, w1: 0.042, alpha: 1.25, lift: 0.34, turb: 0.070, wind: 0.34, drag: 2.6 },
  port: { rest: 0.018, every: 1 / 30, life: 1.0, w0: 0.0022, w1: 0.026, alpha: 0.8, lift: 0.30, turb: 0.055, wind: 0.25, drag: 3 },
  case: { rest: 0.014, every: 1 / 200, life: 0.42, w0: 0.0022, w1: 0.018, alpha: 1.7, lift: 0.2, turb: 0.17, wind: 0.2, drag: 9 },
};

export function createMuzzleFx(ctx) {
  const { bus, scene, viewmodel: vm } = ctx, V3 = (x, y, z) => new THREE.Vector3(x, y, z), lit = createLit(ctx), P = createParticles(ctx, { capacity: 900, layer: 1, lit }), flash = createFlash(ctx, { lit }), wisps = createWisps(ctx, { lit });
  const light = new THREE.PointLight('#ffb066', 0, 45, 1.35); light.layers.enable(1); light.name = 'fx:muzzle'; scene.add(light); // exists from the start: the light count never changes
  const frames = { tip: new THREE.Matrix4(), gun: new THREE.Matrix4() }, wind = V3(), W = lit.W, a = V3(), b = V3(), c = V3(), d = V3(), q = new THREE.Quaternion();
  let nearGround = 1, pulse = 0, pulseAge = 9, peak = 0, fouling = 0, residue = 0, sinceShot = 9, dev = null, dark = 0, sunVis = 1, sunTest = 0, boreStrand = null, portStrand = null, canStrand = null, gapZ = 0, floorY = 0, magPos = V3(1e9, 0, 0), magVel = V3(), caseGate = 0, portWarm = 0;
  const fx = { particles: P, wisps, flash, light, lit, presets: T, wispPresets: WISP, get fouling() { return fouling; }, get dev() { return dev; }, casings: null, update,
    /** every cartridge's case plus one drawn frame of flash, smoke and wisps: neither the first shot nor the first switch of calibre may hitch. Runs by itself if nobody calls it. */
    prewarm() { warmed = true; for (const c in CALIBERS) fx.casings.prewarm(c); fx.casings.kindOf('link'); warmDraw(ctx, [P.mesh, flash.mesh, wisps.mesh, ...fx.casings.meshes()]); } }; let warmed = false;
  fx.casings = createCasings(ctx, { onEject: smokingCase });

  /* ---------- helpers in the muzzle's frame ---------- */
  const local = (out, x, y, z, m = frames.tip) => out.set(x, y, z).applyMatrix4(m), dirW = (out, x, y, z, m = frames.tip) => out.set(x, y, z).transformDirection(m);
  function puff(p, x, y, z, dx, dy, dz, speed, size, alpha, life, delay, color, m = frames.tip) { local(a, x, y, z, m); dirW(b, dx, dy, dz, m); const v = ctx.player?.velocity; P.spawn(p, a.x, a.y, a.z, b.x * speed + (v ? v.x * 0.5 : 0), b.y * speed, b.z * speed + (v ? v.z * 0.5 : 0), size, alpha, life, delay, color); }
  function sync() { if (!vm.model) return false; const t = vm.model.muzzleTip; t.updateWorldMatrix(true, false); frames.tip.copy(t.matrixWorld); vm.clipNode.children[0].updateWorldMatrix(true, false); frames.gun.copy(vm.clipNode.children[0].matrixWorld); return true; }

  /* ---------- the shot ---------- */
  bus.on('weapon:equip', ({ stats }) => { dev = deviceOf(stats); fouling = residue = 0; boreStrand = portStrand = canStrand = null; for (const s of wisps.strands) s.src = null; fx.casings.prewarm(stats.caliber); if (stats.weapon.action === 'belt') fx.casings.kindOf('link'); gapZ = 0; if (stats.weapon.action === 'revolver' && vm.model?.parts.cylinder) { sync(); const i = new THREE.Matrix4().copy(frames.gun).invert(), g = new THREE.Box3(); vm.model.parts.cylinder.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); g.union(new THREE.Box3().copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(i, o.matrixWorld))); } }); gapZ = g.min.z; } });

  bus.on('weapon:fire', ({ stats }) => {
    if (!sync()) return; dev = deviceOf(stats); const jets = jetsOf(dev), sup = dev.suppressed, first = sinceShot > 6, H = ctx.handling; sinceShot = 0; const G = dev.gas; fouling += (1 - fouling) * 0.055 * G; residue = Math.min(1, residue + 0.16 * G);

    /* flash: powder does not burn the same way twice. A hider kills most shots completely, a bare or short barrel almost never */
    let k = Math.exp(gauss() * 0.30) * (R() < dev.quiet ? rr(0.12, 0.4) : 1); if (sup) k *= first ? 2.4 : rr(0.2, 1); k = Math.min(k, 1.9); const len = dev.len * k, hot = lerp3(7.5, 3.0, dark) * Math.min(1.3, 0.55 + 0.5 * k) * dev.bright, life = dev.life * (0.8 + 0.4 * k), age = R() * 0.18;
    if (len > 0.006) {
      const w = len * 0.30; flash.add(BALL, 'tip', 0, 0, -w * 0.30, 0, 0, 0, w * dev.ball * rr(0.85, 1.25), hot * 1.5, life, { age, rag: 0.9, bias: 0.35 });
      for (const j of jets) { if (R() > j.p) continue; const l = len * j.l * rr(0.55, 1.25), s = Math.sin(j.tilt), jx = gauss() * 0.10, jy = gauss() * 0.10; flash.add(TONGUE, 'tip', Math.cos(j.ang) * j.r, Math.sin(j.ang) * j.r, j.z, (Math.cos(j.ang) * s + jx) * l, (Math.sin(j.ang) * s + jy) * l, -Math.cos(j.tilt) * l, l * j.w * rr(0.75, 1.3), hot * j.k * rr(0.7, 1.2), life * rr(0.75, 1.15), { age, rag: rr(0.8, 1.25) }); }
      // secondary flash: unburnt gas meets air a hand's breadth ahead. It lasts longer, so sometimes the next frame still sees it
      if (R() < dev.second * k) { const z = -len * rr(0.75, 1.15); flash.add(BALL, 'tip', gauss() * len * 0.08, gauss() * len * 0.08 + len * 0.04, z, 0, 0, 0, len * rr(0.42, 0.72), hot * 0.55, life * rr(1.6, 3.6), { age: 0.05, rag: 1.25, bias: -0.25, g: 0.82, b: 0.62 }); }
      flash.add(GLOW, 'tip', 0, 0, -len * 0.4, 0, 0, 0, len * 1.5, hot * lerp3(0.035, 0.09, dark), life, { age, r: 1, g: 0.5, b: 0.2 });
      if (gapZ) for (const s of [-1, 1]) if (R() < 0.85) { const l = 0.075 * rr(0.6, 1.3); flash.add(TONGUE, 'gun', s * 0.007, 0, gapZ, s * l, gauss() * 0.012 + 0.004, -l * 0.18, l * 0.34, hot * 0.55, life * 0.8, { age, rag: 1.2 }); }
      const n = Math.round(dev.sparks * k * rr(0.4, 1.5)); for (let i = 0; i < n; i++) { const j = jets[Math.floor(R() * jets.length)], s = Math.sin(j.tilt), sp = rr(14, 60) * (0.6 + 0.5 * dev.power), h = R() < 0.6 ? 1 : 0.2; puff(T.spark, 0, 0, j.z * R(), Math.cos(j.ang) * s * h + gauss() * 0.10, Math.sin(j.ang) * s * h + gauss() * 0.10, -1 + (h === 1 ? 1 - Math.cos(j.tilt) : 0), sp, rr(0.7, 1.6), 1, rr(0.6, 1.8), 0); }
    }
    pulse = peak = clamp(k * dev.lum, 0, 2.6); pulseAge = 0; light.color.setRGB(1, 0.60 + 0.10 * Math.min(k, 1), 0.27 + 0.10 * Math.min(k, 1)); a.setFromMatrixPosition(frames.tip); nearGround = clamp((a.y - floorAt(a.x, a.z)) / 1.1, 0.22, 1); local(light.position, gauss() * 0.05, 0.05 + gauss() * 0.04, -0.20 - len * 0.7);
    if (ctx.pipeline) ctx.pipeline.flash = Math.max(ctx.pipeline.flash, clamp(pulse * lerp3(0.10, 0.34, dark), 0, 0.75));

    /* gas: a pressure jet that dies within a hand's breadth, then the grey that stays */
    const str = (0.6 + 0.7 * fouling) * Math.min(1.7, Math.max(0.8, Math.sqrt(G))); for (const j of jets) { if (j.gas <= 0 || R() > 0.4 + j.gas) continue; const s = Math.sin(j.tilt); puff(T.jet, Math.cos(j.ang) * j.r, Math.sin(j.ang) * j.r, j.z, Math.cos(j.ang) * s + gauss() * 0.12, Math.sin(j.ang) * s + gauss() * 0.12, -Math.cos(j.tilt), rr(10, 26) * Math.sqrt(G), Math.sqrt(G) * rr(0.8, 1.3), str * j.gas * 0.8, 1, 0); }
    const n = sup ? 1 : 1 + Math.round(G * 1.5); for (let i = 0; i < n; i++) { const j = jets[Math.floor(R() * jets.length)], s = Math.sin(j.tilt) * 0.7; puff(T.smoke, 0, 0, -0.01, Math.cos(j.ang) * s + gauss() * 0.12, Math.sin(j.ang) * s + gauss() * 0.12 + 0.05, -Math.cos(j.tilt * 0.7), rr(1.2, 8) * Math.sqrt(G) * (sup ? 0.35 : 1), rr(0.8, 1.4) * Math.sqrt(G), str * rr(0.7, 1.2), rr(0.8, 1.25), 0.006); }
    if (R() < 0.35 + fouling * 0.6) puff(T.haze, gauss() * 0.05, gauss() * 0.05, -rr(0.1, 0.5) * Math.sqrt(G), gauss() * 0.3, 0.2, -1, rr(0.3, 1.6), rr(0.8, 1.3) * Math.sqrt(G), str * (0.5 + fouling), 1, 0.05);

    /* a can holds the pressure back: it comes out of the action, into the shooter's face */
    if (sup && dev.auto) { const e = vm.model.anchors.ejection; if (e) { a.setFromMatrixPosition(e.matrixWorld).applyMatrix4(inv(frames.gun)); const ex = a.x, ey = a.y, ez = a.z; for (let i = 0; i < 2; i++) puff(T.port, ex, ey, ez, 0.5 + gauss() * 0.3, 0.55 + gauss() * 0.2, 0.85, rr(1.6, 4.2), rr(1.1, 1.9), 0.75 * str, rr(1, 1.6), 0.02 + R() * 0.02, GREY, frames.gun); puff(T.port, 0, 0.022, 0.085, gauss() * 0.4, 0.7, 0.8, rr(0.6, 1.8), rr(1, 1.8), 0.5 * str, 1.5, 0.03, GREY, frames.gun); } }
    if (gapZ) for (const s of [-1, 1]) puff(T.port, s * 0.008, 0, gapZ, s, 0.3 + gauss() * 0.2, gauss() * 0.2, rr(3, 7), 1.5, 1.1, 1.2, 0, GREY, frames.gun);
    kick(G, sup); if (H) portWarm = 0.4;
  });
  const lerp3 = (x, y, t) => x + (y - x) * t, im = new THREE.Matrix4(), inv = (m) => im.copy(m).invert();

  /** muzzle blast on the ground: a ring of dust that runs outward, more in front, much more with a brake */
  function kick(G, sup) {
    a.setFromMatrixPosition(frames.tip); const h = a.y - floorAt(a.x, a.z), reach = (0.50 + 0.38 * Math.sqrt(G)) * dev.blast; if (sup || h > reach || h < -0.1) return; const k = (1 - h / reach) ** 1.5, y = a.y - h, s = ctx.world.surfaceAt?.(a.x, a.z) ?? 'dirt', hard = floorY > ctx.world.groundHeight(a.x, a.z) + 0.004, col = SOIL[hard ? 'concrete' : s] ?? SOIL.dirt, m = (hard ? 0.3 : s === 'grass' ? 0.55 : s === 'mud' ? 0.4 : 1) * k; dirW(c, 0, 0, -1); c.y = 0; c.normalize(); const x0 = a.x + c.x * 0.12, z0 = a.z + c.z * 0.12;
    const n = Math.round((4 + 9 * G) * (0.4 + 0.6 * k)); for (let i = 0; i < n; i++) { const t = R() * 6.283, ux = Math.cos(t), uz = Math.sin(t), f = 0.55 + 0.6 * Math.max(0, ux * c.x + uz * c.z), sp = rr(1.6, 5.2) * f * Math.sqrt(G) * (0.5 + 0.5 * k); P.spawn(T.dust, x0 + ux * 0.08, y + 0.02, z0 + uz * 0.08, ux * sp, rr(0.15, 0.9) * k, uz * sp, rr(0.7, 1.5) * (0.6 + 0.5 * Math.sqrt(G)), m * rr(0.6, 1.3), rr(0.8, 1.4), R() * 0.02, col); }
    if (!hard) for (let i = 0; i < n * 1.5 * k; i++) { const t = R() * 6.283, sp = rr(0.8, 3.4); P.spawn(T.grit, x0, y + 0.01, z0, Math.cos(t) * sp + c.x, rr(0.6, 2.6) * k, Math.sin(t) * sp + c.z, rr(0.6, 1.9), 1, 1, 0, col); }
  }
  /** cheap: highest box top under the point, or the ground */
  function floorAt(x, z) { return floorKey(x, z) ? floorY : ctx.world.groundHeight(x, z); }
  let fx0 = 1e9, fz0 = 1e9; function floorKey(x, z) { if (Math.abs(x - fx0) + Math.abs(z - fz0) > 0.35) { fx0 = x; fz0 = z; floorY = floorHeight(ctx, x, z); const y = (ctx.player?.position.y ?? 0) + 0.35; for (const o of ctx.world.colliders) { if (o.off) continue; const dx = x - o.center[0], dz = z - o.center[2], t = o.center[1] + o.half[1]; if (t > floorY && t < y && Math.abs(dx * o.cos - dz * o.sin) < o.half[0] && Math.abs(dx * o.sin + dz * o.cos) < o.half[2]) floorY = t; } } return Math.abs(x - fx0) + Math.abs(z - fz0) < 3; }

  /* ---------- the action ---------- */
  bus.on('weapon:eject', (e) => {
    fx.casings.throwCase(e); const act = dev?.action; if (act === 'revolver') return; a.copy(e.pos); d.copy(e.vel).normalize(); const pv = ctx.player?.velocity, n = act === 'pump' || act === 'bolt' ? 2 : 1, str = (0.6 + 0.7 * fouling) * (dev?.suppressed ? 1.5 : 1);
    for (let i = 0; i < n; i++) { const s = rr(0.8, 2.6); P.spawn(T.port, a.x, a.y, a.z, d.x * s + (pv?.x ?? 0), d.y * s + 0.35, d.z * s + (pv?.z ?? 0), rr(0.8, 1.4), str * rr(0.6, 1.1), rr(0.8, 1.4), 0, GREY); }
    if (act === 'belt' && vm.model) { sync(); local(b, 0.034, 0.004, -0.115, frames.gun); dirW(c, 0.86, 0.34 + gauss() * 0.12, 0.10 + gauss() * 0.12, frames.gun).multiplyScalar(rr(1.7, 2.5)); if (pv) c.add(pv); fx.casings.throwLink({ pos: b, quat: q.setFromRotationMatrix(frames.gun), vel: c }); }
  });
  /** the last few cases carry a strand of smoke out of their mouths */
  function smokingCase(body, spent) {
    if (!spent || !body.o.mouth || dev?.action === 'revolver') return; const slow = ctx.timeScale < 0.6; if (!slow && caseGate > 0 ) return; caseGate = 0.16; const born = body.age, big = body.cal === '12ga' || body.cal === '338' ? 1.5 : 1;
    wisps.start(WISP.case, (p, v) => { if (body.age < born || body.age > 0.62 || body.hits > 1) return -1; const slow = ctx.timeScale < 0.6; v.set(0, 0, -1).applyQuaternion(body.q); p.copy(body.p).addScaledVector(v, slow ? -body.o.mouth : 0); v.multiplyScalar(slow ? 0.35 : 0.04).addScaledVector(body.v, 0.22); /* a tumbling mouth draws a zigzag: at full speed the trail follows the flight and is barely there */ return big * (1 - body.age / 0.62) * (slow ? 1 : 0.05); });
  }
  bus.on('weapon:mech', ({ type, model }) => { if (type === 'magDrop') fx.casings.dropMag(model, magVel); if (type === 'boltBack' && residue > 0.05 && sync()) { const e = vm.model.anchors.ejection; if (e) { a.setFromMatrixPosition(e.matrixWorld); dirW(b, 0.7, 0.6, 0.1, frames.gun); for (let i = 0; i < 2; i++) P.spawn(T.port, a.x, a.y, a.z, b.x * rr(0.3, 1), b.y * rr(0.3, 1), b.z, rr(0.9, 1.5), 0.8 * residue + 0.2, 1.3, R() * 0.05, GREY); } } });

  /* ---------- frame ---------- */
  const boreSrc = (p, v) => { if (!sync()) return -1; const h = ctx.handling?.heat ?? 0, s = sinceShot > 0.09 ? clamp(residue * 0.9 + smooth((h - 0.10) / 0.5) * 0.85) : 0; if (s < 0.03) return -1; p.setFromMatrixPosition(frames.tip); dirW(v, 0, 0, -1).multiplyScalar(0.05 + 0.25 * residue); v.y += 0.05; return s; };
  const canSrc = (p, v) => { if (!sync()) return -1; const h = ctx.handling?.heat ?? 0, s = smooth((h - 0.28) / 0.5) * 0.7; if (s < 0.02) return -1; local(p, 0, 0.012, 0.10 + 0.03 * Math.sin(ctx.time * 0.7)); v.set(0, 0.12, 0); return s; };
  const portSrc = (p, v) => { const e = vm.model?.anchors.ejection; if (!e || portWarm <= 0) return -1; e.updateWorldMatrix(true, false); p.setFromMatrixPosition(e.matrixWorld); v.set(0, 0.1, 0); return clamp(0.25 + residue) * Math.min(1, portWarm); };

  const lamps = [null, null, null];
  function light_(dt) {
    const env = ctx.env; if (!env) return; const p = ctx.camera.position, su = env.sun; dark = env.preset === 'night' ? 1 : env.preset === 'dusk' ? 0.75 : env.preset === 'golden' ? 0.12 : 0; W.sun.copy(env.sunDir);
    if ((sunTest -= ctx.realDt || dt) <= 0 && (P.count || sinceShot < 1)) { sunTest = 0.3; a.setFromMatrixPosition(frames.tip); fx.sunTarget = ctx.world.raycast(a, env.sunDir, 80) ? 0.04 : 1; } sunVis = damp(sunVis, fx.sunTarget ?? 1, 6, dt);
    const r = env.fogColor, roof = p.x > -16.4 && p.x < 16.4 && p.z > -0.5 && p.z < 7.2 ? 0.8 : 1, g = (ctx.scene.environmentIntensity ?? 1) * lerp3(1.65, 1.1, dark) * roof, U = lit.u, si = su.intensity / Math.PI * sunVis; U.uAmb.value.set(r.r * g, r.g * g, r.b * g); U.uAmbLo.value.copy(U.uAmb.value).multiplyScalar(0.55); U.uSunC.value.set(su.color.r * si, su.color.g * si, su.color.b * si);
    let lx = 0; lamps[0] = env.floods?.[0]; lamps[1] = env.floods?.[1]; lamps[2] = env.lamp; for (const l of lamps) if (l && l.intensity > 0) lx += l.intensity / Math.PI * 0.5 / Math.pow(Math.max(1, l.position.distanceTo(p)), l.decay); if (lx > 0) { U.uAmb.value.x += lx; U.uAmb.value.y += lx * 0.70; U.uAmb.value.z += lx * 0.40; U.uAmbLo.value.addScalar(lx * 0.3); }
    const H = ctx.handling, t = vm.model?.tactical?.light; if (H?.lightOn && t?.getWorldPosition) { t.getWorldPosition(W.beamP); t.getWorldQuaternion(q); W.beamD.set(0, 0, -1).applyQuaternion(q); U.uBeamC.value.set(1, 0.98, 0.92).multiplyScalar(0.9); } else U.uBeamC.value.set(0, 0, 0);
  }

  function update(dt) {
    if (!warmed) fx.prewarm(); const ok = sync(), H = ctx.handling; if (dt > 0) { sinceShot += dt; caseGate -= dt; fouling *= Math.exp(-dt / 5); residue *= Math.exp(-dt / 1.7); }
    const m = vm.model?.parts.magazine; if (m && dt > 0) { m.getWorldPosition(a); if (magPos.distanceToSquared(a) < 0.25) magVel.lerp(b.copy(a).sub(magPos).divideScalar(dt).clampLength(0, 4), 0.5); magPos.copy(a); }
    if (ctx.env) { a.setFromMatrixPosition(frames.tip); ctx.env.windAt(a, ctx.time, wind); } light_(dt);
    if (ok && dt > 0 && H?.stats) {
      if (!(boreStrand?.src) && sinceShot > 0.12 && sinceShot < 30 && residue + smooth((H.heat - 0.1) / 0.5) > 0.12) boreStrand = wisps.start(WISP.bore, boreSrc);
      if (!(canStrand?.src) && H.heat > 0.36) canStrand = wisps.start(WISP.bore, canSrc);
      const open = (vm.open ?? 0) > 0.6 && !vm.cyc && dev?.action !== 'belt' && dev?.action !== 'revolver'; if (open && residue > 0.03) { if (!(portStrand?.src)) portStrand = wisps.start(WISP.port, portSrc); portWarm = Math.max(portWarm, 0.3); } portWarm -= dt * 0.4;
    }
    // the light outlives the visible flame by a little: afterglow of the gas, and it keeps a 60 Hz frame from missing it
    pulseAge += pulseAge === 0 ? 1e-9 : dt; const e = pulseAge < 1e-6 ? 1 : Math.exp(-pulseAge / 0.0055); if (pulse > 0) { light.intensity = peak * e * lerp3(3.4, 3.2, dark) * nearGround; local(W.flash, 0, 0, -0.04); { const f = peak * e * lerp3(0.32, 0.16, dark); lit.u.uFlashC.value.set(light.color.r * f, light.color.g * f, light.color.b * f); } if (e < 0.004) { pulse = 0; light.intensity = 0; lit.u.uFlashC.value.set(0, 0, 0); } }
    flash.update(dt, frames); P.update(dt, wind, floorAt); wisps.update(dt, wind); fx.casings.update(dt);
  }
  return fx;
}
