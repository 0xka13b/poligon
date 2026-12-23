// Reactive steel. Near bay: plate rack, poppers, dueling tree, IPSC gongs, spinner, Texas star. Hillside: gongs at 400-800 m.
// Every mechanism integrates its own hinge/pendulum from the projectile momentum and lever arm, then writes matrices before the next bullet test.
import * as THREE from 'three';
import { rng, clamp, smoother, noise1 } from '../core/math.js';
import { worldMat } from '../world/textures.js';
import { Batch, Sandbags, Plate, Chains, createFlakes, metricUV, mat4, disc, poly, impulse } from './steel-kit.js';

const V = THREE.Vector3, G = 9.81, RHO = 7850, H = 1 / 240, WHITE = '#dcd8cc', YELLOW = '#c79a22', ORANGE = '#b9501f';

export async function buildSteel(ctx, T) {
  const W = ctx.world, root = new THREE.Group(); root.name = 'steel'; W.root.add(root);
  const near = new Batch(rng(17)), far = new Batch(rng(18)), bags = new Sandbags(41), flakes = T.flakes = createFlakes(ctx, T, root), gy = W.groundHeight, tubes = 'metalPainted';
  const steps = (dt) => Math.min(24, Math.max(1, Math.ceil(dt / H)));
  const lp = new V(), ld = new V(), n = new V(), iq = new THREE.Quaternion();

  /** Common target object. kick(l, J, hit): l = hit point in plate space, J = signed impulse along the plate's own +Z (N*s). */
  function steel(o) {
    const { plate, thick = 0.0095 } = o, mesh = plate.mesh, t = { kind: 'steel', active: true, isDown: false, position: new V(), hits: 0, ring: 0, ringT: 0, plate, mesh, zone: 'plate', points: 5, ...o };
    t.onHit = (hit) => {
      mesh.updateWorldMatrix(true, false); lp.copy(hit.point); mesh.worldToLocal(lp); mesh.getWorldQuaternion(iq).invert(); ld.copy(hit.dir ?? n.copy(hit.normal).negate()).applyQuaternion(iq);
      const m = hit.stats?.ammo?.mass ?? 0.004, e = 0.5 * m * (hit.velocity || 400) ** 2, was = t.isDown; t.hits++;
      plate.splash(lp.x, lp.y, ld.z < 0, e, !!hit.penetrated && e > 100); flakes.burst(hit, (ld.z < 0 ? plate.color : plate.back) || '#6a5a48', Math.round(clamp(3 + e / 130, 3, 22)), clamp(e / 1500, 0.7, 1.5));
      t.ring = Math.min(0.03, t.ring + 0.0045 * Math.cbrt(e / 500)); t.ringT = 0; const kill = !!t.kick(lp, impulse(hit) * ld.z, hit) && !was;
      const z = t.zoneAt?.(lp); T.report(t, hit, { zone: z?.[0] ?? t.zone, points: was ? 0 : z?.[1] ?? t.points, kill });
    };
    t.reset ??= () => { plate.repaint(); t.hits = 0; }; mesh.userData.ownHoles = mesh.userData.ar500 = true; W.addShootable(mesh, { surface: 'steel', thickness: thick, target: t }); mesh.getWorldPosition(t.position); return T.add(t);
  }
  /** audible ring made visible: a fast decaying shiver of the plate */
  const shiver = (t, dt) => { if (t.ring < 1e-4) return 0; t.ringT += dt; t.ring *= Math.exp(-5 * dt); return t.ring * Math.sin(t.ringT * 190); };

  // ------------------------------------------------------------ plate rack
  {
    const X = -3.6, Z = -15, y = 1.02, N = 6, pitch = 0.31, r = 0.1016, th = 0.0095, m = Math.PI * r * r * th * RHO, arm = 0.142, I = m * (r * r / 4 + arm * arm), L = N * pitch + 0.1, rest = -0.05, stop = 1.72;
    near.at(X, 0, Z); near.box(tubes, [L, 0.06, 0.06], [0, y, 0]); near.add(tubes, new THREE.BoxGeometry(L, 0.004, 0.11), mat4([0, y - 0.005, 0.072], [1.05, 0, 0])); // deflector shields the hinges
    for (const s of [-1, 1]) { const x = s * (L / 2 - 0.12); near.bar(tubes, [x, 0, 0.42], [x, y - 0.02, 0.012], 0.05).bar(tubes, [x, 0, -0.5], [x, y - 0.02, -0.012], 0.05).bar(tubes, [x, 0.03, 0.44], [x, 0.03, -0.52], 0.05).bar(tubes, [x, 0.34, 0.27], [x, 0.34, -0.34], 0.035); near.weldBox([x, y - 0.034, 0], 0.052, 0.062).weld([x - 0.026, 0.06, 0.4], [x + 0.026, 0.06, 0.4]).weld([x - 0.026, 0.06, -0.47], [x + 0.026, 0.06, -0.47]); near.box('metalBare', [0.14, 0.008, 0.14], [x, 0.004, 0.44]).box('metalBare', [0.14, 0.008, 0.14], [x, 0.004, -0.52]); bags.put(X + x, 0.055, Z + 0.3, Math.PI / 2).put(X + x, 0.055, Z - 0.34, Math.PI / 2).put(X + x + s * 0.03, 0.16, Z - 0.34, Math.PI / 2 + 0.2); }
    near.bar(tubes, [-L / 2 + 0.12, 0.2, -0.4], [L / 2 - 0.12, 0.2, -0.4], 0.04); const hy = y + 0.045, rod = new THREE.Group(); near.bar('metalBare', [-L / 2, hy, 0], [L / 2, hy, 0], 0.016, true);
    const rb = new Batch(); rb.bar('rust', [-L / 2 - 0.02, 0.115, -0.022], [L / 2 + 0.02, 0.115, -0.022], 0.02, true); for (const s of [-1, 1]) rb.box('rust', [0.008, 0.15, 0.03], [s * (L / 2 + 0.014), 0.055, -0.012]); rod.position.set(X, hy, Z); root.add(rod); rb.build(ctx, rod);
    const rack = [], drive = { bar: stop + 0.08, t: -1, wait: 0 }; rod.rotation.x = -drive.bar;
    for (let i = 0; i < N; i++) {
      const x = (i - (N - 1) / 2) * pitch, plate = new Plate({ shape: disc(r), thick: th, color: WHITE, seed: 30 + i, wear: 1.1 }), piv = new THREE.Group(); piv.position.set(X + x, hy, Z); root.add(piv); plate.mesh.position.y = arm; piv.add(plate.mesh);
      const tb = new Batch(); tb.box('metalBare', [0.045, 0.085, 0.008], [0, 0.03, -0.0095]).add('metalBare', new THREE.CylinderGeometry(0.014, 0.014, 0.07, 14), mat4([0, 0, 0], [0, 0, Math.PI / 2])).weld([-0.022, 0.05, -0.004], [0.022, 0.05, -0.004], 0.005); tb.build(ctx, piv); near.box('metalBare', [0.008, 0.035, 0.03], [x - 0.045, y + 0.04, 0]).box('metalBare', [0.008, 0.035, 0.03], [x + 0.045, y + 0.04, 0]);
      const t = steel({ id: `rack-${i + 1}`, kind: 'plate', group: 'rack', index: i, plate, thick: th, distance: 15, size: 0.2, kick(l, J) { t.w += Math.max(-J, -0.2) * (arm + l.y) / I * 0.9; t.live = true; t.fell = false; return t.a > rest - 1 && 0.5 * I * t.w * t.w > m * G * arm * (1 - Math.cos(rest)) && t.w > 0; }, reset() { plate.repaint(); t.hits = 0; t.raising = true; t.live = true; }, up() { t.raising = true; t.live = true; }, down() { t.w = 2.2; t.a = 0.03; t.live = true; } });
      Object.assign(t, { a: rest, w: 0, live: true, piv }); rack.push(t);
    }
    T.rack = { targets: rack, reset() { if (drive.t < 0) drive.t = 0; } };
    T.onUpdate((dt) => {
      if (!dt) return; if (drive.t < 0) { if (rack.every((t) => t.isDown)) { drive.wait += dt; if (drive.wait > 3) drive.t = 0; } else drive.wait = 0; }
      else { drive.t += dt; const k = drive.t; drive.bar = k < 1.1 ? stop + 0.08 - (stop + 0.11) * smoother(k / 1.1) : k < 1.35 ? -0.03 : -0.03 + (stop + 0.11) * smoother((k - 1.35) / 0.9); if (k > 2.25) { drive.t = -1; drive.wait = 0; } rod.rotation.x = -drive.bar; rod.updateMatrixWorld(true); }
      for (const t of rack) { const push = drive.t >= 0 && drive.t < 1.35 && t.a > drive.bar - 0.02; if (!t.live && !push && t.ring < 1e-4) continue;
        if (push) { t.a = Math.max(rest, drive.bar - 0.02); t.w = 0; t.live = true; } else if (t.raising) { t.a = Math.max(rest, t.a - 3.4 * dt); t.w = 0; if (t.a <= rest) t.raising = false; }
        else { const k = steps(dt), h = dt / k; for (let i = 0; i < k; i++) { t.w += (m * G * arm * Math.sin(t.a) / I - 0.5 * t.w) * h; t.a += t.w * h; if (t.a < rest) { t.a = rest; t.w *= -0.22; } if (t.a > stop) { t.a = stop; t.w *= -0.3; } } if (Math.abs(t.w) < 0.02 && (t.a === rest || t.a > stop - 0.01)) { t.w = 0; t.live = false; } }
        t.isDown = t.a > 0.6; t.active = !t.isDown; t.piv.rotation.x = -t.a; t.mesh.rotation.x = shiver(t, dt); t.piv.updateMatrixWorld(true); t.mesh.getWorldPosition(t.position); }
    });
  }

  // ------------------------------------------------------------ pepper poppers
  {
    const th = 0.0095, S = new THREE.Shape(); S.moveTo(-0.075, 0); S.lineTo(0.075, 0); S.lineTo(0.075, 0.08); S.lineTo(0.05, 0.13); S.lineTo(0.05, 0.5); S.quadraticCurveTo(0.062, 0.66, 0.128, 0.842); S.absarc(0, 0.92, 0.15, -0.547, Math.PI + 0.547, false); S.quadraticCurveTo(-0.062, 0.66, -0.05, 0.5); S.lineTo(-0.05, 0.13); S.lineTo(-0.075, 0.08); S.closePath();
    const m = 8.9, com = 0.71, I = m * 0.58, rest = -0.035, stop = 1.5;
    [[1.1, YELLOW], [2.2, WHITE]].forEach(([X, color], i) => {
      const Z = -20 - i * 0.5, plate = new Plate({ shape: S, thick: th, color, seed: 50 + i, wear: 1.2 }), piv = new THREE.Group(); piv.position.set(X, 0.05, Z); piv.add(plate.mesh); root.add(piv);
      near.at(X, 0, Z).box('rust', [0.34, 0.012, 0.42], [0, 0.012, -0.02]).box('rust', [0.012, 0.075, 0.09], [-0.095, 0.05, 0]).box('rust', [0.012, 0.075, 0.09], [0.095, 0.05, 0]).bar('metalBare', [-0.115, 0.05, 0], [0.115, 0.05, 0], 0.018, true).box('rust', [0.2, 0.09, 0.01], [0, 0.055, 0.075], [-0.5, 0, 0]).weld([-0.095, 0.02, -0.045], [-0.095, 0.02, 0.045]).weld([0.095, 0.02, -0.045], [0.095, 0.02, 0.045]).bar(tubes, [-0.13, 0.03, -0.2], [-0.13, 0.03, -1.0], 0.04).bar(tubes, [0.13, 0.03, -0.2], [0.13, 0.03, -1.0], 0.04).bar(tubes, [-0.15, 0.045, -0.98], [0.15, 0.045, -0.98], 0.04);
      for (const s of [-1, 1]) { near.bolt([s * 0.14, 0.022, 0.15], [0, 0, 0]); bags.put(X + s * 0.42, 0, Z + 0.02, Math.PI / 2 + 0.1 * s); }
      const t = steel({ id: `popper-${i + 1}`, group: 'poppers', plate, thick: th, distance: 20, size: 0.3, points: 5, kick(l, J) { t.w += -J * Math.max(0.05, l.y) / I * 1.25; t.live = true; t.rise = 0; return t.a < 0.5 && 0.5 * I * t.w * t.w > m * G * com * (1 - Math.cos(rest)) && t.w > 0; }, reset() { plate.repaint(); t.hits = 0; t.up(); }, up() { t.live = true; t.rise = 1e-4; t.from = t.a; }, down() { t.rise = 0; t.a = 0.05; t.w = 0.4; t.live = true; } });
      Object.assign(t, { a: rest, w: 0, rise: 0, wait: 0, live: true });
      T.onUpdate((dt) => {
        if (!dt) return; if (t.isDown && !t.rise) { t.wait += dt; if (t.wait > 5) t.up(); } else t.wait = 0; if (!t.live && t.ring < 1e-4) return;
        if (t.rise) { t.rise += dt; const k = t.rise / 1.5; t.a = t.from + (rest - t.from) * smoother(k); t.w = 0; if (k >= 1) t.rise = 0; }
        else { const k = steps(dt), h = dt / k; for (let j = 0; j < k; j++) { t.w += (m * G * com * Math.sin(t.a) / I - 0.12 * t.w) * h; t.a += t.w * h; if (t.a < rest) { t.a = rest; t.w *= -0.25; } if (t.a > stop) { if (t.w > 1.5) dust(X, Z - 0.9); t.a = stop; t.w *= -0.2; } } if (Math.abs(t.w) < 0.02 && (t.a === rest || t.a === stop)) { t.live = false; t.w = 0; } }
        t.isDown = t.a > 0.6; t.active = !t.isDown; piv.rotation.x = -t.a; plate.mesh.rotation.x = shiver(t, dt) * 0.5; piv.updateMatrixWorld(true); t.position.set(X, 0.05 + Math.cos(t.a) * 0.9, Z - Math.sin(t.a) * 0.9);
      });
    });
  }
  function dust(x, z) { ctx.bus.emit('target:thud', { pos: new V(x, gy(x, z), z) }); }

  // ------------------------------------------------------------ dueling tree
  {
    const X = 2.45, Z = -13, th = 0.0095, r = 0.0762, arm = 0.185, m = Math.PI * r * r * th * RHO, I = m * (arm * arm + r * r / 4) + 0.004, K = 7;
    near.at(X, 0, Z).box(tubes, [0.06, 1.78, 0.06], [0, 0.89, 0]).box(tubes, [0.075, 0.006, 0.075], [0, 1.783, 0]).box('metalBare', [0.3, 0.01, 0.3], [0, 0.03, 0]).bar(tubes, [-0.55, 0.03, 0], [0.55, 0.03, 0], 0.05).bar(tubes, [0, 0.03, 0.5], [0, 0.03, -0.6], 0.05).weldBox([0, 0.036, 0], 0.062, 0.062); for (const s of [-1, 1]) { near.bar(tubes, [s * 0.4, 0.04, 0], [s * 0.02, 0.45, 0], 0.03); bags.put(X + s * 0.45, 0.055, Z, 0.05); } bags.put(X, 0.055, Z - 0.42, Math.PI / 2).put(X, 0.055, Z + 0.36, Math.PI / 2);
    const tree = []; for (let i = 0; i < 6; i++) {
      const y = 1.66 - i * 0.215, side = i % 2, S = new THREE.Shape(); S.moveTo(0.012, -0.024); S.lineTo(arm - r * 0.95, -0.024); S.absarc(arm, 0, r, Math.PI + 0.32, Math.PI * 3 - 0.32, false); S.lineTo(0.012, 0.024); S.closePath();
      const plate = new Plate({ shape: S, thick: th, color: WHITE, back: ORANGE, seed: 70 + i, wear: 1 }), piv = new THREE.Group(); piv.position.set(X, y, Z + 0.052); piv.add(plate.mesh); root.add(piv);
      const tb = new Batch(); tb.add('metalBare', new THREE.CylinderGeometry(0.0165, 0.0165, 0.07, 16)); tb.build(ctx, piv); near.bar('metalBare', [0, y - 0.055, 0.052], [0, y + 0.055, 0.052], 0.016, true).box(tubes, [0.03, 0.008, 0.04], [0, y - 0.042, 0.045]).box(tubes, [0.03, 0.008, 0.04], [0, y + 0.042, 0.045]).weld([-0.015, y - 0.047, 0.032], [0.015, y - 0.047, 0.032], 0.004);
      const t = steel({ id: `tree-${i + 1}`, kind: 'plate', group: 'tree', index: i, plate, thick: th, distance: 13, size: 0.15, kick(l, J) { t.w += -J * l.x / I * 0.85; t.live = true; return false; }, reset() { plate.repaint(); t.hits = 0; t.goal = side * Math.PI; t.live = true; } });
      // a = 0: paddle on the right, PI: on the left; it swings round the far side of the post
      Object.assign(t, { a: side * Math.PI, w: 0, live: true, goal: null, piv }); Object.defineProperty(t, 'side', { get: () => (t.a > Math.PI / 2 ? 'left' : 'right') }); tree.push(t);
    }
    T.tree = { targets: tree };
    T.onUpdate((dt) => { if (!dt) return; for (const t of tree) { if (!t.live && t.ring < 1e-4) continue; if (t.goal != null) { const d = t.goal - t.a; t.a += Math.sign(d) * Math.min(Math.abs(d), 5 * dt); t.w = 0; if (t.a === t.goal) t.goal = null; } else { const k = steps(dt), h = dt / k; for (let i = 0; i < k; i++) { t.w += (-K * Math.cos(t.a) - 0.5 * t.w) * h; t.a += t.w * h; if (t.a < 0) { t.a = 0; t.w *= -0.32; } if (t.a > Math.PI) { t.a = Math.PI; t.w *= -0.32; } } if (Math.abs(t.w) < 0.06 && (t.a === 0 || t.a === Math.PI)) { t.w = 0; t.live = false; } }
      t.piv.rotation.y = t.a; t.mesh.rotation.y = shiver(t, dt); t.piv.updateMatrixWorld(true); t.mesh.localToWorld(t.position.set(arm, 0, 0)); } });
  }

  // ------------------------------------------------------------ spinner
  {
    const X = -0.75, Z = -12, y = 0.95, R1 = 0.21, R2 = 0.23, r1 = 0.06, r2 = 0.095, th = 0.0095, m1 = Math.PI * r1 * r1 * th * RHO, m2 = Math.PI * r2 * r2 * th * RHO, I = m1 * R1 * R1 + m2 * R2 * R2 + 0.01, grav = (m2 * R2 - m1 * R1) * G, rot = new THREE.Group(); rot.position.set(X, y, Z); root.add(rot);
    near.at(X, 0, Z); for (const s of [-1, 1]) near.bar(tubes, [s * 0.2, 0, 0], [s * 0.2, y + 0.02, 0], 0.035).bar(tubes, [s * 0.2, 0.02, 0.33], [s * 0.2, 0.02, -0.38], 0.04).bar(tubes, [s * 0.2, 0.04, -0.33], [s * 0.2, 0.42, -0.01], 0.025).weldBox([s * 0.2, 0.042, 0], 0.036, 0.036); near.bar(tubes, [-0.2, 0.02, -0.36], [0.2, 0.02, -0.36], 0.04).bar('metalBare', [-0.23, y, 0], [0.23, y, 0], 0.018, true); bags.put(X, 0.045, Z - 0.35, 0).put(X - 0.2, 0.045, Z + 0.2, Math.PI / 2).put(X + 0.2, 0.045, Z + 0.2, Math.PI / 2);
    const rb = new Batch(); rb.bar('metalBare', [0, -R2 + 0.02, -0.012], [0, R1 - 0.02, -0.012], 0.02, false, 0.012).add('metalBare', new THREE.CylinderGeometry(0.018, 0.018, 0.1, 18), mat4([0, 0, 0], [0, 0, Math.PI / 2])); rb.build(ctx, rot);
    const st = { a: 0, w: 0 }, list = [[1, R1, r1, YELLOW, 10], [-1, R2, r2, WHITE, 5]].map(([s, R, r, color, points], i) => { const plate = new Plate({ shape: disc(r), thick: th, color, seed: 90 + i }); plate.mesh.position.y = s * R; rot.add(plate.mesh); return steel({ id: `spinner-${i ? 'low' : 'top'}`, group: 'spinner', plate, thick: th, distance: 12, size: r * 2, points, kick(l, J) { st.w += -J * (s * R + l.y) / I * 0.85; return false; } }); });
    T.onUpdate((dt) => { if (!dt) return; const ring = Math.max(list[0].ring, list[1].ring); if (Math.abs(st.w) < 1e-3 && Math.abs(Math.sin(st.a / 2)) < 2e-3 && ring < 1e-4) return; const k = steps(dt), h = dt / k; for (let i = 0; i < k; i++) { st.w += (-grav * Math.sin(st.a) / I - 0.22 * st.w - 0.05 * Math.tanh(st.w * 20)) * h; st.a += st.w * h; } rot.rotation.x = -st.a; for (const t of list) t.mesh.rotation.x = shiver(t, dt); rot.updateMatrixWorld(true); for (const t of list) t.mesh.getWorldPosition(t.position); });
  }

  // ------------------------------------------------------------ Texas star
  {
    const X = 4.75, Z = -18, y = 1.36, N = 5, R = 0.6, r = 0.1016, th = 0.0095, m = Math.PI * r * r * th * RHO, I0 = 0.75, rotor = new THREE.Group(), REST = Math.PI / 2; rotor.position.set(X, y, Z); root.add(rotor);
    near.at(X, 0, Z).box(tubes, [0.07, y + 0.08, 0.07], [0, (y + 0.08) / 2, -0.14]).bar(tubes, [-0.6, 0.035, -0.14], [0.6, 0.035, -0.14], 0.06).bar(tubes, [0, 0.035, 0.42], [0, 0.035, -0.85], 0.06).bar(tubes, [0, 0.06, -0.8], [0, 0.75, -0.17], 0.04).box('metalBare', [0.16, 0.16, 0.012], [0, y, -0.1]).bar('metalBare', [0, y, -0.12], [0, y, 0.03], 0.04, true).weldBox([0, 0.066, -0.14], 0.072, 0.072); for (const sx of [-1, 1]) { for (const sy of [-1, 1]) near.bolt([sx * 0.055, y + sy * 0.055, -0.091]); near.bar(tubes, [sx * 0.42, 0.05, -0.14], [sx * 0.03, 0.5, -0.14], 0.035); bags.put(X + sx * 0.5, 0.065, Z - 0.14, 0.1).put(X + sx * 0.5, 0.17, Z - 0.14, -0.1); } bags.put(X, 0.065, Z - 0.62, Math.PI / 2).put(X, 0.065, Z + 0.28, Math.PI / 2);
    const rb = new Batch(); rb.add('metalBare', new THREE.CylinderGeometry(0.055, 0.055, 0.05, 28), mat4([0, 0, 0], [Math.PI / 2, 0, 0])).add('metalBare', new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), mat4([0, 0, 0.038], [Math.PI / 2, 0, 0])); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); rb.add('rust', new THREE.BoxGeometry(R - 0.09, 0.04, 0.008), mat4([c * (R + 0.01) / 2, s * (R + 0.01) / 2, 0], [0, 0, a])).add('metalBare', new THREE.BoxGeometry(0.03, 0.07, 0.022), mat4([c * (R - r - 0.012), s * (R - r - 0.012), 0], [0, 0, a])).weld([c * 0.056 - s * 0.02, s * 0.056 + c * 0.02, 0.006], [c * 0.056 + s * 0.02, s * 0.056 - c * 0.02, 0.006], 0.005); } rb.build(ctx, rotor);
    const st = { a: REST, w: 0, wait: 0 }, plates = [], ZAX = new V(0, 0, 1), up = new V(), ax = new V(), dq = new THREE.Quaternion(), tq = new THREE.Quaternion(), tp = new V();
    const pose = (i, p, q) => { const a = st.a + i / N * Math.PI * 2; p.set(X + Math.cos(a) * R, y + Math.sin(a) * R, Z + 0.012); q.setFromAxisAngle(ZAX, a - Math.PI / 2); };
    for (let i = 0; i < N; i++) {
      const plate = new Plate({ shape: disc(r), thick: th, color: i % 2 ? WHITE : YELLOW, seed: 110 + i }); root.add(plate.mesh); pose(i, plate.mesh.position, plate.mesh.quaternion);
      const t = steel({ id: `star-${i + 1}`, kind: 'plate', group: 'star', index: i, plate, thick: th, distance: 18, size: 0.2, points: 6,
        kick(l, J) { const q = plate.mesh.quaternion; if (t.mode === 'on') { const a = st.a + i / N * Math.PI * 2; t.v.set(-Math.sin(a) * st.w * R, Math.cos(a) * st.w * R + 0.5, 0); t.o.set(0, 0, st.w); st.w += (Math.random() - 0.5) * 0.25; } ax.set(0, 0, J / m * 0.75).applyQuaternion(q); t.v.add(ax); ax.set(l.y * J, -l.x * J, 0).multiplyScalar(18).clampLength(0, 16).applyQuaternion(q); t.o.add(ax); const was = t.mode; t.mode = 'fly'; t.isDown = true; t.active = false; return was === 'on'; },
        reset() { plate.repaint(); t.hits = 0; if (t.mode !== 'on') t.up(); }, up() { if (t.mode === 'on' || t.mode === 'back') return; t.mode = 'back'; t.k = 0; t.p0.copy(plate.mesh.position); t.q0.copy(plate.mesh.quaternion); }, down() { if (t.mode === 'on') t.kick(new V(0, 0.03, 0), -2); } });
      Object.assign(t, { mode: 'on', v: new V(), o: new V(), p0: new V(), q0: new THREE.Quaternion(), k: 0 }); plates.push(t);
    }
    T.star = { targets: plates, reset() { for (const t of plates) t.up(); } };
    T.onUpdate((dt) => {
      if (!dt) return; let on = 0, back = 0; for (const t of plates) { if (t.mode === 'on') on++; if (t.mode === 'back') back++; }
      if (!on && !back) { st.wait += dt; if (st.wait > 4) T.star.reset(); } else st.wait = 0; const k = steps(dt), h = dt / k;
      if (back) { const g = REST + Math.round((st.a - REST) / 1.2566371) * 1.2566371; st.w = 0; st.a += (g - st.a) * (1 - Math.exp(-6 * dt)); } else if (on < N || Math.abs(st.w) > 1e-3) for (let s = 0; s < k; s++) { let q = 0, I = I0; for (let i = 0; i < N; i++) if (plates[i].mode === 'on') { q -= m * G * R * Math.cos(st.a + i / N * Math.PI * 2); I += m * R * R; } if (Math.abs(st.w) < 0.02 && Math.abs(q) < 0.12) { st.w = 0; continue; } st.w += (q / I - 0.09 * st.w - 0.06 * Math.tanh(st.w * 15)) * h; st.a += st.w * h; }
      rotor.rotation.z = st.a; rotor.updateMatrixWorld(true);
      for (let i = 0; i < N; i++) { const t = plates[i], M = t.mesh; if (t.mode === 'rest') continue;
        if (t.mode === 'on') { pose(i, M.position, M.quaternion); const s = shiver(t, dt); if (s) M.rotateX(s); }
        else if (t.mode === 'back') { t.k += dt / 1.1; const e = smoother(t.k); pose(i, tp, tq); M.position.lerpVectors(t.p0, tp, e); M.position.z += Math.sin(e * Math.PI) * 0.25; M.quaternion.slerpQuaternions(t.q0, tq, e); if (t.k >= 1) { t.mode = 'on'; t.isDown = false; t.active = true; } }
        else for (let s = 0; s < k; s++) { t.v.y -= G * h; M.position.addScaledVector(t.v, h); const w = t.o.length(); if (w > 1e-4) M.quaternion.premultiply(dq.setFromAxisAngle(ax.copy(t.o).multiplyScalar(1 / w), w * h)); up.copy(ZAX).applyQuaternion(M.quaternion); const low = M.position.y - gy(M.position.x, M.position.z) - 0.006 - r * Math.sqrt(Math.max(0, 1 - up.y * up.y)); if (low < 0) { M.position.y -= low; if (t.v.y < 0) t.v.y *= -0.24; t.v.x *= 0.9; t.v.z *= 0.9; ax.set(0, up.y < 0 ? -1 : 1, 0).cross(up).negate(); if (Math.abs(t.v.y) < 0.12) t.v.y = 0; t.o.multiplyScalar(0.86).addScaledVector(ax, 1.1); if (Math.abs(up.y) > 0.9995 && t.v.lengthSq() < 0.004) { t.mode = 'rest'; break; } } }
        M.updateMatrixWorld(true); t.position.copy(M.position); }
    });
  }

  // ------------------------------------------------------------ gongs on chains (near and long range)
  const gongs = [];
  /** top = world point midway between the chain eyes; s = half spacing of the plate holes; d = holes above centre of mass */
  function gong({ id, plate, top, len, s, d, mass, Iz, Iy, chains, ci, gain, ...rest }) {
    const M = plate.mesh; root.add(M); M.position.set(top.x, top.y - len - d, top.z); const g = { a: 0, b: 0, va: 0, vb: 0, y: 0, vy: 0, seed: ci * 3.7 };
    const tops = [new V(top.x - s, top.y, top.z), new V(top.x + s, top.y, top.z)], tmp = new V(), F = mass * G * s * s / len, m = mass, L = len, D = Iz + m * d * d;
    const t = steel({ id, group: 'gongs', plate, ...rest, kick(l, J) { const P = J * gain / (1 + Math.abs(J) / 16), c = Math.cos(g.a - g.b), m11 = m * L * L, m12 = m * L * d * c, det = m11 * D - m12 * m12, q1 = P * L * Math.cos(g.a), q2 = P * (d - l.y) * Math.cos(g.b); g.va += (q1 * D - q2 * m12) / det; g.vb += (q2 * m11 - q1 * m12) / det; g.vy -= P * l.x / Iy; return false; } });
    t.step = (dt, time) => {
      const k = steps(dt), h = dt / k, wind = (noise1(time * 0.45, g.seed) * 0.5 + noise1(time * 1.7, g.seed + 9) * 0.2) * 0.02 * (ctx.settings.data.wind ?? 2), c1 = 0.35 * m * L * L, c2 = 0.32 * D; if (gain > 3) t.ring *= 0.97;
      for (let i = 0; i < k; i++) { const sn = Math.sin(g.a - g.b), c = Math.cos(g.a - g.b), m11 = m * L * L, m12 = m * L * d * c, det = m11 * D - m12 * m12, rel = 0.05 * m * L * d * (g.vb - g.va) * 6, q1 = -m * L * d * sn * g.vb * g.vb - m * G * L * Math.sin(g.a) - c1 * g.va + rel + m * L * wind, q2 = m * L * d * sn * g.va * g.va - m * G * d * Math.sin(g.b) - c2 * g.vb - rel + m * d * wind; g.va += (q1 * D - q2 * m12) / det * h; g.vb += (q2 * m11 - q1 * m12) / det * h; g.a = clamp(g.a + g.va * h, -1.5, 1.5); g.b += g.vb * h; g.vy += (-F * Math.sin(g.y) - 0.5 * Iy * g.vy) / Iy * h; g.y += g.vy * h; }
      M.position.set(top.x, top.y - L * Math.cos(g.a) - d * Math.cos(g.b), top.z + L * Math.sin(g.a) + d * Math.sin(g.b)); M.rotation.set(-g.b + shiver(t, dt), g.y, 0, 'YXZ'); M.updateMatrixWorld(true); t.position.copy(M.position);
      for (let i = 0; i < 2; i++) chains.set(ci * 2 + i, tops[i], tmp.set(i ? s : -s, d + 0.012, 0).applyMatrix4(M.matrixWorld));
    }; t.swing = g; gongs.push(t); return t;
  }
  const aFrame = (b, X, Y, Z, half, h, bagSet, depth = 0.45) => { b.at(X, Y, Z).bar(tubes, [-half - 0.1, h, 0], [half + 0.1, h, 0], 0.055); for (const s of [-1, 1]) { b.bar(tubes, [s * half, -0.3, depth * 1.12], [s * half, h - 0.02, 0.02], 0.05).bar(tubes, [s * half, -0.3, -depth * 1.12], [s * half, h - 0.02, -0.02], 0.05).bar(tubes, [s * half, h * 0.33, depth * 0.69], [s * half, h * 0.33, -depth * 0.69], 0.035).bar(tubes, [s * half, h - 0.3, 0], [s * (half - 0.26), h - 0.02, 0], 0.03).weldBox([s * half, h - 0.034, 0], 0.052, 0.07); for (const z of [-1, 1]) bagSet.put(X + s * (half + 0.02), gy(X + s * half, Z + z * depth), Z + z * depth, 0.15 * z); } };
  const eyes = (b, x, y, z) => b.add('metalBare', new THREE.TorusGeometry(0.018, 0.0045, 8, 18), mat4([x, y, z], [0, Math.PI / 2, 0])).add('metalBare', new THREE.CylinderGeometry(0.007, 0.007, 0.075, 8), mat4([x, y + 0.045, z])).add('metalBare', new THREE.CylinderGeometry(0.013, 0.013, 0.012, 6), mat4([x, y + 0.081, z]));
  const zoneLines = (c, s, p) => { c.strokeStyle = 'rgba(40,40,38,0.55)'; c.lineWidth = 1.6; c.setLineDash([7, 5]); const R = (x, y, w, h) => c.strokeRect(p.px(x), p.py(y), w * p.ppm, h * p.ppm); R(-0.075, 0.17, 0.15, 0.28); R(-0.05, 0.4, 0.1, 0.05); c.setLineDash([]); };
  {
    const ch = new Chains(root, 6, 0.24), th = 0.0095, cm = 0.32, S = poly([[-0.075, 0.43], [0.075, 0.43], [0.075, 0.28], [0.225, 0.2], [0.225, -0.09], [0.15, -0.32], [-0.15, -0.32], [-0.225, -0.09], [-0.225, 0.2], [-0.075, 0.28]]), mass = 18.2;
    [[-3, -25, WHITE], [0.1, -35, YELLOW], [5.3, -47, WHITE]].forEach(([x, z, color], i) => {
      const h = 1.94; aFrame(near, x, 0, z, 0.52, h, bags); for (const s of [-1, 1]) eyes(near, s * 0.17, h - 0.062, 0);
      const plate = new Plate({ shape: S, thick: th, color, seed: 130 + i, wear: 1.1, art: zoneLines }); for (const s of [-1, 1]) { const g = metricUV(new THREE.TorusGeometry(0.02, 0.005, 8, 18)), k = new THREE.Mesh(g, worldMat('metalBare')); k.rotation.y = Math.PI / 2; k.position.set(s * 0.17, 0.205, 0); plate.mesh.add(k); }
      gong({ id: `ipsc-${i + 1}`, plate, thick: th, top: new V(x, h - 0.08, z), len: 0.24, s: 0.17, d: 0.2, mass, Iz: mass * 0.045, Iy: mass * 0.014, chains: ch, ci: i, gain: 2.3, distance: -z, size: 0.45, label: 'IPSC', zoneAt: (l) => (l.y > 0.28 ? ['head', 5] : Math.abs(l.x) < 0.085 && l.y > -0.12 ? ['chest', 5] : ['body', 3]) });
    });
  }

  // ------------------------------------------------------------ long range
  const flags = [];
  {
    const SITES = [[400, -12, [0.4, 0.25]], [500, 14, [0.6, 0.25]], [600, -9, [0.6, 0.4]], [800, 6, [0.6, 0.4]]], ch = new Chains(root, 16, 0.24), th = 0.012, h = 1.95; let ci = 0;
    for (const [D, X, sizes] of SITES) {
      const Z = -D, half = 0.98, Y = Math.max(gy(X - half, Z), gy(X + half, Z), gy(X, Z)); aFrame(far, X, Y, Z, half, h, bags, 0.5);
      sizes.forEach((sz, i) => { const r = sz / 2, x = i ? 0.52 : -0.4, s = r * 0.52, d = r * 0.78, mass = Math.PI * r * r * th * RHO; for (const q of [-1, 1]) eyes(far, x + q * s, h - 0.062, 0);
        const plate = new Plate({ shape: disc(r), thick: th, color: '#e4e1d6', seed: 200 + ci, wear: 0.9 }); gong({ id: `gong-${D}-${Math.round(sz * 100)}`, plate, thick: th, top: new V(X + x, Y + h - 0.08, Z), len: 0.24, s, d, mass, Iz: mass * r * r / 4, Iy: mass * r * r / 4, chains: ch, ci: ci++, gain: clamp(mass / 9, 0.8, 3.4), distance: D, size: sz, zone: `gong${Math.round(sz * 100)}`, label: `Гонг ${Math.round(sz * 100)} см`, points: Math.round(D / 100 * (sz < 0.3 ? 3 : sz < 0.5 ? 2 : 1)) }); });
      board(D, X, Y, Z - 1.5); flags.push(flag(X + 2.1, Z - 0.4));
    }
  }
  /** dark weathered plywood behind the white discs, distance stencilled on it */
  function board(D, X, Y, Z) {
    const w = 2.9, hh = 2.25, c = document.createElement('canvas'); c.width = 1024; c.height = 800; const x = c.getContext('2d'), r = rng(D), y0 = Math.min(gy(X - 1.3, Z), gy(X + 1.3, Z), Y); x.fillStyle = '#34372c'; x.fillRect(0, 0, 1024, 800);
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '20,20,15' : '96,84,60'},${r() * 0.1})`; x.fillRect(r() * 1024, r() * 800, r.range(20, 260), 1 + r() * 2); } for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(125,104,72,0.55)'; x.beginPath(); x.ellipse(r() * 1024, r() < 0.5 ? 800 - r() * 60 : r() * 800, r() * 22, r() * 7, r() * 3, 0, 7); x.fill(); } x.fillStyle = '#17180f'; x.fillRect(510, 0, 4, 800); x.fillStyle = 'rgba(200,190,165,0.06)'; x.fillRect(0, 0, 510, 800);
    x.fillStyle = '#d3cdb9'; x.font = '700 200px "Sofia Sans Extra Condensed","Sofia Sans Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.fillText(String(D), 512, 775); x.fillStyle = '#34372c'; for (let i = 0; i < 90; i++) { x.globalAlpha = r(); x.fillRect(r.range(330, 690), r.range(620, 780), r() * 16, r() * 4); } x.globalAlpha = 1;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.018), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.93 })); m.position.set(X, Y + 0.12 + hh / 2, Z); m.castShadow = m.receiveShadow = true; root.add(m); W.addShootable(m, { surface: 'wood', thickness: 0.018 });
    far.at(X, 0, Z); for (const s of [-1.25, 0, 1.25]) far.bar('planks', [s, y0 - 0.5, -0.05], [s, Y + 2.45, -0.05], 0.09).bar('planks', [s, gy(X + s, Z - 1.1) - 0.2, -1.1], [s, Y + 1.7, -0.08], 0.07);
  }
  function flag(x, z) { const y = gy(x, z); far.at(x, y, z).bar('metalPainted', [0, -0.3, 0], [0, 3.15, 0], 0.035, true); const g = new THREE.PlaneGeometry(0.9, 0.5, 18, 6); g.translate(0.45, 0, 0); return { p: new V(x, y + 2.86, z), g }; }
  if (flags.length) {
    const u = { uT: { value: 0 }, uW: { value: 0.4 } }, mt = new THREE.MeshStandardMaterial({ color: '#b84a18', roughness: 0.9, side: THREE.DoubleSide }), im = new THREE.InstancedMesh(flags[0].g, mt, flags.length), q = new THREE.Quaternion(), one = new V(1, 1, 1), m4 = new THREE.Matrix4(), Yax = new V(0, 1, 0); im.frustumCulled = false; root.add(im);
    mt.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = 'uniform float uT,uW;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'float fx=position.x, ph=fx*8.-uT*(5.+uW*6.)+float(gl_InstanceID)*2.1, am=.10*fx*(.35+uW);\nfloat dz=.8*am*cos(ph);\nvec3 objectNormal=normalize(vec3(-dz,0.,1.));').replace('#include <begin_vertex>', 'vec3 transformed=vec3(position);\ntransformed.z+=am*sin(ph)+.03*fx*sin(position.y*7.+uT*3.);\nfloat dr=(1.-uW); transformed.y-=dr*fx*(.75+.35*fx); transformed.x*=1.-.62*dr*dr;'); };
    let next = 0; const place = () => flags.forEach((f, i) => { const w = ctx.env?.windAt?.(f.p, ctx.time); if (!w) return; const s = Math.hypot(w.x, w.z); if (!i) u.uW.value += (clamp(s / 7, 0.12, 1) - u.uW.value) * 0.2; im.setMatrixAt(i, m4.compose(f.p, q.setFromAxisAngle(Yax, Math.atan2(-w.z, w.x)), one)); im.instanceMatrix.needsUpdate = true; });
    for (let i = 0; i < flags.length; i++) im.setMatrixAt(i, m4.compose(flags[i].p, q, one)); T.onUpdate((dt) => { u.uT.value += dt; if (ctx.time > next) { next = ctx.time + 0.15; place(); } });
  }
  T.onUpdate((dt) => { if (dt) for (const g of gongs) g.step(dt, ctx.time); }); T.gongs = gongs;

  near.build(ctx, root); far.build(ctx, root); bags.build(ctx, root); root.updateMatrixWorld(true); for (const g of gongs) g.step(1e-4, 0);
  for (const [x, z, hx, hz] of [[-3.6, -15, 1.0, 0.5], [1.1, -20.4, 0.25, 0.6], [2.2, -20.9, 0.25, 0.6], [2.45, -13, 0.5, 0.45], [-0.75, -12, 0.3, 0.35], [4.75, -18.1, 0.6, 0.5], [-3, -25, 0.65, 0.5], [0.1, -35, 0.65, 0.5], [5.3, -47, 0.65, 0.5]]) W.addCollider({ center: [x, 0.8, z], half: [hx, 0.8, hz] });
}
