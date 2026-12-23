// The air of the proving ground: wind that follows the same gusts as the flags, machines, animals, and a war somewhere behind the ridge.
import * as THREE from 'three';
import { LAYOUT } from '../world/layout.js';
import { clamp, damp, lerp } from '../core/math.js';
const rnd = (a, b) => a + Math.random() * (b - a), expo = (m) => Math.min(m * 3.2, m * (0.35 - 0.65 * Math.log(1 - Math.random())));
const HQ = [15.5, 1.3, 25], GEN = [23.6, 0.7, 27], FIRE = [75.6, 1.9, -58.1], CONCERTINA = [[38, -88.6, 62, -87.4], [64.5, -87.6, 91, -86.2], [32.5, -66, 44.5, -69], [30.5, -2.5, 30.5, 5]], CROWS = [62, 14, -70], KH = LAYOUT.killhouse;

export function createAmbience(ctx, engine, V) {
  const { bus } = ctx, G = ctx.world, v = new THREE.Vector3(), up = new THREE.Vector3(), wind = new THREE.Vector3(), cam = () => ctx.camera.position, later = [], T = {}; let L = null, gust = 0, gustSlow = 0, tick = 0, clock = 0, gate = null, gateF = null, near = null, flagI = -1, roofT = 0;
  const A = { gust: 0, enclosed: 0, log: [] };
  const world = ([x, y, z]) => new THREE.Vector3(x, (ctx.world?.groundHeight?.(x, z) ?? 0) + y, z);
  /** a sound from the horizon: direction only. az 0 = downrange, positive to the right */
  const far = (name, az, o = {}) => { v.set(Math.sin(az), 0.06, -Math.cos(az)).multiplyScalar(120).add(cam()); return V.play(name, { pos: v.clone(), ref: 1e5, rolloff: 0, cat: 'amb', vary: 0.07, ...o }); };
  const after = (t, fn) => later.push({ t: clock + t, fn });
  const every = (key, mean, first, fn) => { T[key] ??= clock + first; if (clock >= T[key]) { T[key] = clock + expo(mean); fn(); } };

  function start(ac) {
    gate = ac.createGain(); gate.gain.value = 0; gateF = ac.createBiquadFilter(); gateF.type = 'lowpass'; gateF.Q.value = 0.3; gateF.frequency.value = V.cut(18000); gate.connect(gateF).connect(engine.ambient); V.ambOut = gate; near = ac.createGain(); near.gain.value = 0; near.connect(engine.ambient); // near: under the same roof as the listener, so not muffled by it
    const pt = (o, ref) => ({ pos: world(o), ref, rolloff: 1.25, lowpass: 9000 });
    L = { low: V.loop('wind.low'), mid: V.loop('wind.mid'), grass: V.loop('wind.grass'), buffet: V.loop('wind.buffet', { bus: 'out' }), whistle: V.loop('wind.whistle'), room: V.loop('room.tone', { bus: 'out' }), gen: V.loop('generator', pt(GEN, 2.6)), fire: V.loop('fire', pt(FIRE, 2.4)), flag: V.loop('flag', { pos: world([-16.9, 4.4, -1.4]), ref: 2, rolloff: 1.3, near: false }), cricket: V.loop('cricket', pt([-26, 0.1, 9], 3)) };
  }
  bus.on('horizon:flash', ({ delay = 9, azimuth = 0, power = 1, distance = 3000 }) => after(delay, () => far('artillery', azimuth, { gain: clamp(0.27 * power * (3000 / distance) ** 0.5, 0.09, 0.32), rate: rnd(0.85, 1.1) })));

  function mixer(dt) {
    const env = ctx.env, c = cam(), S = ctx.settings.data, t = ctx.time; up.copy(c); up.y += 6; if (env?.windAt) env.windAt(up, t, wind); else wind.set(2, 0, 0);
    const raw = clamp(Math.hypot(wind.x, wind.z) / 7, 0, 1.4), prev = gust; gust = damp(gust, raw, 3, dt); gustSlow = damp(gustSlow, raw, 0.35, dt); const rise = Math.max(0, (gust - prev) / Math.max(dt, 0.01)), k = (A.gust = gust), en = (A.enclosed = damp(A.enclosed, ctx.gunshots?.space?.enclosed ?? 0, 4, dt)), out = 1 - en, playing = ctx.state === 'play', cam2 = S.cameraMode !== 'clean', air = clamp(engine.ambience / 0.6, 0, 1.5);
    const low = c.y - (ctx.world?.groundHeight?.(c.x, c.z) ?? 0) < 0.9, trench = G?.groundHeight ? clamp((0 - (c.y - 1.68)) / 1.4) : 0, shelter = 1 - 0.55 * trench; // below the parapet the wind goes over your head
    gate.gain.setTargetAtTime(document.hidden ? 0 : (playing ? 1 : 0.42) * (1 - 0.35 * en), engine.ac.currentTime, 0.35); near.gain.setTargetAtTime(document.hidden ? 0 : playing ? 1 : 0.3, engine.ac.currentTime, 0.35); gateF.frequency.setTargetAtTime(V.cut(playing ? lerp(18000, 1100, en ** 0.8) : 1500), engine.ac.currentTime, 0.25);
    L.low.set((0.03 + 0.36 * k ** 1.2) * (1 + 0.5 * trench), 0.88 + 0.3 * k); L.mid.set((0.014 + 0.36 * k ** 1.5) * shelter, 0.85 + 0.35 * k); L.grass.set((0.018 + 0.42 * k ** 1.6) * (low ? 1.7 : 1) * shelter, 0.92 + 0.16 * k);
    L.buffet.set(playing && cam2 ? clamp((k - 0.34) * 0.4, 0, 0.22) * air * out * shelter : 0, 0.9 + 0.3 * k); L.whistle.set(clamp((k - 0.4) * 0.16, 0, 0.07), 0.8 + 0.45 * k); L.room.set(playing ? 0.05 * air * clamp((en - 0.35) / 0.5) : 0.0);
    L.gen.set(0.42, 1 + 0.006 * Math.sin(clock * 0.7)); L.fire.set(1.15, 1 + 0.08 * k); L.cricket.set(env?.isNight ? 0.09 * clamp(1.2 - 2 * k) : 0, 0.9);
    const F = ctx.structures?.flags?.positions; if (F) { let b = 0, bd = 1e9; for (let i = 0; i < F.length; i++) { const d = F[i].distanceToSquared(c); if (d < bd) { bd = d; b = i; } } if (b !== flagI) { flagI = b; L.flag.at(F[b]); } L.flag.set(0.75 * clamp((k - 0.12) * 2.2) , 0.8 + 0.55 * k); }
    if (playing) events(k, rise, en, env, c);
  }
  function events(k, rise, en, env, c) {
    const night = !!env?.isNight, preset = env?.preset ?? 'overcast', F = LAYOUT.firingLine, shed = c.z > F.z[0] - 5 && c.z < F.z[1] + 6 && Math.abs(c.x) < 26;
    if (shed && k > 0.3 && rise > 0.12 && clock > roofT) { roofT = clock + rnd(1.2, 5); V.play('roof', { pos: new THREE.Vector3(rnd(-15, 15), 2.95, rnd(0.2, 6.6)).lerp(up.set(c.x, 2.95, 3), 0.35), gain: 0.12 + 0.6 * k, ref: 2.2, cat: 'amb', bus: near, send: 0.05, vary: 0.12 }); }
    if (Math.abs(c.x - (KH.x[0] + KH.x[1]) / 2) < 26 && Math.abs(c.z + 32) < 26 && k > 0.35 && rise > 0.12 && clock > roofT) { roofT = clock + rnd(3, 9); V.play('door.creak', { pos: new THREE.Vector3(rnd(...KH.x), 2.2, rnd(...KH.z)), gain: 0.18, rate: rnd(0.6, 0.85), ref: 2, cat: 'amb', bus: near }); }
    every('wire', 7 - 4 * clamp(k), 3, () => { const w = CONCERTINA[(Math.random() * 4) | 0], u = Math.random(), p = world([lerp(w[0], w[2], u), 0.6, lerp(w[1], w[3], u)]); if (p.distanceTo(c) < 45 && k > 0.2) V.play('wire', { pos: p, gain: 0.1 + 0.2 * k, ref: 2, cat: 'amb', vary: 0.15 }); });
    every('radio', 17, 6, () => { const p = world(HQ); if (p.distanceTo(c) < 60) { const n = Math.random() < 0.45 ? 2 : 1; for (let i = 0; i < n; i++) after(i * rnd(2.6, 3.6), () => V.play('radio', { pos: p, gain: 0.4, ref: 2.4, rolloff: 1.1, cat: 'amb', bus: near, rate: i ? 1.06 : 0.97, vary: 0.03 })); } });
    every('guns', 24, 9, () => { const az = rnd(-1.15, 1.15), g = rnd(0.12, 0.4), n = 1 + (Math.random() * 2.4 | 0); for (let i = 0; i < n; i++) after(i * rnd(0.9, 2.4), () => far('farburst', az + rnd(-0.04, 0.04), { gain: g * rnd(0.7, 1.1), rate: rnd(0.9, 1.08), lowpass: rnd(480, 900) })); if (Math.random() < 0.3) after(rnd(2.5, 5), () => far('farburst', az + rnd(0.2, 0.5), { gain: g * 0.7, rate: 0.8, lowpass: 520 })); }); // someone answers
    every('shelling', 58, 20, () => { const az = rnd(-1.4, 1.4); far('artillery', az, { gain: rnd(0.05, 0.18), rate: rnd(0.8, 1.05) }); });
    if (!night && preset !== 'dusk') { every('crow', 30, 7, () => { const near = Math.random() < 0.4; if (near) V.play('crow', { pos: world(CROWS).add(up.set(rnd(-18, 18), rnd(-4, 6), rnd(-15, 15))), gain: 0.8, ref: 7, rolloff: 0.7, cat: 'amb', send: 0.12, vary: 0.08 }); else far('crow', rnd(-3, 3), { gain: rnd(0.05, 0.13), lowpass: 2600, send: 0.05, vary: 0.1 }); }); every('tit', 27, 12, () => far('tit', rnd(1.7, 4.5), { gain: rnd(0.03, 0.08), vary: 0.08 })); }
    if (night || preset === 'dusk') { every('owl', night ? 55 : 95, 14, () => far('owl', rnd(1.2, 5), { gain: rnd(0.06, 0.14), lowpass: 1500, send: 0.1 })); every('dog', 75, 30, () => far('dog', rnd(2.4, 3.9), { gain: rnd(0.05, 0.11), lowpass: 1300, send: 0.1 })); }
  }
  A.start = start; A.far = far; A.after = after; A.loops = () => L;
  A.update = (rdt) => { if (!L) return; if (ctx.state === 'play') clock += rdt * (ctx.timeScale ?? 1); for (let i = later.length - 1; i >= 0; i--) if (clock >= later[i].t) later.splice(i, 1)[0].fn(); tick += rdt; if (tick > 0.07) { mixer(tick); tick = 0; } };
  return A;
}
