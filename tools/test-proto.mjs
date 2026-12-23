// node tools/test-proto.mjs : wire format and interpolation, no browser needed
import assert from 'node:assert/strict';
import * as P from '../src/net/proto.js';
import { createRemote, newPose } from '../src/net/remote.js';
const V = (b) => new DataView(b.slice(0)), near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`); let seed = 7; const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32, R = (a, b) => a + rnd() * (b - a);
const FL = ['sprint', 'grounded', 'vaulting', 'reloading', 'light', 'laser', 'away', 'safe', 'alive'], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---- round trips
for (let i = 0; i < 5000; i++) {
  const p = { ...newPose(), x: R(-80, 98), y: R(-10, 40), z: R(-130, 62), yaw: R(-30, 30), pitch: R(-1.5, 1.5), lean: R(-1, 1), ads: rnd(), moving: rnd(), weapon: ['m4a1', 'awm', 'm249'][i % 3], hp: i % 101, stance: i % 3, vx: R(-6, 6), vy: R(-9, 9), vz: R(-6, 6) }; for (const f of FL) p[f] = rnd() < 0.5;
  const o = newPose(); assert.ok(P.decodePose(V(P.encodePose(p, i * 17 & 65535, i * 1e5)), o)); assert.equal(o.seq, i * 17 & 65535); assert.equal(o.tick, P.ticks(i * 1e5));
  for (const k of ['x', 'y', 'z']) near(o[k], p[k], 0.0026, k); near(wrap(o.yaw - p.yaw), 0, 6e-5, 'yaw'); near(o.pitch, p.pitch, 5e-5, 'pitch'); near(o.lean, p.lean, 0.005, 'lean'); near(o.ads, p.ads, 0.003, 'ads'); near(o.vx, p.vx, 0.041, 'vx'); near(o.vy, p.vy, 0.041, 'vy'); for (const k of [...FL, 'weapon', 'hp', 'stance']) assert.equal(o[k], p[k], k);
}
const d = { x: 0.36, y: -0.48, z: -0.8 }, s = P.decodeShot(V(P.encodeShot({ weapon: 'ak74m', suppressed: true, origin: { x: 1.234, y: 1.6, z: -9.87 }, dir: d }, 1234.5)));
assert.equal(s.tick, 12345); assert.equal(s.weapon, 'ak74m'); assert.equal(s.suppressed, true); near(s.origin.x, 1.234, 0.0026, 'o'); near(Math.hypot(s.dir.x - d.x, s.dir.y - d.y, s.dir.z - d.z), 0, 5e-5, 'dir');
assert.deepEqual(P.decodeHit(V(P.encodeHit({ zone: 'limb', dmg: 33.4, weapon: 'awm', distance: 87.26 }))), { zone: 'limb', dmg: 33, weapon: 'awm', distance: 87.3 });
const k = P.decodeDeath(V(P.encodeDeath({ killer: 'abc', zone: 'head', weapon: 'g17', distance: 12, dir: { x: 0, y: 0, z: -1 } }))); assert.equal(k.killer, P.uid('abc')); assert.equal(k.zone, 'head'); near(k.dir.z, -1, 1e-6, 'dz');
const k0 = P.decodeDeath(V(P.encodeDeath({ killer: null, zone: 'torso', weapon: 'g17' }))); assert.equal(k0.killer, 0); assert.equal(k0.dir, null);
const sp = P.decodeSpawn(V(P.encodeSpawn({ x: -40, y: 2, z: -100, yaw: -1 }))); near(sp.x, -40, 0.003, 'sx'); near(wrap(sp.yaw), -1, 1e-4, 'syaw');
assert.deepEqual(P.decodeHello(V(P.encodeHello({ nick: ' Стрелок\u202e\n 42 очень длинный', weapon: 'mp5', kills: 7, deaths: 70000 }))), { version: P.VERSION, weapon: 'mp5', kills: 7, deaths: 65535, nick: 'Стрелок 42 оче' });
assert.equal(P.decodeHello(V(P.encodeHello({ nick: '😀'.repeat(30), weapon: 'mp5', kills: 0, deaths: 0 }))).nick, '😀'.repeat(14)); assert.deepEqual(P.decodeHello(V(P.encodeHello({ nick: 'x', version: 9 }))), { version: 9 });
assert.deepEqual(P.decodePing(V(P.encodePing(4e9))), { t: 4e9 }); assert.deepEqual(P.decodePong(V(P.encodePong(1, 4e9))), { echo: 1, t: 4e9 });
P.encodePose({ ...newPose(), x: NaN, yaw: NaN, vx: Infinity, hp: undefined }, 0, 0); // never throws

// ---- malformed: wrong length, wrong type, random bytes
const good = [P.encodePose(newPose(), 1, 1).slice(0), P.encodeShot({ weapon: 'm4a1', origin: d, dir: d }, 1), P.encodeHit({ zone: 'head', dmg: 5, weapon: 'm4a1' }), P.encodeDeath({ killer: 'a', zone: 'head', weapon: 'm4a1' }), P.encodeSpawn({ x: 0, y: 0, z: 0 }), P.encodeHello({ nick: 'a', weapon: 'm4a1' }), P.encodePing(1), P.encodePong(1, 1)];
const dec = [(v) => P.decodePose(v, newPose()), P.decodeShot, P.decodeHit, P.decodeDeath, P.decodeSpawn, P.decodeHello, P.decodePing, P.decodePong];
good.forEach((b, i) => { for (let n = 0; n < b.byteLength; n++) assert.ok(!dec[i](new DataView(b.slice(0, n))), `short ${i}/${n}`); const long = new Uint8Array(b.byteLength + 1); long.set(new Uint8Array(b)); assert.ok(!dec[i](new DataView(long.buffer))); dec.forEach((f, j) => { if (j !== i) assert.ok(!f(V(b)), `type ${i}/${j}`); }); });
const finite = (o) => Object.values(o).every((x) => (x && typeof x === 'object' ? finite(x) : typeof x !== 'number' || Number.isFinite(x))); let accepted = 0;
for (let n = 0; n < 200000; n++) { const i = n % 8, b = new Uint8Array(good[i].byteLength + (i === 5 ? n % 40 : 0)); for (let j = 0; j < b.length; j++) b[j] = rnd() * 256; b[0] = i + 1; if (i === 5 && n % 3) { b[1] = P.VERSION; b[8] = b.length - 9; } const o = newPose(), r = i ? dec[i](new DataView(b.buffer)) : P.decodePose(new DataView(b.buffer), o) && o; if (r) { accepted++; assert.ok(finite(r)); if (r.nick !== undefined) assert.ok([...r.nick].length <= 14); } }

// ---- sequence and clock wrap
assert.equal(P.seqDiff(2, 65534), 4); assert.equal(P.seqDiff(65534, 2), -4); near(P.tickDiff(5, 2 ** 32 - 5), 1, 1e-9, 'tick');
{ const r = createRemote(), out = newPose(), t0 = 2 ** 32 / 10 - 500; let bad = 0; for (let i = 0; i < 120; i++) { const t = t0 + i * 1000 / 60; assert.ok(r.push(V(P.encodePose({ ...newPose(), x: i * 0.05, vx: 3 }, (65500 + i) & 65535, t)), t + 30)); r.sample(t + 30, out); if (i > 40 && Math.abs(out.x - (i * 0.05 - r.delay * 0.003)) > 0.02) bad++; } assert.equal(bad, 0); assert.equal(r.lost, 0); assert.ok(!r.push(V(P.encodePose(newPose(), (65500 + 119) & 65535, t0 + 119 * 1000 / 60)), 0), 'duplicate'); }

// ---- interpolation: a player who runs, turns, stops and starts; the wire has latency, jitter, loss and reordering
/** 3.2-5.8 m/s with real accelerations; ms -> pose */
function walk() { const T = []; let x = 0, z = 0, vx = 0, vz = 0, yaw = 0, w = 0, wx = 0, wz = 0, ww = 0; for (let t = 0; t < 62000; t++) { if (t % 900 === 0) { const go = rnd() < 0.75, sp = rnd() < 0.4 ? 5.8 : 3.2, a = R(-3, 3); wx = go ? Math.sin(a) * sp : 0; wz = go ? Math.cos(a) * sp : 0; ww = go ? R(-2.5, 2.5) : 0; } vx += (wx - vx) * 0.0065; vz += (wz - vz) * 0.0065; w += (ww - w) * 0.02; x += vx / 1000; z += vz / 1000; yaw += w / 1000; T.push([x, z, vx, vz, yaw]); } return T; }
function sim({ lat, jit, loss, fps = 60 }) {
  const T = walk(), at = (t) => T[Math.max(0, Math.min(T.length - 1, Math.round(t)))], r = createRemote(), out = newPose(), net = [], err = [], yawE = [], ages = []; let seq = 65000;
  for (let t = 0; t < 60000; t += 1000 / fps) { const [x, z, vx, vz, yaw] = at(t); seq = (seq + 1) & 65535; if (rnd() * 100 >= loss) net.push([t + lat + R(-jit, jit), V(P.encodePose({ ...newPose(), x: x % 100, z: z % 100, vx, vz, yaw }, seq, t + 5e5))]); }
  net.sort((a, b) => a[0] - b[0]); const t0 = P.tickDiff(net[0][1].getUint32(3, true), 5e6); let n = 0, jump = 0, px = 0, pz = 0, extra = 0, frames = 0;
  for (let t = 200; t < 59000; t += 1000 / 60) { while (n < net.length && net[n][0] <= t) r.push(net[n][1], net[n++][0]); if (!r.sample(t, out) || t < 3000) { px = out.x; pz = out.z; continue; }
    const sent = out.t * 1000 + t0, q = at(sent), e = Math.hypot(((out.x - q[0]) % 100 + 150) % 100 - 50, ((out.z - q[1]) % 100 + 150) % 100 - 50); err.push(e); yawE.push(Math.abs(wrap(out.yaw - q[4]))); ages.push(t - sent); frames++; if (sent > r.newest.at + t0) extra++;
    const st = Math.hypot(out.x - px, out.z - pz); if (st < 50) jump = Math.max(jump, st); px = out.x; pz = out.z; }
  const p = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)]; return { p50: p(err, 0.5), p95: p(err, 0.95), p99: p(err, 0.99), max: err.at(-1), yaw95: p(yawE, 0.95), age: p(ages, 0.5), delay: r.delay, jitter: r.jitter, extra: extra / frames, jump, lost: r.lost };
}
for (const c of [{ lat: 40, jit: 10, loss: 5 }, { lat: 5, jit: 1, loss: 0 }, { lat: 120, jit: 40, loss: 15 }, { lat: 40, jit: 10, loss: 5, fps: 30 }]) {
  const r = sim(c); console.log(JSON.stringify(c), `position error mm p50 ${(r.p50 * 1000).toFixed(1)} p95 ${(r.p95 * 1000).toFixed(1)} p99 ${(r.p99 * 1000).toFixed(1)} max ${(r.max * 1000).toFixed(0)} · yaw p95 ${(r.yaw95 * 57.3).toFixed(3)} deg · picture age ${r.age.toFixed(0)} ms, of it buffer ${r.delay.toFixed(0)} (jitter ${r.jitter.toFixed(1)}) · extrapolated ${(r.extra * 100).toFixed(1)}% · largest step ${(r.jump * 1000).toFixed(0)} mm`);
  if (c.lat === 40) { assert.ok(r.p95 < 0.02 && r.max < 0.15, 'interpolation error'); assert.ok(r.delay < 60 && r.age < 110, 'delay'); }
}
{ // silence: at most 100 ms of extrapolation, then hold; and nobody keeps sliding after a stop
  const r = createRemote(), o = newPose(); for (let i = 0; i < 60; i++) r.push(V(P.encodePose({ ...newPose(), x: i / 60 * 5, vx: 5 }, i, i * 1000 / 60)), i * 1000 / 60 + 40); for (let t = 1000; t < 3000; t += 16) r.sample(t, o); near(o.x, 59 / 60 * 5 + 0.5, 0.02, 'hold after 100 ms');
  const jump = createRemote(); jump.push(V(P.encodePose({ ...newPose(), x: 0 }, 1, 0)), 0); jump.push(V(P.encodePose({ ...newPose(), x: 60 }, 2, 17)), 17); for (let t = 17; t < 80; t += 3) { jump.sample(t, o); assert.ok(o.x === 0 || o.x === 60, 'a respawn must not glide'); }
}
console.log(`ok: round trips, malformed (${accepted} of 200000 random packets were valid by chance, all finite), wrap, interpolation`);
