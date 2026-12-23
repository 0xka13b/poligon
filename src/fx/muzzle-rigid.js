/**
 * Small rigid bodies (cases, links, magazines): torque-free tumbling from conserved angular momentum, impulse contacts with friction at real contact points.
 * shape = { mass, inertia:[x,y,z] (local, kg m2), pts: Float32Array [x,y,z,r, ...] contact spheres, bounce: multiplier, reach: bounding radius }
 */
import * as THREE from 'three';
const STEP = 1 / 400, G = 9.81;
//              restitution, friction, rolling loss 1/s
export const SURF = { concrete: [0.46, 0.38, 1.6], metal: [0.5, 0.3, 1.2], steel: [0.52, 0.3, 1.2], wood: [0.4, 0.45, 2.4], glass: [0.5, 0.25, 1.2], plastic: [0.35, 0.45, 2.5], paper: [0.2, 0.6, 6], rubber: [0.5, 0.8, 6], gravel: [0.26, 0.75, 16], dirt: [0.17, 0.75, 14], mud: [0.05, 1, 40], grass: [0.1, 0.85, 26], sand: [0.06, 1, 40], sandbag: [0.1, 0.9, 22], fabric: [0.08, 0.9, 25], water: [0, 1, 40], flesh: [0.2, 0.9, 20] };
const R = new Float64Array(9), W = [0, 0, 0], T = [0, 0, 0], v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), dq = new THREE.Quaternion();

/** ground the eye sees: inside the shed that is the top of the slab, not the terrain under it */
export const floorHeight = (ctx, x, z) => { const y = ctx.world.groundHeight(x, z), s = ctx.structures; return s && x > -16.3 && x < 16.3 && z > -0.75 && z < 7.35 ? Math.max(y, s.slabY) : y; };
export function createBody() { return { p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), L: new THREE.Vector3(), w: new THREE.Vector3(), shape: null, awake: false, age: 0, still: 0, hits: 0, y: -1e9, ny: new THREE.Vector3(0, 1, 0), sx: 1e9, sz: 1e9, surface: 'dirt', hitV: 0, near: null, acc: 0, landed: false }; }

export function createSolver(ctx, onLand) {
  const world = ctx.world; let near = [], nx = 1e9, nz = 1e9, nt = -9;
  function rot(b) { const q = b.q, x = q.x, y = q.y, z = q.z, w = q.w; R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - z * w); R[2] = 2 * (x * z + y * w); R[3] = 2 * (x * y + z * w); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - x * w); R[6] = 2 * (x * z - y * w); R[7] = 2 * (y * z + x * w); R[8] = 1 - 2 * (x * x + y * y); }
  /** out = I^-1 * (x,y,z) in world space */
  function inv(b, x, y, z, out) { const I = b.shape.inertia, a = (R[0] * x + R[3] * y + R[6] * z) / I[0], c = (R[1] * x + R[4] * y + R[7] * z) / I[1], d = (R[2] * x + R[5] * y + R[8] * z) / I[2]; out[0] = R[0] * a + R[1] * c + R[2] * d; out[1] = R[3] * a + R[4] * c + R[5] * d; out[2] = R[6] * a + R[7] * c + R[8] * d; return out; }
  function mass(b, rx, ry, rz, x, y, z) { const cx = ry * z - rz * y, cy = rz * x - rx * z, cz = rx * y - ry * x; inv(b, cx, cy, cz, T); return 1 / (1 / b.shape.mass + T[0] * cx + T[1] * cy + T[2] * cz); }
  function push(b, rx, ry, rz, x, y, z) { const m = b.shape.mass; b.v.x += x / m; b.v.y += y / m; b.v.z += z / m; b.L.x += ry * z - rz * y; b.L.y += rz * x - rx * z; b.L.z += rx * y - ry * x; inv(b, b.L.x, b.L.y, b.L.z, W); }
  function contact(b, rx, ry, rz, x, y, z, depth, S) {
    const ux = b.v.x + W[1] * rz - W[2] * ry, uy = b.v.y + W[2] * rx - W[0] * rz, uz = b.v.z + W[0] * ry - W[1] * rx, un = ux * x + uy * y + uz * z; b.touch = true; const fix = Math.min(depth, 0.02) * 0.5; b.p.x += x * fix; b.p.y += y * fix; b.p.z += z * fix; if (un >= 0) return;
    if (-un > b.hitV) b.hitV = -un; const e = un < -0.22 ? S[0] * b.shape.bounce * (0.75 + 0.5 * Math.random()) : 0, jn = -(1 + e) * un * mass(b, rx, ry, rz, x, y, z); push(b, rx, ry, rz, x * jn, y * jn, z * jn);
    const qx = b.v.x + W[1] * rz - W[2] * ry, qy = b.v.y + W[2] * rx - W[0] * rz, qz = b.v.z + W[0] * ry - W[1] * rx, qn = qx * x + qy * y + qz * z; let tx = qx - qn * x, ty = qy - qn * y, tz = qz - qn * z; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz); if (tl < 1e-5) return; tx /= tl; ty /= tl; tz /= tl; const jt = -Math.min(S[1] * jn, tl * mass(b, rx, ry, rz, tx, ty, tz)); push(b, rx, ry, rz, tx * jt, ty * jt, tz * jt);
  }
  /** the real surface below, once per 0.4 m of travel: terrain mesh, slab, bench, sandbag, whatever is drawn there */
  function ground(b) {
    b.sx = b.p.x; b.sz = b.p.z; const h = world.raycast(v1.copy(b.p).setY(b.p.y + 0.03), DOWN, 1.3); if (h && h.normal.y > 0.35) { b.y = h.point.y; b.ny.copy(h.normal); b.surface = h.surface ?? 'dirt'; const top = world.groundHeight(b.p.x, b.p.z); if (Math.abs(b.y - top) < 0.05) b.surface = world.surfaceAt?.(b.p.x, b.p.z) ?? b.surface; }
    else { b.y = floorHeight(ctx, b.p.x, b.p.z); world.groundNormal(b.p.x, b.p.z, b.ny); b.surface = world.surfaceAt?.(b.p.x, b.p.z) ?? 'dirt'; }
  }
  function boxes(b) {
    for (const c of b.near) {
      if (c.off) continue; const dx = b.p.x - c.center[0], dy = b.p.y - c.center[1], dz = b.p.z - c.center[2], lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos, r = b.shape.reach; if (Math.abs(lx) > c.half[0] + r || Math.abs(dy) > c.half[1] + r || Math.abs(lz) > c.half[2] + r) continue;
      const P = b.shape.pts, S = SURF[c.surface] ?? SURF.concrete;
      for (let i = 0; i < P.length; i += 4) {
        const px = R[0] * P[i] + R[1] * P[i + 1] + R[2] * P[i + 2], py = R[3] * P[i] + R[4] * P[i + 1] + R[5] * P[i + 2], pz = R[6] * P[i] + R[7] * P[i + 1] + R[8] * P[i + 2], pr = P[i + 3], x = lx + px * c.cos - pz * c.sin, y = dy + py, z = lz + px * c.sin + pz * c.cos;
        const ex = c.half[0] + pr - Math.abs(x), ey = c.half[1] + pr - Math.abs(y), ez = c.half[2] + pr - Math.abs(z); if (ex <= 0 || ey <= 0 || ez <= 0) continue;
        let a = 0, u = 0, w = 0, d; if (ey < ex && ey < ez) { u = Math.sign(y); d = ey; if (u > 0 && b.y > c.center[1] + c.half[1] - 0.05) continue; if (u > 0 && c.surface) b.surface = c.surface; } else if (ex < ez) { a = Math.sign(x); d = ex; } else { w = Math.sign(z); d = ez; } if (d > 0.08) continue; // born inside a box: ignore it
        const gx = a * c.cos + w * c.sin, gz = -a * c.sin + w * c.cos; contact(b, px - gx * pr, py - u * pr, pz - gz * pr, gx, u, gz, d, S);
      }
    }
  }
  return {
    wake(b, shape) { b.shape = shape; b.awake = true; b.age = b.still = b.hits = b.acc = 0; b.sx = b.sz = 1e9; b.y = -1e9; b.landed = false; b.shadow = 1;
      const x = b.p.x, z = b.p.z; if (Math.hypot(x - nx, z - nz) > 1.2 || ctx.time - nt > 1.5) { nx = x; nz = z; nt = ctx.time; near = world.colliders.filter((c) => Math.hypot(c.center[0] - x, c.center[2] - z) < 9 + Math.hypot(c.half[0], c.half[2]) && Math.abs(c.center[1] - b.p.y) < 4 + c.half[1]); } b.near = near; },
    spin(b, x, y, z) { rot(b); const I = b.shape.inertia, a = (R[0] * x + R[3] * y + R[6] * z) * I[0], c = (R[1] * x + R[4] * y + R[7] * z) * I[1], d = (R[2] * x + R[5] * y + R[8] * z) * I[2]; b.L.set(R[0] * a + R[1] * c + R[2] * d, R[3] * a + R[4] * c + R[5] * d, R[6] * a + R[7] * c + R[8] * d); b.w.set(x, y, z); },
    step(b, dt) {
      b.age += dt; b.acc += dt; b.hitV = 0; let any = false;
      if (b.v.y < 0.5 || b.landed) { const dx = b.p.x - b.sx, dz = b.p.z - b.sz; if (dx * dx + dz * dz > 0.16 && (b.y < -1e8 ? b.p.y - world.groundHeight(b.p.x, b.p.z) < 1.25 : true)) ground(b); }
      while (b.acc >= STEP) {
        const h = STEP; b.acc -= h; rot(b); b.v.y -= G * h; const drag = 1 - 0.25 * h; b.v.multiplyScalar(drag); b.touch = false; inv(b, b.L.x, b.L.y, b.L.z, W); const S = SURF[b.surface] ?? SURF.dirt;
        if (b.y > -1e8 && b.p.y - b.y < b.shape.reach * 1.6 + 0.02) {
          const P = b.shape.pts, n = b.ny, px = b.p.x - b.sx, pz = b.p.z - b.sz, base = (b.p.y - b.y) * n.y + px * n.x + pz * n.z;
          for (let i = 0; i < P.length; i += 4) { const x = R[0] * P[i] + R[1] * P[i + 1] + R[2] * P[i + 2], y = R[3] * P[i] + R[4] * P[i + 1] + R[5] * P[i + 2], z = R[6] * P[i] + R[7] * P[i + 1] + R[8] * P[i + 2], r = P[i + 3], d = r - (base + x * n.x + y * n.y + z * n.z); if (d > 0) contact(b, x - n.x * r, y - n.y * r, z - n.z * r, n.x, n.y, n.z, d, S); }
        }
        if (b.near.length) boxes(b);
        if (b.touch) { any = true; const k = Math.exp(-S[2] * h * (1 + 0.6 / (0.05 + b.v.length()))); b.L.multiplyScalar(k); b.v.x *= 1 - (1 - k) * 0.7; b.v.z *= 1 - (1 - k) * 0.7; inv(b, b.L.x, b.L.y, b.L.z, W); }
        b.p.addScaledVector(b.v, h); const a = Math.hypot(W[0], W[1], W[2]) * h; if (a > 1e-7) { const s = Math.sin(a / 2) * h / a; dq.set(W[0] * s, W[1] * s, W[2] * s, Math.cos(a / 2)); b.q.premultiply(dq).normalize();
          // conserving L exactly lets the kinetic energy drift when a slim body turns a lot in one step: never let it grow
          const e0 = b.L.x * W[0] + b.L.y * W[1] + b.L.z * W[2]; rot(b); inv(b, b.L.x, b.L.y, b.L.z, W); const e1 = b.L.x * W[0] + b.L.y * W[1] + b.L.z * W[2], w = Math.hypot(W[0], W[1], W[2]), k = Math.min(e1 > e0 ? Math.sqrt(e0 / e1) : 1, w > 420 ? 420 / w : 1); if (k < 1) { b.L.multiplyScalar(k); W[0] *= k; W[1] *= k; W[2] *= k; } }
        b.still = b.touch && b.v.lengthSq() < 0.0036 && a / h < 2.2 ? b.still + h : b.touch ? Math.max(0, b.still - h) : 0; if (b.still > 0.12 || b.age > 7) { b.awake = false; b.v.set(0, 0, 0); b.L.set(0, 0, 0); W[0] = W[1] = W[2] = 0; break; }
      }
      b.w.set(W[0], W[1], W[2]); if (any && b.hitV > 0.3 && b.hits < 6) { b.landed = true; onLand?.(b, b.hitV, b.hits++); } else if (any) b.landed = true;
    },
  };
}
