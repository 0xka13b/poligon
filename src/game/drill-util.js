/** Shared by the drill runner, the definitions and the drill board. */
import * as THREE from 'three';
const NB = '\u00a0';
export const num = (v, d = 0) => (v < 0 && +Math.abs(v).toFixed(d) ? '−' : '') + Math.abs(v).toFixed(d).replace('.', ',');
export const sec = (v, d = 2) => `${num(v, d)}${NB}с`;
export const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
/** index 0..3 by ascending limits (`up`: by descending ones) */
export const tier = (v, limits, up = false) => { const i = limits.findIndex((l) => (up ? v >= l : v <= l)); return i < 0 ? limits.length : i; };
export const GRADES = ['Отлично', 'Хорошо', 'Зачёт', 'Незачёт'];

const o = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion();
/** player spot `dist` metres in front of a flat target, looking at it with the head a little down (low ready) */
export function facing(target, dist, dip = 0.09) {
  target.mesh.updateWorldMatrix(true, false); n.set(0, 0, 1).applyQuaternion(target.mesh.getWorldQuaternion(q)); n.y = 0; n.normalize();
  return { x: target.position.x + n.x * dist, z: target.position.z + n.z * dist, yaw: Math.atan2(n.x, n.z), pitch: -dip, stance: 'stand' };
}
/** can the player see this point from this eye height? Target sheets themselves never count as cover. */
export function sees(ctx, x, z, eye, point, slack = 0.7) {
  o.set(x, ctx.world.groundHeight(x, z) + eye, z); d.subVectors(point, o); const L = d.length(); d.divideScalar(L);
  const hit = ctx.world.raycast(o, d, L); return !hit || !!hit.target || hit.distance > L - slack;
}
/** nearest spot to the middle of the line from which no stand, crate or berm covers any of the targets, neither on the sight line nor on the arc of the bullet */
export function clearSpot(ctx, z, eye, targets, reach = 6) {
  const free = (x) => targets.every((t) => [0, 0.004, 0.008].every((up) => [0, -0.2, 0.2].every((side) => {
    o.set(x, ctx.world.groundHeight(x, z) + eye - 0.05, z); d.subVectors(t.position, o); const L = d.length(); d.y += L * up; d.divideScalar(L).normalize(); o.x += side; return !ctx.world.raycast(o, d, up || side ? L * 0.6 : L - 1); })));
  for (let k = 0; k <= reach * 2; k++) for (const s of k ? [1, -1] : [1]) if (free(s * k / 2)) return s * k / 2; return 0;
}
/** cross wind for a shot from the player to `target`, m/s, + from the left */
export function crossWind(ctx, target) {
  const p = ctx.player.position; o.copy(p).lerp(target.position, 0.4); o.y += 1.5; const w = ctx.env?.windAt?.(o, ctx.time); if (!w) return 0;
  const dx = target.position.x - p.x, dz = target.position.z - p.z, l = Math.hypot(dx, dz) || 1; return (-dz * w.x + dx * w.z) / l;
}
export const windText = (w) => (Math.abs(w) < 0.3 ? 'ветер вдоль линии' : `ветер ${w > 0 ? 'слева' : 'справа'} ${num(Math.abs(w), 1)}${NB}м/с`);
export const rounds = (h) => (h?.id ? h.mag + h.chamber : 0);
