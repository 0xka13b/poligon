// Things that break: bottles, cans, melons, clay, water jugs, gas vessels, a gelatin block and hanging tyres.
// item (target): { kind:'breakable', breakable:'bottle'|'can'|'melon'|'clay'|'jug'|'barrel'|'gel'|'tyre', position, active, onHit, reset }
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAYOUT } from '../world/layout.js';
import { CALIBERS } from '../data/calibers.js';
import { rng, clamp } from '../core/math.js';
import { Statics } from './paper-statics.js';
import * as K from './breakables-geo.js';
import { createStatic, RB, RBWorld, Debris } from './breakables-phys.js';
import { createFx } from './breakables-fx.js';
import { createGel } from './breakables-gel.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + (b - a) * Math.random(), RESPAWN = 12, LABEL = { bottle: 'бутылка', can: 'банка', melon: 'бахча', clay: 'тарелочка', jug: 'канистра', barrel: 'баллон', gel: 'гель', tyre: 'покрышка' };
const HOLES = 4;
/** instanced bullet holes: iH0..3 = local point + radius; negative radius = exit (metal petals outwards). `dent` pushes sheet metal around them. */
function holeShader(h, { cell = false, dent = 0, metalPart = false }) {
  h.vertexShader = h.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iH0, iH1, iH2, iH3; varying vec4 vH0, vH1, vH2, vH3; varying vec3 vO; ${cell ? 'attribute vec2 iCell;' : ''} ${metalPart ? 'attribute float aPart; varying float vPart;' : ''}
vec3 dentN; void dentBy(vec4 H, inout vec3 p, vec3 n) { if (H.w == 0.) return; vec3 d = p - H.xyz; float R = abs(H.w) * 3.4 + .006, f = exp(-dot(d, d) / (R * R)) * ${dent.toFixed(2)} * abs(H.w) * -sign(H.w); p += n * f; dentN -= d * (-2. * f / (R * R)); }`)
    .replace('#include <beginnormal_vertex>', `vO = position; vH0 = iH0; vH1 = iH1; vH2 = iH2; vH3 = iH3; ${metalPart ? 'vPart = aPart;' : ''} dentN = vec3(0.); vec3 dP = position; dentBy(iH0, dP, normal); dentBy(iH1, dP, normal); dentBy(iH2, dP, normal); dentBy(iH3, dP, normal); vec3 objectNormal = normalize(normal + dentN);`)
    .replace('#include <begin_vertex>', 'vec3 transformed = dP;');
  if (cell) h.vertexShader = h.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = iCell + uv * vec2(${K.LABEL_UV[0].toFixed(5)}, ${K.LABEL_UV[1].toFixed(5)});`);
  h.fragmentShader = h.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vH0, vH1, vH2, vH3; varying vec3 vO; ${metalPart ? 'varying float vPart;' : ''} float bare;
void hole(vec4 H, inout vec4 c) { if (H.w == 0.) return; float r = length(vO - H.xyz) / abs(H.w); if (r > 2.6) return; float a = atan(vO.y - H.y, vO.x - H.x + vO.z - H.z), j = 1. + .16 * sin(a * 5. + H.x * 900.) + .1 * sin(a * 11.); r /= j; if (r < 1.) { c = vec4(.006, .005, .005, 1.); bare = -1.; } else if (r < 1.9 && bare >= 0.) { bare = smoothstep(1.9, 1.35, r); c.rgb = mix(c.rgb, vec3(.42), bare); } }`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n bare = 0.; ${metalPart ? 'if (vPart > .5) { diffuseColor.rgb = vec3(.56, .55, .52); }' : ''} hole(vH0, diffuseColor); hole(vH1, diffuseColor); hole(vH2, diffuseColor); hole(vH3, diffuseColor);`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n { float mt = max(bare, ${metalPart ? 'step(.5, vPart) * step(0., bare)' : '0.'}); metalnessFactor = mix(metalnessFactor, .92, mt); roughnessFactor = mix(roughnessFactor, .34, mt); if (bare < 0.) { metalnessFactor = 0.; roughnessFactor = 1.; } }`);
}
/** alpha glass: clear face-on, dense at grazing angles; highlights stay full strength whatever the alpha */
function glassShader(h, lo, hi, tint = false) { h.fragmentShader = h.fragmentShader.replace('#include <opaque_fragment>', `float fr = pow(1. - saturate(abs(dot(normal, normalize(vViewPosition)))), 2.); diffuseColor.a = mix(${lo.toFixed(2)}, ${hi.toFixed(2)}, fr);${tint ? ' { float cl = dot(diffuseColor.rgb, vec3(.333)); diffuseColor.a = max(diffuseColor.a, .66 * (1. - smoothstep(.045, .085, cl))); }' : ''} outgoingLight = totalDiffuse * mix(1., .55, fr) + (outgoingLight - totalDiffuse) * .8 / max(.5, diffuseColor.a);\n#include <opaque_fragment>`); }

export async function buildBreakables(ctx, T) {
  await document.fonts.load('700 20px "Sofia Sans Extra Condensed"', 'Мишень09').catch(() => {});
  const { world, bus } = ctx, B = LAYOUT.range.breakables, region = new THREE.Sphere(V((B.x[0] + B.x[1]) / 2, 2, -13), 14), gh = world.groundHeight, r = rng(31);
  const root = new THREE.Group(); root.name = 'breakables'; world.root.add(root);
  const S = createStatic(gh, 2, 20, -24, -3), phys = new RBWorld(S), fx = createFx(ctx, S, region, T.warm), items = [], groups = new Map();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ropeS = V(), a = V(), b = V(), c = V(), d = V(), one = V(1, 1, 1), col = new THREE.Color(), Y = V(0, 1, 0), HIDE = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001).setPosition(0, -500, 0);

  // ---------------------------------------------------------------- furniture
  const F = new Statics(ctx, 'breakablesProps'), WOOD = { surface: 'wood', thickness: 0.035 }, STEEL = { surface: 'steel', thickness: 0.004 }, frame = new THREE.Matrix4(), o = { parent: frame };
  const at = (x, z, yaw = 0) => { const y = gh(x, z); frame.makeRotationY(yaw).setPosition(x, y, z); return y; };
  function table(x, z, yaw, w, dep, h) {
    const y = at(x, z, yaw), n = Math.round(dep / 0.15); for (let i = 0; i < n; i++) F.box('planks', w + r.range(-0.02, 0.03), 0.034, dep / n - 0.006, r.range(-0.01, 0.01), h - 0.017 - r() * 0.0015, -dep / 2 + dep / n * (i + 0.5), { ...o, ...WOOD, c: 0.004 });
    for (const s of [-1, 1]) { const lx = s * (w / 2 - 0.22); F.box('planks', 0.07, 0.045, dep - 0.04, lx, h - 0.057, 0, { ...o, ...WOOD }); for (const k of [-1, 1]) F.box('planks', 0.07, h, 0.045, lx, (h - 0.07) / 2, k * dep * 0.31, { ...o, ...WOOD, rx: -k * 0.2 }); F.box('planks', 0.045, 0.07, dep * 0.72, lx + s * 0.05, h * 0.36, 0, { ...o, ...WOOD }); } F.box('planks', w - 0.44, 0.07, 0.03, 0, h * 0.36, 0, { ...o, ...WOOD });
    S.box(x, y + h - 0.017, z, w / 2, 0.017, dep / 2, yaw); world.addCollider({ center: [x, y + h / 2, z], half: [w / 2, h / 2, dep / 2], yaw }); return y + h;
  }
  const local = (x, y, z) => V(x, y, z).applyMatrix4(frame);
  function crate(x, y, z, yaw, w = 0.6, h = 0.45, dp = 0.45) { frame.makeRotationY(yaw).setPosition(x, y, z); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { F.box('planks', w, h / 4 - 0.012, 0.016, 0, h * (i + 0.5) / 4, s * (dp / 2 - 0.008), { ...o, surface: 'wood', thickness: 0.016 }); F.box('planks', 0.016, h / 4 - 0.012, dp - 0.034, s * (w / 2 - 0.008), h * (i + 0.5) / 4, 0, { ...o, surface: 'wood', thickness: 0.016 }); F.box('planks', w - 0.004, 0.014, dp / 4 - 0.006, 0, s > 0 ? h - 0.007 : 0.007, -dp / 2 + dp * (i + 0.5) / 4, { ...o, surface: 'wood', thickness: 0.014 }); } for (const k of [-1, 1]) F.box('planks', 0.055, h - 0.01, 0.014, k * (w / 2 - 0.045), h / 2, s * (dp / 2 + 0.007), { ...o, surface: 'wood', thickness: 0.014 }); } S.box(x, y + h / 2, z, w / 2, h / 2, dp / 2, yaw); }
  const block = (x, y, z, yaw = 0) => { F.box('concrete', 0.39, 0.188, 0.19, x, y + 0.094, z, { ry: yaw, c: 0.006, surface: 'concrete', thickness: 0.09 }); };

  const tA = table(8.5, -10.9, 0.035, 2.2, 0.64, 0.8); // bottles, with a riser on bricks
  for (const x of [-0.92, -0.3, 0.32, 0.93]) F.box('brick', 0.12, 0.13, 0.12, x, 0.865, -0.18, { ...o, surface: 'concrete' }); F.box('planks', 2.05, 0.026, 0.17, 0, 0.943, -0.18, { ...o, ...WOOD }); { const p = local(0, 0.943, -0.18); S.box(p.x, p.y, p.z, 1.025, 0.013, 0.085, 0.035); }
  const bottlesAt = [[-0.93, 1], [-0.62, 1], [-0.28, 1], [0.04, 1], [0.37, 1], [0.68, 1], [0.95, 1], [-0.76, 0], [-0.4, 0], [0.2, 0], [0.55, 0], [0.86, 0]].map(([x, back]) => local(x, back ? 0.956 : 0.8, back ? -0.18 : 0.15));
  const wx0 = 9.55, wz = -13.4, wy = Math.min(gh(wx0, wz), gh(12, wz)) - 0.03; // block wall
  for (let row = 0; row < 5; row++) for (let i = 0; i < 7 - (row % 2 ? 1 : 0); i++) block(wx0 + (i + (row % 2 ? 0.5 : 0)) * 0.4 + r.range(-0.004, 0.004), wy + row * 0.197, wz + r.range(-0.005, 0.005), r.range(-0.012, 0.012)); block(wx0 - 0.2, wy, wz + 0.42, 0.5); block(wx0 + 2.75, wy, wz + 0.35, -0.9);
  S.box(wx0 + 1.2, wy + 0.488, wz, 1.4, 0.488, 0.095); world.addCollider({ center: [wx0 + 1.2, wy + 0.49, wz], half: [1.42, 0.5, 0.11] }); const wTop = wy + 0.976;
  // steel table for the gelatin
  { at(11.3, -10.7, 0.0); F.box('metalPainted', 0.86, 0.03, 0.62, 0, 0.855, 0, { ...o, ...STEEL }); for (const x of [-1, 1]) for (const z of [-1, 1]) F.box('metalPainted', 0.04, 0.84, 0.04, x * 0.38, 0.42, z * 0.26, { ...o, ...STEEL }); for (const z of [-1, 1]) F.box('metalPainted', 0.76, 0.03, 0.03, 0, 0.22, z * 0.26, { ...o, ...STEEL }); for (const x of [-1, 1]) F.box('metalPainted', 0.03, 0.03, 0.52, x * 0.38, 0.22, 0, { ...o, ...STEEL }); S.box(11.3, gh(11.3, -10.7) + 0.855, -10.7, 0.43, 0.015, 0.31); world.addCollider({ center: [11.3, 0.5, -10.7], half: [0.43, 0.6, 0.31] }); }
  const cy1 = gh(13.0, -11.3); crate(12.98, cy1, -11.35, 0.06); crate(13.0, cy1 + 0.452, -11.36, -0.05); crate(13.86, gh(13.86, -11.2), -11.2, -0.12); crate(13.84, gh(13.86, -11.2) + 0.452, -11.2, 0.07); crate(13.42, gh(13.42, -10.45), -10.45, 0.3); for (const [x, z] of [[12.98, -11.35], [13.86, -11.2], [13.42, -10.45]]) world.addCollider({ center: [x, 0.45, z], half: [0.32, 0.45, 0.25] });
  // clay rack
  const rk = { x: 13.85, z: -13.9 }, ry = at(rk.x, rk.z, -0.05), rails = [1.1, 1.42, 1.72]; for (const s of [-1, 1]) { F.box('planks', 0.05, 1.86, 0.05, s * 0.84, 0.92, 0, { ...o, ...WOOD }); F.box('planks', 0.05, 0.9, 0.04, s * 0.84, 0.42, -0.3, { ...o, ...WOOD, rx: 0.72 }); F.box('planks', 0.05, 0.05, 0.7, s * 0.84, 0.03, -0.15, { ...o, ...WOOD }); } for (const y of rails) { F.box('planks', 1.76, 0.03, 0.05, 0, y - 0.015, 0.02, { ...o, ...WOOD }); F.box('planks', 1.76, 0.03, 0.018, 0, y + 0.085, -0.02, { ...o, ...WOOD }); } const rackM = frame.clone();
  // tyre gallows
  const gx = 9.75, gz = -15.7, gy = at(gx, gz); for (const s of [-1, 1]) { F.cyl('bark', 0.065, 2.75, s * 1.55, 1.36, 0, { ...o, r2: 0.055, surface: 'wood', thickness: 0.12 }); F.bar('bark', 0.04, [s * 1.55, 1.2, 0], [s * 1.75, 0, -0.85], { ...o, surface: 'wood', thickness: 0.08 }); F.bar('bark', 0.035, [s * 1.55, 2.05, 0], [s * 0.95, 2.62, 0], { ...o, surface: 'wood', thickness: 0.07 }); } F.bar('bark', 0.06, [-1.95, 2.66, 0], [1.9, 2.7, 0.02], { ...o, surface: 'wood', thickness: 0.12 });
  const ped = gh(12.3, -10.45); F.box('concrete', 0.39, 0.188, 0.38, 12.3, ped + 0.09, -10.45, { ry: 0.2, c: 0.006, surface: 'concrete' }); S.box(12.3, ped + 0.09, -10.45, 0.195, 0.094, 0.19, 0.2);
  F.build();

  // ---------------------------------------------------------------- instanced props
  const atlas = K.labelAtlas(), organic = K.organicAtlas();
  class Prop {
    /** layers: [{geo, mat, shoot:{surface,thickness}, shadow, order}] sharing one set of matrices */
    constructor(cap, layers, holes = false) {
      this.n = 0; this.cap = cap; this.items = []; this.h = holes ? Array.from({ length: HOLES }, () => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)) : null; this.cell = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
      this.mesh = layers.map((l) => { l.geo.setAttribute('iCell', this.cell); if (this.h) this.h.forEach((h, i) => l.geo.setAttribute('iH' + i, h)); const im = new THREE.InstancedMesh(l.geo, l.mat, cap); im.boundingSphere = region; im.castShadow = l.shadow !== false; im.receiveShadow = true; im.renderOrder = l.order ?? 0; im.count = 0; root.add(im); im.userData.ownHoles = holes; if (l.tint) for (let i = 0; i < cap; i++) im.setColorAt(i, col.set('#fff')); if (l.shoot) world.addShootable(im, { ...l.shoot, target: { kind: 'breakable', group: true, onHit: (hit) => this.items[hit.instanceId]?.onHit(hit) } }); l.im = im; return im; });
      const im0 = this.mesh[0]; im0.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (const x of this.mesh) x.instanceMatrix = im0.instanceMatrix; this.layers = layers;
    }
    add(item) { const i = this.n++; this.items.push(item); for (const x of this.mesh) x.count = this.n; return i; }
    put(i, mat) { this.mesh[0].setMatrixAt(i, mat); this.mesh[0].instanceMatrix.needsUpdate = true; }
    tint(i, layer, color) { const im = this.mesh[layer]; im.setColorAt(i, col.set(color)); im.instanceColor.needsUpdate = true; }
    setCell(i, name) { this.cell.setXY(i, ...K.labelCell(name)); this.cell.needsUpdate = true; }
    hole(i, k, p, w) { const h = this.h[k % HOLES]; h.setXYZW(i, p.x, p.y, p.z, w); h.needsUpdate = true; }
    clearHoles(i) { if (this.h) for (const h of this.h) { h.setW(i, 0); h.needsUpdate = true; } }
  }
  const glassMat = new THREE.MeshStandardMaterial({ roughness: 0.05, transparent: true, side: THREE.DoubleSide, depthWrite: false }); glassMat.onBeforeCompile = (h) => glassShader(h, 0.2, 0.85, true); glassMat.customProgramCacheKey = () => 'bk-glass';
  const liqMat = new THREE.MeshStandardMaterial({ roughness: 0.2, transparent: true, opacity: 0.62 }); liqMat.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = totalDiffuse * 1.4 + (outgoingLight - totalDiffuse) * .12;\n#include <opaque_fragment>'); }; liqMat.customProgramCacheKey = () => 'bk-liquid';
  const labelMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.62 }), tinMat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.48, metalness: 0.1 });
  labelMat.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iCell; attribute float aPart; varying float vPart;').replace('#include <uv_vertex>', `#include <uv_vertex>\n vPart = aPart; vMapUv = iCell + uv * vec2(${K.LABEL_UV[0].toFixed(5)}, ${K.LABEL_UV[1].toFixed(5)});`); h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart;').replace('#include <color_fragment>', 'if (vPart > .5) diffuseColor.rgb = vec3(.5, .43, .26);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n if (vPart > .5) { metalnessFactor = .85; roughnessFactor = .36; }'); };
  tinMat.onBeforeCompile = (h) => holeShader(h, { cell: true, dent: 1.5, metalPart: true });
  const crown = (y) => [[0.0135, y - 0.006], [0.0163, y - 0.0055], [0.0158, y - 0.001], [0.0135, y + 0.0012], [0, y + 0.0014]], SHAPE = {
    beer: { H: 0.231, R: 0.031, m: 0.62, lab: [0.045, 0.112, 5.6], cap: crown(0.231), fill: 0.176 }, vodka: { H: 0.26, R: 0.036, m: 0.85, lab: [0.05, 0.145, 4.4], cap: [[0.0165, 0.226], [0.0166, 0.262], [0.015, 0.2645], [0, 0.265]], fill: 0.195 }, wine: { H: 0.301, R: 0.0375, m: 1.2, lab: [0.06, 0.158, 3.6], cap: [[0.0148, 0.246], [0.0158, 0.2915], [0.0162, 0.301], [0, 0.302]], fill: 0.226 } };
  const bottleProp = {}, GLASS = {}, glassGeos = [];
  for (const k in SHAPE) { const s = SHAPE[k], P = K.PROFILE[k], cy = s.H / 2; bottleProp[k] = new Prop(8, [
    { geo: K.liquid(P, s.fill, cy), mat: liqMat, tint: true, shadow: false, order: 1 }, { geo: mergeGeometries(K.trim(s.R, s.lab[0], s.lab[1], s.lab[2], s.cap, cy).map((g) => g.toNonIndexed())), mat: labelMat }, { geo: K.lathe(P, 32, cy), mat: glassMat, tint: true, order: 2, shoot: { surface: 'glass', thickness: 0.003 } }]);
    GLASS[k] = K.bottleShards(P, cy, { seed: k.length * 13, y1: s.H * 0.86, n: 24 }); for (const g of GLASS[k]) { if (g.neck) g.out.set(1, 0, 0); glassGeos.push(g); } }
  const SLIV = [1, 2, 3, 4, 5].map(K.sliver); glassGeos.push(...SLIV);
  const TIN = { tall: [0.0375, 0.11, 0.11], low: [0.0375, 0.083, 0.09], flat: [0.05, 0.034, 0.08] }, tinProp = {}; for (const k in TIN) tinProp[k] = new Prop(10, [{ geo: K.tin(TIN[k][0], TIN[k][1]), mat: tinMat, shoot: { surface: 'metal', thickness: 0.0004 } }], true);
  const skinMat = new THREE.MeshStandardMaterial({ map: organic, roughness: 0.42 }), discMat = new THREE.MeshStandardMaterial({ map: organic, roughness: 0.55 }), CHUNK = {}, solidGeos = [];
  const fruitProp = {}; for (const k of ['melon', 'pumpkin']) { fruitProp[k] = new Prop(3, [{ geo: mergeGeometries([K.fruit(k).toNonIndexed(), K.stem(k).toNonIndexed()]), mat: skinMat, shoot: { surface: 'flesh', thickness: 0.18 } }]); CHUNK[k] = K.fruitChunks(k, k === 'melon' ? 16 : 14, k.length); solidGeos.push(...CHUNK[k]); }
  const discProp = {}; for (const [k, n] of [['clay', 11], ['plate', 15]]) { discProp[k] = new Prop(12, [{ geo: K.disc(k), mat: discMat, shoot: { surface: 'concrete', thickness: 0.004 } }]); CHUNK[k] = K.discShards(k, n, 7); solidGeos.push(...CHUNK[k]); }
  // water jugs: translucent shell plus a water body clipped at its world level
  const jugP = K.PROFILE.jug, jugCy = 0.15, level = new THREE.InstancedBufferAttribute(new Float32Array(6).fill(-99), 1), shellMat = new THREE.MeshStandardMaterial({ color: '#8b9ca2', roughness: 0.14, transparent: true, depthWrite: false }), waterMat = new THREE.MeshStandardMaterial({ color: '#4f646b', roughness: 0.08, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
  shellMat.onBeforeCompile = (h) => { holeShader(h, {}); glassShader(h, 0.16, 0.8); h.fragmentShader = h.fragmentShader.replace('diffuseColor.a = mix(', 'if (bare < 0.) { diffuseColor.a = .95; } else diffuseColor.a = mix('); };
  waterMat.onBeforeCompile = (h) => { h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nattribute float iLevel; varying float vD;').replace('#include <project_vertex>', '#include <project_vertex>\n vD = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).y - iLevel;'); h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vD;').replace('#include <normal_fragment_begin>', 'if (vD > 0.) discard;\n#include <normal_fragment_begin>\n if (!gl_FrontFacing) { normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz); diffuseColor.a = .3; } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75, .82, .84), smoothstep(-.004, -.001, vD) * .5);').replace('#include <opaque_fragment>', 'outgoingLight = totalDiffuse + (outgoingLight - totalDiffuse) * .3;\n#include <opaque_fragment>'); };
  const jugWater = K.liquid(jugP, 0.272, jugCy, 0.0024); jugWater.setAttribute('iLevel', level);
  const jugProp = new Prop(6, [{ geo: jugWater, mat: waterMat, shadow: false, order: 1 }, { geo: mergeGeometries([...K.trim(0.08, 0.098, 0.176, 6.283, [[0.026, 0.276], [0.0265, 0.299], [0.024, 0.303], [0, 0.303]], jugCy)].map((g) => g.toNonIndexed())), mat: labelMat }, { geo: K.lathe(jugP, 34, jugCy), mat: shellMat, order: 2, shoot: { surface: 'plastic', thickness: 0.0015 } }], true);
  const vesselMat = (k) => { const x = new THREE.MeshStandardMaterial({ map: K.vesselTexture(k), roughness: 0.5, metalness: 0.15 }); x.onBeforeCompile = (h) => holeShader(h, { dent: 1.2 }); x.customProgramCacheKey = () => 'bk-vessel'; return x; };
  const drumProp = new Prop(1, [{ geo: K.drum(), mat: vesselMat('drum'), tint: true, shoot: { surface: 'steel', thickness: 0.0012 } }], true);
  const valve = K.lathe([[0.001, 0], [0.018, 0], [0.018, 0.03], [0.011, 0.034], [0.011, 0.052], [0.024, 0.054], [0.024, 0.064], [0, 0.066]], 14).translate(0, 0.19, 0), collar = new THREE.CylinderGeometry(0.075, 0.08, 0.075, 24, 1, true, 0.7, 4.9).translate(0, 0.215, 0), foot = new THREE.CylinderGeometry(0.105, 0.115, 0.05, 28, 1, true).translate(0, -0.205, 0); for (const g of [valve, collar, foot]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.75, 0.13); }
  const tm = vesselMat('tank'); tm.side = THREE.DoubleSide; const tankProp = new Prop(1, [{ geo: mergeGeometries([K.tank(), valve, collar, foot].map((g) => g.toNonIndexed())), mat: tm, tint: true, shoot: { surface: 'steel', thickness: 0.003 } }], true);

  // debris pools, one draw call each
  function pool(geos, mat, cap, shadow) {
    let vc = 0; for (const g of geos) vc += g.geo.attributes.position.count; const bm = new THREE.BatchedMesh(cap, vc, 0, mat); bm.sortObjects = false; bm.perObjectFrustumCulled = false; bm.boundingSphere = region; bm.castShadow = shadow; bm.receiveShadow = true; for (const g of geos) g.id = bm.addGeometry(g.geo); for (let i = 0; i < cap; i++) { bm.addInstance(geos[0].id); bm.setVisibleAt(i, false); bm.setColorAt(i, col.set('#fff')); } root.add(bm); bm.visible = false; T.warm.push(bm);
    const D = new Debris(S, cap, (i, mt) => bm.setMatrixAt(i, mt), (i) => bm.setVisibleAt(i, false)); D.mesh = bm; D.emit = (g, color) => { const s = D.spawn(); bm.setGeometryIdAt(s.i, g.id); bm.setVisibleAt(s.i, true); if (color) bm.setColorAt(s.i, col.set(color)); s.r = g.r; s.thin = g.thin; s.flat.copy(g.out); return s; }; return D;
  }
  const shardMat = new THREE.MeshStandardMaterial({ roughness: 0.05, transparent: true }); shardMat.onBeforeCompile = (h) => glassShader(h, 0.36, 0.9, true); shardMat.customProgramCacheKey = () => 'bk-shard';
  const glassD = pool(glassGeos, shardMat, 460, true), solidD = pool(solidGeos, new THREE.MeshStandardMaterial({ map: organic, roughness: 0.34 }), 240, true); glassD.mesh.renderOrder = 2;
  const flying = (list, D, it, hitP, dir, { out = 2.5, fwd = 1.5, up = 1, spin = 14, color, yaw = null, e = 0.28, mu = 0.6, land }) => {
    q.copy(it.body.q); if (yaw !== null) q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
    for (const g of list) { const s = D.emit(g, color); a.copy(g.off).applyQuaternion(q); s.p.copy(it.body.p).add(a); s.q.copy(q); c.copy(s.p).sub(hitP); const l = Math.max(0.02, c.length()), k = clamp(0.055 / l, 0.25, 1.7) * rnd(0.6, 1.35); c.divideScalar(l); b.copy(a).normalize().add(c).multiplyScalar(0.5); s.v.copy(b).multiplyScalar(out * k).addScaledVector(dir, fwd * k * rnd(0.3, 1.2)); s.v.y += up * k * rnd(0.2, 1.2); s.v.add(it.body.v); s.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(spin); s.e = e; s.mu = mu; s.onLand = land || null; if (g.base) { s.v.multiplyScalar(0.12); s.v.y = 0.1; s.w.multiplyScalar(0.06); } }
  };

  // ---------------------------------------------------------------- items
  const LIQ = { beer: '#8a5a1c', dark: '#1c0f08', vodka: '#59635f', wine: '#1a0407' }, SPLASH = { beer: '#a08a5c', dark: '#3d2a1b', vodka: '#6a716e', wine: '#4a1018' };
  class Item {
    constructor(sub, prop, spec, pos, { yaw = 0, rot = null, points = 1, group = null, data = {} } = {}) {
      Object.assign(this, { kind: 'breakable', breakable: sub, id: `${sub}-${items.length}`, name: LABEL[sub], prop, points, data, active: true, gone: false, timer: 0, hits: 0, grow: 1, grp: group ?? `i${items.length}` }); this.body = phys.add(new RB(spec)); this.home = pos.clone(); this.homeQ = rot ?? new THREE.Quaternion().setFromAxisAngle(Y, yaw); this.position = this.body.p; this.distance = Math.round(-pos.z); this.i = prop.add(this); this.shown = null; items.push(this); T.add(this); if (!groups.has(this.grp)) groups.set(this.grp, { list: [], t: 0 }); groups.get(this.grp).list.push(this); this.place(); this.body.onImpact = (sp, pt, other) => this.impact(sp, pt, other);
    }
    place() { const B2 = this.body; B2.p.copy(this.home); B2.q.copy(this.homeQ); B2.ax.copy(Y).applyQuaternion(B2.q); B2.v.set(0, 0, 0); B2.w.set(0, 0, 0); B2.off = !!this.data.fixed; B2.asleep = true; B2.moved = false; this.gone = false; this.active = true; this.hits = 0; this.prop.clearHoles(this.i); this.fresh?.(); this.draw(); }
    draw() { this.prop.put(this.i, m.compose(this.body.p, this.body.q, one)); }
    /** remove from play until respawn */
    vanish() { this.gone = true; this.active = false; this.body.off = true; this.prop.put(this.i, HIDE); phys.wakeNear(this.body.p, this.body.R + 0.02); this.touch(); }
    touch() { groups.get(this.grp).t = RESPAWN; }
    reset() { groups.get(this.grp).t = 0; this.place(); }
    impact(sp, pt) { if (this.gone) return; if (this.breakable === 'bottle' && sp > 2.1) this.smash(pt, d.set(0, -0.2, 0), 0.5); else if (this.breakable === 'melon' && sp > 3.2) this.smash(pt, d.set(0, -0.2, 0), 0.4); else if (this.breakable === 'can' && sp > 1.6 && ctx.time - (this.clank ?? 0) > 0.12) { this.clank = ctx.time; bus.emit('breakable:break', { kind: 'can', pos: this.body.p.clone(), soft: clamp(sp / 8), item: this }); } }
    onHit(hit) { if (this.gone) return; const P = hit.stats?.ammo, E = (hit.energy ?? 500) / 1; this.hits++; this.touch(); const res = this.shot(hit, E, (P?.mass ?? 0.008) * (hit.velocity ?? 350)); if (res !== false) T.report(this, hit, { zone: res?.zone ?? this.name, points: this.points, kill: this.gone }); }
    broke(pos) { bus.emit('breakable:break', { kind: this.breakable, pos: (pos ?? this.body.p).clone(), item: this }); }
    localHole(hit, rad, body = this.body) { // entry plus the exit on the far wall of a cylinder; returns both in local space
      const iq = q.copy(body.q).invert(), p = hit.point.clone().sub(body.p).applyQuaternion(iq), dl = hit.dir.clone().applyQuaternion(iq), R = body.r, A = dl.x * dl.x + dl.z * dl.z, Bq = p.x * dl.x + p.z * dl.z; const t = A > 1e-5 ? -2 * Bq / A : 9, ex = p.clone().addScaledVector(dl, Math.max(0.01, t)); const thru = Math.abs(ex.y) < body.h / 2 - 0.004; if (thru) { const k = R / Math.hypot(ex.x, ex.z); ex.x *= k; ex.z *= k; } return { p, ex: thru ? ex : null, rad }; }
  }
  const calR = (hit) => (hit.stats?.ammoId === 'bird' ? 0.0013 : hit.stats?.ammoId === 'buck' ? 0.0042 : CALIBERS[hit.stats?.caliber]?.dims.br ?? 0.0045);

  class Bottle extends Item {
    shot(hit, E) { this.smash(hit.point, hit.dir, clamp(E / 900, 0.35, 1.9)); }
    smash(pt, dir, k) {
      const { shape, glass, liq } = this.data, up = this.body.ax.y > 0.6; flying(GLASS[shape], glassD, this, pt, dir, { out: 2.2 + 2.6 * k, fwd: 1.2 + 2.2 * k, up: 1.1, spin: 22, color: glass, yaw: up ? Math.atan2(-dir.x, -dir.z) : 0, e: 0.3, mu: 0.45, land: tinkle });
      for (let i = 0; i < 16 + 16 * k; i++) { const s = glassD.emit(SLIV[i % 5], glass); s.p.copy(pt).add(a.set(rnd(-0.02, 0.02), rnd(-0.03, 0.03), rnd(-0.02, 0.02))); s.v.set(rnd(-1, 1), rnd(-0.3, 1.3), rnd(-1, 1)).multiplyScalar(1.5 + 2.2 * k).addScaledVector(dir, (i % 3 ? 3 : -1.6) * k); s.w.set(rnd(-30, 30), rnd(-30, 30), rnd(-30, 30)); s.e = 0.4; s.mu = 0.4; }
      const cl = col.set(SPLASH[liq]).clone(); fx.splash(this.body.p, dir, cl, Math.round(44 + 26 * k), 2 + 2.6 * k, { r: 0.0042, wet: 0.5, rad: 0.05 }); b.copy(this.body.p); b.y -= SHAPE[shape].H / 2 - 0.004; if (up && S.probe(a.copy(b).setY(b.y - 0.012), 0.001, d) > 0) for (let i = 0; i < 3; i++) fx.splat(a.set(b.x + rnd(-0.05, 0.05), b.y, b.z + rnd(-0.05, 0.05)), Y, rnd(0.18, 0.34), cl, 0.5);
      fx.puff(pt, a.copy(dir).multiplyScalar(0.8), { s0: 0.03, s1: 0.28, life: 0.5, a: 0.22, kind: 2, color: '#b9bdb8', rise: -0.1 }); const p = this.body.p.clone(); this.vanish(); this.broke(p);
    }
  }
  let tinkleT = 0; const tinkle = (s, sp) => { if (sp > 1.4 && ctx.time - tinkleT > 0.07) { tinkleT = ctx.time; bus.emit('breakable:shard', { pos: s.p.clone(), speed: sp }); } };
  class Can extends Item {
    shot(hit, E, mom) { const rad = calR(hit), L = this.localHole(hit, rad); this.prop.hole(this.i, (this.hits - 1) * 2, L.p, rad); if (L.ex) this.prop.hole(this.i, (this.hits - 1) * 2 + 1, L.ex, -rad * 1.3); const J = Math.min(mom * 0.16, this.body.m * 7.5) * rnd(0.75, 1.15); a.copy(hit.dir).multiplyScalar(J); a.y += J * rnd(0.35, 0.75); a.x += J * rnd(-0.18, 0.18); this.body.impulse(a, hit.point); phys.wakeNear(this.body.p, 0.03); if (this.data.wet && this.hits < 3) fx.splash(hit.point, hit.dir, col.set(this.data.wet).clone(), 14, 2.4, { r: 0.0032 }); this.broke(); }
  }
  class Fruit extends Item {
    shot(hit, E) { this.smash(hit.point, hit.dir, clamp(E / 1100, 0.35, 2.4)); }
    smash(pt, dir, k) {
      const f = this.data.fruit, juice = col.set(f === 'melon' ? '#8a1e15' : '#a4621c').clone(), wet = (s, sp, n) => { if (sp > 1) { fx.splat(b.copy(s.p).addScaledVector(n, -s.thin * 0.8), n, 0.1 + sp * 0.035, juice, 0.62); fx.splash(s.p, n, juice, 4, 1.1, { r: 0.0035 }); } };
      const speed = 1.4 + 3.1 * k; flying(CHUNK[f], solidD, this, this.body.p, dir, { out: speed, fwd: 0.8 + 1.7 * k, up: 1.6 + k, spin: 9 + 5 * k, e: 0.12, mu: 0.85, land: wet });
      fx.splash(this.body.p, dir, juice, Math.round(110 + 60 * k), 3.2 + 2.6 * k, { r: 0.0062, wet: 0.62, rad: 0.09 }); fx.splash(pt, a.copy(dir).negate(), juice, 26, 2.6 + k, { r: 0.0045, spread: 0.5 }); for (let i = 0; i < 5; i++) fx.puff(a.copy(this.body.p).add(b.set(rnd(-0.06, 0.06), rnd(-0.05, 0.08), rnd(-0.06, 0.06))), c.set(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).addScaledVector(dir, 1.6 * k), { s0: 0.08, s1: 0.34 + 0.12 * k, life: rnd(0.35, 0.7), a: 0.4, kind: 2, color: f === 'melon' ? '#8c3528' : '#a87a40', rise: -0.5 });
      if (S.probe(a.copy(this.body.p).setY(this.body.p.y - this.body.r - 0.01), 0.001, d) > 0) { b.copy(this.body.p).setY(this.body.p.y - this.body.r); for (let i = 0; i < 3; i++) fx.splat(a.copy(b).add(c.set(rnd(-0.08, 0.08), 0, rnd(-0.08, 0.08))), Y, rnd(0.25, 0.42), juice, 0.7); } const p = this.body.p.clone(); this.vanish(); this.broke(p);
    }
  }
  class Disc extends Item {
    shot(hit, E) { this.smash(hit.point, hit.dir, clamp(E / 900, 0.4, 1.8)); }
    smash(pt, dir, k) { const clay = this.data.disc === 'clay'; flying(CHUNK[this.data.disc], solidD, this, pt, dir, { out: 1.8 + 2 * k, fwd: 1.5 + 2.2 * k, up: 0.9, spin: 26, e: 0.32, mu: 0.5, land: tinkle }); for (let i = 0; i < (clay ? 5 : 3); i++) fx.puff(pt, a.set(rnd(-1, 1), rnd(-0.4, 0.8), rnd(-1, 1)).addScaledVector(dir, 1.5), { s0: 0.04, s1: rnd(0.22, 0.42), life: rnd(0.5, 1.1), a: clay ? 0.5 : 0.35, kind: 2, color: clay ? '#a8653c' : '#c9c5bb', rise: -0.06 }); const p = this.body.p.clone(); this.vanish(); this.broke(p); }
  }
  const leaks = [];
  class Jug extends Item {
    fresh() { this.vol = 1; this.body.m = 5; this.body.im = 0.2; /* a burst jug was made light */ this.holes = []; this.lv(); const i = leaks.indexOf(this); if (i >= 0) leaks.splice(i, 1); }
    lv() { const h = this.body.h, cs = Math.abs(this.body.ax.y), half = h / 2 * cs + this.body.r * Math.sqrt(Math.max(0, 1 - cs * cs)); this.y = this.body.p.y - half + 0.008 + (2 * half - 0.034) * this.vol; level.setX(this.i, this.y); level.needsUpdate = true; }
    shot(hit, E, mom) {
      const rad = calR(hit), L = this.localHole(hit, rad), full = this.vol > 0.35; this.prop.hole(this.i, (this.hits - 1) * 2, L.p, rad); this.holes.push({ p: L.p, r: rad, t: 0 }); if (L.ex) { this.prop.hole(this.i, (this.hits - 1) * 2 + 1, L.ex, rad * 1.5); this.holes.push({ p: L.ex, r: rad * 1.4, t: 0 }); } if (this.holes.length > 8) this.holes.splice(0, 2); if (!leaks.includes(this)) leaks.push(this);
      if (full && E > 1100) { // hydraulic burst: the shell jumps and most of the water leaves at once
        const k = clamp(E / 2200, 0.6, 1.8); fx.splash(this.body.p, hit.dir, fx.WATER, 190, 3.6 + 2.2 * k, { r: 0.0068, wet: 0.36, rad: 0.09, spread: 0.85 }); for (let i = 0; i < 6; i++) fx.puff(a.copy(this.body.p).add(b.set(rnd(-0.08, 0.08), rnd(-0.1, 0.14), rnd(-0.08, 0.08))), c.set(rnd(-1.4, 1.4), rnd(0.4, 2), rnd(-1.4, 1.4)).addScaledVector(hit.dir, 2), { s0: 0.12, s1: 0.6, life: rnd(0.4, 0.8), a: 0.42, kind: 2, color: '#c5cdce', rise: -0.7 }); this.vol *= 0.18; this.body.m = 0.5; this.body.im = 2; a.copy(hit.dir).multiplyScalar(0.55 * k); a.y += 0.95 * k; this.body.impulse(a, b.copy(hit.point).setY(this.body.p.y - 0.05)); for (let i = 0; i < 4; i++) fx.splat(a.copy(this.home).add(b.set(rnd(-0.12, 0.12), -0.15, rnd(-0.06, 0.06))), Y, 0.3, fx.WATER, 0.4); this.broke();
      } else { fx.splash(hit.point, a.copy(hit.dir).negate(), fx.WATER, 22, 2.4, { r: 0.0035, wet: 0.3 }); if (this.hits === 1) this.broke(); if (!full) { a.copy(hit.dir).multiplyScalar(Math.min(mom * 0.12, 0.8)); a.y += 0.3; this.body.impulse(a, hit.point); } } this.lv();
    }
    leak(dt) { let flow = 0; for (const h of this.holes) { h.t += dt; a.copy(h.p).applyQuaternion(this.body.q); c.copy(a); c.y *= 0.05; c.normalize(); a.add(this.body.p); const head = this.y - a.y; if (head <= 0.002) continue; const v = Math.sqrt(2 * 9.81 * head) * 0.92; flow += 3.14 * h.r * h.r * v * 0.62; b.copy(c).multiplyScalar(v).add(this.body.v); fx.stream(a.addScaledVector(c, 0.001), b, h.r * 0.82); } if (flow > 0) { this.vol = Math.max(0, this.vol - flow * dt / 0.005 * 1.7); this.touch(); } this.lv(); }
  }
  class Vessel extends Item {
    fresh() { this.fuse = -1; this.jet = null; this.burn = 0; this.prop.tint(this.i, 0, '#fff'); }
    shot(hit, E) {
      if (this.burn > 0) { a.copy(hit.dir).multiplyScalar(this.body.m * 0.8); a.y += this.body.m * 0.3; this.body.impulse(a, hit.point); return { zone: 'корпус' }; } const rad = calR(hit), L = this.localHole(hit, rad); this.prop.hole(this.i, this.hits - 1, L.p, rad);
      if (!this.jet) { this.jet = { p: L.p, n: V(L.p.x, 0.12 * this.body.r, L.p.z).normalize(), lit: false }; this.fuse = this.data.fuse; } if (hit.stats?.ammo?.tracer || E > 1200 || this.hits > 1) { this.jet.lit = true; this.fuse = Math.min(this.fuse, 1.15); } if (this.hits > 3) this.fuse = Math.min(this.fuse, 0.05); return { zone: 'пробит' };
    }
    tick(dt) {
      if (this.jet && this.fuse > 0) { this.fuse -= dt; const j = this.jet; if (!j.lit && this.fuse < this.data.fuse * 0.55) j.lit = true; b.copy(j.n).applyQuaternion(this.body.q); a.copy(j.p).applyQuaternion(this.body.q).add(this.body.p); j.acc = (j.acc ?? 0) + dt * 46; while (j.acc > 1) { j.acc--; c.copy(b).multiplyScalar(rnd(7, 10)).add(d.set(rnd(-0.5, 0.5), rnd(-0.5, 0.5), rnd(-0.5, 0.5))); fx.puff(d.copy(a).addScaledVector(b, rnd(0, 0.12)), c, j.lit ? { s0: 0.03, s1: rnd(0.16, 0.34), life: rnd(0.16, 0.34), a: 0.95, kind: 1, rise: 1.5 } : { s0: 0.02, s1: rnd(0.2, 0.36), life: rnd(0.25, 0.5), a: 0.2, kind: 2, color: '#b9bebd', rise: 0 }); } if (j.lit) { glow = 1; fx.glowPos.copy(a).addScaledVector(b, 0.3); } if (this.fuse <= 0) this.boom(); }
      if (this.burn > 0) { this.burn -= dt; if (Math.random() < dt * 9) fx.puff(a.copy(this.body.p).add(d.set(rnd(-0.1, 0.1), 0.2, rnd(-0.1, 0.1))), c.set(0, rnd(0.4, 0.9), 0), { s0: 0.12, s1: rnd(0.5, 0.9), life: rnd(1.2, 2.4), a: 0.34, kind: this.burn > 5 && Math.random() < 0.5 ? 1 : 0, color: '#35312d', rise: 0.8 }); }
    }
    boom() { this.fuse = -1; this.jet = null; this.burn = 9; this.touch(); const p = this.body.p.clone(), k = this.data.power; this.prop.tint(this.i, 0, '#2a2320'); this.body.v.set(rnd(-1.2, 1.2), rnd(6.5, 8.5), rnd(-1.8, 0.2)); this.body.w.set(rnd(-7, 7), rnd(-3, 3), rnd(-7, 7)); this.body.wake(); fx.explosion(p, k); this.broke(p); blast(p, 3.1 * k, this); }
  }
  const later = [];
  function blast(p, R, src) {
    for (const it of items) { if (it === src || it.gone) continue; const dist = it.body.p.distanceTo(p); if (dist > R) continue; const k = 1 - dist / R, dir = it.body.p.clone().sub(p).normalize(); later.push({ t: dist / 90, f: () => { if (it.gone) return; it.touch(); if (it.smash) it.smash(a.copy(it.body.p).addScaledVector(dir, -0.03).clone(), dir, 0.5 + k); else if (it instanceof Vessel) { if (it.burn <= 0 && it.fuse < 0) { it.fuse = 0.35; it.jet = { p: V(0, 0.1, it.body.r), n: V(0, 0, 1), lit: true }; } } else { const mm = it.body.m * (2 + 6 * k); a.copy(dir).multiplyScalar(mm); a.y += mm * 0.7; it.body.impulse(a, b.copy(it.body.p).add(c.set(rnd(-0.03, 0.03), -0.03, 0))); } } }); }
    for (const t of tyres) { a.copy(t.position).sub(p); const l = a.length(); if (l < R * 1.6) t.push(a.multiplyScalar(5 / (l * (0.4 + l))), rnd(-3, 3)); } if (gel.group.position.distanceTo(p) < R * 1.4) gel.push(rnd(-3, 3), -3, 3);
    const pl = ctx.player, dd = pl ? pl.position.distanceTo(p) : 99, kk = clamp(1.6 / (1 + dd * 0.16)); if (pl?.shake) pl.shake(kk); else if (pl?.kick) { pl.kick.pitch += 0.02 * kk; pl.kick.roll += rnd(-0.02, 0.02) * kk; } bus.emit('explosion', { pos: p.clone(), power: R });
  }

  // placement
  const BOT = [['beer', 'green', 'lager'], ['wine', 'wine', 'wine'], ['beer', 'brown', 'velvet'], ['vodka', 'clear', 'spirit'], ['beer', 'green', 'lager'], ['wine', 'wine', 'wine'], ['beer', 'brown', 'dark'], ['beer', 'brown', 'velvet'], ['vodka', 'clear', 'spirit'], ['beer', 'green', 'lager'], ['beer', 'brown', 'dark'], ['vodka', 'clear', 'spirit']], GC = { green: '#164a22', brown: '#4a1f07', clear: '#4d5c58', wine: '#1c3517' };
  BOT.forEach(([shape, glass, lab], i) => { const s = SHAPE[shape], liq = shape === 'beer' ? (glass === 'brown' ? 'dark' : 'beer') : shape, it = new Bottle('bottle', bottleProp[shape], { r: s.R, h: s.H, m: s.m, mu: 0.45 }, bottlesAt[i].clone().add(V(0, s.H / 2, r.range(-0.015, 0.015))), { yaw: r.range(-0.35, 0.35) + (shape === 'wine' ? 0 : s.lab[2] / 4), data: { shape, glass: GC[glass], liq } }); it.prop.tint(it.i, 0, LIQ[liq]); it.prop.tint(it.i, 2, GC[glass]); it.prop.setCell(it.i, lab); });
  const can = (k, lab, x, y, z, group, wet) => { const [R, H, M] = TIN[k], it = new Can('can', tinProp[k], { r: R, h: H, m: M, e: 0.28, mu: 0.42 }, V(x, y + H / 2, z), { yaw: r.range(-0.6, 0.6) - Math.PI / 2, group, data: { wet } }); it.prop.setCell(it.i, lab); return it; };
  const px = wx0 + 0.3; for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) can('tall', ['stew', 'beans', 'stew', 'peas', 'beans', 'stew'][row * 3 - (row > 1 ? 1 : 0) + i], px + (i - (2 - row) / 2) * 0.0805, wTop + row * 0.11, wz, 'pyramid');
  can('low', 'milk', wx0 + 0.82, wTop, wz, null, '#d9d2bd'); can('low', 'milk', wx0 + 0.95, wTop, wz + 0.01, null, '#d9d2bd'); can('tall', 'paint', wx0 + 2.42, wTop, wz); can('tall', 'peas', wx0 + 2.22, wTop, wz, null, '#8a8a4a'); for (let i = 0; i < 3; i++) can('flat', 'sprats', wx0 + 2.02, wTop + i * 0.034, wz, 'sprats');
  for (const x of [1.22, 1.44, 1.7]) { const it = new Jug('jug', jugProp, { r: 0.08, h: 0.3, m: 5, mu: 0.6 }, V(wx0 + x, wTop + 0.15, wz), { yaw: r.range(-0.4, 0.4) }); jugProp.setCell(it.i, 'water'); }
  const fr = (f, x, y, z, yaw) => new Fruit('melon', fruitProp[f], { r: f === 'melon' ? 0.112 : 0.1, m: 4, e: 0.1, mu: 0.8 }, V(x, y + (f === 'melon' ? 0.111 : 0.0985), z), { yaw, points: 2, data: { fruit: f } }); const top2 = cy1 + 0.904; fr('melon', 12.9, top2, -11.35, 0.6); fr('pumpkin', 13.18, top2, -11.36, 0.2); fr('pumpkin', 13.86, gh(13.86, -11.2) + 0.904, -11.2, 2); fr('melon', 13.44, gh(13.42, -10.45) + 0.452, -10.45, 2.2);
  const stand = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.1, 0, 0)); const disc = (k, x, y) => { const R = k === 'clay' ? 0.054 : 0.118; new Disc('clay', discProp[k], { r: R, h: 0.02, m: 0.1 }, V(x, y + R, 0.018).applyMatrix4(rackM), { rot: stand.clone(), points: 2, data: { disc: k, fixed: true } }); }; for (let i = 0; i < 4; i++) disc('plate', -0.6 + i * 0.4, rails[0]); for (let i = 0; i < 6; i++) disc('clay', -0.65 + i * 0.26, rails[1]); for (let i = 0; i < 5; i++) disc('clay', -0.56 + i * 0.28, rails[2]);
  new Vessel('barrel', drumProp, { r: 0.288, h: 0.88, m: 24, e: 0.25, mu: 0.5 }, V(10.15, gh(10.15, -12.1) + 0.44, -12.1), { yaw: 0.9, points: 5, data: { fuse: 2.6, power: 1.15 } }); new Vessel('barrel', tankProp, { r: 0.15, h: 0.46, m: 13, e: 0.3, mu: 0.5 }, V(12.3, ped + 0.184 + 0.23, -10.45), { yaw: 1.4, points: 5, data: { fuse: 2.2, power: 0.85 } });
  phys.list.forEach((x) => { if (x.h === 0.02) x.off = true; });

  // gelatin
  const gelPos = V(11.3, gh(11.3, -10.7) + 0.87 + 0.077, -10.7), gel = createGel(ctx, gelPos, 0.5); gel.mesh.userData.ownHoles = true; world.addShootable(gel.mesh, { surface: 'flesh', thickness: 0.4, target: null });
  const gelT = T.add({ kind: 'breakable', breakable: 'gel', id: 'gel', name: LABEL.gel, position: gelPos, distance: 11, active: true, gel, onHit(hit) { const w = gel.hit(hit); fx.splash(hit.point, a.copy(hit.dir).negate(), col.set('#a87a3a').clone(), 5, 1.6, { r: 0.002, wet: 0.2 }); T.lastGel = { ...w, stats: hit.stats, energy: hit.energy }; T.report(gelT, hit, { zone: w.through ? `навылет · ${w.cavityMm} мм` : `${w.depthCm} см · ${w.cavityMm} мм`, points: 1 }); }, reset() { gel.reset(); } }); gel.mesh.userData.target = gelT; T.gel = gelT;
  S.box(gelPos.x, gelPos.y, gelPos.z, 0.076, 0.076, 0.205, 0.5);

  // tyres on ropes: spherical pendulum plus twist
  const tyres = [], tyreMesh = new THREE.InstancedMesh(K.tyre(), new THREE.MeshStandardMaterial({ map: K.tyreTexture(), roughness: 0.88 }), 2), ropeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0085, 0.0085, 1, 7, 1), new THREE.MeshStandardMaterial({ color: '#8a7650', roughness: 0.95 }), 4); tyreMesh.material.bumpMap = tyreMesh.material.map; tyreMesh.material.bumpScale = 3; for (const x of [tyreMesh, ropeMesh]) { x.boundingSphere = region; x.castShadow = x.receiveShadow = true; root.add(x); }
  world.addShootable(tyreMesh, { surface: 'rubber', thickness: 0.03, target: { kind: 'breakable', group: true, onHit: (h) => tyres[h.instanceId]?.onHit(h) } });
  for (const [i, tx] of [gx - 0.62, gx + 0.68].entries()) {
    const A = V(tx, gy + 2.62, gz), L = 1.12 + i * 0.12, p = V(tx, A.y - L, gz), v = V(), P0 = p.clone(); let tw = i ? 0.35 : -0.25, tw0 = tw, wv = 0, awake = true;
    const t = T.add({ kind: 'breakable', breakable: 'tyre', id: `tyre-${i}`, name: LABEL.tyre, position: p, distance: 16, active: true, push(J, tq) { v.add(J); wv += tq; awake = true; }, reset() { p.copy(P0); v.set(0, 0, 0); wv = 0; tw = tw0; awake = true; },
      onHit(hit) { const mom = (hit.stats?.ammo?.mass ?? 0.008) * (hit.velocity ?? 350); a.copy(hit.dir).multiplyScalar(clamp(mom / 18, 0.03, 0.9)); /* 9 kg of rubber that the bullet leaves with half its momentum */ a.y *= 0.2; const tq = ((hit.point.x - p.x) * hit.dir.z - (hit.point.z - p.z) * hit.dir.x) * -mom * 0.9; t.push(a, clamp(tq, -5, 5)); T.report(t, hit, { zone: LABEL.tyre, points: 1 }); },
      update(dt) {
        if (!awake) return; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let k = 0; k < n; k++) { v.y -= 9.81 * h; v.multiplyScalar(1 - 0.32 * h); p.addScaledVector(v, h); c.copy(p).sub(A); const l = c.length(); c.divideScalar(l); p.copy(A).addScaledVector(c, L); v.addScaledVector(c, -v.dot(c)); wv += (-(tw - tw0) * 1.1 - wv * 0.35) * h; tw += wv * h; }
        c.copy(A).sub(p).normalize(); q.setFromUnitVectors(Y, c).multiply(q2.setFromAxisAngle(Y, tw)); m.compose(p, q, one); tyreMesh.setMatrixAt(i, m); tyreMesh.instanceMatrix.needsUpdate = true;
        // rope: a loop round the tread, then up to the beam
        for (let s = 0; s < 2; s++) { a.copy(p).addScaledVector(c, s ? 0.19 : 0.325); b.copy(s ? p : A); if (s) b.addScaledVector(c, 0.34); d.copy(b).sub(a); const len = d.length(); q.setFromUnitVectors(Y, d.normalize()); if (s) a.z += 0.105; m.compose(d.multiplyScalar(len / 2).add(a), q, ropeS.set(1, len, 1)); ropeMesh.setMatrixAt(i * 2 + s, m); } ropeMesh.instanceMatrix.needsUpdate = true; if (v.lengthSq() < 1e-6 && Math.abs(wv) < 1e-3 && Math.abs(tw - tw0) < 1e-3) awake = false;
      } }); tyres.push(t); t.update(0.001);
  }

  // ---------------------------------------------------------------- loop
  let glow = 0; bus.on('targets:reset', () => { glassD.clear(); solidD.clear(); fx.clear(); later.length = 0; });
  T.breakables = { items, gel, fx, phys, glassD, solidD, blast };
  T.onUpdate((dt) => {
    dt = Math.max(0, dt); // the first animation frame can carry a negative step
    if (dt > 0) {
      for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f();
      if (phys.step(dt)) for (const it of items) if (!it.gone && !it.body.off && it.body.moved) { it.draw(); if (it.body.asleep) it.body.moved = false; if (groups.get(it.grp).t <= 0) it.touch(); }
      glow = 0; for (const it of items) it.tick?.(dt); fx.glow = glow;
      for (const g of groups.values()) if (g.t > 0) { if (g.list.some((x) => !x.gone && !x.body.off && !x.body.asleep && x.body.v.lengthSq() > 0.05)) continue; if ((g.t -= dt) <= 0) for (const it of g.list) it.place(); }
      fx.beginStreams(); for (const j of leaks) if (!j.gone) j.leak(dt); fx.endStreams();
      glassD.update(dt); solidD.update(dt); glassD.mesh.visible = glassD.live > 0; solidD.mesh.visible = solidD.live > 0; for (const t of tyres) t.update(dt);
    }
    gel.update(dt); fx.update(dt);
  });
}
