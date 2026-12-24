// node tools/test-map-play.mjs [walk|grid|rays|maps|net|range ...]: tries to break the bazaar as a player would. Without names: everything, one browser per part.
// walk: random keys from every spawn and climbing with the real controller. grid: what is drawn against what blocks. rays: bullets through walls between lanes.
// maps: rooms and links across maps through the real menu. net: respawns, remote body, shots through cover. range: the range downloads nothing of the bazaar.
import { chromium } from 'playwright-core'; import { fileURLToPath } from 'node:url';
const ALL = ['walk', 'grid', 'rays', 'maps', 'net', 'range'], want = process.argv.slice(2).filter((x) => ALL.includes(x)), SHOTS = fileURLToPath(new URL('../shots/', import.meta.url));
const needsHost = !want.length || want.includes('net') || want.includes('maps');
const test = needsHost && await import('./test-host.mjs'), host = needsHost && await test.testHost();
const BASE = host?.base ?? 'http://localhost:5180/index.html';
let bad = 0, b; const errs = [], ok = (c, m, x) => { console.log(c ? 'ok  ' : 'FAIL', m, x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; return c; }, info = (m, x) => console.log('    ', m, x === undefined ? '' : JSON.stringify(x)), zz = (ms) => new Promise((r) => setTimeout(r, ms));
const watch = (p, n) => { p.on('pageerror', (e) => errs.push(`${n} ${String(e.stack).slice(0, 300)}`)); p.on('console', (m) => m.type() === 'error' && errs.push(`${n} ${m.text().slice(0, 300)}`)); }, ready = (p) => p.waitForFunction(() => window.__ready, null, { timeout: 90000 });
/** SLOW=3 node tools/test-map-play.mjs: longer waits on a busy machine */
const SLOW = +process.env.SLOW || 1, till = (p, f, a, t = 15000) => p.waitForFunction(f, a, { timeout: t * SLOW, polling: 50 }).then(() => true, () => false);
const open = async (cx, q, n) => { const p = await cx.newPage(); watch(p, n); await p.goto(BASE + q); await ready(p); return p; };

/** in the page: exact distance along a ray to the nearest collider, and helpers every part shares */
function lib() {
  G.manual = true; G.realRender = G.pipeline.render; G.realScope = G.scope.render; G.pipeline.render = () => {}; G.scope.render = () => {};
  const V = G.THREE.Vector3, plan = G.map.plan, list = G.world.colliders, r2 = (v) => +v.toFixed(2);
  const T = window.T = { V, plan, r2, seed: 7, rnd: () => { T.seed = (T.seed * 16807) % 2147483647; return T.seed / 2147483647; },
    box(o, d, L, pick) { let best = null, t = L; for (const c of list) { if (c.off || (pick && !pick(c))) continue; const ox = o.x - c.center[0], oz = o.z - c.center[2], O = [ox * c.cos - oz * c.sin, o.y - c.center[1], ox * c.sin + oz * c.cos], D = [d.x * c.cos - d.z * c.sin, d.y, d.x * c.sin + d.z * c.cos]; let a = 0, e = t; for (let k = 0; k < 3 && a <= e; k++) { if (Math.abs(D[k]) < 1e-9) { if (Math.abs(O[k]) > c.half[k]) e = -1; continue; } const u = (-c.half[k] - O[k]) / D[k], w = (c.half[k] - O[k]) / D[k]; a = Math.max(a, Math.min(u, w)); e = Math.min(e, Math.max(u, w)); } if (a <= e && a < t) { t = a; best = c; } } return best && { d: t, c: best }; },
    key: (a, on) => G.input.sim[on ? 'down' : 'up'](a), KEYS: ['forward', 'back', 'left', 'right', 'sprint', 'jump', 'walk', 'crouch', 'prone', 'leanL', 'leanR'],
    free() { for (const k of T.KEYS) T.key(k, false); }, tick(n = 1) { for (let i = 0; i < n; i++) { G.realDt = G.dt = 1 / 60; G.time += 1 / 60; G.player.update(1 / 60); G.input.endFrame(); } } };
  G.player.collision.sync();
}

/** in the page: BUDGET ms of random play from every spawn */
function wander(budget) {
  const P = G.player, C = P.collision, { plan, r2, V, rnd, key } = T, B = plan.BOUNDS, out = { frames: 0, metres: 0, zones: {}, outside: [], under: [], wedged: [], lens: [], roof: [], stuck: [], jam: [], high: [], steps: {} }, at = () => [r2(P.position.x), r2(P.position.y), r2(P.position.z)], put = (k, ...x) => { if (out[k].length < 3000) out[k].push([...at(), P.stance, r2(P.lean), P.vaulting ? 'vault' : r2(P.eyeHeight), out.frames, ...x]); };
  const off = G.bus.on('player:step', (e) => { const f = plan.floorAt(e.pos.x, e.pos.z), g = plan.groundHeight(e.pos.x, e.pos.z), k = e.pos.y > g + 0.03 ? 'on ' + (C.at(e.pos.x, e.pos.z, e.pos.y)?.id ?? 'prop') : f ? f.surface : 'wall'; const m = (out.steps[k] ??= {}); m[e.surface] = (m[e.surface] ?? 0) + 1; }), o = new V(), d = new V();
  const check = (n) => {
    const p = P.position, g = plan.groundHeight(p.x, p.z), c = G.camera.position; out.frames++; const z = plan.zoneAt(p.x, p.z); out.zones[z] = (out.zones[z] ?? 0) + 1;
    if (p.x <= B.x[0] + 0.01 || p.x >= B.x[1] - 0.01 || p.z <= B.z[0] + 0.01 || p.z >= B.z[1] - 0.01) put('outside'); if (!(p.y >= g - 0.02)) put('under', r2(g)); if (p.y > g + 1.75 && P.grounded) put('high', r2(p.y - g), C.at(p.x, p.z, p.y)?.id);
    if (!plan.floorAt(p.x, p.z) && P.grounded && p.y > 3.45) put('roof'); if (!P.vaulting && C.hits(p.x, p.z, p.y + 0.36, p.y + P.eyeHeight + 0.1, 0.24)) put('wedged', C.hits(p.x, p.z, p.y + 0.36, p.y + P.eyeHeight + 0.1, 0.24).id);
    const h = C.hits(c.x, c.z, c.y - 0.01, c.y + 0.01, 0.006); if (h) put('lens', h.id ?? h.piece ?? 'own', r2(c.x), r2(c.y), r2(c.z));
    else if (n % 6 === 0) { o.set(p.x, c.y, p.z); d.copy(c).sub(o); const L = d.length(); if (L > 0.02) { const q = G.world.raycast(o, d.divideScalar(L), L + 0.02); if (q) put('lens', 'drawn', q.object.name, r2(c.x), r2(c.y), r2(c.z)); } }
  };
  const escape = () => { const s = at(), from = P.position.clone(); let most = 0; T.free(); T.tick(75); if (P.stance !== 'stand') { P.setStance('stand'); T.tick(70); } for (let i = 0; i < 8 && most < 0.8; i++) { P.yaw = i * Math.PI / 4; key('forward', true); for (let k = 0; k < 40; k++) { if (k === 15) key('jump', true); if (k === 30) key('jump', false); T.tick(); } key('forward', false); most = Math.max(most, P.position.distanceTo(from)); } T.free(); if (most < 0.8) out.stuck.push([...s, r2(most)]); };
  const t0 = performance.now(); let round = 0;
  while (performance.now() - t0 < budget) { for (const [si, s] of plan.SPAWNS.entries()) { if (performance.now() - t0 > budget) break;
    P.teleport(s.x, s.z, s.yaw); P.setStance('stand', true); P.stamina = 1; T.free(); let goal = null, idle = 0, was = P.position.clone();
    for (let seg = 0; seg < 60; seg++) {
      for (const k of ['forward', 'back', 'left', 'right', 'sprint', 'walk', 'leanL', 'leanR', 'jump']) key(k, false); const r = rnd(); if (!goal || rnd() < 0.2) { const q = plan.SPAWNS[Math.floor(rnd() * plan.SPAWNS.length)]; goal = [q.x + (rnd() - 0.5) * 12, q.z + (rnd() - 0.5) * 12]; }
      P.yaw = r < 0.5 ? Math.atan2(P.position.x - goal[0], P.position.z - goal[1]) + (rnd() - 0.5) * 1.6 : rnd() * 6.283; P.pitch = (rnd() - 0.5) * 2.6; key(rnd() < 0.8 ? 'forward' : 'back', true); if (rnd() < 0.35) key(rnd() < 0.5 ? 'left' : 'right', true); if (rnd() < 0.6) key('sprint', true); if (rnd() < 0.3) key(rnd() < 0.5 ? 'leanL' : 'leanR', true);
      if (rnd() < 0.08) { key('crouch', true); T.tick(); key('crouch', false); } if (rnd() < 0.06) { key('prone', true); T.tick(); key('prone', false); } const hop = rnd() < 0.55, n = 20 + Math.floor(rnd() * 80), spin = rnd() < 0.3 ? (rnd() - 0.5) * 0.08 : 0; if (P.stance === 'prone' && rnd() < 0.5) P.setStance('stand');
      for (let i = 0; i < n; i++) { if (hop) key('jump', i % 26 < 16); P.yaw += spin; T.tick(); check(i); }
      const m = P.position.distanceTo(was); out.metres += m; if (m < 0.15) idle++; else idle = 0; was.copy(P.position); if (idle > 6) { escape(); idle = 0; was.copy(P.position); }
    }
    escape(); } round++; }
  off?.(); T.free(); out.rounds = round; return out;
}

/** in the page: every place next to something higher than a step, run into it with jump held, and again from wherever that leads */
function climb(budget) {
  const P = G.player, C = P.collision, { plan, r2, key } = T, seen = new Set(), queue = [], tops = new Map(), bad = [], from = new Map(), ids = new Set([...plan.TOPS, ...plan.PROPS, ...plan.FLOORS].map((t) => t.id)), k = (x, y, z) => `${Math.round(x / 0.6)},${Math.round(y / 0.2)},${Math.round(z / 0.6)}`, t0 = performance.now(); let runs = 0, low = 0;
  for (let x = plan.BOUNDS.x[0]; x < plan.BOUNDS.x[1]; x += 0.75) for (let z = plan.BOUNDS.z[0]; z < plan.BOUNDS.z[1]; z += 0.75) { if (!plan.floorAt(x, z)) continue; const y = plan.groundHeight(x, z); if (!C.clear(x, z, y + 0.35, y + 1.8, 0.28)) continue; const t = C.top(x, z, y + 1.7, 0.48); if (t > y + 0.36) queue.push([x, y, z, '']); } low = queue.length;
  // raised places first: they are what leads to a roof
  for (let i = 0; queue.length && performance.now() - t0 < budget; i++) { const s = queue.pop();
    for (let a = 0; a < 8; a++) { P.teleport(s[0], s[2], a * Math.PI / 4, 0, s[1]); P.setStance('stand', true); P.stamina = 1; T.free(); key('forward', true); key('sprint', a % 2 === 0); runs++; let top = 0;
      for (let f = 0; f < 80; f++) { key('jump', f % 22 < 15); T.tick(); const p = P.position, g = plan.groundHeight(p.x, p.z); if (P.grounded && (p.y > g + 0.3 || !plan.floorAt(p.x, p.z))) { const q = k(p.x, p.y, p.z); if (!seen.has(q)) { seen.add(q); const id = C.at(p.x, p.z, p.y)?.id ?? 'own', path = `${s[3]} <${[s[0], s[1], s[2]].map(r2)}|${a * 45}>`.slice(-160); queue.push([p.x, p.y, p.z, path]); const h = r2(p.y - g), o = tops.get(id); if (!o || h > o[0]) tops.set(id, [h, r2(p.x), r2(p.y), r2(p.z)]); if ((!ids.has(id) && (h > 1.7 || p.y > 3.45)) || (id !== 'own' && ids.has(id) === false && !plan.PROPS.some((q) => q.id === id) && !plan.FLOORS.some((q) => q.id === id))) bad.push([id, h, r2(p.x), r2(p.y), r2(p.z), path]); } } } } }
  T.free(); return { starts: low, runs, left: queue.length, raised: seen.size, tops: [...tops].sort((a, b) => b[1][0] - a[1][0]), bad: bad.slice(0, 30), badN: bad.length };
}

/** in the page: drawn against solid from standing places on a grid, 12 directions, three heights */
function grid(step, budget) {
  const { plan, V, r2, box } = T, C = G.player.collision, o = new V(), d = new V(), groups = new Map(), floor = [], t0 = performance.now(); let n = 0, pts = 0, off = 0, worst = 0;
  for (let x = plan.BOUNDS.x[0] + 0.13; x < plan.BOUNDS.x[1]; x += step) for (let z = plan.BOUNDS.z[0] + 0.17; z < plan.BOUNDS.z[1]; z += step) {
    if (performance.now() - t0 > budget) return { cut: x }; if (!plan.floorAt(x, z)) continue; const y = plan.groundHeight(x, z); if (!C.clear(x, z, y + 0.35, y + 1.8, 0.27)) continue; pts++;
    const f = G.world.raycast(o.set(x, y + 0.9, z), d.set(0, -1, 0), 1.6), fy = f ? r2(o.y - f.distance - y) : null; if (fy === null || Math.abs(fy) > 0.05) { floor.push([r2(x), r2(y), r2(z), fy, f?.object.name, plan.floorAt(x, z).id]); }
    for (const [hn, h] of [['knee', 0.45], ['chest', 1.2], ['head', 1.68]]) for (let a = 0; a < 12; a++) { const q = a * Math.PI / 6 + 0.11; o.set(x, y + h, z); d.set(Math.sin(q), 0, Math.cos(q)); n++; const s = box(o, d, 5), v = G.world.raycast(o, d, 5.5), sd = s?.d ?? 9, vd = v?.distance ?? 9; if (sd > 4.8 && vd > 4.8) continue; const e = vd - sd; if (Math.abs(e) < 0.13) continue; if (y > plan.groundHeight(x, z) + 9) continue;
      const near = Math.min(sd, vd); if (near > 4.8) continue; const gr = plan.groundHeight(x + d.x * near, z + d.z * near); if (o.y < gr + 0.15 || o.y < plan.groundHeight(x + d.x * (near + 0.25), z + d.z * (near + 0.25)) + 0.02) continue; off++; const hx = x + d.x * near, hz = z + d.z * near, key = `${e > 0 ? 'unseen' : 'ghost'}|${e > 0 ? s.c.id ?? s.c.piece ?? 'own' : v.object.name + ':' + v.surface}|${Math.round(hx / 2)},${Math.round(hz / 2)}`; let m = groups.get(key); if (!m) groups.set(key, m = { kind: e > 0 ? 'blocks, not drawn' : 'drawn, does not block', what: e > 0 ? s.c.id ?? s.c.piece ?? 'own collider' : v.object.name + ':' + v.surface, n: 0, max: 0, heights: {} }); m.n++; m.heights[hn] = (m.heights[hn] ?? 0) + 1; const big = Math.min(5, Math.abs(e)); if (big > m.max) { m.max = r2(big); m.eg = [r2(x), r2(o.y), r2(z), Math.round(q * 57.3), 'solid', r2(sd), 'drawn', r2(vd), 'at', r2(hx), r2(hz)]; } }
  }
  return { pts, rays: n, off, floor: floor.slice(0, 40), floorN: floor.length, groups: [...groups.values()].sort((a, b) => b.n - a.n) };
}

/** in the page: is there anything a bullet cannot pass in every wall between two places? */
function lanes(count) {
  const { plan, V, r2, rnd, box } = T, C = G.player.collision, pts = [], o = new V(), d = new V(), p = new V(), holes = [], pairs = {}; let n = 0, hit = 0, up = 0;
  while (pts.length < 900) { const x = plan.BOUNDS.x[0] + rnd() * 96, z = plan.BOUNDS.z[0] + rnd() * 105; if (!plan.floorAt(x, z)) continue; const y = plan.groundHeight(x, z); if (C.clear(x, z, y + 0.35, y + 1.8, 0.28)) pts.push([x, y, z, plan.zoneAt(x, z)]); }
  const wall = (c) => c.piece === 'wall' || c.piece === 'roof';
  for (let i = 0; i < count * 40 && n < count; i++) { const a = pts[Math.floor(rnd() * 900)], b = pts[Math.floor(rnd() * 900)], L = Math.hypot(a[0] - b[0], a[2] - b[2]); if (L > 38 || L < 1.5) continue; o.set(a[0], a[1] + [0.35, 1.1, 1.65][i % 3], a[2]); d.set(b[0], b[1] + [0.3, 1.2, 1.7][(i >> 2) % 3], b[2]).sub(o); const len = d.length(); d.divideScalar(len); const s = box(o, d, len, wall); if (!s) continue;
    // thin corners cut by a few centimetres prove nothing
    const back = box(p.set(o.x + d.x * len, o.y + d.y * len, o.z + d.z * len), d.clone().negate(), len, wall), chord = len - back.d - s.d; if (chord < 0.25) continue; n++; const k = [a[3], b[3]].sort().join('-'); pairs[k] = (pairs[k] ?? 0) + 1;
    let t = 0, stop = false, path = []; for (let q = 0; q < 24 && t < len; q++) { const h = G.world.raycast(p.copy(o).addScaledVector(d, t), d, len - t); if (!h) break; t += h.distance + 0.004; path.push([h.object.name, h.surface, h.thickness === Infinity ? 'inf' : h.thickness, r2(t)]); if (h.thickness === Infinity) { stop = true; break; } } if (stop) hit++; else holes.push({ a: [r2(o.x), r2(o.y), r2(o.z), a[3]], b: [r2(b[0]), r2(o.y + d.y * len), r2(b[2]), b[3]], wall: s.c.id, at: [r2(o.x + d.x * s.d), r2(o.y + d.y * s.d), r2(o.z + d.z * s.d)], chord: r2(chord), path: path.slice(0, 4) }); }
  return { rays: n, stopped: hit, pairs: Object.keys(pairs).length, holesN: holes.length, holes: holes.slice(0, 25) };
}

// ------------------------------------------------------------------ parts
const single = async (n) => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); watch(p, n); await p.goto(BASE + '?map=bazaar&auto&weapon=m4a1'); await ready(p); await p.evaluate(lib); return p; };
const some = (a, n = 8) => (a.length ? { n: a.length, eg: [...new Map(a.map((x) => [x.slice(0, 3).map((v) => Math.round(v)).join(), x])).values()].slice(0, n) } : undefined);
async function walk() {
  const p = await single('walk'), w = await p.evaluate(wander, 38000); info('frames, metres, rounds of all spawns', [w.frames, Math.round(w.metres), w.rounds]); info('time in zones', w.zones); ok(Object.keys(w.zones).length >= 17, 'the walks reach every zone', Object.keys(w.zones).length);
  for (const [k, m] of [['outside', 'never at the edge of the world'], ['under', 'never under the floor'], ['roof', 'never on a roof'], ['wedged', 'never inside a wall'], ['lens', 'the lens never in or behind a wall'], ['stuck', 'never stuck']]) { const v = w[k].filter((x) => x[5] === 'vault'), r = w[k].filter((x) => x[5] !== 'vault'), runs = r.filter((x, i) => !i || x[6] - r[i - 1][6] > 6).length; ok(!r.length, `${m} (vaults apart)`, r.length ? { frames: r.length, times: runs, ...some(r, 14) } : undefined); if (k !== 'stuck') ok(!v.length, `${m}: during a vault`, v.length ? { frames: v.length, over: [...new Set(v.map((x) => x[7]))].slice(0, 12), ...some(v, 6) } : undefined); } info('high places stood on', some(w.high, 12)); info('steps: what lies there -> what is heard', w.steps);
  const c = await p.evaluate(climb, 40000); info('climbing', { starts: c.starts, runs: c.runs, left: c.left, raised: c.raised }); info('highest over the ground, per thing', c.tops.slice(0, 40)); ok(!c.badN, 'no way up onto a building', { n: c.badN, eg: c.bad.slice(0, 12) }); await p.close();
}
async function gridPart() {
  const p = await single('grid'), r = await p.evaluate(`(${grid})(0.9,80000)`); if (r.cut !== undefined) return ok(false, 'grid ran out of time at x', r.cut); info('places, rays, differences over 13 cm', [r.pts, r.rays, r.off]); ok(!r.floorN, 'the drawn floor is where the feet are', r.floorN ? { n: r.floorN, eg: r.floor.slice(0, 14) } : undefined);
  const cars = r.groups.filter((g) => /car|truck/.test(g.what)); info('cars are boxes for the body, not for bullets and eyes: rays', cars.reduce((a, g) => a + g.n, 0)); for (const g of r.groups.filter((g) => !cars.includes(g)).slice(0, 45)) info(g.kind, [g.what, g.n, g.max, g.heights, g.eg.join(' ')]); info('groups in all', r.groups.length); await p.close();
}
async function rays() { const p = await single('rays'), r = await p.evaluate(`(${lanes})(9000)`); ok(!r.holesN, `walls stop bullets: ${r.stopped} of ${r.rays} lines, ${r.pairs} pairs of zones`); for (const h of r.holes) info('through', h); await p.close(); }

async function maps() {
  const cx = await b.newContext({ viewport: { width: 1280, height: 720 } }), A = await open(cx, '?quality=low', 'A'), st = (p) => p.evaluate(() => ({ map: G.map.id, active: G.net.active, code: G.net.code, search: location.search, hash: location.hash, nick: G.net.me.nick, peers: G.net.peers.size })); await A.waitForSelector('.nu-lobby', { state: 'visible' });
  const type = async (p, t) => { await p.locator('.nu-code').fill(''); await p.locator('.nu-code').pressSequentially(t); return p.locator('.nu-code').inputValue(); }, enter = (p) => p.locator('.nu-join button').click(), away = (p, f) => Promise.all([p.waitForNavigation({ timeout: 30000 * SLOW }), f()]).then(() => ready(p));
  await A.locator('.nu-field input').first().fill('Ёжик Вася'); await A.locator('.nu-maps label').nth(1).click(); await away(A, () => A.getByRole('button', { name: 'Создать комнату' }).click()); ok(await till(A, () => G.net.active), 'range menu -> new bazaar room', await st(A)); const code = (await st(A)).code;
  // a friend on the range, Russian layout, lower case
  const B = await open(cx, '?quality=low', 'B'), EN = 'qwertyuiopasdfghjklzxcvbnm', RU = 'йцукенгшщзфывапролдячсмить', ru = [...code.toLowerCase()].map((c) => (EN.includes(c) ? RU[EN.indexOf(c)] : c)).join(''); await B.locator('.nu-field input').first().fill('Боец Два'); const got = await type(B, ru); ok(got === code, 'a code typed on the Russian layout', [ru, got, code]);
  await away(B, () => enter(B)); ok(await till(B, () => G.net.active && G.net.peers.size === 1) && await till(A, () => G.net.peers.size === 1), 'range page, B-code -> same bazaar room', await st(B)); const bb = await st(B); ok((await st(A)).nick === 'Ёжик Вася', 'the nickname survives the reload (create)', (await st(A)).nick); ok(bb.nick === 'Боец Два', 'the nickname survives the reload (join)', bb.nick);
  await B.reload(); await ready(B); await B.locator('.nu-ask .nu-go').click(); const again = await till(B, () => G.net.active && G.net.peers.size === 1); ok(again, 'F5 inside a room', await st(B)); ok(await till(A, () => G.net.peers.size === 1), 'the room has no ghost after F5', await A.evaluate(() => [...G.net.peers.values()].map((q) => q.nick)));
  // leave, create again, on the other map
  await B.locator('.nu-quit').click().catch((e) => errs.push('B leave ' + String(e).slice(0, 150))); ok(await till(A, () => G.net.peers.size === 0), 'leaving is seen by the other'); const l = await st(B); ok(!l.active && !l.hash && l.map === 'bazaar', 'left: no code in the address', l); await B.waitForSelector('.nu-maps', { state: 'visible' }); await B.getByRole('button', { name: 'Создать комнату' }).click(); await till(B, () => G.net.active); const c2 = await st(B); ok(c2.active && c2.code[0] === 'B' && c2.code !== code , 'create again on the bazaar', c2);
  await B.locator('.nu-quit').click(); await B.locator('.nu-maps label').nth(0).click(); await away(B, () => B.getByRole('button', { name: 'Создать комнату' }).click()); ok(await till(B, () => G.net.active), 'bazaar -> new range room', await st(B)); const rc = (await st(B)).code; ok(rc[0] !== 'B', 'a range code never starts with B', rc);
  await A.locator('.nu-quit').click(); await type(A, rc); await away(A, () => enter(A)); ok(await till(A, () => G.net.active && G.net.peers.size === 1), 'bazaar page, range code -> same range room', await st(A)); const link = await A.evaluate(async () => (await import('/src/maps/maps.js')).inviteUrl(G.net.code)); info('invite of a range room', link);
  // plain links
  await A.close(); const D = await cx.newPage(); watch(D, 'D'); await D.goto(BASE + '?time=golden#room=' + code); await ready(D); await D.waitForSelector('.nu-ask', { state: 'visible' }); let s = await st(D); ok(s.map === 'bazaar' && /time=golden/.test(s.search), 'link with only #room=B... opens the bazaar', s);
  await D.goto('about:blank'); await D.goto(BASE + '#room=' + code); await ready(D); await D.waitForSelector('.nu-ask', { state: 'visible', timeout: 15000 }).catch(() => {}); s = await st(D); const ask = await D.locator('.nu-ask').innerText(); ok(s.map === 'bazaar' && !s.active && ask.includes(code) && ask.includes('Базар'), 'the same without test parameters asks first', { ...s, ask: ask.split('\n').slice(0, 4) }); await D.screenshot({ path: SHOTS + 'play-invite.png' });
  await D.goto('about:blank'); await D.goto(BASE + '?map=bazaar#room=' + rc); await ready(D); s = await st(D); ok(s.map === 'range' && !/map=/.test(s.search) && s.hash === '#room=' + rc, '?map=bazaar with a range code: the code wins', s);
  await D.goto('about:blank'); await D.goto(BASE + '#room=' + code.toLowerCase()); await ready(D); s = await st(D); ok(s.map === 'bazaar', 'a lower-case link', s); await D.getByRole('button', { name: 'Играть одному' }).click(); s = await st(D); ok(!s.hash && !s.active, 'declined: the code leaves the address', s);
  // back button after a map change; hash typed into an open page
  await D.goto(BASE + '?quality=low'); await ready(D); await D.waitForSelector('.nu-lobby'); await away(D, () => D.evaluate((c) => { location.hash = '#room=' + c; }, code)); s = await st(D); ok(s.map === 'bazaar', 'the code put into the address of an open range page', s); await cx.close();
  const cy = await b.newContext({ viewport: { width: 1280, height: 720 } }); await cy.addInitScript(() => { window.WebSocket = class extends EventTarget { readyState = 0; send() {} close() {} }; }); const E = await open(cy, '', 'E'); await E.waitForSelector('.nu-lobby', { state: 'visible' }); await E.locator('.nu-field input').first().fill('Боец Два'); await type(E, code); await away(E, () => enter(E)); await till(E, () => G.net.me.nick, null, 8000); s = await st(E); ok(s.map === 'bazaar' && s.nick === 'Боец Два' && s.hash === '#room=' + code, 'the nickname survives a join across maps (real link, no network)', s); await cy.close();
}

async function net() {
  const cx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const [A, B] = await Promise.all(['A', 'B'].map(n => open(cx, '?map=bazaar&auto&weapon=m4a1&quality=low', n)));
  const code = await A.evaluate(() => G.net.join());
  await B.evaluate(c => G.net.join(c), code);
  ok(await till(A, () => [...G.net.peers.values()][0]?.pose) && await till(B, () => [...G.net.peers.values()][0]?.pose), 'two pages in one room');
  for (const p of [A, B]) await p.evaluate(() => { G.peer = () => G.net.peers.values().next().value; G.log = []; for (const n of ['net:hit', 'net:death']) G.bus.on(n, (e) => G.log.push([n, e.zone, e.dmg])); G.bus.on('net:respawn', () => { const q = G.player.position; G.landed = [q.x, q.y, q.z, G.player.yaw]; }); G.hear = []; G.bus.on('player:step', (e) => G.hear.push(e.surface)); G.real = G.pipeline.render; G.pipeline.render = () => G.scene.updateMatrixWorld(); });
  const tp = (...args) => test.placePlayer(host.game, ...args);
  const poseAt = (p, x, z) => till(p, ([x, z]) => { const q = G.peer().pose; return Math.hypot(q.x - x, q.z - z) < 0.3; }, [x, z], 4000);
  const { player: victim } = await test.testPlayer(host.game, B);
  // Sample server respawns without waiting three seconds per sample.
  const HOLD = [[28, -36], [-34, -38], [-6, 12], [-4.5, -10], [39, -6], [40, 23], [5, -8], [-1, -40], [-38.5, -4], [-34, 27], [9, 29], [-15, 41], [20, -28], [-15, -40], [-21, -9.7], [40, -38]], land = [];
  for (let i = 0; i < 64; i++) {
    const [x, z] = HOLD[i % HOLD.length];
    await tp(A, x, z, i);
    if (!await poseAt(B, x, z)) { ok(false, 'pose did not arrive', [i, x, z]); break; }
    await B.evaluate(() => { G.landed = null; });
    victim.pose.alive = false;
    victim.respawnAt = performance.now();
    if (!await till(B, () => G.landed, null, 3000)) { ok(false, 'no respawn', i); break; }
    land.push(await B.evaluate(([x, z]) => { const q = G.landed, e = G.peer().pose, V = G.THREE.Vector3, o = new V(e.x, e.y + 1.68, e.z), d = new V(), see = [0.4, 1, 1.6].filter((h) => { d.set(q[0], q[1] + h, q[2]).sub(o); const L = d.length(); return !G.world.raycast(o, d.divideScalar(L), L, (m) => !m.userData.peer); }), s = G.map.spawns.find((s) => Math.hypot(s.x - q[0], s.z - q[2]) < 0.05); return { from: [x, z], at: [q[0], +q[1].toFixed(2), q[2]], zone: s?.zone, away: +Math.hypot(q[0] - e.x, q[2] - e.z).toFixed(1), see }; }, [x, z])); }
  const near = land.filter((l) => l.away < 12), seen = land.filter((l) => l.see.length); ok(land.length >= 60, 'deaths followed by a respawn', land.length); ok(land.every((l) => l.zone), 'always on a listed place'); ok(!near.length, 'never within 12 m of the enemy', near.slice(0, 5)); ok(!seen.length, 'never in his sight', seen.slice(0, 5)); info('nearest, places used', [Math.min(...land.map((l) => l.away)), new Set(land.map((l) => l.at.join())).size]); const rep = land.filter((l, i) => i && l.at.join() === land[i - 1].at.join()).length; info('same place twice in a row', rep);
  // ---- the body on slopes, stairs, platforms, crates
  await A.evaluate(() => { G.player.setStance('stand', true); }); const PLACES = [['short stairs', 13, -27.5, 0], ['ct ramp', 14, -43.5, 0], ['mid slope', -4, -20, 0], ['pit ramp', 40, 17, 0], ['site А', 26, -37, 0], ['lower stairs', -30.5, -9.7, 0], ['b back platform', -44, -46, 0], ['tunnel steps', -38.5, 5, 0], ['long ramp', 41, -27, 0], ['on the crate of mid', 0.4, -15.5, 0, -0.9]], body = [];
  for (const [n, x, z, yaw, h] of PLACES) for (const stance of ['stand', 'crouch', 'prone']) { await tp(B, x, z, yaw, h ?? null); await B.evaluate((s) => G.player.setStance(s, true), stance); await tp(A, x + (n.includes('А') ? 3 : 0.1), z + 2.4, 0); await poseAt(A, x, z); await zz(stance === 'prone' ? 1300 : 550);
    body.push([n, stance, ...(await A.evaluate(() => { const q = G.peer(), a = q.avatar, g = G.map.plan.groundHeight, box = new G.THREE.Box3(), t = new G.THREE.Box3(); let lo = 9, sink = 9; for (const m of a.hitboxes) { m.updateWorldMatrix(true, false); m.geometry.computeBoundingBox(); t.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); box.union(t); const cx = (t.min.x + t.max.x) / 2, cz = (t.min.z + t.max.z) / 2; sink = Math.min(sink, t.min.y - g(cx, cz)); } return [+(q.pose.y - g(q.pose.x, q.pose.z)).toFixed(2), +(box.min.y - q.pose.y).toFixed(2), +sink.toFixed(2), +(box.max.y - q.pose.y).toFixed(2)]; }))]); }
  info('place, stance: feet over the ground, lowest part from the feet, lowest part over its own ground, height'); for (const r of body) info('', r); ok(body.every((r) => Math.abs(r[2]) < 0.05 || r[0].includes('crate')), 'the remote body stands at the height of the floor'); await B.evaluate(() => G.player.setStance('stand', true));
  // ---- fire through cover: [from, victim, expect]
  const SHOTS_ = [['crate of the long street', 33.2, -11.5, 33.2, -16.4, 'some'], ['gate leaf of mid', -7.6, -28.9, -6.8, -26.2, 'some'], ['two crates of site А in a row', 28.6, -36.5, 28.6, -42.9, 'any'], ['container', 33.2, 12.8, 33.2, 5.6, 'any'], ['car in the garage yard', 5.4, 27.2, 5.4, 21.6, 'any'], ['wall between catwalk and long side', 8, -12, 11.9, -26, 'none'], ['parapet, chest, catwalk', 0.6, -9, 2.8, -9, 'none'], ['wall mid / tunnels', -10, -5, -14.5, -9.7, 'none'], ['wall site А / ramp', 22.2, -43, 20.6, -43, 'any'], ['screen of the long gate', 20.2, 9.2, 22.4, 9.2, 'none'], ['window sill of Б', -26.5, -44.5, -21.6, -44.5, 'any'], ['block in the pit mouth', 38, 12.3, 38, 15.4, 'any']];
  for (const [n, ax, az, bx, bz, expect] of SHOTS_) { await tp(A, ax, az); await tp(B, bx, bz); await poseAt(A, bx, bz); await zz(450); await A.evaluate(() => { G.hits = []; G.off?.(); G.off = G.bus.on('bullet:impact', (e) => G.hits.push([e.surface, e.object.name, e.thickness === Infinity ? 'inf' : e.thickness, +e.distance.toFixed(1), !!e.penetrated])); G.handling.ammo.m4a1.mag = 28; G.handling.mode = 'semi'; G.log.length = 0; }); victim.pose.hp = 100; let hp = 100;
    for (let k = 0; k < 2; k++) { await A.evaluate((k) => { const q = G.peer().pose, c = G.camera.position, dx = q.x - c.x, dz = q.z - c.z; G.player.yaw = Math.atan2(-dx, -dz); G.player.pitch = Math.atan2(q.y + (k ? 0.75 : 1.2) - c.y, Math.hypot(dx, dz)); }, k); await zz(150); await A.evaluate(() => G.input.sim.down('fire')); await zz(60); await A.evaluate(() => G.input.sim.up('fire')); await zz(330); }
    const r = await A.evaluate(() => ({ hits: G.log.filter((l) => l[0] === 'net:hit').map((l) => [l[1], l[2]]), path: G.hits.slice(0, 6) })); hp = await B.evaluate(() => G.net.me.hp); (expect === 'any' ? info : (m, x) => ok(expect === 'some' ? r.hits.length > 0 : !r.hits.length, m, x))(`fire: ${n}`, { ...r, hp }); }
  // ---- one look at the friend where feet matter
  let i = 0; for (const [n, ax, az, bx, bz] of [['stairs', 8.6, -27.5, 13, -27.5], ['ramp', 9, -43.5, 14, -43.5], ['mid', -5, -13, -4, -18.5], ['tunnel', -38.5, 0, -39, -5], ['siteb', -36, -36, -43.8, -44], ['long', 39, -4, 40, -11]]) { await tp(B, bx, bz, 2.4); await tp(A, ax, az); await poseAt(A, bx, bz); await zz(700); await A.evaluate(() => { const q = G.peer().pose, c = G.camera.position; G.player.yaw = Math.atan2(c.x - q.x, c.z - q.z); G.player.pitch = -0.1; G.pipeline.render = G.real; }); await zz(500); await A.screenshot({ path: `${SHOTS}play-body-${i++}-${n}.png` }); await A.evaluate(() => { G.pipeline.render = () => G.scene.updateMatrixWorld(); }); }
  await cx.close();
}
async function range() { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), got = []; watch(p, 'range'); p.on('request', (r) => /maps\/bazaar|zone-|look-|menu-map/.test(r.url()) && got.push(r.url())); await p.goto(BASE + '?auto&weapon=m4a1'); await ready(p); await zz(2500); ok(!got.filter((u) => /bazaar/.test(u)).length, 'the range downloads nothing of the bazaar', got); ok(await p.evaluate(() => G.map.id === 'range' && G.drills.list.length === 9 && G.targets.list.length > 10), 'the range has its targets and drills', await p.evaluate(() => [G.map.id, G.drills.list.length, G.targets.list.length])); await p.close(); }

const PARTS = { walk, grid: gridPart, rays, maps, net, range };
for (const n of want.length ? want : ALL) { console.log(`--- ${n}`); b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }); const stop = setTimeout(() => { console.log('TIMEOUT', n, errs.slice(0, 4)); b.close().finally(() => process.exit(1)); }, 170000 * SLOW);
  try { await PARTS[n](); } catch (e) { ok(false, `${n}: ${String(e.stack).slice(0, 500)}`); } finally { clearTimeout(stop); await b.close(); } }
if (host) await host.close();
ok(!errs.length, 'no errors on the pages', errs.length ? [...new Set(errs)].slice(0, 6) : undefined); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
