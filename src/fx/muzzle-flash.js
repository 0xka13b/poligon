/** Burning gas as a handful of procedural quads: tongues along a jet, a torn fireball, a soft glow. Every shot gets new seeds, sizes and a new age. */
import * as THREE from 'three';
import { premultiplied } from './particles.js';
const N = 64, TONGUE = 0, BALL = 1, GLOW = 2;
export const KIND = { TONGUE, BALL, GLOW };
const VERT = /* glsl */`
attribute vec4 aO, aD, aK, aC; varying vec2 vQ; varying vec4 vK, vC; varying float vZ, vT, vA;
void main(){
  vec4 c = viewMatrix * vec4(aO.xyz, 1.0); vec2 q = position.xy; float w = aD.w; vT = aO.w; vK = aK; vC = aC;
  if (aO.w < 0.5) {
    vec4 e = viewMatrix * vec4(aO.xyz + aD.xyz, 1.0); vec2 a = c.xy / max(-c.z, 0.02), b = e.xy / max(-e.z, 0.02), d = b - a; float l = length(d); d = l > 1e-5 ? d / l : vec2(0.0, 1.0);
    float u = q.x * 0.5 + 0.5, lw = l * -c.z; vA = lw / w; u = u * (1.0 + 0.7 * w / max(lw, w * 0.3)) - 0.35 * w / max(lw, w * 0.3); c = mix(c, e, clamp(u, 0.0, 1.0)); c.xy += d * (u < 0.0 ? u : max(u - 1.0, 0.0)) * max(lw, w * 0.3) + vec2(-d.y, d.x) * q.y * w; vQ = vec2(u, q.y);
  } else { float s = sin(aK.x * 6.283), k = cos(aK.x * 6.283); c.xy += mat2(k, s, -s, k) * q * w; vQ = q; vA = 1.0; }
  vZ = -c.z; gl_Position = projectionMatrix * c;
}`;
const FRAG = /* glsl */`
uniform highp sampler2D tZ; uniform float uUseZ; varying vec2 vQ; varying vec4 vK, vC; varying float vZ, vT, vA; // vK: seed, intensity, age 0..1, raggedness; vC: tint, heat bias
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
void main(){
  float sd = vK.x * 61.7, t = vK.z, z = uUseZ > 0.5 ? texelFetch(tZ, ivec2(gl_FragCoord.xy), 0).r : 1e5, d;
  if (z < vZ) discard;
  if (vT > 1.5) { float r = length(vQ); d = max(0.0, 1.0 - r); gl_FragColor = vec4(vC.rgb * vK.y * d * d * d * (1.0 - 0.6 * t), 0.0); return; }
  if (vT < 0.5) {
    float u = vQ.x, v = vQ.y, g = max(u, 0.0); vec2 q = vec2(u * 3.0 * max(vA * 0.35, 0.6) - t * 3.0, v * 1.7) + sd;
    v += (fbm(q * 0.8 + 3.1) - 0.5) * 1.5 * g * vK.w; float n = fbm(q * 1.7), w = (0.30 + 0.52 * sqrt(g)) * sqrt(max(0.0, 1.06 - g)) * smoothstep(-0.38, 0.12, u) * (0.8 + 0.5 * t);
    d = 1.0 - abs(v) / max(w, 1e-3); d += (n - 0.52) * (0.9 + 2.2 * g + 1.4 * t) * vK.w; d -= g * 0.42 + t * 0.35;
  } else {
    float r = length(vQ), a = atan(vQ.y, vQ.x); vec2 dir = vQ / max(r, 1e-4); float lob = fbm(dir * 1.6 + sd), sp = fbm(dir * 5.0 + sd + 9.0), n = fbm(vQ * 3.4 + sd - t);
    float edge = 0.20 + 0.72 * lob + 0.42 * smoothstep(0.52, 0.8, sp) * vK.w; d = 1.0 - r / edge * (0.78 + 0.25 * t); d += (n - 0.5) * 1.3 * vK.w * r / edge; d *= smoothstep(1.0, 0.72, r); d -= t * 0.25;
  }
  d = clamp(d, 0.0, 1.0); if (d < 0.004) discard; float k = d * (1.15 + vC.a) ; // hotter toward the axis
  vec3 c = mix(vec3(1.0, 0.20, 0.035), vec3(1.0, 0.46, 0.13), smoothstep(0.03, 0.42, k)); c = mix(c, vec3(1.0, 0.76, 0.42), smoothstep(0.35, 0.85, k)); c = mix(c, vec3(1.0, 0.93, 0.80), smoothstep(0.8, 1.3, k));
  gl_FragColor = vec4(c * vC.rgb * vK.y * (0.05 * smoothstep(0.0, 0.12, d) + d * d * 1.25), 0.0);
}`;
export function createFlash(ctx, { lit, layer = 1 }) {
  const quad = new THREE.PlaneGeometry(2, 2), geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); const at = {}; for (const k of ['aO', 'aD', 'aK', 'aC']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
  const mesh = new THREE.Mesh(geo, premultiplied({ name: 'fx.flash', uniforms: { tZ: lit.u.tZ, uUseZ: lit.u.uUseZ }, vertexShader: VERT, fragmentShader: FRAG })); mesh.name = 'fx:flash'; mesh.frustumCulled = false; mesh.renderOrder = -4; mesh.layers.set(layer); mesh.raycast = () => {}; mesh.matrixAutoUpdate = false; mesh.onBeforeRender = (_, __, cam) => { lit.bind(cam); mesh.material.uniformsNeedUpdate = true; }; ctx.scene.add(mesh);
  // a lobe lives in the frame of the muzzle (or any other frame), so it stays on the gun while the gun recoils
  const pool = Array.from({ length: N }, () => ({ on: false, frame: null, o: new THREE.Vector3(), d: new THREE.Vector3(), w: 0, type: 0, seed: 0, k: 0, age: 0, life: 1, rag: 1, bias: 0, tint: [1, 1, 1], shown: false })), P = new THREE.Vector3(), D = new THREE.Vector3(); let warm = 3;
  return {
    mesh, get count() { let n = 0; for (const b of pool) if (b.on) n++; return n; },
    add(type, frame, ox, oy, oz, dx, dy, dz, width, k, life, { age = 0, rag = 1, bias = 0, r = 1, g = 1, b = 1 } = {}) { const s = pool.find((x) => !x.on); if (!s) return; s.on = true; s.shown = false; s.type = type; s.frame = frame; s.o.set(ox, oy, oz); s.d.set(dx, dy, dz); s.w = width; s.k = k; s.life = life; s.age = age * life; s.rag = rag; s.bias = bias; s.tint[0] = r; s.tint[1] = g; s.tint[2] = b; s.seed = Math.random(); },
    /** frames: {name: Matrix4} world matrices, refreshed by the caller. Every lobe is drawn at least once, however short its life. */
    update(dt, frames) {
      let n = 0; const O = at.aO.array, A = at.aD.array, K = at.aK.array, C = at.aC.array;
      for (const b of pool) {
        if (!b.on) continue; if (b.shown) b.age += dt; if (b.shown && b.age >= b.life) { b.on = false; continue; } if (dt > 0) b.shown = true; const m = frames[b.frame], t = Math.min(b.age / b.life, 1), grow = 0.72 + 0.42 * Math.min(1, t * 2.2), i = n++ * 4; P.copy(b.o).applyMatrix4(m); D.copy(b.d).multiplyScalar(grow).transformDirection(m).multiplyScalar(b.d.length() * grow);
        O[i] = P.x; O[i + 1] = P.y; O[i + 2] = P.z; O[i + 3] = b.type; A[i] = D.x; A[i + 1] = D.y; A[i + 2] = D.z; A[i + 3] = b.w * grow; K[i] = b.seed; K[i + 1] = b.k * (1 - t) ** 1.3 * (t < 0.12 ? 0.7 + t * 2.5 : 1); K[i + 2] = t; K[i + 3] = b.rag; C[i] = b.tint[0]; C[i + 1] = b.tint[1]; C[i + 2] = b.tint[2]; C[i + 3] = b.bias;
      }
      if (warm && !n) { K[1] = 0; A[3] = 0; } geo.instanceCount = warm ? Math.max(1, n) : n; mesh.visible = geo.instanceCount > 0; if (warm) warm--; if (mesh.visible) for (const k in at) at[k].needsUpdate = true;
    },
  };
}
