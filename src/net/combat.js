// Hits, damage, death, respawn, scores and what other players' shots look and sound like.
// The shooter decides what was hit (its own ballistics against the avatars it sees), the victim owns its hp and announces its own death.
import * as THREE from 'three';
import { WEAPONS, computeStats } from '../data/weapons.js';
import { AMMO } from '../data/calibers.js';
import { rk4, dragTable, dragFactor } from '../ballistics/drag.js';
import { clamp, rng, DEG } from '../core/math.js';

// ------------------------------------------------------------------ pure maths, tested in node
export const ZONE_K = { head: 4, torso: 1, limb: 0.6 }, HP = 100, RESPAWN = 3, PROTECT = 1.5;
/** Damage of one projectile that arrives with `energy` joules: 9 mm ~21, 5.56 ~32, 7.62 ~53, .338 > 100, a 00 pellet ~15. A rifle bullet in the head always kills. */
export function damage(energy, zone = 'torso', expand = 0) {
  if (!(energy > 0)) return 0; const d = (16 * (1 - Math.exp(-energy / 150)) + 0.0072 * energy + 1.95e-6 * energy * energy) * (1 + 0.25 * expand) * (ZONE_K[zone] ?? 1); return zone === 'head' && energy > 660 ? Math.max(HP, d) : d;
}
/** The most one trigger pull of this weapon can do to a zone, with any barrel and ammunition */
export const maxDamage = (id, zone) => { const w = WEAPONS[id]; let m = 0; for (const a of Object.values(AMMO[w.caliber])) { const v = (a.v ?? w.mv * 1.06 * (a.mv ?? 1)) * 1.01; m = Math.max(m, damage(0.5 * a.mass * v * v, zone, a.expand) * (a.pellets ?? 1)); } return m; };
/** Damage budget of one shooter: refills at the weapon's rate of fire, holds a little over two shots. */
export function createBudget() {
  let id = null, left = 0, at = 0; return (weapon, zone, dmg, now) => {
    const shot = Math.min(255, maxDamage(weapon, 'head')), cap = shot * 2.2; if (id === null) left = cap; left = Math.min(cap, left + (now - at) * shot * WEAPONS[weapon].rpm / 60 * 1.2); id = weapon; at = now;
    if (!(dmg > 0) || dmg > maxDamage(weapon, zone) * 2 + 1 || dmg > left) return false; left -= dmg; return true;
  };
}
/** The shed and the whole base behind the firing line. Other maps bring their own isSafe. */
export const isSafe = (x, z) => z > -0.75, shed = isSafe;
/** When and where a supersonic bullet is heard: s = metres flown at the point whose shock reaches the ear, t = seconds after the shot; null if it never does. s0: closest approach along the path, miss: its distance. */
export function crackAt(s0, miss, v, c = 343) { if (v <= c * 1.01) return null; const s = s0 - miss * c / Math.sqrt(v * v - c * c); return s > 0 ? { s, t: s / v + Math.hypot(s0 - s, miss) / c } : null; }

// ------------------------------------------------------------------ game
const V = () => new THREE.Vector3(), THICK = { head: 0.18, torso: 0.25, limb: 0.1 }, FROZEN = new Set(['forward', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'prone', 'leanL', 'leanR', 'fire', 'ads', 'reload', 'inspect', 'magCheck', 'fireMode']);
const SOUND = { grass: 'dirt', sand: 'sandbag', steel: 'thick', paper: null, water: 'mud', flesh: 'fabric' }, NP = 24, TS = 1 / 20, FLIGHTS = 64, PELLETS = 6;

export function createCombat(ctx, net) {
  const { world, bus } = ctx, isSafe = ctx.map?.isSafe ?? shed, SPOTS = ctx.map?.spawns ?? [], me = net.me, S = new Map(), sec = () => performance.now() / 1000, a = V(), b = V(), d = V(), e = V(), offs = [];
  Object.assign(me, { hp: HP, kills: me.kills ?? 0, deaths: me.deaths ?? 0, alive: true, safe: true, respawnIn: 0 }); let protect = 0, awayAt = 0;
  const on = (n, f) => offs.push(bus.on(n, f));

  // ---------------------------------------------------------------- my bullets against their bodies
  function solid(s, v) { if (s.solid === v) return; s.solid = v; for (const m of s.boxes) if (v) world.addShootable(m, { surface: 'fabric', thickness: THICK[m.userData.zone] ?? 0.2, target: s.target }); else world.removeShootable(m); }
  function add(peer) {
    if (!peer || S.has(peer.id)) return; const s = { peer, boxes: peer.avatar?.hitboxes ?? [], solid: false, dead: false, deadAt: -9, budget: createBudget(), n: 0, dmg: 0, best: 0, zone: 'torso', dist: 0, weapon: '', dir: V() };
    s.target = { kind: 'player', id: peer.id, position: peer.avatar?.root.position, onHit: (h) => onHit(s, h) };
    for (const m of s.boxes) { m.userData.ownHoles = m.userData.noDecal = true; m.userData.peer = peer.id; } peer.hp ??= HP; peer.kills ??= 0; peer.deaths ??= 0; peer.alive ??= true; S.set(peer.id, s);
  }
  function remove(id) { const s = S.get(id); if (s) { solid(s, false); S.delete(id); } }
  function onHit(s, h) {
    const p = s.peer; if (s.dead || p.pose?.safe || me.safe) return; const bl = ctx.ballistics.active.find((x) => x.hit?.point === h.point); if (bl && isSafe(bl.origin.x, bl.origin.z)) return;
    // one bullet through an arm into the chest counts once, as the worse of the two wounds
    const zone = h.object.userData.zone, full = damage(h.energy, zone, h.stats.ammo.expand); let dmg = full; if (bl) { const w = bl.wound; if (w && w.s === s && w.t0 === bl.t0) { dmg = Math.max(0, full - w.dmg); w.dmg = Math.max(w.dmg, full); } else bl.wound = { s, t0: bl.t0, dmg: full }; }
    if (dmg <= 0) return; s.dmg += dmg; s.n++; if (full > s.best) { s.best = full; s.zone = zone; } s.dist = h.travel; s.weapon = h.stats.id;
  }
  /** same frame as the impact; a shell full of pellets is one packet */
  function flush(s) { if (!s.n) return; const dmg = clamp(Math.round(s.dmg), 1, 255), m = { zone: s.zone, dmg, weapon: s.weapon, distance: s.dist }; net.send.hit({ to: s.peer.id, ...m }); s.peer.avatar?.hit?.(m.zone); s.n = s.dmg = s.best = 0; bus.emit('net:hit', { to: s.peer.id, zone: m.zone, dmg, kill: false }); }

  // ---------------------------------------------------------------- my body
  const markAway = () => { const w = ctx.state !== 'play' || document.hidden; if (w !== awayAt > 0) awayAt = w ? sec() : 0; }; on('state', markAway); document.addEventListener('visibilitychange', markAway);
  function hurt(h) {
    const s = S.get(h.from), peer = s?.peer, now = sec(); if (!s || !me.alive || me.safe || protect > now || (awayAt && now - awayAt > 1) || peer.pose?.safe || !s.budget(h.weapon, h.zone, h.dmg, now)) return;
    me.hp = Math.max(0, me.hp - h.dmg); bus.emit('net:hurt', { from: h.from }); d.copy(ctx.player.position); if (peer.pose) d.sub(peer.pose); d.setY(0).normalize(); // the way the bullet flew
    const k = ctx.player.kick, sc = Math.min(1, h.dmg / 40); k.pitch += (0.6 + 1.6 * sc) * DEG * (h.zone === 'head' ? 1.5 : 1); k.roll += (Math.random() < 0.5 ? -1 : 1) * 2.2 * sc * DEG; k.yaw += (Math.random() - 0.5) * 1.6 * sc * DEG;
    ctx.foley?.play?.('hit.fabric', { gain: 0.5 + 0.3 * sc, cat: 'body' }); ctx.foley?.play?.('handbump', { gain: 0.25 * sc, cat: 'body' }); if (me.hp <= 0) die(peer, h);
  }
  function die(peer, h) {
    me.alive = false; me.hp = 0; me.deaths++; me.respawnAt = sec() + RESPAWN; peer.kills++; const k = { killer: peer.id, zone: h.zone, weapon: h.weapon, distance: h.distance, dir: d.clone() }; net.send.death(k);
    ctx.player.setStance('prone', true); bus.emit('net:kill', { ...k, victim: me.id }); bus.emit('net:death', { by: peer.id });
  }
  /** One of the map's own places: out of sight of every living enemy, then far from them, with enough chance in it that nobody can wait at the next one. */
  function listed(out) {
    const col = ctx.player.collision, foes = [...net.peers.values()].filter((p) => p.pose && p.alive !== false && p.pose.alive !== false); let best = -Infinity, pick = SPOTS[0]; col?.sync();
    for (const s of SPOTS) {
      const y = world.groundHeight(s.x, s.z); let near = 70, seen = 0; for (const p of foes) { const q = p.pose; near = Math.min(near, Math.hypot(q.x - s.x, q.z - s.z)); if (sees(q, s.x, y, s.z)) seen++; }
      const v = Math.min(near, 45) - (near < 14 ? 60 : 0) - 80 * seen - (col && !col.clear(s.x, s.z, y + 0.1, y + 1.9, 0.3) ? 500 : 0) - (s === last ? 15 : 0) + Math.random() * 18; if (v > best) { best = v; pick = s; }
    }
    last = pick; return out.set(pick.x, world.groundHeight(pick.x, pick.z), pick.z);
  }
  let last = null; const sees = (q, x, y, z) => [1.7, 1.35, 0.9, 0.3].some((h) => { d.set(x - q.x, y + h - q.y - 1.68, z - q.z); const L = d.length(); return L < 0.3 || !world.raycast(e.set(q.x, q.y + 1.68, q.z), d.divideScalar(L), L, (m) => m.userData.peer === undefined); });
  /** far from everyone alive, on open flat ground, never in the safe zone */
  function spawnPoint(out) {
    if (SPOTS.length) return listed(out); const col = ctx.player.collision; let best = -1; col?.sync(); out.set(0, 0, -8);
    for (let i = 0; i < 60; i++) { const x = -60 + Math.random() * 150, z = -112 + Math.random() * 100, y = world.groundHeight(x, z); if (world.groundNormal(x, z, a).y < 0.9 || (col && !col.clear(x, z, y + 0.1, y + 1.9, 0.45))) continue; let near = 90; for (const p of net.peers.values()) if (p.pose && p.alive !== false) near = Math.min(near, Math.hypot(p.pose.x - x, p.pose.z - z)); near += Math.random() * 25; if (near > best) { best = near; out.set(x, y, z); } }
    return out;
  }
  function respawn() {
    spawnPoint(b); const yaw = SPOTS.length ? last.yaw : Math.atan2(b.x - 15, b.z + 55); ctx.player.teleport(b.x, b.z, yaw); ctx.player.setStance('stand', true); ctx.handling.resupply?.();
    Object.assign(me, { alive: true, hp: HP, safe: false, respawnIn: 0 }); protect = sec() + PROTECT; net.send.spawn({ x: b.x, y: b.y, z: b.z, yaw }); bus.emit('net:respawn', {});
  }
  /** first step into the arena: a listed place and the same protection as after a death */
  function enter() { if (!SPOTS.length || !me.alive) return false; spawnPoint(b); ctx.player.teleport(b.x, b.z, last.yaw); protect = sec() + PROTECT; return true; }
  on('weapon:fire', () => { protect = 0; });
  // a dead man may look around but not act
  const { held, pressed } = ctx.input; ctx.input.held = (k) => (me.alive || !FROZEN.has(k)) && held(k); ctx.input.pressed = (k) => (me.alive || !FROZEN.has(k)) && pressed(k);

  // ---------------------------------------------------------------- their lives
  function onKill(m) {
    const s = S.get(m.victim), now = sec(), p = s?.peer; if (!s || now - s.deadAt < RESPAWN - 0.5) return; s.dead = true; s.deadAt = now; p.hp = 0; p.deaths++; solid(s, false); p.avatar?.die?.(m.dir ?? d.set(0, 0, 1));
    if (m.killer === me.id) { me.kills++; bus.emit('net:hit', { to: p.id, zone: m.zone, dmg: 0, kill: true }); } else if (m.killer !== p.id) { const k = S.get(m.killer); if (k) k.peer.kills++; }
  }
  function onSpawn({ id }) { const s = S.get(id); if (!s) return; s.dead = false; s.peer.hp = HP; s.peer.avatar?.revive?.(); }
  on('net:join', ({ id }) => add(net.peers.get(id))); on('net:leave', ({ id }) => remove(id)); on('net:hit', (h) => h.from && hurt(h)); on('net:kill', onKill); on('net:spawn', onSpawn); on('net:shot', onShot);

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
    const s = S.get(m.id), peer = s?.peer; if (!s || s.dead) return; const now = sec(); s.shots = Math.min(6, (s.shots ?? 6) + (now - (s.shotAt ?? now)) * WEAPONS[m.weapon].rpm / 60 * 1.3); s.shotAt = now; if (s.shots < 1) return; s.shots--;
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

  // ---------------------------------------------------------------- bodies are solid, but softly: each player steps out of the other
  function push(dt) {
    const P = ctx.player.position, v = ctx.player.velocity; if (!me.alive || ctx.player.vaulting || ctx.state !== 'play') return;
    for (const s of S.values()) {
      const q = s.peer.pose; if (!q || s.dead || q.alive === false || Math.abs(q.y - P.y) > 1.5) continue; let dx = P.x - q.x, dz = P.z - q.z, l = Math.hypot(dx, dz); if (l >= 0.6) continue; if (l < 0.01) { dx = Math.sin(ctx.player.yaw); dz = Math.cos(ctx.player.yaw); l = 1; } dx /= l; dz /= l;
      const m = (0.6 - Math.min(l, 0.6)) * (l < 0.42 ? 1 : 1 - Math.exp(-22 * dt)), px = P.x, pz = P.z, vn = v.x * dx + v.z * dz; P.x += dx * m; P.z += dz * m; if (vn < 0) { v.x -= dx * vn; v.z -= dz * vn; } ctx.player.collision?.resolve(P, v, px, pz, P.y + 0.35, P.y + ctx.player.eyeHeight + 0.12);
    }
  }

  function update(dt) {
    markAway(); const now = sec(), P = ctx.player.position; me.safe = isSafe(P.x, P.z); if (!me.alive) { me.respawnIn = Math.max(0, me.respawnAt - now); if (me.respawnIn <= 0) respawn(); }
    for (const s of S.values()) { flush(s); const q = s.peer.pose; solid(s, !s.dead && !!q && q.alive !== false); if (q && q.weapon !== s.held) { s.held = q.weapon; statsOf(q.weapon, false); } }
    push(dt); drawShots(dt);
  }
  function dispose() { disposed = true; for (const id of [...S.keys()]) remove(id); for (const f of offs) f(); document.removeEventListener('visibilitychange', markAway); ctx.input.held = held; ctx.input.pressed = pressed; gunner?.terminate(); if (pool) { ctx.scene.remove(pool.mesh); pool.geo.dispose(); } if (!me.alive) { me.alive = true; ctx.player.setStance('stand', true); } }
  for (const p of net.peers.values()) add(p);
  return { update, dispose, spawnPoint, enter, get protected() { return protect > sec(); }, state: S, flights };
}
