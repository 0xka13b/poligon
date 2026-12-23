// Paper and cardboard targets on frames, plus the moving target carriage.
// target: { canvas, sizeM:[w,h], group:{shots, extremeSpreadMm, moa, centre:{x,y} mm, points}, hits:[{x,y,r,zone,points}] mm (x right, y up), name, mesh }
import * as THREE from 'three';
import { LAYOUT } from '../world/layout.js';
import { CALIBERS } from '../data/calibers.js';
import { rng, clamp, smooth, Spring } from '../core/math.js';
import { Statics, sandbagGeo, boxUV, chamferBox } from './paper-statics.js';
import { PRINTS, punch, pokerHand } from './paper-prints.js';
import { worldMat } from '../world/textures.js';

const PPM = 2; // canvas pixels per millimetre
const SHEET_V = `
uniform float uT, uWind, uHitT, uHitA, uRoll; uniform vec2 uHit, uSize;
vec3 sheet(vec3 p) {
  float sx = p.x / uSize.x * 2., sy = p.y / uSize.y * 2., free = (1. - pow(abs(sx), 3.)) * (.3 + .7 * sy * sy);
  float z = uWind * free * (sin(p.y * 8. + uT * 6.1) * .5 + sin(p.x * 7. - uT * 4.3 + p.y * 5.) * .35 + sin(uT * 11.7 + p.y * 17.) * .15 - .3);
  z += (1. - sx * sx) * .006 * sin(sy * 2.2 + .6);
  vec2 d = p.xy - uHit; float r = length(d); z -= uHitA * exp(-uHitT * 9.) * exp(-r * 6.) * cos(uHitT * 62. - r * 34.) * (1. - pow(abs(sx), 6.));
  p.z += z;
  if (uRoll < 1.) { float L = uRoll * uSize.y, s = uSize.y * .5 - p.y; if (s > L) { float R = .012 + .018 * (1. - uRoll), a = (s - L) / R; R *= 1. - .012 * a; p.y = uSize.y * .5 - L - sin(a) * R; p.z = R - cos(a) * R + .002; } }
  return p;
}`;
function sheetMaterial(map, u, back) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, bumpMap: crinkle(), bumpScale: back ? 0.6 : 1.6 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SHEET_V)
      .replace('#include <beginnormal_vertex>', `vec3 sP = sheet(position), sX = sheet(position + vec3(.004,0.,0.)) - sP, sY = sheet(position + vec3(0.,.004,0.)) - sP; vec3 objectNormal = normalize(cross(sX, sY));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = sP;');
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = mix(${back ? 'vec3(.36,.235,.115)' : 'vec3(.70,.66,.56)'}, diffuseColor.rgb, ${back ? '0.' : '.12'});`);
  }; m.customProgramCacheKey = () => 'sheet' + !!back; return m;
}
let _cr; function crinkle() { // height field of soft folds: each one is a local |distance to a line|
  if (_cr) return _cr; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), r = rng(12), F = [];
  for (let i = 0; i < 34; i++) { const a = r() * 3.1416; F.push([r(), r(), Math.cos(a), Math.sin(a), r.range(0.05, 0.22), r.range(-1, 1), r.range(2, 6)]); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let h = 0; for (const [cx, cy, nx, ny, w, k, e] of F) { const dx = x / n - cx, dy = y / n - cy, q = Math.abs(dx * nx + dy * ny), t = dx * ny - dy * nx; h += k * Math.exp(-q / w * 2.2) * Math.exp(-t * t * e * e); } const i = (y * n + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = clamp(128 + h * 46, 0, 255) + (r() - 0.5) * 1.2; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0); _cr = new THREE.CanvasTexture(c); return _cr;
}

export async function buildPaper(ctx, T) {
  await Promise.all(['700 20px "Sofia Sans Extra Condensed"', '500 20px "Sofia Sans Extra Condensed"'].map((f) => document.fonts.load(f, 'МишеньAZ09').catch(() => {})));
  const { world } = ctx, live = [], _v = new THREE.Vector3(), wind = new THREE.Vector3(), uT = { value: 0 }, uWind = { value: 0.004 };
  const depthOf = (u) => { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SHEET_V).replace('#include <begin_vertex>', 'vec3 transformed = sheet(position);'); }; d.customProgramCacheKey = () => 'sheetDepth'; return d; };

  /** parent: Object3D the sheet hangs on; the sheet centre is at `pos` in its space, facing +Z */
  function makeTarget(print, parent, pos, { id, kind = 'paper', distance, seed = 1 }) {
    const { w, h, stiff } = print, W = w / 1000, H = h / 1000, canvas = document.createElement('canvas'), c = canvas.getContext('2d'); canvas.width = w * PPM; canvas.height = h * PPM;
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
    const u = { uT, uWind: stiff ? { value: 0 } : uWind, uHitT: { value: 9 }, uHitA: { value: 0 }, uHit: { value: new THREE.Vector2() }, uRoll: { value: 1 }, uSize: { value: new THREE.Vector2(W, H) } };
    let geo; if (print.outline) { geo = new THREE.ShapeGeometry(new THREE.Shape(print.outline.map(([x, y]) => new THREE.Vector2(x / 1000, -y / 1000)))); const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5); } else geo = new THREE.PlaneGeometry(W, H, 12, 40);
    const mesh = new THREE.Mesh(geo, sheetMaterial(map, u, stiff)); mesh.position.copy(pos); mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depthOf(u); mesh.name = `paper:${id}`; parent.add(mesh);
    const rand = rng(seed * 131 + 7); let anim = -1, swapped = true, dirty = 0;
    const t = { id, kind, print, name: print.name, distance, position: new THREE.Vector3(), active: true, canvas, sizeM: [W, H], mesh, hits: [], group: null, rev: 0,
      clear() { t.hits.length = 0; t.score = 0; t.group = { shots: 0, extremeSpreadMm: 0, moa: 0, centre: { x: 0, y: 0 }, points: t.hits }; },
      paint() { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); c.setTransform(PPM, 0, 0, PPM, canvas.width / 2, canvas.height / 2); print.draw(c, rand);
        if (!stiff) { c.fillStyle = '#6b6a66'; for (const x of [-1, 1]) for (const y of [-0.47, 0, 0.47]) { c.save(); c.translate(x * (w / 2 - 9), y * h); c.rotate(rand() - 0.5); c.fillRect(-5, -0.5, 10, 1); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-5, 0.5, 10, 0.5); c.fillStyle = '#6b6a66'; c.restore(); } }
        map.needsUpdate = true; t.rev++; },
      onHit(hit) {
        if (anim >= 0) return; mesh.updateWorldMatrix(true, false); _v.copy(hit.point); mesh.worldToLocal(_v); const x = _v.x * 1000, y = _v.y * 1000, s = hit.stats, r = (CALIBERS[s?.caliber]?.dims.br ?? 0.0045) * 1000 * (s?.ammoId === 'buck' ? 0.452 : s?.ammoId === 'bird' ? 0.15 : 1);
        punch(c, x, -y, r, stiff, rand); map.needsUpdate = true; t.rev++; u.uHit.value.set(_v.x, _v.y); u.uHitT.value = 0; u.uHitA.value = stiff ? 0 : clamp(0.004 + (hit.energy ?? 500) * 6e-6 / (s?.ammo?.pellets ?? 1), 0.004, 0.016); dirty = 1; t.sway?.impulse(clamp(r * 0.012, 0, 0.12));
        const [zone, points, code] = print.score(x, -y, r), H2 = { x, y, r, zone, points }, g = t.group; let es = g.extremeSpreadMm; for (const o of t.hits) es = Math.max(es, Math.hypot(o.x - x, o.y - y)); if (t.hits.length < 600) t.hits.push(H2);
        g.shots++; g.extremeSpreadMm = es; const d = hit.travel || t.distance; g.moa = es / (d * 0.290888); g.centre.x += (x - g.centre.x) / g.shots; g.centre.y += (y - g.centre.y) / g.shots; t.score += points; t.last = H2; T.lastPaper = t; T.report(t, hit, { zone, points, kill: false });
        if (print.cards) { const hand = (t.hand ??= []); if (code && !hand.includes(code)) hand.push(code); if (hand.length === 5) { ctx.bus.emit('toast', { text: `Покер: ${pokerHand(hand)}`, kind: 'info' }); hand.length = 0; } }
      },
      reset() { if (!t.hits.length || anim >= 0) return; anim = 0; swapped = false; },
      update(dt) {
        if (dirty) { u.uHitT.value += dt; if (u.uHitT.value > 1) dirty = 0; } if (anim < 0) return; anim += dt / 0.95;
        if (!swapped && anim >= 0.42) { swapped = true; t.clear(); t.hand = null; t.paint(); }
        if (stiff) { const a = clamp(anim / 0.42), b = clamp((anim - 0.46) / 0.54); if (!swapped) { mesh.position.y = pos.y - a * a * 1.1; mesh.rotation.x = a * a * 1.2; mesh.position.z = pos.z + a * 0.25; } else { const e = 1 - (1 - b) ** 3; mesh.rotation.x = 0; mesh.position.set(pos.x, pos.y + (1 - e) * 0.5, pos.z + (1 - smooth(b)) * 0.05); } mesh.visible = !swapped || b > 0; }
        else u.uRoll.value = !swapped ? 1 - smooth(clamp(anim / 0.4)) * 0.97 : 0.03 + 0.97 * smooth(clamp((anim - 0.45) / 0.55));
        if (anim >= 1) { anim = -1; u.uRoll.value = 1; mesh.position.copy(pos); mesh.rotation.x = 0; mesh.visible = true; }
      } };
    t.clear(); t.paint(); mesh.updateWorldMatrix(true, false); mesh.getWorldPosition(t.position); mesh.userData.ownHoles = true; world.addShootable(mesh, { surface: 'paper', thickness: stiff ? 0.004 : 0.0003, target: t }); live.push(t); return T.add(t);
  }

  // --- frames: 1x2 uprights in welded steel bases, held down by sandbags
  const S = new Statics(ctx, 'paperFrames'), bag = [1, 2, 3, 4].map((s) => sandbagGeo(s)), plates = [], r = rng(77);
  const F = [['dots', -14.1, 7], ['cards', -7.5, 7], ['cardboard', -13.5, 10], ['rapid', -8.05, 10], ['chest', -12.75, 15], ['precision', -8.85, 15], ['precision', -12.3, 25], ['zero', -10.8, 25], ['chest', -9.3, 25]];
  const frame = new THREE.Matrix4(), WOOD = { surface: 'wood', thickness: 0.038 }, STEEL = { surface: 'steel', thickness: 0.006 };
  F.forEach(([key, x, dist], i) => {
    const print = PRINTS[key], z = -dist, W = print.w / 1000, H = print.h / 1000, yaw = Math.atan2(-10.8 - x, dist + 1) * 0.45 + r.range(-0.03, 0.03), gy = world.groundHeight(x, z), cy = 1.42 + (print.stiff ? 0.02 : 0), top = cy + H / 2 + 0.03, hw = print.stiff ? 0.17 : W / 2 - 0.009, o = { parent: frame };
    frame.makeRotationY(yaw).setPosition(x, gy, z);
    for (const s of [-1, 1]) {
      const lean = r.range(-0.012, 0.012); S.box('planks', 0.038, top + r.range(0.02, 0.1) - 0.02, 0.019, s * hw, top / 2 + 0.02, -0.0115, { ...o, ...WOOD, rx: lean * 0.3 });
      S.box('metalPainted', 0.05, 0.16, 0.034, s * hw, 0.1, -0.0115, { ...o, ...STEEL }); S.box('metalPainted', 0.05, 0.03, 0.62, s * hw, 0.017, 0, { ...o, ...STEEL }); S.cyl('metalBare', 0.005, 0.02, s * hw, 0.13, 0.014, { ...o, rx: Math.PI / 2, seg: 6 });
      for (const f of [-1, 1]) if (!(f > 0 && r() < 0.35)) S.add('sandbag', bag[r.int(0, 3)].clone(), s * hw + r.range(-0.02, 0.02), 0.028, f * r.range(0.2, 0.23), { ...o, uv: false, ry: r.range(-0.16, 0.16) + (r() < 0.5 ? Math.PI : 0), rz: r.range(-0.03, 0.03), surface: 'sandbag' });
    }
    S.box('metalPainted', hw * 2, 0.03, 0.03, 0, 0.032, 0, { ...o, ...STEEL }); const by = print.stiff ? [cy - 0.2, cy + 0.12] : [cy - H / 2 - 0.02, top]; for (const y of by) S.box('planks', hw * 2 + 0.07, 0.038, 0.019, 0, y, -0.031, { ...o, ...WOOD, rz: r.range(-0.012, 0.012) });
    S.box('planks', 0.19, 0.115, 0.012, 0, 0.115, 0.026, { ...o, rx: -0.12 }); plates.push({ m: frame.clone().multiply(new THREE.Matrix4().makeRotationX(-0.12).setPosition(0, 0.115, 0.0335)), d: dist });
    const g = new THREE.Group(); g.position.set(x, gy, z); g.rotation.y = yaw; world.root.add(g); makeTarget(print, g, new THREE.Vector3(0, cy, 0.0015), { id: `paper-${dist}-${i}`, distance: dist, seed: i + 1 });
    world.addCollider({ center: [x, gy + 0.9, z], half: [hw + 0.05, 0.9, 0.14], yaw });
  });

  // --- mover: carriage on a low steel rail behind a sleeper berm
  const M = LAYOUT.range.mover, x0 = M.x[0], x1 = M.x[1], railY = 0.52, z = M.z, gy = Math.max(world.groundHeight(x0, z), world.groundHeight(x1, z)), ry = gy + railY;
  S.box('metalPainted', x1 - x0, 0.014, 0.09, (x0 + x1) / 2, ry, z, STEEL); S.box('metalPainted', x1 - x0, 0.1, 0.012, (x0 + x1) / 2, ry - 0.055, z, STEEL); S.box('metalPainted', x1 - x0, 0.012, 0.09, (x0 + x1) / 2, ry - 0.11, z, STEEL);
  for (let i = 0; i <= 5; i++) { const x = x0 + 0.15 + i * (x1 - x0 - 0.3) / 5, g = world.groundHeight(x, z); S.box('rust', 0.07, ry - g - 0.1, 0.07, x, (ry + g - 0.11) / 2, z, STEEL); S.box('rust', 0.3, 0.012, 0.3, x, g + 0.008, z); }
  for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) S.box('planks', 2.14, 0.17, 0.2, x0 + 0.4 + i * 2.15 + (k ? 0.55 : 0) + r.range(-0.03, 0.03), world.groundHeight(x0 + i * 2.15, z + 0.6) + 0.085 + k * 0.172, z + 0.62 + r.range(-0.02, 0.02), { c: 0.012, ry: r.range(-0.01, 0.01), surface: 'wood', thickness: 0.2 });
  for (let i = 0; i < 22; i++) S.add('sandbag', bag[i % 4].clone(), x0 + 0.1 + i * 0.485, world.groundHeight(x0 + i * 0.48, z + 0.95) - 0.005 + (i % 7 === 3 ? 0.02 : 0), z + 0.93 + r.range(-0.04, 0.04), { uv: false, ry: r.range(-0.12, 0.12), surface: 'sandbag' });
  // drive end: motor housing, drum, tensioner
  S.box('metalPainted', 0.46, 0.42, 0.36, x1 + 0.42, gy + 0.32, z, { surface: 'metal', thickness: 0.003, c: 0.01 }); S.box('metalPainted', 0.5, 0.02, 0.4, x1 + 0.42, gy + 0.54, z); S.box('concrete', 0.7, 0.14, 0.6, x1 + 0.42, gy + 0.05, z, { surface: 'concrete' }); S.cyl('metalBare', 0.09, 0.05, x1 + 0.1, ry - 0.055, z + 0.07, { rx: Math.PI / 2, seg: 24 }); S.cyl('metalBare', 0.09, 0.05, x0 - 0.02, ry - 0.055, z + 0.07, { rx: Math.PI / 2, seg: 24 });
  for (const y of [0.034, -0.144]) S.bar('metalBare', 0.004, [x0 - 0.02, ry + y, z + 0.07], [x1 + 0.1, ry + y, z + 0.07], { seg: 5 });
  for (const x of [x0 + 0.06, x1 - 0.06]) S.box('rubber', 0.06, 0.09, 0.08, x, ry + 0.05, z, { c: 0.012 });
  S.build();
  const car = new THREE.Group(), post = new THREE.Group(), wheels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 18).rotateX(Math.PI / 2), worldMat('metalBare'), 4); car.position.set(x0 + 1, ry, z); car.add(post, wheels); world.root.add(car); post.position.y = 0.075;
  const add = (mat, g, x, y, zz, par, sh) => { const m = new THREE.Mesh(boxUV(g), worldMat(mat)); m.position.set(x, y, zz); m.castShadow = m.receiveShadow = true; par.add(m); if (sh) world.addShootable(m, sh); return m; };
  add('metalPainted', chamferBox(0.52, 0.012, 0.17), 0, 0.07, 0, car, STEEL); for (const s of [-1, 1]) add('metalPainted', chamferBox(0.5, 0.1, 0.008), 0, 0.03, s * 0.076, car, STEEL);
  for (const s of [-1, 1]) { add('metalBare', chamferBox(0.052, 0.14, 0.034), s * 0.17, 0.07, 0, post, STEEL); add('planks', chamferBox(0.038, 1.12, 0.019), s * 0.17, 0.58, 0, post, WOOD); } add('planks', chamferBox(0.42, 0.038, 0.019), 0, 0.62, -0.02, post, WOOD);
  const tgt = makeTarget(PRINTS.cardboard, post, new THREE.Vector3(0, 0.84, 0.0115), { id: 'mover', kind: 'mover', distance: -z, seed: 40 }), roll = new Spring(190, 5), pitch = new Spring(230, 6); tgt.sway = pitch;
  const mover = T.mover = { speed: 1.8, on: true, target: tgt, position: tgt.position, velocity: 0, toggle() { mover.on = !mover.on; }, setSpeed(v) { mover.speed = v; } };
  let goal = x1 - 0.75, vmax = 1.6, dwell = 0.5; const mt = new THREE.Matrix4(), WX = [[-0.18, -1], [0.18, -1], [-0.18, 1], [0.18, 1]]; let spin = 0;
  const pickGoal = () => { const lo = x0 + 0.45, hi = x1 - 0.45, x = car.position.x; goal = Math.random() < 0.22 ? lo + (hi - lo) * (0.25 + Math.random() * 0.5) : x < (lo + hi) / 2 ? hi : lo; vmax = 0.65 + Math.random() * 0.75; dwell = Math.random() < 0.3 ? 0.15 : 0.4 + Math.random() * 1.1; };
  function moveCar(dt) {
    const x = car.position.x, d = goal - x, A = 1.1 + mover.speed * 0.9, want = !mover.on || dwell > 0 ? 0 : Math.sign(d) * Math.min(vmax * mover.speed, Math.sqrt(2 * A * 0.8 * Math.abs(d)) + 0.02); if (dwell > 0) dwell -= dt;
    const dv = clamp(want - mover.velocity, -A * dt, A * dt); mover.velocity += dv; const nx = x + mover.velocity * dt; if (mover.on && dwell <= 0 && Math.abs(d) < 0.02) { mover.velocity = 0; pickGoal(); }
    roll.v += dv * 0.55; if (Math.abs(mover.velocity) > 0.05) roll.v += (Math.random() - 0.5) * 0.02; roll.update(dt); pitch.update(dt);
    if (mover.velocity === 0 && Math.abs(roll.v) + Math.abs(pitch.v) + Math.abs(pitch.x) < 1e-4) return;
    car.position.x = nx; post.rotation.set(-pitch.x, 0, roll.x); spin -= mover.velocity * dt / 0.045; WX.forEach(([wx, s], i) => { mt.makeRotationZ(spin); mt.setPosition(wx, 0.052, s * 0.025); wheels.setMatrixAt(i, mt); }); wheels.instanceMatrix.needsUpdate = true; car.updateMatrixWorld(true); tgt.mesh.getWorldPosition(tgt.position);
  } wheels.computeBoundingSphere(); wheels.boundingSphere.radius += 0.3; moveCar(0.016); for (let i = 0; i < 4; i++) { mt.setPosition(WX[i][0], 0.052, WX[i][1] * 0.025); wheels.setMatrixAt(i, mt); }

  // distance plaques: one atlas, one mesh
  { const D = [7, 10, 15, 25], c = document.createElement('canvas'); c.width = 256; c.height = 640; const g = c.getContext('2d'); D.forEach((d, i) => { g.fillStyle = '#c9c1a8'; g.fillRect(0, i * 160, 256, 160); g.strokeStyle = '#26241f'; g.lineWidth = 5; g.strokeRect(9, i * 160 + 9, 238, 142); g.fillStyle = '#26241f'; g.font = '700 128px "Sofia Sans Extra Condensed"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${d} м`, 128, i * 160 + 84); for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(110,92,62,${r() * 0.35})`; g.fillRect(r() * 256, i * 160 + r() * 160, r() * 7, r() * 4); } });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const pos = [], uv = [], nor = [], v = new THREE.Vector3(); for (const { m, d } of plates) { const i = D.indexOf(d); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * 0.088, b * 0.052, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.set(0, 0, 1).transformDirection(m); nor.push(v.x, v.y, v.z); uv.push((a + 1) / 2, 1 - (i + (1 - b) / 2) / 4); } }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const pm = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map, roughness: 0.8 })); pm.receiveShadow = true; world.root.add(pm); }

  const probe = new THREE.Vector3(-10, 1.4, -12);
  T.onUpdate((dt) => { dt = Math.max(0, dt); uT.value = ctx.time; const w = ctx.env?.windAt?.(probe, ctx.time); if (w) wind.copy(w); uWind.value = clamp(0.0012 + wind.length() * 0.0026, 0, 0.022); for (const t of live) t.update(dt); if (dt > 0) moveCar(dt); });
}
