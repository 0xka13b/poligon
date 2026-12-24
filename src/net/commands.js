import { encodeInput, decodePose, KEYS, STANCES } from './proto.js';

// Prediction is the usual local controller. Compare each acknowledged command
// with the predicted feet at that sequence, preserving all unacknowledged motion.
export function createCommands(ctx, me, send) {
  const { player: p, handling: h, input } = ctx;
  const pending = Array.from({ length: 128 }, () => ({ seq: -1 }));
  const authoritative = {}, cmd = {};
  let seq = 0, lastAck = -1, elapsed = 0, next = 0, jump = false, shot = null, away = null;
  function reset() {
    seq = 0;
    lastAck = -1;
    elapsed = next = 0;
    shot = away = null;
    jump = false;
    for (const row of pending) row.seq = -1;
  }
  function fire(e) {
    if (!me.alive || document.hidden || ctx.state !== 'play') return;
    shot = { weapon: e.stats.id, suppressed: e.stats.suppressed, dir: e.dir, origin: e.origin.clone().sub(p.position) };
  }
  function post(dt) {
    const now = performance.now(), idle = document.hidden || ctx.state !== 'play';
    elapsed = Math.min(0.1, elapsed + dt);
    jump ||= input.pressed('jump');
    if (now < next && idle === away && !shot && !jump) return;
    away = idle;
    next = now + (away || !me.alive ? 500 : 1000 / 60 - 1);
    let keys = 0;
    for (let i = 0; i < KEYS.length; i++) if (input.held(KEYS[i])) keys |= 1 << i;
    seq = (seq + 1) & 65535;
    Object.assign(cmd, {
      seq, life: me.life, dt: idle ? 0 : elapsed, keys, jump, away, yaw: p.yaw, pitch: p.pitch,
      stance: STANCES.indexOf(p.stance), ads: h.ads, aiming: h.adsHeld,
      light: h.lightOn, laser: h.laserOn, reloading: h.state === 'reload' || h.state === 'shell',
    });
    Object.assign(pending[seq & 127], p.position, { seq });
    send(encodeInput(cmd, shot));
    shot = null;
    elapsed = 0;
    jump = false;
  }
  function reconcile(ack, life, view) {
    if (life !== me.life || !decodePose(view, authoritative)) return;
    me.safe = authoritative.safe;
    me.hp = authoritative.hp;
    const row = pending[ack & 127];
    if (row.seq !== ack || lastAck === ack || !me.alive) return;
    lastAck = ack;
    const x = authoritative.x - row.x, y = authoritative.y - row.y, z = authoritative.z - row.z;
    const error = Math.hypot(x, y, z);
    if (error < 0.045) return;
    if (error > 1.5) p.teleport(p.position.x + x, p.position.z + z, p.yaw, p.pitch, p.position.y + y);
    else { p.position.x += x; p.position.y += y; p.position.z += z; }
    for (const q of pending) if (q.seq >= 0) { q.x += x; q.y += y; q.z += z; }
  }
  function equip() {
    if (h.stats) send({ type: 'equip', weapon: h.stats.id, parts: h.stats.loadout });
  }
  return { reset, fire, post, reconcile, equip };
}
