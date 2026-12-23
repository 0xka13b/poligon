/**
 * Dresses the bench: a cool workshop behind the gun, studio strip boxes that draw its edges, and lights balanced so that a black gun still reads.
 * Everything is baked once when the armoury opens for the first time; nothing here runs per frame.
 */
import * as THREE from 'three';
import { rng } from '../core/math.js';
const FACE = 640, HAZE = '#15191a', C = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);

/** reflections: dark room, long narrow boxes parallel to the barrel, so every bevel along the gun catches a clean line */
function boxes(renderer) {
  const s = new THREE.Scene(); s.background = C('#20252a', 0.25);
  const box = (w, h, x, y, z, c, k, tx = 0, ty = 0, tz = z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(tx, ty, tz); s.add(m); };
  for (const q of [1, -1]) {
    box(5.6, 0.34, q * 1.15, 2.3, 0, '#f6f6f2', q > 0 ? 13 : 24);          // overhead pair
    box(4.6, 0.10, q * 2.5, 1.02, 0, '#ffffff', q > 0 ? 16 : 24);           // thin line at the height of the upper bevels
    box(4.2, 0.4, q * 2.8, 0.42, 0, '#9fb2bd', 1.1);          // broad dim card: shape on the flats
    for (const [z, w, k] of [[-1.7, 0.6, 0.7], [2.1, 0.8, 1.1]]) box(w, 1.5, q * 2.6, -0.15, z, '#dfe9ee', k); // upright cards: a sheen that slides over the flats as the gun turns
    box(5.0, 0.9, q * 2.2, -1.5, 0, '#3c4244', 0.28);           // bench bounce
  }
  box(0.9, 1.7, 0.7, 0.9, -4, '#cfe2ff', 5); box(0.9, 1.7, 0.7, 0.9, 4, '#ffd6a8', 3.6);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.004).texture; g.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

/** The camera sees about two metres of a wall three metres away, so everything on it is built at roughly half scale. */
function room() {
  const s = new THREE.Scene(), R = rng(41), geo = new THREE.BoxGeometry(1, 1, 1), mats = {};
  const put = (c, w, h, d, x, y, z, r = 0) => { const m = new THREE.Mesh(geo, (mats[c] ??= new THREE.MeshLambertMaterial({ color: c }))); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.x = r; s.add(m); };
  const glow = (c, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C(c, k) })); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); };
  const lamp = (c, k, x, y, z) => { const l = new THREE.PointLight(c, k, 0, 2); l.position.set(x, y, z); s.add(l); };
  put('#4d5657', 0.1, 5, 10, -3.05, 0.6, 0); put('#4d5657', 0.1, 5, 10, 3.05, 0.6, 0); put('#454c4d', 6.2, 5, 0.1, 0, 0.6, -4.6); put('#454c4d', 6.2, 5, 0.1, 0, 0.6, 4.6); put('#1a1d1d', 6.2, 0.1, 10, 0, -1.6, 0); put('#23282a', 6.2, 0.1, 10, 0, 2.2, 0);
  for (const x of [-1.2, 1.2]) for (const z of [-2.6, 0, 2.6]) glow('#e4eff4', 2.2, 0.08, 0.04, 1.5, x, 2.1, z);
  for (const q of [-1, 1]) {
    const w = q * 3, on = (d) => w - q * d;
    put('#2b3031', 0.05, 5, 0.05, on(0.03), 0.5, -1.33); put('#2b3031', 0.05, 5, 0.05, on(0.03), 0.5, 2.33);
    // peg board with hand tools
    put('#7d8784', 0.04, 1.36, 3.4, on(0.05), 0.12, 0.5); put('#98a19d', 0.05, 0.02, 3.44, on(0.06), -0.30, 0.5);
    for (let i = 0; i < 34; i++) {
      const z = -1.08 + (i >> 1) * 0.194 + R() * 0.03, y = (i & 1 ? 0.24 : -0.11) + R() * 0.05, h = 0.11 + R() * 0.12, c = R.pick(['#1b1d1d', '#c2c6c2', '#26282a', '#7a3322', '#8f6a3f', '#1b1d1d', '#9aa19e']), k = i % 4;
      put(c, 0.03, h, 0.02 + R() * 0.014, on(0.10), y, z, k === 3 ? 0.35 : 0); if (k === 0) put('#c2c6c2', 0.05, 0.035, 0.09, on(0.11), y + h / 2, z); else if (k === 1) put('#c2c6c2', 0.03, 0.05, 0.05, on(0.11), y + h / 2, z); else if (k === 2) put('#1b1d1d', 0.04, 0.025, 0.07, on(0.11), y - h / 2, z);
    }
    // rifles in a rack, upright
    put('#39403f', 0.18, 0.05, 1.7, on(0.12), -0.52, -2.35); put('#39403f', 0.12, 0.05, 1.7, on(0.12), 0.32, -2.35);
    for (let i = 0; i < 7; i++) { const z = -3.05 + i * 0.235; put(i % 3 === 1 ? '#7d4f2c' : '#17191a', 0.06, 0.34, 0.075, on(0.16), -0.33, z); put('#17191a', 0.05, 0.72, 0.032, on(0.16), 0.16, z); put('#17191a', 0.05, 0.14, 0.06, on(0.16), -0.10, z + 0.045, 0.3); }
    // steel locker
    put('#5b6660', 0.4, 2.3, 1.2, on(0.2), 0.1, 3.1); put('#2b3031', 0.41, 2.3, 0.02, on(0.2), 0.1, 3.1); for (const z of [3.02, 3.18]) put('#c2c6c2', 0.44, 0.13, 0.02, on(0.2), 0.02, z);
    // far bench and what stands on it
    put('#7a5b3c', 0.7, 0.06, 6.6, on(0.35), -0.60, 0); put('#23282a', 0.6, 0.9, 6.4, on(0.3), -1.08, 0);
    for (let i = 0; i < 30; i++) { const h = 0.05 + R() * 0.11; put(R.pick(['#55604a', '#55604a', '#77705a', '#2a2d2e', '#6b3a2a', '#a9aea9', '#8d7350', '#2a2d2e']), 0.14, h, 0.05 + R() * 0.09, on(0.40 + R() * 0.12), -0.57 + h / 2, -1.25 + i * 0.125 + R() * 0.05); }
    // light bar under the top shelf washes the board
    put('#7a5b3c', 0.36, 0.045, 3.6, on(0.2), 0.92, 0.5); for (let i = 0; i < 12; i++) { const h = 0.16 + R() * 0.12; put(R.pick(['#5e6a4a', '#77613c', '#39403f', '#8a7a52']), 0.26, h, 0.24, on(0.2), 0.945 + h / 2, -1.1 + i * 0.29); }
    glow('#eef6fa', 7, 0.05, 0.025, 3.1, on(0.32), 0.87, 0.5); for (const z of [-0.6, 0.5, 1.6]) lamp('#dcebf2', z === 0.5 ? 3 : 1.3, on(0.62), 0.45, z);
    glow('#ffc27a', 9, 0.05, 0.05, 0.05, on(0.5), 0.02, -1.36); lamp('#ffb871', 0.5, on(0.55), 0.0, -1.36); glow('#ffc27a', 7, 0.045, 0.045, 0.045, on(0.5), -0.12, 2.36); lamp('#ffb871', 0.4, on(0.55), -0.12, 2.36);
    glow('#ff6a2a', 5, 0.012, 0.012, 0.012, on(0.6), -0.47, 1.52); glow('#9fe0b4', 4, 0.010, 0.010, 0.010, on(0.6), -0.49, 1.58);
  }
  glow('#bcd2e6', 2.4, 1.5, 1.0, 0.04, -0.9, 0.35, -4.5); for (const x of [-1.4, -0.9, -0.4]) put('#1b1d1d', 0.05, 1.05, 0.06, x, 0.35, -4.46); put('#5b6660', 1.1, 2.6, 0.3, 1.5, -0.2, -4.4); put('#5b6660', 2.4, 1.6, 0.4, 0.4, -0.7, 4.4); glow('#ffc27a', 6, 0.05, 0.05, 0.05, -1.1, 0.35, 4.3);
  s.add(new THREE.HemisphereLight('#c3d3da', '#3b3d3a', 1.15)); return s;
}
function backdrop(renderer) {
  const o = { type: THREE.HalfFloatType, generateMipmaps: false }, sharp = new THREE.WebGLCubeRenderTarget(FACE, o), soft = new THREE.WebGLCubeRenderTarget(FACE, o), s = room(), cam = new THREE.CubeCamera(0.05, 20, sharp); cam.update(renderer, s); s.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); });
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: sharp.texture } }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform samplerCube t; varying vec3 d; void main(){ vec3 n = normalize(d), a = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0,1,0)) : cross(n, vec3(1,0,0))), b = cross(n, a), s = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 150; i++) { float f = float(i) + 0.5, r = sqrt(f / 150.0), p = f * 2.399963, k = (0.8 + 0.4 * r * r) * (1.0 - smoothstep(0.92, 1.0, r)); s += min(textureCube(t, n + (a * cos(p) + b * sin(p)) * r * 0.0125).rgb, vec3(12.0)) * k; w += k; }
      gl_FragColor = vec4(s / w, 1.0); }` });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), mat), q = new THREE.Scene(); q.add(ball); new THREE.CubeCamera(0.1, 10, soft).update(renderer, q); sharp.dispose(); mat.dispose(); ball.geometry.dispose(); return soft.texture;
}

export function dress(stage, renderer) {
  const { scene, bench } = stage.S, was = scene.environment, keep = renderer.getRenderTarget(), tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  try { const bg = backdrop(renderer), env = boxes(renderer); scene.background?.dispose?.(); scene.background = bg; scene.environment = env; } finally { renderer.setRenderTarget(keep); renderer.toneMapping = tone; }
  scene.backgroundIntensity = 0.42; scene.environmentIntensity = 0.54; scene.fog.color.set(HAZE);
  bench.traverse((o) => { const m = o.material; if (m?.envMap === was) { m.envMap = scene.environment; m.envMapIntensity *= 0.9; m.color.multiplyScalar(0.62); m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.16;'); }; } }); was?.dispose?.();
  // key from the front above, cold rim from behind the muzzle, warm kicker from behind the butt
  const [key, rim, kick] = scene.children.filter((o) => o.isSpotLight), set = (l, c, k, x, y, z) => { if (l) { l.color.set(c); l.intensity = k; l.position.set(x, y, z); } };
  set(key, '#fff1df', 25, 0.55, 2.05, 0.30); set(rim, '#cfe3ff', 85, -1.35, 1.5, -1.15); set(kick, '#ffc58c', 55, -1.1, 0.95, 1.7);
}
