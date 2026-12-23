import { DEG, clamp, gauss, rng, noise1 } from '../core/math.js';
import { Osc } from './handling-math.js';
/**
 * How the mechanism feels. gun: share of the free recoil the gun shows around the grip/shoulder, cam: share the head takes, climb: share that stays in the aim until the
 * player pulls it back (self: part of that which relaxes by itself). piv: point the gun rotates about [y, z] in gun space. bias: + pulls right, wob: width of the pattern.
 */
const FEEL = {
  ar: { gun: 1.0, cam: 0.32, climb: 0.27, self: 0.5, piv: [-0.03, 0.27], bias: 0.18, wob: 0.8, buzz: 1.0 },
  ak: { gun: 1.18, cam: 0.42, climb: 0.38, self: 0.4, piv: [-0.05, 0.28], bias: 0.75, wob: 1.0, buzz: 1.5 },
  scar: { gun: 0.9, cam: 0.32, climb: 0.30, self: 0.45, piv: [-0.03, 0.27], bias: 0.3, wob: 0.75, buzz: 1 },
  roller: { gun: 0.9, cam: 0.30, climb: 0.28, self: 0.5, piv: [-0.03, 0.26], bias: -0.1, wob: 0.6, buzz: 0.8 },
  pistol: { gun: 2.7, cam: 0.22, climb: 0.26, self: 0.6, piv: [-0.075, 0.075], bias: -0.12, wob: 0.7, buzz: 0.8 },
  revolver: { gun: 2.3, cam: 0.24, climb: 0.28, self: 0.6, piv: [-0.085, 0.08], bias: -0.15, wob: 0.6, buzz: 0.7 },
  pump: { gun: 0.9, cam: 0.42, climb: 0.30, self: 0.65, piv: [-0.06, 0.33], bias: 0.3, wob: 0.6, buzz: 1.1 },
  bolt: { gun: 0.8, cam: 0.5, climb: 0.26, self: 0.7, piv: [-0.05, 0.36], bias: 0.25, wob: 0.5, buzz: 1 },
  belt: { gun: 1.0, cam: 0.40, climb: 0.26, self: 0.35, piv: [-0.05, 0.30], bias: -0.45, wob: 1.1, buzz: 1.5 },
};
export function createRecoil() {
  const gun = { pitch: new Osc(), yaw: new Osc(), roll: new Osc(), back: new Osc(), lift: new Osc() }, buzz = { x: new Osc(95, 0.22), y: new Osc(78, 0.24), z: new Osc(88, 0.2) }, cam = { pitch: new Osc(), yaw: new Osc(), roll: new Osc() };
  const all = [...Object.values(gun), ...Object.values(buzz), ...Object.values(cam)];
  const R = {
    gun, buzz, cam, feel: FEEL.ar, shots: 0, idle: 9, feed: { pitch: 0, yaw: 0 }, debt: { pitch: 0, yaw: 0 }, pattern: [], out: { pitch: 0, yaw: 0, roll: 0 },
    set(stats) {
      const A = stats.weapon.action, F = (R.feel = FEEL[A] ?? FEEL.ar), w = 8 + 2 * stats.recoil.recover * Math.pow(3.4 / Math.max(stats.weapon.sidearm ? 3.4 : stats.mass, 1), 0.15);
      gun.pitch.w = w; gun.pitch.z = 0.5; gun.yaw.w = w * 0.9; gun.yaw.z = 0.62; gun.roll.w = w * 1.1; gun.roll.z = 0.5; gun.back.w = w * 1.45; gun.back.z = 0.72; gun.lift.w = w; gun.lift.z = 0.68;
      cam.pitch.w = Math.min(17, w * 0.62); cam.pitch.z = 0.74; cam.yaw.w = 13; cam.yaw.z = 0.7; cam.roll.w = 21; cam.roll.z = 0.42;
      const r = rng([...stats.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7)), seed = r() * 90; // the horizontal pattern belongs to the gun: it can be learned
      R.pattern = Array.from({ length: 48 }, (_, i) => F.bias * Math.min(1, 0.35 + i * 0.16) + F.wob * noise1(i * 0.27 + seed, 3) * Math.min(1, i / 5)); R.reset();
    },
    reset() { for (const o of all) o.reset(); R.feed.pitch = R.feed.yaw = R.debt.pitch = R.debt.yaw = 0; R.shots = 0; },
    /** hold: product of stance, support and grip modifiers; hip 0..1 */
    fire(stats, hold, hip) {
      const F = R.feel, rc = stats.recoil, i = R.shots++; R.idle = 0;
      const brace = i === 0 ? 1.12 : 0.82 + 0.24 * Math.exp(-i / 2.5), amp = hold * brace * (1 + 0.09 * gauss()), side = -(R.pattern[i % 48] + 0.32 * gauss()), show = F.gun * (1 + 0.3 * hip);
      const P = rc.pitch * DEG * amp, Y = rc.yaw * DEG * amp * side;
      gun.pitch.kick(P * show); gun.yaw.kick(Y * show); gun.roll.kick(rc.roll * DEG * hold * (0.55 + 0.45 * Math.random()) * (Math.random() < 0.72 ? 1 : -1)); gun.back.kick(rc.back * Math.sqrt(hold) * (0.93 + 0.14 * Math.random())); gun.lift.kick(rc.back * 0.13 * amp);
      const b = F.buzz * Math.min(1.6, 0.6 + rc.pitch * 0.25) * 0.13 * DEG; buzz.x.kick(b * gauss()); buzz.y.kick(b * gauss()); buzz.z.kick(b * 3 * gauss());
      cam.pitch.kick(P * F.cam); cam.yaw.kick(Y * F.cam); cam.roll.kick(rc.roll * DEG * 0.24 * hold * (i % 2 ? 1 : -1) * (0.6 + 0.6 * Math.random()));
      const c = F.climb * (1 + 0.15 * hip); R.feed.pitch += P * c; R.feed.yaw += Y * c; R.debt.pitch += P * c * F.self; R.debt.yaw += Y * c * F.self;
    },
    step(dt) { gun.pitch.step(dt); gun.yaw.step(dt); gun.roll.step(dt); gun.back.step(dt); gun.lift.step(dt); buzz.x.step(dt); buzz.y.step(dt); buzz.z.step(dt); },
    /** once per frame: writes the camera offset (player.kick) and moves the real aim (player.yaw/pitch). dyaw/dpitch: what the mouse did this frame. */
    drive(dt, player, dyaw, dpitch, headX, headY, headZ) {
      R.idle += dt; if (R.idle > 0.34) R.shots = 0; const f = 1 - Math.exp(-26 * dt), fp = R.feed.pitch * f, fy = R.feed.yaw * f; R.feed.pitch -= fp; R.feed.yaw -= fy; let mp = fp, my = fy; const D = R.debt;
      // the player already pulled it down: do not relax the same climb twice
      if (dpitch < 0) D.pitch = Math.max(0, D.pitch + dpitch); if (dyaw * D.yaw < 0) D.yaw = Math.abs(dyaw) > Math.abs(D.yaw) ? 0 : D.yaw + dyaw;
      if (R.idle > 0.11) { const g = 1 - Math.exp(-5.5 * dt); mp -= D.pitch * g; my -= D.yaw * g; D.pitch -= D.pitch * g; D.yaw -= D.yaw * g; }
      player.pitch = clamp(player.pitch + mp, -85 * DEG, 85 * DEG); player.yaw += my;
const k = player.kick, o = R.out; if (!k) return;
      cam.pitch.x += k.pitch - o.pitch; cam.yaw.x += k.yaw - o.yaw; cam.roll.x += k.roll - o.roll; // shocks other systems added since the last frame (explosions)
      cam.pitch.step(dt); cam.yaw.step(dt); cam.roll.step(dt); k.pitch = o.pitch = cam.pitch.x + headX; k.yaw = o.yaw = cam.yaw.x + headY; k.roll = o.roll = cam.roll.x + headZ;
    },
  };
  return R;
}
