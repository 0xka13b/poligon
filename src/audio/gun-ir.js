// Impulse responses, synthesised. Pure.
import { biquad, rng, velvet } from './gun-dsp.js';
/** A valley with a tin roof behind you: slap off the shed and the berms, then the tree line and the hills answer in waves for 2.8 s */
export function outdoorIR(sr = 48000) {
  const n = Math.ceil(2.9 * sr), out = []; for (let ch = 0; ch < 2; ch++) {
    const R = rng(41 + ch), S = rng(7), y = new Float32Array(n), bands = [[180, 1.05, 1.0], [420, 0.92, 0.9], [950, 0.66, 0.72], [2000, 0.42, 0.5], [4200, 0.22, 0.3]];
    const waves = [[0.06, 0.05, 0.35], [0.15, 0.03, 0.7], [0.34, 0.09, 0.5], [0.62, 0.16, 0.62], [1.02, 0.2, 0.5], [1.5, 0.28, 0.5], [2.1, 0.3, 0.42]].map(([t, w, g]) => [t * (0.94 + 0.12 * R()), w, g * (0.8 + 0.4 * R())]); // hills arrive as separate swells, a little apart in each ear
    for (const [f, tau, g] of bands) { const v = velvet(n, sr, R, 900, 4200, 0.35); biquad(v, sr, 'bp', f, 0.7); for (let i = 0; i < n; i++) { const t = i / sr; let e = 0; if (i % 32 === 0) { e = 0.32 * Math.exp(-t / 0.5); for (const [c, w, a] of waves) { const u = (t - c) / w; e += a * (u < 0 ? Math.exp(-u * u * 4) : Math.exp(-u * 0.8)) ; } v.e = e * Math.exp(-t / tau); } y[i] += v[i] * g * v.e; } }
    const tap = (t, g, w, side) => { const i0 = (t * (1 + side * (ch ? 0.012 : -0.012)) * sr) | 0, m = (w * sr) | 0; for (let i = 0; i < m; i++) y[i0 + i] += g * (S() * 2 - 1) * Math.exp(-i / m * 4); };
    tap(0.0095, 1.5, 0.0035, 0); tap(0.0182, 0.8, 0.005, 1); tap(0.041, 0.55, 0.008, -1); tap(0.146, 1.0, 0.014, 1); tap(0.158, 0.9, 0.016, -1); // roof sheet, its flutter, back wall, berms at 25 m
    biquad(y, sr, 'hp', 60, 0.7); for (let i = 0; i < n; i++) y[i] *= Math.min(1, (n - i) / (0.35 * sr)); out.push(y);
  } return out;
}
/** Seconds in the first half of the split outdoor response */
export const SPLIT = 1.4;
/** One half of a long response, scaled as a normalising convolver would scale the whole (its RMS brought to 0.00125): two short convolvers load in two frames instead of stalling one */
export function halfIR(ch, part, sr) { let e = 0; for (const c of ch) for (let i = 0; i < c.length; i++) e += c[i] * c[i]; const k = 0.00125 * 44100 / sr / Math.sqrt(e / (ch.length * ch[0].length)), cut = Math.round(SPLIT * sr); return ch.map((c) => (part ? c.slice(cut) : c.slice(0, cut)).map((v) => v * k)); }
/** Plywood rooms, containers, the shed: dense flutter dying in half a second */
export function indoorIR(sr = 48000) {
  const n = Math.ceil(0.62 * sr), out = []; for (let ch = 0; ch < 2; ch++) {
    const R = rng(91 + ch), y = new Float32Array(n);
    for (const [f, tau, g] of [[160, 0.12, 0.9], [420, 0.105, 1], [1100, 0.085, 0.95], [2600, 0.06, 0.8], [5600, 0.035, 0.55]]) { const v = velvet(n, sr, R, 1500, 7000, 0.3); biquad(v, sr, 'bp', f, 0.7); for (let i = 0; i < n; i++) y[i] += v[i] * g * Math.exp(-i / sr / tau) * Math.min(1, i / (0.003 * sr)); }
    for (let k = 1; k < 9; k++) for (const [T, g] of [[0.0092, 1.7], [0.0137, 1.2]]) { const i0 = ((T * k * (1 + (ch ? 0.02 : -0.02) + 0.01 * R())) * sr) | 0, a = g * 0.7 ** k * 2.2; for (let i = 0; i < 30; i++) y[i0 + i] += a * (R() * 2 - 1); }
    biquad(y, sr, 'hp', 90, 0.7); for (let i = 0; i < n; i++) y[i] *= Math.min(1, (n - i) / (0.1 * sr)); out.push(y);
  } return out;
}
/** Smear for a single far echo: a hillside is not a mirror */
export function smearIR(sr, dur, seed) { const n = Math.ceil(dur * sr), R = rng(seed), v = velvet(n, sr, R, 500, 3000, 0.2); for (let i = 0; i < n; i++) { const u = i / n; v[i] *= Math.min(1, u * 14) * Math.exp(-u * 4.2) * (1 - u); } return v; }
