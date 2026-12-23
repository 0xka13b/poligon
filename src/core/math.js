import { Vector3 } from 'three';
export const DEG = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));

/** Seedable PRNG (mulberry32). Use it for anything baked at load, so the world is identical each run. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.gauss = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(2 * Math.PI * f());
  return f;
}
/** Runtime gaussian. */
export const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Semi-implicit damped spring for scalars; stable because it sub-steps at 240 Hz. */
export class Spring {
  constructor(k = 150, c = 18, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.target = x; }
  impulse(v) { this.v += v; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += (this.k * (this.target - this.x) - this.c * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
}
export class Spring3 {
  constructor(k = 150, c = 18) { this.k = k; this.c = c; this.x = new Vector3(); this.v = new Vector3(); this.target = new Vector3(); }
  impulse(x, y, z) { this.v.x += x; this.v.y += y; this.v.z += z; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) for (const a of ['x', 'y', 'z']) {
      this.v[a] += (this.k * (this.target[a] - this.x[a]) - this.c * this.v[a]) * h; this.x[a] += this.v[a] * h;
    }
    return this.x;
  }
}
/** value noise 1D, smooth, ~[-1,1] */
export function noise1(x, seed = 0) {
  const h = (n) => { let s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(h(i), h(i + 1), u);
}
export function noise2(x, y, seed = 0) {
  const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 269.5 + seed * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
}
export function fbm2(x, y, oct = 4, seed = 0) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, y, seed + i); x *= 2.03; y *= 2.03; a *= 0.5; } return s; }
