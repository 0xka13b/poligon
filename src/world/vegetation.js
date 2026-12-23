// Vegetation: placement, grass and litter patches, mesh trees near the player, impostor forest around (vegetation-forest.js).
import * as THREE from 'three';
import { rng, fbm2, smooth } from '../core/math.js';
import { LAYOUT as L } from './layout.js';
import { groundHeight, trenchDist } from './heightfield.js';
import { forestDensity, NEAR } from './terrain-surface.js';
import { groundUniforms } from './terrain.js';
import { grassAtlas, treeAtlas } from './vegetation-atlas.js';
import { buildTrees } from './vegetation-trees.js';
import { buildGrass } from './vegetation-grass.js';
import { bakeForest, buildForest, buildTreeShadows, COLUMN, STAND, SOFT_GLSL } from './vegetation-forest.js';

/** where a mesh hands over to its impostor, by model */
const LOD = [92, 92, 92, 92, 92, 92, 80, 80, 260, 260, 62, 62, 92], B = L.bounds, SIN = Math.sin, COS = Math.cos;

const TREE_PARS = /* glsl */`attribute vec4 aTint; attribute float aLod; varying vec4 vTree; varying float vKeep; uniform float uTime; uniform vec3 uWind;`;
function treeMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaToCoverage: true }); m.name = 'trees'; m.customProgramCacheKey = () => 'veg-trees2';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: groundUniforms.uTime, uWind: groundUniforms.uWind });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + TREE_PARS + SOFT_GLSL.slice(SOFT_GLSL.indexOf('float lodFade'))).replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
 vTree=aTint;vKeep=1.;
 #ifdef USE_BATCHING
 {vec3 o=batchingMatrix[3].xyz;vKeep=lodFade(distance(cameraPosition.xz,o.xz),aLod);mat3 R=mat3(batchingMatrix);float s2=dot(R[1],R[1]),y=transformed.y,ph=o.x*.37+o.z*.61,w=length(uWind.xz);
  float sway=(.5+.5*sin(uTime*.9+ph))*.6+.25*sin(uTime*1.7+ph*2.);vec3 d=vec3(uWind.x,0.,uWind.z)*sway*.0009*y*y*.35*smoothstep(0.,.15,aTint.a);
  float f=max(0.,aTint.a-.3);vec3 wp=transformed*2.1+ph;d+=vec3(sin(uTime*3.1+wp.x+wp.y),sin(uTime*2.6+wp.z)*.6,cos(uTime*2.8+wp.z+wp.y))*f*min(w*.014,.09);transformed+=transpose(R)*d/s2;}
 #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTree; varying float vKeep;\n' + SOFT_GLSL)
      .replace('#include <map_fragment>', 'vec4 tx=texture2D(map,vMapUv);bool fol=vTree.a>.28;vec2 px=dFdx(vMapUv)*2048.,py=dFdy(vMapUv)*2048.;diffuseColor=vec4(pow(tx.rgb,vec3(2.2))*vTree.rgb,a2c(erode(fol?softA(tx.a,px,py):1.,vKeep)));')
      .replace('#include <normal_fragment_maps>', 'if(fol)normal=normalize(vNormal);')
      .replace('#include <aomap_fragment>', 'float cr=clamp(vTree.r,.35,1.);reflectedLight.indirectDiffuse*=cr;if(fol){reflectedLight.indirectSpecular*=.25*cr;reflectedLight.directSpecular*=.4;}');
  };
  return m;
}

export async function buildVegetation(ctx) {
  const T = (ctx.vegLog = {}); let t0 = performance.now(); const lap = (k) => { const t = performance.now(); T[k] = Math.round(t - t0); t0 = t; };
  const { renderer, world } = ctx, root = new THREE.Group(), r = rng(404); root.name = 'vegetation'; world.root.add(root);
  const gTex = grassAtlas(renderer), tTex = treeAtlas(renderer); lap('atlas');
  const trees = buildTrees(); for (const t of trees) { t.geometry.setAttribute('aTint', t.geometry.getAttribute('color')); t.geometry.deleteAttribute('color'); }
  trees.forEach((t, k) => t.geometry.setAttribute('aLod', new THREE.BufferAttribute(new Float32Array(t.geometry.attributes.position.count).fill(LOD[k]), 1)));
  lap('models'); const atlas = bakeForest(renderer, trees, tTex); lap('bake');

  // ---- placement
  const items = [], s = [], near = (x, z) => Math.hypot(Math.max(B.x[0] - x, x - B.x[1], 0), Math.max(B.z[0] - z, z - B.z[1], 0));
  const blocked = (x, z, m) => { for (const c of world.colliders) { const dx = x - c.center[0], dz = z - c.center[2], u = dx * c.cos - dz * c.sin, v = dx * c.sin + dz * c.cos; if (Math.abs(u) < c.half[0] + m && Math.abs(v) < c.half[2] + m) return true; } return false; };
  const open = (x, z, m) => { world.groundSample(x, z, s); return s[0] < 0.4 && s[1] < 0.62 && trenchDist(x, z) > 2.5 && !blocked(x, z, m); };
  const add = (k, x, z, sc, tilt = 0, deep = 0) => { const v = r.range(0.8, 1.14), warm = r(); items.push({ k, x, z, y: groundHeight(x, z), sc, a: r() * 6.283, tilt, tl: r() * 6.283, d: near(x, z), deep, tone: [v * (0.96 + 0.1 * warm), v, v * (1.02 - 0.12 * warm)] }); };
  // stands of pine and birch by place; the outer rows are younger, lower and thicker, with brush under them
  const species = (x, z, d) => { const p = fbm2(x * 0.018 + 5, z * 0.018, 3, 91) + (r() - 0.5) * 0.35; if (d < 0.75 && r() < 0.4) return r.pick([6, 7, 6, 1]); return p > -0.06 ? r.pick([3, 4, 5, 12, 4, 12, 3]) : r.pick([0, 1, 2, 0, 2, 7]); };
  const field = (x0, x1, z0, z1, step, skip) => { for (let z = z0; z < z1; z += step) for (let x = x0; x < x1; x += step) { const px = x + r() * step * 0.95, pz = z + r() * step * 0.95, k = r(); if (skip(px, pz)) continue; const d = forestDensity(px, pz); if (k > d) continue; if (step < 6 && !open(px, pz, 1.2)) continue; const old = fbm2(px * 0.03, pz * 0.03, 2, 61); add(species(px, pz, d), px, pz, (0.95 + 0.3 * old) * r.range(0.78, 1.16) * (d < 0.5 ? 0.85 : 1), 0, smooth((d - 0.55) / 0.4)); } };
  const inN = (x, z) => near(x, z) < 96, mid = (x, z) => near(x, z) < 300 || (Math.abs(x) < 210 && z > -960 && z < 0);
  field(B.x[0] - 96, B.x[1] + 96, B.z[0] - 96, B.z[1] + 96, 5.1, (x, z) => !inN(x, z)); field(-390, 400, -960, 370, 7.4, (x, z) => inN(x, z) || !mid(x, z));
  for (let z = -470; z < 250; z += 4.6) for (let x = -250; x < 270; x += 4.6) { const px = x + r() * 4.4, pz = z + r() * 4.4, k = r(); if (near(px, pz) > 190) continue; const d = forestDensity(px, pz); if (d < 0.12 || k > (d < 0.85 ? 0.8 : 0.34) || !open(px, pz, 1)) continue; add(r.pick(d < 0.85 ? [10, 11, 11, 6, 7, 11] : [11, 10, 6]), px, pz, r.range(0.55, 1.3) * (d > 0.85 ? 0.85 : 1), 0, 0.6 * smooth((d - 0.55) / 0.4)); }
  // far hills: whole stands on one card
  const stands = []; for (let z = -1880; z < 480; z += 13) for (let x = -1000; x < 1000; x += 24) { const px = x + r.range(0, 22), pz = z + r.range(0, 12), k = r(); if (mid(px, pz)) continue; const d = Math.min(forestDensity(px - 13, pz), forestDensity(px + 13, pz)); if (d < 0.2 || k > d * 1.25) continue; const p = fbm2(px * 0.009 + 5, pz * 0.009, 3, 91) + (r() - 0.5) * 0.3, v = r.range(0.84, 1.12); stands.push({ x: px, y: groundHeight(px, pz) - 0.8, z: pz, size: STAND.height * r.range(0.78, 1.12), col: STAND.first + (p > 0.02 ? r.int(0, 2) : p > -0.2 ? r.int(3, 5) : r.int(6, 7)), yaw: r() * 6.283, lod: 0, deep: 0.85, tone: [v * r.range(0.97, 1.06), v, v * r.range(0.9, 1)] }); }
  // loners on the open ground: a birch clump by the kill house, survivors and shattered trunks on the battlefield
  for (const [k, x, z, sc] of [[1, -73, -62, 1], [0, -76.5, -58, 1.05], [7, -70.5, -66, 1], [2, -77, -8, 1], [7, -74, -3, 0.9], [0, 96, 12, 1], [1, 93.5, 17, 0.95], [6, -72, -92, 1], [6, -44, -88, 1.2], [6, -39, -92, 0.8], [1, -50, -104, 0.95], [0, -34, -112, 0.9], [7, 33, -120, 1], [6, 94, -46, 1.1], [1, 96, -98, 0.9], [7, 91, -33, 0.7],
    [8, 45, -52, 1], [9, 50.5, -68, 1], [8, 63, -56, 1.15], [9, 70.5, -86, 0.9], [8, 82, -87, 1.1], [9, 41.5, -108, 1], [8, 57.5, -92, 0.8], [9, 87.5, -58, 0.85], [8, 38, -74, 1.1], [9, 73, -29, 1.05], [8, 53.5, -106, 1.2], [9, 34, -44, 0.9]]) if (!blocked(x, z, 1)) add(k, x, z, sc, k > 7 ? r.range(0.02, 0.2) : 0);
  const nTree = items.length;
  for (let i = 0; i < 1500 && items.length < nTree + 330; i++) { const x = r.range(-150, 168), z = r.range(-200, 130); if (Math.abs(x) < 24 || near(x, z) > 70 || !open(x, z, 0.9)) continue; world.groundSample(x, z, s); if (s[2] < 0.45 || s[4] < 0.24) continue; const w = fbm2(x * 0.06, z * 0.06, 2, 14); if (w < 0.08 - forestDensity(x, z) * 0.3) continue; add(r.pick([10, 11]), x, z, r.range(0.6, 1.2)); }
  lap('place');

  // ---- mesh trees (one batched draw) with proxies for bullets and feet
  const meshy = items.filter((t) => t.d < LOD[t.k] + 2), nv = trees.reduce((a, t) => a + t.geometry.attributes.position.count, 0), ni = trees.reduce((a, t) => a + t.geometry.index.count, 0);
  const batch = new THREE.BatchedMesh(meshy.length, nv, ni, treeMaterial(tTex)), ids = trees.map((t) => batch.addGeometry(t.geometry)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  for (const t of meshy) { t.id = batch.addInstance(ids[t.k]); Q.setFromAxisAngle(UP, t.a); if (t.tilt) Q.premultiply(Q2.setFromAxisAngle(AX.set(COS(t.tl), 0, SIN(t.tl)), t.tilt)); batch.setMatrixAt(t.id, M.compose(P.set(t.x, t.y, t.z), Q, S.setScalar(t.sc))); batch.setColorAt(t.id, col.setRGB(...t.tone)); batch.setVisibleAt(t.id, false); t.on = false; }
  batch.receiveShadow = true; batch.name = 'trees'; batch.sortObjects = false; root.add(batch); lap('batch');
  // one merged mesh with a BVH: a ray costs the same for ten trunks or a thousand. Layer 31 is never drawn, world.raycast sees every layer.
  const solid = meshy.filter((t) => t.k < 10 && t.d < 60), SD = 8, tp = new Float32Array(solid.length * SD * 6), ti = [];
  solid.forEach((t, i) => { const g = trees[t.k], R = g.r0 * t.sc, h = Math.min(9, g.H * 0.6 * t.sc), lean = SIN(t.tilt) * h, b = i * SD * 2; for (let k = 0; k < SD; k++) { const c = COS(k / SD * 6.283), n = SIN(k / SD * 6.283), o = (b + k) * 3, q = o + SD * 3; tp[o] = t.x + c * R; tp[o + 1] = t.y - 0.2; tp[o + 2] = t.z + n * R; tp[q] = t.x + c * R * 0.62 - SIN(t.tl) * lean; tp[q + 1] = t.y + h; tp[q + 2] = t.z + n * R * 0.62 + COS(t.tl) * lean; const u = b + k, v = b + (k + 1) % SD; ti.push(u, u + SD, v, v, u + SD, v + SD); } if (t.d < 3) world.addCollider({ center: [t.x, t.y + 1.5, t.z], half: [R * 0.9, 2, R * 0.9], plant: true }); });
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setIndex(ti); const trunks = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); trunks.layers.set(31); trunks.name = 'trunks'; root.add(trunks); world.addShootable(trunks, { surface: 'wood', thickness: 0.22 }); T.trunks = solid.length;

  // ---- impostor forest and its shadows
  const far = items.filter((t) => t.k in COLUMN).map((t) => ({ x: t.x, y: t.y - 0.12, z: t.z, size: atlas.frame[t.k] * t.sc, col: COLUMN[t.k], yaw: t.a, lod: t.id === undefined ? 0 : LOD[t.k], deep: t.deep, tone: t.tone, d: t.d, k: t.k }));
  buildForest([...far, ...stands], atlas, root, (B.x[0] + B.x[1]) / 2, (B.z[0] + B.z[1]) / 2); buildTreeShadows(far.filter((t) => t.d < (t.k < 10 || t.k > 11 ? 110 : 40)), atlas, root, ctx.env?.sunDir ?? new THREE.Vector3(0.5, 0.7, 0.5)); lap('forest');

  // ---- grass
  const cl = []; for (let i = 0; i < 30000 && cl.length < 13000 * 4; i++) { const lane = r() < 0.5, x = lane ? r.range(-46, 46) : r.range(-230, 250), z = lane ? -158 - 660 * r() ** 1.5 : r.range(-330, 190), nx = Math.max(NEAR.x + 3 - x, x - NEAR.x - NEAR.size + 3), nz = Math.max(NEAR.z + 3 - z, z - NEAR.z - NEAR.size + 3); if (Math.max(nx, nz) < 0) continue; world.groundSample(x, z, s); if (s[2] * (1 - s[3]) < r.range(0.25, 0.8)) continue; const h = Math.max(0.16, s[4]) * r.range(0.9, 1.5); cl.push(x, z, groundHeight(x, z) - 0.03, h); }
  const grass = buildGrass(ctx, gTex, root, new Float32Array(cl)); lap('grass'); T.trees = nTree; T.meshTrees = meshy.length; T.shrubs = items.length - nTree; T.impostors = far.length; T.stands = stands.length; T.treeTris = trees.map((t) => t.geometry.index.count / 3);

  // ---- where props stand nothing grows (rasterised from the colliders once everything is placed)
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g2 = cv.getContext('2d'), mask = new THREE.CanvasTexture(cv); mask.flipY = false; mask.generateMipmaps = false; mask.minFilter = mask.magFilter = THREE.LinearFilter; groundUniforms.tMask.value = mask;
  const F = L.firingLine, slab = { x0: F.x[0] - 0.35, x1: F.x[1] + 0.35, z0: F.z[0] - 0.8, z1: F.z[1] + 0.4, surface: 'concrete' }; world.surfaceZones?.push(slab);
  const drawMask = () => { g2.setTransform(1, 0, 0, 1, 0, 0); g2.fillStyle = '#000'; g2.fillRect(0, 0, 1024, 1024); g2.fillStyle = '#fff'; const k = 1024 / NEAR.size; g2.fillRect((slab.x0 - NEAR.x) * k, (slab.z0 - NEAR.z) * k, (slab.x1 - slab.x0) * k, (slab.z1 - slab.z0) * k); for (const c of world.colliders) { if (c.plant || c.center[1] - c.half[1] > groundHeight(c.center[0], c.center[2]) + 0.4) continue; g2.setTransform(COS(c.yaw) * k, -SIN(c.yaw) * k, SIN(c.yaw) * k, COS(c.yaw) * k, (c.center[0] - NEAR.x) * k, (c.center[2] - NEAR.z) * k); g2.fillRect(-c.half[0], -c.half[2], c.half[0] * 2, c.half[2] * 2); } mask.needsUpdate = true; };
  drawMask(); let count = world.colliders.length, timer = 0; const last = new THREE.Vector3(1e9, 0, 0);
  const update = (dt) => {
    if ((timer -= dt) < 0) { timer = 1; if (world.colliders.length !== count) { count = world.colliders.length; drawMask(); } }
    const p = ctx.camera.position; if (last.distanceToSquared(p) > 4) { last.copy(p); for (const t of meshy) { const on = Math.hypot(t.x - p.x, t.z - p.z) < LOD[t.k] + 2; if (on !== t.on) batch.setVisibleAt(t.id, (t.on = on)); } }
    grass.update(ctx.settings.data.quality === 'low');
  };
  world.onUpdate(update); ctx.vegetation = { grass, update };
}
