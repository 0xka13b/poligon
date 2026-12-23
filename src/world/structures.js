// Firing point, base and range furniture. Geometry lives in struct-*.js; this file assembles, animates and handles the armoury prompt.
import * as THREE from 'three';
import { Batch, mat, uniforms } from './struct-kit.js';
import { sandbagGeo, Bags } from './struct-props.js';
import { buildSigns } from './struct-signs.js';
import { buildLine, buildArmoury, buildBrass, LAMPS } from './struct-line.js';
import { buildBase, buildFlanks, buildMarkers, FLOODS } from './struct-base.js';
import { createLadders } from './struct-ladder.js';
import { createFlags } from './struct-flags.js';
import { lodOf } from './struct-lod.js';
import { groundHeight } from './heightfield.js';
const breathe = () => new Promise((r) => setTimeout(r));
/* distance rules per material: hide / shadow, metres from the edge of the batch (struct-lod.js) */
const LINE = { metalBare: { hide: 30 }, rust: { hide: 30 }, brass: { hide: 18 }, cardboard: { hide: 18 }, lens: { hide: 30 }, lamp: { hide: 60 }, stencil: { hide: 40 }, canvas: { hide: 60, shadow: 8 }, paint: { hide: 90, shadow: 10 }, gunmetal: { hide: 90, shadow: 10 }, rubber: { hide: 90, shadow: 8 }, sign: { shadow: 8 }, timber: { shadow: 20 }, planks: { shadow: 8 }, plywood: { shadow: 30 }, dirt: { shadow: 8 }, concreteDirty: { shadow: 20 } };
const BASE = { metalBare: { hide: 45 }, rust: { hide: 70 }, brass: { hide: 25 }, lens: { hide: 60 }, glass: { hide: 90 }, lamp: { hide: 90 }, stencil: { hide: 70 }, wire: { hide: 90 }, contact: { hide: 90 }, sign: { shadow: 5 }, plywood: { shadow: 5 }, dirt: { shadow: 5 }, gunmetal: { shadow: 10 }, planks: { shadow: 10 }, paint: { shadow: 25 }, rubber: { shadow: 25 }, corrugated: { shadow: 30 } };
export const ARMOURY = { x: 0, z: 5.85 };

export async function buildStructures(ctx) {
  const root = new THREE.Group(); root.name = 'structures'; ctx.world.root.add(root);
  const { A, materials } = await buildSigns(ctx), bagGeo = sandbagGeo(), bagMat = mat('sandbag');
  const line = new Batch(ctx, 'line'), lb = new Bags(), lp = line.pen(); buildLine(lp, lb, A); buildFlanks(lp); buildArmoury(lp.sub(ARMOURY.x, 0, ARMOURY.z, 180), A); line.build(root, materials); const lbm = lb.build(root, bagGeo, bagMat, ctx.world, 'line:sandbags');
  const brass = buildBrass(ctx, root, { brass: mat('brass'), hull: mat('paint') }); await breathe();
  const base = new Batch(ctx, 'base'), bb = new Bags(); buildBase(base.pen(), bb, A); base.build(root, materials); const im = bb.build(root, sandbagGeo(12, 7), bagMat, ctx.world, 'base:sandbags'); if (im) base.meshes.push(im); await breathe();
  const marks = new Batch(ctx, 'marks'); buildMarkers(marks.pen(), A); marks.build(root, materials);
  const ladders = createLadders(ctx), flags = createFlags(ctx, root, groundHeight, materials);

  const lod = lodOf(ctx), rule = (b, T, extra) => b.meshes.forEach((m) => lod.add(m, { ...T[m.name.split(':')[1]], ...extra }));
  rule(line, LINE); lod.add(lbm, { low: sandbagGeo(10, 6), lowAt: 12, shadow: 25 }); for (const m of brass) lod.add(m, { hide: 14 }); for (const m of marks.meshes) m.castShadow = false;
  /* the whole base sits behind the shooter most of the time: a box test beats per-mesh spheres that contain the camera.
     Hidden = moved to another layer; it stays shootable (world.raycast enables all layers). */
  rule(base, BASE, { view: base.box });
  const translucent = mat('translucent'), lamp = mat('lamp'); let near = false;
  const update = () => {
    const env = ctx.env, pr = env?.preset, lit = env?.lampLevel ?? 0; translucent.emissiveIntensity = { overcast: 0.5, golden: 0.42, dusk: 0.035, night: 0.003 }[pr] ?? 0.4; lamp.emissiveIntensity = 0.5 + 6.5 * lit; uniforms.uStLamp.value = 0.55 + 0.5 * lit * (pr === 'night' ? 0.4 : 1);
    flags.update(); ladders.update(ctx.dt); interact();
  };
  const interact = () => {
    const p = ctx.player?.position; if (!p || ctx.state !== 'play') return; const n = Math.hypot(Math.max(0, Math.abs(p.x - ARMOURY.x) - 1.3), p.z - ARMOURY.z + 0.36) < 2 && Math.abs(p.x - ARMOURY.x) < 2.6 && facing(p);
    if (n !== near) { near = n; ctx.bus.emit('prompt', { text: n ? 'Оружейная: собрать оружие' : null, key: 'G' }); if (n) ctx.bus.emit('toast', { text: 'G  открыть оружейную', kind: 'info' }); }
    if (near && ctx.input.pressed('interact')) { near = false; ctx.bus.emit('prompt', { text: null }); ctx.setState('gunsmith'); }
  };
  // at the spawn point the table is behind the player: only prompt when looking at it
  const facing = (p) => { const dx = ARMOURY.x - p.x, dz = ARMOURY.z - p.z; return -Math.sin(ctx.player.yaw) * dx - Math.cos(ctx.player.yaw) * dz > 0; };
  ctx.world.onUpdate(update);
  /** positions other systems may want: bay lamps, floodlight heads, slab height */
  ctx.structures = { root, lamps: LAMPS, floods: FLOODS, slabY: 0.018, armoury: ARMOURY, flags, ladders };
}
