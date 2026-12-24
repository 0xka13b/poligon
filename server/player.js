import { PerspectiveCamera, Vector3 } from 'three';
import { createPlayer } from '../src/player/controller.js';
import { createLadders } from '../src/world/struct-ladder.js';
import { LAYOUT } from '../src/world/layout.js';
import { windAt } from '../src/world/wind.js';
import { createAvatar } from '../src/net/avatar.js';
import { separate } from '../src/net/separate.js';
import { newPose } from '../src/net/remote.js';
import { KEYS, STANCES, seqDiff } from '../src/net/proto.js';
import { createBallistics } from '../src/ballistics/ballistics.js';
import { DEG, rng } from '../src/core/math.js';
import { simulationWorld } from './world.js';
import { HP, PROTECT, capacity, statsFor } from './rules.js';

const masks = Object.fromEntries(KEYS.map((k, i) => [k, 1 << i]));
const direction = new Vector3(), offset = new Vector3();
const THICK = { head: 0.18, torso: 0.25, limb: 0.1 };
const lanes = [3, 4, 2, 5, 1, 6, 0, 7];
const home = id => [LAYOUT.firingLine.lanes[lanes[id - 1]], LAYOUT.spawn.z, 0, 0];

export function createFighter(id, nick, now, impact, map, gate, start) {
  let command, firstEntry = !!map.spawns;
  const world = simulationWorld(map, gate);
  const ctx = {
    map, world, camera: new PerspectiveCamera(), state: 'play', time: 0, env: { windAt },
    settings: { data: { headBob: 0, fov: 72, sensitivity: 1, adsSensitivity: 1, toggleAds: true } },
    handling: { stats: statsFor('m4a1', {}), ads: 0 },
    input: {
      held: key => !!(command.keys & masks[key]), look: { x: 0, y: 0 },
      pressed: key => key === 'jump' && command.jump, released: () => false,
    },
    bus: { emit(type, hit) {
      if (type === 'bullet:impact' && !hit.exit && hit.object.userData.fighter) {
        const bullet = p.bullets.active.find(b => b.hit?.point === hit.point);
        if (bullet) impact(hit.object.userData.fighter, bullet, hit);
      }
    } },
  };
  const body = ctx.player = createPlayer(ctx), rig = createAvatar(ctx, { hitboxesOnly: true });
  const climb = createLadders(ctx, map.ladders), pose = newPose(), ammo = new Map();
  const p = {
    id, nick, pose, body, rig, world, bullets: createBallistics(ctx), kills: 0, deaths: 0,
    rtt: 0, ack: 0, life: 0, respawnAt: 0, protectedUntil: firstEntry ? Infinity : 0, awaySince: now,
    lastInput: now, nextShot: 0, nextMove: 0, history: [], lastStep: now,
    equip, input, place, remember, rewind, updatePose, fire,
    startDrill() { drillAmmo ??= new Map(ammo); },
    endDrill() {
      if (!drillAmmo) return;
      ammo.clear();
      for (const [key, value] of drillAmmo) ammo.set(key, value);
      drillAmmo = null;
    },
  };
  let budget = 0.1, reloadAt = null, drillAmmo = null;
  for (const mesh of rig.hitboxes) {
    mesh.userData.fighter = p;
    mesh.userData.thickness = THICK[mesh.userData.zone];
    mesh.userData.surface = 'fabric';
    if (!mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree();
  }
  place(start, now);
  pose.away = true;
  return p;

  function place([x, z, yaw, pitch], now, respawn = false) {
    if (!p.life || respawn) p.lastSpawn = [x, z];
    body.teleport(x, z, yaw, pitch);
    body.setStance('stand', true);
    p.life = (p.life + 1) & 65535;
    p.ack = 0;
    p.history.length = 0;
    rig.revive();
    if (respawn) {
      pose.alive = true;
      pose.hp = HP;
      p.respawnAt = 0;
      p.protectedUntil = now + PROTECT;
      ammo.clear();
      drillAmmo = null;
    }
    reloadAt = null;
    pose.reloading = false;
    updatePose();
    return { id, x, y: pose.y, z, yaw, pitch, life: p.life, safe: pose.safe };
  }

  function equip(weapon, parts, now) {
    const stats = statsFor(weapon, parts);
    if (!stats) return false;
    if (weapon !== pose.weapon) p.nextShot = Math.max(p.nextShot, now + 200);
    ctx.handling.stats = stats;
    pose.weapon = weapon;
    ammo.set(weapon, Math.min(ammo.get(weapon) ?? Infinity, capacity(stats)));
    reloadAt = null;
    return true;
  }

  function reload(active, now) {
    if (active && reloadAt === null) reloadAt = now;
    if (reloadAt !== null) {
      const stats = ctx.handling.stats, max = capacity(stats);
      const elapsed = now - reloadAt;
      if (stats.weapon.action === 'pump') {
        const count = Math.floor(elapsed / 380);
        ammo.set(stats.id, Math.min(max, (ammo.get(stats.id) ?? max) + count));
        reloadAt += count * 380;
      } else if (elapsed >= (stats.weapon.action === 'belt' ? 3000 : 900)) ammo.set(stats.id, max);
    }
    if (!active) reloadAt = null;
    pose.reloading = !!active;
  }

  function updatePose() {
    const { x, y, z } = body.position, v = body.velocity, idle = pose.away || !pose.alive;
    Object.assign(pose, { x, y, z, yaw: body.yaw, pitch: body.pitch, lean: body.lean,
      stance: STANCES.indexOf(body.stance), grounded: body.grounded, vaulting: body.vaulting,
      vx: idle ? 0 : v.x, vy: idle || body.grounded ? 0 : v.y, vz: idle ? 0 : v.z,
      moving: idle ? 0 : body.moving, sprint: !idle && body.sprinting, safe: map.isSafe(x, z) });
  }

  function input(m, now, players) {
    if (m.life !== p.life || seqDiff(m.seq, p.ack) <= 0) return false;
    p.ack = m.seq;
    // A burst after jitter can consume banked time, never create simulation time.
    budget = Math.min(0.15, budget + (now - p.lastInput) / 1000);
    p.lastInput = now;
    const dt = Math.min(m.dt, budget);
    budget -= dt;
    if (m.away !== pose.away) p.awaySince = m.away ? now : null;
    pose.away = m.away;
    if (!pose.alive || m.away) { updatePose(); return false; }
    if (firstEntry) { p.protectedUntil = now + PROTECT; firstEntry = false; }
    command = m;
    body.yaw = m.yaw;
    body.pitch = m.pitch;
    ctx.handling.ads = pose.ads = m.ads;
    ctx.handling.adsHeld = m.aiming;
    pose.light = m.light;
    pose.laser = m.laser;
    reload(m.reloading, now);
    if (dt > 0) {
      body.setStance(STANCES[m.stance]);
      body.update(dt);
      climb.update(dt);
      separate(body, players.values(), id, dt);
    }
    updatePose();
    return dt > 0 && !!m.shot;
  }

  function fire(shot, now) {
    const stats = ctx.handling.stats, { weapon, dir } = shot;
    const rounds = Math.min(ammo.get(weapon) ?? Infinity, capacity(stats));
    if (!pose.alive || pose.away || pose.reloading || body.vaulting || body.sprinting ||
        weapon !== stats.id || rounds <= 0 || p.nextShot - now > 35 || p.bullets.active.length > 96) return false;
    const cp = Math.cos(pose.pitch);
    direction.set(-Math.sin(pose.yaw) * cp, Math.sin(pose.pitch), -Math.cos(pose.yaw) * cp);
    if (direction.dot(dir) < 0.91) return false;
    // Validate the animated muzzle against the authoritative eye and bore.
    const origin = new Vector3().copy(shot.origin).add(body.position);
    offset.subVectors(origin, ctx.camera.position);
    const reach = offset.dot(dir);
    if (reach < -0.05 || reach > 1.55 || offset.addScaledVector(dir, -reach).length() > 0.48) return false;
    shot.origin = origin;
    shot.suppressed = stats.suppressed;
    p.nextShot = Math.max(now, p.nextShot) + 60000 / stats.rpm;
    ammo.set(weapon, rounds - 1);
    p.protectedUntil = 0;
    rig.fire();
    if (pose.safe) return true; // still show and hear the shot
    ctx.time = now / 1000;
    const n = stats.ammo.pellets ?? 1, rand = rng(Math.round(now * 10)), sd = stats.ammo.spreadMoa * DEG / 60 / 3.6;
    for (let i = 0; i < n; i++) {
      const d = n === 1 ? dir : new Vector3(dir.x + rand.gauss() * sd, dir.y + rand.gauss() * sd, dir.z + rand.gauss() * sd).normalize();
      const b = p.bullets.fire({ origin, dir: d, stats, pellet: i });
      b.wounds = new WeakMap();
    }
    return true;
  }

  // Short history of actual bone transforms for server-measured latency compensation.
  function remember(now) {
    if (!pose.alive) return;
    rig.setPose(pose, (now - p.lastStep) / 1000);
    p.lastStep = now;
    const frame = p.history.length < 12 ? { boxes: rig.hitboxes.map(m => m.matrixWorld.clone()) } : p.history.shift();
    frame.at = now;
    frame.safe = pose.safe;
    for (let i = 0; i < frame.boxes.length; i++) frame.boxes[i].copy(rig.hitboxes[i].matrixWorld);
    p.history.push(frame);
  }

  function rewind(time) {
    let frame;
    for (const h of p.history) if (!frame || Math.abs(h.at - time) < Math.abs(frame.at - time)) frame = h;
    if (!frame) return;
    for (let i = 0; i < frame.boxes.length; i++) rig.hitboxes[i].matrixWorld.copy(frame.boxes[i]);
    p.wasSafe = frame.safe;
  }
}

export function destination(map, id, pad) {
  if (map.spawns) return null;
  const { pads } = map;
  return pad === 'home' ? home(id) : Object.hasOwn(pads, pad) ? pads[pad] : null;
}

function arenaSpawn(map, players, self) {
  const eye = new Vector3(), dir = new Vector3();
  let best = -Infinity, result;
  for (const { x, z, yaw } of map.spawns) {
    const y = map.groundHeight(x, z);
    if (!map.collision.clear(x, z, y + 0.1, y + 1.9, 0.3)) continue;
    let near = 45, seen = 0;
    for (const { pose: q } of players.values()) {
      if (!q.alive) continue;
      near = Math.min(near, Math.hypot(q.x - x, q.z - z));
      eye.set(q.x, q.y + 1.68, q.z);
      for (const h of [1.7, 1.35, 0.9, 0.3]) {
        dir.set(x, y + h, z).sub(eye);
        const length = dir.length();
        if (length < 0.3 || !map.world.raycast(eye, dir.divideScalar(length), length)) { seen++; break; }
      }
    }
    const repeat = self && self.lastSpawn[0] === x && self.lastSpawn[1] === z;
    const score = near - (near < 14 ? 60 : 0) - seen * 80 - (repeat ? 15 : 0) + Math.random() * 18;
    if (score > best) { best = score; result = [x, z, yaw, 0]; }
  }
  return result ?? [map.spawn.x, map.spawn.z, map.spawn.yaw, 0];
}

export function spawnPoint(map, players, self) {
  if (map.spawns) return arenaSpawn(map, players, self);
  const { groundHeight, groundNormal, collision } = map;
  const n = new Vector3();
  let best = -1, result = [0, -8, 0, 0];
  for (let i = 0; i < 60; i++) {
    const x = -60 + Math.random() * 150, z = -112 + Math.random() * 100;
    const y = groundHeight(x, z);
    if (groundNormal(x, z, n).y < 0.9 || !collision.clear(x, z, y + 0.1, y + 1.9, 0.45)) continue;
    let near = 90;
    for (const { pose } of players.values()) if (pose.alive) near = Math.min(near, Math.hypot(pose.x - x, pose.z - z));
    const score = near + Math.random() * 25;
    if (score > best) { best = score; result = [x, z, Math.atan2(x - 15, z + 55), 0]; }
  }
  return result;
}
