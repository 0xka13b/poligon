import * as THREE from 'three';
import { D } from '../parts/r870-dims.js';
import { EASE } from '../clip.js';
import { buildReceiver, buildRail, buildAction, buildTrigger, buildShells } from '../parts/r870-body.js';
import { buildBarrel } from '../parts/r870-barrel.js';
import { buildForend, buildStock, buildSaddle } from '../parts/r870-furniture.js';
import { buildClips, CHAMBER } from '../parts/r870-clips.js';

export default function build({ M, kit: K, opts: O }) {
  const root = new THREE.Group(), P = {}, part = (name, o) => (P[name] = new K.Part(name, o)), B = { K, M, O, part };
  const ghost = O.barrel !== 'long', iron = !O.optic || O.optic === 'iron', rail = ghost || !iron, field = O.stock === 'wood' || O.barrel === 'long';
  const body = buildReceiver({ ...B, rail }); if (rail) buildRail({ ...B, ghost: ghost && iron });
  buildAction(B); buildTrigger(B); const br = buildBarrel(B), fe = buildForend(B), hold = buildStock(B), { add, live } = buildShells(B), saddle = field ? null : buildSaddle({ ...B, live });
  add(part('magShell'), live, { p: [0, D.TUBE_Y, -0.1602] });
  if (field) { body.name('Remington', 0.0088, [-0.0065, -0.1200], -1, 0.6); body.name('870', 0.0074, [-0.0165, -0.1200], -1, 0.6); }
  body.name('B 814937 M', 0.0030, [-0.0290, 0.0110], -1, 0.6); body.name('EXPRESS MAGNUM', 0.0032, [-0.0268, -0.1160], 1, 0.6);
  { // address line on the left of the barrel, laid along the taper and clear of the receiver
    const m = K.marking('REMINGTON ARMS CO. INC. ILION, N.Y.  12 GA. 2 3/4 IN. OR 3 IN. SHELLS', { h: 0.0018, color: '#d3d0c4', opacity: 0.45 }), L = m.geometry.parameters.width, zc = -0.1950 - L / 2, q = (br.rAt(-0.1950) - br.rAt(-0.1950 - L)) / L;
    P.barrel.mesh(m, { p: [-(br.rAt(-0.1950) + br.rAt(-0.1950 - L)) / 2 - 0.00016, 0.0010, zc], r: [0, -90 - Math.atan(q) * 180 / Math.PI, 0] });
  }
  const parts = {}; for (const [k, p] of Object.entries(P)) { p.build(root); parts[k] = p.group; }

  const a = (n, p, r, u, on) => K.anchor(root, n, p, r, u, on), gl = [[0, D.TUBE_Y, -0.3560], [-90, 0, 0], { pose: 'pump', radius: fe.grip }, P.forend];
  const mt = br.mount, sightZ = ghost ? 0.0650 : 0.0700, front = [D.RIB_TOP + 0.0015, br.shoulder + 0.0060], eyeY = ghost ? D.SIGHT : D.RIB_TOP + 0.0068;
  const anchors = {
    muzzle: a('muzzle', [0, 0, br.shoulder], [0, 0, 0], { boreR: D.BORE, threadR: D.THREAD }, P.barrel),
    optic: a('optic', [0, D.RAIL_TOP, -0.0850]),
    sight: a('sight', [0, eyeY, sightZ], [ghost ? 0 : -Math.atan2(eyeY - front[0], sightZ - front[1]) * 180 / Math.PI, 0, 0]),
    underbarrel: a('underbarrel', [0, D.TUBE_Y - 0.0215, -0.3800], [0, 0, 180], {}, P.forend),
    tactical: a('tactical', mt?.p ?? [0.0150, 0, -0.5300], [0, 0, -90], {}, mt?.part ?? P.barrel),
    ejection: a('ejection', [0.0170, 0.0040, -0.0900], [0, 8, 16]),
    gripR: a('gripR', hold.p, hold.r, { pose: 'pistolGrip', radius: hold.radius }),
    gripL: a('gripL', ...gl), gripPump: a('gripPump', ...gl),
    gripPort: a('gripPort', [-0.0040, -0.0540, -0.1020], [-90, 180, 0], { pose: 'pinch', radius: 0.0105 }), gripMag: a('gripMag', [0, -0.0560, -0.1120], [-90, 180, 0], { pose: 'pinch', radius: 0.0105 }),
    gripShell: a('gripShell', [0, 0, -0.0240], [-90, 180, 0], { pose: 'pinch', radius: 0.0104 }, P.shell),
  };

  { const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -57 * Math.PI / 180); for (const k of ['gripPort', 'gripMag', 'gripShell']) anchors[k].quaternion.premultiply(turn); } // palm under the belly, thumb along the shell

  // ---- shell in the hand: named frames of the case head, blended along clip.shellPath
  const F = (x, y, z, rx = 0, ry = 0, rz = 0) => ({ p: new THREE.Vector3(x, y, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * Math.PI / 180, ry * Math.PI / 180, rz * Math.PI / 180, 'YXZ')) });
  const FR = { slot: F(D.SLOT_X, D.SLOT_Y, D.SLOT0, 90, 90), out: F(-0.056, -0.056, -0.126, 72, 80), bag: F(-0.10, -0.28, 0.06, 40, 20), under: F(-0.004, -0.076, -0.080, 20, 6), in: F(0, -0.0320, -0.0880, 3), home: F(0, D.TUBE_Y, -0.1600), around: F(-0.010, -0.098, -0.090, 25, 30, -20), side: F(0.050, -0.055, -0.090, 10, 10, -10), port: F(0.036, 0.004, -0.0900, 0, 0, 0), tray: F(0.0010, -0.0060, -0.0880, 0, 0, 0), chamber: F(0, 0, D.BOLT_FACE + 0.0015) };
  const vis = (g, on) => { if (g.userData.on === on) return; g.userData.on = on; for (const c of g.children) c.visible = on; };
  const st = { mag: 1, chamber: 1, spent: false, feed: true, taken: 0, slot: 0, clip: null, t: 0, safe: 0 }, n = saddle?.n ?? 0, dq = new THREE.Quaternion();
  const showSaddle = (k) => { if (!saddle) return; for (const m of parts.saddleShells.children) { const c = m.geometry.attributes.position.count; m.geometry.setDrawRange(c / n * Math.min(k, n), c); m.visible = k < n; } };
  const bagP = FR.bag, aim = (i) => { const free = saddle && i < n, s = FR.slot; if (free) { s.p.set(D.SLOT_X, D.SLOT_Y, saddle.z(i)); s.q.setFromEuler(new THREE.Euler(Math.PI / 2, Math.PI / 2, 0, 'YXZ')); FR.out.p.z = Math.max(-0.126, Math.min(-0.075, saddle.z(i))); } else { s.p.copy(bagP.p); s.q.copy(bagP.q); } };
  function carry(g, path, t) {
    let i = 1; while (i < path.length - 1 && t > path[i][0]) i++; const [t0, f0] = path[i - 1], [t1, f1, e] = path[i], k = (EASE[e] ?? EASE.io)(Math.min(1, Math.max(0, (t - t0) / Math.max(t1 - t0, 1e-6))));
    g.position.copy(FR[f0].p).lerp(FR[f1].p, k); g.quaternion.copy(FR[f0].q).slerp(dq.copy(FR[f1].q), k);
  }
  showSaddle(0);
  return {
    root, parts, anchors, clips: buildClips({ saddle: !!saddle }),
    motion: { bolt: { manual: true }, slideBlock: { manual: true }, forend: { manual: true }, carrier: { manual: true }, trigger: { r: [-13, 0, 0] }, hammer: { r: [52, 0, 0] }, selector: { modes: { safe: 0, semi: 0 } } },
    explode: { rail: [0, 0.060, 0], rearSight: [0, 0.095, 0.015], barrel: [0, 0.050, -0.170], frontSight: [0, 0.085, -0.170], clamp: [0, 0.010, -0.235], magazine: [0, -0.030, -0.170], magSpring: [0, -0.105, -0.060], follower: [0, -0.105, -0.020], magShell: [0, -0.105, 0.060], forend: [0, -0.080, -0.120], bolt: [0, 0.115, 0.030], slideBlock: [0, 0.092, 0.060], round: [0, 0.115, -0.050], spent: [0, 0.160, -0.010], shell: [0, 0, 0],
      lower: [0, -0.075, 0.010], trigger: [0, -0.115, 0.012], hammer: [0, -0.030, 0.012], selector: [0.050, -0.075, 0.010], slideRelease: [-0.050, -0.075, 0], carrier: [0, -0.060, -0.015], stock: [0, 0, 0.110], saddle: [-0.045, 0, 0], saddleShells: [-0.080, 0, 0] },
    onOptic() { if (O.muzzle === 'none') anchors.muzzle.traverse((o) => { if (o.isMesh && o.material === M.blued) o.material = br.skinM; }); }, // the thread protector is finished with the barrel
    setAmmo(mag, max, chambered) { const c = chambered ? 1 : 0; if (st.chamber && !c) st.spent = true; if (c) st.spent = false; st.mag = mag; st.chamber = c; },
    update(dt, vm) {
      const c = vm.player.clip, t = vm.player.t, name = vm.player.name, ex = vm.dist > 0.001, racking = name === 'cycle';
      if (c !== st.clip || t < st.t) { // a clip has just begun
        if (racking) { st.feed = st.mag > 0; st.hull = st.spent || !!st.chamber; } if (name === 'draw') st.taken = 0; st.slot = st.taken; st.k = -1;
      }
      if (c?.shellPath) {
        const starts = c.takes ?? [0]; let k = 0; while (k < starts.length - 1 && t >= starts[k + 1]) k++; const j = st.slot + k; if (k !== st.k) { st.k = k; aim(j); } if (dt < 1e-3) aim(j); // the viewer jumps about in time
        const from = c.shellPath.find((q) => q[0] >= starts[k] + 1e-6 && q[1] !== 'slot'), out = t - (from ? from[0] : 0); st.taken = out > -0.085 && c.shellPath[0][1] === 'slot' ? j + 1 : j; carry(parts.shell, c.shellPath, t);
      } st.clip = c; st.t = t;
      if (saddle) showSaddle(ex ? 0 : st.taken);
      if (vm.open > 0) for (const k of ['bolt', 'slideBlock', 'forend']) parts[k].position.z += D.TRAVEL * vm.open;
      if (racking && t > 0.19) st.spent = false;
      const busy = c?.parts?.shell?.v;
      vis(parts.shell, !!busy && (!racking || st.feed)); vis(parts.spent, ex || (racking && !!st.hull)); vis(parts.round, ex || (!!st.chamber && !(racking && t < CHAMBER) && !(name === 'reloadEmpty') && !(vm.open > 0)));
      vis(parts.magShell, ex || (st.mag > 0 && !(racking && st.feed && st.mag < 2 && t > 0.12))); vis(parts.follower, ex || st.mag < 1); vis(parts.magSpring, ex);
      const s = vm.mode === 'safe' ? 0 : 1; st.safe += (s - st.safe) * (dt < 1e-3 ? 1 : 1 - Math.exp(-40 * dt)); parts.selector.position.x -= 0.0028 * st.safe; // cross-bolt: pushed left = fire, red ring shows
    },
  };
}
