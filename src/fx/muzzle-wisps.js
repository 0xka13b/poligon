/**
 * Strands of smoke: a hot muzzle, an open chamber, the mouth of a flying case. Each strand is a chain of nodes that are born at the source and then carried by
 * the same swirl field as the particles, drawn as one camera-facing ribbon with folded-sheet shading.
 */
import * as THREE from 'three';
import { LIT_GLSL, premultiplied, swirl } from './particles.js';
const S = 14, N = 44, F = 9; // node: pos 3, vel 3, age, strength, arc length
const VERT = /* glsl */`attribute vec4 aW; attribute vec4 aSide; varying vec4 vW; varying vec3 vV, vS; void main(){ vec4 c = viewMatrix * vec4(position, 1.0); vV = c.xyz; vW = aW; vS = (viewMatrix * vec4(aSide.xyz, 0.0)).xyz * aSide.w; gl_Position = projectionMatrix * c; }`;
const FRAG = /* glsl */`${LIT_GLSL}
varying vec4 vW; varying vec3 vV, vS; // vW: across -1..1, arc length, alpha, seed
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float x = vW.x, s = vW.y, q = vW.w, env = max(0.0, 1.0 - x * x); if (vW.z < 0.0015) discard;
  // two crossing folds of a thin sheet, bright where the sheet is seen edge-on, over a faint body
  float a = (vn(vec2(s * 9.0, q)) - 0.5) * 1.5, b = (vn(vec2(s * 7.0, q + 9.0)) - 0.5) * 1.7, w = 0.10 + 0.16 * vn(vec2(s * 13.0, q + 4.0));
  float f1 = w / (w + abs(x - a) * 1.6), f2 = w / (w + abs(x - b) * 2.2), body = 0.22 + 0.5 * vn(vec2(s * 22.0 + x * 1.3, x * 2.5 + q));
  float d = env * env * (0.55 * f1 * f1 + 0.4 * f2 * f2 + 0.38 * body) * (0.6 + 0.8 * vn(vec2(s * 5.0, q + 2.0)));
  float al = clamp(d * vW.z, 0.0, 0.9) * worldFade(-vV.z, 0.04) * smoothstep(0.05, 0.16, -vV.z);
  vec3 n = normalize(vS * x + vec3(0.0, 0.0, sqrt(max(0.0, 1.0 - x * x)) + 0.2)); gl_FragColor = vec4(vec3(0.80, 0.81, 0.84) * smokeLight(n, vV, d * 0.6) * al, al);
}`;
export function createWisps(ctx, { lit, layer = 1 }) {
  const V = S * N * 2, pos = new Float32Array(V * 3), aW = new Float32Array(V * 4), aS = new Float32Array(V * 4), idx = []; for (let s = 0; s < S; s++) for (let i = 0; i < N - 1; i++) { const a = (s * N + i) * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const geo = new THREE.BufferGeometry(); geo.setIndex(idx); const at = [new THREE.BufferAttribute(pos, 3), new THREE.BufferAttribute(aW, 4), new THREE.BufferAttribute(aS, 4)]; ['position', 'aW', 'aSide'].forEach((k, i) => geo.setAttribute(k, at[i].setUsage(THREE.DynamicDrawUsage)));
  const mesh = new THREE.Mesh(geo, premultiplied({ name: 'fx.wisps', uniforms: { ...lit.u }, vertexShader: VERT, fragmentShader: FRAG })); mesh.name = 'fx:wisps'; mesh.frustumCulled = false; mesh.renderOrder = -5; mesh.layers.set(layer); mesh.raycast = () => {}; mesh.matrixAutoUpdate = false; mesh.onBeforeRender = (_, __, cam) => { lit.bind(cam); mesh.material.uniformsNeedUpdate = true; }; ctx.scene.add(mesh);
  const strands = Array.from({ length: S }, (_, id) => ({ id, D: new Float32Array(N * F), n: 0, src: null, on: 0, seed: Math.random() * 50, gap: 0, T: null, arc: 0, prev: new THREE.Vector3() })), sw = [0, 0, 0], p = new THREE.Vector3(), vel = new THREE.Vector3(), C = new THREE.Vector3(); let warm = 3;
  return {
    mesh, strands,
    /**
     * Keep a strand alive: src(outPos, outVel) -> strength 0..1 is called every step; returning < 0 cuts the strand loose.
     * T: { rest m between nodes at full density, every s between nodes, life s, w0, w1 m half-width at birth / full age, alpha, lift m/s, turb m/s, wind 0..1, drag 1/s }
     */
    start(T, src) { let b = null, old = 0; for (const s of strands) { if (!s.src && !s.n) { b = s; break; } const a = s.src ? -1 : s.D[6]; if (a > old) { old = a; b = s; } } if (!b) return null; b.n = 0; b.src = src; b.T = T; b.gap = 0; b.arc = 0; b.seed = Math.random() * 50; b.fresh = true; return b; },
    update(dt, wind) {
      let any = false; C.setFromMatrixPosition(ctx.camera.matrixWorld); const t = ctx.time;
      for (const s of strands) {
        const D = s.D, T = s.T, base = s.id * N * 2; if (!s.n && !s.src) { if (s.drawn) { aW.fill(0, base * 4, (base + N * 2) * 4); s.drawn = false; any = true; } continue; } any = true; s.drawn = true; let str = 0;
        if (s.src) { str = s.src(p, vel); if (str < 0) s.src = null; else if (dt > 0) {
          if (s.fresh) { s.prev.copy(p); s.fresh = false; } s.gap += dt; const every = T.every; let k = 0; const steps = Math.floor(s.gap / every);
          while (s.gap >= every) { s.gap -= every; k++; if (s.n === N) { D.copyWithin(0, F); s.n--; } const o = s.n++ * F, f = steps > 0 ? k / steps : 1; D[o] = s.prev.x + (p.x - s.prev.x) * f; D[o + 1] = s.prev.y + (p.y - s.prev.y) * f; D[o + 2] = s.prev.z + (p.z - s.prev.z) * f; D[o + 3] = vel.x; D[o + 4] = vel.y; D[o + 5] = vel.z; D[o + 6] = s.gap; D[o + 7] = str; s.arc += Math.max(0.002, every * 0.3); D[o + 8] = s.arc; }
          if (steps) s.prev.copy(p); } }
        for (let i = 0; i < s.n; i++) { const o = i * F, age = (D[o + 6] += dt); if (dt <= 0) continue; const e = Math.exp(-T.drag * dt), c = Math.min(1, age * 2.2); swirl(sw, D[o], D[o + 1], D[o + 2], t); const wx = wind.x * T.wind * c, wz = wind.z * T.wind * c; D[o + 3] = (D[o + 3] - wx) * e + wx; D[o + 4] = (D[o + 4] - T.lift) * e + T.lift; D[o + 5] = (D[o + 5] - wz) * e + wz; const g = T.turb * Math.min(1, age * 2.5); D[o] += (D[o + 3] + sw[0] * g) * dt; D[o + 1] += (D[o + 4] + sw[1] * g) * dt; D[o + 2] += (D[o + 5] + sw[2] * g) * dt; }
        while (s.n && D[6] > T.life) { D.copyWithin(0, F); s.n--; }
        // the live end is glued to the source
        const m = s.n + (s.src && !s.fresh ? 1 : 0); if (m > s.n) { const o = Math.min(s.n, N - 1) * F; if (s.n < N) { D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 6] = 0; D[o + 7] = str; D[o + 8] = s.arc + s.gap * 0.3; } } const cnt = Math.min(m, N);
        for (let i = 0; i < N; i++) {
          const j = base + i * 2, a = Math.min(i, cnt - 1) * F, b = Math.min(i + 1, cnt - 1) * F, z = Math.max(0, Math.min(i, cnt - 1) - 1) * F; if (cnt < 2) { aW[j * 4 + 2] = aW[j * 4 + 6] = 0; continue; }
          let tx = D[b] - D[z], ty = D[b + 1] - D[z + 1], tz = D[b + 2] - D[z + 2]; const vx = D[a] - C.x, vy = D[a + 1] - C.y, vz = D[a + 2] - C.z; let x = ty * vz - tz * vy, y = tz * vx - tx * vz, q = tx * vy - ty * vx; const l = Math.hypot(x, y, q) || 1, pull = Math.hypot(tx, ty, tz) / Math.max(1, (b - z) / F), thinner = pull > 0.35 ? 0 : Math.min(1, T.rest / Math.max(pull, 1e-4)) ** 1.2; /* a strand stretched by a fast source holds the same smoke */ x /= l; y /= l; q /= l;
          const age = D[a + 6], u = Math.min(1, age / T.life), w = T.w0 + (T.w1 - T.w0) * Math.pow(u, 0.75), thin = i >= cnt ? 0 : D[a + 7] * thinner * T.alpha * Math.pow(1 - u, 1.3) * Math.min(1, i / 2) * (0.25 + 0.75 * Math.min(1, age / 0.04 + 0.4));
          for (let e = 0; e < 2; e++) { const g = e ? 1 : -1, r = j + e; pos[r * 3] = D[a] + x * w * g; pos[r * 3 + 1] = D[a + 1] + y * w * g; pos[r * 3 + 2] = D[a + 2] + q * w * g; aW[r * 4] = g; aW[r * 4 + 1] = D[a + 8]; aW[r * 4 + 2] = thin; aW[r * 4 + 3] = s.seed; aS[r * 4] = x; aS[r * 4 + 1] = y; aS[r * 4 + 2] = q; aS[r * 4 + 3] = 1; }
        }
      }
      mesh.visible = any || warm > 0; if (warm) { warm--; any = true; } if (any) for (const a of at) a.needsUpdate = true;
    },
  };
}
