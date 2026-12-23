import * as THREE from 'three';
/** Damped oscillator advanced with its exact solution: the same trace at 20 and 240 fps. w rad/s, z damping ratio < 1. */
export class Osc {
  constructor(w = 20, z = 0.7) { this.w = w; this.z = z; this.x = 0; this.v = 0; }
  /** velocity kick whose peak displacement is exactly `peak` when starting from rest */
  kick(peak) { const s = Math.sqrt(1 - this.z * this.z); this.v += peak * this.w * Math.exp(this.z / s * Math.acos(this.z)); }
  step(dt, to = 0) {
    const { w, z } = this, y = this.x - to, wd = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), c = Math.cos(wd * dt), s = Math.sin(wd * dt) / wd, v = this.v;
    this.x = to + e * (y * c + (v + z * w * y) * s); this.v = e * (v * c - (z * w * v + w * w * y) * s); return this.x;
  }
  reset() { this.x = this.v = 0; }
}
const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
/** Gun-space matrix of a node with every moving part at REST: a pistol's sights ride the slide, its barrel tilts, neither may bend the aim. */
export function restMatrix(node, model, inner, out) {
  out.identity();
  for (let o = node; o && o !== inner; o = o.parent) { let r = null; for (const k in model.parts) if (model.parts[k] === o) { r = model.rest[k]; break; } if (r) out.premultiply(m.compose(r.p, r.q, one)); else { o.updateMatrix(); out.premultiply(o.matrix); } }
  return out;
}
const a = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), p = new THREE.Vector3(), r = new THREE.Vector3(), q = new THREE.Quaternion();
/** Angle (rad) the bullet falls below its line of departure at distance D (flat-fire solution for quadratic drag), used until ctx.ballistics.solveZero exists. */
export function dropAngle(stats, D) { const k = (stats.ammo.drag === 'G1' ? 3.2e-4 : 1.55e-4) / stats.ammo.bc, x = Math.min(6, 2 * k * D); return 9.806 * (Math.exp(x) - 1 - x) / ((2 * k * stats.mv) ** 2 * D); }
/** Gun-space line of departure: from the muzzle, through the sight line at `zero` metres, plus superelevation. */
export function boreLine(ctx, stats, zero, aimM, tipM, out) {
  a.setFromMatrixPosition(aimM); p.setFromMatrixPosition(tipM); d.setFromMatrixColumn(aimM, 2).negate().normalize(); u.setFromMatrixColumn(aimM, 1).normalize(); r.crossVectors(d, u);
  const sh = r.subVectors(a, p).dot(u), solved = ctx.ballistics?.solveZero?.(stats, zero, sh), up = Number.isFinite(solved) && Math.abs(solved) < 0.35 ? solved - Math.atan2(sh, zero) : dropAngle(stats, zero);
  r.crossVectors(d, u); out.copy(a).addScaledVector(d, zero - a.sub(p).dot(d)); // a is now (aim - muzzle)
  out.sub(p).normalize(); return out.applyQuaternion(q.setFromAxisAngle(r, up));
}
