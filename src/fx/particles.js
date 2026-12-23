/**
 * Pooled soft particles for gun gas, dust and sparks. One draw call per system: premultiplied output, so lit smoke (alpha > 0) and pure light (alpha 0) share it.
 *   const P = createParticles(ctx, { capacity, layer, lit });  P.spawn(PRESET, x,y,z, vx,vy,vz, size, alpha, life);  P.update(dt, wind)
 * Preset: { tiles:[first,count], life:[a,b], size:[birth, grown] m, tau: s to grow, rate: m/s of slow spreading after that, drag: 1/m (jet), slow: 1/s, wind 0..1, lift m/s2, turb m/s,
 *           alpha, attack s, fade (power), erode 0..1, color:[r,g,b], glow (HDR, 0 = lit smoke), cool: colour shift of glow, stretch s, spin rad/s, floor }
 * Layer 1 is the gun pass: hardware depth handles the gun, the world's linear depth (already resolved by the pipeline) gives a soft fade against everything else.
 */
import * as THREE from 'three';
import { Pass } from '../render/post-core.js';

/* ---------- sprite atlas: 4x4 tiles, rg = normal, b = density, a = erosion noise. 0-7 puffs, 8-11 torn smoke, 12-13 dust, 14 glow, 15 grain ---------- */
const ATLAS = /* glsl */`
uniform float uSeed; out vec4 o;
vec3 h3(vec3 p){ p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453) * 2.0 - 1.0; }
float gn(vec3 p){ vec3 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(dot(h3(i), f), dot(h3(i + e.yxx), f - e.yxx), u.x), mix(dot(h3(i + e.xyx), f - e.xyx), dot(h3(i + e.yyx), f - e.yyx), u.x), u.y),
             mix(mix(dot(h3(i + e.xxy), f - e.xxy), dot(h3(i + e.yxy), f - e.yxy), u.x), mix(dot(h3(i + e.xyy), f - e.xyy), dot(h3(i + e.yyy), f - e.yyy), u.x), u.y), u.z); }
float fbm(vec3 p, int n){ float s = 0.0, a = 0.55; for (int i = 0; i < n; i++) { s += a * gn(p); p = p * 2.07 + 3.1; a *= 0.52; } return s; }
float billow(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * (1.0 - abs(gn(p)) * 2.0); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
float dens(vec2 p, float k){
  float r = length(p), z = k * 7.31 + uSeed; vec3 q = vec3(p * 1.6, z); vec3 w = vec3(fbm(q + 5.0, 4), fbm(q + 11.0, 4), 0.0);
  if (k < 7.5) { vec2 c = p + w.xy * 0.55; float b = 1.0 - smoothstep(0.12, 0.86, length(c)); return clamp(b * (0.42 + 0.75 * billow(vec3(c * 1.7, z + 2.0))) * 1.1 - 0.06, 0.0, 1.0) * smoothstep(0.98, 0.72, r); }
  if (k < 11.5) { vec2 c = p + w.xy * 0.95; float s = 1.0 - abs(fbm(vec3(c * vec2(1.3, 2.6), z), 5)) * 3.4; return clamp(s, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.8, length(p + w.yx * 0.5))) * smoothstep(0.98, 0.7, r); }
  if (k < 13.5) { vec2 c = p + w.xy * 0.4; float b = 1.0 - smoothstep(0.1, 0.8, length(c)); return clamp(b * (0.5 + 1.5 * fbm(vec3(c * 5.0, z), 5)) + b * smoothstep(0.32, 0.5, gn(vec3(c * 22.0, z))) * 0.5, 0.0, 1.0) * smoothstep(0.98, 0.72, r); }
  if (k < 14.5) return pow(max(0.0, 1.0 - r), 2.4);
  return smoothstep(1.0, 0.35, r);
}
void main(){
  vec2 g = uv * 4.0, c = floor(g), p = (fract(g) * 2.0 - 1.0) * 1.03; float k = c.x + c.y * 4.0, e = 0.035;
  float d = dens(p, k), x = dens(p + vec2(e, 0.0), k) - dens(p - vec2(e, 0.0), k), y = dens(p + vec2(0.0, e), k) - dens(p - vec2(0.0, e), k);
  vec2 n = p * 0.75 - vec2(x, y) * 1.7; n /= max(1.0, length(n) * 1.02);
  o = vec4(n * 0.5 + 0.5, d, clamp(0.5 + 0.9 * fbm(vec3(p * 3.1, k * 3.7 + 9.0), 5), 0.0, 1.0));
}`;
let atlas = null;
export function smokeAtlas(renderer) {
  if (atlas) return atlas.texture; atlas = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); atlas.texture.colorSpace = THREE.NoColorSpace;
  const p = new Pass('fx.atlas', ATLAS, { uSeed: 4.2 }), rt = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; p.render(renderer, atlas); renderer.setRenderTarget(rt); renderer.autoClear = ac; p.material.dispose(); return atlas.texture;
}

/* ---------- light shared by every smoke shader: sun, sky, the flash itself, the weapon light's beam ---------- */
export const LIT_GLSL = /* glsl */`
uniform vec3 uSunV, uSunC, uAmb, uAmbLo, uUpV, uFlashC, uBeamD, uBeamC; uniform vec4 uFlashP, uBeamP; uniform highp sampler2D tZ; uniform float uUseZ;
vec3 smokeLight(vec3 n, vec3 p, float thick) {
  float w = dot(n, uSunV) * 0.5 + 0.5, c = max(dot(normalize(p), uSunV), 0.0);
  vec3 L = mix(uAmbLo, uAmb, dot(n, uUpV) * 0.5 + 0.5) + uSunC * (w * w * 0.85 + 0.12 + 1.1 * pow(c, 7.0) * (1.0 - 0.7 * thick));
  vec3 d = uFlashP.xyz - p; float r2 = dot(d, d); L += uFlashC / (r2 + uFlashP.w) * (0.68 + 0.32 * dot(n, d * inversesqrt(r2 + 1e-6)));
  d = p - uBeamP.xyz; r2 = dot(d, d); float a = dot(d, uBeamD) * inversesqrt(r2 + 1e-6); L += uBeamC / (r2 + 0.05) * smoothstep(uBeamP.w, 1.0, a);
  return L;
}
float worldFade(float z, float soft) { if (uUseZ < 0.5) return 1.0; return clamp((texelFetch(tZ, ivec2(gl_FragCoord.xy), 0).r - z) / soft, 0.0, 1.0); }`;
export function createLit(ctx) {
  const V3 = () => new THREE.Vector3(), W = { sun: V3(), flash: V3(), beamP: V3(), beamD: V3(), up: new THREE.Vector3(0, 1, 0) }, u = { uSunV: V3(), uSunC: V3(), uAmb: V3(), uAmbLo: V3(), uUpV: V3(), uFlashC: V3(), uBeamD: V3(), uBeamC: V3(), uFlashP: new THREE.Vector4(0, 0, 0, 0.02), uBeamP: new THREE.Vector4(0, 0, 0, 0.965), tZ: null, uUseZ: 0 };
  for (const k in u) u[k] = { value: u[k] };
  /** world-space inputs in W; called by the first smoke object of a pass */
  const bind = (cam) => {
    const m = cam.matrixWorldInverse; u.uSunV.value.copy(W.sun).transformDirection(m); u.uUpV.value.copy(W.up).transformDirection(m); u.uBeamD.value.copy(W.beamD).transformDirection(m); const f = u.uFlashP.value, b = u.uBeamP.value, v = tmp.copy(W.flash).applyMatrix4(m); f.x = v.x; f.y = v.y; f.z = v.z; tmp.copy(W.beamP).applyMatrix4(m); b.x = tmp.x; b.y = tmp.y; b.z = tmp.z;
    u.tZ.value = ctx.pipeline?.passes?.resolve?.u.tZ.value ?? null; u.uUseZ.value = u.tZ.value && !(cam.layers.mask & 1) ? 1 : 0;
  }, tmp = V3();
  return { u, W, bind };
}

const VERT = /* glsl */`
attribute vec4 aP, aR, aC, aS; varying vec2 vUv, vRot; varying vec3 vV; varying vec4 vC, vK;
void main() {
  vec4 c = viewMatrix * vec4(aP.xyz, 1.0); float s = aP.w, sn = sin(aR.x), cs = cos(aR.x); vec2 q = position.xy, o;
  if (aS.w > 0.5) { // streak: long axis follows the velocity on screen
    vec3 v = (viewMatrix * vec4(aS.xyz, 0.0)).xyz; float z = max(-c.z, 0.02); vec2 d = v.xy + c.xy / z * v.z; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0); cs = d.x; sn = d.y; o = d * q.x * (s + l * 0.5) + vec2(-d.y, d.x) * q.y * s;
  } else o = mat2(cs, sn, -sn, cs) * q * s;
  c.xy += o; vV = c.xyz; vRot = vec2(cs, sn); vC = aC; vK = vec4(aR.zw, s, smoothstep(0.07, 0.28, -c.z));
  float t = aR.y; vUv = (vec2(mod(t, 4.0), floor(t / 4.0)) + 0.5 + q * 0.485) * 0.25; gl_Position = projectionMatrix * c;
}`;
const FRAG = /* glsl */`
uniform sampler2D tAtlas; ${LIT_GLSL}
varying vec2 vUv, vRot; varying vec3 vV; varying vec4 vC, vK;
void main() {
  vec4 t = texture2D(tAtlas, vUv); float e = vK.y, d = t.b * smoothstep(e * 1.1 - 0.28, e * 1.1 + 0.12, t.a * 0.75 + t.b * 0.35), a = d * vK.x; if (a < 0.0015) discard;
  a *= worldFade(-vV.z, 0.02 + vK.z * 0.45) * (vC.a > 0.0 ? 1.0 : vK.w);
  if (vC.a > 0.0) { gl_FragColor = vec4(vC.rgb * vC.a * a, 0.0); return; }
  vec2 n = t.rg * 2.0 - 1.0; n = vec2(vRot.x * n.x - vRot.y * n.y, vRot.y * n.x + vRot.x * n.y); vec3 N = vec3(n, sqrt(max(0.0, 1.0 - dot(n, n))));
  gl_FragColor = vec4(vC.rgb * smokeLight(N, vV, d) * a, a);
}`;
export const premultiplied = (o) => Object.assign(new THREE.ShaderMaterial(o), { transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false });

/** Divergence-free swirl (two octaves of an ABC flow): neighbours move together, so smoke folds instead of scattering. */
export function swirl(out, x, y, z, t) {
  const a = 6.1, b = 17.3, k = 0.55; x += t * 0.05; const y1 = y - t * 0.22, y2 = y - t * 0.35;
  out[0] = Math.sin(z * a + t * 0.7) + Math.cos(y1 * a + 1.3) + k * (Math.sin(z * b - t) + Math.cos(y2 * b)); out[1] = 0.6 * (Math.sin(x * a) + Math.cos(z * a + 0.4) + k * (Math.sin(x * b + 2) + Math.cos(z * b))); out[2] = Math.sin(y1 * a + 2.1) + Math.cos(x * a - t * 0.6) + k * (Math.sin(y2 * b + 1) + Math.cos(x * b + t)); return out;
}

export function createParticles(ctx, { capacity = 900, layer = 1, lit = createLit(ctx), order = -5 } = {}) {
  const N = capacity, F = 24, D = new Float32Array(N * F), cfg = new Array(N).fill(null), live = new Uint16Array(N), free = new Uint16Array(N), key = new Float32Array(N), sw = [0, 0, 0]; let n = 0, nf = N, warm = 3; for (let i = 0; i < N; i++) free[i] = N - 1 - i;
  // D: 0-2 pos, 3-5 vel, 6 age, 7 life, 8 size k, 9 alpha k, 10 rot, 11 spin, 12 tile, 13 seed, 14-16 colour, 17 delay
  const quad = new THREE.PlaneGeometry(2, 2), geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  const at = {}; for (const k of ['aP', 'aR', 'aC', 'aS']) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
  const mesh = new THREE.Mesh(geo, premultiplied({ name: 'fx.particles', uniforms: { ...lit.u, tAtlas: { value: smokeAtlas(ctx.renderer) } }, vertexShader: VERT, fragmentShader: FRAG })); mesh.name = 'fx:particles'; mesh.frustumCulled = false; mesh.renderOrder = order; mesh.layers.set(layer); mesh.raycast = () => {}; mesh.matrixAutoUpdate = false;
  mesh.onBeforeRender = (_, __, cam) => { lit.bind(cam); mesh.material.uniformsNeedUpdate = true; }; ctx.scene.add(mesh); const R = Math.random;
  const sys = {
    mesh, lit, get count() { return n; }, clear() { while (n) free[nf++] = live[--n]; },
    spawn(T, x, y, z, vx = 0, vy = 0, vz = 0, size = 1, alpha = 1, life = 1, delay = 0, color = T.color) {
      if (!nf) { let b = 0, m = 0; for (let i = 0; i < n; i++) { const o = live[i] * F, k = D[o + 6] / D[o + 7]; if (k > b) { b = k; m = i; } } free[nf++] = live[m]; live.copyWithin(m, m + 1, n); n--; } // recycle the one closest to its end
      const i = free[--nf], o = i * F; live[n++] = i; cfg[i] = T; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = vx; D[o + 4] = vy; D[o + 5] = vz; D[o + 6] = 0; D[o + 7] = (T.life[0] + R() * (T.life[1] - T.life[0])) * life; D[o + 8] = size; D[o + 9] = alpha; D[o + 10] = R() * 6.283; D[o + 11] = (R() - 0.5) * 2 * (T.spin ?? 0.6); D[o + 12] = T.tiles[0] + Math.floor(R() * T.tiles[1]); D[o + 13] = R(); D[o + 14] = color[0]; D[o + 15] = color[1]; D[o + 16] = color[2]; D[o + 17] = delay; return i;
    },
    /** wind: THREE.Vector3; floorAt(x,z): optional ground for presets with floor:true */
    update(dt, wind, floorAt) {
      const cam = ctx.camera.matrixWorldInverse.elements, t = ctx.time, P = at.aP.array, Q = at.aR.array, C = at.aC.array, S = at.aS.array; let w = 0;
      for (let k = 0; k < n; k++) {
        const i = live[k], o = i * F, T = cfg[i]; let h = dt; if (D[o + 17] > 0) { D[o + 17] -= dt; h = D[o + 17] < 0 ? -D[o + 17] : 0; }
        const age = (D[o + 6] += h); if (age >= D[o + 7]) { free[nf++] = i; continue; } live[w++] = i;
        if (h > 0) {
          const ease = T.wind ? T.wind * Math.min(1, age / 0.5) : 0, wx = wind.x * ease, wy = wind.y * ease, wz = wind.z * ease; let vx = D[o + 3] - wx, vy = D[o + 4] - wy, vz = D[o + 5] - wz; const sp = Math.sqrt(vx * vx + vy * vy + vz * vz), f = 1 / (1 + (T.drag ?? 0) * sp * h) * Math.exp(-(T.slow ?? 0) * h);
          vx = vx * f + wx; vy = vy * f + wy + (T.lift ?? 0) * h; vz = vz * f + wz; let ax = vx, ay = vy, az = vz;
          if (T.turb) { swirl(sw, D[o], D[o + 1], D[o + 2], t + D[o + 13] * 0.3); const g = T.turb * Math.min(1, age * 3); ax += sw[0] * g; ay += sw[1] * g; az += sw[2] * g; }
          D[o] += ax * h; D[o + 1] += ay * h; D[o + 2] += az * h; D[o + 10] += D[o + 11] * h / (1 + age * 2);
          if (T.floor && floorAt) { const g = floorAt(D[o], D[o + 2]) + 0.01; if (D[o + 1] < g) { D[o + 1] = g; vy = Math.abs(vy) * 0.25; vx *= 0.6; vz *= 0.6; } } D[o + 3] = vx; D[o + 4] = vy; D[o + 5] = vz;
        }
        key[i] = cam[2] * D[o] + cam[6] * D[o + 1] + cam[10] * D[o + 2];
      } n = w;
      for (let a = 1; a < n; a++) { const i = live[a], v = key[i]; let b = a - 1; while (b >= 0 && key[live[b]] > v) { live[b + 1] = live[b]; b--; } live[b + 1] = i; } // far first; nearly sorted already
      for (let k = 0; k < n; k++) {
        const i = live[k], o = i * F, j = k * 4, T = cfg[i], age = D[o + 6], u = age / D[o + 7], on = D[o + 17] > 0 ? 0 : 1, kz = D[o + 8], s0 = T.size[0], s = (s0 + (T.size[1] - s0) * (1 - Math.exp(-age / T.tau)) + (T.rate ?? 0) * age) * kz;
        P[j] = D[o]; P[j + 1] = D[o + 1]; P[j + 2] = D[o + 2]; P[j + 3] = s; Q[j] = D[o + 10]; Q[j + 1] = D[o + 12]; Q[j + 2] = on * T.alpha * D[o + 9] * Math.min(1, (age + 1e-4) / (T.attack ?? 1e-4)) * Math.pow(1 - u, T.fade ?? 1.4); Q[j + 3] = (T.erode ?? 0) * u;
        const g = T.glow ?? 0, c = g && T.cool ? Math.pow(1 - u, T.cool) : 1; C[j] = D[o + 14]; C[j + 1] = D[o + 15] * (g ? 0.25 + 0.75 * c : 1); C[j + 2] = D[o + 16] * (g ? c * c : 1); C[j + 3] = g;
        if (T.stretch) { S[j] = D[o + 3] * T.stretch; S[j + 1] = D[o + 4] * T.stretch; S[j + 2] = D[o + 5] * T.stretch; S[j + 3] = 1; } else S[j + 3] = 0;
      }
      if (warm > 0) { warm--; if (!n) { P[3] = 0; Q[2] = 0; } } geo.instanceCount = warm > 0 ? Math.max(1, n) : n; mesh.visible = geo.instanceCount > 0; // drawn once while loading: no shader hitch on the first shot
      if (n || warm) for (const a in at) { const b = at[a]; b.clearUpdateRanges(); b.addUpdateRange(0, Math.max(1, n) * 4); b.needsUpdate = true; }
    },
  };
  return sys;
}
