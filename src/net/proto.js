/**
 * Wire format: little endian, first byte = type. Pure functions, no DOM. Decoders return null for anything malformed.
 * Quantisation: coordinates i16 at 5 mm (+-163 m), yaw u16 over 2pi, pitch i16 over +-pi/2, unit vectors 3 x i16, time u32 at 0.1 ms (sender's clock, wraps).
 *   POSE  28  type seq:u16 t:u32 x y z:i16 yaw:u16 pitch:i16 lean:i8 ads:u8 moving:u8 weapon:u8 hp:u8 flags:u16 vx vy vz:i8 (0.08 m/s)       [fast]
 *   SHOT  19  type t:u32 weapon:u8 suppressed:u8 origin:3i16 dir:3i16                                                                  [sure]
 *   HIT    6  type zone:u8 dmg:u8 weapon:u8 distance:u16 (0.1 m)                                                                      [sure, victim only]
 *   DEATH 13  type killer:u32 (uid, 0 = none) zone:u8 weapon:u8 distance:u16 dir:3i8 pad:u8                                              [sure]
 *   SPAWN  9  type x y z:i16 yaw:u16                                                                                                    [sure]
 *   HELLO 9+n type version:u8 weapon:u8 kills:u16 deaths:u16 flags:u8 n:u8 nick:utf8 (type and version never move)                       [sure]
 *   PING   5  type t:u32 · PONG 9 type echo:u32 t:u32                                                                                    [fast]
 */
import { WEAPON_ORDER } from '../data/weapons.js';
export const VERSION = 1, POSE = 1, SHOT = 2, HIT = 3, DEATH = 4, SPAWN = 5, HELLO = 6, PING = 7, PONG = 8;
export const ZONES = ['head', 'torso', 'limb'], NICK_MAX = 14;
const Q = 200, TAU = Math.PI * 2, VQ = 0.08, FLAGS = ['sprint', 'grounded', 'vaulting', 'reloading', 'light', 'laser', 'away', 'safe', 'alive'];
const clamp = (v, a, b) => (v > a ? (v < b ? v : b) : a), i16 = (v) => clamp(Math.round(v), -32767, 32767), u8 = (v) => clamp(Math.round(v), 0, 255), i8 = (v) => clamp(Math.round(v), -127, 127), u16 = (v) => clamp(Math.round(v), 0, 65535); // NaN becomes the lower bound
/** performance.now() ms <-> u32 ticks of 0.1 ms */
export const ticks = (ms) => Math.round(ms * 10) >>> 0;
/** a - b in ms, wrap safe */
export const tickDiff = (a, b) => ((a - b) | 0) / 10;
/** a - b for u16 sequence numbers, wrap safe */
export const seqDiff = (a, b) => ((a - b) << 16) >> 16;
/** 32-bit id of a peer inside packets */
export const uid = (id) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0 || 1; };
export const cleanNick = (s) => [...String(s ?? '').normalize('NFC').replace(/[\p{C}\p{Z}\p{M}]+/gu, ' ').trim()].slice(0, NICK_MAX).join('').trim();
const wid = (w) => Math.max(0, WEAPON_ORDER.indexOf(w)), zid = (z) => Math.max(0, ZONES.indexOf(z));
const packet = (n, type) => { const v = new DataView(new ArrayBuffer(n)); v.setUint8(0, type); return v; };
const put3 = (v, o, x, y, z, q) => { v.setInt16(o, i16(x * q), true); v.setInt16(o + 2, i16(y * q), true); v.setInt16(o + 4, i16(z * q), true); };
const get3 = (v, o, out, q) => { out.x = v.getInt16(o, true) / q; out.y = v.getInt16(o + 2, true) / q; out.z = v.getInt16(o + 4, true) / q; return out; };
const unit = (d) => { const l = Math.hypot(d.x, d.y, d.z); if (!(l > 0.5)) return null; d.x /= l; d.y /= l; d.z /= l; return d; };
const is = (v, type, n) => v.byteLength === n && v.getUint8(0) === type;

/** The one hot packet: reuses its buffer (RTCDataChannel.send copies). t in ms. */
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
export function encodeHit(h) { const v = packet(6, HIT); v.setUint8(1, zid(h.zone)); v.setUint8(2, u8(h.dmg)); v.setUint8(3, wid(h.weapon)); v.setUint16(4, u16((h.distance || 0) * 10), true); return v.buffer; }
export function decodeHit(v) { if (!is(v, HIT, 6)) return null; const zone = ZONES[v.getUint8(1)], dmg = v.getUint8(2), weapon = WEAPON_ORDER[v.getUint8(3)]; return zone && weapon && dmg ? { zone, dmg, weapon, distance: v.getUint16(4, true) / 10 } : null; }
export function encodeDeath(d) { const v = packet(13, DEATH), r = d.dir; v.setUint32(1, d.killer ? uid(d.killer) : 0, true); v.setUint8(5, zid(d.zone)); v.setUint8(6, wid(d.weapon)); v.setUint16(7, u16((d.distance || 0) * 10), true); if (r) { v.setInt8(9, i8(r.x * 127)); v.setInt8(10, i8(r.y * 127)); v.setInt8(11, i8(r.z * 127)); } return v.buffer; }
/** `killer` is a uid here; dir is null when unknown */
export function decodeDeath(v) { if (!is(v, DEATH, 13)) return null; const zone = ZONES[v.getUint8(5)], weapon = WEAPON_ORDER[v.getUint8(6)]; return zone && weapon ? { killer: v.getUint32(1, true), zone, weapon, distance: v.getUint16(7, true) / 10, dir: unit({ x: v.getInt8(9) / 127, y: v.getInt8(10) / 127, z: v.getInt8(11) / 127 }) } : null; }
export function encodeSpawn(s) { const v = packet(9, SPAWN); put3(v, 1, s.x, s.y, s.z, Q); v.setUint16(7, Math.round((s.yaw || 0) / TAU * 65536) & 65535, true); return v.buffer; }
export function decodeSpawn(v) { return is(v, SPAWN, 9) ? get3(v, 1, { yaw: v.getUint16(7, true) / 65536 * TAU }, Q) : null; }
export function encodeHello(h) { const n = new TextEncoder().encode(cleanNick(h.nick)), v = packet(9 + n.length, HELLO); v.setUint8(1, h.version ?? VERSION); v.setUint8(2, wid(h.weapon)); v.setUint16(3, u16(h.kills), true); v.setUint16(5, u16(h.deaths), true); v.setUint8(7, 0); v.setUint8(8, n.length); new Uint8Array(v.buffer, 9).set(n); return v.buffer; }
/** another version yields {version} only, so the caller can say so */
export function decodeHello(v) {
  if (v.byteLength < 2 || v.byteLength > 255 || v.getUint8(0) !== HELLO) return null; const version = v.getUint8(1); if (version !== VERSION) return { version };
  if (v.byteLength < 9 || v.byteLength !== 9 + v.getUint8(8)) return null; const weapon = WEAPON_ORDER[v.getUint8(2)]; if (!weapon) return null;
  return { version, weapon, kills: v.getUint16(3, true), deaths: v.getUint16(5, true), nick: cleanNick(new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + 9, v.byteLength - 9))) || 'Боец' };
}
export function encodePing(t) { const v = packet(5, PING); v.setUint32(1, t, true); return v.buffer; }
export function encodePong(echo, t) { const v = packet(9, PONG); v.setUint32(1, echo, true); v.setUint32(5, t, true); return v.buffer; }
export const decodePing = (v) => (is(v, PING, 5) ? { t: v.getUint32(1, true) } : null), decodePong = (v) => (is(v, PONG, 9) ? { echo: v.getUint32(1, true), t: v.getUint32(5, true) } : null);
