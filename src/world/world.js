import * as THREE from 'three';
import * as RANGE from './heightfield.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree; THREE.Mesh.prototype.raycast = acceleratedRaycast;
/** Registry of what can be shot and what blocks the player, plus loading of the world builders. */
export function createWorld(ctx) {
  const { groundHeight, groundNormal } = ctx.map ?? RANGE;
  const shootables = [], colliders = [], updaters = [], ray = new THREE.Raycaster(), nm = new THREE.Matrix3();
  ray.firstHitOnly = true; ray.layers.enableAll();
  const world = {
    shootables, colliders, groundHeight, groundNormal, root: new THREE.Group(),
    /** surface: dirt|gravel|grass|sand|concrete|metal|steel|wood|sandbag|fabric|rubber|glass|paper|plastic|water|flesh(gel)
     *  thickness (m): what a bullet must get through; Infinity stops everything. target: object with onHit(hit). Works for Mesh and InstancedMesh. */
    addShootable(mesh, { surface = 'concrete', thickness = Infinity, target = null } = {}) { mesh.userData.surface = surface; mesh.userData.thickness = thickness; if (target) mesh.userData.target = target; if (!mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree(); mesh.updateWorldMatrix(true, false); shootables.push(mesh); return mesh; },
    removeShootable(mesh) { const i = shootables.indexOf(mesh); if (i >= 0) shootables.splice(i, 1); },
    /** Oriented box: center [x,y,z], half [x,y,z], yaw rad. Set `off:true` to disable. */
    addCollider(c) { const o = { yaw: 0, off: false, ...c }; o.cos = Math.cos(o.yaw); o.sin = Math.sin(o.yaw); colliders.push(o); return o; },
    removeCollider(c) { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); },
    onUpdate(fn) { updaters.push(fn); },
    /** nearest hit or null: {point, normal (world), distance, object, instanceId, surface, thickness, target}. filter(mesh)=>bool */
    raycast(origin, dir, far = 2500, filter = null) {
      ray.set(origin, dir); ray.near = 0; ray.far = far; const hits = ray.intersectObjects(filter ? shootables.filter(filter) : shootables, false);
      for (const h of hits) { let o = h.object, vis = true; for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; } if (!vis) continue;
        const normal = h.face.normal.clone(); if (o.isInstancedMesh) { const m = new THREE.Matrix4(); o.getMatrixAt(h.instanceId, m); normal.applyNormalMatrix(nm.getNormalMatrix(m.premultiply(o.matrixWorld))); } else normal.applyNormalMatrix(nm.getNormalMatrix(o.matrixWorld)); normal.normalize(); if (normal.dot(dir) > 0) normal.negate();
        return { point: h.point.clone(), normal, distance: h.distance, object: o, instanceId: h.instanceId, uv: h.uv?.clone(), surface: o.userData.surface, thickness: o.userData.thickness, target: o.userData.target || null }; }
      return null;
    },
    update(dt) { for (const f of updaters) f(dt); },
  };
  world.root.name = 'world'; ctx.scene.add(world.root); return world;
}
