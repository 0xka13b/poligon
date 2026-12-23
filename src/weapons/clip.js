/**
 * Hand-authored animation clips.
 * clip = {
 *   duration: seconds,
 *   weapon: { p:[[t,[x,y,z],ease?],...], r:[[t,[rx,ry,rz]]...] },        // whole-gun offset on top of the hip/ADS pose. metres / DEGREES
 *   camera: { r:[[t,[x,y,z]]] },                                          // small head motion, degrees
 *   parts:  { magazine:{ p, r, v:[[t,0|1]] }, bolt:{...} },                // offsets from the part's rest pose, gun-space axes, v = visibility (stepped)
 *   handL:  { at:[[t,'gripL'],[t,'gripMag'],[t,'pouch']], p, r, pose:[[t,'mag']] },   // anchor name to hold; blends to the next key during the interval before it
 *   handR:  { ... },
 *   events: [[t,'magOut'],[t,'magIn'],[t,'boltForward'], ...]
 * }
 * Easing of a key applies to the segment that ENDS at it: 'io' (default smooth), 'in', 'out', 'lin', 'snap' (fast attack), 'step', 'back' (overshoot).
 */
export const EASE = {
  io: (t) => t * t * (3 - 2 * t), in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t), lin: (t) => t, snap: (t) => 1 - (1 - t) ** 4, step: (t) => (t < 1 ? 0 : 1),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};
export function sample(keys, t, out = [0, 0, 0]) {
  if (!keys?.length) { out[0] = out[1] = out[2] = 0; return out; }
  if (t <= keys[0][0]) { const v = keys[0][1]; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out; }
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const a = keys[i - 1], b = keys[i], k = (EASE[b[2]] ?? EASE.io)((t - a[0]) / Math.max(b[0] - a[0], 1e-6)); for (let c = 0; c < 3; c++) out[c] = a[1][c] + (b[1][c] - a[1][c]) * k; return out;
  }
  const v = keys.at(-1)[1]; out[0] = v[0]; out[1] = v[1]; out[2] = v[2]; return out;
}
/** last value whose key time <= t (visibility, poses) */
export function stepped(keys, t, dflt) { let v = dflt; if (keys) for (let i = 0; i < keys.length && keys[i][0] <= t + 1e-6; i++) v = keys[i][1]; return v; }
/** {from, to, k}: anchor blend at time t. Pass `out` to reuse an object. */
export function sampleAt(keys, t, dflt, out = {}) {
  const put = (from, to, k) => { out.from = from; out.to = to; out.k = k; return out; };
  if (!keys?.length) return put(dflt, dflt, 1);
  if (t <= keys[0][0]) return put(keys[0][1], keys[0][1], 1);
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) { const a = keys[i - 1], b = keys[i]; return a[1] === b[1] ? put(a[1], a[1], 1) : put(a[1], b[1], (EASE[b[2]] ?? EASE.io)((t - a[0]) / Math.max(b[0] - a[0], 1e-6))); }
  const l = keys.at(-1)[1]; return put(l, l, 1);
}
export class ClipPlayer {
  constructor(onEvent) { this.onEvent = onEvent; this.clip = null; this.t = 0; this.speed = 1; this.name = ''; /** changes whenever another clip takes over: whoever follows the pose blends across that cut */ this.serial = 0; }
  play(name, clip, { speed = 1, onDone } = {}) { this.serial++; this.clip = clip; this.name = name; this.t = 0; this.speed = speed; this.onDone = onDone; this.fired = 0; this.evs = [...(clip.events || [])].sort((a, b) => a[0] - b[0]); }
  stop() { this.serial++; this.clip = null; this.name = ''; this.onDone = null; }
  get playing() { return !!this.clip; }
  update(dt) {
    if (!this.clip) return; this.t += dt * this.speed;
    while (this.clip && this.fired < this.evs.length && this.evs[this.fired][0] <= this.t) { const e = this.evs[this.fired++]; this.onEvent?.(e[1], this.name); }
    if (this.clip && this.t >= this.clip.duration) { const d = this.onDone, over = this.t - this.clip.duration; this.stop(); d?.(); if (this.clip) this.t = Math.min(over, 0.05); /* a chained clip starts where this one ran over */ }
  }
}
