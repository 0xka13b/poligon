// The air of the bazaar: dry wind over roofs, cloth, a generator two streets away, a dog. Same shape as createAmbience in audio/foley-ambience.js, same rendered voices.
import * as THREE from 'three';
import { clamp, damp, lerp } from '../../core/math.js';
const rnd = (a, b) => a + Math.random() * (b - a), expo = (m) => Math.min(m * 3.2, m * (0.35 - 0.65 * Math.log(1 - Math.random())));
// places in the town: [x, height over the ground, z]
const GEN = [18, 7.5, -57], CLOTH = [[-15, 3, 40], [9, 3, 30], [39, 3.4, -6], [28, 3.4, -44], [-33, 3, -42], [-34, 3, 24], [0, 3, -40]], DOORS = [[-6, 1.4, -27], [21, 1.6, 9], [-24, 1.5, -40]], SHEETS = [[-20, 6, -12], [12, 6, 4], [34, 6.5, -28], [-34, 6, -26], [6, 6, 42]];
export function createDesertAmbience(ctx, engine, V) {
  const v = new THREE.Vector3(), up = new THREE.Vector3(), wind = new THREE.Vector3(), cam = () => ctx.camera.position, later = [], T = {}; let L = null, gust = 0, tick = 0, clock = 0, gate = null, gateF = null, near = null, ci = -1;
  const A = { gust: 0, enclosed: 0, log: [] }, world = ([x, y, z]) => new THREE.Vector3(x, (ctx.world?.groundHeight?.(x, z) ?? 0) + y, z), cloth = CLOTH.map(world);
  const far = (name, az, o = {}) => { v.set(Math.sin(az), 0.06, -Math.cos(az)).multiplyScalar(120).add(cam()); return V.play(name, { pos: v.clone(), ref: 1e5, rolloff: 0, cat: 'amb', vary: 0.07, ...o }); };
  const after = (t, fn) => later.push({ t: clock + t, fn }), every = (key, mean, first, fn) => { T[key] ??= clock + first; if (clock >= T[key]) { T[key] = clock + expo(mean); fn(); } };
  function start(ac) {
    gate = ac.createGain(); gate.gain.value = 0; gateF = ac.createBiquadFilter(); gateF.type = 'lowpass'; gateF.Q.value = 0.3; gateF.frequency.value = V.cut(18000); gate.connect(gateF).connect(engine.ambient); V.ambOut = gate; near = ac.createGain(); near.gain.value = 0; near.connect(engine.ambient);
    L = { low: V.loop('wind.low'), mid: V.loop('wind.mid'), sand: V.loop('wind.grass'), buffet: V.loop('wind.buffet', { bus: 'out' }), whistle: V.loop('wind.whistle'), room: V.loop('room.tone', { bus: 'out' }), gen: V.loop('generator', { pos: new THREE.Vector3(...GEN), ref: 3.5, rolloff: 1.1, lowpass: 2600 }), flag: V.loop('flag', { pos: cloth[0], ref: 2, rolloff: 1.4, near: false }), cricket: V.loop('cricket', { pos: world([-8, 0.3, 46]), ref: 4, rolloff: 1.1, lowpass: 9000 }) };
  }
  function mixer(dt) {
    const env = ctx.env, c = cam(), S = ctx.settings.data; up.copy(c); up.y += 6; if (env?.windAt) env.windAt(up, ctx.time, wind); else wind.set(2, 0, 0); const prev = gust; gust = damp(gust, clamp(Math.hypot(wind.x, wind.z) / 7, 0, 1.4), 3, dt);
    const rise = Math.max(0, (gust - prev) / Math.max(dt, 0.01)), k = (A.gust = gust), en = (A.enclosed = damp(A.enclosed, ctx.gunshots?.space?.enclosed ?? 0, 4, dt)), playing = ctx.state === 'play', air = clamp(engine.ambience / 0.6, 0, 1.5), t = engine.ac.currentTime, dust = env?.preset === 'overcast' ? 1.5 : 1;
    gate.gain.setTargetAtTime(document.hidden ? 0 : (playing ? 1 : 0.42) * (1 - 0.35 * en), t, 0.35); near.gain.setTargetAtTime(document.hidden ? 0 : playing ? 1 : 0.3, t, 0.35); gateF.frequency.setTargetAtTime(V.cut(playing ? lerp(18000, 1000, en ** 0.8) : 1500), t, 0.25);
    L.low.set((0.035 + 0.3 * k ** 1.2) * dust, 0.94 + 0.3 * k); L.mid.set((0.02 + 0.3 * k ** 1.5) * dust, 1.02 + 0.35 * k); L.sand.set((0.004 + 0.13 * k ** 1.7) * dust, 1.35 + 0.2 * k); // sand hiss: the grass voice pitched up and thin
    L.buffet.set(playing && S.cameraMode !== 'clean' ? clamp((k - 0.4) * 0.3, 0, 0.16) * air * (1 - en) : 0, 0.95 + 0.3 * k); L.whistle.set(clamp((k - 0.3) * 0.2, 0, 0.09) * (1 - 0.5 * en), 0.7 + 0.4 * k); L.room.set(playing ? 0.055 * air * clamp((en - 0.35) / 0.5) : 0);
    L.gen.set(0.5, 0.9 + 0.008 * Math.sin(clock * 0.7)); L.cricket.set(env?.isNight || env?.preset === 'dusk' ? 0.12 * clamp(1.2 - 2 * k) : 0, 0.96); let b = 0, bd = 1e9; cloth.forEach((q, i) => { const d = q.distanceToSquared(c); if (d < bd) { bd = d; b = i; } }); if (b !== ci) L.flag.at(cloth[(ci = b)]); L.flag.set(0.42 * clamp((k - 0.1) * 2), 0.62 + 0.4 * k);
    if (playing) events(k, rise, env);
  }
  function events(k, rise, env) {
    const dark = env?.isNight || env?.preset === 'dusk', pick = (a) => world(a[Math.random() * a.length | 0]);
    if (k > 0.22 && rise > 0.1) every('sheet', 9, 3, () => V.play('roof', { pos: pick(SHEETS), gain: 0.1 + 0.4 * k, rate: rnd(0.8, 1.2), ref: 3, cat: 'amb', send: 0.12, vary: 0.12 }));
    if (k > 0.2) every('door', 19, 8, () => V.play('door.creak', { pos: pick(DOORS), gain: 0.14 + 0.16 * k, rate: rnd(0.6, 0.9), ref: 2.2, cat: 'amb', send: 0.1 }));
    every('dog', dark ? 48 : 70, 12, () => { const az = rnd(-3.1, 3.1), n = 1 + (Math.random() * 2.6 | 0); for (let i = 0; i < n; i++) after(i * rnd(1.1, 2.2), () => far('dog', az, { gain: rnd(0.05, 0.12), lowpass: rnd(1100, 1900), send: 0.16, rate: rnd(0.94, 1.08) })); });
    every('can', 44, 18, () => V.play('can.drop', { pos: pick(CLOTH), gain: 0.05 + 0.08 * k, rate: rnd(0.8, 1), ref: 2, cat: 'amb', lowpass: 4200, send: 0.18 }));
    if (!dark) every('tit', 40, 15, () => far('tit', rnd(-3, 3), { gain: rnd(0.02, 0.05), vary: 0.1 }));
  }
  return Object.assign(A, { start, far, after, loops: () => L, update(rdt) { if (!L) return; if (ctx.state === 'play') clock += rdt * (ctx.timeScale ?? 1); for (let i = later.length - 1; i >= 0; i--) if (clock >= later[i].t) later.splice(i, 1)[0].fn(); tick += rdt; if (tick > 0.07) { mixer(tick); tick = 0; } } });
}
