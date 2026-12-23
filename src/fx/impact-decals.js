// Bullet holes: one instanced quad mesh, parallax depth, normal mapping. Every hole remembers its place in the space of what it hit and follows it.
import * as THREE from 'three';
import { Pool, U, holeAtlas, quad } from './impact-gl.js';
const V = () => new THREE.Vector3();

function material() {
  const [tA, tB] = holeAtlas(), m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, tHoleA: { value: tA }, tHoleB: { value: tB } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iA, iN, iT, iC, iD, iE; uniform float uTime; varying vec2 vQ; varying vec4 vHole; varying vec3 vTint, vTan, vBit, vEye; varying vec4 vClip;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = iN.xyz; vec3 dT = iT.xyz, dB = cross(iN.xyz, iT.xyz);')
      .replace('#include <begin_vertex>', `float age = uTime - iD.w, grow = iC.w; float sz = iA.w * (grow > 0. ? .15 + .85 * sqrt(clamp(age / grow, 0., 1.)) : 1.); vec3 transformed = iA.xyz + iN.xyz * .0008 + (dT * position.x + dB * position.y) * sz * .5;
 vQ = position.xy * vec2(1., iT.w); vHole = vec4(iC.x, iC.y * (grow > 0. ? pow(1. - clamp(age / grow, 0., 1.), 1.5) : 1.), iC.z, distance(transformed, cameraPosition) / projectionMatrix[1][1]); vTint = iD.rgb; vClip = iE; vTan = dT; vBit = dB * iT.w; vEye = cameraPosition - transformed;`)
      // slide towards the eye by a share of the distance: same pixels, safely in front of its wall at any range
      .replace('#include <project_vertex>', '#include <project_vertex>\n mvPosition.xyz *= 1. - .0007; gl_Position = projectionMatrix * mvPosition;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tHoleA, tHoleB; varying vec2 vQ; varying vec4 vHole; varying vec3 vTint, vTan, vBit, vEye; varying vec4 vClip; vec4 gB;`)
      .replace('#include <color_fragment>', `
if (vQ.x < -vClip.x || vQ.x > vClip.y || vQ.y < -vClip.z || vQ.y > vClip.w) discard;
vec2 base = vec2(mod(vHole.x, 4.), floor(vHole.x / 4. + .01)) * .25, q = vQ * .5 + .5, gx = dFdx(q) * .25, gy = dFdy(q) * .25;
if (vHole.w < 7. && vHole.z > 0.) { // walk the view ray through the relief
  vec3 e = normalize(vEye), ts = vec3(dot(e, normalize(vTan)), dot(e, normalize(vBit)), max(dot(e, normalize(cross(vTan, vBit) * sign(dot(cross(vTan, vBit), vEye)))), .18)); vec2 st = -ts.xy / ts.z * vHole.z; float z = 1., zp = 1., hp = 0.; vec2 q0 = q - st * .5, qn = q0; const float N = 14.;
  for (float i = 0.; i <= N; i ++) { z = 1. - i / N; vec2 qi = q0 + st * (1. - z); float hh = textureGrad(tHoleB, base + clamp(qi, .004, .996) * .25, gx, gy).b; if (hh >= z) { float dh = hh - z, dp = zp - hp; qn = q0 + st * (1. - mix(z, zp, dh / max(dh + dp, 1e-4))); break; } zp = z; hp = hh; qn = qi; } q = qn;
}
vec2 huv = base + clamp(q, .004, .996) * .25; vec4 hA = textureGrad(tHoleA, huv, gx, gy); gB = textureGrad(tHoleB, huv, gx, gy); diffuseColor.rgb = hA.rgb * hA.rgb * vTint; diffuseColor.a = hA.a * vHole.y; if (diffuseColor.a < .01) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float metalFlag = step(.5, gB.a), roughnessFactor = clamp(metalFlag > .5 ? gB.a * 2. - 1. : gB.a / .48, .05, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalFlag;')
      .replace('#include <normal_fragment_maps>', 'vec2 hn = gB.rg * 2. - 1.; vec3 wT = normalize((viewMatrix * vec4(vTan, 0.)).xyz), wB = normalize((viewMatrix * vec4(vBit, 0.)).xyz); normal = normalize(wT * hn.x + wB * hn.y + normal * sqrt(max(.04, 1. - dot(hn, hn))));');
  };
  return m;
}

export function createDecals(ctx, cap = 640) {
  const pool = new Pool(quad(), cap, { iA: 4, iN: 4, iT: 4, iC: 4, iD: 4, iE: 4 }, material(), { order: 2, name: 'fx:holes' }); pool.mesh.receiveShadow = true;
  const D = pool.data, S = pool.stride, slots = Array.from({ length: cap }, () => ({ obj: null, inst: -1, seen: false, size: 0, lp: V(), ln: V(), lt: V(), sig: new Float64Array(9) })), movers = new Map();
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), I = new THREE.Matrix4(), N3 = new THREE.Matrix3(), p = V(), n = V(), t = V(), b = V(), h = V(), ray = new THREE.Raycaster(), found = []; ray.layers.enableAll(); let tick = 0, live = 0;
  const world = (o, inst) => { M.copy(o.matrixWorld); if (inst >= 0) { o.getMatrixAt(inst, L); M.multiply(L); } return M; };
  const SIG = [12, 13, 14, 0, 1, 2, 8, 9, 10];
  function changed(s, write) { const e = s.obj.matrixWorld.elements, q = s.sig; let d = false; if (s.inst >= 0) { const a = s.obj.instanceMatrix.array, k = s.inst * 16; for (let i = 0; i < 9; i++) { const x = e[SIG[i]] + 1.618 * a[k + SIG[i]]; if (q[i] !== x) { d = true; if (write) q[i] = x; } } } else for (let i = 0; i < 9; i++) { const x = e[SIG[i]]; if (q[i] !== x) { d = true; if (write) q[i] = x; } } return d; }
  function drop(i) { const s = slots[i]; if (!s.obj) return; s.obj = null; live--; D[i * S + 3] = 0; pool.touch(i); }
  /** does the object still have surface under this corner? */
  function solid(obj, inst, x, y, z, nx, ny, nz) { ray.ray.origin.set(x + nx * 0.03, y + ny * 0.03, z + nz * 0.03); ray.ray.direction.set(-nx, -ny, -nz); ray.near = 0; ray.far = 0.05; ray.firstHitOnly = true; found.length = 0; obj.raycast(ray, found); for (const f of found) if (inst < 0 || f.instanceId === inst) return true; return false; }

  return {
    pool, slots, get live() { return live; },
    /** size: full width (m). depth: relief relative to the size. grain: align X with the texture U of the surface (wood). grow: seconds of an expanding, fading ring. */
    add(hit, cell, size, { depth = 0.12, alpha = 1, r = 1, g = 1, bl = 1, grain = false, grow = 0, clip = true, angle = Math.random() * 6.2832, upright = false } = {}) {
      const o = hit.object, inst = hit.instanceId ?? -1, off = pool.alloc(Infinity), i = off / S, s = slots[i]; if (!s.obj) live++; s.obj = o; s.inst = o.isInstancedMesh ? inst : -1; s.seen = false; s.size = size; s.fade = grow ? ctx.time + grow : 0;
      n.copy(hit.normal); t.set(Math.abs(n.y) > 0.9 ? 1 : 0, 0, 0); if (!t.x) t.set(0, 1, 0).cross(n); t.addScaledVector(n, -t.dot(n)).normalize();
      if (grain) { // direction of U on the triangle that was hit
        ray.ray.origin.copy(hit.point).addScaledVector(n, 0.03); ray.ray.direction.copy(n).negate(); ray.near = 0; ray.far = 0.06; ray.firstHitOnly = true; found.length = 0; o.raycast(ray, found); const f = found[0]?.face, G = o.geometry, uv = G.attributes.uv, P = G.attributes.position;
        if (f && uv) { const u0 = uv.getX(f.a), v0 = uv.getY(f.a), u1 = uv.getX(f.b) - u0, v1 = uv.getY(f.b) - v0, u2 = uv.getX(f.c) - u0, v2 = uv.getY(f.c) - v0, det = u1 * v2 - u2 * v1; if (Math.abs(det) > 1e-9) { p.fromBufferAttribute(P, f.a); b.fromBufferAttribute(P, f.b).sub(p); h.fromBufferAttribute(P, f.c).sub(p); b.multiplyScalar(v2 / det).addScaledVector(h, -v1 / det).transformDirection(world(o, s.inst)); b.addScaledVector(n, -b.dot(n)); if (b.lengthSq() > 0.01) t.copy(b.normalize()); } }
        angle = (Math.random() - 0.5) * 0.12 + (Math.random() < 0.5 ? Math.PI : 0);
      }
      b.crossVectors(n, t); t.multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle)); b.crossVectors(n, t); const flip = !upright && Math.random() < 0.5 ? -1 : 1; b.multiplyScalar(flip);
      p.copy(hit.point); D[off] = p.x; D[off + 1] = p.y; D[off + 2] = p.z; D[off + 3] = size; D[off + 4] = n.x; D[off + 5] = n.y; D[off + 6] = n.z; D[off + 7] = 0; D[off + 8] = t.x; D[off + 9] = t.y; D[off + 10] = t.z; D[off + 11] = flip;
      D[off + 12] = cell; D[off + 13] = alpha; D[off + 14] = depth; D[off + 15] = grow; D[off + 16] = r; D[off + 17] = g; D[off + 18] = bl; D[off + 19] = ctx.time;
      // keep the quad on its board: probe the four sides at full and half reach
      const e = off + 20; D[e] = D[e + 1] = D[e + 2] = D[e + 3] = 1;
      if (clip) for (let k = 0; k < 4; k++) { const ax = k < 2 ? t : b, sg = k & 1 ? 1 : -1; let reach = 1; for (const f of [0.95, 0.66, 0.4, 0.2]) { const d = sg * f * size * 0.5; if (solid(o, s.inst, p.x + ax.x * d, p.y + ax.y * d, p.z + ax.z * d, n.x, n.y, n.z)) break; reach = f - 0.1; } D[e + k] = reach; }
      I.copy(world(o, s.inst)); N3.setFromMatrix4(I).transpose(); s.lp.copy(p); s.ln.copy(n).applyMatrix3(N3).normalize(); I.invert(); s.lp.applyMatrix4(I); N3.setFromMatrix4(I); s.lt.copy(t).applyMatrix3(N3); changed(s, true); return i;
    },
    update(dt) {
      if (!live) return; tick++; const audit = tick % 12 === 0;
      for (const [o, seen] of movers) { if (tick - seen > 90) movers.delete(o); else o.updateWorldMatrix(true, false); }
      for (let i = 0; i < pool.high; i++) {
        const s = slots[i], o = s.obj; if (!o) continue; if (s.fade && ctx.time > s.fade) { drop(i); continue; }
        if (s.inst >= 0 && s.inst >= o.count) { drop(i); continue; }
        if (audit) { let q = o, ok = true; for (; q; q = q.parent) { if (!q.visible) { ok = false; break; } if (!q.parent) ok = q === ctx.scene; } if (!ok) { drop(i); continue; }
          // whole sites are switched off by layer when the player cannot see them: their holes go with them
          const lit = (o.layers.mask & 1) !== 0; if (lit) s.seen = true; const w = lit || !s.seen ? s.size : 0; if (D[i * S + 3] !== w) { D[i * S + 3] = w; pool.touch(i); } }
        if (!changed(s, true)) continue; if (s.inst < 0) movers.set(o, tick);
        world(o, s.inst); const off = i * S; p.copy(s.lp).applyMatrix4(M); N3.getNormalMatrix(M); n.copy(s.ln).applyMatrix3(N3); if (!(n.lengthSq() > 1e-12) || Math.abs(M.determinant()) < 1e-12) { drop(i); continue; } n.normalize(); N3.setFromMatrix4(M); t.copy(s.lt).applyMatrix3(N3); t.addScaledVector(n, -t.dot(n)).normalize();
        D[off] = p.x; D[off + 1] = p.y; D[off + 2] = p.z; D[off + 4] = n.x; D[off + 5] = n.y; D[off + 6] = n.z; D[off + 8] = t.x; D[off + 9] = t.y; D[off + 10] = t.z; pool.touch(i);
      }
    },
    /** drop the holes of everything `test(object)` accepts */
    remove(test) { for (let i = 0; i < pool.high; i++) if (slots[i].obj && test(slots[i].obj)) drop(i); },
    clear() { for (const s of slots) s.obj = null; live = 0; movers.clear(); pool.clear(); },
  };
}
