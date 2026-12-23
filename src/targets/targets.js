import { buildSteel } from './steel.js';
import { buildPopups } from './popups.js';
import { buildPaper } from './paper.js';
import { buildBreakables } from './breakables.js';
/**
 * Registry. A target: { id, kind:'steel'|'popup'|'paper'|'breakable'|'mover'|'plate', distance (m), position:Vector3, active,
 *   onHit(hit), reset(), up?(), down?(), isDown? }. A target reports with registry.report(target, hit, {zone, points, kill}).
 */
export async function createTargets(ctx) {
  const list = [], updaters = [];
  const T = { list, warm: [], /* pooled effect meshes, hidden until used: impactFx.prewarm draws them once */ add(t) { list.push(t); return t; }, onUpdate(fn) { updaters.push(fn); }, get: (id) => list.find((t) => t.id === id), byKind: (k) => list.filter((t) => t.kind === k),
    report(target, hit, { zone = 'hit', points = 1, kill = false } = {}) { ctx.bus.emit('target:hit', { target, hit, zone, points, kill, distance: hit.travel ?? target.distance, time: ctx.time }); },
    resetAll() { for (const t of list) t.reset?.(); ctx.bus.emit('targets:reset', {}); }, update(dt) { for (const f of updaters) f(dt); } };
  ctx.targets = T; for (const f of [buildSteel, buildPopups, buildPaper, buildBreakables]) { try { await f(ctx, T); } catch (e) { console.error('[targets]', e); } } return T;
}
