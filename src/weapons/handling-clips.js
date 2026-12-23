// Clip surgery: leaving a clip in the middle, entering one in the middle, and fallbacks for tube-fed guns.
import { sample, sampleAt, stepped } from './clip.js';
const Z = [0, 0, 0], at = (keys, t) => sample(keys, t, [0, 0, 0]);
/** A short clip that carries everything from where `c` is at time t back to rest, so an interruption never pops. */
export function cancelClip(c, t, dur = 0.18) {
  const back = (keys) => keys && [[0, at(keys, t)], [dur, Z, 'io']], out = { duration: dur, weapon: { p: back(c.weapon?.p), r: back(c.weapon?.r) }, camera: { r: back(c.camera?.r) }, parts: {}, events: [[0.02, 'cloth']] };
  for (const [k, tr] of Object.entries(c.parts || {})) out.parts[k] = { p: back(tr.p), r: back(tr.r) };
  for (const [h, grip] of [['handL', 'gripL'], ['handR', 'gripR']]) if (c[h]) { const s = sampleAt(c[h].at, t, grip); out[h] = { at: [[0, s.k < 0.5 ? s.from : s.to], [dur, grip]], p: back(c[h].p), r: back(c[h].r) }; }
  return out;
}
/** `c` from time t0 on, eased in from the rest pose over `lead` seconds. */
export function sliceClip(c, t0, lead = 0.22) {
  const later = (keys) => keys?.filter((k) => k[0] > t0 + lead).map((k) => [k[0] - t0, ...k.slice(1)]) ?? [], cut = (keys) => keys && [[0, Z], [lead, at(keys, t0 + lead)], ...later(keys)];
  const out = { duration: c.duration - t0, weapon: { p: cut(c.weapon?.p), r: cut(c.weapon?.r) }, camera: { r: cut(c.camera?.r) }, parts: {}, events: (c.events || []).filter((e) => e[0] > t0 + 1e-4).map((e) => [e[0] - t0, e[1]]) };
  for (const [k, tr] of Object.entries(c.parts || {})) out.parts[k] = { p: cut(tr.p), r: cut(tr.r), v: tr.v && [[0, stepped(tr.v, t0, 1)], ...tr.v.filter((e) => e[0] > t0).map((e) => [e[0] - t0, e[1]])] };
  for (const [h, grip] of [['handL', 'gripL'], ['handR', 'gripR']]) if (c[h]) { const s = sampleAt(c[h].at, t0 + lead, grip); out[h] = { at: [[0, grip], [lead, s.k < 0.5 ? s.from : s.to], ...later(c[h].at)], p: cut(c[h].p), r: cut(c[h].r), pose: later(c[h].pose) }; }
  return out;
}
const UP = [-0.02, 0.035, 0.045], TILT = [16, 10, -34];
export const FALLBACK = {
  shellStart: { duration: 0.36, weapon: { p: [[0, Z], [0.34, UP, 'out']], r: [[0, Z], [0.34, TILT, 'out']] }, handL: { at: [[0, 'gripL'], [0.06, 'gripL'], [0.36, 'pouch']] }, events: [[0.02, 'cloth']] },
  shellInsert: { duration: 0.52, weapon: { p: [[0, UP], [0.28, [-0.02, 0.037, 0.047]], [0.33, [-0.02, 0.031, 0.040], 'snap'], [0.52, UP]], r: [[0, TILT], [0.33, [18.5, 10, -36], 'snap'], [0.52, TILT]] }, handL: { at: [[0, 'pouch'], [0.26, 'gripMag'], [0.36, 'gripMag'], [0.52, 'pouch']] }, events: [[0.08, 'cloth'], [0.32, 'shellIn']] },
  shellEnd: { duration: 0.34, weapon: { p: [[0, UP], [0.34, Z]], r: [[0, TILT], [0.34, Z]] }, handL: { at: [[0, 'pouch'], [0.28, 'gripL']] }, events: [[0.28, 'tap']] },
};
