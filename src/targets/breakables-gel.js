// Ballistic gelatin: a 15 x 15 x 41 cm amber block whose opacity follows the real path length through it, with permanent wound tracks inside.
import * as THREE from 'three';
import { CALIBERS } from '../data/calibers.js';
import { rng, clamp, smooth, lerp, Spring, fbm2 } from '../core/math.js';
const V = () => new THREE.Vector3(), HX = 0.076, HY = 0.076, HZ = 0.205, MAX = 14, SEG = 64, RAD = 20;
/** Radius of the permanent cavity (m) at depth s, its length, and where the energy peaks. */
export function woundProfile(st, energy) {
  const br = CALIBERS[st?.caliber]?.dims.br ?? 0.0045, id = st?.ammoId, rifle = ['556', '545', '762n', '338'].includes(st?.caliber), E = energy;
  if (id === 'buck') return { L: 0.46, peak: 0.03, cav: 0.012, f: (s) => 0.0042 * lerp(1.15, 0.7, s / 0.46) };
  if (id === 'bird') return { L: 0.15, peak: 0.02, cav: 0.004, f: () => 0.0012 };
  if (id === 'slug') return { L: 0.6, peak: 0.08, cav: 0.05, f: (s) => 0.012 + 0.014 * Math.exp(-(((s - 0.08) / 0.08) ** 2)) };
  if (rifle && id === 'sub') return { L: 0.7, peak: 0.2, cav: 0.014, f: (s) => br * 0.8 + 0.006 * Math.exp(-(((s - 0.22) / 0.06) ** 2)) };
  if (rifle) { const neck = { fmj: 0.13, match: 0.05, ap: 0.17, tracer: 0.12 }[id] ?? 0.12, big = clamp(0.011 * Math.sqrt(E / 1000), 0.008, 0.036), w = 0.055 + big * 0.7; return { L: 0.62, peak: neck + 0.05, cav: clamp(big * 1.5, 0.015, 0.055), frag: id === 'match' ? 14 : id === 'ap' ? 0 : 7, f: (s) => br * 0.75 + big * Math.exp(-(((s - neck - 0.05) / (s < neck + 0.05 ? w * 0.6 : w)) ** 2)) }; }
  if (id === 'hp') { const b = br * 2.5 + Math.sqrt(E) * 0.00035; return { L: 0.32 + E * 2e-5, peak: 0.07, cav: 0.036, bullet: br * 1.7, f: (s) => (s < 0.018 ? lerp(br, b, s / 0.018) : lerp(b, br * 1.4, clamp((s - 0.05) / 0.27))) }; }
  return { L: 0.65, peak: 0.12, cav: 0.013, f: (s) => br * 0.62 + br * 0.5 * Math.exp(-(((s - 0.24) / 0.05) ** 2)) };
}
export function createGel(ctx, pos, yaw) {
  const group = new THREE.Group(); group.position.copy(pos); group.rotation.y = yaw; ctx.world.root.add(group);
  const u = { uShear: { value: V() }, uBulge: { value: new THREE.Vector4(0, 0, 0, 0) }, uCam: { value: V() }, uRip: { value: new THREE.Vector2(9, 0) }, uHB: { value: new THREE.Vector3(HX, HY, HZ) } };
  const JELLY = `uniform vec3 uShear; uniform vec4 uBulge; uniform vec2 uRip; uniform vec3 uHB;
vec3 jelly(vec3 p) { float k = (p.y + uHB.y) / (2. * uHB.y); vec3 o = p; float e = k * k; o.x += uShear.x * e * .05 + uShear.x * sin(k * 3.1) * .008; o.z += uShear.z * e * .05; o.y *= 1.; o.y += (p.y + uHB.y) * uShear.y * .22; o.xz *= 1. - uShear.y * .1 * k;
  vec3 d = p - uBulge.xyz; vec2 ax = p.xy - uBulge.xy; float g = exp(-(p.z - uBulge.z) * (p.z - uBulge.z) / .008); o.xy += normalize(ax + 1e-4) * uBulge.w * g * (p.y < -uHB.y + .004 ? 0. : 1.);
  float r = length(p - uBulge.xyz); o += normalize(p + vec3(1e-4)) * uRip.y * exp(-uRip.x * 5.) * sin(r * 70. - uRip.x * 34.) * k; return o; }`;
  const mat = new THREE.MeshPhysicalMaterial({ color: '#c08a38', roughness: 0.34, transparent: true, depthWrite: false, clearcoat: 0.22, clearcoatRoughness: 0.2 });
  mat.onBeforeCompile = (h) => { Object.assign(h.uniforms, u); h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;\n' + JELLY).replace('#include <begin_vertex>', 'vec3 transformed = jelly(position); vO = position;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform vec3 uCam, uHB; float gThick;').replace('#include <color_fragment>', `#include <color_fragment>
  vec3 rd = normalize(vO - uCam); rd = normalize(mix(rd, -normalize(vO / uHB * vec3(1.)), .06)); vec3 tt = (sign(rd) * uHB - vO) / rd; gThick = max(0., min(tt.x, min(tt.y, tt.z)));
  float ab = 1. - exp(-gThick * 5.2); vec3 ed = smoothstep(uHB - .004, uHB, abs(vO)); float edge = max(max(ed.x * ed.y, ed.y * ed.z), ed.x * ed.z);
  diffuseColor.rgb = mix(vec3(.72, .44, .13), vec3(.36, .15, .025), ab); diffuseColor.a = clamp(.2 + ab * .66 + edge * .2, 0., .95);`)
      .replace('#include <emissivemap_fragment>', '').replace('#include <opaque_fragment>', 'outgoingLight = totalDiffuse * 1.15 + (outgoingLight - totalDiffuse);\n#include <opaque_fragment>'); };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(HX * 2, HY * 2, HZ * 2, 14, 14, 34), mat); mesh.renderOrder = 3; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  // tracks: star-shaped tubes, attenuated by the gel in front of them
  const uCav = { value: 0 }, tMat = new THREE.MeshStandardMaterial({ color: '#efe2c4', roughness: 0.32, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const trackMat = () => { const m = tMat.clone(), un = { uCav: { value: 0 }, uFade: { value: 1 } }; m.onBeforeCompile = (h) => { Object.assign(h.uniforms, u, un); h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; attribute float aTone; varying vec3 vO; varying float vTone; uniform float uCav;\n' + JELLY).replace('#include <begin_vertex>', 'vec3 q = clamp(aC + (position - aC) * (1. + uCav), -uHB * .998, uHB * .998); vO = q; vTone = aTone; vec3 transformed = jelly(q);');
      h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; varying float vTone; uniform vec3 uCam, uHB;').replace('#include <color_fragment>', `#include <color_fragment>
  vec3 rd = normalize(uCam - vO), tt = (sign(rd) * uHB - vO) / rd; float th = max(0., min(tt.x, min(tt.y, tt.z))); float tr = exp(-th * 7.);
  diffuseColor.rgb = mix(vec3(.62, .36, .12), diffuseColor.rgb, tr) * mix(.28, 1., vTone); diffuseColor.a = tr * mix(.92, .5, vTone);`); }; m.un = un; return m; };
  const mk = () => { const g = new THREE.BufferGeometry(), n = (SEG + 1) * (RAD + 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aTone', new THREE.BufferAttribute(new Float32Array(n), 1)); const ix = []; for (let i = 0; i < SEG; i++) for (let k = 0; k < RAD; k++) { const a = i * (RAD + 1) + k, b = a + RAD + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(ix); const m = new THREE.Mesh(g, trackMat()); m.visible = false; m.renderOrder = 4; m.frustumCulled = false; group.add(m); return { m, t: 9, amp: 0, used: false }; };
  const tracks = Array.from({ length: MAX }, mk), lead = new THREE.InstancedMesh(new THREE.LatheGeometry([[0, -0.6], [0.55, -0.55], [0.6, 0.1], [1, 0.5], [0.85, 0.72], [0.4, 0.6], [0, 0.45]].map(([x, y]) => new THREE.Vector2(x, y)), 12), new THREE.MeshStandardMaterial({ color: '#8a5a3a', metalness: 0.8, roughness: 0.45 }), MAX); lead.renderOrder = 2; const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < MAX; i++) lead.setMatrixAt(i, zero); lead.frustumCulled = false; group.add(lead);
  let ti = 0, seed = 1; const sx = new Spring(260, 3.4), sy = new Spring(420, 4.5), sz = new Spring(300, 3.6), a = V(), b = V(), e1 = V(), e2 = V(), c = V(), o = V(), L = V(), qq = new THREE.Quaternion(), mm = new THREE.Matrix4(); let awake = 0;
  const exitDist = (p, d) => { let t = 9; for (const k of ['x', 'y', 'z']) { if (Math.abs(d[k]) < 1e-6) continue; t = Math.min(t, ((d[k] > 0 ? 1 : -1) * u.uHB.value[k] - p[k]) / d[k]); } return Math.max(0, t); };
  function carve(tr, p, d, prof, len) {
    const r = rng(seed++ * 71 + 3), g = tr.m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.aC, T = g.attributes.aTone; e1.set(0, 1, 0).cross(d).normalize(); e2.crossVectors(d, e1); const blades = r.int(3, 5), ph = r() * 6.28, tw = r.range(-9, 9), wob = r.range(0, 50);
    for (let i = 0; i <= SEG; i++) { const s = len * i / SEG, R = prof.f(s) * (s > prof.L * 0.93 ? smooth((prof.L - s) / (prof.L * 0.07)) : 1), dev = s * s * 0.05; c.copy(p).addScaledVector(d, s).addScaledVector(e1, dev * Math.sin(wob)).addScaledVector(e2, dev * Math.cos(wob));
      for (let k = 0; k <= RAD; k++) { const th = k % RAD / RAD * 6.2832, bl = Math.abs(Math.cos((th * blades + ph + s * tw) / 2)) ** 7, jag = 0.55 + 0.9 * Math.abs(fbm2(s * 90 + Math.floor((th * blades + ph) / 6.283) * 11, wob, 3, 2)) * 1.6, core = Math.min(R, 0.0042), q = core * 0.8 + Math.max(0, R - core * 0.6) * bl * jag; o.copy(e1).multiplyScalar(Math.cos(th)).addScaledVector(e2, Math.sin(th)); const j = i * (RAD + 1) + k; C.setXYZ(j, c.x, c.y, c.z); N.setXYZ(j, o.x, o.y, o.z); T.setX(j, clamp((q - core * 0.7) / (R + 1e-4) * 1.6 + 0.15)); o.multiplyScalar(q).add(c); P.setXYZ(j, clamp(o.x, -HX, HX), clamp(o.y, -HY, HY), clamp(o.z, -HZ, HZ)); } }
    P.needsUpdate = N.needsUpdate = C.needsUpdate = T.needsUpdate = true;
  }
  const gel = { group, mesh, last: null,
    hit(hit) {
      group.updateWorldMatrix(true, false); a.copy(hit.point); group.worldToLocal(a); qq.copy(group.quaternion).invert(); b.copy(hit.dir).applyQuaternion(qq).normalize(); a.set(clamp(a.x, -HX, HX), clamp(a.y, -HY, HY), clamp(a.z, -HZ, HZ)); const st = hit.stats, E = (hit.energy ?? 500), prof = woundProfile(st, E), through = exitDist(a, b), len = Math.min(prof.L, through), i = ti; ti = (ti + 1) % MAX; const tr = tracks[i];
      carve(tr, a, b, prof, len); tr.m.visible = tr.used = true; tr.t = 0; tr.amp = clamp(prof.cav / Math.max(0.004, prof.f(prof.peak)) - 1, 0.4, 4); c.copy(a).addScaledVector(b, Math.min(prof.peak, len)); u.uBulge.value.set(c.x, c.y, c.z, 0); gel.cav = prof.cav; u.uRip.value.set(0, clamp(E * 1.6e-6, 0.0008, 0.004)); awake = 5;
      if (prof.bullet && len >= prof.L - 1e-4) { c.copy(a).addScaledVector(b, len); mm.compose(c, qq.setFromUnitVectors(L.set(0, 1, 0), b), o.setScalar(prof.bullet)); lead.setMatrixAt(i, mm); } else lead.setMatrixAt(i, zero); lead.instanceMatrix.needsUpdate = true;
      const J = clamp(E / 1500, 0.12, 1.5) / (st?.ammo?.pellets ?? 1) ** 0.5; sx.v += b.x * J * 9; sz.v += b.z * J * 9; sy.v += J * 7; return gel.last = { depthCm: +(len * 100).toFixed(1), through: len >= through - 1e-4, cavityMm: Math.round(prof.f(Math.min(prof.peak, len)) * 2000) };
    },
    reset() { for (const t of tracks) { t.m.visible = t.used = false; } for (let i = 0; i < MAX; i++) lead.setMatrixAt(i, zero); lead.instanceMatrix.needsUpdate = true; sx.x = sy.x = sz.x = sx.v = sy.v = sz.v = 0; awake = 0.1; },
    push(x, z, y = 1) { sx.v += x; sz.v += z; sy.v += y; awake = 5; },
    update(dt) {
      group.updateWorldMatrix(true, false); u.uCam.value.copy(ctx.camera.position); group.worldToLocal(u.uCam.value); if (awake <= 0 || dt <= 0) return; awake -= dt; u.uShear.value.set(sx.update(dt), clamp(sy.update(dt), -0.6, 0.6), sz.update(dt)); u.uRip.value.x += dt; let bulge = 0;
      // temporary cavity: violent opening, collapse, two weaker echoes
      for (const t of tracks) { if (!t.used || t.t > 0.6) continue; t.t += dt; const x = t.t, k = x < 0.016 ? smooth(x / 0.016) : Math.exp(-(x - 0.016) * 13) * Math.abs(Math.cos((x - 0.016) * 38)); t.m.material.un.uCav.value = x > 0.6 ? 0 : k * t.amp; bulge = Math.max(bulge, k); } u.uBulge.value.w = bulge * (gel.cav ?? 0) * 0.55;
    } };
  return gel;
}
