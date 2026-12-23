// Emitting and printed bits of rail devices: reflector + LED + lens, laser aperture, warning plates.
import * as THREE from 'three';
import * as K from '../kit.js';
const flag = (m) => { m.userData.decal = true; return m; }; // decals cast no shadow and are ignored by the hand solver
const mark = (m) => { m.userData.mark = m.material; return flag(m); }; // printed: may be baked with the other markings of its part
const glowTex = (() => { let t; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, '#fff'], [0.3, '#f4f4f4'], [0.55, '#8a8a8a'], [0.8, '#3a3a3a'], [0.97, '#161616'], [1, '#000']].forEach((s) => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return (t = new THREE.CanvasTexture(c)); }; })();
const disc = (r, z, mat, x, y, seg = 40) => { const g = new THREE.CircleGeometry(r, seg); g.rotateY(Math.PI); const m = flag(new THREE.Mesh(g, mat)); m.userData.at = [x, y, z]; return m; };

/** parabolic reflector with an LED behind coated glass, looking along -Z. z: the glass. Returns set(0..1). ir: dark filter instead of clear glass */
export function lamp(p, M, { r, z, depth, x = 0, y = 0, ir = false }) {
  if (!ir) {
    const n = 14, prof = []; for (let i = 0; i <= n; i++) { const t = i / n, q = 0.0024 + (r - 0.0004 - 0.0024) * Math.sqrt(t); prof.push([z + 0.0012 + depth * (1 - t), q]); }
    prof.push([z + 0.0012, r + 0.0002], [z + 0.0012 + depth + 0.0008, r + 0.0002], [z + 0.0012 + depth + 0.0008, 0.0024], prof[0]); p.add(K.lathe(prof, { seg: 48, p: [x, y, 0], crease: 60 }), M.chrome);
    p.add(K.cyl(0.0030, z + depth + 0.0008, z + depth + 0.0016, { p: [x, y, 0], ch: 0, seg: 20 }), M.chrome);
  } else p.add(K.cyl(r, z + 0.0008, z + 0.0014, { p: [x, y, 0], ch: 0 }), M.bore);
  p.add(K.tube(r + 0.0003, r - 0.0009, z - 0.0006, z + 0.0004, { p: [x, y, 0], ch: 0.0002 }), M.rubber); // lens gasket
  const die = new THREE.MeshStandardMaterial({ color: '#d8b640', roughness: 0.6, emissive: '#fff1d6', emissiveIntensity: 0 }), glass = new THREE.MeshPhysicalMaterial(ir ? { color: '#160a18', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.88, specularColor: '#c8a8ff', specularIntensity: 1 } : { color: '#8fa4b8', roughness: 0.03, transparent: true, opacity: 0.16, specularIntensity: 1, depthWrite: false });
  const glow = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  if (!ir) { const d = new THREE.PlaneGeometry(0.0026, 0.0026); d.rotateY(Math.PI); p.mesh(flag(new THREE.Mesh(d, die)), { p: [x, y, z + depth + 0.0006] }); }
  const G = disc(r - 0.0006, z, glass, x, y), O = disc(r - 0.0004, z, glow, x, y); G.renderOrder = 3; O.renderOrder = 4; O.visible = false; p.mesh(G, { p: [x, y, z] }); p.mesh(O, { p: [x, y, z - 0.0002] });
  return (k) => { die.emissiveIntensity = 60 * k; O.visible = k > 0.002; glow.color.setRGB(26 * k, 25 * k, 23 * k); };
}
/** laser diode behind its window: a pin-prick that flares when live */
export function emitter(p, { x, y, z, r }) {
  const m = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), w = new THREE.MeshPhysicalMaterial({ color: '#0d2214', roughness: 0.05, transparent: true, opacity: 0.75 });
  p.mesh(disc(r, z, w, x, y, 24), { p: [x, y, z] }); const g = disc(r * 0.8, z, m, x, y, 24); g.visible = false; g.renderOrder = 4; p.mesh(g, { p: [x, y, z - 0.0001] }); return (k) => { g.visible = k > 0.002; m.color.setRGB(0.6 * k, 14 * k, 1.6 * k); };
}

const cache = {}, draw = {
  laser(x, W, H) { x.fillStyle = '#c9a227'; x.fillRect(0, 0, W, H); x.fillStyle = '#16140f'; x.fillRect(0, 0, W, H * 0.3); x.strokeStyle = '#16140f'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6); x.fillStyle = '#d8b13a'; font(x, 46); x.fillText('CAUTION', W * 0.52, H * 0.17); x.fillStyle = '#16140f'; font(x, 30); ['LASER RADIATION', 'DO NOT STARE INTO BEAM', '520 nm  <5 mW  CLASS IIIa'].forEach((t, i) => x.fillText(t, W * 0.58, H * (0.42 + i * 0.2)));
    x.beginPath(); x.moveTo(W * 0.11, H * 0.4); x.lineTo(W * 0.19, H * 0.86); x.lineTo(W * 0.03, H * 0.86); x.closePath(); x.fill(); },
  peq(x, W, H) { x.strokeStyle = '#b9b5a6'; x.lineWidth = 3; x.strokeRect(4, 4, W - 8, H - 8); x.fillStyle = '#c4c0b0'; font(x, 58); x.fillText('AN/PEQ-15', W * 0.36, H * 0.24); font(x, 28); ['TARGET POINTER ILLUMINATOR', 'NSN 5855-01-534-5931', 'SER NO. 214 8076'].forEach((t, i) => x.fillText(t, W * 0.36, H * (0.48 + i * 0.18))); x.fillStyle = '#c9a227'; x.fillRect(W * 0.72, H * 0.12, W * 0.24, H * 0.76); x.fillStyle = '#16140f'; font(x, 30); x.fillText('AVOID', W * 0.84, H * 0.3); x.fillText('EYE', W * 0.84, H * 0.5); x.fillText('EXPOSURE', W * 0.84, H * 0.7); },
};
const font = (x, px) => { x.font = `700 ${px}px "Sofia Sans Extra Condensed", "Arial Narrow", sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; };
const paper = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.55, metalness: 0, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
const tex = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; fn(c.getContext('2d'), W, H); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
/** printed sticker w x h metres facing +Z */
export function plate(kind, w, h) { const H = 200; return mark(new THREE.Mesh(new THREE.PlaneGeometry(w, h), (cache[kind] ??= paper(tex(Math.round(H * w / h), H, draw[kind]))))); }
/** index marks round a knob: [[text, degrees clockwise from forward], ...] */
export function label(list, r) {
  const m = (cache[list.map((l) => l[0]).join()] ??= paper(tex(512, 512, (x) => { x.fillStyle = '#c4c0b0'; font(x, 46); for (const [t, a] of list) { const q = a * Math.PI / 180; x.fillText(t, 256 + Math.sin(q) * 215, 256 - Math.cos(q) * 215); x.save(); x.translate(256, 256); x.rotate(q); x.fillRect(-3, -180, 6, 18); x.restore(); } }))); return mark(new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), m));
}
