// Little endian. Client INPUT (15 bytes) optionally ends in a SHOT with a
// muzzle offset relative to the feet. Only the server sends world coordinates.
// SNAPSHOT: type, then 1..8 rows [id:u8 ack:u16 life:u16 rtt:u16 POSE:28].
// SHOT downlink: type, id, then SHOT with absolute muzzle position.
import { WEAPON_ORDER } from '../data/weapons.js';
export const VERSION = 2, POSE = 1, SHOT = 2, INPUT = 3, SNAPSHOT = 4;
export { CODE } from '../maps/room.js';
export const CAP = 8, NICK_MAX = 14;
export const STANCES = ['stand', 'crouch', 'prone'];
export const KEYS = ['forward', 'back', 'left', 'right', 'sprint', 'walk', 'jump', 'leanL', 'leanR', 'fire', 'ads'];
const Q = 200, TAU = Math.PI * 2, VQ = 0.08, FLAGS = ['sprint', 'grounded', 'vaulting', 'reloading', 'light', 'laser', 'away', 'safe', 'alive'];
const clamp = (v, a, b) => (v > a ? (v < b ? v : b) : a), i16 = (v) => clamp(Math.round(v), -32767, 32767), u8 = (v) => clamp(Math.round(v), 0, 255), i8 = (v) => clamp(Math.round(v), -127, 127), u16 = (v) => clamp(Math.round(v), 0, 65535); // NaN becomes the lower bound
/** performance.now() ms <-> u32 ticks of 0.1 ms */
export const ticks = (ms) => Math.round(ms * 10) >>> 0;
/** a - b in ms, wrap safe */
export const tickDiff = (a, b) => ((a - b) | 0) / 10;
/** a - b for u16 sequence numbers, wrap safe */
export const seqDiff = (a, b) => ((a - b) << 16) >> 16;
export const cleanNick = (s) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\p{M}]+/gu, ' ').trim()].slice(0, NICK_MAX).join('').trim();
const wid = (w) => Math.max(0, WEAPON_ORDER.indexOf(w));
const packet = (n, type) => { const v = new DataView(new ArrayBuffer(n)); v.setUint8(0, type); return v; };
const put3 = (v, o, x, y, z, q) => { v.setInt16(o, i16(x * q), true); v.setInt16(o + 2, i16(y * q), true); v.setInt16(o + 4, i16(z * q), true); };
const get3 = (v, o, out, q) => { out.x = v.getInt16(o, true) / q; out.y = v.getInt16(o + 2, true) / q; out.z = v.getInt16(o + 4, true) / q; return out; };
const unit = (d) => { const l = Math.hypot(d.x, d.y, d.z); if (!(l > 0.5)) return null; d.x /= l; d.y /= l; d.z /= l; return d; };
const is = (v, type, n) => v.byteLength === n && v.getUint8(0) === type;

/** The one hot packet: reuses its buffer (copy into the snapshot immediately). t in ms. */
const poseV = packet(28, POSE);
export function encodePose(p, seq, t) {
  const v = poseV; v.setUint16(1, seq, true); v.setUint32(3, ticks(t), true); put3(v, 7, p.x, p.y, p.z, Q);
  v.setUint16(13, Math.round(p.yaw / TAU * 65536) & 65535, true); v.setInt16(15, i16(p.pitch / (Math.PI / 2) * 32767), true);
  v.setInt8(17, i8(p.lean * 127)); v.setUint8(18, u8(p.ads * 255)); v.setUint8(19, u8(p.moving * 255)); v.setUint8(20, wid(p.weapon)); v.setUint8(21, u8(p.hp));
  let f = p.stance & 3; for (let i = 0; i < FLAGS.length; i++) if (p[FLAGS[i]]) f |= 4 << i; v.setUint16(22, f, true);
  v.setInt8(24, i8(p.vx / VQ)); v.setInt8(25, i8(p.vy / VQ)); v.setInt8(26, i8(p.vz / VQ)); v.setUint8(27, 0); return v.buffer;
}
/** Fills `o` (no allocation), adds o.seq and o.tick; false if malformed. */
export function decodePose(v, o) {
  if (!is(v, POSE, 28)) return false; const f = v.getUint16(22, true), w = WEAPON_ORDER[v.getUint8(20)]; if (!w || (f & 3) === 3 || f >> 11) return false;
  o.seq = v.getUint16(1, true); o.tick = v.getUint32(3, true); get3(v, 7, o, Q); const y = v.getUint16(13, true) / 65536 * TAU; o.yaw = y > Math.PI ? y - TAU : y; o.pitch = v.getInt16(15, true) / 32767 * Math.PI / 2;
  o.lean = v.getInt8(17) / 127; o.ads = v.getUint8(18) / 255; o.moving = v.getUint8(19) / 255; o.weapon = w; o.hp = Math.min(100, v.getUint8(21)); o.stance = f & 3; for (let i = 0; i < FLAGS.length; i++) o[FLAGS[i]] = !!(f & (4 << i));
  o.vx = v.getInt8(24) * VQ; o.vy = v.getInt8(25) * VQ; o.vz = v.getInt8(26) * VQ; return true;
}
export function encodeShot(s, t) { const v = packet(19, SHOT); v.setUint32(1, ticks(t), true); v.setUint8(5, wid(s.weapon)); v.setUint8(6, s.suppressed ? 1 : 0); put3(v, 7, s.origin.x, s.origin.y, s.origin.z, Q); put3(v, 13, s.dir.x, s.dir.y, s.dir.z, 32767); return v.buffer; }
export function decodeShot(v) {
  if (!is(v, SHOT, 19)) return null; const weapon = WEAPON_ORDER[v.getUint8(5)], sup = v.getUint8(6), dir = unit(get3(v, 13, {}, 32767)); if (!weapon || sup > 1 || !dir) return null;
  return { tick: v.getUint32(1, true), weapon, suppressed: !!sup, origin: get3(v, 7, {}, Q), dir };
}

const FLAGS_IN = ['jump', 'away', 'light', 'laser', 'reloading', 'aiming'];
const INPUT_SIZE = 15, ROW = 35;
const sub = (v, offset, len) => new DataView(v.buffer, v.byteOffset + offset, len);

export function encodeInput(m, shot) {
  const v = packet(INPUT_SIZE + (shot ? 19 : 0), INPUT);
  v.setUint16(1, m.seq, true);
  v.setUint16(3, m.life, true);
  v.setUint16(5, u16(m.dt * 100000), true);
  v.setUint16(7, Math.round(m.yaw / TAU * 65536), true);
  v.setInt16(9, i16(m.pitch * 20000), true);
  v.setUint16(11, m.keys, true);
  v.setUint8(13, u8(m.ads * 255));
  let flags = m.stance & 3;
  for (let i = 0; i < FLAGS_IN.length; i++) if (m[FLAGS_IN[i]]) flags |= 4 << i;
  v.setUint8(14, flags);
  if (shot) new Uint8Array(v.buffer, INPUT_SIZE).set(new Uint8Array(encodeShot(shot, 0)));
  return v.buffer;
}

export function decodeInput(v) {
  if (!(is(v, INPUT, INPUT_SIZE) || is(v, INPUT, INPUT_SIZE + 19))) return null;
  const flags = v.getUint8(14);
  const m = {
    seq: v.getUint16(1, true), life: v.getUint16(3, true), dt: v.getUint16(5, true) / 100000,
    yaw: v.getInt16(7, true) / 65536 * TAU, pitch: v.getInt16(9, true) / 20000,
    keys: v.getUint16(11, true), ads: v.getUint8(13) / 255, stance: flags & 3,
  };
  if (m.stance === 3 || Math.abs(m.pitch) > 1.502 || m.dt > 0.1 || m.keys >> KEYS.length) return null;
  for (let i = 0; i < FLAGS_IN.length; i++) m[FLAGS_IN[i]] = !!(flags & (4 << i));
  if (v.byteLength > INPUT_SIZE) {
    m.shot = decodeShot(sub(v, INPUT_SIZE, 19));
    if (!m.shot) return null;
  }
  return m;
}

export function encodeSnapshot(players, seq, now) {
  const v = packet(1 + ROW * players.size, SNAPSHOT);
  let i = 1;
  for (const p of players.values()) {
    v.setUint8(i, p.id);
    v.setUint16(i + 1, p.ack, true);
    v.setUint16(i + 3, p.life, true);
    v.setUint16(i + 5, u16(p.rtt), true);
    new Uint8Array(v.buffer, i + 7, 28).set(new Uint8Array(encodePose(p.pose, seq, now)));
    i += ROW;
  }
  return v.buffer;
}

export function readSnapshot(v, row) {
  const n = (v.byteLength - 1) / ROW;
  if (!Number.isInteger(n) || n < 1 || n > CAP || v.getUint8(0) !== SNAPSHOT) return;
  for (let i = 1; i < v.byteLength; i += ROW) {
    row(v.getUint8(i), v.getUint16(i + 1, true), v.getUint16(i + 3, true), v.getUint16(i + 5, true), sub(v, i + 7, 28));
  }
}

export function shotEvent(id, shot, now) {
  const v = packet(21, SHOT);
  v.setUint8(1, id);
  new Uint8Array(v.buffer, 2).set(new Uint8Array(encodeShot(shot, now)));
  return v.buffer;
}
export function readShotEvent(v) {
  if (!is(v, SHOT, 21)) return null;
  const shot = decodeShot(sub(v, 2, 19));
  return shot && { id: v.getUint8(1), ...shot };
}
