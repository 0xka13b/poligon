// Distance rules for static props: what is too small to see is not drawn, what is too far to matter casts no shadow, dense instances swap to a light mesh.
import * as THREE from 'three';
const SHADOW_ONLY = 5, HIDDEN = 6; // a layer neither the eye nor the shadow pass looks at; bullets still hit (world.raycast enables every layer)
export function lodOf(ctx) {
  if (ctx.world.lod) return ctx.world.lod;
  const items = [], last = new THREE.Vector3(1e9, 0, 0), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), tmp = new THREE.Box3(); let zoom = 1, n = 0;
  const api = ctx.world.lod = {
    /** hide, shadow, lowAt: metres from the eye to the bounding box, stretched by the optic's magnification. view: Box3, drawn only while the box is in view. */
    add(mesh, { hide = Infinity, shadow = Infinity, low = null, lowAt = 20, box = null, view = null } = {}) {
      if (!mesh) return mesh; mesh.updateWorldMatrix(true, false);
      if (!box) { if (mesh.isInstancedMesh) { mesh.computeBoundingBox(); box = mesh.boundingBox.clone(); } else { mesh.geometry.computeBoundingBox(); box = mesh.geometry.boundingBox.clone(); } box.applyMatrix4(mesh.matrixWorld); }
      if (low && !low.boundsTree) low.computeBoundsTree();
      items.push({ mesh, hide, shadow: mesh.castShadow ? shadow : -1, low, high: mesh.geometry, lowAt, box, view, seen: true, far: false }); last.x = 1e9; return mesh;
    },
    /** measuring aid: number of rules */ get size() { return items.length; },
  };
  const views = new Map();
  ctx.world.onUpdate(() => {
    const cam = ctx.camera, h = ctx.handling, z = h && h.ads > 0.05 ? Math.max(1, h.zoom || 1) : 1, p = cam.position;
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); let turned = false;
    for (const it of items) if (it.view && !views.has(it.view)) views.set(it.view, null);
    for (const [b, was] of views) { const v = fr.intersectsBox(tmp.copy(b).expandByScalar(1.5)); if (v !== was) { views.set(b, v); turned = true; } }
    if (!turned && n++ % 30 && Math.abs(z - zoom) < 0.05 && p.distanceToSquared(last) < 0.6) return; last.copy(p); zoom = z;
    const low = (ctx.env?.sunDir?.y ?? 1) < 0.35; // only a low sun throws shadows from behind the camera into the view
    for (const it of items) {
      const d = it.box.distanceToPoint(p) / z, seen = d < it.hide * (it.seen ? 1.06 : 1); it.seen = seen;
      it.mesh.layers.set(!seen ? HIDDEN : !it.view || views.get(it.view) ? 0 : low ? SHADOW_ONLY : HIDDEN);
      if (it.shadow >= 0 && it.shadow < Infinity) it.mesh.castShadow = d < it.shadow * (it.mesh.castShadow ? 1.06 : 1);
      if (it.low) { const far = d > it.lowAt * (it.far ? 0.92 : 1); if (far !== it.far) { it.far = far; it.mesh.geometry = far ? it.low : it.high; } }
    }
  });
  return api;
}
