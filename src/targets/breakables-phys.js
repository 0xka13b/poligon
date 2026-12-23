// Two tiny solvers over the same static world (cached ground + yawed boxes + upright drums):
//  RB     - upright cylinders and spheres with real inertia, contact impulses and friction, body against body, sleeping
//  Debris - hundreds of shards/chunks as spheres that settle on their flat side
import * as THREE from 'three';
const V = () => new THREE.Vector3(), G = 9.81, _d = V(), _n = V(), _r = V(), _v = V(), _t = V(), _q = new THREE.Quaternion(), _w = V(), _l = V(), _up = V().set(0, 1, 0), _a = V(), _ra = V(), _rb = V(), _x = V(), _p = V();

export function createStatic(groundHeight, x0, x1, z0, z1, cell = 0.25) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, H = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) H[j * nx + i] = groundHeight(x0 + i * cell, z0 + j * cell);
  const boxes = [], S = {
    boxes, ground(x, z) { const u = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), v = Math.min(nz - 1.001, Math.max(0, (z - z0) / cell)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * nx + i; return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + nx] * (1 - a) + H[k + nx + 1] * a) * b; },
    box(x, y, z, hx, hy, hz, yaw = 0) { boxes.push({ x, y, z, hx, hy, hz, c: Math.cos(yaw), s: Math.sin(yaw), R: Math.hypot(hx, hz) }); }, drum(x, y, z, r, hy) { boxes.push({ x, y, z, r, hy, R: r }); },
    /** deepest contact of a sphere; writes n, returns depth (>0 inside) */
    probe(p, rad, n) {
      let best = this.ground(p.x, p.z) - (p.y - rad); n.set(0, 1, 0);
      for (const b of boxes) {
        const dx = p.x - b.x, dz = p.z - b.z, dy = p.y - b.y; if (dy > b.hy + rad || dy < -b.hy - rad || dx * dx + dz * dz > (b.R + rad) ** 2) continue;
        if (b.r) { const q = Math.hypot(dx, dz), top = b.hy + rad - Math.abs(dy), side = b.r + rad - q; if (side <= 0) continue; const m = top < side || q < 1e-4 ? top : side; if (m > best) { best = m; if (m === top) n.set(0, Math.sign(dy) || 1, 0); else n.set(dx / q, 0, dz / q); } continue; }
        const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, px = b.hx + rad - Math.abs(lx), py = b.hy + rad - Math.abs(dy), pz = b.hz + rad - Math.abs(lz); if (px <= 0 || pz <= 0) continue; const m = Math.min(px, py, pz); if (m <= best) continue; best = m;
        if (m === py) n.set(0, Math.sign(dy) || 1, 0); else if (m === px) { const s = Math.sign(lx) || 1; n.set(b.c * s, 0, -b.s * s); } else { const s = Math.sign(lz) || 1; n.set(b.s * s, 0, b.c * s); }
      } return best;
    } }; return S;
}

export class RB {
  /** {r, h (full height, 0 for a sphere), m, e, mu} */
  constructor({ r, h = 0, m, e = 0.2, mu = 0.5 }) {
    Object.assign(this, { r, h, m, e, mu }); this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.w = V(); this.ax = V().set(0, 1, 0); this.asleep = true; this.off = true; this.still = 0; this.R = h ? Math.hypot(r, h / 2) : r; this.onImpact = null; this.moved = false;
    this.im = 1 / m; if (h) { this.ia = 2 / (m * r * r); this.it = 12 / (m * (3 * r * r + h * h)); } else this.ia = this.it = 2.5 / (m * r * r);
    this.pts = []; if (h) for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28318; this.pts.push(V().set(Math.cos(a) * r, s * h / 2, Math.sin(a) * r)); } else this.pts.push(V());
  }
  iinv(x, o) { const k = this.ax.dot(x) * (this.ia - this.it); return o.copy(x).multiplyScalar(this.it).addScaledVector(this.ax, k); }
  velAt(r, o) { return o.crossVectors(this.w, r).add(this.v); }
  wake() { if (this.asleep) { this.watch = 0; this.mark = null; } this.asleep = false; this.still = 0; this.moved = true; }
  impulse(J, at) { this.wake(); this.v.addScaledVector(J, this.im); _r.copy(at).sub(this.p); _x.crossVectors(_r, J); this.w.add(this.iinv(_x, _a)); }
  /** signed containment of a world point in this body's volume; writes outward normal */
  contain(p, n) { _l.copy(p).sub(this.p); if (!this.h) { const q = _l.length(); if (q >= this.r) return 0; n.copy(_l).divideScalar(q || 1); return this.r - q; } const y = _l.dot(this.ax), ay = this.h / 2 - Math.abs(y); if (ay <= 0) return 0; _l.addScaledVector(this.ax, -y); const q = _l.length(), side = this.r - q; if (side <= 0) return 0; if (ay < side) { n.copy(this.ax).multiplyScalar(Math.sign(y)); return ay; } n.copy(_l).divideScalar(q || 1); return side; }
}
const k = (r, b, d) => { _x.crossVectors(r, d); b.iinv(_x, _a); _x.crossVectors(_a, r); return b.im + _x.dot(d); };
const app = (b, r, d, s) => { b.v.addScaledVector(d, s * b.im); _x.crossVectors(r, d).multiplyScalar(s); b.w.add(b.iinv(_x, _a)); };
function solve(A, B, pt, n, depth, h, first) {
  _ra.copy(pt).sub(A.p); A.velAt(_ra, _v); if (B) { _rb.copy(pt).sub(B.p); _v.sub(B.velAt(_rb, _w)); }
  const vn = _v.dot(n); if (first && vn < -0.8) { A.onImpact?.(-vn, pt, B); if (B) B.onImpact?.(-vn, pt, A); if (A.off || B?.off) return; }
  const K = k(_ra, A, n) + (B ? k(_rb, B, n) : 0), e = first && vn < -0.5 ? Math.min(A.e, B?.e ?? 1) : 0, j = (-(1 + e) * vn + Math.min(1.2, Math.max(0, depth - 0.0008) * 0.18 / h)) / K; if (j <= 0) return;
  app(A, _ra, n, j); if (B) app(B, _rb, n, -j);
  _t.copy(_v).addScaledVector(n, -vn); const vt = _t.length(); if (vt < 1e-4) return; _t.divideScalar(vt); const f = -Math.min(A.mu * j, vt / (k(_ra, A, _t) + (B ? k(_rb, B, _t) : 0))); app(A, _ra, _t, f); if (B) app(B, _rb, _t, -f);
}
export class RBWorld {
  constructor(S) { this.S = S; this.list = []; this.acc = 0; }
  add(b) { this.list.push(b); return b; }
  /** wake whatever leaned on something that is gone */
  wakeNear(p, R) { for (const b of this.list) if (!b.off && b.asleep && b.p.distanceTo(p) < R + b.R) b.wake(); }
  step(dt) {
    let any = false; for (const b of this.list) if (!b.off && !b.asleep) { any = true; break; } if (!any) return false;
    const h = 1 / 200; this.acc = Math.min(this.acc + dt, 0.05); while (this.acc >= h) { this.acc -= h; this.sub(h); } return true;
  }
  sub(h) {
    const L = this.list; for (const b of L) if (!b.off && !b.asleep) { b.v.y -= G * h; b.v.multiplyScalar(1 - 0.12 * h); b.w.multiplyScalar(1 - (b.v.lengthSq() < 0.09 ? 4 : b.h ? 0.6 : 1.2) * h); }
    for (let it = 0; it < 4; it++) for (let i = 0; i < L.length; i++) {
      const A = L[i]; if (A.off || A.asleep) continue;
      for (const l of A.pts) { _p.copy(l).applyQuaternion(A.q).add(A.p); const d = this.S.probe(_p, A.h ? 0 : A.r, _n); if (d > 0) { if (!A.h) _p.addScaledVector(_n, -A.r); solve(A, null, _p, _n, d, h, it === 0); if (A.off) break; } }
      for (let j = 0; j < L.length && !A.off; j++) { const B = L[j]; if (B === A || B.off || A.p.distanceToSquared(B.p) > (A.R + B.R) ** 2) continue; if (!B.asleep && j < i) continue; this.pair(A, B, h, it === 0); if (!B.off && !A.off) this.pair(B, A, h, it === 0); }
    }
    for (const b of L) { if (b.off || b.asleep) continue; b.p.addScaledVector(b.v, h); const w = b.w.length(); if (w > 60) b.w.multiplyScalar(60 / w); _q.set(b.w.x * h / 2, b.w.y * h / 2, b.w.z * h / 2, 0).multiply(b.q); b.q.set(b.q.x + _q.x, b.q.y + _q.y, b.q.z + _q.z, b.q.w + _q.w).normalize(); b.ax.copy(_up).applyQuaternion(b.q);
      b.still = b.v.lengthSq() < 0.004 && b.w.lengthSq() < 0.5 ? b.still + h : 0; // contact chatter can keep a resting body warm for ever: also sleep when it has gone nowhere for a while
      b.watch = (b.watch ?? 0) + h; if (b.watch > 0.7) { b.watch = 0; if (b.mark && b.mark.distanceToSquared(b.p) < 3.6e-5 && b.axm.dot(b.ax) > 0.9995) b.still = 1; (b.mark ??= V()).copy(b.p); (b.axm ??= V()).copy(b.ax); }
      if (b.still > 0.35 || b.p.y < -20) { b.asleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); } }
  }
  pair(A, B, h, first) { // points of A in the volume of B
    for (const l of A.pts) { _p.copy(l).applyQuaternion(A.q).add(A.p); let d; if (!A.h) { _d.copy(B.p).sub(_p); if (B.h) { const y = Math.max(-B.h / 2, Math.min(B.h / 2, -_d.dot(B.ax))); _d.addScaledVector(B.ax, y); d = A.r + B.r - _d.length(); } else d = A.r + B.r - _d.length(); if (d <= 0) continue; _n.copy(_d).normalize().negate(); _p.addScaledVector(_n, -A.r); } else { d = B.contain(_p, _n); if (d <= 0) continue; }
      if (B.asleep) { B.velAt(_r.copy(_p).sub(B.p), _w); A.velAt(_rb.copy(_p).sub(A.p), _v); if (Math.abs(_v.dot(_n)) > 0.12) B.wake(); else { solve(A, null, _p, _n, d, h, first); continue; } } solve(A, B, _p, _n, d, h, first); if (A.off || B.off) return; }
  }
}

/** Shards and chunks. Each slot: pose, velocity, thin axis to lie on. Rendering is up to the owner through set(i, matrix). */
export class Debris {
  constructor(S, cap, set, hide) { this.S = S; this.cap = cap; this.set = set; this.hide = hide; this.s = Array.from({ length: cap }, () => ({ on: false, p: V(), v: V(), q: new THREE.Quaternion(), w: V(), flat: V(), r: 0.01, thin: 0.002, life: 0, sleep: false, still: 0, e: 0.3, mu: 0.6, scale: 1, hits: 0, onLand: null })); this.next = 0; this.live = 0; this.m = new THREE.Matrix4(); this.sc = V(); }
  spawn() { const i = this.next; this.next = (i + 1) % this.cap; const o = this.s[i]; if (!o.on) this.live++; o.on = true; o.sleep = false; o.still = 0; o.hits = 0; o.scale = 1; o.life = 24 + Math.random() * 8; o.onLand = null; o.i = i; return o; }
  clear() { for (const o of this.s) if (o.on) { o.on = false; this.hide(o.i); } this.live = 0; }
  update(dt) {
    if (!this.live || dt <= 0) return; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (const o of this.s) {
      if (!o.on) continue; o.life -= dt; if (o.life < 0.6) { o.scale = Math.max(0, o.life / 0.6); if (o.life <= 0) { o.on = false; this.live--; this.hide(o.i); continue; } } else if (o.sleep) continue;
      if (!o.sleep) for (let k = 0; k < n; k++) {
        o.v.y -= G * h; o.v.multiplyScalar(1 - 0.35 * h); o.p.addScaledVector(o.v, h); _q.set(o.w.x * h / 2, o.w.y * h / 2, o.w.z * h / 2, 0).multiply(o.q); o.q.set(o.q.x + _q.x, o.q.y + _q.y, o.q.z + _q.z, o.q.w + _q.w).normalize();
        // support radius along the contact normal: thin when flat, full when on edge
        _d.copy(o.flat).applyQuaternion(o.q); const lie = Math.abs(_d.y), rad = o.thin + (o.r - o.thin) * 0.75 * (1 - lie * lie), d = this.S.probe(o.p, rad, _n); if (d <= 0) continue;
        o.p.addScaledVector(_n, d); const vn = o.v.dot(_n); if (vn < 0) { _t.copy(o.v).addScaledVector(_n, -vn); const f = Math.max(0, 1 - o.mu * (1 + (vn < -0.5 ? 1 : 0)) * (vn < -0.3 ? 0.35 : 9 * h)); o.v.copy(_t).multiplyScalar(f).addScaledVector(_n, vn < -0.35 ? -vn * o.e : 0); if (vn < -0.7) { if (o.onLand && o.hits < 2) o.onLand(o, -vn, _n); o.hits++; o.w.set(_n.y * o.v.z, 0, -_n.y * o.v.x).multiplyScalar(0.6 / Math.max(o.r, 0.012)); o.w.x += (Math.random() - 0.5) * 8; o.w.z += (Math.random() - 0.5) * 8; } }
        // tip over onto the flat side
        if (_d.dot(_n) < 0) _d.negate(); _x.crossVectors(_d, _n); o.w.multiplyScalar(1 - Math.min(1, 9 * h)).addScaledVector(_x, 160 * h); if (o.v.lengthSq() < 0.006 && _x.lengthSq() < 0.02) { o.still += h; if (o.still > 0.12) { _q.setFromUnitVectors(_d, _n); o.q.premultiply(_q); o.sleep = true; break; } } else o.still = 0;
      }
      this.set(o.i, this.m.compose(o.p, o.q, this.sc.setScalar(o.scale)), o);
    }
  }
}
