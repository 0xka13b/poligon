// Pop-up "Ivan" silhouettes: vacuum-formed plastic shells on electric lifters, hidden behind earth and sandbag berms at 50-300 m.
// Target API for drills: up(), down(), isDown, auto (free mode on/off), distance, form 'E'|'F'.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng, clamp, smooth, lerp, fbm2 } from '../core/math.js';
import { worldMat } from '../world/textures.js';
import { Batch, Sandbags, createFlakes, mat4, impulse } from './steel-kit.js';

const V = THREE.Vector3, E_TOP = 1.02, CUT = 0.36; // F-type is the E-type cut above the belt
// [distance, x, form]
export const POPUPS = [[50, -12, 'F'], [50, -1.2, 'E'], [50, 12, 'E'], [75, -12.5, 'E'], [75, 9, 'F'], [100, -14, 'E'], [100, -5.9, 'F'], [100, 14.5, 'E'], [150, -16, 'E'], [150, 13.2, 'E'], [200, -15, 'E'], [200, -1, 'E'], [200, 15, 'F'], [250, -8, 'E'], [250, 9, 'E'], [300, -14, 'E'], [300, 3, 'E'], [300, 16, 'E']];

/** half width of the soldier outline at height y (m above the belt line of the E shape) */
const PROFILE = [[0, 0.218], [0.05, 0.218], [0.2, 0.212], [0.34, 0.232], [0.5, 0.25], [0.6, 0.25], [0.64, 0.241], [0.665, 0.222], [0.683, 0.19], [0.698, 0.145], [0.71, 0.105], [0.722, 0.086], [0.738, 0.081], [0.76, 0.086], [0.8, 0.097], [0.845, 0.1], [0.853, 0.128], [0.862, 0.14], [0.874, 0.139]];
function halfWidth(y) { if (y > 0.874) return Math.max(0.004, 0.139 * (1 - clamp((y - 0.874) / (E_TOP - 0.874)) ** 2.3) ** (1 / 2.3)); for (let i = 1; i < PROFILE.length; i++) if (y <= PROFILE[i][0]) { const [a, p] = PROFILE[i - 1], [b, q] = PROFILE[i]; return lerp(p, q, (y - a) / (b - a)); } return 0.004; }
const box = (x, y, cx, cy, hx, hy, rot, soft) => { const c = Math.cos(rot), s = Math.sin(rot), u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c; return smooth(clamp((hx - Math.abs(u)) / soft)) * smooth(clamp((hy - Math.abs(v)) / soft)); };
const cap = (x, y, ax, ay, bx, by, r) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)), d = Math.hypot(x - ax - dx * t, y - ay - dy * t) / r; return d < 1 ? Math.sqrt(1 - d * d) : 0; };
/** moulded relief in metres towards the shooter */
function relief(x, y) {
  const w = halfWidth(y), e = w - Math.abs(x), ax = Math.abs(x); if (e < 0.012) return 0; const rim = smooth((e - 0.012) / 0.016); let z;
  if (y > 0.852) { const q = Math.hypot(x / 0.148, (y - 0.872) / 0.158); z = 0.022 + 0.088 * Math.sqrt(Math.max(0, 1 - q * q)) + 0.008 * smooth(clamp((0.872 - y) / 0.01)); }
  else if (y > 0.725) { z = 0.018 + 0.062 * Math.sqrt(Math.max(0, 1 - (x / 0.1) ** 2)); z += 0.018 * cap(x, y, 0, 0.815, 0, 0.79, 0.014) - 0.012 * (cap(x, y, -0.034, 0.822, -0.034, 0.822, 0.022) + cap(x, y, 0.034, 0.822, 0.034, 0.822, 0.022)) + 0.005 * box(x, y, 0, 0.768, 0.026, 0.006, 0, 0.005) + 0.006 * smooth(clamp((0.008 - Math.abs(ax - 0.078)) / 0.005)); z *= 1 - 0.55 * smooth((0.755 - y) / 0.03); }
  else { const q = x / 0.255; z = 0.026 + 0.042 * Math.sqrt(Math.max(0, 1 - q * q)) * smooth((0.735 - y) / 0.09);
    z += 0.008 * smooth(clamp((0.011 - Math.abs(ax - 0.026 - (0.7 - y) * 0.35)) / 0.007)) * (y > 0.6 ? 1 : 0);                       // collar
    z += 0.016 * (cap(x, y, -0.196, 0.6, -0.186, 0.4, 0.046) + cap(x, y, 0.196, 0.6, 0.19, 0.4, 0.046));                                 // sleeves
    for (const px of [-0.082, 0.082]) z += 0.013 * box(x, y, px, 0.3, 0.05, 0.062, 0, 0.012) + 0.005 * box(x, y, px, 0.335, 0.053, 0.022, 0, 0.007); // pouches with flaps
    z += 0.007 * box(x, y, 0, 0.212, 0.215, 0.018, 0, 0.006) + 0.006 * box(x, y, 0, 0.212, 0.026, 0.024, 0, 0.005);                   // belt, buckle
    const A = 0.52, gx = 0.0, gy = 0.455, rifle = Math.max(0.034 * box(x, y, gx, gy, 0.17, 0.02, A, 0.01), 0.03 * box(x, y, gx - 0.115, gy - 0.075, 0.055, 0.028, A, 0.01), 0.026 * box(x, y, gx + 0.018, gy - 0.052, 0.017, 0.055, A - 0.25, 0.009), 0.022 * cap(x, y, gx + 0.12, gy + 0.07, gx + 0.2, gy + 0.115, 0.012)); // rifle across the chest
    const arms = 0.034 * Math.max(cap(x, y, -0.186, 0.4, -0.045, 0.405, 0.036), cap(x, y, 0.19, 0.4, 0.085, 0.49, 0.036)), hands = 0.044 * Math.max(cap(x, y, -0.045, 0.407, -0.03, 0.418, 0.032), cap(x, y, 0.086, 0.487, 0.098, 0.505, 0.032)); z = Math.max(z + rifle, z + arms, z + hands);
    if (y < 0.165) z = lerp(0.026, z, smooth((y - 0.13) / 0.03)) + 0.011 * smooth(clamp((0.009 - Math.abs(((x + 0.5) % 0.05) - 0.025)) / 0.006)) * box(x, y, 0, 0.078, 0.19, 0.052, 0, 0.008); // stiffening ribs of the clamp skirt
  }
  return z * rim;
}
function shellGeometry(form, lod) {
  const y0 = form === 'F' ? CUT : 0, R = lod ? 46 : 104, C = lod ? 22 : 52, ys = []; const Rh = Math.round(R * 0.22); for (let j = 0; j <= R - Rh; j++) ys.push(y0 + (0.874 - y0) * (j / (R - Rh))); for (let j = 1; j <= Rh; j++) ys.push(0.874 + (E_TOP - 0.874) * Math.sin(j / Rh * Math.PI / 2)); const pos = [], uv = [], idx = [], H = E_TOP - y0, row = C + 3;
  for (const y of ys) { const w = halfWidth(y); for (let i = -1; i <= C + 1; i++) { const k = clamp(i / C) * 2 - 1, x = k * w, skirt = i < 0 || i > C; pos.push(skirt ? x * 1.004 : x, y - y0, skirt ? -0.022 : relief(x, y)); uv.push(x / 0.52 + 0.5, (y - y0) / H); } }
  for (let j = 0; j < R; j++) for (let i = 0; i < row - 1; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** colour base with cavity shading, plus height map for the fine relief */
function bakeSkin(form, w, h) {
  const y0 = form === 'F' ? CUT : 0, H = E_TOP - y0, z = new Float32Array(w * h), base = document.createElement('canvas'), bump = document.createElement('canvas'); base.width = bump.width = w; base.height = bump.height = h;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) z[j * w + i] = relief((i / w - 0.5) * 0.52, y0 + (1 - j / h) * H);
  const a = base.getContext('2d'), b = bump.getContext('2d'), A = a.createImageData(w, h), B = b.createImageData(w, h), rd = Math.round(w * 0.022);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i, q = k * 4; let m = 0; for (const [dx, dy] of [[rd, 0], [-rd, 0], [0, rd], [0, -rd], [rd >> 1, rd >> 1], [-rd >> 1, rd >> 1], [rd >> 1, -rd >> 1], [-rd >> 1, -rd >> 1]]) m += z[clamp(j + dy, 0, h - 1) * w + clamp(i + dx, 0, w - 1)]; const cv = clamp((z[k] - m / 8) * 55, -0.55, 0.4), n = fbm2(i / w * 9, j / h * 17, 3, 4) * 0.16 + (Math.random() - 0.5) * 0.05, y = 1 - j / h, v = 1 + cv * (cv < 0 ? 0.95 : 0.75) + n - 0.18 * (1 - y) ** 3;
    A.data[q] = clamp(70 * v, 0, 255); A.data[q + 1] = clamp(75 * v, 0, 255); A.data[q + 2] = clamp(53 * v, 0, 255); A.data[q + 3] = 255; const g = clamp(z[k] / 0.13) * 215 + Math.random() * 6; B.data[q] = B.data[q + 1] = B.data[q + 2] = g; B.data[q + 3] = 255; }
  a.putImageData(A, 0, 0); b.putImageData(B, 0, 0); const t = new THREE.CanvasTexture(bump); t.anisotropy = 4; return { base, bump: t, w, h, H, y0 };
}

export async function buildPopups(ctx, T) {
  const W = ctx.world, gy = W.groundHeight, root = new THREE.Group(); root.name = 'popups'; W.root.add(root); const r = rng(77);
  const mech = new Batch(rng(3)), bags = new Sandbags(63), flakes = T.flakes ?? createFlakes(ctx, T, root), berms = [], arms = [], targets = [];
  const skins = {}, geos = {}, skin = (f, s) => (skins[f + s] ??= bakeSkin(f, s, Math.round(s * (E_TOP - (f === 'F' ? CUT : 0)) / 0.52))), geo = (f, lod) => (geos[f + lod] ??= shellGeometry(f, lod));
  const armGeo = (() => { const b = new Batch(); b.box('x', [0.05, 0.3, 0.02], [-0.1, 0.13, -0.035]).box('x', [0.05, 0.3, 0.02], [0.1, 0.13, -0.035]).box('x', [0.34, 0.05, 0.012], [0, 0.24, -0.02]).box('x', [0.34, 0.05, 0.012], [0, 0.17, -0.02]); for (const x of [-0.14, 0.14]) b.bolt([x, 0.24, 0.03]).bolt([x, 0.17, 0.03]); b.bar('x', [-0.24, 0, -0.03], [0.24, 0, -0.03], 0.035, true); return mergeGeometries([...b.sets.values()].flat()); })();

  POPUPS.forEach(([D, X, form], i) => {
    const Z = -D, g0 = gy(X, Z), py = g0 + 0.24, seed = 500 + i, q = rng(seed), lod = D > 120 ? 1 : 0, S = skin(form, D <= 100 ? 384 : 192), front = Z + 0.95;
    // berm: earth hump in front of the lifter, sandbags on its crest and shoulders
    const bw = 1.55, bd = 0.95, g = new THREE.PlaneGeometry(bw * 2, bd * 2, 26, 18); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), wx = X + x, wz = front + z, e = Math.hypot(x / bw, z / bd), m = 0.46 * smooth(clamp((1 - e) * 1.75)); p.setXYZ(k, wx, gy(wx, wz) + m * (1 + 0.35 * fbm2(wx * 2.3, wz * 2.3, 3, 8)) + 0.05 * fbm2(wx * 7, wz * 7, 2, 3) * smooth((1 - e) * 4) - 0.07 * smooth((e - 0.82) * 5), wz); }
    g.computeVertexNormals(); const bu = g.attributes.uv; for (let k = 0; k < p.count; k++) bu.setXY(k, p.getX(k), p.getZ(k) + p.getY(k) * 0.7); berms.push(g);
    const crest = g0 + 0.41, n = q.int(3, 4); for (let k = 0; k < n; k++) bags.put(X + (k - (n - 1) / 2) * 0.51 + q.range(-0.03, 0.03), crest - Math.abs(k - (n - 1) / 2) * 0.05, front - 0.08, q.range(-0.1, 0.1), 0, (k - (n - 1) / 2) * -0.07); if (q() < 0.6) bags.put(X + q.range(-0.35, 0.35), crest + 0.1, front - 0.1, q.range(-0.2, 0.2)); if (q() < 0.7) bags.put(X + q.pick([-1, 1]) * 1.15, gy(X + 1.1, front) + 0.12, front + 0.25, q.range(0.5, 1.2), 0.15); bags.put(X - 0.95, gy(X, Z), Z + 0.1, 1.45).put(X + 0.95, gy(X, Z), Z + 0.1, 1.6);
    // lifter: armoured box, motor, shaft cheeks, battery, cable
    mech.at(X, g0, Z).box('metalPainted', [0.62, 0.17, 0.34], [0, 0.075, -0.06]).box('metalPainted', [0.66, 0.012, 0.38], [0, 0.166, -0.06]).box('metalPainted', [0.022, 0.16, 0.12], [-0.27, 0.23, -0.03]).box('metalPainted', [0.022, 0.16, 0.12], [0.27, 0.23, -0.03]).add('metalBare', new THREE.CylinderGeometry(0.045, 0.045, 0.16, 18), mat4([0.37, 0.24, -0.03], [0, 0, Math.PI / 2])).box('rubber', [0.2, 0.17, 0.17], [-0.52, 0.08, -0.12]).bar('rubber', [-0.42, 0.12, -0.1], [-0.3, 0.1, -0.06], 0.014, true).weldBox([-0.27, 0.174, -0.03], 0.024, 0.12).weldBox([0.27, 0.174, -0.03], 0.024, 0.12); for (const x of [-0.24, 0.24]) mech.bolt([x, 0.176, 0.09], [0, 0, 0]);

    const c = document.createElement('canvas'); c.width = S.w; c.height = S.h; const x = c.getContext('2d'), map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const mt = new THREE.MeshStandardMaterial({ map, bumpMap: S.bump, bumpScale: 2.2, roughness: 0.62, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo(form, lod), mt), piv = new THREE.Group(); piv.position.set(X, py, Z); piv.add(mesh); mesh.position.set(0, form === 'F' ? 0.13 : 0.06, 0); mesh.castShadow = mesh.receiveShadow = true; root.add(piv);
    const t = { id: `popup-${D}-${'abc'[POPUPS.filter((v, k) => v[0] === D && k < i).length]}`, kind: 'popup', form, distance: D, position: new V(X, py + 0.6, Z), active: false, isDown: true, auto: true, hits: 0, mesh, label: `${form === 'E' ? 'Ростовая' : 'Грудная'} ${D} м`, a: Math.PI / 2, w: 0, state: 'down', timer: 0, f: 0, fv: 0, y: 0, yv: 0, piv, i };
    const paint = () => { t.hits = 0; x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.drawImage(S.base, 0, 0); const s = rng(seed); x.fillStyle = `rgba(${s.pick(['120,122,84', '58,70,44', '96,92,66'])},${s.range(0.08, 0.26)})`; x.fillRect(0, 0, S.w, S.h); const m = x.createLinearGradient(0, S.h * 0.5, 0, S.h); m.addColorStop(0, 'rgba(96,78,54,0)'); m.addColorStop(1, 'rgba(96,78,54,0.5)'); x.fillStyle = m; x.fillRect(0, 0, S.w, S.h); for (let k = 0; k < 120; k++) { x.fillStyle = `rgba(104,84,58,${s.range(0.2, 0.6)})`; const e = s.range(0.3, 2.4) * S.w / 384; x.beginPath(); x.ellipse(s() * S.w, S.h - s() ** 2 * S.h, e, e * 1.4, 0, 0, 7); x.fill(); } for (let k = 0; k < 16; k++) { x.strokeStyle = `rgba(168,170,140,${s.range(0.12, 0.4)})`; x.lineWidth = s.range(0.4, 1.3); const a = s() * S.w, b = s() * S.h; x.beginPath(); x.moveTo(a, b); x.lineTo(a + s.range(-30, 30), b + s.range(-20, 20)); x.stroke(); }
      for (let k = 0; k < s.int(1, 5); k++) { const a = S.w * s.range(0.3, 0.7), b = S.h * s.range(0.3, 0.8), e = S.w * 0.017; x.fillStyle = 'rgba(38,40,30,0.95)'; x.fillRect(a - e, b - e * 0.8, e * 2, e * 1.6); } map.needsUpdate = true; }; // tape patches over old holes
    paint();
    const hole = (lx, ly, rad) => { const k = S.w / 0.52, a = S.w / 2 + lx * k, b = S.h - ly / S.H * S.h, R = Math.max(rad * k, 1.25), rn = Math.random; x.globalCompositeOperation = 'source-atop'; const h = x.createRadialGradient(a, b, R * 0.8, a, b, R * 3.2); h.addColorStop(0, 'rgba(196,200,172,0.9)'); h.addColorStop(0.35, 'rgba(160,166,130,0.45)'); h.addColorStop(1, 'rgba(150,156,120,0)'); x.fillStyle = h; x.beginPath(); x.arc(a, b, R * 3.2, 0, 7); x.fill();
      x.strokeStyle = 'rgba(206,210,184,0.75)'; x.lineWidth = Math.max(0.5, R * 0.16); for (let j = 0; j < 5; j++) { const d = rn() * 6.283, L = R * (1.6 + rn() * 2.4); x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(d + 0.2) * L * 0.6, b + Math.sin(d + 0.2) * L * 0.6); x.lineTo(a + Math.cos(d) * L, b + Math.sin(d) * L); x.stroke(); }
      x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; x.beginPath(); for (let j = 0; j < 11; j++) { const d = j / 11 * 6.283, e = R * (0.85 + rn() * 0.35); x[j ? 'lineTo' : 'moveTo'](a + Math.cos(d) * e, b + Math.sin(d) * e); } x.fill(); x.globalCompositeOperation = 'source-over'; map.needsUpdate = true; };
    const lp = new V();
    t.up = () => { if (t.state === 'up' || t.state === 'rise') return; t.state = 'rise'; t.isDown = false; t.active = true; ctx.bus.emit('target:servo', { target: t, up: true, pos: t.position }); };
    t.down = () => { if (t.isDown) return; t.state = 'fall'; t.w = Math.max(t.w, 0); t.isDown = true; t.active = false; ctx.bus.emit('target:servo', { target: t, up: false, pos: t.position }); };
    t.reset = () => { paint(); if (t.auto) { t.timer = 0.6 + Math.random() * 3; if (!t.isDown) t.timer += 6; } };
    t.onHit = (hit) => {
      mesh.updateWorldMatrix(true, false); mesh.worldToLocal(lp.copy(hit.point)); const m = hit.stats?.ammo?.mass ?? 0.004, e = 0.5 * m * (hit.velocity || 400) ** 2, was = t.isDown, y = lp.y + S.y0, ax = Math.abs(lp.x); hole(lp.x, lp.y, clamp(0.0011 * Math.cbrt(m * 1e6 / 4), 0.0012, 0.009) * 2.4 ** 0.5); t.hits++; flakes.burst(hit, '#8b906c', Math.round(clamp(e / 260, 2, 9)), 0.8);
      const J = impulse(hit) * 0.5; t.fv += J * 0.9 * (0.4 + lp.y); t.yv -= J * lp.x * 14; const z = y > 0.735 ? ['head', 10] : y > 0.36 && y < 0.67 && ax < 0.15 ? ['chest', 5] : ['body', 3]; if (e < 25 && !was) { T.report(t, hit, { zone: z[0], points: 0 }); return; }
      if (!was) { t.down(); t.w = 1.2 + J * 0.35; if (t.auto) t.timer = 3 + Math.random() * 2; } T.report(t, hit, { zone: z[0], points: was ? 0 : z[1], kill: !was });
    };
    mesh.userData.ownHoles = true; W.addShootable(mesh, { surface: 'plastic', thickness: 0.004, target: t }); T.add(t); targets.push(t); t.timer = i % 5 < 2 ? 0.4 + r() * 1.5 : 4 + r() * 14;
    if (D < 130) W.addCollider({ center: [X, g0 + 0.25, front - 0.5], half: [0.95, 0.3, 0.95] });
  });

  const bm = new THREE.Mesh(mergeGeometries(berms), worldMat('dirt')); bm.castShadow = bm.receiveShadow = true; bm.name = 'popup-berms'; root.add(bm); W.addShootable(bm, { surface: 'dirt' });
  mech.build(ctx, root); bags.build(ctx, root); const im = new THREE.InstancedMesh(armGeo, worldMat('metalPainted'), targets.length); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; root.add(im);
  const DOWN = Math.PI / 2 + 0.04, place = (t) => { t.piv.rotation.x = -t.a; t.piv.updateMatrixWorld(true); im.setMatrixAt(t.i, t.piv.matrixWorld); im.instanceMatrix.needsUpdate = true; t.mesh.rotation.set(-t.f, t.y, 0); t.mesh.updateMatrixWorld(true); t.mesh.localToWorld(t.position.set(0, t.form === 'E' ? 0.55 : 0.35, 0)); };
  for (const t of targets) { t.a = DOWN; place(t); }
  T.popups = { targets, auto(on) { for (const t of targets) { t.auto = on; if (on) t.timer = Math.random() * 6; } }, allDown() { for (const t of targets) t.down(); }, allUp() { for (const t of targets) t.up(); } };
  T.onUpdate((dt) => {
    if (!dt) return;
    for (const t of targets) {
      if (t.auto) { t.timer -= dt; if (t.timer <= 0) { if (t.isDown) { t.up(); t.timer = 7 + Math.random() * 11; } else { t.down(); t.timer = 7 + Math.random() * 16; } } }
      const flex = Math.abs(t.fv) + Math.abs(t.f) * 20 + Math.abs(t.yv) + Math.abs(t.y) * 20 > 0.004; if ((t.state === 'up' || t.state === 'down') && !flex) continue;
      const n = Math.min(24, Math.max(1, Math.ceil(dt * 240))), h = dt / n;
      for (let k = 0; k < n; k++) {
        if (t.state === 'rise') { const want = -clamp(t.a * 9 + 0.12, 0, 3.1); t.w += (want - t.w) * Math.min(1, 14 * h); t.a += t.w * h; if (t.a <= 0) { t.a = 0; t.fv -= 1.6; t.w = 0; t.state = 'up'; } }        // servo ramps up, brakes, shell whips against the stop
        else if (t.state === 'fall') { t.w += (13 * Math.sin(t.a) + 5 - 0.8 * t.w) * h; t.a += t.w * h; if (t.a >= DOWN) { t.a = DOWN; t.fv += t.w * 0.25; t.w *= -0.26; if (Math.abs(t.w) < 0.35) { t.w = 0; t.state = 'down'; } } }
        t.fv += (-820 * t.f - 7.5 * t.fv) * h; t.f = clamp(t.f + t.fv * h, -0.22, 0.22); t.yv += (-1100 * t.y - 9 * t.yv) * h; t.y = clamp(t.y + t.yv * h, -0.2, 0.2);
      }
      place(t);
    }
  });
}
