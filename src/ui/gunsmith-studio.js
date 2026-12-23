/**
 * The armourer's bench: studio lights, a softbox environment, the blurred workshop behind it, the mat with its tools and a contact shadow.
 * Gun space is kept: the gun lies along Z at x = 0, bore on y = 0. The bench rides below it (`benchY`).
 */
import * as THREE from 'three';
import * as K from '../weapons/kit.js';
import { createMaterials } from '../weapons/materials.js';
import { rng } from '../core/math.js';
const V3 = THREE.Vector3, DEG = Math.PI / 180, FOG = '#0c0c0b';

/* ---------- environment: softboxes that run along the barrel ---------- */
function softboxes(renderer) {
  const s = new THREE.Scene(), box = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, z); s.add(m); return m; };
  s.background = new THREE.Color('#1d1e1f').multiplyScalar(0.55);
  // PlaneGeometry width follows Z after lookAt from the side
  for (const side of [1, -1]) { box(5.2, 0.42, side * 1.5, 2.05, 0, '#fff6ea', side > 0 ? 11 : 9); box(4.2, 0.16, side * 2.6, 0.62, 0, side > 0 ? '#ffffff' : '#cfe0ff', 8); box(5, 1.1, side * 2.2, -1.5, 0, '#6d5f4c', 0.55); }
  const end = (z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(0.5, 0.9, z); m.lookAt(0, 0, 0); s.add(m); };
  end(-4, '#d3e2ff', 3.4); end(4, '#ffd9b0', 2.6);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.006).texture; g.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
}

/* ---------- workshop, rendered once into a cube and thrown out of focus with real bokeh discs ---------- */
function workshop() {
  const s = new THREE.Scene(), R = rng(71), geo = new THREE.BoxGeometry(1, 1, 1), mats = {}, put = (c, w, h, d, x, y, z) => { const m = new THREE.Mesh(geo, (mats[c] ??= new THREE.MeshLambertMaterial({ color: c }))); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); return m; };
  const glow = (c, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m); };
  put('#3d3b34', 0.1, 4, 9, -2.9, 0.9, 0); put('#35342e', 0.1, 4, 9, 2.9, 0.9, 0); put('#34322c', 6, 4, 0.1, 0, 0.9, -4.4); put('#34322c', 6, 4, 0.1, 0, 0.9, 4.4); put('#1c1b18', 6, 0.1, 9, 0, -1.1, 0); glow('#5a5a55', 1, 6, 0.1, 9, 0, 2.8, 0); for (const x of [-1.3, 1.3]) for (const z of [-2.6, 0, 2.6]) glow('#dfe8ee', 1.6, 0.09, 0.05, 1.5, x, 2.66, z); for (let z = -4; z < 4.4; z += 1.1) put('#2a2925', 6, 0.16, 0.12, 0, 2.68, z);
  for (const sx of [-1, 1]) {
    const x = sx * 2.8;
    put('#4a4d3d', 0.05, 1.3, 5.4, x, 0.85, 0.2); put('#5b4a35', 0.7, 0.07, 6.4, sx * 2.5, -0.16, 0.1); put('#2c2a25', 0.6, 0.8, 6.2, sx * 2.55, -0.62, 0.1); // peg board, far bench
    for (let i = 0; i < 9; i++) { const z = -2.1 + i * 0.36; put(i % 3 === 1 ? '#6b4a2e' : '#1b1b1b', 0.07, 0.36, 0.09, x - sx * 0.1, 0.42, z); put('#141414', 0.05, 0.75, 0.05, x - sx * 0.1, 0.92, z); } // a rack of long guns
    for (let i = 0; i < 16; i++) put(R.pick(['#6f7258', '#8a7a52', '#3c4034', '#7b3a24', '#94918a', '#2a2b2a']), 0.24, 0.1 + R() * 0.2, 0.12 + R() * 0.26, sx * (2.45 + R() * 0.2), -0.03, -2.9 + i * 0.4 + R() * 0.1);
    for (let i = 0; i < 12; i++) put(R.pick(['#a3a198', '#b7793a', '#c94f22', '#2b2b2b']), 0.03, 0.08 + R() * 0.24, 0.03, x - sx * 0.05, 0.55 + R() * 0.7, 1.25 + i * 0.13);
    put('#57462f', 0.4, 0.05, 6, sx * 2.65, 1.62, 0); for (let i = 0; i < 12; i++) put(R.pick(['#5d6148', '#6a5f42', '#3a3e33', '#77613c']), 0.32, 0.22 + R() * 0.16, 0.36, sx * 2.65, 1.8, -2.6 + i * 0.47);
  }
  // window with a cold morning behind it, warm work lamps, one door left open
  glow('#b9cbe0', 1.5, 0.04, 0.95, 1.1, -2.82, 1.0, 3.35); for (const z of [3.07, 3.62]) put('#1b1a17', 0.06, 1.0, 0.05, -2.78, 1.0, z); put('#1b1a17', 0.06, 0.05, 1.15, -2.78, 1.05, 3.35);
  glow('#b9cbe0', 1.2, 0.04, 1.8, 0.7, 2.82, 0.4, -3.1);
  const lamp = (x, y, z, k, r = 0.034) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd3a2').multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); const l = new THREE.PointLight('#ffd0a0', k * 0.42, 0, 2); l.position.set(x * 0.94, y - 0.1, z); s.add(l); };
  lamp(-2.35, 0.86, -1.35, 9); lamp(-2.3, 0.98, 1.05, 7, 0.028); lamp(-2.5, 0.74, 2.35, 5, 0.024); lamp(2.3, 0.9, 0.5, 8); lamp(2.2, 0.84, -1.8, 5); lamp(0.6, 0.95, -4.0, 6); lamp(-0.9, 0.9, 4.0, 6);
  for (let i = 0; i < 7; i++) glow(R.pick(['#ff7a30', '#ffd08a', '#9fd8b0', '#ffb060']), 2.4, 0.02, 0.022, 0.022, -2.6, -0.02 + R() * 0.5, -2.3 + i * 0.8 + R() * 0.3);
  s.add(new THREE.HemisphereLight('#a9bacb', '#3f3c36', 1.9)); const w = new THREE.PointLight('#b8cdea', 16, 0, 2); w.position.set(-2.2, 1.1, 3.3); s.add(w); return s;
}
function backdrop(renderer) {
  const o = { type: THREE.HalfFloatType, generateMipmaps: false }, sharp = new THREE.WebGLCubeRenderTarget(512, o), soft = new THREE.WebGLCubeRenderTarget(512, o), room = workshop();
  const cam = new THREE.CubeCamera(0.05, 20, sharp); cam.position.set(0, 1.12, 0); cam.update(renderer, room); room.traverse((m) => { m.geometry?.dispose(); m.material?.dispose?.(); });
  const blur = new THREE.Scene(), mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: sharp.texture } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform samplerCube t; varying vec3 d; void main(){ vec3 n = normalize(d), a = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0,1,0)) : cross(n, vec3(1,0,0))), b = cross(n, a); vec3 s = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 180; i++) { float f = float(i) + 0.5, r = sqrt(f / 180.0), p = f * 2.399963; float k = (0.75 + 0.45 * r * r) * (1.0 - smoothstep(0.93, 1.0, r)); vec3 q = n + (a * cos(p) + b * sin(p)) * r * 0.030; s += min(textureCube(t, q).rgb, vec3(14.0)) * k; w += k; }
      gl_FragColor = vec4(s / w, 1.0); }` });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), mat); blur.add(ball); const c2 = new THREE.CubeCamera(0.1, 10, soft); c2.update(renderer, blur); sharp.dispose(); mat.dispose(); ball.geometry.dispose(); return soft.texture;
}

/* ---------- mat ---------- */
const MZ = 1.36, MX = 0.62; // metres along the gun, across it
function matTextures() {
  const S = 1500, W = Math.round(MZ * S), H = Math.round(MX * S), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, c = mk(), g = c.getContext('2d'), rc = mk(), r = rc.getContext('2d'), R = rng(9), cm = S / 100;
  g.fillStyle = '#23271f'; g.fillRect(0, 0, W, H); r.fillStyle = 'rgb(0,176,0)'; r.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,240,.022)' : 'rgba(0,0,0,.10)'; const s = 1 + R() * 3; g.fillRect(R() * W, R() * H, s, s); }
  for (let i = 0; i < 26; i++) { const x = R() * W, y = R() * H, q = 60 + R() * 240, gr = g.createRadialGradient(x, y, 0, x, y, q), d = R() < 0.6; gr.addColorStop(0, d ? 'rgba(8,8,6,.30)' : 'rgba(150,140,112,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); if (d) { const o = r.createRadialGradient(x, y, 0, x, y, q); o.addColorStop(0, 'rgba(0,96,0,.55)'); o.addColorStop(1, 'rgba(0,96,0,0)'); r.fillStyle = o; r.fillRect(0, 0, W, H); } }
  const X0 = 3 * cm, Y0 = 3 * cm, nx = Math.floor((W - 2 * X0) / cm), ny = Math.floor((H - 2 * Y0) / cm), X1 = X0 + nx * cm, Y1 = Y0 + ny * cm, line = (a, b, x, y) => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); };
  for (let i = 0; i <= nx; i++) { const m = i % 10 === 0, h = i % 5 === 0; g.strokeStyle = `rgba(214,208,180,${m ? 0.34 : h ? 0.15 : 0.075})`; g.lineWidth = m ? 1.8 : 1; line(X0 + i * cm, Y0, X0 + i * cm, Y1); }
  for (let i = 0; i <= ny; i++) { const m = i % 10 === 0, h = i % 5 === 0; g.strokeStyle = `rgba(214,208,180,${m ? 0.34 : h ? 0.15 : 0.075})`; g.lineWidth = m ? 1.8 : 1; line(X0, Y0 + i * cm, X1, Y0 + i * cm); }
  g.strokeStyle = 'rgba(214,208,180,.45)'; g.lineWidth = 3; g.strokeRect(X0, Y0, nx * cm, ny * cm); g.fillStyle = 'rgba(214,208,180,.5)'; g.font = `500 ${cm * 0.95}px "Martian Mono Variable", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i <= nx; i += 10) { g.fillText(String(i), X0 + i * cm, Y0 - cm * 1.2); g.fillText(String(i), X0 + i * cm, Y1 + cm * 1.3); }
  g.textAlign = 'left'; g.fillStyle = 'rgba(214,208,180,.30)'; g.font = `700 ${cm * 4.2}px "Sofia Sans Extra Condensed", sans-serif`; g.fillText('ОРУЖЕЙНАЯ МАСТЕРСКАЯ', X0 + cm * 1.2, Y1 - cm * 3.1); g.font = `500 ${cm * 1.5}px "Sofia Sans Extra Condensed", sans-serif`; g.fillText('СТОЛ № 3   ОРУЖИЕ РАЗРЯДИТЬ, МАГАЗИН ОТДЕЛИТЬ, ПАТРОННИК ОСМОТРЕТЬ', X0 + cm * 1.3, Y1 - cm * 0.9);
  for (let i = 0; i < 260; i++) { const x = R() * W, y = R() * H, a = R() < 0.7 ? R.gauss() * 0.25 : R() * 6.28, l = 20 + R() ** 3 * 380, k = R(); g.strokeStyle = k < 0.5 ? `rgba(0,0,0,${0.15 + R() * 0.3})` : `rgba(190,186,160,${0.04 + R() * 0.12})`; g.lineWidth = 0.6 + R() * 1.1; line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l); r.strokeStyle = 'rgba(0,225,0,.6)'; r.lineWidth = 1.2; r.beginPath(); r.moveTo(x, y); r.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); r.stroke(); }
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }; return [T(c, true), T(rc, false)];
}
function steelTextures() {
  const c = document.createElement('canvas'), rc = document.createElement('canvas'); c.width = rc.width = 1024; c.height = rc.height = 1024; const g = c.getContext('2d'), r = rc.getContext('2d'), R = rng(33); g.fillStyle = '#4b4a46'; g.fillRect(0, 0, 1024, 1024); r.fillStyle = 'rgb(0,120,0)'; r.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i++) { const y = R() * 1024, l = 60 + R() * 500, x = R() * 1024; g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,250,235'},${R() * 0.05})`; g.fillRect(x, y, l, 1); r.fillStyle = `rgba(0,${R() < 0.5 ? 60 : 200},0,.10)`; r.fillRect(x, y, l, 1); }
  for (let i = 0; i < 40; i++) { const x = R() * 1024, y = R() * 1024, q = 20 + R() * 130, a = g.createRadialGradient(x, y, 0, x, y, q); a.addColorStop(0, R() < 0.4 ? 'rgba(92,54,26,.28)' : 'rgba(14,13,11,.34)'); a.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = a; g.fillRect(x - q, y - q, 2 * q, 2 * q); r.fillStyle = 'rgba(0,205,0,.18)'; r.beginPath(); r.arc(x, y, q * 0.6, 0, 7); r.fill(); }
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.4, 1.2); t.anisotropy = 8; return t; }; return [T(c, true), T(rc, false)];
}

/* ---------- things that lie about ---------- */
function tools(M) {
  const g = new THREE.Group(), std = (c, r, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), red = std('#8e2f12', 0.42), cloth = std('#6d6654', 0.96), clear = std('#8a6a1c', 0.25), paper = std('#b8b09a', 0.9);
  const item = (x, z, yaw, build, y = 0) => { const o = new THREE.Group(), add = (geo, mat, t = {}) => { for (const q of [geo].flat(9)) { const m = new THREE.Mesh(q, mat); m.position.set(...(t.p ?? [0, 0, 0])); m.rotation.set(...(t.r ?? [0, 0, 0]).map((d) => d * DEG)); m.castShadow = m.receiveShadow = true; o.add(m); } }; build(add); o.position.set(x, y, z); o.rotation.y = yaw * DEG; g.add(o); return o; };
  const driver = (h, L, mat) => (add) => { const a = { p: [0, 0.0125, 0] }; add(K.lathe([[0, 0], [0, 0.0088], [0.004, 0.0118], [0.034, 0.0122], [0.056, 0.0102], [0.074, 0.0118], [0.088, 0.0104], [0.094, 0.006], [0.094, 0]], { seg: 6, crease: 20 }), mat, a); add(K.cyl(h, 0.092, 0.092 + L, { seg: 20 }), M.chrome, a); add(K.box(h * 2.3, h * 0.55, 0.008, { bevel: 0.0002, p: [0, 0, 0.094 + L] }), M.steel, a); };
  item(-0.235, 0.30, 97, driver(0.0032, 0.110, red)); item(-0.268, 0.33, 93, driver(0.0022, 0.075, M.polymer));
  item(-0.238, -0.34, 84, (add) => { const a = { p: [0, 0.008, 0] }; add(K.cyl(0.0078, 0, 0.115, { ch: 0.002, seg: 24 }), M.woodDark, a); add(K.box(0.012, 0.010, 0.062, { bevel: 0.002, p: [0, 0, 0.146] }), M.woodDark, a); add(K.box(0.010, 0.012, 0.052, { bevel: 0.0008, p: [0, 0.010, 0.147] }), M.brass, a); }); // bore brush
  item(-0.262, 0.455, 0, (add) => { const a = { r: [-90, 0, 0] }; add(K.lathe([[0, 0], [0, 0.0205], [0.003, 0.0225], [0.066, 0.0225], [0.076, 0.016], [0.081, 0.0095], [0.090, 0.0092], [0.090, 0]], { seg: 40 }), clear, a); add(K.lathe([[0.084, 0], [0.084, 0.0112], [0.100, 0.0100], [0.102, 0.004], [0.128, 0.0014], [0.128, 0]], { seg: 30 }), red, a); add(K.tube(0.0228, 0.0224, 0.020, 0.056, { seg: 40 }), paper, a); });
  item(-0.250, 0.075, 0, (add) => { for (let i = 0; i < 5; i++) { const r = 0.0016 + i * 0.0006; add(K.cyl(0.0042 + i * 0.0003, 0, 0.066, { seg: 6 }), M.steel, { p: [i * 0.0125 - 0.02, 0.0046, 0] }); add(K.cyl(r, 0.064, 0.106, { seg: 16 }), M.steel, { p: [i * 0.0125 - 0.02, 0.0046, 0] }); } }); // pin punches
  item(0.245, -0.40, 12, (add) => { const f = (y, w, l, r) => { const geo = new THREE.PlaneGeometry(w, l, 40, 40), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i); p.setZ(i, 0.0026 + 0.0026 * Math.sin(a * 62 + b * 24) + 0.0020 * Math.sin(b * 90 - a * 31) + 0.0016 * Math.sin((a + b) * 140) - (Math.hypot(a / w, b / l) > 0.62 ? 0.002 : 0)); } geo.computeVertexNormals(); add(geo, cloth, { p: [0, y, 0], r: [-90, 0, r] }); }; f(0.001, 0.13, 0.15, 0); f(0.006, 0.115, 0.075, 8); }); // oily rag
  item(0.252, 0.40, -76, (add) => { add(K.side([[0, 0], [0.012, 0.004], [0.052, -0.001], [0.052, -0.009], [0.012, -0.009]], 0.004), M.stainless, { p: [0, 0.0025, 0], r: [0, 0, 90] }); add(K.box(0.0165, 0.0034, 0.215, { bevel: 0.0004, p: [0, 0.0020, 0.10] }), M.stainless); add(K.box(0.026, 0.0060, 0.052, { bevel: 0.0006, p: [0.001, 0.0032, 0.062] }), M.stainless); add(K.box(0.014, 0.0062, 0.003, { bevel: 0.0004, p: [-0.026, 0.0032, 0.037] }), M.stainless); add(K.box(0.040, 0.0036, 0.006, { bevel: 0.0004, p: [-0.016, 0.0020, 0.0] }), M.stainless); add(K.box(0.030, 0.0036, 0.006, { bevel: 0.0004, p: [-0.013, 0.0024, 0.034] }), M.stainless); }); // calliper
  item(-0.262, -0.17, 0, (add) => { for (let i = 0; i < 4; i++) add(K.pipe([[0, 0, 0], [0, 0, 0.012 + i * 0.002], [0.004, 0, 0.018 + i * 0.003], [0.03 + i * 0.012, 0, 0.018 + i * 0.003]], 0.0011 + i * 0.0004, { seg: 24, rad: 6, tension: 0.1 }), M.steel, { p: [0, 0.0022, -i * 0.011] }); });
  g.traverse((o) => { if (o.isMesh && !o.geometry.attributes.wear) { const n = o.geometry.attributes.position.count; o.geometry.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(n), 1)); } }); return g;
}
const TIP = { ap: '#16171a', tracer: '#d4531c', match: '#5d2f1c', sub: '#2f5fa8', hp: '#3a2a22' };
/** a handful of rounds of the chosen load, standing on the mat */
export function buildRounds(cal, ammoId, M) {
  const root = new THREE.Group(), parts = K.cartridge(cal), shell = cal === '12ga', steel = cal === '545', R = rng(5), d = shell ? 0.0245 : 0.0165;
  const mats = { case: shell ? M.brass : steel ? M.steelCase : M.brass, bullet: M.copper, primer: M.brass, hull: M.hull }; const tip = TIP[ammoId] && !shell ? new THREE.MeshStandardMaterial({ color: TIP[ammoId], roughness: 0.45, metalness: ammoId === 'hp' ? 0.6 : 0 }) : null; if (shell && ammoId !== 'buck') { mats.hull = new THREE.MeshStandardMaterial({ color: ammoId === 'slug' ? '#1f3f63' : '#2f5230', roughness: 0.42 }); }
  let tipGeo = null; if (tip) { tipGeo = parts.bullet.clone(); const p = tipGeo.attributes.position; let min = 0; for (let i = 0; i < p.count; i++) min = Math.min(min, p.getZ(i)); const cut = min + (cal === '9mm' || cal === '45' || cal === '357' ? 0.0042 : 0.0075); for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) * 1.02); p.setY(i, p.getY(i) * 1.02); if (p.getZ(i) > cut) { const k = p.getZ(i); p.setXYZ(i, 0, 0, Math.min(k, cut)); } else p.setZ(i, p.getZ(i) - 0.00005); } }
  const one = () => { const o = new THREE.Group(); for (const [k, geo] of Object.entries(parts)) { const m = new THREE.Mesh(geo, mats[k] ?? M.brass); m.castShadow = m.receiveShadow = true; o.add(m); } if (tipGeo) { const m = new THREE.Mesh(tipGeo, tip); m.castShadow = true; o.add(m); } return o; };
  for (let i = 0; i < 5; i++) { const o = one(); o.rotation.set(Math.PI / 2, 0, R() * 6); o.position.set((i % 2) * d * 0.55 + R() * 0.002, 0.0002, i * d); root.add(o); }
  const r = shell ? 0.0112 : 0.0062, lie = one(); lie.position.set(0.034, r, 0.05); lie.rotation.set(0, 1.1, 0); root.add(lie); const lie2 = one(); lie2.position.set(0.052, r, -0.012); lie2.rotation.set(0, 2.5, 0); root.add(lie2);
  root.userData.dispose = () => { for (const p of Object.values(parts)) p.dispose(); tipGeo?.dispose(); tip?.dispose(); if (shell && ammoId !== 'buck') mats.hull.dispose(); }; root.userData.height = shell ? 0.065 : 0.05; return root;
}

export function createStudio(renderer) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 16 / 9, 0.04, 14), M = createMaterials({ finish: 'black', wear: 0.25 }); camera.layers.enableAll(); camera.layers.disable(31);
  scene.background = backdrop(renderer); scene.backgroundIntensity = 0.52; const env = scene.environment = softboxes(renderer); scene.environmentIntensity = 0.72; scene.fog = new THREE.Fog(FOG, 1, 4);
  const lights = [], add = (l, x, y, z) => { l.position.set(x, y, z); l.layers.enableAll(); if (l.target) { l.target.position.set(0, 0, 0); scene.add(l.target); } scene.add(l); lights.push(l); return l; };
  const key = add(new THREE.SpotLight('#fff0dc', 19, 0, 0.46, 0.95, 2), 0.85, 2.05, 0.30); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.00012; key.shadow.normalBias = 0.0009; key.shadow.camera.near = 0.9; key.shadow.camera.far = 3.6; key.shadow.radius = 3;
  add(new THREE.SpotLight('#cfe0ff', 24, 0, 0.6, 1, 2), -1.7, 1.25, -1.1); add(new THREE.SpotLight('#ffd2a0', 9, 0, 0.7, 1, 2), -0.9, 0.75, 1.9);
  // --- bench
  const bench = new THREE.Group(); scene.add(bench); const [mc, mr] = matTextures(), [sc, sr] = steelTextures();
  const top = new THREE.Mesh(K.box(1.15, 0.05, 2.7, { bevel: 0.004 }), new THREE.MeshStandardMaterial({ map: sc, roughnessMap: sr, roughness: 0.95, metalness: 0.55, envMap: env, envMapIntensity: 0.22 })); { const p = top.geometry.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getZ(i) / 2.7; uv[i * 2 + 1] = p.getX(i) / 1.15 + p.getY(i) * 3; } top.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } top.position.y = -0.0285;
  const plane = new THREE.PlaneGeometry(MZ, MX); plane.rotateX(-Math.PI / 2); plane.rotateY(Math.PI / 2); // u runs to the muzzle, so the print reads from the ejection-port side
  const matMat = new THREE.MeshStandardMaterial({ map: mc, roughnessMap: mr, roughness: 1, metalness: 0, envMap: env, envMapIntensity: 0.26 }), sheet = new THREE.Mesh(plane, matMat), edge = new THREE.Mesh(K.box(MX, 0.0034, MZ, { bevel: 0.0008, p: [0, -0.0018, 0] }), new THREE.MeshStandardMaterial({ color: '#171a14', roughness: 0.85 }));
  bench.add(top, sheet, edge, tools(M)); for (const m of [top, sheet]) m.receiveShadow = true;
  // --- contact shadow: the gun seen from below, blurred
  const RW = 512, RH = 256, SW = 1.7, SH = 0.85, rt = () => new THREE.WebGLRenderTarget(RW, RH, { depthBuffer: true }), a = rt(), b = rt(), below = new THREE.OrthographicCamera(-SW / 2, SW / 2, SH / 2, -SH / 2, 0, 0.6); below.layers.set(1); below.up.set(1, 0, 0);
  const flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float h; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); h = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float h; void main(){ gl_FragColor = vec4(1.0 - smoothstep(0.02, 0.46, h), 0.0, 0.0, 1.0); }' });
  const bm = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ float s = 0.0, w = 0.0; for (int i = -7; i <= 7; i++) { float f = float(i), k = exp(-f * f / 24.0); s += texture2D(t, u + d * f).r * k; w += k; } gl_FragColor = vec4(s / w, 0.0, 0.0, 1.0); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bm), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: a.texture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 0.74 * smoothstep(0.0, 0.66, texture2D(t, u).r)); }' }));
  blob.position.y = 0.0006; blob.renderOrder = 1; bench.add(blob); const clear = new THREE.Color();
  // the blob is mapped with the very matrix it was shot with, so its orientation cannot be wrong
  { const p = blob.geometry.attributes.position, uv = blob.geometry.attributes.uv; for (let i = 0; i < p.count; i++) { const u = uv.getX(i), v = uv.getY(i); p.setXYZ(i, (v - 0.5) * SH, 0, (0.5 - u) * SW); } }
  blob.material.side = THREE.DoubleSide;
  return {
    scene, camera, bench, M, key, rounds: null,
    setRounds(g) { if (this.rounds) { bench.remove(this.rounds); this.rounds.userData.dispose(); } this.rounds = g; g.position.set(0.185, 0.0003, -0.05); bench.add(g); },
    /** fog hides the far end of the bench, relative to the camera distance */
    haze(d) { scene.fog.near = d + 0.35; scene.fog.far = d + 1.9; },
    contact() {
      const r = renderer, s = { rt: r.getRenderTarget(), ac: r.autoClear, a: r.getClearAlpha(), bg: scene.background, fog: scene.fog, sh: r.shadowMap.autoUpdate }; r.getClearColor(clear);
      below.position.set(0, bench.position.y, 0); below.lookAt(0, bench.position.y + 1, 0); below.updateMatrixWorld();
      try {
        r.autoClear = true; r.setClearColor(0, 1); r.shadowMap.autoUpdate = false; scene.background = null; scene.fog = null; scene.overrideMaterial = flat; r.setRenderTarget(a); r.render(scene, below); scene.overrideMaterial = null;
        for (const k of [1, 2.2]) { bm.uniforms.t.value = a.texture; bm.uniforms.d.value.set(k / RW, 0); r.setRenderTarget(b); r.render(qs, qc); bm.uniforms.t.value = b.texture; bm.uniforms.d.value.set(0, k / RH); r.setRenderTarget(a); r.render(qs, qc); }
      } finally { scene.overrideMaterial = null; scene.background = s.bg; scene.fog = s.fog; r.shadowMap.autoUpdate = s.sh; r.setClearColor(clear, s.a); r.autoClear = s.ac; r.setRenderTarget(s.rt); }
    },
  };
}
