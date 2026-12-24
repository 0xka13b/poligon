// Cardboard targets of the shoot house: one mesh per target (board + sticks, shared atlas), shared instanced bullet holes.
import * as THREE from 'three';
import { rng, clamp, damp } from '../core/math.js';
import { M4 } from './killhouse-kit.js';

// board outline, metres, y from the bottom of the board (0.76 tall, 0.46 wide, IPSC-like)
const OUT = [[-0.13, 0], [0.13, 0], [0.23, 0.1], [0.23, 0.5], [0.15, 0.58], [0.078, 0.6], [0.078, 0.76], [-0.078, 0.76], [-0.078, 0.6], [-0.15, 0.58], [-0.23, 0.5], [-0.23, 0.1]];
export const BOARD_Y = 0.86, CELL = { w: 0.5, h: 0.8 };   // board bottom above ground; metres covered by one atlas cell
const TX = 2048, CW = 480, CH = 768, CELLS = { threat0: [0, 0], threat1: [1, 0], threat2: [2, 0], safe0: [0, 1], safe1: [1, 1], safe2: [2, 1] };

function drawAtlas() {
  const cv = document.createElement('canvas'); cv.width = TX; cv.height = TX; const g = cv.getContext('2d'), R = rng(2207), px = CW / CELL.w, X = (m) => (m + CELL.w / 2) * px, Y = (m) => CH - (m + 0.02) * px;
  g.fillStyle = '#8d6d44'; g.fillRect(0, 0, TX, TX);
  const outline = (k = 1) => { g.beginPath(); OUT.forEach(([a, b], i) => { const yy = 0.36 + (b - 0.36) * k; g[i ? 'lineTo' : 'moveTo'](X(a * k), Y(yy)); }); g.closePath(); };
  const fibre = (n, dark, light, a) => { for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.5 ? dark : light; g.globalAlpha = R() * a; g.fillRect(R() * CW, R() * CH, 1 + R() * 26, 1); } g.globalAlpha = 1; };
  const flute = (a) => { for (let x = 0; x < CW; x += 6.2) { g.fillStyle = `rgba(50,30,10,${a})`; g.fillRect(x, 0, 2, CH); } };
  const water = () => { const q = g.createLinearGradient(0, CH, 0, CH - 150 - R() * 130); q.addColorStop(0, 'rgba(52,34,16,.55)'); q.addColorStop(0.8, 'rgba(60,40,20,.2)'); q.addColorStop(1, 'rgba(60,40,20,0)'); g.fillStyle = q; g.fillRect(0, 0, CW, CH); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(40,26,12,${0.05 + R() * 0.13})`; g.fillRect(R() * CW, R() * 160, 2 + R() * 9, 120 + R() * 380); } };
  const pasters = (n, cols) => { for (let i = 0; i < n; i++) { g.save(); g.translate(X((R() + R() - 1) * 0.19), Y(0.1 + R() * 0.58)); g.rotate((R() - 0.5) * 1.2); const s = 20 + R() * 5; g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-s / 2 + 1.5, -s / 2 + 2, s, s); g.fillStyle = cols[Math.floor(R() * cols.length)]; g.fillRect(-s / 2, -s / 2, s, s); g.restore(); } };
  const zones = (col) => { g.strokeStyle = col; g.lineWidth = 1.6; g.setLineDash([7, 5]); g.strokeRect(X(-0.075), Y(0.5), 0.15 * px, 0.29 * px); g.strokeRect(X(-0.15), Y(0.56), 0.3 * px, 0.47 * px); g.strokeRect(X(-0.045), Y(0.72), 0.09 * px, 0.06 * px); g.setLineDash([]); };
  // printed pistol pictogram, side profile, facing left
  const gun = (cx, cy, s, col) => { g.save(); g.translate(X(cx), Y(cy)); g.scale(s, s); g.rotate(0.02); g.fillStyle = col; g.beginPath(); for (const [i, p] of [[-104, -34], [-104, -8], [-96, 2], [-28, 4], [-26, 18], [-16, 32], [6, 34], [14, 30], [26, 86], [34, 92], [76, 86], [78, 78], [58, 8], [74, -4], [76, -14], [68, -20], [66, -36], [-92, -38]].entries()) g[i ? 'lineTo' : 'moveTo'](p[0], p[1]); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.0)'; g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(28,24,20,.95)'; g.beginPath(); g.roundRect(-18, 8, 26, 17, 6); g.fill(); for (let i = 0; i < 5; i++) g.fillRect(38 + i * 6, -33, 2.6, 22); g.fillRect(-100, -13, 160, 2.6); g.restore(); };
  // open palm pictogram
  const hand = (cx, cy, s, col) => { g.save(); g.translate(X(cx), Y(cy)); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = 21; for (const [x0, y0, x1, y1] of [[-32, 0, -41, -72], [-10, -6, -12, -94], [13, -4, 17, -86], [33, 4, 45, -58]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } g.lineWidth = 23; g.beginPath(); g.moveTo(-28, 44); g.lineTo(-72, -4); g.stroke(); g.beginPath(); g.moveTo(-44, -8); g.lineTo(45, -8); g.lineTo(43, 44); g.quadraticCurveTo(38, 78, 2, 80); g.quadraticCurveTo(-26, 80, -44, 38); g.closePath(); g.fill(); g.restore(); };
  for (const [name, [cx, cy]] of Object.entries(CELLS)) {
    const v = +name.at(-1), threat = name[0] === 't'; g.save(); g.translate(cx * (CW + 8), cy * (CH + 8)); g.beginPath(); g.rect(0, 0, CW, CH); g.clip();
    g.fillStyle = threat ? ['#a8834f', '#9c7a4b', '#b08c59'][v] : ['#d3cdbd', '#c8c1ae', '#dad5c8'][v]; g.fillRect(0, 0, CW, CH); fibre(1500, threat ? '#5e4424' : '#8d8470', threat ? '#d0ad78' : '#ffffff', 0.28); flute(threat ? 0.055 : 0.035);
    if (threat) {
      // faceless silhouette: flat charcoal print, one step inside the board edge
      g.fillStyle = v === 1 ? 'rgba(46,49,42,.93)' : 'rgba(33,31,29,.93)'; g.beginPath(); g.ellipse(X(0), Y(0.675), 0.052 * px, 0.066 * px, 0, 0, 7); g.fill();
      g.beginPath(); g.moveTo(X(-0.03), Y(0.63)); g.lineTo(X(0.03), Y(0.63)); g.lineTo(X(0.036), Y(0.585)); g.quadraticCurveTo(X(0.13), Y(0.565), X(0.198), Y(0.485)); g.lineTo(X(0.204), Y(0.12)); g.lineTo(X(0.118), Y(0.028)); g.lineTo(X(-0.118), Y(0.028)); g.lineTo(X(-0.204), Y(0.12)); g.lineTo(X(-0.198), Y(0.485)); g.quadraticCurveTo(X(-0.13), Y(0.565), X(-0.036), Y(0.585)); g.closePath(); g.fill();
      zones('rgba(214,190,140,.34)'); gun(0.0, 0.345, 0.98, '#b5281a');
    } else { g.strokeStyle = 'rgba(38,62,88,.85)'; g.lineWidth = 9; outline(0.93); g.stroke(); zones('rgba(60,70,80,.2)'); hand(0.005, 0.33, 1.3, 'rgba(34,60,90,.92)'); g.fillStyle = 'rgba(34,60,90,.92)'; g.font = '700 54px "Sofia Sans Extra Condensed","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.fillText('НЕ СТРЕЛЯТЬ', X(0), Y(0.085)); }
    // worn ink, moisture, old patched hits, tape
    for (let i = 0; i < 260; i++) { g.fillStyle = threat ? `rgba(168,131,79,${R() * 0.5})` : `rgba(120,108,86,${R() * 0.25})`; g.fillRect(R() * CW, R() * CH, R() * 5, R() * 3); }
    water(); pasters(threat ? 9 + v * 5 : 2, threat ? ['#b08a55', '#9b7644', '#26231f', '#1e1c1a'] : ['#e8e4d8', '#b08a55']);
    g.lineWidth = 7; g.strokeStyle = 'rgba(66,44,20,.45)'; outline(1); g.stroke(); g.restore();
  }
  // sticks (raw pine) and the brown back side
  const by = 2 * (CH + 8), wood = (x, w, c) => { g.save(); g.translate(x, by); g.beginPath(); g.rect(0, 0, w, 480); g.clip(); g.fillStyle = c; g.fillRect(0, 0, w, 480); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${R() < 0.6 ? '70,44,20' : '225,190,140'},${R() * 0.25})`; g.fillRect(R() * w, 0, 1 + R() * 2.4, 480); } g.restore(); };
  wood(0, 200, '#9a7c52'); g.save(); g.translate(220, by); g.beginPath(); g.rect(0, 0, CW, 480); g.clip(); g.fillStyle = '#8f6e42'; g.fillRect(0, 0, CW, 480); fibre(900, '#5e4424', '#c09a64', 0.3); flute(0.09); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function makeGeo(cell) {
  const p = [], n = [], u = [], idx = [], S = TX, [cx, cy] = CELLS[cell], ox = cx * (CW + 8), oy = cy * (CH + 8), by = 2 * (CH + 8), k = CW / CELL.w, T = 0.0045;
  const tri = THREE.ShapeUtils.triangulateShape(OUT.map(([a, b]) => new THREE.Vector2(a, b)), []);
  for (const s of [1, -1]) { const b = p.length / 3; for (const [x, y] of OUT) { p.push(x, y + BOARD_Y, s * T / 2); n.push(0, 0, s); s > 0 ? u.push((ox + (x + CELL.w / 2) * k) / S, 1 - (oy + CH - (y + 0.02) * k) / S) : u.push((220 + (x + 0.25) * k) / S, 1 - (by + 20 + y * 560) / S); } for (const [a, c, d] of tri) s > 0 ? idx.push(b + a, b + c, b + d) : idx.push(b + a, b + d, b + c); }
  for (let i = 0; i < OUT.length; i++) { const A = OUT[i], B = OUT[(i + 1) % OUT.length], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), b = p.length / 3; for (const [q, z] of [[A, T / 2], [A, -T / 2], [B, -T / 2], [B, T / 2]]) { p.push(q[0], q[1] + BOARD_Y, z); n.push(dy / l, -dx / l, 0); u.push(300 / S, 1 - (by + 200) / S); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  // two 40x20 pine sticks stapled to the back
  for (const x of [-0.14, 0.14]) { const g = new THREE.BoxGeometry(0.04, 1.32, 0.02), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, b = p.length / 3; for (let i = 0; i < P.count; i++) { p.push(P.getX(i) + x, P.getY(i) + 0.05 + 0.66, P.getZ(i) - 0.0125); n.push(N.getX(i), N.getY(i), N.getZ(i)); u.push((10 + (x > 0 ? 90 : 0) + U.getX(i) * 40) / S, 1 - (by + 10 + U.getY(i) * 460) / S); } for (let i = 0; i < g.index.count; i++) idx.push(b + g.index.getX(i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); return g;
}
function holeTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), R = rng(5), ring = (r, j, c, n = 26) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = r * (1 + (R() - 0.5) * j); g[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } g.fill(); };
  const q = g.createRadialGradient(64, 64, 20, 64, 64, 46); q.addColorStop(0, 'rgba(20,18,16,.85)'); q.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); ring(35, 0.35, 'rgba(196,166,118,.95)'); ring(28, 0.22, '#3b2c1a'); ring(24, 0.16, '#070605');
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const MAX = 36, _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), FLIP = new THREE.Quaternion(0, 1, 0, 0), _d = new THREE.Vector3();
/** Zone + points from board coordinates (y from the board's bottom edge). null = missed the cardboard (stick). */
export function zoneOf(x, y) {
  const ax = Math.abs(x); if (y < -0.005) return null;
  if (y > 0.6) return ax < 0.045 && y > 0.655 && y < 0.725 ? ['A', 5] : ['C', 3];
  if (ax < 0.075 && y > 0.21 && y < 0.5) return ['A', 5]; if (ax < 0.15 && y > 0.09 && y < 0.56) return ['C', 3]; return ['D', 1];
}
/**
 * defs: {x, z, yaw (deg, direction the face looks: 0 = +Z, 90 = +X), threat, mode:'static'|'pop'|'swing', side, room, delay, art}
 * hooks.sound(kind, position)
 */
export function createHouseTargets(ctx, defs, base, hooks) {
  const map = drawAtlas(), mat = new THREE.MeshStandardMaterial({ map, roughness: 0.93, metalness: 0 }); mat.name = 'kh-target';
  const holeMat = new THREE.MeshStandardMaterial({ map: holeTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }), holeGeo = new THREE.PlaneGeometry(1, 1), geos = {}, R = rng(77);
  return defs.map((d, i) => {
    const threat = d.threat !== false, cell = (threat ? 'threat' : 'safe') + (d.art ?? i % 3), geo = geos[cell] ??= makeGeo(cell), yaw = d.yaw * Math.PI / 180;
    const root = new THREE.Group(), pivot = new THREE.Group(), mesh = new THREE.Mesh(geo, mat); root.position.set(d.x, ctx.world.groundHeight(d.x, d.z), d.z); root.rotation.y = yaw; pivot.rotation.order = 'YXZ';
    const hinge = d.mode === 'swing' ? 0.25 * (d.side ?? 1) : 0; pivot.position.set(hinge, d.mode === 'pop' ? 0.1 : 0.02, 0); mesh.position.set(-hinge, d.mode === 'pop' ? -0.08 : 0, 0); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'kh-target-' + (i + 1);
    const holes = new THREE.InstancedMesh(holeGeo, holeMat, MAX * 2); holes.count = 0; holes.frustumCulled = false; holes.visible = false; holes.receiveShadow = true; mesh.add(holes); pivot.add(mesh); root.add(pivot); base.root.add(root);
    base.stand(M4(d.x, root.position.y, d.z, yaw), d.mode ?? 'static', d.side ?? 1);
    const collider = ctx.world.addCollider({ local: true, center: [d.x, root.position.y + 0.8, d.z], half: [0.2, 0.8, 0.06], yaw });
    const tgt = {
      id: 'kh-' + (i + 1), kind: 'paper', group: 'killhouse', name: threat ? 'Угроза' : 'Не стрелять', threat, room: d.room, mode: d.mode ?? 'static', distance: 0, position: new THREE.Vector3(d.x, root.position.y + BOARD_Y + 0.36, d.z), yaw, facing: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), mesh, root, hits: [], neutralised: false, active: true, isDown: false, fallMax: 1.5,
      onHit(hit) {
        mesh.updateWorldMatrix(true, false); _p.copy(hit.point); mesh.worldToLocal(_p); const x = _p.x, y = _p.y - BOARD_Y, z = zoneOf(x, y), br = hit.stats?.weapon ? (hit.stats.caliber === '12ga' ? (hit.stats.ammo?.pellets > 20 ? 0.0014 : hit.stats.ammo?.pellets > 1 ? 0.0042 : 0.0092) : { 556: 0.0029, 545: 0.0028, '762n': 0.0039, 338: 0.0043, 45: 0.0057 }[hit.stats.caliber] ?? 0.0045) : 0.0045;
        if (z && holes.count < MAX * 2) { const n = holes.count, w = br * 5.1; _q.setFromAxisAngle(Z, R() * 6.28); _s.setScalar(w); holes.setMatrixAt(n, _m.compose(_p.set(x, _p.y, 0.0029), _q, _s)); _q.premultiply(FLIP); holes.setMatrixAt(n + 1, _m.compose(_p.set(x, _p.y, -0.0029), _q, _s.multiplyScalar(1.25))); holes.count = n + 2; holes.visible = true; holes.instanceMatrix.needsUpdate = true; }
        // cardboard flinches with the bullet
        _d.copy(hit.dir ?? Z).applyQuaternion(_q.setFromAxisAngle(_s.set(0, 1, 0), -yaw)); anim.wx += _d.z * 1.3; anim.wy += (x * Math.sign(_d.z || -1)) * 9;
        if (!z) return; const rec = { zone: threat ? z[0] : 'no-shoot', points: threat ? z[1] : -10, x, y, time: ctx.time }; tgt.hits.push(rec); const kill = threat && !tgt.neutralised && tgt.hits.length >= 2; if (kill) { tgt.neutralised = true; anim.fall = 0.12; }
        ctx.targets?.report(tgt, hit, { zone: rec.zone, points: rec.points, kill });
      },
      /** present the target now (moving ones), as if the player had walked into the room */
      expose() { if (tgt.isDown && !tgt.neutralised) { tgt.isDown = false; tgt.active = true; hooks.sound('pop', tgt.position); } },
      hide(instant) { tgt.isDown = true; tgt.active = false; if (instant) anim.k = 1; },
      reset() { tgt.hits.length = 0; tgt.neutralised = false; holes.count = 0; holes.visible = false; anim.fall = -1; anim.down = false; anim.f = anim.fv = anim.wx = anim.wy = anim.x = anim.y = 0; anim.timer = -1; if (tgt.mode !== 'static') tgt.hide(true); else { tgt.isDown = false; tgt.active = true; } anim.pose(); },
    };
    const anim = { k: 0, v: 0, x: 0, y: 0, wx: 0, wy: 0, f: 0, fv: 0, fall: -1, down: false, timer: -1,
      pose() { const pop = tgt.mode === 'pop', sw = tgt.mode === 'swing'; pivot.rotation.x = anim.x + (pop ? -anim.k * 1.5 : 0) - anim.f; pivot.rotation.y = anim.y + (sw ? anim.k * 1.75 * (d.side ?? 1) : 0); collider.off = !!ctx.net?.active || anim.k > 0.4 || tgt.neutralised; },
      update(dt, inRoom) {
        if (anim.timer >= 0 && (anim.timer -= dt) < 0) tgt.expose(); else if (tgt.isDown && inRoom && anim.timer < 0 && !tgt.neutralised) anim.timer = d.delay ?? 0.25;
        const goal = tgt.isDown ? 1 : 0, busy = Math.abs(anim.k - goal) > 1e-4 || Math.abs(anim.v) > 1e-3 || anim.fall >= 0 || (anim.f > 0 && !anim.down) || Math.abs(anim.x) + Math.abs(anim.y) + Math.abs(anim.wx) + Math.abs(anim.wy) > 1e-4; if (!busy) return;
        const n = Math.max(1, Math.ceil(dt * 200)), h = dt / n;
        for (let j = 0; j < n; j++) {
          anim.v += ((goal - anim.k) * 190 - anim.v * 17) * h; anim.k += anim.v * h; anim.wx += (-anim.x * 900 - anim.wx * 9) * h; anim.x += anim.wx * h; anim.wy += (-anim.y * 700 - anim.wy * 8) * h; anim.y += anim.wy * h;
          if (anim.fall >= 0) { anim.fall -= h; if (anim.fall < 0) { anim.fv = 1.4; anim.f = 1e-3; } }
          else if (anim.f > 0 && !anim.down) { anim.fv += Math.sin(anim.f + 0.12) * 17 * h; anim.f += anim.fv * h; if (anim.f >= tgt.fallMax) { anim.f = tgt.fallMax; if (anim.fv > 0.5) { if (anim.fv > 1) hooks.sound('fall', tgt.position); anim.fv *= -0.24; } else { anim.fv = 0; anim.down = true; } } }
        }
        anim.x = clamp(anim.x, -0.2, 0.2); anim.y = clamp(anim.y, -0.25, 0.25); anim.pose();
      } };
    tgt.update = anim.update; ctx.world.addShootable(mesh, { surface: 'paper', thickness: 0.004, target: tgt }); tgt.reset(); return tgt;
  });
}
