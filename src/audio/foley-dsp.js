// Pure DSP for the world sounds. No WebAudio, no three.js: runs in the page, in the worker and in node.
export const TAU = Math.PI * 2;
export function rand(seed) { let a = (seed * 2654435761) >>> 0; const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.r = (lo, hi) => lo + (hi - lo) * f(); f.log = (lo, hi) => lo * (hi / lo) ** f(); return f; }
export const buf = (sec, sr) => new Float32Array(Math.ceil(sec * sr));

/** RBJ biquad in place. type: lp hp bp(0 dB peak) pk; a second pass (steep) doubles the slope */
export function filt(x, sr, type, f, q = 0.707, gain = 0) {
  const w = TAU * Math.min(f, sr * 0.46) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40); let b0, b1, b2, a0 = 1 + al, a2 = 1 - al; const a1 = -2 * c / (type === 'pk' ? 1 + al / A : a0);
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const s = x[i], y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20; x2 = x1; x1 = s; y2 = y1; y1 = y; x[i] = y; } return x;
}
export function noise(n, R) { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = R() * 2 - 1; return x; }
/** Brown-ish noise: leaky integral, flat below `f` */
export function brown(n, sr, R, f = 40) { const x = new Float32Array(n), k = Math.exp(-TAU * f / sr); let y = 0; for (let i = 0; i < n; i++) { y = y * k + (R() * 2 - 1); x[i] = y * Math.sqrt(1 - k * k) * 1.7; } return x; }
export const env = (x, sr, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / sr); return x; };
export function mix(x, y, sr, t = 0, g = 1) { const o = Math.round(t * sr); for (let i = Math.max(0, -o); i < y.length && i + o < x.length; i++) x[i + o] += y[i] * g; return x; }
/** slow random contour through `n` points over the buffer, for wandering levels */
export function wander(R, dur, step, lo = 0, hi = 1) { const n = Math.ceil(dur / step) + 2, p = Array.from({ length: n }, () => R.r(lo, hi)); return (t) => { const u = t / step, i = Math.min(n - 2, Math.floor(u)), f = u - i, s = f * f * (3 - 2 * f); return p[i] + (p[i + 1] - p[i]) * s; }; }

/** One damped mode (recursive oscillator, ~2 multiplies per sample). att: rise in s */
export function mode(x, sr, t, f, a, tau, att = 0.0002) {
  if (f > sr * 0.45 || a === 0) return; const i0 = Math.round(t * sr), n = Math.min(x.length - i0, Math.ceil(tau * 8 * sr)), r = Math.exp(-1 / (tau * sr)), c = 2 * r * Math.cos(TAU * f / sr), rr = r * r, na = Math.max(1, att * sr); let y1 = 0, y0 = Math.sin(TAU * f / sr);
  for (let i = 0; i < n; i++) { const v = y1 * a; if (i0 + i >= 0) x[i0 + i] += i < na ? v * i / na : v; const y = c * y0 - rr * y1; y1 = y0; y0 = y; }
}
/** Gliding damped sine: f(t) given as start, end, time constant of the glide */
export function chirp(x, sr, t, f0, f1, glide, a, tau, att = 0.001) { const i0 = Math.round(t * sr), n = Math.min(x.length - i0, Math.ceil((tau * 7 + att) * sr)); let ph = 0; for (let i = 0; i < n; i++) { const s = i / sr; ph += TAU * (f1 + (f0 - f1) * Math.exp(-s / glide)) / sr; if (i0 + i >= 0) x[i0 + i] += Math.sin(ph) * a * Math.exp(-s / tau) * Math.min(1, s / att); } }
/** Band of noise with attack and exponential decay */
export function burst(x, sr, R, t, a, tau, f, q = 0.8, { att = 0.0003, type = 'bp', hold = 0 } = {}) { const n = Math.ceil((tau * 7 + att + hold) * sr), y = noise(n, R); filt(y, sr, type, f, q); const k = a * (type === 'bp' ? Math.sqrt(Math.max(1, q * sr / (f * 5))) : 1.4); for (let i = 0; i < n; i++) { const s = i / sr; y[i] *= k * Math.min(1, s / att) * (s < att + hold ? 1 : Math.exp(-(s - att - hold) / tau)); } return mix(x, y, sr, t); }
/** Cloud of tiny collisions: grit, gravel, splinters. at(): time of a grain, amplitudes follow a power law so a few stand out */
export function grains(x, sr, R, n, at, f0, f1, tau0, tau1, a, pow = 3) { for (let i = 0; i < n; i++) { const g = a * (0.12 + 0.88 * R() ** pow), f = R.log(f0, f1), t = Math.max(0, at(i / n)), s = R() < 0.5 ? -1 : 1, tau = R.log(tau0, tau1); mode(x, sr, t, f, g * s, tau, 0.00008); mode(x, sr, t, f * R.r(1.4, 2.3), g * s * 0.55, tau * 0.6, 0.00008); } }
export const bell = (R, m, s) => () => m + s * (R() + R() + R() - 1.5) * 1.3;
/** Minnaert bubble: a short sine that rises as the bubble closes */
export const bubble = (x, sr, t, f, a, tau, rise = 0.5) => chirp(x, sr, t, f, f * (1 + rise), tau * 1.6, a, tau, tau * 0.12);
/** Set of inharmonic partials with a slight split of every mode, which is what makes a struck plate beat */
export function modal(x, sr, R, t, base, ratios, { a = 1, tau = 0.1, damp = 0.5, tilt = 0.5, split = 0.004, spread = 0.02, att = 0.0002 } = {}) {
  ratios.forEach((r, i) => { const f = base * r * (1 + spread * (R() - 0.5)), g = a * (0.35 + 0.65 * R()) / r ** tilt, tu = tau / r ** damp * R.r(0.75, 1.3), d = split * R.r(0.3, 1.4); mode(x, sr, t, f * (1 + d), g * 0.6, tu, att); mode(x, sr, t, f * (1 - d), g * 0.45, tu * R.r(0.8, 1.25), att); });
}

/** Seamless loop: the tail is folded over the head with equal power */
export function loopify(x, sr, sec = 1) { const k = Math.round(sec * sr), n = x.length - k, y = x.slice(0, n); for (let i = 0; i < k; i++) { const u = i / k; y[i] = x[i] * Math.sin(u * Math.PI / 2) + x[n + i] * Math.cos(u * Math.PI / 2); } return y; }
/** Loudest 25 ms, presence-weighted (one-pole high-pass at 250 Hz, a shelf above 2 kHz): short clicks and long rings become comparable */
export function loudness(x, sr) { const w = Math.max(1, Math.round(0.025 * sr)), k = Math.exp(-TAU * 250 / sr), k2 = 1 - Math.exp(-TAU * 2000 / sr); let y = 0, p = 0, lp = 0, s = 0, m = 0; const q = new Float32Array(w); for (let i = 0; i < x.length; i++) { y = k * (y + x[i] - p); p = x[i]; lp += k2 * (y - lp); const v = y + 0.5 * (y - lp) + x[i] * 0.12, e = v * v; s += e - q[i % w]; q[i % w] = e; if (s > m) m = s; } return Math.sqrt(m / w); }
export const peakOf = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; };
/** Bring a one-shot to a common loudness: 0.2 rms in its loudest 25 ms, peaks rounded below 0.98 */
export function level(chs, sr, target = 0.2, hp = 28) { for (const x of chs) if (hp) filt(x, sr, 'hp', hp); let l = 0; for (const x of chs) l = Math.max(l, loudness(x, sr)); const g = l > 0 ? target / l : 0; for (const x of chs) { for (let i = 0; i < x.length; i++) { const v = x[i] * g, a = Math.abs(v); x[i] = a < 0.7 ? v : Math.sign(v) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } } return chs; }
export function fadeEnd(x, sr, sec = 0.02) { const k = Math.min(x.length, Math.round(sec * sr)); for (let i = 0; i < k; i++) x[x.length - 1 - i] *= i / k; return x; }
