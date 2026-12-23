// Bullets in flight. Every projectile runs on its own fixed 1/120 s grid counted from the moment it was fired, one segment ahead of what is drawn:
// the segment is integrated and raycast once, then played back, so frame rate and slow motion never change where a round lands.
import * as THREE from 'three';
import { rk4, dragTable, dragFactor } from './drag.js';
import { solveZero, trajectory } from './solver.js';
import { surfaceOf, penetrationDepth, residualSpeed, criticalAngle, skipChance } from './terminal.js';
import { rng, clamp } from '../core/math.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const H = 1 / 120, SKIN = 1e-3, MAX_TIME = 7, MAX_HITS = 4, MAX_TOUCH = 9, TRACER_BURN = 800, FLYBY = 2.5, TRACES = 24;
const sided = (m) => (Array.isArray(m) ? m.some((x) => x.side === THREE.DoubleSide) : m?.side === THREE.DoubleSide);

export function createBallistics(ctx) {
  const active = [], pool = [], traces = [], world = ctx.world, bus = ctx.bus;
  const s = new Float64Array(6), a = V(), b1 = V(), c = V(), e1 = V(), e2 = V(), im = new THREE.Matrix4(), nm = new THREE.Matrix3(), back = new THREE.Raycaster(), found = []; back.layers.enableAll();
  let shots = 0, traceN = 0, volley = null, near = null;

  // ------------------------------------------------------------ broad phase
  // A box round the next few segments picks the few meshes that matter; a volley of pellets shares one.
  const newCache = () => ({ box: new THREE.Box3(), set: new Set(), until: -1 }), sphere = new THREE.Sphere(), pick = (m) => near.has(m);
  const grow = (box, b) => { box.expandByPoint(b.p); box.expandByPoint(a.copy(b.p).addScaledVector(b.v, H * 5)); };
  function gather(cache, now) {
    cache.box.expandByScalar(0.6); cache.set.clear(); cache.until = now + H * 6;
    for (const m of world.shootables) {
      let bs = m.boundingSphere; if (!m.isInstancedMesh) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); bs = m.geometry.boundingSphere; }
      if (!bs || !(bs.radius < 1e4) || cache.box.intersectsSphere(sphere.copy(bs).applyMatrix4(m.matrixWorld))) cache.set.add(m);
    }
  }
  function candidates(b) {
    const g = b.group && !b.touches ? b.group : b, k = g.cache, ok = () => b.t <= k.until && k.box.containsPoint(b.p) && k.box.containsPoint(b.p1);
    if (ok()) return k.set; k.box.makeEmpty(); if (g === b) grow(k.box, b); else for (const o of g.list) if (o.group === g && o.alive && !o.touches) grow(k.box, o);
    gather(k, b.t); return k.set;
  }

  // ------------------------------------------------------------ geometry helpers
  /** Nearest wall of one object seen from behind between p and p + dir*len: {d, normal pointing along dir} or null. */
  function wallBehind(object, instanceId, p, dir, len) {
    back.ray.origin.copy(p).addScaledVector(dir, len); back.ray.direction.copy(dir).negate(); back.near = 0; back.far = len - 2e-4; back.firstHitOnly = false; found.length = 0; object.raycast(back, found);
    let best = null; for (const h of found) if ((instanceId === undefined || h.instanceId === instanceId) && (!best || h.distance > best.distance)) best = h; if (!best) return null;
    const n = V().copy(best.face.normal); im.copy(object.matrixWorld); if (object.isInstancedMesh) { const l = new THREE.Matrix4(); object.getMatrixAt(best.instanceId, l); im.multiply(l); } n.applyNormalMatrix(nm.getNormalMatrix(im)).normalize(); if (n.dot(dir) < 0) n.negate();
    return { d: len - best.distance, normal: n };
  }
  const local = (h) => { im.copy(h.object.matrixWorld); if (h.object.isInstancedMesh && h.instanceId !== undefined) { const l = new THREE.Matrix4(); h.object.getMatrixAt(h.instanceId, l); im.multiply(l); } return h.point.clone().applyMatrix4(im.invert()); };
  /** A bottle that burst on this very hit has no far side left to punch out. */
  const gone = (h) => { const o = h.object; if (!o.visible || !world.shootables.includes(o)) return true; if (o.isInstancedMesh && h.instanceId !== undefined) { if (h.instanceId >= o.count) return true; o.getMatrixAt(h.instanceId, im); return Math.abs(im.determinant()) < 1e-12; } return false; };
  function scatter(dir, angle, r) { if (angle <= 0) return dir; e1.crossVectors(dir, Math.abs(dir.y) > 0.9 ? e2.set(1, 0, 0) : UP).normalize(); e2.crossVectors(dir, e1); return dir.addScaledVector(e1, r.gauss() * angle).addScaledVector(e2, r.gauss() * angle).normalize(); }

  // ------------------------------------------------------------ trace for the HUD read-out and the bullet-path view
  // The last TRACES shots are kept; buffers are recycled after that, so copy the points to hold one longer.
  function newTrace(stats, o, dir) {
    const t = traces[traceN % TRACES] ??= { points: [], store: [], origin: V(), dir: V() }; traceN++;
    Object.assign(t, { stats, hit: null, impacts: (t.impacts = []), drop: 0, windage: 0, tof: 0, distance: 0, velocity: stats.mv, energy: 0, apex: 0, done: false, id: ++shots }); t.points.length = 0; t.origin.copy(o); t.dir.copy(dir); return t;
  }
  function mark(b) { const t = b.trace, i = t.points.length; t.points.push((t.store[i] ??= V()).copy(b.p)); if (!t.hit) t.apex = Math.max(t.apex, b.p.y - t.origin.y); }
  function report(b, hit, v) {
    const t = b.trace; t.impacts.push(hit); if (t.hit) return;
    // displacement from the line of departure: drop < 0 is below it, windage > 0 to the right
    a.subVectors(hit.point, t.origin); const along = a.dot(t.dir); a.addScaledVector(t.dir, -along); e1.crossVectors(t.dir, UP).normalize(); e2.crossVectors(e1, t.dir);
    t.hit = hit; t.drop = a.dot(e2); t.windage = a.dot(e1); t.tof = b.t; t.distance = b.travel; t.velocity = v; t.energy = hit.energy;
  }

  // ------------------------------------------------------------ flight
  function fire({ origin, dir, stats, seedVel, pellet }) {
    const am = stats.ammo, n = am.pellets ?? 1, b = pool.pop() ?? { pos: V(), prev: V(), vel: V(), p: V(), v: V(), p1: V(), v1: V(), wind: V(), cache: newCache(), shell: { object: null, instanceId: undefined, left: 0 } };
    const first = n === 1 || !(pellet > 0) || !volley; if (first) { volley = n > 1 ? { list: [], cache: newCache() } : null; clearMuzzle(origin); }
    b.p.copy(fixed ? from : origin); b.rand = rng(shots * 7919 + (pellet ?? 0) * 104729 + 17);
    b.v.copy(dir).normalize().multiplyScalar(stats.mv * (1 + clamp(b.rand.gauss(), -2.5, 2.5) * (am.moa ? 0.0015 : 0.003))); if (seedVel?.isVector3) b.v.add(seedVel);
    b.pos.copy(b.p); b.prev.copy(b.p); b.vel.copy(b.v); b.origin ??= V(); b.origin.copy(b.p);
    Object.assign(b, { stats, mass: am.mass, table: dragTable(am), K: dragFactor(am), t: 0, t0: ctx.time ?? 0, travel: 0, tracer: !!am.tracer, alive: true, ending: false, clock: 0, step: 0, planned: false, hits: 0, touches: 0, bounced: false, wear: 1, group: volley, pellet: pellet ?? 0, limit: n > 20 ? 2 : MAX_HITS, trace: null, hit: null, exitWall: null }); b.shell.object = null; b.cache.until = -1; volley?.list.push(b);
    if (first) { b.trace = api.lastShot = newTrace(stats, b.p, a.copy(b.v).normalize()); mark(b); }
    active.push(b); return b;
  }
  // The muzzle can poke through a wall the shooter is hugging: start on the shooter's side of it.
  const from = V(); let fixed = false;
  function clearMuzzle(o) { fixed = false; const cam = ctx.camera?.position; if (!cam) return; const d = c.subVectors(o, cam).length(); if (d < 0.05 || d > 1.7) return; c.divideScalar(d); const h = world.raycast(cam, c, d); if (h && h.surface !== 'paper') { fixed = true; from.copy(h.point).addScaledVector(c, -0.02); } }

  /** Integrate and raycast the next segment. */
  function plan(b) {
    if ((b.step++ & 3) === 0) { if (ctx.env?.windAt) ctx.env.windAt(b.p, b.t0 + b.t, b.wind); else b.wind.set(0, 0, 0); }
    s[0] = b.p.x; s[1] = b.p.y; s[2] = b.p.z; s[3] = b.v.x; s[4] = b.v.y; s[5] = b.v.z; rk4(s, H, b.wind, b.table, b.K);
    b.p1.set(s[0], s[1], s[2]); b.v1.set(s[3], s[4], s[5]); const L = c.subVectors(b.p1, b.p).length(); c.divideScalar(L || 1); b.len = L; b.dur = H; b.hit = null; b.exitWall = null; b.done = 0;
    near = candidates(b); const h = near.size ? world.raycast(b.p, c, L, pick) : null; let far = h ? h.distance : L;
    // hollow body entered earlier (car, drum, cabinet): find the far wall from the inside
    if (b.shell.object) { const w = wallBehind(b.shell.object, b.shell.instanceId, b.p, c, far); if (w) { far = w.d; b.exitWall = w; } else if ((b.shell.left -= L) < 0) b.shell.object = null; }
    if (h && !b.exitWall) b.hit = h; if (h || b.exitWall) b.dur = H * far / L; b.len = far; b.planned = true;
    if (!b.hit && !b.exitWall && b.p1.y < world.groundHeight(b.p1.x, b.p1.z) - 1.5) b.lost = true; else b.lost = false; // slipped under the terrain mesh
    if (b.bounced && ctx.camera) { const q = a.subVectors(ctx.camera.position, b.p).dot(c); if (q > 0 && q <= far) { b1.copy(b.p).addScaledVector(c, q); if (b1.distanceTo(ctx.camera.position) < FLYBY) b.flyby = q / far; } }
  }
  const speedAt = (b) => b.v.length() + (b.v1.length() - b.v.length()) * b.dur / H;
  const make = (b, h, dir, v, extra) => { const hit = { ...h, dir: dir.clone(), velocity: v, energy: 0.5 * b.mass * v * v, stats: b.stats, travel: b.travel, distance: b.travel, time: b.t, penetrated: false, ricochet: false, through: false, exit: false, pellet: b.pellet, tracer: b.tracer, ...extra }; hit.local = local(hit); return hit; };
  function kill(b) { b.alive = false; b.pos.copy(b.p); if (b.trace) { mark(b); b.trace.done = true; } if (b.group) { const l = b.group.list, i = l.indexOf(b); if (i >= 0) l.splice(i, 1); } }
  function relaunch(b, p, dir, v) { b.p.copy(p); b.v.copy(dir).multiplyScalar(v); b.planned = false; b.cache.until = -1; if (b.trace) mark(b); }

  /** target plates are AR500; everything else marked steel is mild */
  const armour = (h) => (h.surface === 'steel' && (h.object.userData.ar500 || h.target?.kind === 'steel' || h.target?.kind === 'plate') ? 'ar500' : h.surface);
  function strike(b) {
    const h = b.hit, v = speedAt(b), dir = c.lerpVectors(b.v, b.v1, b.dur / H).normalize().clone(), st = b.stats, surf = armour(h), M = surfaceOf(surf), sin = clamp(-dir.dot(h.normal), 0.01, 1), graze = Math.asin(sin), r = b.rand;
    b.p.copy(h.point); b.touches++; const thick = h.thickness ?? Infinity, crit = criticalAngle(st, surf, v), depth = penetrationDepth(st, surf, v, b.wear);
    // real way through: the far face if it is near the nominal depth, otherwise the nominal thickness of a sheet or of the wall of a hollow body
    let path = Infinity, exit = null, run = 0; if (thick < Infinity) { path = Math.min(thick / sin, thick * 5); const w = wallBehind(h.object, h.instanceId, h.point, dir, Math.min(path * 1.3 + 0.02, 6)); if (w) { exit = w; path = Math.min(path, w.d); run = w.d; } else run = path; }
    const light = path / depth < 0.03; if (surf !== 'paper' && surf !== 'fabric') b.hits++; // cloth and target sheets do not use up the budget of four
    const last = b.hits >= b.limit || b.touches >= MAX_TOUCH, passes = !last && path < depth && !(M.crit && graze < crit * 0.4 && path / depth > 0.25), v2 = passes ? residualSpeed(v, path, depth) : 0, through = passes && v2 > 25;
    const skips = !through && !last && v > 60 && r() < skipChance(graze, crit);
    let out = null, vo = 0;
    if (skips) {
      const g = clamp(graze * M.lift * (0.7 + 0.6 * r()), 0.012, 0.6); out = b1.copy(dir).addScaledVector(h.normal, sin).normalize().clone().multiplyScalar(Math.cos(g)).addScaledVector(h.normal, Math.sin(g)); scatter(out, M.rough * (0.6 + graze / crit), r);
      const up = out.dot(h.normal); if (up < 0.01) out.addScaledVector(h.normal, 0.012 - up).normalize(); vo = v * M.keep * (1 - 0.45 * clamp(graze / crit)) * (0.9 + 0.2 * r());
    }
    const hit = make(b, h, dir, v, { ricochet: skips, through, graze, out, outVelocity: skips ? vo : v2 }); if (b.trace) report(b, hit, v);
    bus.emit('bullet:impact', hit);
    // targets read `penetrated` as "it went through me", fx read it as "this is the exit hole": hence the copy
    try { h.target?.onHit?.(through ? { ...hit, penetrated: true } : hit); } catch (e) { console.error('[ballistics] onHit', e); }
    if (skips) { b.bounced = true; b.shell.object = null; b.K *= 1.7; b.wear *= 0.55; relaunch(b, a.copy(h.point).addScaledVector(h.normal, SKIN), out, vo); return; }
    if (!through) return kill(b);
    const k = path / depth, n = exit ? exit.normal : h.normal.clone().negate(), d2 = scatter(dir.clone(), light ? 0.0004 + k * 0.01 : 0.004 + 0.075 * k * k + 0.02 * k, r), pe = h.point.clone().addScaledVector(dir, run);
    if (!light) { b.wear *= st.ammoId === 'ap' ? 1 - 0.25 * k : 1 - 0.6 * k; b.K *= 1 + (st.ammoId === 'ap' ? 0.4 : 1.3) * k; }
    if (!exit && !sided(h.object.material) && !light) { b.shell.object = h.object; b.shell.instanceId = h.instanceId; b.shell.left = 7; Object.assign(b.shell, { surface: h.surface, thickness: thick, target: h.target }); }
    if (!gone(h)) { b.travel += run; bus.emit('bullet:impact', make(b, { ...h, point: pe, normal: n }, d2, v2, { penetrated: true, exit: true })); }
    relaunch(b, a.copy(pe).addScaledVector(d2, SKIN), d2, v2);
  }
  /** From inside a hollow body out through its far wall. */
  function breakOut(b) {
    const w = b.exitWall, S = b.shell, v = speedAt(b), dir = c.lerpVectors(b.v, b.v1, b.dur / H).normalize().clone(), sin = clamp(dir.dot(w.normal), 0.2, 1), path = S.thickness / sin, depth = penetrationDepth(b.stats, S.surface, v, b.wear), v2 = residualSpeed(v, path, depth), object = S.object;
    b.touches++; S.object = null; const point = b.p.clone(); if (v2 < 25 || b.touches >= MAX_TOUCH) return kill(b);
    const k = path / depth; b.wear *= 1 - 0.5 * k; scatter(dir, 0.004 + 0.06 * k * k, b.rand); const h = { point, normal: w.normal, object, instanceId: S.instanceId, surface: S.surface, thickness: S.thickness, target: S.target };
    if (!gone(h)) bus.emit('bullet:impact', make(b, h, dir, v2, { penetrated: true, exit: true })); relaunch(b, a.copy(point).addScaledVector(dir, SKIN), dir, v2);
  }

  /** Play at most one segment. Returns true while the bullet still has time to spend. */
  function advance(b) {
    if (!b.planned) { b.flyby = -1; plan(b); }
    const left = b.dur - b.done, dt = Math.min(left, b.clock); b.done += dt; b.clock -= dt; const f = b.dur > 0 ? b.done / b.dur : 1;
    if (b.flyby >= 0 && f >= b.flyby) { b1.copy(b.p).addScaledVector(c.copy(b.p1).sub(b.p).normalize(), b.len * b.flyby); b.flyby = -1; bus.emit('bullet:flyby', { pos: b1.clone(), velocity: b.v.length(), stats: b.stats }); }
    if (dt < left - 1e-12) { const g = b.done / H; b.pos.lerpVectors(b.p, b.p1, g); b.vel.lerpVectors(b.v, b.v1, g); return false; }
    b.t += b.dur; b.travel += b.len; if (b.travel > TRACER_BURN) b.tracer = false;
    if (b.exitWall) { b.p.addScaledVector(c.copy(b.p1).sub(b.p).normalize(), b.len); breakOut(b); } else if (b.hit) strike(b);
    else { b.p.copy(b.p1); b.v.copy(b.v1); b.planned = false; if (b.trace && !(b.step & 1)) mark(b); if (b.lost || b.t > MAX_TIME || b.travel > 3000 || b.v.lengthSq() < 400) kill(b); }
    if (b.alive) { b.pos.copy(b.p); b.vel.copy(b.v); } return b.alive && b.clock > 1e-9;
  }
  const api = {
    /** in flight: {pos, prev (last frame), vel, origin, stats, t, travel, tracer, alive, bounced, pellet}. A dead bullet stays for one frame, pos at its last impact. */
    active, fire, solveZero, trajectory, lastShot: null, fixedStep: H,
    update(dt) {
      if (!(dt > 0) || !active.length) return; let n = 0;
      for (const b of active) { if (!b.alive) { b.group = b.trace = b.hit = null; b.cache.set.clear(); pool.push(b); continue; } b.prev.copy(b.pos); b.clock += dt; active[n++] = b; } active.length = n;
      // one segment each in turn: impacts of a volley come out in time order and share the broad phase
      for (let busy = true; busy;) { busy = false; for (let i = 0; i < n; i++) { const b = active[i]; if (b.alive && b.clock > 1e-9 && advance(b)) busy = true; } }
    },
    clear() { for (const b of active) { b.alive = false; b.group = b.trace = b.hit = null; pool.push(b); } active.length = 0; },
  };
  return api;
}
