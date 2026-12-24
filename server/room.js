import { CAP, VERSION, shotEvent, encodeSnapshot } from '../src/net/proto.js';
import { createFighter, destination, spawnPoint } from './player.js';
import { mapOfCode } from '../src/maps/room.js';
import { createDoor, levels } from './world.js';
import { RESPAWN, damage } from './rules.js';

const profile = p => ({
  id: p.id, nick: p.nick, kills: p.kills, deaths: p.deaths, weapon: p.pose.weapon,
  hp: p.pose.hp, alive: p.pose.alive, safe: p.pose.safe, away: p.pose.away, life: p.life,
});

export function createRoom(code, now) {
  const map = levels[mapOfCode(code)];
  const players = new Map(), gate = map.id === 'range' ? createDoor() : null;
  let seq = 0, previous = now, nextSnapshot = now, clock = now, nextDoor = now;
  function broadcast(message, except) {
    for (const p of players.values()) if (p !== except) p.send(message);
  }

  function join(nick, send, now) {
    if (players.size >= CAP) return null;
    let id = 1;
    while (players.has(id)) id++;
    const start = map.spawns ? spawnPoint(map, players) : destination(map, id, 'home');
    const p = createFighter(id, nick, now, impact, map, gate, start);
    p.send = send;
    for (const other of players.values()) {
      other.world.shootables.push(...p.rig.hitboxes);
      p.world.shootables.push(...other.rig.hitboxes);
    }
    send({ type: 'welcome', version: VERSION, code, now, map: map.id, door: gate?.dir ?? 0, me: profile(p), x: p.pose.x, z: p.pose.z, yaw: p.pose.yaw,
      peers: Array.from(players.values(), profile) });
    broadcast({ type: 'joined', player: profile(p) });
    players.set(id, p);
    return p;
  }

  function leave(p) {
    if (players.get(p.id) !== p) return;
    players.delete(p.id);
    for (const other of players.values()) for (const mesh of p.rig.hitboxes) other.world.removeShootable(mesh);
    for (const mesh of p.rig.hitboxes) delete mesh.userData.fighter;
    p.rig.dispose();
    p.bullets.clear();
    broadcast({ type: 'left', id: p.id });
  }

  function input(p, m, now) {
    const fire = p.input(m, now, players);
    if (fire && p.fire(m.shot, now)) broadcast(shotEvent(p.id, m.shot, now), p);
  }

  function move(p, pad, now) {
    const dest = destination(map, p.id, pad);
    if (!dest || !p.pose.alive || now < p.nextMove) return;
    if (pad !== 'home') p.startDrill();
    p.nextMove = now + 1000;
    p.nextShot = Math.max(now + 500, p.nextShot);
    broadcast({ type: 'move', ...p.place(dest, now) });
  }

  function door(p, open, now) {
    if (!gate) return;
    const [x, , z] = gate.panel.center, q = p.pose;
    if (q.alive && !q.away && now >= nextDoor && Math.abs(q.x - x) <= 2.1 &&
        Math.abs(q.z - z) < 0.95 && q.y < 1.5 && !!gate.dir !== open) {
      gate.set(open ? (q.x > x ? 1 : -1) : 0);
      nextDoor = now + 250;
      broadcast({ type: 'door', dir: gate.dir });
    } else p.send({ type: 'door', dir: gate.dir });
  }

  function vulnerable(p) {
    return p.pose.alive && !p.pose.safe && !p.wasSafe && clock >= p.protectedUntil &&
      (!p.pose.away || clock - p.awaySince < 1000);
  }

  function impact(to, bullet, hit) {
    if (players.get(to.id) !== to || !vulnerable(to)) return;
    // The same projectile clipping an arm on its way to the chest inflicts
    // only the worse wound. Different pellets accumulate before rounding.
    const zone = hit.object.userData.zone;
    const amount = damage(hit.energy, zone, hit.stats.ammo.expand);
    const old = bullet.wounds.get(to) ?? 0;
    if (amount <= old) return;
    bullet.wounds.set(to, amount);
    if (!to.wound) to.wound = { sum: 0, best: 0 };
    const w = to.wound;
    w.sum += amount - old;
    if (amount > w.best) Object.assign(w, { best: amount, zone, weapon: hit.stats.id, dir: hit.dir, distance: hit.travel });
  }

  function applyHit(from, to) {
    const { sum, zone, weapon, dir, distance } = to.wound;
    to.wound = null;
    const dmg = Math.max(1, Math.round(sum));
    to.pose.hp = Math.max(0, to.pose.hp - dmg);
    const kill = to.pose.hp === 0;
    if (kill) {
      to.pose.alive = false;
      to.respawnAt = clock + RESPAWN;
      to.deaths++;
      from.kills++;
      to.updatePose();
      for (const mesh of to.rig.hitboxes) mesh.visible = false;
    }
    broadcast({ type: 'hit', from: from.id, to: to.id, zone, weapon, dmg, distance, hp: to.pose.hp,
      kill, kills: from.kills, deaths: to.deaths, dir });
  }

  function tick(now) {
    clock = now;
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    for (const p of players.values()) {
      if (!p.pose.away && now - p.lastInput > 1500) {
        p.pose.away = true;
        p.awaySince = now;
        p.updatePose();
      }
      if (p.respawnAt && now >= p.respawnAt) {
        for (const mesh of p.rig.hitboxes) mesh.visible = true;
        broadcast({ type: 'spawn', ...p.place(spawnPoint(map, players, p), now, true) });
      }
      p.remember(now);
    }
    for (const p of players.values()) {
      if (!p.bullets.active.length) continue;
      const at = now - Math.min(160, p.rtt + 35);
      for (const other of players.values()) if (p !== other) other.rewind(at);
      p.bullets.update(dt);
      for (const other of players.values()) if (other.wound) applyHit(p, other);
      // Outside the playable window a bullet can't hit another player.
      for (const b of p.bullets.active) if (b.travel > 320 || b.pos.y > 35 || b.t > 2) b.alive = false;
    }
    if (now >= nextSnapshot) {
      nextSnapshot = Math.max(nextSnapshot + 1000 / 30, now + 1);
      broadcast(encodeSnapshot(players, ++seq, now));
    }
  }

  return { code, players, join, leave, input, move, door, tick };
}
