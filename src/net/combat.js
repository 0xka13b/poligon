// Local presentation only. Damage, scores and respawns arrive from the server.
import { separate } from './separate.js';
import * as THREE from 'three';
import { WEAPONS, computeStats } from '../data/weapons.js';
import { rk4, dragTable, dragFactor } from '../ballistics/drag.js';
import { clamp, rng, DEG } from '../core/math.js';

/** When and where a supersonic bullet is heard: s = metres flown at the point whose shock reaches the ear, t = seconds after the shot; null if it never does. s0: closest approach along the path, miss: its distance. */
export function crackAt(s0, miss, v, c = 343) { if (v <= c * 1.01) return null; const s = s0 - miss * c / Math.sqrt(v * v - c * c); return s > 0 ? { s, t: s / v + Math.hypot(s0 - s, miss) / c } : null; }

// ------------------------------------------------------------------ game
const V = () => new THREE.Vector3(), THICK = { head: 0.18, torso: 0.25, limb: 0.1 }, FROZEN = new Set(['forward', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'prone', 'leanL', 'leanR', 'fire', 'ads', 'reload', 'inspect', 'magCheck', 'fireMode']);
const SOUND = { grass: 'dirt', sand: 'sandbag', steel: 'thick', paper: null, water: 'mud', flesh: 'fabric' }, NP = 24, TS = 1 / 20, FLIGHTS = 64, PELLETS = 6;

export function createCombat(ctx, net) {
  const { world, bus } = ctx, me = net.me, S = new Map(), sec = () => performance.now() / 1000, a = V(), b = V(), e = V(), offs = [];
  const on = (n, f) => offs.push(bus.on(n, f));

  // Local projectiles still stop at the rendered body for impact effects.
  function solid(s, v) { if (s.solid === v) return; s.solid = v; for (const m of s.boxes) if (v) world.addShootable(m, { surface: 'fabric', thickness: THICK[m.userData.zone] ?? 0.2, target: s.target }); else world.removeShootable(m); }
  function add(peer) {
    const boxes = peer.avatar.hitboxes;
    for (const m of boxes) { m.userData.ownHoles = m.userData.noDecal = true; m.userData.peer = peer.id; }
    S.set(peer.id, { peer, boxes, solid: false, target: { kind: 'player', id: peer.id, position: peer.avatar.root.position } });
  }
  function remove(id) { const s = S.get(id); if (s) { solid(s, false); S.delete(id); } }

  function hurt(h) {
    const k = ctx.player.kick, sc = Math.min(1, h.dmg / 40); k.pitch += (0.6 + 1.6 * sc) * DEG * (h.zone === 'head' ? 1.5 : 1); k.roll += (Math.random() < 0.5 ? -1 : 1) * 2.2 * sc * DEG; k.yaw += (Math.random() - 0.5) * 1.6 * sc * DEG;
    ctx.foley?.play?.('hit.fabric', { gain: 0.5 + 0.3 * sc, cat: 'body' }); ctx.foley?.play?.('handbump', { gain: 0.25 * sc, cat: 'body' });
  }
  // a dead man may look around but not act
  const { held, pressed } = ctx.input; ctx.input.held = (k) => (me.alive || !FROZEN.has(k)) && held(k); ctx.input.pressed = (k) => (me.alive || !FROZEN.has(k)) && pressed(k);

  on('net:join', ({ id }) => add(net.peers.get(id)));
  on('net:leave', ({ id }) => remove(id));
  on('net:hurt', hurt);
  on('net:death', () => ctx.player.setStance('prone', true));
  on('net:shot', onShot);

  // ---------------------------------------------------------------- their shots: every flight is solved once, on arrival, then only played back
  const stats = new Map(), statsOf = (id, sup) => { const k = id + (sup ? '+' : ''); let s = stats.get(k); if (!s) { s = computeStats(id, sup ? (id === 'mp5' ? { barrel: 'sd' } : { muzzle: 'supp' }) : {}); s.table = dragTable(s.ammo); s.K = dragFactor(s.ammo); stats.set(k, s); voice(k, s); } return s; };
  const still = { x: 0, y: 0, z: 0 }, st = new Float64Array(6), flights = Array.from({ length: FLIGHTS }, () => ({ on: false, p: new Float32Array(NP * 3), end: 0, age: 0, hit: null, dir: V(), energy: 0 })), flashes = Array.from({ length: 12 }, () => ({ on: false, age: 0, p: V(), d: V(), k: 1 })); let fi = 0, li = 0, src = null, bursts = 0;
  const free = (m) => m.userData.peer !== src;
  function fly(o, dir, s) {
    const f = flights[fi]; fi = (fi + 1) % FLIGHTS; f.on = true; f.age = 0; f.hit = null; st[0] = o.x; st[1] = o.y; st[2] = o.z; st[3] = dir.x * s.mv; st[4] = dir.y * s.mv; st[5] = dir.z * s.mv; f.p[0] = o.x; f.p[1] = o.y; f.p[2] = o.z; let len = 0;
    for (let i = 1; i < NP; i++) {
      a.set(st[0], st[1], st[2]); rk4(st, TS / 2, still, s.table, s.K); rk4(st, TS / 2, still, s.table, s.K); b.set(st[0], st[1], st[2]); const L = b.distanceTo(a), h = world.raycast(a, f.dir.subVectors(b, a).divideScalar(L), L, free); f.end = i; if (h) { b.copy(h.point); f.hit = h; f.end = i - 1 + h.distance / L; f.energy = 0.5 * s.ammo.mass * (st[3] ** 2 + st[4] ** 2 + st[5] ** 2); }
      f.p[i * 3] = b.x; f.p[i * 3 + 1] = b.y; f.p[i * 3 + 2] = b.z; len += h ? h.distance : L; if (h || len > 700 || b.y < -30) break;
    }
    return len;
  }
  function onShot(m) {
    const s = S.get(m.id), peer = s?.peer; if (!s || !peer.alive) return; const now = sec(); s.shots = Math.min(6, (s.shots ?? 6) + (now - (s.shotAt ?? now)) * WEAPONS[m.weapon].rpm / 60 * 1.3); s.shotAt = now; if (s.shots < 1) return; s.shots--;
    const o = m.origin, dir = m.dir, T = statsOf(m.weapon, m.suppressed); if (peer.pose && Math.hypot(o.x - peer.pose.x, o.z - peer.pose.z) > 6) return; // nobody fires from where he is not
    peer.avatar?.fire?.(); const fl = flashes[li]; li = (li + 1) % flashes.length; fl.on = true; fl.age = 0; fl.k = m.suppressed ? 0.12 : 1; peer.avatar?.muzzle ? peer.avatar.muzzle(fl.p) : fl.p.copy(o); fl.d.copy(dir);
    src = peer.id; const n = T.ammo.pellets ?? 1; let len = 0; if (n > 1) { const R = rng(m.tick) /* the same cone on every screen */, sd = T.ammo.spreadMoa * DEG / 60 / 3.6; for (let i = 0; i < Math.min(n, PELLETS); i++) len = fly(o, e.set(dir.x + R.gauss() * sd, dir.y + R.gauss() * sd, dir.z + R.gauss() * sd).normalize(), T); } else len = fly(o, dir, T);
    // report: at the muzzle, late by the distance. The crack is a separate sound from a separate place, and comes first
    const ear = ctx.camera.position, dist = ear.distanceTo(fl.p), P = ctx.foley?.play; if (!P) return; const key = `net.${m.weapon}${m.suppressed ? '+' : ''}`;
    P(key, { pos: fl.p, travel: true, gain: m.suppressed ? 0.5 : 1.15, ref: m.suppressed ? 4 : 13, rolloff: 0.8, send: m.suppressed ? 0.1 : 0.3, cat: dist < 60 ? 'shotNear' : 'shotFar', vary: 0.03 });
    const s0 = a.subVectors(ear, o).dot(dir), miss = a.addScaledVector(dir, -s0).length(), v = T.mv * (1 - clamp(s0 * 0.0005, 0, 0.35)); if (s0 < 2 || miss > 14) return; const c = crackAt(s0, miss, v);
    if (c) { if (c.s < len) P('snap', { pos: a.copy(dir).multiplyScalar(c.s).add(o), delay: c.s / v, travel: true, gain: 0.95, ref: 2.5, rolloff: 0.9, send: 0.2, cat: 'air' }); } if (miss < 4 && s0 < len) P('whizz', { pos: a.copy(dir).multiplyScalar(s0).add(o), delay: s0 / v, travel: true, gain: c ? 0.3 : 0.6, rate: c ? 1.25 : 1, ref: 1.6, cat: 'air' });
  }
  // two takes per gun, rendered off the main thread by the same synthesiser as my own gun, played by the capped voices of foley
  let gunner = null, job = 0; const jobs = new Map();
  function voice(k, s) {
    ctx.audio?.onReady((ac) => import('../audio/gun-voices.js').then(({ voiceOf }) => {
      const bank = ctx.foley?.voices?.bank; if (!bank || bank['net.' + k] || disposed) return; if (!gunner) { gunner = new Worker(new URL('../audio/gun-worker.js', import.meta.url), { type: 'module' }); gunner.onmessage = ({ data }) => { const key = jobs.get(data.id); jobs.delete(data.id); if (!data.ch) return; const B = ac.createBuffer(data.ch.length, data.ch[0].length, ac.sampleRate); data.ch.forEach((c, i) => B.copyToChannel(c, i)); (bank[key] ??= []).push(B); }; }
      for (let t = 1; t <= 2; t++) { jobs.set(++job, 'net.' + k); gunner.postMessage({ id: job, kind: 'shot', v: voiceOf(s), take: t, sr: ac.sampleRate }); }
    }).catch((x) => console.warn('[net] gun voice', x)));
  }
  // streaks and flashes share one draw call and the tracer material that is already compiled
  let pool = null, disposed = false; import('../fx/impact-gl.js').then(({ Pool, quad }) => { if (disposed) return; pool = new Pool(quad(), FLIGHTS + 24, { iA: 4, iB: 4, iC: 4 }, ctx.impactFx.tracers.streaks.mesh.material, { order: 14, name: 'net:shots' }); ctx.scene.add(pool.mesh); });
  function line(p, q, w, r, g, bl, k) { const o = pool.alloc(Infinity), D = pool.data; D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = w; D[o + 4] = q.x; D[o + 5] = q.y; D[o + 6] = q.z; D[o + 7] = 0; D[o + 8] = r; D[o + 9] = g; D[o + 10] = bl; D[o + 11] = k; }
  const along = (f, t, out) => { const i = Math.min(t | 0, Math.ceil(f.end) - 1), u = Math.min(1, (t - i) / Math.min(1, f.end - i)), p = f.p, j = i * 3; return out.set(p[j] + (p[j + 3] - p[j]) * u, p[j + 1] + (p[j + 4] - p[j + 1]) * u, p[j + 2] + (p[j + 5] - p[j + 2]) * u); };
  function land(f) {
    const h = f.hit; f.hit = null; if (!h || bursts >= 3) return; const far = h.point.distanceTo(ctx.camera.position); if (far > 260) return; bursts++; const k = h.surface;
    ctx.impactFx.burst(h.object.name.startsWith('terrain') ? world.surfaceAt?.(h.point.x, h.point.z) ?? k : k, h.point, h.normal, { dir: f.dir, energy: f.energy }); const n = k in SOUND ? SOUND[k] : k; if (n && far < 90 && !ctx.foley?.voices?.crowd('net' + n, 2)) ctx.foley?.play(`hit.${n}`, { pos: h.point, travel: true, gain: 0.7, ref: 4, rolloff: 0.8, cat: 'impact' });
  }
  function drawShots(dt) {
    bursts = 0; if (pool) pool.head = pool.high = 0; const x = 1 / Math.max(0.4, ctx.env?.exposure ?? 1); let n = 0;
    for (const f of flights) { if (!f.on) continue; const t0 = f.age / TS; f.age += dt; const t = Math.min(f.age / TS, f.end); if (t0 >= f.end) { f.on = false; continue; } if (pool) { line(along(f, t, a), along(f, Math.max(0.05, Math.min(t0, t - 0.2)), b), 0.015, 1.3, 0.85, 0.5, 2.2 * x); n++; } if (f.age / TS >= f.end) land(f); }
    for (const f of flashes) { if (!f.on) continue; if (f.age > 0.03) { f.on = false; continue; } const k = f.k * (1 - f.age / 0.05); f.age += Math.max(dt, 1e-3); if (pool) { line(b.copy(f.p).addScaledVector(f.d, 0.35 * f.k), f.p, 0.16 * f.k + 0.02, 1.5, 0.8, 0.35, 45 * k * x); line(f.p, f.p, 0.3 * f.k, 1.5, 0.6, 0.2, 14 * k * x); n += 2; } }
    if (pool) { pool.until = n ? Infinity : -1; pool.flush(0); }
  }

  function update(dt) {
    for (const s of S.values()) {
      const q = s.peer.pose;
      solid(s, !!q && s.peer.alive);
      if (q && q.weapon !== s.held) { s.held = q.weapon; statsOf(q.weapon, false); }
    }
    if (me.alive && ctx.state === 'play') separate(ctx.player, net.peers.values(), me.id, dt);
    drawShots(dt);
  }
  function dispose() { disposed = true; for (const id of [...S.keys()]) remove(id); for (const f of offs) f(); ctx.input.held = held; ctx.input.pressed = pressed; gunner?.terminate(); if (pool) { ctx.scene.remove(pool.mesh); pool.geo.dispose(); } if (!me.alive) { me.alive = true; ctx.player.setStance('stand', true); } }
  for (const p of net.peers.values()) add(p);
  return { update, dispose };
}
