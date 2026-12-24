/**
 * KIT OF THE BAZAAR. Metres everywhere, yaw in degrees (0 = front looks along +Z, 90 = +X, 180 = -Z, -90 = -X), y = bottom of a piece unless said.
 *
 *   // zone-mid.js
 *   export const takes = [];                              // see index.js: plan ids whose greybox this file replaces
 *   export default function build(ctx, plan, kit) {
 *     const b = kit.batch('mid'), Z = plan.ofZone('mid'); // { floors, faces, roofs, props }
 *     for (const f of Z.floors) kit.ground(b, f, plan);
 *     for (const f of Z.faces) kit.face(b, f, { tint: 'cream' });
 *     for (const e of Z.props) kit.prop(b, e, plan);
 *     b.build();                                          // last line: merges everything, registers shootables
 *   }
 * One batch per zone. Every builder is kit.name(b, options), returns nothing, needs no cleanup. Never add lights.
 *
 * COLLIDERS. Walls, floors, roofs, stairs, parapets, arches have none (the plan owns them; `solid: true` adds them). Standing props (crate, barrel,
 * sacks, pot over 0.4 m, palm, sheet, stall, awning poles, car, container, block, door leaves) bring their own: pass `solid: false` for whatever the plan
 * already has. prop() does that itself. Doors with an `open` angle in a route: solid: false, keep the route clear.
 * BULLETS. crate, door, shutters = wood (go through); wall, block = stone; sheet, barrel, car, container = thin steel; sacks, awning, carpet = cloth. Other: set surface / thickness on Pen calls.
 *
 * TINTS sand ochre cream rose clay white | stone stoneDark | blue teal green red (paint) | rust wood woodDark grey, or any '#rrggbb' in sRGB.
 *
 * WALLS. Front = your right hand walking from -> to. Openings: { at: metres from the start to the centre, w, h, sill = 0, arch: 'flat'|'round'|'pointed'|'segment',
 *   blind: depth (a niche, nothing behind; without it the hole goes through), window: {windowBay options}|true, door: {door options}|true, trim: {doorway options}|true }
 * wall     { from, to, y0 = 0, y1, t = 0.4, mat: 'plaster'|'brick'|'block', tint, chip 0..1 = 0.3 (fallen render), openings, dado: { h, tint }, back = true, top: 'worn'|'flat', solid = false }
 *            kit.wall(b, { from: [-12, -10], to: [0, -10], y1: 5, tint: 'sand', chip: 0.4, openings: [{ at: 3, w: 1, h: 1.3, sill: 1.3, blind: 0.28, window: { tint: 'blue' } }] })
 * face     a face of plan.js; all wall options, `at` counts from f.a, y values start at the foot of the wall. Only blind openings: the plan is solid there
 *            kit.face(b, f, { tint: 'rose', dado: { h: 1.1, tint: 'blue' }, openings: [{ at: 2, w: 1.1, h: 2.2, blind: 0.2, door: { tint: 'teal' }, trim: true }] })
 * onFace   (f, s, y, off = 0) -> { x, y, z, yaw } on the visible side, for anything that hangs:   kit.ac(b, kit.onFace(f, 3, 3.2))
 * onWall   (w, s, y, side = 1, off = 0) -> the same for a wall options object; side -1 = back:    kit.lamp(b, kit.onWall(w, 3.6, 2.9))
 * arch     { from, to, y0, y1, t = 0.6, w, h, kind: 'round'|'pointed'|'segment', mat = 'block', tint, ring = true, solid } wall with one arch in the middle, clear opening w x h
 *            kit.arch(b, { from: [0, 4], to: [5, 4], y1: 4.6, w: 3, h: 3.2, kind: 'pointed' })
 * doorway  { x, y, z, yaw, w, h, t, arch, stones: 'block'|'wood', tint, both = true, jambs = true, proud = 0.03 } frame round an opening; x, z = middle of the wall
 *            kit.doorway(b, { x: 2, z: -10, w: 1.2, h: 2.3, t: 0.4, stones: 'wood' })
 * door     { x, y, z, yaw, w = 1, h = 2.1, leaves, open: degrees | [left, right] (+ swings to the front), tint, paint 0..1, arch, frame = true, solid = true }
 *            kit.door(b, { x: 7.4, z: -10, w: 2.4, h: 2.9, arch: 'round', open: [62, 20], tint: 'green', solid: false })
 * windowBay{ x, y = sill, z, yaw, w, h, depth, shutters: 'open'|'closed'|'ajar'|'one'|false, grille: 'bars'|'lattice'|false, tint, arch, applied: false } applied: true = stuck on an uncut wall
 *            kit.windowBay(b, { ...kit.onFace(f, 6, 1.4), w: 0.9, h: 1.2, applied: true, shutters: 'closed', tint: 'green' })
 * parapet  { from, to, y0, h = 1, t = 0.3, mat, tint, chip, coping = true, solid }                kit.parapet(b, { from: [12, 14], to: [12, 1], y0: 1.6 })
 * cornice  { from, to, t (of the wall), y, side = 1, h = 0.26, depth = 0.14, kind: 'plain'|'round'|'dentil', mat, tint }
 *            kit.cornice(b, { from: [0, -10], to: [12, -10], t: 0.7, y: 5.1, kind: 'dentil' })    // on a plan face: from f.a, to f.b, t: 0
 * pilaster { x, y, z, yaw, w = 0.5, h = 3, d = 0.14, mat, tint }                                  kit.pilaster(b, { ...kit.onFace(f, 5, 0), h: 5 })
 *
 * FLOORS AND ROOFS
 * ground   (b, planFloor, plan, { sand, tint }) flat, sloped or stairs. sand -1 bare cobble .. 1 all sand        kit.ground(b, f, plan, { sand: 0.2 })
 * floor    { x: [x0, x1], z: [z0, z1], y: number | (x, z) => y, step = 1, sand, tint, surface, holes }                kit.floor(b, { x: [0, 8], z: [0, 6], y: 1.6 })
 * stairs   { x, z (middle of the front foot), yaw, y0, y1, w, run, n, mat, tint, cheeks = 0 } climbs away from its front: yaw 0 climbs toward -Z
 *            kit.stairs(b, { x: 13.4, z: 17, y1: 1.6, w: 2.4, cheeks: 0.25 })
 * roof     { x: [,], z: [,], y (underside), t = 0.22, beams: 'x'|'z'|false (direction they run), step = 0.65, tint, edge = true, shade = true }
 *            kit.roof(b, { x: [0, 12], z: [-16, -10], y: 3.6, beams: 'z' })
 *   (the flat tops of the solid blocks between the streets are made by the kit itself)
 * beam     { from: [x,y,z], to: [x,y,z], size: [w, h], round: radius, tint, paint }               kit.beam(b, { from: [-12, 4, -4], to: [-10.6, 4, -4], round: 0.07 })
 *
 * THINGS THAT STAND
 * prop     (b, planProp, plan, overrides) crate, leaf, car, container, barrel, block at the size the plan gives      kit.prop(b, e, plan, { tint: 'green' })
 * crate    { x, y, z, yaw, s = 1.2 (cube) | w, h, d, kind: 'frame'|'slat'|'ply', tint, mark: 'fragile'|'kg'|'nostop'|null, solid }   kit.crate(b, { x: 8, z: -3, s: 1.2, yaw: 6, mark: 'fragile' })
 * pallet   { x, y, z, yaw, w = 1.2, d = 1, solid = false }                                        kit.pallet(b, { x: 9.8, z: -0.6, yaw: 20 })
 * barrel   { x, y, z, yaw, kind: 'steel'|'wood', tint, rust, lying = false, solid }               kit.barrel(b, { x: 7, z: -1.7, tint: 'blue' })
 * sacks    { x, y, z, yaw, n = 5, standing = false (one open sack), tint, goods, solid }          kit.sacks(b, { x: -10.9, z: 4.6, yaw: 90, n: 5 })
 * pot      { x, y, z, h = 0.6, kind: 'jar'|'bowl'|'tall', tint, solid }                           kit.pot(b, { x: 5, z: -2, h: 0.7 })
 * stall    { x, y, z, yaw, w = 2, d = 0.8, skirt, goods: 'pots'|'sacks'|null, solid }             kit.stall(b, { x: -10.6, z: 2.2, yaw: 90 })
 * palm     { x, y, z, h = 6, lean = 5, yaw, fronds = 18, solid, lod = false } lod: true out of reach, 1/4 of the triangles     kit.palm(b, { x: -8, z: -6.5, h: 6.2 })
 * car      { x, y, z, yaw (nose = front), w = 1.85, h = 1.45, l = 4.35, kind: 'saloon'|'van', tint, rust, solid }              kit.car(b, { x: 4, z: 8, yaw: 62 })
 * container{ x, y, z, yaw (doors = front), w = 2.4, h = 2.5, d = 4.4, tint, rust, solid }         kit.container(b, { x: 8.6, z: 13 })
 * block    { x, y, z, yaw, w, h, d, mat: 'block'|'plaster', tint, coping, solid }                 kit.block(b, { x: 3, z: 3, w: 2, h: 1.1, d: 0.6 })
 * sheet    { x, y, z, yaw, w = 2, h = 2, tint, rust, zinc 0..1, flat = false, pitch, solid } corrugated    kit.sheet(b, { x: -13.6, z: 21, yaw: 90, w: 2, h: 2.1 })
 * rubble   { x, y, z, r = 0.9, h = 0.3, n = 26, mat: 'brick'|'block' } no collider                kit.rubble(b, { x: -13, z: 17.5, r: 1.1 })
 * drift    { from, to, side = 1, off = 0 (half the wall for wall()), w = 0.9, h = 0.09 } along a wall foot, or { x, z, r }    kit.drift(b, { from: f.a, to: f.b, w: 1.2 })
 *
 * THINGS THAT HANG (x, y, z, yaw usually come from onFace / onWall)
 * awning   { ..., w = 3, depth = 1.8, fall = 0.45, tint, stripe, poles = true, solid (poles) } y = back edge      kit.awning(b, { ...kit.onFace(f, 5, 2.9), w: 3, tint: 'red' })
 * carpet   { x, y (top of the rail), z, yaw, w = 1.1, drop = 1.1, t (of the rail) = 0.36, n: 0|1|2, flat: true = on the ground }   kit.carpet(b, { x: 12.15, y: 2.63, z: 6, yaw: -90, n: 1 })
 * ac, dish, spout, lamp, pipe                                                                      kit.dish(b, kit.onFace(f, 2, 5)); kit.pipe(b, { ...kit.onFace(f, 9, 0), y0: 0, y1: 5 })
 *          lamp { kind: 'arm'|'box', pool = 3 } burns at dusk and night by itself
 * tank     { x, y, z, kind: 'plastic'|'steel'|'box', r, h } for roofs                              kit.tank(b, { x: -6, y: 6.4, z: -11.4 })
 * cable    { from: [x,y,z], to: [x,y,z], sag = 0.5, n = 1 strands, bulbs = 0 }                     kit.cable(b, { from: [-11, 4, 8], to: [12, 4.2, -9], bulbs: 14 })
 * sign     { ..., name, w, bracket: false } boards: tea keys bread water; painted on the wall: А Б 1 2 3 4 store market nostop arrow arrowK (arrow for red bg)
 *            kit.sign(b, { ...kit.onFace(f, 5, 2.4, 0.01), name: 'А', w: 0.9 })                   // Cyrillic letters
 * decal    (b, name, { x, y (centre), z, yaw, w, h, rot, flat, flip, tint, a }) poster0-2 drip0-2 crack0-2 pock0-2 patch0-1 soot oil shade carpet0-2 and all stencils
 *            kit.decal(b, 'crack0', { ...kit.onFace(f, 4, 3), w: 0.9 })
 *
 * OWN SHAPES: const p = b.at(x, y, z, yaw); p.box(material, w, h, d, cx, cy, cz, { tint, p, b: bevel, r: [deg, deg, deg], surface, thickness }); p.geo(material, geometry, x, y, z, o); p.collide(w, h, d)
 *   materials: wall block floor wood metal cloth print decal drift glow. box centre is cx, cy, cz
 *
 * COST in triangles: palm 2900 (lod 420), stall 2600, car 2400, doorway of stones 1850, arch 1650, crate up to 1500, rubble 1400, container and tank 1200, sacks 1100, ac 1000, barrel 750, window 370-720, door 690, parapet 600 per 8 m, stairs and roof 500, wall 100.
 *   The bare map (all faces, floors, roofs, props) is about 85 k. Keep a zone under 60 k: `kit.stats()` after boot.
 */
import { THREE, Batch } from './look-geo.js';
import { createTownMap } from './look-map.js';
import { createAtlas } from './look-atlas.js';
import { createMaterials } from './look-mats.js';
export { TINTS, wall, face, onWall, onFace, arch, doorway, door, windowBay, parapet, stairs, roof, beam, cornice, pilaster, floor, ground, decal } from './look-build.js';
import { tops } from './look-build.js';
export { crate, pallet, barrel, sacks, pot, carpet, awning, ac, dish, tank, cable, lamp, palm, sign, rubble, drift, sheet, stall, spout, pipe } from './look-props.js';
let K = null;
/** called once by index.js before the zones. o: { ground(x, z), bounds } only for pages without a map */
export async function init(ctx, { ground = null, bounds = null } = {}) {
  const town = createTownMap(), g = ground ?? ctx.world.groundHeight; let done = false;
  await Promise.all([document.fonts?.load('700 40px "Sofia Sans Extra Condensed"', 'АБВ')]).catch(() => {});
  const atlas = createAtlas(), material = createMaterials(town, atlas);
  K = { ctx, town, atlas, material, groundAt: g, batches: [],
    finish() { done = true; const P = ctx.map?.plan; if (P) tops(batch('tops'), P); for (const b of K.batches) if (b.map.size) b.build(); if (P) { town.reset(); for (const w of P.WALLS) town.rect(...w.x, ...w.z, w.y1); for (const r of P.ROOFS) { town.roof(...r.x, ...r.z, r.y); } } town.bake(bounds ?? ctx.map?.bounds, g); } };
  const lamps = (l) => { town.uniforms.uBzLamp.value = l; }; ctx.bus?.on('env:preset', (e) => lamps(e.lamps)); lamps(ctx.env?.lampLevel ?? 0);
  ctx.world.onUpdate(() => { if (!done) K.finish(); const e = ctx.env; town.uniforms.uBzTime.value = ctx.time; if (e?.sun) town.uniforms.uBzSun.value.copy(e.sun.color).multiplyScalar(e.sun.intensity * Math.max(0.12, e.sunDir.y)); });
  return K;
}
/** new batch; call .build() on it at the end of the zone file */
export function batch(name) { const b = new Batch(K, name); K.batches.push(b); return b; }
export const material = (name) => K.material(name);
export const finish = () => K.finish();
/** live colour of the sun as the town sees it, and the uniform that burns the lamps */
export const light = () => ({ sun: K.town.uniforms.uBzSun.value, lamp: K.town.uniforms.uBzLamp });
export const stats = () => ({ triangles: K.batches.reduce((s, b) => s + b.triangles, 0), meshes: K.batches.reduce((s, b) => s + b.meshes.length, 0), batches: Object.fromEntries(K.batches.map((b) => [b.name, b.triangles])) });
export { car, container, block, prop } from './look-vehicles.js';
