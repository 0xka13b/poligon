/**
 * The bazaar: physics from plan.js, then the dressing of the zone files, then a greybox for everything nobody has dressed.
 *
 * A zone file (zone-*.js) exports `default (ctx, plan, kit)` and says what it draws itself, by any of
 *   export const takes = ['mid', 'catwalk:walls', 'p-short', ...]   or   plan.take('mid', 'mid:floors', 'a-box-1') inside the builder.
 * Names: a zone id (all of it), 'zone:floors' | 'zone:walls' | 'zone:roofs' | 'zone:props', or the id of one floor, face, TOPS entry, roof or prop.
 * Only the picture is handed over: the colliders of the plan always stay. What a zone draws must be registered with world.addShootable, or bullets fly through it.
 * If a builder throws, its pieces come back as greybox. kit is null until kit.js exists ({...exports, await init?.(ctx)}).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { setGround, worldMat, worldWeather } from '../../world/textures.js';
import { createDesertAmbience } from './look-ambience.js';
import * as plan from './plan.js';
import { createCover } from './cover.js';

const files = import.meta.glob(['./kit.js', './zone-*.js']);

export const createMap = () => ({
  id: 'bazaar', name: 'Базар', pvp: true, climb: false, timeKey: 'bazaarTime', time: 'noon', times: [['noon', 'Полдень'], ['overcast', 'Пыльная мгла'], ['golden', 'Золотой час'], ['dusk', 'Сумерки'], ['night', 'Ночь']], bounds: plan.BOUNDS, spawn: plan.HOME, view: plan.VIEW, spawns: plan.SPAWNS, markers: [], plan, createAmbience: createDesertAmbience,
  isSafe: () => false, groundHeight: plan.groundHeight, groundNormal: plan.groundNormal, surfaceAt: plan.surfaceAt,
});

/** nothing to train on here, but the loop and the menu may ask */
export const createDrills = () => ({ list: [], active: null, phase: null, run: null, last: null, start() {}, stop() {}, update() {}, settle() {}, skip() {} });
const noTargets = () => ({ list: [], warm: [], add: (t) => t, onUpdate() {}, get: () => undefined, byKind: () => [], report() {}, resetAll() {}, update() {} });

export async function build(ctx, step) {
  const { world } = ctx; ctx.targets = noTargets(); world.surfaceZones = []; world.surfaceAt = plan.surfaceAt; worldWeather.wet.value = 0;
  setGround({ x0: plan.X0, x1: plan.X0 + (plan.NX - 1) * plan.CELL, z0: plan.Z0, z1: plan.Z0 + (plan.NZ - 1) * plan.CELL, step: plan.CELL, height: plan.groundHeight });
  await step(0.15, 'Стены', () => { for (const c of plan.colliders()) world.addCollider(c); });
  const kit = await step(0.25, 'Материалы', async () => { const f = files['./kit.js']; if (!f) return null; const k = await f(); await k.init?.(ctx); return k; }) ?? null;
  const taken = new Set(), log = (ctx.map.takeover = {}), names = Object.keys(files).filter((n) => n !== './kit.js').sort();
  await step(0.4, 'Улицы', async () => {
    for (const n of names) { const mine = [], own = Object.assign(Object.create(null), plan, { take: (...ids) => { mine.push(...ids.flat()); } });
      try { const m = await files[n](); mine.push(...(m.takes ?? [])); await m.default(ctx, own, kit); for (const id of mine) taken.add(id); log[n] = mine; } catch (e) { log[n] = 'failed'; console.error(`[bazaar] ${n}`, e); } }
  });
  await step(0.65, 'Мелочи', () => { greybox(world, taken); if (kit) ctx.map.cover = createCover(ctx, plan, kit.light()); });
}

// ------------------------------------------------------------------ greybox
const GREY = { wall: ['plaster', '#b9a283', 'concrete', Infinity], parapet: ['plaster', '#a48c6d', 'concrete', Infinity], floor: ['sand', '#a08c6c', 'sand', Infinity], slab: ['concrete', '#978b78', 'concrete', Infinity], roof: ['concreteDirty', '#85796a', 'concrete', Infinity],
  crate: ['planks', '#86694a', 'wood', 0.06], leaf: ['planks', '#5e6f6a', 'wood', 0.04], car: ['metalPainted', '#7d8a86', 'metal', 0.02], container: ['corrugated', '#6d7f86', 'metal', 0.006], barrel: ['metalPainted', '#7a5a42', 'metal', 0.003], block: ['concrete', '#9c907c', 'concrete', Infinity] };
function greybox(world, taken) {
  const bins = new Map(), put = (_zone, look, g) => { const k = look; if (!bins.has(k)) bins.set(k, []); g.deleteAttribute('uv'); bins.get(k).push(g.index ? g.toNonIndexed() : g); };
  const free = (kind, o, ...ids) => ![o.zone, `${o.zone}:${kind}`, o.id, ...ids].some((x) => taken.has(x));
  const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  for (const f of plan.FLOORS) { if (!free('floors', f)) continue; const look = f.surface === 'sand' ? 'floor' : 'slab', [a, b] = f.x, [c, d] = f.z, y = f.y;
    if (y.steps) { const n = y.steps, k = y.axis === 'x', r = k ? f.x : f.z, t = (r[1] - r[0]) / n, lo = Math.min(y.a, y.b) - 0.4; for (let i = 0; i < n; i++) { const u = r[0] + t * i, h = plan.floorY(f, k ? u + t / 2 : a, k ? c : u + t / 2); put(f.zone, look, k ? box(u, u + t, lo, h, c, d) : box(a, b, lo, h, u, u + t)); } continue; }
    // a slab with skirts: small steps between two floors show its side, not a slit. What a later floor covers is lower or hidden by it only at equal height, so cut to the cells this floor owns
    for (const r of owned(f)) { const g = box(r[0], r[1], 0, 1, r[2], r[3]), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const h = plan.floorY(f, p.getX(i), p.getZ(i)); p.setY(i, p.getY(i) > 0.5 ? h : h - 0.6); } g.computeVertexNormals(); put(f.zone, look, g); } }
  for (const f of plan.FACES) { if (!free('walls', f, f.top)) continue; const t = Math.min(f.thick / 2, 0.5) || 0.25, len = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), dx = (f.b[0] - f.a[0]) / len, dz = (f.b[1] - f.a[1]) / len, e0 = f.ends[0] ? t : 0, e1 = f.ends[1] ? t : 0;
    const ax = f.a[0] - dx * e0, az = f.a[1] - dz * e0, bx = f.b[0] + dx * e1, bz = f.b[1] + dz * e1, ox = -f.n[0] * t, oz = -f.n[1] * t; put(f.zone, f.kind === 'wall' ? 'wall' : 'parapet', box(Math.min(ax, bx, ax + ox, bx + ox), Math.max(ax, bx, ax + ox, bx + ox), Math.min(...f.y0) - 0.6, f.y1, Math.min(az, bz, az + oz, bz + oz), Math.max(az, bz, az + oz, bz + oz))); }
  for (const r of plan.ROOFS) if (free('roofs', r)) put(r.zone, r.lintel ? 'wall' : 'roof', box(r.x[0], r.x[1], r.y, r.top, r.z[0], r.z[1]));
  for (const p of plan.PROPS) { if (!free('props', p)) continue; const y = plan.propBase(p); put(p.zone, p.kind, new THREE.BoxGeometry(p.size[0], p.size[1] + 0.05, p.size[2]).rotateY(p.yaw * Math.PI / 180).translate(p.at[0], y - 0.05 + (p.size[1] + 0.05) / 2, p.at[1])); }
  const root = new THREE.Group(); root.name = 'greybox'; world.root.add(root);
  for (const [k, list] of bins) { const [mat, color, surface, thickness] = GREY[k], m = new THREE.Mesh(mergeGeometries(list), worldMat(mat, { triplanar: true, color })); m.name = `grey:${k}`; m.castShadow = m.receiveShadow = true; root.add(m); world.addShootable(m, { surface, thickness }); }
}
/** rectangles of the cells where this floor is the visible one: [x0,x1,z0,z1] */
function owned(f) {
  const out = [], C = plan.CELL; let open = [];
  for (let z = f.z[0]; z < f.z[1]; z += C) { const runs = []; let s = null; for (let x = f.x[0]; x <= f.x[1]; x += C) { const on = x < f.x[1] && plan.floorAt(x + C / 2, z + C / 2) === f; if (on && s === null) s = x; if (!on && s !== null) { runs.push([s, x]); s = null; } }
    const next = []; for (const r of runs) { const o = open.find((q) => q[0] === r[0] && q[1] === r[1]); if (o) { o[3] = z + C; next.push(o); } else { const q = [r[0], r[1], z, z + C]; out.push(q); next.push(q); } } open = next; }
  return out;
}
