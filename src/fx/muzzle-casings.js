/**
 * Spent cases, belt links, dumped live rounds and dropped magazines as rigid bodies. Three instanced meshes per kind:
 *   near  gun layer while the case is in front of the lens (the gun's own depth sorts it, the world's depth is tested in the shader)
 *   far   world layer once it has left the gun: rests on the ground, takes AO and shadows
 *   blur  sub-frame exposures of a fast case, blended: the streak a real shutter records
 */
import * as THREE from 'three';
import * as K from '../weapons/kit.js';
import { CALIBERS } from '../data/calibers.js';
import { gauss, clamp } from '../core/math.js';
import { createBody, createSolver } from './muzzle-rigid.js';
const CASES = 320, LINKS = 120, MAGS = 8, GHOST = 9, NEAR = 1.5;
const TINT = { brass: ['#e6bd72', 1, 0.27], steel: ['#8b8c78', 0.6, 0.38], shell: ['#8f1c16', 0, 0.38], nickel: ['#d2cdc0', 1, 0.24], soot: ['#17130f', 0.25, 0.7], copper: ['#d58a5c', 1, 0.26], link: ['#6d6a64', 0.75, 0.46], lead: ['#77787b', 0.7, 0.5] };

function paint(geo, tint, soot) {
  const n = geo.attributes.position.count, P = geo.attributes.position, c = new THREE.Color(tint[0]), s = new THREE.Color(TINT.soot[0]), m = new THREE.Color(), col = new Float32Array(n * 3), pbr = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const k = soot ? soot(P.getX(i), P.getY(i), P.getZ(i), geo.attributes.normal, i) : 0; m.copy(c).lerp(s, k); col[i * 3] = m.r; col[i * 3 + 1] = m.g; col[i * 3 + 2] = m.b; pbr[i * 2] = tint[1] + (TINT.soot[1] - tint[1]) * k; pbr[i * 2 + 1] = tint[2] + (TINT.soot[2] - tint[2]) * k; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aPbr', new THREE.BufferAttribute(pbr, 2)); return geo;
}
function join(list) { const names = ['position', 'normal', 'color', 'aPbr'], out = new THREE.BufferGeometry(); for (const k of names) { const size = list[0].attributes[k].itemSize, a = new Float32Array(list.reduce((s, g) => s + g.attributes[k].array.length, 0)); let o = 0; for (const g of list) { a.set(g.attributes[k].array, o); o += g.attributes[k].array.length; } out.setAttribute(k, new THREE.BufferAttribute(a, size)); } return out; }
const inward = (x, y, z, N, i) => (x * N.getX(i) + y * N.getY(i) < -1e-6 ? 1 : 0);

/** kind: caliber id (fired case), caliber + '*' (live round), 'link' */
function buildKind(kind) {
  if (kind === 'link') { // M27: two loops round one round, a tongue round the next
    const arc = (r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; }), ring = (z, w, a0, a1, x = 0) => K.xf(K.front([...arc(0.00555, a0, a1), ...arc(0.00478, a1, a0)], z - w / 2, z + w / 2, { bevel: 0 }), { p: [x, 0, 0] });
    const g = join([ring(0.008, 0.0046, -62, 242), ring(-0.008, 0.0046, -62, 242), ring(0, 0.0068, -62, 242, -0.0122), K.box(0.0030, 0.0009, 0.0205, { bevel: 0, p: [-0.0061, 0.0012, 0] })].map((q) => paint(q, TINT.link)));
    const p = []; for (const x of [0, -0.0122]) for (const z of [-0.0102, 0.0102]) p.push(x, 0, z, 0.0055); const m = 0.0022;
    return { geo: g, len: 0.02, shape: { mass: m, inertia: [m * 7e-5, m * 1.0e-4, m * 7e-5], pts: new Float32Array(p), bounce: 0.7, reach: 0.02 } };
  }
  const live = kind.endsWith('*'), cal = live ? kind.slice(0, -1) : kind, C = CALIBERS[cal], d = C.dims, r = K.cartridge(cal, { fired: !live }), T = TINT[C.brass], neck = d.shoulder ?? d.cl, com = d.cl * 0.46, list = [];
  const soot = (x, y, z, N, i) => live ? 0 : Math.max(inward(x, y, z, N, i) * clamp(0.55 + (-z) / d.cl * 0.5), clamp((-z - neck) / Math.max(d.cl - neck, 0.004)) * 0.35);
  if (cal === '12ga') { list.push(paint(r.case, TINT.brass)); list.push(paint(r.hull, T, (x, y, z, N, i) => live ? 0 : Math.max(inward(x, y, z, N, i) * 0.85, clamp((-z - d.cl + 0.006) / 0.006) * 0.4))); } else list.push(paint(r.case, T, soot));
  list.push(paint(r.primer, cal === '556' || cal === '12ga' || C.brass === 'steel' ? TINT.copper : TINT.nickel)); if (live && r.bullet) list.push(paint(r.bullet, cal === '357' ? TINT.lead : TINT.copper));
  const geo = join(list); geo.translate(0, 0, com); const L = d.cl, R = d.cr, r2 = d.sr, m = { '556': 0.0061, '545': 0.0057, '762n': 0.0117, '338': 0.022, '9mm': 0.0040, '45': 0.0056, '357': 0.0049, '12ga': 0.0068 }[cal] * (live ? 2 : 1), tip = live ? d.L : L, It = m * (3 * R * R + L * L) / 12;
  return { geo, len: L, mouth: -(L - com), shape: { mass: m, inertia: [It, It, m * R * R * 0.75], pts: new Float32Array([0, 0, com - R, R, 0, 0, com - tip + r2, r2]), bounce: cal === '12ga' ? 0.62 : C.brass === 'steel' ? 0.92 : 1, reach: tip * 0.6 } };
}

function caseMaterial(ctx, tZ, mode) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, ...(mode === 'blur' ? { transparent: true, depthWrite: false, opacity: 0.24 } : {}) }); m.name = `fx.case.${mode}`; m.defines = { ...m.defines, [mode === 'far' ? 'CASE_FAR' : 'CASE_NEAR']: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.tZ = tZ;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPbr; varying vec2 vPbr; varying vec3 vCase; varying float vSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = aPbr; vCase = position; vSeed = instanceColor.r * 91.7 + instanceColor.b * 37.3;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vPbr; varying vec3 vCase; varying float vSeed;
#ifdef CASE_NEAR
uniform highp sampler2D tZ;
#endif
float cHash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float cNoise(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
#ifdef CASE_NEAR
if (texelFetch(tZ, ivec2(gl_FragCoord.xy), 0).r < vViewPosition.z) discard;
#endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = vPbr.x; roughnessFactor = vPbr.y;
{ float an = atan(vCase.y, vCase.x); vec2 q = vec2(an * 3.0 + vSeed, vCase.z * 420.0); float blot = cNoise(q * vec2(1.0, 0.35) + vSeed), run = cNoise(vec2(an * 38.0 + vSeed, vCase.z * 60.0)), px = clamp(1.0 - length(fwidth(q)) * 0.5, 0.0, 1.0);
  roughnessFactor += (blot - 0.45) * 0.22 + run * 0.10 * px; diffuseColor.rgb *= 0.86 + 0.24 * blot - 0.10 * smoothstep(0.62, 0.9, run) * px; roughnessFactor = clamp(roughnessFactor, 0.08, 1.0);
  #ifdef CASE_FAR
  diffuseColor.rgb *= 0.78; // the gun pass is lit through a dimmer sky: keep the hand-over invisible
#endif
  float pin = length(vCase.xy); if (pin < 0.0011 && vCase.z > 0.0) diffuseColor.rgb *= 0.35; }`);
  }; m.customProgramCacheKey = () => `fx-case-${mode === 'far' ? 'far' : 'near'}`; return m;
}

/** gun materials are tuned for the dimmer sky of the gun pass; on the ground they need a darker twin */
const twins = new WeakMap(); function worn(m) { let t = twins.get(m); if (!t) { t = m.clone(); t.color.multiplyScalar(0.5); twins.set(m, t); twins.set(t, t); } return t; }
export function createCasings(ctx, { onEject } = {}) {
  const { scene, bus, viewmodel: vm } = ctx, tZ = { value: null }, kinds = new Map(), group = new THREE.Group(); group.name = 'fx:casings'; scene.add(group);
  const mats = { near: caseMaterial(ctx, tZ, 'near'), far: caseMaterial(ctx, tZ, 'far'), blur: caseMaterial(ctx, tZ, 'blur') };
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), u = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0), hide = new THREE.Matrix4().makeScale(0, 0, 0), lastCam = new THREE.Vector3(), camV = new THREE.Vector3();
  const land = (b, speed, n) => { if (b.kind === 'mag') bus.emit('mag:land', { pos: b.p.clone(), surface: b.surface, speed, n, weapon: b.weapon }); else bus.emit('casing:land', { pos: b.p.clone(), surface: b.surface, caliber: b.cal, speed, n, link: b.kind === 'link' }); };
  const solver = createSolver(ctx, land), pool = (n) => Array.from({ length: n }, createBody), cases = pool(CASES), links = pool(LINKS), mags = pool(MAGS); let ci = 0, li = 0, mi = 0, dirty = true;
  // soft contact darkening under resting brass: cheaper than sun-shadowing 440 instances and it also works under overcast light
  const blobG = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), blob = new THREE.InstancedMesh(blobG, new THREE.ShaderMaterial({ name: 'fx.case.blob', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; void main(){ float d = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(0.0, 0.0, 0.0, d * d * 0.8); }' }), CASES + LINKS); blob.frustumCulled = false; blob.count = 0; blob.renderOrder = -2; blob.raycast = () => {}; group.add(blob);
  function kindOf(k) {
    let o = kinds.get(k); if (o) return o; o = buildKind(k); const cap = k === 'link' ? LINKS : CASES;
    const make = (mode, n, layer) => { const m = new THREE.InstancedMesh(o.geo, mats[mode], n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, c.set('#fff')); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.setMatrixAt(0, hide); m.count = 1; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.layers.set(layer); m.raycast = () => {}; m.name = `fx:${mode}:${k}`; if (mode === 'near') m.onBeforeRender = () => { tZ.value = ctx.pipeline?.passes?.resolve?.u.tZ.value ?? null; }; if (mode === 'blur') m.renderOrder = -6; group.add(m); return m; };
    o.near = make('near', 64, 1); o.far = make('far', cap, 0); o.blur = make('blur', 24 * GHOST, 1); o.warm = 3; kinds.set(k, o); dirty = true; return o;
  }
  function put(mesh, m, b) { if (mesh.count >= mesh.instanceMatrix.count) return; const i = mesh.count++; m.toArray(mesh.instanceMatrix.array, i * 16); b.tint.toArray(mesh.instanceColor.array, i * 3); }
  const flush = (m) => { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; } };

  const api = {
    cases, links, mags, solver, kindOf, prewarm(cal) { kindOf(cal); if (cal === '357') kindOf('357*'); }, meshes() { const l = [blob]; for (const o of kinds.values()) l.push(o.near, o.far, o.blur); return l; }, get awake() { let n = 0; for (const b of cases) if (b.awake) n++; return n; },
    throwCase({ caliber, pos, quat, vel, spent = true }) {
      const k = spent ? caliber : caliber + '*', o = kindOf(k), b = cases[ci]; ci = (ci + 1) % CASES; b.kind = k; b.cal = caliber; b.o = o; b.p.copy(pos); b.v.copy(vel); b.q.copy(quat).multiply(q.setFromAxisAngle(Y, -(0.12 + Math.random() * 0.25))); solver.wake(b, o.shape); b.near1 = true; b.born = ctx.time;
      const lo = 1 - Math.min(0.55, o.len * 7), dump = caliber === '357'; // extractor on the right, ejector on the left: the mouth swings out and away; long cases turn slower
      v.set(gauss() * 12, -(44 + gauss() * 12), gauss() * 14).multiplyScalar(dump ? 0.12 : lo).applyQuaternion(quat); solver.spin(b, v.x, v.y, v.z); (b.tint ??= new THREE.Color()).setRGB(0.86 + Math.random() * 0.2, 0.84 + Math.random() * 0.2, 0.80 + Math.random() * 0.24); onEject?.(b, spent); return b;
    },
    throwLink({ pos, quat, vel }) { const o = kindOf('link'), b = links[li]; li = (li + 1) % LINKS; b.kind = 'link'; b.cal = 'link'; b.o = o; b.p.copy(pos); b.v.copy(vel); b.q.copy(quat); solver.wake(b, o.shape); b.near1 = true; solver.spin(b, gauss() * 22, gauss() * 22, gauss() * 30); (b.tint ??= new THREE.Color()).setScalar(0.85 + Math.random() * 0.3); return b; },
    /** clone of the live magazine, leaving with the speed the hand gave it */
    dropMag(model, vel) {
      const src = model?.parts.magazine; if (!src) return; const b = mags[mi]; mi = (mi + 1) % MAGS; if (b.obj) { b.obj.removeFromParent(); if (b.model !== vm.model) b.obj.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
      src.updateWorldMatrix(true, true); const obj = new THREE.Group(), box = new THREE.Box3(), body = src.clone(true); body.position.set(0, 0, 0); body.quaternion.identity(); body.visible = true;
      const P = []; body.updateMatrixWorld(true); body.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible) { const a = o.geometry.attributes.position, s = Math.max(1, Math.floor(a.count / 2500)); for (let i = 0; i < a.count; i += s) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); box.expandByPoint(v); } } o.layers.set(1); if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; } }); if (!P.length) return;
      const mid = box.getCenter(u).clone(), size = box.getSize(new THREE.Vector3()), pts = []; body.position.copy(mid).negate(); obj.add(body); // extreme vertices along 26 directions stand in for the hull
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { if (!x && !y && !z) continue; let best = -1e9, k = 0; for (let i = 0; i < P.length; i += 3) { const d = P[i] * x + P[i + 1] * y + P[i + 2] * z; if (d > best) { best = d; k = i; } } const a = P[k] - mid.x, e = P[k + 1] - mid.y, f = P[k + 2] - mid.z; let dup = false; for (let i = 0; i < pts.length; i += 4) if (Math.abs(pts[i] - a) + Math.abs(pts[i + 1] - e) + Math.abs(pts[i + 2] - f) < 0.004) dup = true; if (!dup) pts.push(a, e, f, 0.0004); }
      const m = 0.16; src.matrixWorld.decompose(b.p, b.q, v); b.p.add(mid.applyQuaternion(b.q)); b.v.copy(vel); b.kind = 'mag'; b.weapon = model.id; b.model = model; b.obj = obj; solver.wake(b, { mass: m, inertia: [m * (size.y ** 2 + size.z ** 2) / 12, m * (size.x ** 2 + size.z ** 2) / 12, m * (size.x ** 2 + size.y ** 2) / 12], pts: new Float32Array(pts), bounce: 0.55, reach: size.length() / 2 });
      solver.spin(b, gauss() * 1.6, gauss() * 1.2, gauss() * 1.8); b.near1 = true; obj.position.copy(b.p); obj.quaternion.copy(b.q); obj.updateMatrixWorld(true); group.add(obj); return b;
    },
    update(dt) {
      const cam = ctx.camera, cp = v.setFromMatrixPosition(cam.matrixWorld), k = ctx.realDt > 0 ? clamp(dt / ctx.realDt) : 1; if (dt > 0) { camV.copy(cp).sub(lastCam).divideScalar(dt); if (camV.lengthSq() > 200) camV.set(0, 0, 0); } lastCam.copy(cp); const shutter = Math.min(0.005 * k, dt); let act = dirty; dirty = false;
      if (dt > 0) { for (const b of cases) if (b.awake) { act = true; solver.step(b, dt); } for (const b of links) if (b.awake) { act = true; solver.step(b, dt); } }
      for (const b of mags) if (b.obj && (b.awake || b.near1)) { if (b.awake && dt > 0) solver.step(b, dt); b.obj.position.copy(b.p); b.obj.quaternion.copy(b.q); if (b.near1 && (b.age > 0.22 || b.landed)) { b.near1 = false; b.obj.traverse((o) => { o.layers.set(0); if (o.isMesh && o.material.userData?.u) o.material = worn(o.material); }); } }
      for (const o of kinds.values()) if (o.warm > 0) { o.warm--; act = true; } if (!act) return; const camP = lastCam;
      for (const o of kinds.values()) o.near.count = o.far.count = o.blur.count = 0; let nb = 0;
      for (const list of [cases, links]) for (const b of list) {
        const o = b.o; if (!o) continue; M.compose(b.p, b.q, one); const d2 = b.p.distanceToSquared(camP);
        if (b.near1 && (d2 > NEAR * NEAR || b.landed || !b.awake)) b.near1 = false;
        if (b.near1) {
          const rel = u.copy(b.v).sub(camV), smear = rel.length() * shutter, turn = b.w.length() * shutter * o.len;
          if (smear + turn > o.len * 0.22 && o.blur.count + GHOST <= o.blur.instanceMatrix.count) { const w = b.w.length(), ax = w > 1e-3 ? wA.copy(b.w).divideScalar(w) : Y; for (let i = 0; i < GHOST; i++) { const t = -shutter * i / (GHOST - 1); M.compose(gP.copy(b.p).addScaledVector(rel, t), q.setFromAxisAngle(ax, w * t).multiply(b.q), one); put(o.blur, M, b); } } else put(o.near, M, b);
        } else put(o.far, M, b);
        const lift = b.y > -1e8 ? b.p.y - (b.y - ((b.p.x - b.sx) * b.ny.x + (b.p.z - b.sz) * b.ny.z) / b.ny.y) : 1; if (lift < 0.05) { const g = o.len * 0.5, f = 1 - lift / 0.05, r = o.shape.pts[3]; u.set(0, 0, 1).applyQuaternion(b.q); u.addScaledVector(b.ny, -u.dot(b.ny)); const l = u.length(); if (l > 1e-3) u.divideScalar(l); else u.set(1, 0, 0); wA.crossVectors(b.ny, u); M.makeBasis(wA.multiplyScalar(r * 2.6 * f + 1e-5), gP.copy(b.ny), u.multiplyScalar((g * Math.max(l, 0.2) + r * 1.5) * f + 1e-5)); M.setPosition(b.p.x - b.ny.x * lift, b.p.y - lift + 0.0015, b.p.z - b.ny.z * lift); M.toArray(blob.instanceMatrix.array, nb++ * 16); }
      }
      for (const o of kinds.values()) if (!nb && o.warm > 0) { hide.toArray(blob.instanceMatrix.array, 0); nb = 1; } blob.count = nb; blob.visible = nb > 0; if (nb) { blob.instanceMatrix.clearUpdateRanges(); blob.instanceMatrix.addUpdateRange(0, nb * 16); blob.instanceMatrix.needsUpdate = true; }
      for (const o of kinds.values()) for (const m of [o.near, o.far, o.blur]) { if (!m.count && o.warm > 0) { hide.toArray(m.instanceMatrix.array, 0); m.count = 1; } flush(m); }
    },
  };
  const wA = new THREE.Vector3(), gP = new THREE.Vector3(); return api;
}
