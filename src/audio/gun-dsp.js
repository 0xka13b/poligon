// Pure DSP helpers shared by the page, the worker and the node analyser. No WebAudio here.
export { rng } from '../core/math.js';
export const TAU = Math.PI * 2, db = (x) => 10 ** (x / 20);

/** RBJ biquad over a whole buffer, in place. type: lp hp bp(0 dB peak) pk ls hs */
export function biquad(x, sr, type, f, q = 0.707, gain = 0, from = 0, to = x.length) {
  const w = TAU * Math.min(f, sr * 0.47) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40); let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else if (type === 'pk') { b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  else { const s = 2 * Math.sqrt(A) * al, k = type === 'ls' ? 1 : -1; b0 = A * (A + 1 - k * (A - 1) * c + s); b1 = 2 * k * A * (A - 1 - k * (A + 1) * c); b2 = A * (A + 1 - k * (A - 1) * c - s); a0 = A + 1 + k * (A - 1) * c + s; a1 = -2 * k * (A - 1 + k * (A + 1) * c); a2 = A + 1 + k * (A - 1) * c - s; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = from; i < to; i++) { const s = x[i], y = b0 * s + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2 + 1e-20; x2 = x1; x1 = s; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
export const peak = (x) => { let m = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > m) m = a; } return m; };
export const scale = (x, k) => { for (let i = 0; i < x.length; i++) x[i] *= k; return x; };

/** Sparse +-impulses, `d0`..`d1` per second: the reflections of a shock off a cluttered place are grainy, white noise is a hiss */
export function velvet(n, sr, R, d0, d1 = d0, mix = 0.25) {
  const x = new Float32Array(n); let t = 0;
  while (t < n) { const d = d0 + (d1 - d0) * Math.min(1, t / n * 3), a = Math.sqrt(sr / d) * (0.4 + 1.2 * R()); x[t | 0] += R() < 0.5 ? -a : a; t += sr / d * (0.15 + 1.7 * R()); }
  if (mix) for (let i = 0; i < n; i++) x[i] += (R() + R() + R() - 1.5) * 2 * mix; return x;
}
/** Friedlander / N-wave with a finite rise and a slightly rough decay. tp: positive phase (s) */
export function nwave(x, sr, t, tp, amp, { b = 1, rise = 0.00003, neg = 1 } = {}) {
  const i0 = Math.max(0, Math.floor(t * sr)), n = Math.ceil(tp * 9 * sr), rs = Math.max(rise, 0.7 / sr);
  for (let i = i0; i < Math.min(x.length, i0 + n); i++) { const u = (i / sr - t); if (u < 0) continue; const k = u / tp, v = (1 - k) * Math.exp(-b * k); x[i] += amp * Math.min(1, u / rs) * (v < 0 ? v * neg : v); }
}
/** symmetric aerodynamic N-wave of a supersonic bullet, dur seconds */
export function crackWave(x, sr, t, dur, amp) { const i0 = Math.floor(t * sr), n = Math.max(3, Math.round(dur * sr)); for (let i = 0; i < n && i0 + i < x.length; i++) if (i0 + i >= 0) x[i0 + i] += amp * (1 - 2 * i / (n - 1)); }

// f: lowest mode, hi: highest, tau: decay of the lowest, n: modes, noise: contact noise, thud: gain of the body thump
export const MATS = {
  steel: { f: 1450, hi: 9200, tau: 0.017, n: 13, noise: 0.8, w: 0.00007 }, heavy: { f: 620, hi: 6800, tau: 0.022, n: 14, noise: 0.8, w: 0.00013 }, alu: { f: 1050, hi: 7400, tau: 0.0085, n: 11, noise: 0.9, w: 0.0001 },
  sheet: { f: 780, hi: 8200, tau: 0.028, n: 15, noise: 0.7, w: 0.0001 }, poly: { f: 430, hi: 3600, tau: 0.0052, n: 9, noise: 1, w: 0.0003 }, brass: { f: 3300, hi: 12500, tau: 0.034, n: 9, noise: 0.4, w: 0.00005 },
  hull: { f: 520, hi: 4200, tau: 0.0045, n: 8, noise: 0.9, w: 0.0004 }, dirt: { f: 120, hi: 900, tau: 0.007, n: 6, noise: 1.4, w: 0.0012 }, hand: { f: 170, hi: 1500, tau: 0.006, n: 6, noise: 0.9, w: 0.0009 },
};
/** Two parts hitting: a burst of damped inharmonic modes, contact noise, a body thump, and the small rebounds that make it sound like metal instead of a bell.
 *  C: stable rng (the part's own voice), R: per-take rng */
export function impact(x, sr, C, R, t, mat, gain, { pitch = 1, ring = 1, thud = 0.25, bounce = 0.3, thudF = 170 } = {}) {
  const m = MATS[mat], hits = [[0, 1]]; let bt = 0.004 + R() * 0.007, bg = bounce; while (bg > 0.05 && hits.length < 4) { hits.push([bt, bg * (0.6 + 0.6 * R())]); bt += 0.004 + R() * 0.016; bg *= 0.5; }
  const ex = Math.exp;
  for (let k = 0; k < m.n; k++) {
    const u = k / (m.n - 1), f = m.f * (m.hi / m.f) ** (u ** 0.85) * pitch * (1 + 0.16 * (C() - 0.5)) * (1 + 0.006 * (R() - 0.5)), a = (0.35 + 0.65 * C()) * (0.6 + 0.8 * R()) * ex(-1.1 * u) / Math.sqrt(m.n) * gain; if (f > sr * 0.45) continue;
    const tau = m.tau * ring * (m.f * pitch / f) ** 0.45 * (0.7 + 0.6 * C()), w = TAU * f / sr;
    for (const [ht, hg] of hits) {
      const i0 = ((t + ht) * sr) | 0, n = Math.min(x.length - i0, (tau * 7 * sr) | 0), r = ex(-1 / (tau * sr)), c = 2 * r * Math.cos(w); let y1 = 0, y0 = r * Math.sin(w), rise = m.w * sr;
      for (let i = 1; i < n; i++) { x[i0 + i] += y0 * a * hg * (i < rise ? i / rise : 1); const y = c * y0 - r * r * y1; y1 = y0; y0 = y; }
    }
  }
  for (const [ht, hg] of hits) { // contact noise: one-pole coloured, 1-5 ms
    const i0 = ((t + ht) * sr) | 0, td = (0.0012 + m.w * 5) * (0.8 + 0.5 * R()), n = Math.min(x.length - i0, (td * 7 * sr) | 0), k = Math.min(0.9, m.hi * pitch * 3.2 / sr); let lp = 0; for (let i = 0; i < n; i++) { lp += k * ((R() * 2 - 1) - lp); x[i0 + i] += lp * m.noise * 0.55 * gain * hg * ex(-i / sr / td) * Math.min(1, i / (m.w * sr + 1)); }
  }
  if (thud) for (const [k, g, tau, fr] of [[1, 0.42, 0.013, 0.08], [2.7 + 0.8 * C(), 0.62, 0.0062, 0.1], [4.6 + C(), 0.4, 0.004, 0.1]]) { // the body of the part and the hands behind it
    const i0 = (t * sr) | 0, n = Math.min(x.length - i0, (tau * 7 * sr) | 0), f = thudF * k * (1 + fr * (R() * 2 - 1)); for (let i = 0; i < n; i++) { const s = i / sr; x[i0 + i] += Math.sin(TAU * f * s * (1 + 0.4 * ex(-s / 0.005))) * thud * g * gain * ex(-s / tau) * Math.min(1, s / 0.0007); }
  }
}
/** Sliding contact: grain noise through a wandering band, swelling with the speed of the part. shape 0 = even, 1 = ends fast */
export function scrape(x, sr, R, t, dur, gain, { f = 2600, q = 0.9, grain = 1600, shape = 0.5, f2 = f * 1.35 } = {}) {
  const n = Math.max(8, (dur * sr) | 0), v = velvet(n, sr, R, grain, grain * 1.6, 0.35), w = Float32Array.from(v); biquad(v, sr, 'bp', f, q); biquad(w, sr, 'bp', f2 * 1.9, q * 1.3); const i0 = (t * sr) | 0; let am = 1, tgt = 1;
  for (let i = 0; i < n && i0 + i < x.length; i++) { if (i % 160 === 0) tgt = 0.45 + 1.1 * R(); am += (tgt - am) * 0.012; const u = i / n; x[i0 + i] += (v[i] + 0.55 * w[i]) * am * gain * 0.27 * Math.min(1, u * 9) * Math.min(1, (1 - u) * 14) * (1 - shape + shape * 1.6 * u); }
}
/** Coil spring under a carrier: dense, dispersive partials that beat */
export function twang(x, sr, C, R, t, dur, gain, f = 620) {
  for (let k = 0; k < 11; k++) { const fr = f * (1 + k * 0.37 + 0.055 * k * k) * (1 + 0.05 * (C() - 0.5)), a = gain * (0.4 + 0.6 * C()) / (2.2 + k * 0.7), tau = dur / (3 + k * 0.45), i0 = ((t + 0.0012 * k) * sr) | 0, n = Math.min(x.length - i0, (dur * 1.6 * sr) | 0), ph = R() * TAU, am = 17 + 23 * C();
    for (let i = 0; i < n; i++) { const s = i / sr; x[i0 + i] += Math.sin(TAU * fr * s * (1 - 0.35 * s) + ph) * a * Math.exp(-s / tau) * (0.7 + 0.3 * Math.sin(TAU * am * s)) * Math.min(1, s / 0.003); } }
}

// ---------------------------------------------------------------- analysis
export function fft(re, im, inv = false) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (inv ? TAU : -TAU) / len, h = len >> 1, cr = Math.cos(a), ci = Math.sin(a); for (let i = 0; i < n; i += len) { let wr = 1, wi = 0; for (let k = i; k < i + h; k++) { const m = k + h, tr = re[m] * wr - im[m] * wi, ti = re[m] * wi + im[m] * wr; re[m] = re[k] - tr; im[m] = im[k] - ti; re[k] += tr; im[k] += ti; const t = wr * cr - wi * ci; wi = wr * ci + wi * cr; wr = t; } } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
export function convolve(a, b) { let n = 1; while (n < a.length + b.length) n <<= 1; const D = Float64Array, ar = new D(n), ai = new D(n), br = new D(n), bi = new D(n); ar.set(a); br.set(b); fft(ar, ai); fft(br, bi); for (let i = 0; i < n; i++) { const r = ar[i] * br[i] - ai[i] * bi[i]; ai[i] = ar[i] * bi[i] + ai[i] * br[i]; ar[i] = r; } fft(ar, ai, true); return Float32Array.from(ar.subarray(0, a.length + b.length)); }
