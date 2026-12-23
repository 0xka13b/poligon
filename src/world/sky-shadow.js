// Four concentric sun-shadow cascades in one 2x2 atlas owned by one DirectionalLight (one light, one sampler, no recompiles):
//   0 gun box  +-1.05 m (1 mm texels at 2048): crisp self-shadowing of the weapon, plus whatever the world casts on it
//   1 near     +-9 m    (9 mm)      2 mid +-42 m (4 cm)      3 far +-170 m (17 cm): long golden-hour shadows
// All share the light axis and depth range, so 1..3 are a scale+offset of cascade 0's coordinates (see envCascadeShadow in sky-fog.js).
// The small ones are drawn every frame. The others keep their picture (and the origin it was drawn from) until the view leaves it or it gets old, one per frame at most.
import * as THREE from 'three';
import { CASCADE, CASCADE_INFO, CASCADE_Z } from './sky-fog.js';
export const BODY_LAYER = 5; // casts the player's own shadow but is never drawn
const RADIUS = [1.05, 9, 42, 170], AHEAD = [0.42, 5, 26, 110], DEPTH = 520;
const EVERY = { low: [1, 2, 6, 0], medium: [1, 1, 4, 12], high: [1, 1, 3, 9], ultra: [1, 1, 2, 6] }; // frames between redraws of a cascade that has not moved
const SMALL = [0.5, 0.012, 0.10, 0.25];   // casters with a smaller radius leave no visible mark at that texel size
const frustumTest = THREE.Frustum.prototype.intersectsObject;
export function setupCascades(renderer, sun, camera, getBody) {
  const S = sun.shadow, cams = RADIUS.map((r) => new THREE.OrthographicCamera(-r, r, r, -r, 0, DEPTH)), fr = RADIUS.map(() => new THREE.Frustum()), vp = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => new THREE.Vector4(x, y, 1, 1));
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), F = new THREE.Vector3(), Q = new THREE.Quaternion(), B = new THREE.Matrix4(), PS = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), old = new THREE.Vector3(), rect = new THREE.Vector4(), v = new THREE.Vector3(), M = new THREE.Matrix4();
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const at = RADIUS.map(() => ({ x: 0, y: 0, z: 0, age: 1e3, stale: true })), list = [0, 1, 2, 3]; let count = 4, drawn = 4, every = EVERY.high;
  for (const c of cams) { c.updateProjectionMatrix(); c.layers.enable(1); c.layers.enable(BODY_LAYER); }
  const layers = cams[0].layers, LAYERS = layers.mask;

  // --- what a cascade has to draw: large enough to matter and really inside the box (a merged or instanced mesh spans half the map, so its sphere says nothing)
  const spots = new WeakMap();
  /** centres of a static instanced mesh; null while the owner still changes it */
  function centres(o) {
    let e = spots.get(o); const ver = o.instanceMatrix.version; if (e && e.ver === ver && e.n === o.count) { if (!e.p) { const n = o.count, p = e.p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { o.getMatrixAt(i, M); v.copy(o.geometry.boundingSphere.center).applyMatrix4(M).applyMatrix4(o.matrixWorld); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; } } return e.p; }
    if (!e) spots.set(o, e = {}); e.ver = ver; e.n = o.count; e.p = null; return null;
  }
  fr.forEach((f, i) => { f.intersectsObject = (o) => {
    const g = o.geometry, gun = (o.layers.mask & 2) !== 0; if (o.isSkinnedMesh || !g) return frustumTest.call(f, o); if (g.boundingSphere === null) g.computeBoundingSphere(); const s = g.boundingSphere, k = o.matrixWorld.getMaxScaleOnAxis(), A = at[i], R = RADIUS[i];
    if (!gun && (s.radius * k < SMALL[i] || (i === 0 && o.isInstancedMesh))) return false; if (!frustumTest.call(f, o)) return false; if (gun) return true;
    if (o.isInstancedMesh) {
      if (o.count < 6 || o.count > 4000) return true; const p = centres(o); if (!p) return true; const r = R + s.radius * k * 1.6;
      for (let j = 0; j < p.length; j += 3) { const x = p[j], y = p[j + 1], z = p[j + 2]; if (Math.abs(x * X.x + y * X.y + z * X.z - A.x) < r && Math.abs(x * Y.x + y * Y.y + z * Y.z - A.y) < r) return true; } return false;
    }
    if (s.radius * k < R * 0.3) return true; if (g.boundingBox === null) g.computeBoundingBox(); const b = g.boundingBox, e = o.matrixWorld.elements; // light-space rectangle of the world box
    for (let a = 0; a < 2; a++) { const D = a ? Y : X, c = a ? A.y : A.x; let m = e[12] * D.x + e[13] * D.y + e[14] * D.z - c, h = 0; for (let q = 0; q < 3; q++) { const n = 'xyz'[q], d = e[q * 4] * D.x + e[q * 4 + 1] * D.y + e[q * 4 + 2] * D.z; m += d * (b.min[n] + b.max[n]) * 0.5; h += Math.abs(d) * (b.max[n] - b.min[n]) * 0.5; } if (Math.abs(m) > R + h) return false; }
    return true; }; });

  // --- the atlas: depth is all we read, so its colour attachment is the smallest format there is
  function makeMap(n) {
    const t = new THREE.WebGLRenderTarget(n * 2, n * 2, { format: THREE.RedFormat, generateMipmaps: false }), d = t.depthTexture = new THREE.DepthTexture(n * 2, n * 2, THREE.UnsignedIntType); d.name = 'sun.shadowMap'; d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; t.scissorTest = true; return t;
  }
  const quarter = (i) => { const n = S.mapSize.x; return rect.set(vp[i].x * n, vp[i].y * n, n, n); };
  S.camera = cams[0]; S.radius = -1; S.bias = 0; S.normalBias = 0; S.autoUpdate = false; S.getFrameExtents = () => S._frameExtents; S._frameExtents.set(2, 2);
  S.getViewportCount = () => drawn;
  S.getFrustum = (k) => fr[list[k]];
  S.getCamera = (k) => { // called first for every face, before the target is bound (and cleared) for face 0
    const i = list[k], b = getBody(); if (b) b.visible = i > 0; // the body must not shade the gun it holds
    layers.mask = i < 2 ? LAYERS : LAYERS & ~2; // the gun and the hands only matter up close; the body stands in for them farther out
    if (!k) S.map.scissor.copy(quarter(i)); return cams[i]; };
  S.getViewport = (k) => { const i = list[k], st = renderer.state; if (k) { st.scissor(quarter(i)); st.setScissorTest(true); renderer.clear(true, true, false); } at[i].stale = false; at[i].age = 0; return vp[i]; };
  S.updateMatrices = () => {}; // done once per frame in update(), independent of which camera (eye, scope) renders first

  return {
    setQuality(q) { const n = { low: 1024, medium: 1536, high: 2048, ultra: 3072 }[q] ?? 2048; S.mapSize.set(n, n); S.map?.depthTexture?.dispose(); S.map?.dispose(); S.map = makeMap(n); count = q === 'low' ? 3 : 4; every = EVERY[q] ?? EVERY.high; for (const a of at) a.stale = true; S.needsUpdate = true; },
    softness(gun, world) { CASCADE_INFO[1] = gun; CASCADE_INFO[2] = world; },
    /** redraw all four in the next frame */
    refresh() { for (const a of at) a.stale = true; },
    update(dir) {
      Z.copy(dir); if (Z.dot(old) < 0.9999999) { old.copy(Z); for (const a of at) a.stale = true; }
      X.crossVectors(UP, Z).normalize(); Y.crossVectors(Z, X); B.makeBasis(X, Y, Z); Q.setFromRotationMatrix(B); F.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const P = camera.position, n = S.mapSize.x, cz = P.dot(Z) + F.dot(Z) * AHEAD[0], h1 = 1 / Math.max(0.2, Math.hypot(F.x, F.z)); CASCADE_INFO[0] = DEPTH; CASCADE_INFO[3] = 0.02; drawn = 0; let far = false;
      for (let i = 0; i < 4; i++) {
        const A = at[i], r = RADIUS[i], t = 2 * r / n, h = i ? h1 : 1, a = AHEAD[i], fy = i ? 0 : F.y, o = i * 4; if (i >= count) { CASCADE[o + 3] = 0; continue; }
        const cx = Math.round((P.dot(X) + (F.x * h * X.x + fy * X.y + F.z * h * X.z) * a) / t) * t, cy = Math.round((P.dot(Y) + (F.x * h * Y.x + fy * Y.y + F.z * h * Y.z) * a) / t) * t;
        const off = Math.max(Math.abs(cx - A.x), Math.abs(cy - A.y)) / r; A.age++;
        if (A.stale || off > 0.5 || every[i] === 1 || (!far && (off > 0.08 || A.age >= every[i]))) {
          if (every[i] > 1) far = true; list[drawn++] = i; A.x = cx; A.y = cy; A.z = cz; A.stale = true; // until it is really drawn
          const c = cams[i]; c.quaternion.copy(Q); c.position.set(0, 0, 0).addScaledVector(X, cx).addScaledVector(Y, cy).addScaledVector(Z, cz + DEPTH / 2); c.updateMatrixWorld();
          PS.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr[i].setFromProjectionMatrix(PS, c.coordinateSystem, c.reversedDepth); if (!i) S.matrix.copy(bias).multiply(PS);
        }
        const k = RADIUS[0] / r, O = at[0]; CASCADE[o] = k; CASCADE[o + 1] = 0.5 - 0.5 * k + (O.x - A.x) / (2 * r); CASCADE[o + 2] = 0.5 - 0.5 * k + (O.y - A.y) / (2 * r); CASCADE[o + 3] = t; CASCADE_Z[i] = (A.z - O.z) / DEPTH;
      }
      S.needsUpdate = true;
    },
  };
}
