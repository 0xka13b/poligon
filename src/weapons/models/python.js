// Colt Python .357 Magnum, 6 in target or 2.5 in snub.
import * as THREE from 'three';
import { D, mz, rodTip } from '../parts/python-dims.js';
import * as F from '../parts/python-frame.js';
import * as C from '../parts/python-cylinder.js';
import { grips } from '../parts/python-grips.js';
import { wrapMark, polishUV } from '../parts/python-geo.js';
import { makeClips, LOAD_POSE } from '../parts/python-clips.js';
const m = (v) => v / 1000, DEG = Math.PI / 180, clamp = (x) => Math.max(0, Math.min(1, x));

export default function build({ M, kit: K, opts }) {
  const root = new THREE.Group(), parts = {}, snub = opts.barrel === 'snub', blue = opts.finish !== 'grey', S = blue ? M.blued : M.stainless, lock = blue ? M.blued : M.bolt, Z = mz(snub), P = {};
  // factory polish: these guns were buffed, not brushed. The materials belong to this gun alone
  const buff = (mat, r, nrm, rough, tone) => { const u = mat.userData.u?.uSurf.value; mat.roughness = r; if (u) { u.set(u.x, nrm, rough, tone); mat.userData.u.uFilm.value.y *= 0.4; mat.userData.u.uCoat.value.w *= 0.65; } }; M.stainless.anisotropy = 0.3; buff(M.stainless, 0.25, 0.04, 0.03, 0.03); buff(M.bolt, 0.29, 0.09, 0.05, 0.05); buff(M.blued, 0.17, 0.045, 0.05, 0.07); if (blue) M.blued.color.set('#3b404f');
  /** nested parts keep gun-space authoring: the parent pivot is taken out after the build */
  const part = (n, pivot = [0, 0, 0]) => (P[n] = new K.Part(n, { pivot })), done = (n, parent) => { const g = P[n].build(parent ? P[parent].group : root); if (parent) g.position.sub(new THREE.Vector3(...P[parent].pivot)); return (parts[n] = g); };

  const body = part('body'); body.add(F.frame(), S).add(F.recoilPlate(), M.bolt).add(F.frameSeams(), M.bore).add(F.frameScrews(), S);
  body.mesh(K.marking('N 41877', { h: 0.0021, color: blue ? '#b9b6ae' : '#2b2a28', opacity: 0.6 }), { p: [m(8.13), m(-37.6), m(-9)], r: [0, 90, 0] }); done('body');

  const brl = part('barrel'), B = F.barrel(snub), ink = blue ? '#c4c1b8' : '#262523', fs = F.frontSight(snub); brl.add(B.body, S).add(B.bore.groove, M.bore).add(B.bore.land, M.steel).add(fs.blade, M.blued).add(fs.insert, M.paintRed);
  const mark = (t, h, deg, z, r = D.barR + 0.02) => brl.mesh(wrapMark(K.marking(t, { h, color: ink, opacity: 0.72, font: '700 60px "Sofia Sans Condensed", "Arial Narrow", sans-serif' }), r, deg, z));
  const zc = snub ? Z + 27 : Z + 72; mark('PYTHON 357', 0.0033, 171, zc); mark('\u2605 .357 MAGNUM CTG. \u2605', 0.0023, 194, zc); mark(snub ? 'HARTFORD, CONN. U.S.A.' : "COLT'S PT. F.A. MFG. CO. HARTFORD, CONN. U.S.A.", 0.0023, 0, zc); done('barrel');

  const rs = part('rearSight'), R = F.rearSight(); rs.add(R.body, M.blued).add(R.outline, M.paintWhite); done('rearSight');
  const mt = part('mount'); mt.add(F.mount(), M.alu); done('mount'); parts.mount.visible = false;
  part('latch', [m(-10), m(-17), m(31)]).add(F.latch(), S); done('latch');
  part('trigger', [0, m(D.trigger[1]), m(D.trigger[0])]).add(F.trigger(), lock); done('trigger');
  part('hammer', [0, m(D.hammer[1]), m(D.hammer[0])]).add(F.hammer(), lock); done('hammer');
  const G = grips(opts.grip === 'rubber' ? 'rubber' : 'walnut'), gm = opts.grip === 'rubber' ? M.rubber : M.wood;
  part('grips').add(G.wood, gm).add(G.check, gm).add(G.metal, S).add(G.medal, blue ? M.brass : M.chrome).add(G.dark, M.bore); done('grips');

  const axis = [0, m(D.axisY), m(-15.4)];
  part('crane', [m(D.hinge[0]), m(D.hinge[1]), m(-41)]).add(F.crane(), S); done('crane');
  part('cylinder', axis).add(C.cylinder(), S); done('cylinder', 'crane');
  const E = C.ejector(snub); part('ejectorRod', axis).add(E.star, M.bolt).add(E.rod, S); done('ejectorRod', 'cylinder');
  part('cases', axis); const rounds = C.roundSet(M, true, axis); P.cases.group.add(rounds.group); done('cases', 'cylinder');
  part('fresh', axis); P.fresh.group.add(C.roundSet(M, false, axis).group); done('fresh', 'crane');
  const L = C.loader(); part('loader', axis).add(L.body, M.polymer); done('loader', 'crane'); part('knob', axis).add(L.knob, M.alu); done('knob', 'loader');
  for (const n of ['body', 'crane', 'hammer', 'trigger', 'latch']) polishUV(parts[n], [S, M.bolt], 'forged'); polishUV(parts.barrel, [S], 'long'); polishUV(parts.cylinder, [S], 'turned');
  const hide = () => { parts.fresh.visible = parts.loader.visible = false; }; hide();

  const a = (n, p, r, u, pt) => K.anchor(root, n, p.map(m), r, u, pt), grip = { pose: 'pistolGrip', radius: 0.0200 };
  /** hand frame from directions seen with the cylinder open: up = thumb side, palm = outward normal of the palm */
  const hold = (name, p, up, palm, ud, pt, open = true) => { const o = a(name, p, [0, 0, 0], ud, pt), y = new THREE.Vector3(...up).normalize(), z = new THREE.Vector3(...palm); z.addScaledVector(y, -z.dot(y)).normalize(); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); if (open) o.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -D.swing * DEG)); return o; };
  /** the hand that brings the speedloader, authored in the VIEW at the loading pose: fingers half way between the arm and the loader axis, pads square across the knob */
  const loaderHold = (p) => {
    const V3 = (...q) => new THREE.Vector3(...q), Rg = new THREE.Quaternion().setFromEuler(new THREE.Euler(LOAD_POSE[0] * DEG, LOAD_POSE[1] * DEG, LOAD_POSE[2] * DEG, 'YXZ')), L = V3(0, 0, -1).applyQuaternion(Rg), N = V3(-0.42, 0.50, -0.76).normalize(), B = L.clone().cross(N).normalize(), F = L.clone().applyAxisAngle(B, Math.min(L.angleTo(N), 0.80)), o = a('gripLoader', p, [0, 0, 0], { pose: 'pinch', radius: 0.0126, hand: 'R' }, P.knob);
    o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(B, B.clone().cross(F), F.clone().negate())).premultiply(Rg.invert()).premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -D.swing * DEG)); o.position.add(V3(0, 0, 0.013).applyQuaternion(o.quaternion)); return o;
  };
  const gripAt = [0, -65, 41], rake = [-31, 0, 0];
  const anchors = {
    muzzle: a('muzzle', [0, 0, Z + 0.4], [0, 0, 0], { boreR: m(D.bore), threadR: 0.0079 }), optic: a('optic', [0, F.mountTop, -9]), sight: a('sight', [0, D.sightY, 17 + 335]),
    underbarrel: a('underbarrel', [0, D.lugY - D.lugR, (Z - 46) / 2], [0, 0, 180]), tactical: a('tactical', [D.barR, 0, (Z - 46) / 2], [0, 0, -90]), ejection: a('ejection', [-20, D.axisY, 8], [0, 180, 0]),
    gripR: a('gripR', gripAt, rake, grip), gripL: a('gripL', gripAt, rake, { pose: 'support', radius: 0.022 }),
    gripCyl: hold('gripCyl', [0, D.axisY, -17], [0, 0.1, -1], [-0.7, -0.75, 0], { pose: 'mag', radius: 0.0197 }, P.crane), gripCrane: hold('gripCrane', [0, D.axisY, -43], [0, 0.1, -1], [-0.75, -0.7, 0], { pose: 'mag', radius: 0.0225 }, P.crane),
    gripPalm: hold('gripPalm', [0, D.axisY, -17], [0, 1, 0.35], [-1, -0.2, 0.15], { pose: 'flat', radius: 0.0215 }, P.crane, false),
    gripPush: hold('gripPush', [0, -15, -17], [0, 0.25, -1], [-0.45, -1, 0], { pose: 'mag', radius: 0.021 }, null, false), gripLoader: loaderHold([0, D.axisY, 27]),
  };

  /* ---------- lockwork: the trigger carries the hammer and the hand turns the cylinder ---------- */
  let idx = 0, cock = 0, done1 = false, dry = false, spentPull = false, count = -1, max = 6; const live = [2, 2, 2, 2, 2, 2], mod = (n) => ((n % 6) + 6) % 6;
  const commit = () => { if (!done1) { done1 = true; idx++; } };
  function setAmmo(mag, size = 6) {
    max = size; mag = Math.max(0, Math.min(6, mag)); if (mag === count) return; const refill = count >= 0 && mag > count, shot = count >= 0 && mag < count; if (shot) { commit(); spentPull = true; }
    for (let k = 1; k <= 6; k++) { const j = mod(idx + k); live[j] = k <= mag ? 2 : refill ? 0 : live[j] || count < 0 ? 1 : 0; } count = mag; rounds.show(live);
  }
  function update(dt, vm) {
    const clip = vm.player?.clip, tp = vm.triggerPull, opened = !!clip?.parts?.crane; if (!clip?.parts?.loader?.v) hide(); parts.mount.visible = optic; if (optic) parts.rearSight.visible = false;
    if (tp < 0.2) spentPull = false;
    if (opened) { cock = Math.max(0, cock - dt / 0.12); dry = false; }
    else if (!vm.hammerDown) cock = tp > 0.02 && cock < 0.999 ? Math.max(cock, clamp(tp / 0.88)) : Math.min(1, cock + dt / 0.16); // no trigger: the thumb cocks it
    else { if (tp > 0.3 && !spentPull && !dry && cock === 0) dry = true; if (dry) { cock = Math.min(1, cock + dt / 0.045); if (cock >= 1) dry = false; } else if (cock > 0) { if (cock > 0.6) commit(); spentPull = true; cock = Math.max(0, cock - dt / 0.011); } }
    if (cock === 0) done1 = false; const f = done1 ? 0 : clamp(cock / 0.84), turn = idx + f * f * (3 - 2 * f);
    parts.cylinder.rotateZ(-turn * 60 * DEG); parts.hammer.rotateX(41 * cock * DEG); if (cock > 0 && tp < 0.5) parts.trigger.rotateX(-7 * cock * (1 - 2 * tp) * DEG);
  }
  let optic = false; const onOptic = (on) => { optic = on; bareMuzzle(); };
  /** the crown is part of the barrel: a thread cap for the 'none' muzzle has no place here */
  function bareMuzzle() { for (const o of anchors.muzzle.children) o.traverse((c) => { if (c.isMesh) c.visible = false; if (c.name === '@tip') c.position.set(0, 0, 0); }); }

  return { root, parts, anchors, setAmmo, update, onOptic, clips: makeClips(),
    motion: { trigger: { r: [-19, 0, 0] }, hammer: { manual: true }, latch: { manual: true } },
    explode: { barrel: [0, 0, -0.07], crane: [-0.075, -0.012, -0.012], cylinder: [0, 0, 0.036], ejectorRod: [0, 0, 0.062], cases: [0, 0, 0.045], hammer: [0, 0.045, 0.030], trigger: [0, -0.052, -0.004], grips: [0, -0.022, 0.060], rearSight: [0, 0.028, 0], mount: [0, 0.028, 0], latch: [-0.040, 0.004, 0.02] } };
}
