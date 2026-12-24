/**
 * Always-loaded shim. ui.js is its own chunk (the lobby lives in the menu); link, proto, remote, avatar, combat and trystero load on join().
 *
 * net.active · net.code · net.status ('' | connecting | waiting | online | failed | full | version | relay) · net.me {id, nick, color, hp, kills, deaths, alive, safe}
 * net.peers: Map id -> {id, nick, color, uid, pose, avatar, link, remote, hp, kills, deaths, rtt, jitter, away, alive, safe}
 *   pose (this frame, interpolated), avatar pose, weapon and name, hp, alive, away, safe and rtt are kept up to date here; kills and deaths belong to combat.js (HELLO seeds them on join).
 * net.join(code?) -> code, rejects with {code}. net.leave(). A code of the other map reloads the page there and joins it.
 * net.create(map) opens a room on that map, reloading first when it is not this one. net.home() puts the player at a start place of an arena; false on the range.
 * net.send, used by combat.js (this interface is final):
 *   hit({to, zone, dmg, weapon, distance})                 shooter -> victim; the victim gets bus net:hit {from, zone, dmg, weapon, distance}, and net:hurt {from} once combat.js accepts it; if combat.js accepts it: net:hurt {from}
 *   death({killer: id|null, zone, weapon, distance, dir})  victim -> all; the others get bus net:kill {killer, victim, zone, weapon, distance, dir} (killer null = nobody we know)
 *   spawn({x, y, z, yaw})                                  -> all; the others get bus net:spawn {id, x, y, z, yaw}
 *   hello()                                                -> all; again after a change of nick
 * Shots need no call: weapon:fire is sent from here, in the same event; the others get bus net:shot {id, weapon, origin, dir, suppressed, tick, age (ms, one way)}.
 * me.hp / me.alive / me.safe are read from net.me once per frame, after combat.update(dt), and travel in the pose.
 */
import { MAP_ID, MAPS, mapOfCode, travel, takeErrand } from '../maps/maps.js';
const COLORS = [0xd9603b, 0x6fa3b8, 0xc9a94a, 0x86a35a, 0xb07fa8, 0x5fa58f, 0xc98a73, 0x9aa0c0], CODE = /^[A-HJ-NP-Z2-9]{6}$/, SEND_GAP = 1000 / 60, IDLE_GAP = 100, SHOT_STALE = 600;
// This module is evaluated before the menu registers its own capture listener, so the lobby sees the keys first; ui.js itself stays lazy.
let ui = null; for (const t of ['keydown', 'keyup']) addEventListener(t, (e) => ui?.key(e), true);
const fail = (code) => Object.assign(new Error(code), { code });

export function createNet(ctx) {
  const { bus } = ctx, Q = ctx.query ?? new URLSearchParams(location.search), peers = new Map(); let seat = 0, link = null, P = null, mods = null, combat = null, offs = [];
  const net = { ctx, active: false, code: '', status: '', peers, me: { id: '', nick: '', color: COLORS[0], hp: 100, kills: 0, deaths: 0, alive: true, safe: true }, join, leave, update, create, home, send: {
    hit: (h) => link?.sendSure(P.encodeHit(h), h.to), death: (d) => link?.sendSure(P.encodeDeath(d)), spawn: (p) => link?.sendSure(P.encodeSpawn(p)),
    hello() { if (link) { net.me.nick = P.cleanNick(net.me.nick) || 'Боец'; link.sendSure(hello()); } },
  } };
  const state = (status, extra) => { net.status = status; bus.emit('net:state', { active: net.active, code: net.code, status, ...extra }); };
  const settle = () => state(peers.size ? 'online' : 'waiting');
  const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c; do c = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => A[b & 31]).join(''); while (MAP_ID === 'range' && c[0] === 'B'); return MAP_ID === 'bazaar' ? 'B' + c.slice(1) : c; };
  async function create(map = MAP_ID) { if (map in MAPS && map !== MAP_ID) { leave(); travel(map, { go: { create: true } }); throw fail('left'); } return join(); }
  function home() { const L = ctx.map?.spawns; if (!L?.length || combat?.enter()) return !!L?.length; const p = L[Math.floor(Math.random() * L.length)]; ctx.player.teleport(p.x, p.z, p.yaw); return true; }

  async function join(code) {
    code = code ? String(code).trim().toUpperCase() : newCode(); if (!CODE.test(code)) throw fail('badcode'); if (mapOfCode(code) !== MAP_ID) { leave(); state('connecting'); travel(mapOfCode(code), { code, go: { join: code } }); throw fail('left'); } if (net.active && net.code === code) return code;
    leave(); const my = ++seat; net.code = code; state('connecting');
    try {
      const [L, proto, R, A, C] = mods ??= await Promise.all([import('./link.js'), import('./proto.js'), import('./remote.js'), import('./avatar.js'), import('./combat.js')]); if (my !== seat) throw fail('left');
      P = proto; const me = net.me, warm = (mods.warm ??= A.warmAvatars(ctx).catch((e) => console.warn('[net] warm', e))); me.nick = P.cleanNick(me.nick) || `Стрелок ${10 + (crypto.getRandomValues(new Uint8Array(1))[0] % 90)}`; me.hp = 100; me.kills = me.deaths = 0; me.alive = true;
      const early = [], cb = { onPeer: (p) => { if (net.active) return greet(p); const box = []; p.onSure = (v) => box.length < 8 && box.push(v); early.push([p, box]); }, onLeave: (p) => drop(p.id), onError: (e) => my === seat && error(e), code };
      const l = Q.get('net') === 'loop' ? await L.createLoopLink({ ...cb, lat: +Q.get('lat') || 0, jit: +Q.get('jit') || 0, loss: +Q.get('loss') || 0 }) : await L.createLink(cb);
      await warm; // compile the soldier now, not when the first one walks into view
      if (my !== seat) { l.close(); throw fail('left'); }
      link = l; me.id = l.selfId; me.color = COLORS[P.uid(me.id) % 8]; net.active = true; if (ctx.timeScale !== 1) { ctx.timeScale = 1; bus.emit('slowmo', { on: false }); }
      wire(A, R); combat = C.createCombat(ctx, net); settle(); for (const [p, box] of early) if (p.open) { greet(p); for (const v of box) p.onSure(v); } return code;
    } catch (e) { if (my === seat) leave('failed'); throw e; }
  }

  let makeAvatar, makeRemote, seq = 0, next = 0, sentAt = 0, still = 0; const pose = {}, sent = new Uint8Array(21); let body = null;
  function wire(A, R) {
    makeAvatar = A.createAvatar; makeRemote = R.createRemote; seq = 0; next = sentAt = 0;
    const bye = () => leave('', true), beat = setInterval(() => { if (document.hidden) post(performance.now()); }, 1000); // no frames in a hidden tab: keep telling the others we are away
    const vis = () => { if (document.hidden) post(performance.now()); }; addEventListener('pagehide', bye); document.addEventListener('visibilitychange', vis);
    offs = [() => clearInterval(beat), () => removeEventListener('pagehide', bye), () => document.removeEventListener('visibilitychange', vis),
      bus.on('weapon:fire', (e) => link.sendSure(P.encodeShot({ weapon: e.stats.id, suppressed: e.stats.suppressed, origin: e.origin, dir: e.dir }, performance.now())))];
  }
  const hello = () => P.encodeHello({ nick: net.me.nick, weapon: ctx.handling?.id, kills: net.me.kills, deaths: net.me.deaths });

  function leave(status = '', gone = false) {
    seat++; for (const f of offs.splice(0)) f(); const l = link; link = null; for (const id of [...peers.keys()]) drop(id, true); l?.close(gone); combat?.dispose(); combat = null; const was = net.active || net.status; net.active = false; net.code = ''; if (was || status) state(status);
  }
  function error(e) {
    if (e.code === 'full') leave('full'); else if (e.code === 'nat' && !peers.size) state('failed'); else if (e.code === 'relay' && !peers.size) state('relay');
    else if (e.code === 'nat') bus.emit('toast', { text: 'С одним из игроков нет прямого соединения', kind: 'hint' }); else console.warn('[net]', e.message ?? e.code);
  }

  // ---------------------------------------------------------------- peers. A peer exists for the game only after a valid HELLO.
  function greet(p) { p.onSure = (v) => sure(p, v); p.onFast = (v) => { const q = peers.get(p.id); if (q?.link === p) q.remote.push(v, performance.now()); }; link.sendSure(hello(), p.id); if (p.hello) admit(p, p.hello); }
  function admit(p, h) {
    const used = new Set([net.me.color, ...[...peers.values()].map((q) => q.color)]), n = P.uid(p.id) % 8, color = [...COLORS.slice(n), ...COLORS.slice(0, n)].find((c) => !used.has(c)) ?? COLORS[n];
    const avatar = makeAvatar(ctx, { color }); if (!avatar.root.parent) ctx.scene.add(avatar.root); avatar.root.visible = false; avatar.setName?.(h.nick); avatar.setWeapon(h.weapon);
    const q = { id: p.id, uid: P.uid(p.id), nick: h.nick, color, link: p, remote: makeRemote(), pose: null, buf: {}, avatar, weapon: h.weapon, hp: 100, kills: h.kills, deaths: h.deaths, rtt: p.rtt, jitter: 0, away: false, alive: true, safe: true, hold: 0, budget: 40, at: performance.now() };
    peers.set(p.id, q); bus.emit('net:join', { id: q.id, nick: q.nick }); settle();
  }
  function drop(id, quiet) { const q = peers.get(id); if (!q) return; peers.delete(id); q.link.hello = q; bus.emit('net:leave', { id, nick: q.nick }); q.avatar.root.removeFromParent(); q.avatar.dispose(); if (!quiet) settle(); }
  function sure(p, v) {
    const type = v.getUint8(0); let q = peers.get(p.id);
    if (type === P.HELLO) {
      const h = P.decodeHello(v); if (!h) return; if (h.version !== P.VERSION) { if (!peers.size) state('version'); else bus.emit('toast', { text: 'У одного из игроков другая версия игры', kind: 'hint' }); return; }
      if (!q) admit(p, h); else if (q.nick !== h.nick) { q.nick = h.nick; q.avatar.setName?.(h.nick); bus.emit('net:nick', { id: q.id, nick: h.nick }); } return;
    }
    if (!q) return; const now = performance.now(); q.budget = Math.min(40, q.budget + (now - q.at) * 0.03); q.at = now; if (q.budget < 1) return; q.budget--; // 30 events a second, bursts of 40: more than any gun here needs
    if (type === P.SHOT) { const s = P.decodeShot(v); if (!s) return; const age = Math.max(0, P.tickDiff(P.ticks(now + p.offset), s.tick)); if (age < SHOT_STALE) bus.emit('net:shot', { id: q.id, ...s, age }); } // a retransmitted shot half a second late would only confuse
    else if (type === P.HIT) { const h = P.decodeHit(v); if (h) bus.emit('net:hit', { from: q.id, ...h, kill: false }); }
    else if (type === P.DEATH) { const d = P.decodeDeath(v); if (d) { q.alive = false; q.hold = now + 500; bus.emit('net:kill', { ...d, killer: byUid(d.killer), victim: q.id }); } }
    else if (type === P.SPAWN) { const s = P.decodeSpawn(v); if (s) { q.alive = true; q.hold = now + 500; bus.emit('net:spawn', { id: q.id, ...s }); } }
  }

  const byUid = (u) => { if (!u) return null; if (u === P.uid(net.me.id)) return net.me.id; for (const q of peers.values()) if (q.uid === u) return q.id; return null; };

  // ---------------------------------------------------------------- my pose
  function read() {
    const p = ctx.player, h = ctx.handling, me = net.me, o = pose; o.x = p.position.x; o.y = p.position.y; o.z = p.position.z; o.yaw = p.yaw; o.pitch = p.pitch; o.lean = p.lean || 0; o.stance = p.stance === 'prone' ? 2 : p.stance === 'crouch' ? 1 : 0; o.moving = p.moving || 0;
    o.sprint = !!p.sprinting; o.grounded = !!p.grounded; o.vaulting = !!p.vaulting; o.ads = h.ads || 0; o.reloading = /reload|shell/i.test(h.state); o.light = h.lightOn; o.laser = h.laserOn; o.weapon = h.id ?? 'm4a1'; o.hp = me.hp; o.alive = me.alive; o.safe = me.safe;
    o.away = document.hidden || ctx.state !== 'play'; const live = !o.away; o.vx = live ? p.velocity.x : 0; o.vy = live && !o.grounded ? p.velocity.y : 0; o.vz = live ? p.velocity.z : 0; if (!live) { o.moving = 0; o.sprint = false; }
  }
  function post(now) {
    read(); const buf = P.encodePose(pose, (seq + 1) & 65535, now); body ??= new Uint8Array(buf, 7); let same = true; for (let i = 0; i < 21; i++) if (body[i] !== sent[i]) { same = false; break; }
    // moving: 60 Hz at most. The last pose goes out three times, a lost stop would leave us sliding on their screens; then a 10 Hz keep-alive
    if ((same && still > 1 && now - sentAt < IDLE_GAP) || now < next - 2) return; still = same ? still + 1 : 0;
    next = Math.max(next + SEND_GAP, now); seq = (seq + 1) & 65535; sentAt = now; sent.set(body); link.sendFast(buf);
  }

  function update(dt) {
    ui?.update?.(dt); if (!net.active) return; const now = performance.now();
    for (const q of peers.values()) {
      q.rtt = q.link.rtt; q.jitter = q.remote.jitter; if (!q.remote.sample(now, q.buf)) continue; const o = q.pose = q.buf, a = q.avatar; a.root.visible = true; q.away = o.away; if (now < q.hold) o.alive = q.alive; else q.alive = o.alive; /* the event beats the interpolated pose */ q.safe = o.safe; q.hp = o.hp;
      if (o.weapon !== q.weapon) { q.weapon = o.weapon; a.setWeapon(o.weapon); } a.setPose(o, dt);
    }
    combat?.update(dt); if (net.active) post(now);
  }

  const auto = Q.get('net') === 'loop' && location.hash.match(/room=(\w{6})/)?.[1];
  setTimeout(async () => { try { ui = (await import('./ui.js')).createNetUi(ctx, net); } catch (e) { console.error('[net] ui', e); } const go = takeErrand(); if (auto) join(auto).catch((e) => console.error('[net]', e)); else if (go) ui?.errand(go); }, 0);
  return net;
}
