import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import WebSocket from 'ws';
import { createGameServer } from '../server/http.js';
import { createRoom } from '../server/room.js';
import { statsFor } from '../server/rules.js';
import { CODE, CAP, VERSION, encodeInput, encodePose, readSnapshot } from '../src/net/proto.js';
import { WEAPON_ORDER, defaultLoadout } from '../src/data/weapons.js';
import { SPAWNS, groundHeight } from '../src/maps/bazaar/plan.js';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const command = (seq, extra) => ({
  seq, life: 1, dt: 0.02, keys: 0, jump: false, stance: 0, yaw: 0, pitch: 0, ads: 1, away: false, ...extra,
});
const shot = (height = 1.65, x = 0) => ({
  weapon: 'm4a1', origin: { x, y: height, z: -0.7 }, dir: { x: 0, y: 0, z: -1 },
});

async function host(t, opts) {
  const app = createGameServer(opts);
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  t.after(() => app.close());
  const addr = '127.0.0.1:' + app.server.address().port;
  async function connect(code = '', extra = {}) {
    const ws = new WebSocket('ws://' + addr + '/ws', { origin: 'http://' + addr });
    const events = [], snapshots = [];
    ws.on('message', (data, binary) => {
      if (!binary) events.push(JSON.parse(data));
      else {
        const rows = [];
        readSnapshot(new DataView(data.buffer, data.byteOffset, data.byteLength), id => rows.push(id));
        if (rows.length) snapshots.push(rows);
      }
    });
    await once(ws, 'open');
    ws.send(JSON.stringify({ type: 'join', code, nick: ' Стрелок\u202e 7 ', version: VERSION, ...extra }));
    await once(ws, 'message');
    return { ws, events, snapshots, hello: events[0] };
  }
  return { addr, connect, rooms: app.game.rooms };
}

test('WebSocket admission, isolation, capacity, host departure and empty-room cleanup', { timeout: 10000 }, async t => {
  const { connect, rooms, addr } = await host(t, { maxRooms: 2 });
  assert.equal((await fetch('http://' + addr + '/healthz')).status, 200);
  assert.equal((await fetch('http://' + addr + '/server/map.json')).status, 404);
  assert.equal((await connect('AAAAAA')).hello.code, 'missing');
  assert.equal((await connect('I1O0XX')).hello.code, 'badcode');
  assert.equal((await connect('', { version: 1 })).hello.code, 'version');
  const a = await connect('', { hp: 1, kills: 42, id: 99 });
  const code = a.hello.code;
  assert.match(code, CODE);
  assert.equal(a.hello.map, 'range');
  assert.notEqual(code[0], 'B');
  assert.equal(a.hello.me.nick, 'Стрелок 7');
  assert.deepEqual([a.hello.me.hp, a.hello.me.kills, a.hello.me.id], [100, 0, 1]);
  const other = await connect();
  assert.notEqual(other.hello.code, code);
  assert.equal((await connect()).hello.code, 'busy');
  const clients = [];
  for (let i = 1; i < CAP; i++) clients.push(await connect(code));
  assert.equal(clients.at(-1).hello.peers.length, CAP - 1);
  assert.equal((await connect(code)).hello.code, 'full');
  await delay(100);
  assert.deepEqual(a.snapshots.at(-1), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(other.snapshots.at(-1), [1]);
  assert.equal(other.events.length, 1);
  a.ws.close();
  await once(a.ws, 'close');
  await delay(30);
  assert.equal(rooms.get(code).players.size, CAP - 1);
  assert.ok(clients[0].events.some(e => e.type === 'left' && e.id === 1));
  clients.push(await connect(code));
  assert.equal(clients.at(-1).hello.me.id, 1);
  await Promise.all(clients.map(({ ws }) => { ws.close(); return once(ws, 'close'); }));
  await delay(30);
  assert.equal(rooms.has(code), false);
  assert.equal(rooms.size, 1);
});

test('Bazaar codes, map admission, spawns and rejection of range-only actions', { timeout: 10000 }, async t => {
  const { connect, rooms } = await host(t);
  assert.equal((await connect('', { map: '__proto__' })).hello.code, 'badcode');
  const { hello } = await connect('', { map: 'bazaar' });
  assert.equal(hello.map, 'bazaar');
  assert.match(hello.code, /^B/);
  assert.equal(hello.me.safe, false);
  assert.equal((await connect(hello.code, { map: 'range' })).hello.code, 'badcode');
  const b = await connect(hello.code);
  assert.equal(b.hello.map, 'bazaar');
  assert.notDeepEqual([hello.x, hello.z], [b.hello.x, b.hello.z]);
  const room = rooms.get(hello.code), p = room.players.get(hello.me.id);
  for (const q of room.players.values()) {
    const { x, y, z, yaw } = q.pose;
    assert.ok(SPAWNS.some(s => s.x === x && s.z === z && s.yaw === yaw));
    assert.equal(y, groundHeight(x, z));
  }
  const now = performance.now();
  room.move(p, 'home', now);
  room.move(p, 'group', now + 1500);
  room.door(p, true, now);
  assert.equal(p.life, hello.me.life);
  room.input(p, command(1, { yaw: hello.yaw }), now);
  assert.equal(p.protectedUntil, now + 1500);
  room.input(p, command(2, { away: true }), now + 20);
  room.input(p, command(3), now + 40);
  assert.equal(p.protectedUntil, now + 1500);
});

test('only control inputs change the world, malformed and oversized messages stay isolated', { timeout: 10000 }, async t => {
  const { addr, connect, rooms } = await host(t);
  const foreign = new WebSocket('ws://' + addr + '/ws', { origin: 'https://other.invalid' });
  await assert.rejects(once(foreign, 'open'), /403/);
  const a = await connect(), b = await connect(a.hello.code);
  const room = rooms.get(a.hello.code), target = room.players.get(b.hello.me.id);
  const p = room.players.get(a.hello.me.id);
  for (const type of ['hit', 'kill', 'spawn', 'score', 'move']) {
    a.ws.send(JSON.stringify({ type, pad: '__proto__', from: 1, to: 2, hp: 0, dmg: 255, kills: 42, x: 90, z: -50 }));
  }
  a.ws.send(encodePose({ ...p.pose, x: 70, hp: 0 }, 1, 20));
  a.ws.send(new Uint8Array([3, 2, 1]));
  a.ws.send(encodeInput(command(1, { keys: 1 })));
  await delay(80);
  assert.equal(target.pose.hp, 100);
  assert.equal(p.kills, 0);
  assert.equal(p.pose.x, a.hello.x);
  assert.ok(p.pose.z < a.hello.z);
  assert.equal(p.ack, 1);
  a.ws.send(new Uint8Array(1025));
  await once(a.ws, 'close');
  assert.equal(room.players.size, 1);
  assert.equal(target.pose.hp, 100);
});

function duel() {
  const room = createRoom('ABC234', 0), events = [], received = [];
  const a = room.join('A', m => events.push(m), 0), b = room.join('B', m => received.push(m), 0);
  const place = (p, z, now) => {
    p.place([20, z, p === a ? 0 : Math.PI, 0], now);
    room.input(p, command(1, { life: p.life, yaw: p.pose.yaw }), now);
  };
  place(a, -15, 0);
  place(b, -27, 0);
  room.tick(20);
  const fire = (now, s = shot(), p = a) => {
    room.input(p, command(p.ack + 1, { life: p.life, shot: s }), now);
    room.tick(now + 20);
  };
  return { room, a, b, events, received, fire, place };
}

test('server ballistics, score, death, spectator join, timed respawn and stale input rejection', () => {
  const { room, a, b, fire, events } = duel();
  fire(40, shot(1.28));
  assert.ok(b.pose.hp < 80 && b.pose.hp > 40);
  fire(150);
  assert.equal(b.pose.alive, false);
  assert.deepEqual([a.kills, b.deaths], [1, 1]);
  const late = [];
  room.join('C', m => late.push(m), 200);
  assert.equal(late[0].peers[0].kills, 1);
  assert.equal(late[0].peers[1].alive, false);
  fire(250);
  assert.equal(events.filter(m => m.kill).length, 1);
  const life = b.life;
  room.tick(3169);
  assert.equal(b.pose.hp, 0);
  room.tick(3171);
  assert.equal(b.pose.hp, 100);
  assert.equal(b.pose.alive, true);
  assert.ok(b.pose.z < -1);
  assert.equal(b.protectedUntil, 4671);
  room.input(b, command(100, { life, keys: 1, shot: shot() }), 3200);
  assert.equal(b.ack, 0);
  assert.equal(b.protectedUntil, 4671);
  fire(3210, shot(), b);
  assert.equal(b.protectedUntil, 0);
});

test('the firing line is safe both ways, paused players and fresh spawns are protected', () => {
  const { a, b, place, fire, room } = duel();
  place(a, 3, 30);
  fire(50);
  assert.equal(a.bullets.active.length, 0);
  place(a, -15, 100);
  place(b, 3, 100);
  room.tick(120);
  room.input(a, command(2, { life: a.life, yaw: Math.PI, shot: { ...shot(), origin: { x: 0, y: 1.65, z: 0.7 }, dir: { x: 0, y: 0, z: 1 } } }), 180);
  room.tick(230);
  assert.equal(b.pose.hp, 100);
  place(b, -27, 250);
  b.protectedUntil = 500;
  room.tick(280);
  fire(350);
  assert.equal(b.pose.hp, 100);
  room.input(b, command(2, { life: b.life, away: true }), 410);
  fire(1450);
  assert.equal(b.pose.hp, 100);
});

test('movement time budget, impossible shots, cadence, magazines and reloads', () => {
  const { room, a, b, fire, received } = duel();
  fire(40, shot(1.65, 5));
  fire(60, { ...shot(), weapon: 'awm' });
  fire(80, { ...shot(), dir: { x: 1, y: 0, z: 0 } });
  assert.equal(b.pose.hp, 100);
  assert.equal(a.nextShot, 0);
  for (let i = 0; i < 30; i++) room.input(a, command(a.ack + 1, { life: a.life, dt: 0.1, keys: 1, shot: shot() }), 100);
  assert.ok(a.pose.z > -16);
  assert.equal(received.filter(m => m instanceof ArrayBuffer && m.byteLength === 21).length, 1);
  const original = a.pose.z;
  room.input(a, command(a.ack, { life: a.life, dt: 0.1, keys: 1 }), 110);
  assert.equal(a.pose.z, original);
  assert.ok(a.nextShot > 100 && a.nextShot < 180);
  for (const id of WEAPON_ORDER) assert.equal(statsFor(id, defaultLoadout(id)).id, id);
  assert.equal(statsFor('__proto__', {}), null);
  assert.equal(statsFor('m4a1', { ammo: 'bad' }), null);
  assert.ok(a.equip('python', {}, 110));
  for (let i = 0; i < 6; i++) fire(450 + i * 350, { ...shot(), weapon: 'python' });
  const next = a.nextShot;
  assert.ok(next > 2500);
  fire(2600, { ...shot(), weapon: 'python' });
  assert.equal(a.nextShot, next);
  room.input(a, command(a.ack + 1, { life: a.life, reloading: true }), 2700);
  fire(3800, { ...shot(), weapon: 'python' });
  assert.ok(a.nextShot > 3800);
});

test('the shoot house door is shared within the room and requires a nearby player', () => {
  const { room, a, b, events } = duel();
  room.door(a, true, 40);
  assert.equal(events.at(-1).dir, 0);
  a.place([-37.4, -37.6, Math.PI / 2, 0], 60);
  room.door(a, true, 70);
  assert.equal(events.at(-1).dir, 1);
  assert.equal(b.world.colliders.at(-1).off, true);
  let hello;
  room.join('Late', m => { hello = m; }, 80);
  assert.equal(hello.door, 1);
  room.door(a, false, 500);
  assert.equal(b.world.colliders.at(-1).off, false);
});
