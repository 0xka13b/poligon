/**
 * Holds 60 fps by lowering the resolution of the scene (never of the canvas) in four steps. Meant not to oscillate: a step up needs a long calm stretch
 * with measured headroom, and a step up that failed once is not tried again until reset(). When the processor is the limit it leaves the picture alone.
 */
export const STEPS = [1, 0.9, 0.8, 0.7];
const N = 48, SLOW = 20 /* ms: a missed 60 Hz frame */;
export function createAdaptive(renderer, apply) {
  const gl = renderer.getContext(), X = gl.getExtension('EXT_disjoint_timer_query_webgl2'), ivl = new Float32Array(N), gpu = new Float32Array(N), sorted = new Float32Array(N), pool = [], flying = [];
  let level = 0, top = 0, n = 0, g = 0, last = 0, skip = 30, calm = 0, start = 0, raised = false, locked = false, open = null;
  const clear = (pause) => { n = g = 0; skip = pause; }, set = (l) => { level = l; calm = 0; clear(20); apply(STEPS[l]); };
  const mean = () => { let s = 0; for (const v of ivl) s += v; return s / N; }, slow = () => { let k = 0; for (const v of ivl) if (v > SLOW) k++; return k / N; };
  const gpuMs = () => { if (g < N) return 0; sorted.set(gpu); sorted.sort(); return sorted[N >> 1]; };
  return {
    get scale() { return STEPS[level]; }, get info() { return { level, top, locked, gpu: gpuMs(), mean: n < N ? 0 : mean(), slow: n < N ? 0 : slow() }; },
    reset() { level = top = 0; calm = start = last = 0; raised = locked = false; clear(30); },
    /** the clock must not run through menus and hidden tabs */
    pause() { last = 0; clear(20); },
    begin() { if (!X || open || flying.length > 3) return; open = pool.pop() ?? gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, open); },
    end(now) {
      if (open) { gl.endQuery(X.TIME_ELAPSED_EXT); flying.push(open); open = null; }
      while (flying.length && gl.getQueryParameter(flying[0], gl.QUERY_RESULT_AVAILABLE)) { const q = flying.shift(); if (!skip) gpu[g++ % N] = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; pool.push(q); }
      const dt = now - last; last = now; if (dt > 120) return; if (skip) { skip--; return; } ivl[n++ % N] = dt; if (n < N || n % 16 || locked) return;
      const ms = gpuMs();
      if (slow() > 0.25) {
        if (ms && ms < 10) { calm = 0; return; } // the graphics chip has time to spare: the processor is late, fewer pixels would not help
        if (raised) { top = level + 1; raised = false; } if (!level) start = mean();
        if (level < STEPS.length - 1) set(level + 1); else if (!ms && mean() > start * 0.97) { locked = true; set(0); } return;
      }
      if (level <= top || slow() > 0.04) { calm = 0; return; }
      const cost = ms ? ms * (STEPS[level - 1] / STEPS[level]) ** 2 : 0; calm = cost < 12.5 ? calm + 16 : 0; if (calm > (ms ? 480 : 3600)) { raised = true; set(level - 1); }
    },
  };
}
