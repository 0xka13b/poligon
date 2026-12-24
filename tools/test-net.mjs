// npm run test:net — two Chrome pages connected to the real production server.
import { placePlayer } from './test-host.mjs';
import { once } from 'node:events';
import WebSocket from 'ws';
import { VERSION } from '../src/net/proto.js';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { createGameServer } from '../server/http.js';
const OUT = new URL('../net-shots/', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });
const app = createGameServer();
await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${app.server.address().port}/index.html?auto&weapon=m4a1&quality=low`;
let bad = 0, T0;
const ok = (c, m, x) => { console.log(c ? 'ok  ' : 'FAIL', m, x === undefined ? '' : JSON.stringify(x)); if (!c) bad++; }, info = (m, x) => console.log('    ', m, JSON.stringify(x)), zz = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }); T0 = Date.now();
setTimeout(() => { console.log('TIMEOUT'); b.close().finally(() => process.exit(1)); }, 240000).unref();

// ------------------------------------------------------------------ runs in the page
function hook() {
  const wall = () => performance.timeOrigin + performance.now(); G.log = []; G.fired = []; G.heard = []; G.track = []; G.keys = []; G.lines = 0; G.wall = wall;
  for (const n of ['net:hit', 'net:hurt', 'net:kill', 'net:death', 'net:respawn', 'net:shot', 'net:leave', 'target:hit']) G.bus.on(n, (e) => { if (n === 'net:shot') G.heard.push(wall()); G.log.push([n, { ...e, target: e?.target?.id }]); }); // both registered before join: they run first
  G.bus.on('weapon:fire', () => G.fired.push(wall())); G.peer = () => G.net.peers.values().next().value;
  const play = G.foley.play; G.foley.play = (k, o) => { if (k.startsWith('net.')) G.keys.push(k); return play(k, o); };
  const up = G.net.update; G.net.update = (dt) => { up(dt); const q = G.peer(), p = G.player; G.lines = Math.max(G.lines, G.scene.getObjectByName('net:shots')?.geometry.instanceCount ?? 0); if (G.rec) G.track.push([wall(), p.position.x, p.position.z, p.yaw, q?.pose?.x ?? 0, q?.pose?.z ?? 0, q?.pose?.yaw ?? 0]); };
  G.audio.start(); G.real = G.pipeline.render; G.pipeline.render = () => G.scene.updateMatrixWorld();
}
const errs = [], open = async (cx, n, pos, extra = '') => { const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(`${n} ${String(e.stack).slice(0, 300)}`)); p.on('console', (m) => { if (m.type() === 'error' && !/error from the audio device/i.test(m.text())) errs.push(`${n} ${m.text().slice(0, 300)}`); }); await p.goto(`${base}&pos=${pos}${extra}`); await p.waitForFunction(() => window.__ready, null, { timeout: 90000 }); await p.evaluate(hook); return p; };
const till = (p, f, a, t = 6000) => p.waitForFunction(f, a, { timeout: t, polling: 30 }).then(() => true, () => false);
const st = (p) => p.evaluate(() => { const q = G.peer(), m = G.net.me; return { me: [m.hp, m.kills, m.deaths, m.alive], safe: m.safe, peer: q && [q.hp, q.kills, q.deaths, q.alive], log: G.log.splice(0).map(([n, e]) => [n, e.zone, e.dmg, e.kill]) }; });
const tp = (...args) => placePlayer(app.game, ...args);
const key = (p, k, on) => p.evaluate(([k, on]) => G.input.sim[on ? 'down' : 'up'](k), [k, on]);
const aim = (p, dy) => p.evaluate((dy) => { const q = G.peer().pose, c = G.camera.position, dx = q.x - c.x, dz = q.z - c.z; G.player.yaw = Math.atan2(-dx, -dz); G.player.pitch = Math.atan2(q.y + dy - c.y, Math.hypot(dx, dz)); }, dy);
/** dy: height above the feet, or 'leg' / 'head' ...: the middle of that hitbox */
const shoot = async (p, dy) => { if (typeof dy === 'string') await p.evaluate((part) => { const m = G.peer().avatar.hitboxes.find((h) => h.userData.part === part), v = new G.THREE.Vector3(); m.geometry.computeBoundingBox(); m.geometry.boundingBox.getCenter(v).applyMatrix4(m.matrixWorld).sub(G.camera.position); G.player.yaw = Math.atan2(-v.x, -v.z); G.player.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); }, dy); else await aim(p, dy); await zz(120); await key(p, 'fire', 1); await zz(70); await key(p, 'fire', 0); await zz(350); };
const shots = (s) => s.log.filter((l) => l[0] === 'net:shot').length;
const med = (a) => { a = [...a].sort((x, y) => x - y); return a.length ? +a[a.length >> 1].toFixed(1) : null; }, p95 = (a) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)]?.toFixed(1);
const joined = async (A, B, t = 40000) => (await till(A, () => G.peer()?.pose, 0, t)) && (await till(B, () => G.peer()?.pose, 0, t));
/** fire event on A to SHOT handler on B; true pose of A against the pose B draws, as a pure time shift */
async function latency(A, B, name) {
  await tp(A, 20, -15); await tp(B, 20, -27, Math.PI); await zz(500); for (const p of [A, B]) await p.evaluate(() => { G.fired = []; G.heard = []; G.track = []; G.rec = true; });
  for (const k of ['right', 'left', 'right', 'left']) { await key(A, k, 1); await A.evaluate(() => { G.player.yaw += 0.2; }); await zz(650); await key(A, k, 0); }
  await zz(150); for (const p of [A, B]) await p.evaluate(() => { G.rec = false; }); const a = await A.evaluate(() => G.track), c = await B.evaluate(() => G.track);
  let best = [9, 0], n = 0; for (let s = 0; s < 300; s += 1) { let e = 0, i = 0; n = 0; for (const r of c) { const t = r[0] - s; while (i < a.length - 2 && a[i + 1][0] < t) i++; if (t < a[0][0] || a[i + 1][0] < t) continue; const k = (t - a[i][0]) / (a[i + 1][0] - a[i][0]), x = a[i][1] + (a[i + 1][1] - a[i][1]) * k; e += (x - r[4]) ** 2; n++; } e = Math.sqrt(e / n); if (e < best[0]) best = [e, s]; }
  await A.evaluate(() => { G.player.pitch = 0.5; G.handling.mode = 'auto'; }); for (let i = 0; i < 3; i++) { await key(A, 'fire', 1); await zz(300); await key(A, 'fire', 0); await zz(200); } await zz(300);
  const f = await A.evaluate(() => G.fired), h = await B.evaluate(() => G.heard), d = f.length === h.length ? h.sort().map((t, i) => t - f[i]) : [];
  const more = await B.evaluate(() => { const q = G.peer(); return { rtt: +q.rtt.toFixed(1), buffer: +q.remote.delay.toFixed(1), lost: q.remote.lost, got: q.remote.count }; }), fps = (t) => Math.round((t.length - 1) / (t.at(-1)[0] - t[0][0]) * 1000);
  info(`${name}: shot event -> handler, ms`, { median: med(d), p95: p95(d), max: +Math.max(...d).toFixed(1), shots: `${h.length}/${f.length}` }); info(`${name}: pose, true on A -> drawn on B`, { ms: best[1], rmsErrorMm: +(best[0] * 1000).toFixed(1), samples: n, fpsA: fps(a), fpsB: fps(c), ...more });
  ok(h.length === f.length && f.length > 5, `${name}: every shot arrives`, [f.length, h.length]); return { shot: med(d), pose: best[1] };
}

try {
  const cx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const A = await open(cx, 'A', '20,-15,0,0'), B = await open(cx, 'B', '20,-27,180,0');
  info('boot, s', (Date.now() - T0) / 1000);
  const heavy = await A.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()).filter((n) => /^(link|proto|remote|avatar|combat|dist)[-.]/.test(n))); ok(!heavy.filter((n) => !/^proto-/.test(n)).length, 'single player loads no multiplayer code but the lobby', heavy);
  // ---- through the interface: create, type the code, Enter
  for (const p of [A, B]) { await p.evaluate(() => G.setState('menu', 'pause')); await p.waitForSelector('.nu-lobby', { state: 'visible' }); } let t = Date.now(); await A.getByRole('button', { name: 'Создать комнату' }).click(); await till(A, () => G.net.active, 0, 30000); const code = await A.evaluate(() => G.net.code);
  await B.locator('.nu-code').click(); const gun = await B.evaluate(() => G.handling.id); await B.keyboard.type(code.toLowerCase()); await B.keyboard.press('Enter'); ok(await joined(A, B), 'join by code, see each other', { code, ms: Date.now() - t }); ok(await B.evaluate((g) => G.state === 'menu' && G.handling.id === g && G.settings.state.current === g, gun), 'typing the code touches neither gun nor menu');
  for (const p of [A, B]) await p.evaluate(() => G.setState('play'));
  await B.keyboard.down('Tab'); await zz(80); ok(await B.evaluate(() => !document.querySelector('.nu-board').hidden && G.state === 'play'), 'Tab: scoreboard, not gunsmith'); await B.keyboard.up('Tab');
  await latency(A, B, 'WebSocket');

  // ---- what one sees of the other
  const same = async (m) => { await zz(450); const [a, c] = [await A.evaluate(() => { const p = G.player; return [p.position.x, p.position.y, p.position.z, p.yaw, p.pitch, p.stance, G.handling.id]; }), await B.evaluate(() => { const q = G.peer().pose; return [q.x, q.y, q.z, q.yaw, q.pitch, ['stand', 'crouch', 'prone'][q.stance], q.weapon]; })]; const d = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), w = Math.abs(Math.sin((a[3] - c[3]) / 2)) * 2; ok(d < 0.02 && w < 0.01 && Math.abs(a[4] - c[4]) < 0.01 && a[5] === c[5] && a[6] === c[6], m, { mm: +(d * 1000).toFixed(1), stance: c[5], weapon: c[6] }); };
  await tp(A, 20, -15); await tp(B, 20, -27, Math.PI); await same('poses agree'); await key(A, 'forward', 1); await zz(500); const mv = await B.evaluate(() => G.peer().pose.moving); await key(A, 'forward', 0); await same('after a walk'); ok(mv > 0.2, 'walking is seen', mv);
  await A.evaluate(() => G.player.setStance('crouch')); await same('crouch'); await A.evaluate(() => G.player.setStance('stand')); await A.evaluate(() => { G.handling.equip('ak74m'); }); await till(A, () => G.handling.id === 'ak74m'); await zz(800); await same('another weapon'); await A.evaluate(() => { G.handling.equip('m4a1'); }); await till(A, () => G.handling.id === 'm4a1'); await zz(1200);
  await tp(A, 20, -15); await key(A, 'ads', 1); await A.evaluate(() => { G.handling.mode = 'semi'; }); await zz(1000); await st(A); await st(B); await B.evaluate(() => { G.keys = []; G.lines = 0; });
  await shoot(A, 'leg'); let a = await st(A), c = await st(B); ok(c.log.some((l) => l[0] === 'net:shot') && await B.evaluate(() => G.lines > 0 && G.keys.includes('net.m4a1')), 'the shot is drawn and heard on the other side', await B.evaluate(() => ({ quads: G.lines, sounds: G.keys, bank: G.foley.voices?.bank?.['net.m4a1']?.length })));
  const leg = 100 - c.me[0]; await shoot(A, 1.15); c = await st(B); const chest = 100 - leg - c.me[0]; ok(leg > 10 && chest > 1.4 * leg && chest < 50, 'health by zone', { leg, chest }); ok(c.log.some((l) => l[0] === 'net:hurt'), 'the victim is told where from'); await zz(200); a = await st(A); ok(a.peer[0] === c.me[0], 'the shooter sees the same health', a.peer[0]);
  for (let i = 0; i < 3 && await B.evaluate(() => G.net.me.alive); i++) await shoot(A, 'head'); a = await st(A); c = await st(B); ok(!c.me[3] && c.log.some((l) => l[0] === 'net:kill' && l[1] === 'head') && a.log.some((l) => l[0] === 'net:hit' && l[3]), 'a head shot kills', c.log); ok(a.me[1] === 1 && a.peer[2] === 1 && c.me[2] === 1 && c.peer[1] === 1, 'score on both sides', [a.me, a.peer, c.me, c.peer]);
  ok(await till(B, () => G.net.me.alive) && await till(A, () => G.peer().alive && G.peer().pose.alive), 'respawn, seen by the killer', (await st(B)).me);
  // ---- the shed is safe, both ways
  await zz(1600); await tp(B, 20, -10, Math.PI); await tp(A, 20, 3); await zz(500); await st(A); await shoot(A, 1.15); await shoot(A, 1.15); c = await st(B); ok((await st(A)).safe && shots(c) === 2 && c.me[0] === 100, 'nobody is hurt from the safe zone', c.me[0]);
  await tp(A, 20, -22); await tp(B, 20, 3, 0); await zz(500); await shoot(A, 1.15); await shoot(A, 1.15); c = await st(B); ok(c.safe && shots(c) === 2 && c.me[0] === 100, 'nobody is hurt in the safe zone', c.me[0]);
  // ---- a wall between them
  const wall = await A.evaluate(() => { const V = G.THREE.Vector3, o = new V(), d = new V(), free = (x, z, y) => G.player.collision.clear(x, z, y + 0.1, y + 1.9, 0.5); G.player.collision.sync(); for (let z = -14; z > -80; z -= 2) for (let x = -40; x < 60; x += 2) { const y = G.world.groundHeight(x, z), y2 = G.world.groundHeight(x, z - 10); if (Math.abs(y - y2) > 0.4 || !free(x, z, y) || !free(x, z - 10, y2)) continue; let all = true, m; for (const [h, s] of [[0.5, 0], [1.2, 0], [1.6, 0], [1.2, 0.35], [1.2, -0.35]]) { m = G.world.raycast(o.set(x + s, y + h, z), d.set(0, 0, -1), 9.4, (q) => !q.userData.peer); if (!m || m.object.name.startsWith('terrain') || !(m.object.userData.thickness > 0.35)) { all = false; break; } } if (all) return [x, z, m.object.name, m.surface, String(m.object.userData.thickness), +m.distance.toFixed(1)]; } return null; });
  if (wall) { await tp(A, wall[0], wall[1]); await tp(B, wall[0], wall[1] - 10, Math.PI); await zz(700); await shoot(A, 1.15); await shoot(A, 1.6); await shoot(A, 1.15); c = await st(B); ok(c.me[0] === 100 && shots(c) === 3, 'a wall stops bullets', [wall, c.me[0]]); } else ok(false, 'no wall found for the test');
  // Client edits to the predicted feet do not move the server-side body.
  await tp(A, 20, -15); await tp(B, 20, -27, Math.PI);
  await A.evaluate(() => G.player.teleport(70, -80));
  ok(await till(A, () => Math.abs(G.player.position.x - 20) < 0.1), 'server corrects client teleport');
  // ---- leave and return
  const left = await A.evaluate(() => [G.net.me.kills, G.net.me.deaths]), room = await A.evaluate(() => G.net.code); await B.evaluate(() => G.net.leave()); ok(await till(A, () => !G.net.peers.size && !G.world.shootables.some((m) => m.userData.peer)), 'leaving takes the body away'); t = Date.now(); await B.evaluate((c) => { G.net.join(c); }, room); ok(await joined(A, B), 'back in the room', { ms: Date.now() - t }); ok(JSON.stringify((await st(B)).peer.slice(1, 3)) === JSON.stringify(left), 'with the score kept', left);

  await tp(A, 20, -15); await tp(B, 20, -22, Math.PI + 0.35); await zz(600);
  // ---- the picture
  const pic = async (p, n) => { await p.evaluate(() => { G.pipeline.render = G.real; }); await zz(1200); await p.evaluate(() => { G.manual = true; }); await p.screenshot({ path: `${OUT}${n}.jpg`, quality: 88, type: 'jpeg' }); await p.evaluate(() => { G.manual = false; G.pipeline.render = () => G.scene.updateMatrixWorld(); }); };
  await aim(A, 1.3); await key(B, 'fire', 0); await pic(A, 'a-sees-b');
  await A.evaluate(() => G.player.setStance('crouch')); await aim(B, 1.0); await zz(700); await pic(B, 'b-sees-a-crouch'); await A.evaluate(() => G.player.setStance('stand'));

  const extra = [];
  for (let i = 0; i < 6; i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${app.server.address().port}/ws`);
    await once(ws, 'open');
    ws.send(JSON.stringify({ type: 'join', version: VERSION, nick: 'Бот ' + i, code: room }));
    await once(ws, 'message');
    extra.push(ws);
  }
  ok(await till(A, () => G.net.peers.size === 7 && [...G.net.peers.values()].every(q => q.pose)), 'all eight slots visible');
  for (const ws of extra) ws.close();
  ok(await till(A, () => G.net.peers.size === 1), 'six simultaneous departures');
  await A.evaluate(() => G.drills.start('rack'));
  ok(await till(A, () => Math.abs(G.player.position.x + 3.6) < 0.1), 'server authorizes a drill start');
  await A.evaluate(() => G.drills.stop());
  await app.close();
  ok(await till(A, () => !G.net.active && G.net.status === 'failed' && !G.net.peers.size), 'server disconnect returns to solo');
  ok(!errs.length, 'no errors on either page', errs.length ? [...new Set(errs)].slice(0, 6) : undefined);
} catch (e) { ok(false, String(e.stack).slice(0, 700)); console.log(errs.slice(0, 5)); } finally { await b.close(); await app.close(); } console.log(bad ? `${bad} FAILED` : 'all passed', (Date.now() - T0) / 1000, 's'); process.exit(bad ? 1 : 0);
