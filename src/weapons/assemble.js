import * as THREE from 'three';
import * as kit from './kit.js';
import { createMaterials } from './materials.js';
import { computeStats, WEAPONS } from '../data/weapons.js';
import { CALIBERS } from '../data/calibers.js';
import { buildOptic } from './attachments/optics.js';
import { buildMuzzle } from './attachments/muzzles.js';
import { buildUnderbarrel, buildTactical } from './attachments/rails.js';
const MODELS = import.meta.glob('./models/*.js');
const EMPTY = { root: null }, tick = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // lets a frame through between the big steps
/**
 * In play nobody takes the attachments off, so their fixed metal joins the part of the gun it is bolted to: same material, same draw call.
 * The gunsmith never calls this (it moves and lifts the pieces). Groups flagged userData.moves (turrets, bipod legs, magnifier) stay as they are.
 */
function fuse(model) {
  if (model.fused) return 0; model.fused = true; const groups = new Set(Object.values(model.parts)), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), bins = new Map(), prints = new Map(); let gone = 0; model.root.updateMatrixWorld(true);
  const plain = (o) => o.isMesh && !o.userData.decal && !o.material.transparent && !Array.isArray(o.material) && o.geometry.attributes.wear && !o.geometry.index && o.geometry.drawRange.count === Infinity && !o.children.length;
  const walk = (o, host) => { if (!o.visible || o.userData.moves) return; if (plain(o)) { const bin = bins.get(host) ?? bins.set(host, new Map()).get(host); (bin.get(o.material) ?? bin.set(o.material, []).get(o.material)).push(o); } else if (o.isMesh && o.userData.mark && o.userData.mark === o.material) (prints.get(host) ?? prints.set(host, []).get(host)).push(o); for (const c of o.children) walk(c, host); };
  for (const piece of [model.muzzleDevice, model.under, model.tactical, model.optic]) { if (!piece?.root?.parent) continue; let h = piece.root.parent; while (h !== model.root && !groups.has(h)) h = h.parent; walk(piece.root, h); }
  const M = model.M; for (const bin of bins.values()) { // a few square centimetres of rubber are not worth a draw call: they take the look of the dark part next to them
    const soft = bin.get(M.rubber), to = bin.get(M.polymerFine) ?? bin.get(M.bore); if (soft && to && soft.reduce((n, o) => n + o.geometry.attributes.position.count / 3, 0) < 1800) { to.push(...soft); bin.delete(M.rubber); }
  }
  for (const [host, bin] of bins) for (const [mat, list] of bin) {
    const own = host.children.find((c) => plain(c) && c.visible && c.material === mat && c.name === `${host.name}:${mat.name}` && c.position.lengthSq() === 0); if (list.length + (own ? 1 : 0) < 2) continue; inv.copy(host.matrixWorld).invert();
    const g = kit.merge([own?.geometry, ...list.map((o) => o.geometry.clone().applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld)))].filter(Boolean)); g.computeBoundingSphere();
    for (const o of list) { o.geometry.dispose(); o.removeFromParent(); gone++; }
    if (own) { own.geometry.dispose(); own.geometry = g; } else { const o = new THREE.Mesh(g, mat); o.name = `attached:${mat.name}`; o.layers.set(1); o.castShadow = o.receiveShadow = true; host.add(o); gone--; }
  }
  for (const [host, list] of prints) {
    if (list.length < 2) continue; inv.copy(host.matrixWorld).invert(); const [o, more] = kit.bakeMarks(list, list.map((m) => new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); if (more) continue;
    for (const m of list) { m.geometry.dispose(); m.removeFromParent(); } o.layers.set(1); host.add(o); gone += list.length - 1;
  }
  // springs and rods that never leave a long gun's receiver (a pistol shows its own with the slide back); hidden parts are still there for the gunsmith, which builds its own copy
  if (!model.spec.sidearm) for (const k of ['buffer', 'bufferSpring', 'recoilSpring', 'guideRod', 'lockingPiece']) model.parts[k]?.traverse((o) => { if (o.isMesh) { o.visible = false; gone++; } });
  return gone;
}
/** Build a complete gun. Returns the WeaponModel documented in docs/ARCHITECTURE.md. */
export async function assembleWeapon(id, loadout) {
  const stats = computeStats(id, loadout), L = stats.loadout, spec = WEAPONS[id], M = createMaterials({ finish: L.finish, wear: L.wear });
  const load = MODELS[`./models/${id}.js`] ?? MODELS['./models/_stub.js'], mod = await load(); await tick();
  const model = mod.default({ M, kit, opts: L, spec, stats }), root = model.root, A = model.anchors; root.name = `gun:${id}`; await tick();
  const put = (piece, a) => { if (piece.root && a) a.add(piece.root); return piece; }, cal = CALIBERS[spec.caliber].dims;
  const noMuzzle = spec.parts.barrel?.[L.barrel]?.noMuzzle;
  const muzzle = noMuzzle ? EMPTY : put(buildMuzzle(L.muzzle, { M, spec, stats, boreR: A.muzzle.userData.boreR ?? cal.br, threadR: A.muzzle.userData.threadR ?? cal.br * 2.2 }), A.muzzle);
  const under = A.underbarrel ? put(buildUnderbarrel(L.underbarrel, { M, spec, stats }), A.underbarrel) : EMPTY;
  const tactical = A.tactical ? put(buildTactical(L.tactical, { M, spec, stats }), A.tactical) : EMPTY;
  const optic = L.optic !== 'iron' && A.optic ? put(buildOptic(L.optic, { M, spec, stats }), A.optic) : null;
  model.onOptic?.(!!optic); // e.g. fold the irons, swap the slide for an RMR cut, add a dovetail mount
  Object.assign(model, { id, stats, spec, M, muzzleDevice: muzzle, under, tactical, optic, muzzleTip: muzzle.tip ?? A.muzzle, aim: optic?.aim ?? A.sight, gripL: under.grip ?? A.gripL });
  root.traverse((o) => { o.layers.set(1); if (o.isMesh && !o.userData.decal) { o.castShadow = true; o.receiveShadow = true; } });
  model.fuse = () => fuse(model); model.rest = {}; for (const [k, g] of Object.entries(model.parts)) model.rest[k] = { p: g.position.clone(), q: g.quaternion.clone() };
  model.dispose = () => { root.removeFromParent(); root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); };
  return model;
}
