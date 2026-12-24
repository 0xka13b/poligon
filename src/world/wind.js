import { noise1, clamp, smooth } from '../core/math.js';
import { groundHeight } from './heightfield.js';

export const ROOM_WIND = 2;
export function windAt(pos, t, out, mean = ROOM_WIND) {
  const x = pos?.x ?? 0, y = pos?.y ?? 1.5, z = pos?.z ?? 0, h = Math.max(0.3, y - groundHeight(x, z));
  // gust fronts travel downwind; the direction wanders over minutes; log profile: calmer at the ground
  const a = 0.35 + 0.9 * noise1(t * 0.011, 3) + 0.22 * noise1(t * 0.13 + x * 0.004, 4), s = t * 0.22 - (x * Math.cos(a) + z * Math.sin(a)) * 0.018, g = 1 + 0.38 * noise1(s, 1) + 0.2 * noise1(s * 3.7, 2) + 0.55 * smooth((noise1(s * 0.35, 5) - 0.35) / 0.5);
  const v = Math.max(0, mean * g) * clamp(Math.log(h / 0.03 + 1) / Math.log(10 / 0.03), 0.3, 1.35); return out.set(Math.cos(a) * v, 0.06 * v * noise1(s * 2.3, 6), Math.sin(a) * v);
}
