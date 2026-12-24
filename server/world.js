// Each map shares its static geometry across rooms. Doors and hitboxes are room-local.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createWorld } from '../src/world/world.js';
import { buildMesh } from '../src/world/terrain.js';
import { groundHeight, groundNormal } from '../src/world/heightfield.js';
import { LAYOUT } from '../src/world/layout.js';
import * as plan from '../src/maps/bazaar/plan.js';
import { createCollision } from '../src/player/collision.js';
import range from './map.json' with { type: 'json' };
import bazaar from './bazaar.json' with { type: 'json' };

const material = new THREE.MeshBasicMaterial();

function build(map, data) {
  const world = createWorld({ map, scene: new THREE.Scene() }), groups = new Map();
  function geometry(shape, surface = 'concrete', thickness = Infinity) {
    const key = surface + thickness;
    if (!groups.has(key)) groups.set(key, { surface, thickness, shapes: [] });
    groups.get(key).shapes.push(shape);
  }
  function box(c, thickness) {
    const { center, half, yaw, surface } = world.addCollider(c);
    if (surface !== 'target') geometry(new THREE.BoxGeometry(...half.map(h => h * 2)).rotateY(yaw).translate(...center), surface, thickness);
  }
  if (map.plan) {
    const thickness = { crate: 0.06, leaf: 0.04, car: 0.02, container: 0.006, barrel: 0.003 };
    const props = new Map(plan.PROPS.map(p => [p.id, thickness[p.kind]]));
    for (const c of plan.colliders()) box(c, c.piece === 'prop' ? props.get(c.id) : Infinity);
    for (const f of plan.FLOORS) addFloor(f, geometry);
  } else {
    // Keep only the terrain tiles around the walkable area.
    const { P, idx } = buildMesh();
    const terrain = new THREE.BufferGeometry();
    terrain.setAttribute('position', new THREE.BufferAttribute(P, 3));
    terrain.setIndex(Object.entries(idx).filter(([k]) => k.startsWith('n')).flatMap(([, indices]) => indices));
    world.addShootable(new THREE.Mesh(terrain, material), { surface: 'dirt' });
  }
  for (const [x, y, z, a, b, c, yaw, surface = 'concrete', thickness] of data.boxes) {
    box({ center: [x, y, z], half: [a, b, c], yaw, surface }, thickness);
  }
  for (const { surface, thickness, shapes } of groups.values()) {
    world.addShootable(new THREE.Mesh(mergeGeometries(shapes), material), { surface, thickness });
  }
  const collision = createCollision(world);
  collision.sync();
  return { ...map, world, collision, ladders: data.ladders ?? [], pads: data.pads ?? {} };
}

// Keep stair risers vertical. Ramps use the same corner heights as the plan.
function addFloor(f, geometry) {
  const steps = f.y.steps ?? 1;
  for (let i = 0; i < steps; i++) {
    const [x0, x1] = f.x, [z0, z1] = f.z;
    const w = (x1 - x0) / (f.y.axis === 'x' ? steps : 1), d = (z1 - z0) / (f.y.axis === 'z' ? steps : 1);
    const x = x0 + w * (f.y.axis === 'x' ? i + 0.5 : 0.5), z = z0 + d * (f.y.axis === 'z' ? i + 0.5 : 0.5);
    const slab = new THREE.BoxGeometry(w, 1, d).translate(x, -0.5, z);
    const p = slab.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const h = steps > 1 ? plan.floorY(f, x, z) : plan.floorY(f, p.getX(j), p.getZ(j));
      p.setY(j, p.getY(j) + h);
    }
    geometry(slab, f.surface);
  }
}

export const levels = {
  range: build({ id: 'range', bounds: LAYOUT.bounds, spawn: LAYOUT.spawn, climb: true,
    groundHeight, groundNormal, isSafe: (x, z) => z > -0.75 }, range),
  bazaar: build({ id: 'bazaar', bounds: plan.BOUNDS, spawn: plan.HOME, climb: false, plan, spawns: plan.SPAWNS,
    groundHeight: plan.groundHeight, groundNormal: plan.groundNormal, isSafe: () => false }, bazaar),
};

export function createDoor() {
  const { door } = range;
  const shape = new THREE.BoxGeometry(...door.half.map(h => h * 2));
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.fromArray(door.center);
  const panel = { ...door, yaw: 0, cos: 1, sin: 0, surface: 'wood', off: false };
  return {
    mesh, panel, dir: 0,
    set(dir) { this.dir = dir; panel.off = !!dir; mesh.visible = !dir; },
  };
}

export function simulationWorld(map, gate) {
  const world = createWorld({ map, scene: new THREE.Scene() });
  world.colliders.push(...map.world.colliders);
  if (gate) {
    world.colliders.push(gate.panel);
    world.addShootable(gate.mesh, { surface: 'wood', thickness: 0.036 });
  }
  world.shootables.push(...map.world.shootables);
  return world;
}
