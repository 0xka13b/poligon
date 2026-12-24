/**
 * Remote player: one skinned mesh (one draw call) + one gun mesh, posed analytically every frame. All maths runs in "root space":
 * world axes, origin at the player's feet. Bones are plain matrices written straight into the skeleton, no scene graph walk, no allocations.
 */
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, invLerp } from '../core/math.js';
import { materials } from './avatar-kit.js';
import { bodyGeometry, HIT, JOINT, LEN, PALM, BONES, PELVIS, SPINE, CHEST, HEAD, UPPER, FORE, HAND, THIGH, SHIN, FOOT } from './avatar-body.js';
import { gunGeometry, GUNS } from './avatar-guns.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), RX = V(1, 0, 0), RY = V(0, 1, 0), RZ = V(0, 0, 1), ONE = V(1, 1, 1);
const wrap = (a) => a - 2 * PI * Math.round(a / (2 * PI)), frac = (x) => x - Math.floor(x), LEG = LEN.thigh + LEN.shin, ARM = LEN.upper + LEN.fore, HIT_LAYER = 31;
// scratch, shared by all avatars: setPose is synchronous
const qAim = Q(), qYaw = Q(), qHip = Q(), qSpine = Q(), qChest = Q(), qHead = Q(), qGun = Q(), qa = Q(), qb = Q(), qFall = Q(), H = V(), pS = V(), pC = V(), pN = V(), eye = V(), pGun = V(), pole = V(), a = V(), b = V(), c = V(), d = V(), X = V(), Y = V(), Z = V(), end = V(), mid = V(), m4 = new THREE.Matrix4();
const sh = [V(), V()], wrist = [V(), V()], ankle = [V(), V()], qHand = [Q(), Q()], qFoot = [Q(), Q()], home = V(), land = V();
/** hand frame for a grip: w points from the palm to the wrist, thumb along the bar; bind pose has them at +Y and -Z */
const grip = (w, thumb) => { const y = V(...w).normalize(), z = V(...thumb).negate(); z.addScaledVector(y, -z.dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };
const GRIP_R = grip([0.30, -0.30, 0.90], [0.05, 0.93, -0.36]), GRIP_L = grip([-0.42, -0.62, 0.66], [0.10, 0.12, -1]), GRIP_L2 = grip([-0.62, -0.36, 0.70], [0.1, 0.80, -0.6]), GRIP_MAG = grip([-0.45, -0.75, 0.5], [0, 0.35, -0.9]);
const PALMS = [V(...PALM(1)), V(...PALM(-1))];
let glare = null;
const glares = () => { if (glare) return glare; const S = 64, px = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { const r = Math.hypot((i % S) - 31.5, (i / S | 0) - 31.5) / 31.5, v = 255 * Math.max(0, 1 - r) ** 5; px.set([v, v, v, 255], i * 4); } const map = new THREE.DataTexture(px, S, S); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const mk = (r, g, b) => { const m = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }); m.color.setRGB(r, g, b); return m; }; return glare = { light: mk(10, 9.4, 8.2), laser: mk(9, 0.25, 0.15) }; };

/** Build and compile everything once, off screen; await it when joining so that the first player in sight costs nothing. */
export async function warmAvatars(ctx) {
  const t = createAvatar(ctx), r = ctx.renderer, rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }), keep = r.getRenderTarget(); for (const id in GUNS) gunGeometry(id);
  try { const cp = ctx.camera.position; t.setPose({ x: cp.x, y: cp.y - 60, z: cp.z, yaw: 0, pitch: 0, light: true, alive: true, grounded: true, weapon: 'm4a1' }, 0.016); t.body.frustumCulled = t.gun.frustumCulled = false; t.root.visible = false;
    r.setRenderTarget(rt); t.root.visible = true; const job = r.compileAsync(t.root, ctx.camera, ctx.scene); r.setRenderTarget(keep); t.root.visible = false; await Promise.race([job, new Promise((f) => setTimeout(f, 4000))]);
    t.root.visible = true; await new Promise((f) => setTimeout(f, 120)); // drawn for a few frames under the ground: uploads buffers and builds the shadow variants
  } finally { r.setRenderTarget(keep); rt.dispose(); t.dispose(); }
}

export function createAvatar(ctx, { color = '#b5651d', hitboxesOnly = false } = {}) {
  const ground = ctx.world.groundHeight, root = new THREE.Group(); root.name = 'avatar';
  // The server uses the identical pose solver, without skins, textures or gun geometry.
  const M = hitboxesOnly ? null : materials(ctx.map?.cover), src = hitboxesOnly ? null : bodyGeometry();
  let geo, body, spark, gun = new THREE.Object3D(), skel = { boneMatrices: new Float32Array(BONES * 16) };
  if (!hitboxesOnly) {
    geo = new THREE.BufferGeometry(); for (const k in src.geometry.attributes) geo.setAttribute(k, k === 'color' ? src.geometry.attributes[k].clone() : src.geometry.attributes[k]); geo.setIndex(src.geometry.index); geo.boundingSphere = src.geometry.boundingSphere;
    body = new THREE.SkinnedMesh(geo, M.body); skel = new THREE.Skeleton(Array.from({ length: BONES }, () => new THREE.Bone())); skel.computeBoneTexture(); skel.update = () => {}; // matrices are written by setPose
    body.bindMode = THREE.DetachedBindMode; body.bind(skel, new THREE.Matrix4()); body.boundingSphere = geo.boundingSphere; body.castShadow = body.receiveShadow = true;
    gun = new THREE.Mesh(gunGeometry('m4a1'), M.gun); gun.castShadow = gun.receiveShadow = true; spark = new THREE.Sprite(glares().light); spark.visible = false; root.add(body, gun, spark); ctx.scene.add(root);
  }
  const hitMat = M?.body ?? new THREE.MeshBasicMaterial(), hitboxes = HIT.map((h) => { const m = new THREE.Mesh(h.geometry, hitMat); m.userData.zone = h.zone; m.userData.part = h.part; m.userData.bone = h.bone; m.layers.set(HIT_LAYER); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.name = 'hitbox'; root.add(m); return m; }); // on a layer no camera draws; rays test all layers

  let id = 'm4a1', gd = GUNS.m4a1, first = true, bodyYaw = 0, crouch = 0, prone = 0, air = 0, vault = 0, sprint = 0, ads = 0, reload = 0, reloadT = 0, away = 0, move = 0, phase = 0, speed = 0, vx = 0, vz = 0, time = 0, recoil = 0, pump = 1, flP = 0, flR = 0, turn = 0, lx = 0, lz = 0, base = 0, baseX = 0, baseY = 0, baseZ = 0, tail = 0, tailX = 1e9, tailZ = 0, bed = 0;
  let dead = false, sawDead = false, grace = 0, dt0 = 0, fallYaw = 0, twist = 0; const fall = V(), axis = V(), gp0 = V(), gq0 = Q(), gq1 = Q(), slope = { hip: 0, head: 0, foot: 0 };
  const feet = [0, 1].map(() => ({ x: 0, y: 0, z: 0, yaw: 0, u: -1, sx: 0, sy: 0, sz: 0, syaw: 0, ty: 0, lift: 0, pitch: 0 }));
  const pos = root.position; let onTerrain = true;
  const rel = (x, z) => (onTerrain ? clamp(ground(x, z) - pos.y, -0.6, 0.6) : 0);

  /** A standing foot over the edge of a stair rests on the step the body is on; on a slope the middle is half way down. */
  const stairs = !!ctx.map?.plan, rest = (x, z) => { const r = rel(x, z); if (!stairs || r > -0.1) return r; return Math.abs(rel((x + pos.x) / 2, (z + pos.z) / 2) - r / 2) > -0.25 * r ? -0.05 : r; };
  /** how far a lying body must rise for nothing of it to sink into steps */
  function bedding(sy, cy) { let m = 0; for (let i = 0; i < 6; i++) { const s = i * 0.26; for (let k = -1; k < 2; k += 2) m = Math.max(m, rel(pos.x + sy * s + cy * 0.2 * k, pos.z + cy * s - sy * 0.2 * k) - tail * s / 1.3); } return Math.min(m, 0.32); }

  // ---------------------------------------------------------------- bones
  function put(i, x, y, z, p) { // basis columns + joint position
    const e = skel.boneMatrices, o = i * 16, j = JOINT[i]; e[o] = x.x; e[o + 1] = x.y; e[o + 2] = x.z; e[o + 3] = 0; e[o + 4] = y.x; e[o + 5] = y.y; e[o + 6] = y.z; e[o + 7] = 0; e[o + 8] = z.x; e[o + 9] = z.y; e[o + 10] = z.z; e[o + 11] = 0;
    e[o + 12] = p.x - x.x * j[0] - y.x * j[1] - z.x * j[2]; e[o + 13] = p.y - x.y * j[0] - y.y * j[1] - z.y * j[2]; e[o + 14] = p.z - x.z * j[0] - y.z * j[1] - z.z * j[2]; e[o + 15] = 1;
  }
  const putQ = (i, q, p) => put(i, X.set(1, 0, 0).applyQuaternion(q), Y.set(0, 1, 0).applyQuaternion(q), Z.set(0, 0, 1).applyQuaternion(q), p);
  /** two bones from `s` toward `t`; the joint bends toward `pole`. sign +1: the bend faces the bind pose's front (knee), -1: its back (elbow). Leaves the reached point in `end`. */
  function limb(i, j, s, t, l1, l2, sign, floor) {
    a.subVectors(t, s); let l = a.length(); if (l < 1e-4) { a.set(0, -1, 0); l = 1; } a.multiplyScalar(1 / l); l = clamp(l, Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.001); end.copy(s).addScaledVector(a, l);
    b.copy(pole).addScaledVector(a, -pole.dot(a)); if (b.lengthSq() < 1e-6) b.set(0, 0, 1).addScaledVector(a, -a.z); b.normalize(); const k = (l * l + l1 * l1 - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); mid.copy(s).addScaledVector(a, k).addScaledVector(b, h);
    if (mid.y < floor && h > 1e-3) { b.y += (floor - mid.y) / h; b.addScaledVector(a, -b.dot(a)).normalize(); mid.copy(s).addScaledVector(a, k).addScaledVector(b, h); }
    c.crossVectors(a, b).multiplyScalar(sign); d.subVectors(s, mid).normalize(); put(i, c, d, Z.crossVectors(c, d), s); d.subVectors(mid, end).normalize(); put(j, c, d, Z.crossVectors(c, d), mid);
  }

  // ---------------------------------------------------------------- feet: planted in the world, they never slide; swing goes to where the body will be
  function stepFeet(dt, moving, freq, duty) {
    const cy = Math.cos(bodyYaw), sy = Math.sin(bodyYaw), k = clamp(speed / 1.5), run = clamp((speed - 2.2) / 2.5);
    for (let i = 0; i < 2; i++) {
      const f = feet[i], s = i ? -1 : 1, still = 1 - move, x = s * lerp(lerp(0.125, 0.15, crouch), 0.085 - 0.03 * run, move), z = still * (s > 0 ? lerp(0.13, 0.33, crouch) : lerp(-0.12, -0.20, crouch)), yaw = bodyYaw - s * lerp(0.22, 0.05, move) - (s > 0 ? 0.16 * still : 0); home.set(pos.x + x * cy + z * sy, 0, pos.z - x * sy + z * cy);
      const start = () => { f.sx = f.x; f.sy = f.y; f.sz = f.z; f.syaw = f.yaw; f.u = 0; f.ty = 1e9; };
      if (moving) {
        const p = frac(phase + i * 0.5); f.pitch = 0;
        if (p < duty) { if (f.u >= 0) { f.u = -1; f.y = rel(f.x, f.z); } f.lift = 0; f.pitch = 0.62 * k * smooth((p / duty - 0.55) / 0.45); continue; }
        const u = (p - duty) / (1 - duty); if (f.u < 0) start(); f.u = u; const T = (1 - u) * (1 - duty) / freq + 0.42 * duty / freq; land.set(home.x + vx * T, 0, home.z + vz * T); f.lift = (0.05 + 0.055 * k + 0.16 * run) * Math.sin(PI * u ** 0.75); f.pitch = lerp(0.62 * k + 0.7 * run * Math.sin(PI * Math.min(1, u * 1.3)), -0.28 * k, smooth(u));
      } else {
        if (f.u < 0) { if (stairs) f.y = rest(f.x, f.z); const e = Math.hypot(home.x - f.x, home.z - f.z), g = Math.abs(wrap(yaw - f.yaw)); f.lift = damp(f.lift, 0, 20, dt); f.pitch = damp(f.pitch, s > 0 ? 0.95 * smooth((crouch - 0.6) / 0.4) : 0, 12, dt); if ((e > 0.12 || g > 0.45) && feet[1 - i].u < 0 && prone < 0.5) start(); else continue; }
        f.u += dt / 0.3; f.lift = 0.06 * Math.sin(PI * clamp(f.u)); f.pitch = damp(f.pitch, 0.1, 10, dt); land.copy(home); if (f.u >= 1) { f.u = -1; f.x = land.x; f.z = land.z; f.yaw = yaw; f.y = rest(f.x, f.z); f.lift = 0; continue; }
      }
      if (f.ty > 1e8) f.ty = rel(land.x, land.z); const e = smooth(f.u); f.x = lerp(f.sx, land.x, e); f.z = lerp(f.sz, land.z, e); f.y = lerp(f.sy, f.ty, e); f.yaw = f.syaw + wrap(yaw - f.syaw) * e;
    }
  }
  const plant = () => { for (let i = 0; i < 2; i++) { const f = feet[i], s = i ? -1 : 1, x = s * 0.12, z = s * 0.12; f.x = pos.x + x * Math.cos(bodyYaw) + z * Math.sin(bodyYaw); f.z = pos.z - x * Math.sin(bodyYaw) + z * Math.cos(bodyYaw); f.y = rest(f.x, f.z); f.yaw = bodyYaw; f.u = -1; f.lift = f.pitch = 0; } };

  function setPose(p, dt) {
    dt = clamp(dt || 0, 0, 0.1); time += dt; const inv = dt > 1e-4 ? 1 / dt : 0, dx = p.x - lx, dz = p.z - lz, jump = first || dx * dx + dz * dz > 6; lx = p.x; lz = p.z; pos.set(p.x, p.y, p.z);
    if (p.weapon && p.weapon !== id) self.setWeapon(p.weapon);
    grace -= dt; if (p.alive === false) { if (dead) sawDead = true; else if (grace <= 0) { self.die(null); sawDead = true; } } else if (dead && sawDead) self.revive();
    const tx = jump ? 0 : dx * inv, tz = jump ? 0 : dz * inv; if (inv) { vx = damp(vx, tx, 16, dt); vz = damp(vz, tz, 16, dt); } speed = Math.hypot(vx, vz);
    if (jump || Math.abs(p.x - baseX) + Math.abs(p.z - baseZ) > 0.15 || Math.abs(p.y - baseY) > 0.1) { baseX = p.x; baseY = p.y; baseZ = p.z; base = ground(p.x, p.z); } // the height function is not free
    const grounded = p.grounded !== false || p.vaulting, st = p.stance | 0, dF = jump ? 1e3 : dt; onTerrain = Math.abs(p.y - base) < 0.25 || (!grounded && onTerrain);
    crouch = damp(crouch, st === 1 ? 1 : 0, 9, dF); prone = damp(prone, st === 2 ? 1 : 0, 5.5, dF); air = damp(air, grounded ? 0 : 1, 12, dF); vault = damp(vault, p.vaulting ? 1 : 0, 14, dF); sprint = damp(sprint, p.sprint && speed > 2 ? 1 : 0, 9, dF); ads = damp(ads, p.ads || 0, 25, dF); away = damp(away, p.away ? 1 : 0, 5, dF);
    reload = damp(reload, p.reloading ? 1 : 0, 10, dF); reloadT = p.reloading ? reloadT + dt : reload < 0.02 ? 0 : reloadT; recoil *= Math.exp(-dt * 17); pump = Math.min(1, pump + dt / 0.55); flP *= Math.exp(-dt * 9); flR *= Math.exp(-dt * 9);
    const moving = speed > 0.3 && grounded && !p.vaulting && st !== 2 && !dead; move = damp(move, moving ? 1 : 0, 9, dF);
    // hips follow the direction of travel, or stay put until the look has turned too far
    const yaw = p.yaw, blade = gd.butt ? -0.30 : -0.12; if (jump) bodyYaw = yaw;
    if (moving || st === 2) { let g = 0; if (moving) { g = wrap(Math.atan2(-vx, -vz) - yaw); if (Math.abs(g) > 1.75) g = wrap(g + PI); g *= 0.55; } bodyYaw += wrap(yaw + g - bodyYaw) * (1 - Math.exp(-dt * 9)); turn = 0; } else { const e = wrap(yaw - bodyYaw); if (Math.abs(e) > 0.75) turn = 1; if (turn) { bodyYaw += e * (1 - Math.exp(-dt * 8)); if (Math.abs(e) < 0.06) turn = 0; } else if (Math.abs(e) > 1.1) bodyYaw = yaw - Math.sign(e) * 1.1; }
    if (jump) plant(); const freq = 0.9 + 0.135 * speed, duty = lerp(0.62, 0.34, clamp((speed - 1.6) / 3.4)); if (moving) phase = frac(phase + freq * dt); else if (st === 2) phase = frac(phase + speed * 1.1 * dt); if (!dead) stepFeet(dt, moving, freq, duty);

    const run = clamp((speed - 2) / 3) * move, w2 = 2 * PI * phase, bob = move * lerp(0.016, -0.038, run) * Math.cos(2 * w2 - 2 * PI * duty), sway = Math.cos(w2 - PI * duty), lean = clamp(p.lean || 0, -1, 1) * (1 - prone * 0.8), breath = Math.sin(time * 1.7), pitch = clamp(p.pitch || 0, -1.5, 1.5) * (1 - away) - 0.45 * away;
    qYaw.setFromAxisAngle(RY, bodyYaw); qAim.setFromAxisAngle(RY, yaw).multiply(qa.setFromAxisAngle(RX, pitch)); const cy = Math.cos(yaw), sy = Math.sin(yaw);
    if (inv && Math.hypot(p.x - tailX, p.z - tailZ) > 0.12 && prone > 0.01) { tailX = p.x; tailZ = p.z; tail = rel(p.x + sy * 1.3, p.z + cy * 1.3); bed = stairs ? bedding(sy, cy) : 0; }

    // ---- torso chain
    const hipY = lerp(0.948 - 0.045 * run, 0.50 + 0.16 * move, crouch) + bob - 0.05 * Math.abs(lean) + 0.02 * air; H.set(lean * 0.10 + 0.018 * sway * move * (1 - run), 0, lerp(0.03, 0.10, crouch) + 0.05 * run); H.set(H.x * cy + H.z * sy, hipY, -H.x * sy + H.z * cy);
    if (!moving && !dead) for (let i = 0; i < 2; i++) if (feet[i].u < 0 && air < 0.5) { const f = feet[i]; const ex = f.x - pos.x - H.x, ez = f.z - pos.z - H.z, r2 = LEG * LEG - ex * ex - ez * ez; H.y = Math.min(H.y, f.y + 0.13 + Math.sqrt(Math.max(0.02, r2 * 0.985))); }
    const proneH = 0.62, chestPitch = -0.10 - 0.10 * ads - 0.24 * run - 0.13 * sprint - 0.33 * crouch - 0.25 * vault + 0.42 * clamp(pitch, -0.9, 0.8) + 0.010 * breath + flP + 0.05 * recoil * gd.kick, roll = -0.27 * lean + flR;
    qHip.copy(qYaw).multiply(qa.setFromAxisAngle(RY, move * 0.13 * Math.sin(w2 - PI * duty) * (1 + run))).multiply(qa.setFromAxisAngle(RX, -0.05 - 0.16 * run - 0.22 * crouch - 0.3 * vault)).multiply(qa.setFromAxisAngle(RZ, -0.10 * lean));
    qChest.setFromAxisAngle(RY, yaw + blade * (1 - 0.5 * sprint)).multiply(qa.setFromAxisAngle(RZ, roll)).multiply(qa.setFromAxisAngle(RX, chestPitch));
    if (prone > 0.001) { const tilt = Math.atan2(-tail, 1.3); H.lerp(a.set(sy * proneH, 0.135 + tail * 0.45 + bed, cy * proneH), smooth(prone)); const cr = 0.10 * Math.sin(w2) * clamp(speed * 2) * prone; qa.setFromAxisAngle(RY, yaw + cr).multiply(qb.setFromAxisAngle(RX, -PI / 2 + tilt + 0.03)); qHip.slerp(qa, smooth(prone)); qa.setFromAxisAngle(RY, yaw - cr * 0.6 + blade * 0.3).multiply(qb.setFromAxisAngle(RX, -PI / 2 + tilt * 0.5 + 0.20 + 0.3 * clamp(pitch, -0.2, 0.6))); qChest.slerp(qa, smooth(prone)); }
    qHead.copy(qAim).multiply(qa.setFromAxisAngle(RZ, -0.17 * lean - (gd.butt ? 0.17 : 0.03) * ads * (1 - sprint))).multiply(qb.setFromAxisAngle(RX, prone * 0.12));

    // ---- death: the whole figure topples about the feet, away from the shot, knees giving way first
    let limp = 0, down = 0;
    if (dead) { dt0 += dt; limp = smooth(dt0 / 0.35); const t = clamp(dt0 / 0.82), g = t * t * (1.35 - 0.35 * t), bump = dt0 > 0.82 ? 0.03 * Math.exp(-(dt0 - 0.82) * 9) * Math.abs(Math.sin((dt0 - 0.82) * 16)) : 0; down = g;
      const end_ = PI / 2 - Math.atan2(slope.head - slope.hip, 0.8); qFall.setFromAxisAngle(axis, g * end_); const kY = lerp(H.y, 0.165 + slope.hip, g) - 0.20 * Math.sin(PI * t) * (1 - prone) * (1 - g) + bump; H.x = lerp(H.x, fall.x * 0.42, g); H.z = lerp(H.z, fall.z * 0.42, g); H.y = Math.max(kY, 0.14);
      const settle = 1 - 0.85 * g; qa.setFromAxisAngle(RY, fallYaw + twist * smooth(t * 1.1)); qb.copy(qa).slerp(qHip, prone > 0.5 ? 1 : settle); if (prone < 0.5) { qHip.copy(qFall).multiply(qb); qb.copy(qa).multiply(qGun.setFromAxisAngle(RX, -0.35 * Math.sin(PI * t))).slerp(qChest, settle * (1 - limp)); qChest.copy(qFall).multiply(qb); qb.copy(qa).multiply(qGun.setFromAxisAngle(RY, 0.7 * limp)).multiply(qGun.setFromAxisAngle(RX, -0.5 * Math.sin(PI * t))); qHead.slerp(qGun.copy(qFall).multiply(qb), limp); } else { qHead.slerp(qGun.copy(qChest).multiply(qb.setFromAxisAngle(RY, 0.6)), limp); } }
    qSpine.copy(qHip).slerp(qChest, 0.5); pS.set(0, 0.13, 0).applyQuaternion(qHip).add(H); pC.set(0, 0.20, 0).applyQuaternion(qSpine).add(pS); pN.set(0, 0.198, 0.005).applyQuaternion(qChest).add(pC);
    putQ(PELVIS, qHip, H); putQ(SPINE, qSpine, pS); putQ(CHEST, qChest, pC); putQ(HEAD, qHead, pN); eye.set(0, 0.178, -0.10).applyQuaternion(qHead).add(pN);

    // ---- gun: from the eye when aiming, from the chest otherwise
    const long = gd.butt > 0, A = ads * (1 - sprint) * (1 - reload * 0.8) * (1 - vault), stock = long ? gd.butt - 0.075 : 0.47; a.set(long ? 0.075 : 0.03, long ? -0.255 : -0.21, long ? -(gd.butt - 0.115) : -0.36); b.set(long ? 0.012 : 0, -gd.sight, -stock); a.lerp(b, smooth(A)); a.z += 0.030 * recoil * gd.kick; a.y += 0.006 * breath * (1 - A) * 0.6 + 0.008 * Math.cos(2 * w2) * move * (1 - A * 0.7); a.x += 0.010 * sway * move;
    qGun.copy(qAim).multiply(qa.setFromAxisAngle(RZ, -0.20 * lean + 0.30 * reload)).multiply(qa.setFromAxisAngle(RX, 0.055 * recoil * gd.kick + (long ? 0.16 : 0.35) * reload));
    pGun.copy(a).add(b.set(0.02, -0.03, 0.05).multiplyScalar(reload)).applyQuaternion(qAim).add(eye);
    const low = Math.max(sprint, vault * 0.8, away); if (low > 0.001) { b.set(0.10, long ? -0.41 : -0.34, long ? -0.19 : -0.27); b.x += 0.03 * sway * sprint; b.y += 0.02 * Math.cos(2 * w2) * sprint; b.applyQuaternion(qa.setFromAxisAngle(RY, yaw)).add(eye); pGun.lerp(b, low); qa.multiply(qb.setFromAxisAngle(RY, long ? 0.85 + 0.10 * sway * sprint : 0.35)).multiply(qb.setFromAxisAngle(RX, long ? -0.62 : -0.75)); qGun.slerp(qa, low); }

    // ---- hands on the gun; the gun comes closer if an arm would be too short
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; sh[i].set(s * 0.180, 0.150, 0.01).applyQuaternion(qChest).add(pC); }
    const L = gd.L, G = gd.mag; let lx_ = L[0], ly = L[1], lz_ = L[2], toMag = 0, toPouch = 0; if (reload > 0.01) { const t = (reloadT % 1.9) / 1.9; toMag = reload * (smooth((t - 0.02) / 0.14) - smooth((t - 0.82) / 0.14)); toPouch = reload * (smooth((t - 0.26) / 0.16) - smooth((t - 0.50) / 0.18)); lx_ = lerp(lx_, G[0], toMag); ly = lerp(ly, G[1], toMag); lz_ = lerp(lz_, G[2], toMag); } if (id === 'r870' && pump < 1) lz_ += 0.085 * Math.sin(PI * smooth(pump * 1.05));
    qHand[0].copy(qGun).multiply(GRIP_R); qHand[1].copy(qGun).multiply(qa.copy(long ? GRIP_L : GRIP_L2).slerp(GRIP_MAG, toMag));
    for (let n = 0; n < 2; n++) {
      wrist[0].fromArray(gd.R).applyQuaternion(qGun).add(pGun).sub(a.copy(PALMS[0]).applyQuaternion(qHand[0])); wrist[1].set(lx_, ly, lz_).applyQuaternion(qGun).add(pGun).sub(a.copy(PALMS[1]).applyQuaternion(qHand[1]));
      if (!n) for (let i = 0; i < 2; i++) { a.subVectors(wrist[i], sh[i]); const l = a.length(), over = l - ARM + 0.012; if (over > 0) { a.multiplyScalar(1 / l); const own = Math.min(over, 0.045); sh[i].addScaledVector(a, own); pGun.addScaledVector(a, own - over); } }
    }
    if (toPouch > 0.001) { a.set(-0.02, -0.11, -0.25).applyQuaternion(qChest).add(pC); wrist[1].lerp(a, toPouch); }
    if (vault > 0.01) { a.set(-0.24, 0, -0.34).applyQuaternion(qYaw); a.y = Math.max(0.12, H.y - 0.35); wrist[1].lerp(a, vault); qHand[1].slerp(qa.setFromAxisAngle(RY, bodyYaw), vault); }
    if (dead) for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; a.set(s * (i ? 0.30 : 0.42), i ? -0.30 : 0.10, -0.05 - 0.22 * (1 - down)).applyQuaternion(qChest).add(sh[i]); const fl = 0.07 + slope.head * down; a.y = Math.max(lerp(a.y, fl, down * down), fl); wrist[i].lerp(a, limp); }
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; pole.set(s * (0.45 + 0.75 * prone + (long ? 0 : 0.2)), -1 + 0.4 * prone, 0.30); if (dead) pole.set(s, 0.1, 0.8 * (1 - down)); pole.applyQuaternion(dead ? qChest : qa.setFromAxisAngle(RY, yaw)); limb(UPPER + i, FORE + i, sh[i], wrist[i], LEN.upper, LEN.fore, -1, prone > 0.5 || dead ? 0.05 : -9);
      if (dead && limp > 0) { d.subVectors(mid, end).normalize(); m4.makeBasis(c, d, Z.crossVectors(c, d)); qHand[i].slerp(qa.setFromRotationMatrix(m4), limp); } putQ(HAND + i, qHand[i], end); }

    // ---- legs
    for (let i = 0; i < 2; i++) {
      const f = feet[i], s = i ? -1 : 1, t = ankle[i], fp = Math.max(0, f.pitch); a.set(0, 0, -0.13).applyAxisAngle(RY, f.yaw); const sp = Math.sin(fp), cp = Math.cos(fp); t.set(f.x - pos.x + a.x * (1 - cp), f.y + 0.09 * cp + 0.13 * sp + f.lift, f.z - pos.z + a.z * (1 - cp)); qFoot[i].setFromAxisAngle(RY, f.yaw).multiply(qa.setFromAxisAngle(RX, -f.pitch));
      if (air > 0.01 || vault > 0.01) { const k = Math.max(air, vault); a.set(s * 0.12, lerp(-0.74, -0.42, vault), s * 0.14 - 0.24 * vault).applyQuaternion(qYaw).add(H); t.lerp(a, k); qFoot[i].slerp(qb.copy(qYaw).multiply(qa.setFromAxisAngle(RX, -0.35)), k); }
      pole.set(s * 0.10 + (s > 0 ? 0.10 : -0.12) * crouch * (1 - move), 0.05, -1).applyQuaternion(qYaw);
      if (prone > 0.001) { const k = smooth(prone), cr = clamp(speed * 2), up = Math.max(0, s * Math.sin(w2)) * cr; a.set(s * (0.20 + 0.14 * up), 0.075 + tail * 1.1 + bed, proneH + 0.79 - 0.30 * up); a.set(a.x * cy + a.z * sy, a.y, -a.x * sy + a.z * cy); t.lerp(a, k); qFoot[i].slerp(qa.setFromAxisAngle(RY, yaw - s * 0.75).multiply(qb.setFromAxisAngle(RX, -PI / 2 + 0.2)), k); pole.lerp(a.set(s * 1.2, -0.25, 0).applyAxisAngle(RY, yaw), k); }
      if (dead && prone < 0.5) { a.set(s * (i ? 0.13 : 0.19), -0.90 + (i ? 0.16 : 0.02), i ? 0.03 : 0.06).applyQuaternion(qHip).add(H); a.y = Math.max(a.y, 0.09 + slope.foot); const k = smooth((dt0 - 0.25) / 0.55); t.lerp(a, k); qFoot[i].slerp(qb.copy(qHip).multiply(qa.setFromAxisAngle(RY, -s * 0.55)).multiply(qGun0.setFromAxisAngle(RX, -0.45)), k); pole.lerp(a.set(s * 0.45, 0, -1).applyQuaternion(qHip), limp); }
      a.set(s * 0.095, -0.05, 0).applyQuaternion(qHip).add(H); hipJ.copy(a); limb(THIGH + i, SHIN + i, hipJ, t, LEN.thigh, LEN.shin, 1, prone > 0.5 || dead ? 0.07 : 0.075 + f.y); putQ(FOOT + i, qFoot[i], end);
    }

    // ---- gun transform; a dropped gun falls beside the body and lies flat
    if (dead) { const t = clamp(dt0 / 0.55); pGun.copy(gp0); pGun.x += fall.x * 0.25 * t + cy * 0.18 * t; pGun.z += fall.z * 0.25 * t - sy * 0.18 * t; pGun.y = Math.max(0.03 + slope.hip * t, gp0.y + 0.3 * dt0 - 4.9 * dt0 * dt0); qGun.copy(gq0).slerp(gq1, smooth(t)); }
    gun.position.copy(pGun); gun.quaternion.copy(qGun);
    if (!hitboxesOnly) skel.boneTexture.needsUpdate = true; const e = skel.boneMatrices;
    for (let i = 0; i < hitboxes.length; i++) { const h = hitboxes[i], o = h.userData.bone * 16, w = h.matrixWorld.elements; for (let k = 0; k < 16; k++) w[k] = e[o + k]; w[12] += pos.x; w[13] += pos.y; w[14] += pos.z; }
    // ---- a weapon light or laser seen from its front
    if (hitboxesOnly) { first = false; return; }
    spark.visible = false; if ((p.light || p.laser) && !dead) { spark.position.set(long ? 0.03 : 0, long ? 0.03 : -0.03, gd.tip * (long ? 0.72 : 0.9)).applyQuaternion(qGun).add(pGun); a.copy(ctx.camera.position).sub(pos).sub(spark.position); const l = a.length(), f = b.set(0, 0, -1).applyQuaternion(qGun).dot(a) / (l || 1), k = p.light ? smooth(invLerp(0.80, 1, f)) : f > 0.9995 ? 1 : 0.25 * smooth(invLerp(0.9, 1, f)); if (k > 0.01) { spark.visible = true; spark.material = p.light ? glare.light : glare.laser; spark.scale.setScalar(k * (p.light ? 0.22 + 0.026 * l : 0.07 + 0.007 * l)); } }
    first = false;
  }

  const self = {
    root, body, gun, hitboxes, color: null, get weapon() { return id; }, setPose,
    setWeapon(w) { if (!GUNS[w] || w === id) return; id = w; gd = GUNS[w]; if (!hitboxesOnly) gun.geometry = gunGeometry(w); pump = 1; },
    fire() { recoil = 1; pump = 0; },
    hit(zone) { const s = Math.random() < 0.5 ? -1 : 1; flP += zone === 'head' ? 0.30 : zone === 'torso' ? -0.20 : 0.07; flR += s * (zone === 'torso' ? 0.08 : 0.16); },
    /** dir: world direction the bullet was flying; the body goes the same way */
    die(dir) {
      if (dead) return; dead = true; sawDead = false; dt0 = 0; fallYaw = bodyYaw; if (dir && dir.x * dir.x + dir.z * dir.z > 1e-4) fall.set(dir.x, 0, dir.z).normalize(); else fall.set(Math.sin(bodyYaw), 0, Math.cos(bodyYaw));
      const w = ctx.world, clear = (v) => w.raycast(a.set(pos.x, pos.y + 0.55, pos.z), v, 1.9, (m) => m.userData.zone === undefined)?.distance ?? 1.9; if (w.raycast && clear(fall) < 1.8) { let best = clear(fall); const o = fall.clone(), t = V(); for (const k of [PI / 2, -PI / 2, PI]) { t.copy(o).applyAxisAngle(RY, k); const q = clear(t); if (q > best + 0.1) { best = q; fall.copy(t); } } }
      axis.set(fall.z, 0, -fall.x); twist = wrap(Math.atan2(fall.x, fall.z) - fallYaw); if (Math.abs(twist) > 1.9) twist = wrap(twist + PI); twist *= 0.85; // a man hit from the side turns onto his back or his face
      slope.hip = rel(pos.x + fall.x * 0.42, pos.z + fall.z * 0.42); slope.head = rel(pos.x + fall.x * 1.15, pos.z + fall.z * 1.15); slope.foot = rel(pos.x - fall.x * 0.35, pos.z - fall.z * 0.35);
      gp0.copy(gun.position); gq0.copy(gun.quaternion); a.set(0, 0, -1).applyQuaternion(gq0); gq1.setFromAxisAngle(RY, Math.atan2(-a.x, -a.z) + 0.5).multiply(qa.setFromAxisAngle(RZ, PI / 2));
    },
    revive() { dead = sawDead = false; grace = 0.6; /* late snapshots may still say dead */ dt0 = 0; first = true; flP = flR = recoil = 0; },
    /** world position of the muzzle as last posed */
    muzzle(out) { return out.set(0, 0, gd.tip).applyQuaternion(gun.quaternion).add(gun.position).add(pos); },
    setName(s) { root.name = 'avatar:' + String(s).slice(0, 14); }, // the tag on screen belongs to ui.js
    setColor(v) { const k = new THREE.Color(v), hsl = k.getHSL({}); k.setHSL(hsl.h, Math.min(hsl.s, 0.48), clamp(hsl.l, 0.18, 0.26)); self.color = k; const at = geo.attributes.color; for (let i = src.armFrom; i < src.armTo; i++) at.setXYZ(i, k.r * 0.6, k.g * 0.6, k.b * 0.6); at.needsUpdate = true; },
    dispose() { for (const h of hitboxes) ctx.world.removeShootable?.(h); root.removeFromParent(); if (hitboxesOnly) return hitMat.dispose(); for (const k of Object.keys(geo.attributes)) if (k !== 'color') geo.deleteAttribute(k); geo.setIndex(null); geo.dispose(); skel.dispose(); },
  };
  if (!hitboxesOnly) self.setColor(color); return self;
}
const qGun0 = Q(), hipJ = V();
