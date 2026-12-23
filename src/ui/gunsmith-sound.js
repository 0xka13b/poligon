/** Bench sounds: short synthesised metal, cloth and switch noises on the shared audio graph. */
export function createSounds(ctx) {
  const A = ctx.audio, B = {}; let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 1073741824) - 1;
  /** modes: [Hz, gain, decay 1/s] over a noise tick */
  const metal = (dur, modes, noise, nd) => A.render(dur, (t) => { let s = rnd() * noise * Math.exp(-t * nd); for (const [f, g, d] of modes) s += Math.sin(6.2832 * f * t) * g * Math.exp(-t * d); return s * Math.min(1, t * 4000); });
  A?.onReady?.(() => {
    try {
      B.tick = metal(0.05, [[2900, 0.20, 190], [5200, 0.10, 260]], 0.35, 420);
      B.seat = metal(0.22, [[760, 0.30, 60], [1830, 0.24, 48], [3110, 0.16, 40], [4720, 0.09, 55]], 0.8, 210);
      B.mag = metal(0.24, [[240, 0.42, 48], [610, 0.30, 62], [1480, 0.16, 58], [2650, 0.07, 60]], 0.9, 150);
      B.hammer = metal(0.16, [[1240, 0.30, 85], [2870, 0.26, 62], [5030, 0.13, 70]], 0.7, 330);
      let y = 0, z = 0; B.cloth = A.render(0.26, (t) => { const n = rnd(); y += (n - y) * 0.22; z += (y - z) * 0.03; return (y - z) * 0.9 * Math.sin(Math.PI * Math.min(1, t / 0.26)) ** 2 * (0.7 + 0.3 * Math.sin(t * 90)); });
    } catch (e) { console.error('[gunsmith] sound', e); }
  });
  const play = (k, gain, rate = 1) => A?.play?.(B[k], { gain, rate: rate * (0.97 + Math.random() * 0.06) });
  return { tick: () => play('tick', 0.16), seat: (r = 1) => play('seat', 0.30 * r, r < 1 ? 0.8 : 1), mag: () => play('mag', 0.38), hammer: () => play('hammer', 0.28), cloth: () => play('cloth', 0.35), strip: () => { play('cloth', 0.3); play('seat', 0.2, 0.86); } };
}
