import { decodePose, seqDiff, tickDiff } from './proto.js';
// Snapshots of one remote player and the pose to draw now. The sender's timeline is anchored on the fastest packet of the last seconds ("base"),
// so no clock sync is involved; we play it back "delay" later: one send interval plus the jitter that 85% of the packets stay under.
const N = 64, MASK = N - 1, MIN = 20, MAX = 100, EXTRA = 100, COPY = ['weapon', 'hp', 'stance', 'sprint', 'grounded', 'vaulting', 'reloading', 'light', 'laser', 'away', 'safe', 'alive'], LERP = ['x', 'y', 'z', 'pitch', 'lean', 'ads', 'moving', 'vx', 'vy', 'vz'];
export const newPose = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lean: 0, stance: 0, moving: 0, sprint: false, grounded: true, vaulting: false, ads: 0, reloading: false, light: false, laser: false, weapon: 'm4a1', hp: 100, away: false, safe: false, alive: true, vx: 0, vy: 0, vz: 0, t: 0, seq: -1, tick: 0, at: 0 });
export function createRemote() {
  const ring = Array.from({ length: N }, newPose), tmp = newPose();
  let last = null, lagAt = 0, lag = null, lo = 1e12, loPrev = 1e12, loAt = 0, step = 1000 / 60, jit = 5;
  const r = {
    count: 0, lost: 0, get jitter() { return jit; }, get delay() { return Math.min(MAX, Math.max(MIN, step + jit)); }, get newest() { return last; },
    /** a POSE packet that arrived at `now` (ms); false if malformed, a duplicate or too old */
    push(view, now) {
      if (!decodePose(view, tmp)) return false; const d = last ? seqDiff(tmp.seq, last.seq) : 1; if (d <= -N || (d <= 0 && ring[tmp.seq & MASK].seq === tmp.seq)) return false;
      const gap = last ? tickDiff(tmp.tick, last.tick) : 0; if (last && (d > 0 ? gap <= 0 : gap >= 0)) return false; // time must run with the sequence
      const at = last ? last.at + gap : 0, s = ring[tmp.seq & MASK]; Object.assign(s, tmp); s.at = at; // `at`: sender's time in ms, unwrapped
      const transit = now - at; if (now - loAt > 2000) { loPrev = now - loAt > 6000 ? 1e12 : lo; lo = 1e12; loAt = now; } if (transit < lo) lo = transit;
      const over = transit - Math.min(lo, loPrev), k = Math.max(0.4, jit * 0.08); jit = Math.min(MAX, Math.max(0, jit + (over > jit ? 0.85 : -0.15) * k));
      if (d > 0) { if (last) { r.lost += d - 1; const g = gap / d; if (g < 50) step += (g - step) * 0.05; } last = s; } r.count++; return true;
    },
    /** pose to draw at `now` into `out`; false until the first packet */
    sample(now, out) {
      if (!last) return false; const want = Math.min(lo, loPrev) + r.delay, dt = Math.max(0, now - lagAt); lagAt = now;
      // slide the playback clock instead of jumping: faster when we are too close to the edge, slower when catching up
      if (lag === null || Math.abs(want - lag) > 250) lag = want; else lag += Math.max(-0.08 * dt, Math.min(0.12 * dt, want - lag));
      const t = now - lag; let b = last, a = null;
      if (t < last.at) for (let i = 1; i < N; i++) { const q = (last.seq - i) & 65535, s = ring[q & MASK]; if (s.seq !== q || s.at >= b.at) continue; if (s.at <= t) { a = s; break; } b = s; }
      if (t >= last.at || !a) { // ahead of the newest: carry on along its velocity, at most 100 ms
        const e = t >= last.at ? Math.min(EXTRA, t - last.at) / 1000 : 0; copy(out, b); out.x += b.vx * e; out.y += b.vy * e; out.z += b.vz * e; out.t = b.at / 1000 + e; return true;
      }
      const k = (t - a.at) / (b.at - a.at), far = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 1.5 + (b.at - a.at) * 0.015; // a teleport or respawn is not a flight across the map
      copy(out, far || k >= 0.5 ? b : a); if (!far) { for (let i = 0; i < LERP.length; i++) { const n = LERP[i]; out[n] = a[n] + (b[n] - a[n]) * k; } let y = b.yaw - a.yaw; if (y > Math.PI) y -= Math.PI * 2; else if (y < -Math.PI) y += Math.PI * 2; out.yaw = a.yaw + y * k; }
      out.t = t / 1000; return true;
    },
  };
  return r;
}
function copy(o, s) { for (let i = 0; i < COPY.length; i++) o[COPY[i]] = s[COPY[i]]; for (let i = 0; i < LERP.length; i++) o[LERP[i]] = s[LERP[i]]; o.yaw = s.yaw; }
