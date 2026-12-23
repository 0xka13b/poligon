/** The gun on the bench: building, orbit camera, exploded view, slow-motion cycle with an X-ray, swap animations, projected leader lines. */
import * as THREE from 'three';
import * as K from '../weapons/kit.js';
import { assembleWeapon } from '../weapons/assemble.js';
import { sample, stepped } from '../weapons/clip.js';
import { DEG, clamp, damp, smooth } from '../core/math.js';
import { createStudio, buildRounds } from './gunsmith-studio.js';
/** shown in the field-strip view, most telling first */
const PART_NAMES = { barrel: 'Ствол', bolt: 'Затвор', slide: 'Затвор-кожух', cylinder: 'Барабан', upper: 'Верхний ресивер', lower: 'Нижний ресивер', body: 'Ствольная коробка', magazine: 'Магазин', stock: 'Приклад', handguard: 'Цевьё', forend: 'Цевьё', recoilSpring: 'Возвратная пружина', bufferSpring: 'Буферная пружина', guideRod: 'Направляющая', hammer: 'Курок', trigger: 'Спуск', gasTube: 'Газовая трубка', boltHead: 'Личинка затвора', dustCover: 'Крышка', chargingHandle: 'Рукоять взведения', striker: 'Ударник', grip: 'Рукоять', grips: 'Щёчки', gripPanelR: 'Щёчка', housing: 'Корпус пружины', bushing: 'Втулка ствола', lockBlock: 'Запирающий блок', mech: 'УСМ', triggerBox: 'УСМ', crane: 'Кран барабана', ejectorRod: 'Экстрактор', cases: 'Гильзы', carrier: 'Подаватель', slideBlock: 'Затворная рама', magSpring: 'Пружина магазина', feedCover: 'Крышка лотка', feedTray: 'Лоток', belt: 'Лента', buffer: 'Буфер', cheek: 'Щека', selector: 'Переводчик', slideStop: 'Задержка', boltCatch: 'Задержка', rearSight: 'Целик', frontSight: 'Мушка', round: 'Патрон', extractor: 'Выбрасыватель', pad: 'Затыльник' };
const SHELL = new Set(['body', 'upper', 'lower', 'dustCover', 'handguard', 'grip', 'grips', 'stock', 'slide', 'gripPanelL', 'gripPanelR', 'housing', 'feedCover', 'butt', 'cheek', 'magazine', 'coverPlate', 'gripSafety', 'gasTube']);
/** where the camera goes for a slot: yaw (0 = ejection-port side, + = towards the butt), pitch, share of the full-gun distance */
const VIEW = { optic: [32, 16, 0.5], muzzle: [-36, 8, 0.46], barrel: [-24, 12, 0.7], slide: [14, 20, 0.62], handguard: [-22, 9, 0.6], underbarrel: [-30, -4, 0.5], tactical: [-28, 14, 0.46], grip: [18, 2, 0.5], stock: [34, 12, 0.62], magazine: [10, 1, 0.6], ammo: [-16, 17, 0.42] };
const HOME = [-15, 9], v = [0, 0, 0], e = new THREE.Euler(), q = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), box = new THREE.Box3(), b1 = new THREE.Box3();
const GAS = [['Спуск', 0], ['Удар', 0.9], ['Откат', 1.15], ['Выброс', 1.9], ['Досылание', 2.35], ['Сброс спуска', 3.6]], OPEN = [['Спуск', 0], ['Накат', 0.9], ['Выстрел', 1.85], ['Выброс', 2.4], ['На шептале', 3.35]], WHEEL = [['Самовзвод', 0], ['Поворот барабана', 0.8], ['Удар', 1.9], ['Сброс спуска', 2.5]];
const HAND = { boltUp: 'Отпирание', boltBack: 'Откат', pumpBack: 'Откат', eject: 'Выброс', boltForward: 'Досылание', pumpForward: 'Досылание', boltDown: 'Запирание' };

/** cool edge-lit glass that stands in for the outer shell */
function ghostMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec3 n, p; void main(){ vec4 m = modelViewMatrix * vec4(position,1.0); p = m.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec3 n, p; uniform float k; void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(p))); vec3 c = mix(vec3(0.045,0.05,0.052), vec3(0.62,0.67,0.68), pow(f, 2.6)); gl_FragColor = vec4(c, mix(0.92, mix(0.045, 0.42, pow(f, 2.2)), k)); }' });
}

export function createStage(ctx, on) {
  const S = createStudio(ctx.renderer), cam = S.camera, gun = new THREE.Group(), ghost = ghostMaterial(), warm = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); S.scene.add(gun);
  const vm = { player: { clip: null, name: '', t: 0 }, cyc: null, lock: 0, lockTarget: 0, open: 0, dist: 0, triggerPull: 0, hammerDown: false, mode: 'semi', bipodDeployed: 0 };
  const rect = { x: 0, y: 0, w: 1, h: 1, W: 1, H: 1 };
  const cur = { yaw: -48, pitch: 24, dist: 3, off: new THREE.Vector3(), at: new THREE.Vector3() }, goal = { yaw: HOME[0], pitch: HOME[1], zoom: 1, at: new THREE.Vector3(), pan: new THREE.Vector3() };
  let model = null, token = 0, mode = 'built', focus = null, frame = 1, idle = 0, vy = 0, vp = 0, benchY = -0.3, benchTo = -0.3, exploded = 0, xray = 0, xrayOn = true, ghosted = false, shell = [], t = 0, pop = null, dirty = 2, labels = [], casing = null, casingT = -1, casingCal = '', hv = 1, phases = [], phase = -1, loop = 4.4, delays = {}, roundsKey = '', sounded = 0, bounds = { built: new THREE.Box3(), strip: new THREE.Box3() };

  function measure() {
    vm.dist = 0; pose(0); gun.updateMatrixWorld(true); const visible = (o) => { for (let p = o; p && p !== gun; p = p.parent) if (!p.visible) return false; return true; };
    const all = (root, out) => { out.makeEmpty(); root.traverse((o) => { if (o.isMesh && o.geometry.attributes.position && visible(o)) out.union(b1.setFromObject(o)); }); return out; };
    all(model.root, bounds.built); bounds.strip.copy(bounds.built); vm.dist = 1; pose(0); gun.updateMatrixWorld(true); all(model.root, bounds.strip);
    // leader points of the field strip: centre of what each part really shows
    labels = []; for (const [k, name] of Object.entries(PART_NAMES)) { const g = model.parts[k]; if (!g || !g.visible || !(model.explode?.[k] || k === 'body' || k === 'lower')) continue; box.makeEmpty(); for (const o of g.children) if (o.isMesh && visible(o)) box.union(b1.setFromObject(o)); if (box.isEmpty() || box.getSize(A).length() < 0.02) continue; const o = new THREE.Object3D(); box.getCenter(o.position); g.worldToLocal(o.position); g.add(o); labels.push({ id: k, name: k === 'body' && model.spec.sidearm ? 'Рамка' : name, o }); }
    vm.dist = 0;
  }
  const anchorOf = (slot) => {
    const a = model.anchors, P = model.parts, mid = (k) => labels.find((l) => l.id === k)?.o;
    return { optic: model.optic ? a.optic : mid('rearSight') ?? a.optic, muzzle: model.muzzleDevice?.root ? model.muzzleTip : a.muzzle, barrel: mid('barrel') ?? a.muzzle, slide: mid('slide'), handguard: mid('handguard') ?? mid('forend') ?? a.gripL, underbarrel: a.underbarrel, tactical: a.tactical, grip: mid('grip') ?? mid('grips') ?? mid('gripPanelR') ?? a.gripR, stock: mid('stock') ?? P.stock, magazine: mid('magazine') ?? mid('cylinder') ?? P.magazine, ammo: S.rounds }[slot] ?? a.ejection;
  };

  async function build(id, loadout, slot = null) {
    const my = ++token, fresh = model?.id !== id; let next; const t0 = performance.now();
    try { next = await assembleWeapon(id, loadout); } catch (err) { console.error(`[gunsmith] ${id}`, err); return false; }
    const drop = (m) => { m.dispose(); for (const x of Object.values(m.M)) x.dispose?.(); m.root.traverse((o) => { if (o.isMesh && o.userData.decal) { o.material.map?.dispose(); o.material.dispose(); } }); };
    if (my !== token) { drop(next); return false; }
    next.setAmmo?.(next.stats.magSize, next.stats.magSize, 1);
    // warm the shaders against this scene's lights before the swap, so the first frame with a new gun does not hitch
    gun.add(next.root); next.root.visible = false; const r = ctx.renderer, rt = r.getRenderTarget(); let ready = null; next.root.visible = true; r.setRenderTarget(warm); try { ready = fresh && !ctx.test ? r.compileAsync(next.root, cam, S.scene) : null; } finally { r.setRenderTarget(rt); } next.root.visible = false;
    if (ready) await Promise.race([ready, new Promise((ok) => setTimeout(ok, 2500))]); if (my !== token) { drop(next); return false; }
    const old = model; model = next; next.root.visible = true; if (old) drop(old); stage.model = model; ghosted = false; vm.cyc = null; vm.player.clip = null; vm.player.name = ''; vm.triggerPull = 0; vm.hammerDown = false; vm.mode = model.stats.modes.at(-1); t = 0; phase = -1; casingT = -1;
    shell = []; for (const k in model.parts) if (SHELL.has(k)) model.parts[k].traverse((o) => { if (o.isMesh) shell.push([o, o.material]); });
    const ex = model.explode ?? {}, len = Object.values(ex).map((p) => Math.hypot(...p)), far = Math.max(0.01, ...len); delays = {}; for (const k in ex) delays[k] = 0.4 * (1 - Math.hypot(...ex[k]) / far);
    measure(); const cal = model.stats.caliber, rk = cal + model.stats.ammoId; if (rk !== roundsKey) { roundsKey = rk; S.setRounds(buildRounds(cal, model.stats.ammoId, S.M)); if (casingCal !== cal) { casingCal = cal; if (casing) { S.scene.remove(casing); casing.children.forEach((m) => m.geometry.dispose()); } casing = new THREE.Group(); const g = K.cartridge(cal, { fired: true }); for (const n of ['case', 'hull', 'primer']) if (g[n]) { const m = new THREE.Mesh(g[n], n === 'hull' ? S.M.hull : cal === '545' && n === 'case' ? S.M.steelCase : S.M.brass); m.castShadow = true; m.layers.set(1); casing.add(m); } g.bullet?.dispose(); casing.visible = false; S.scene.add(casing); } }
    if (slot) startPop(slot); if (fresh) { focus = null; Object.assign(goal, { yaw: HOME[0], pitch: HOME[1], zoom: 1 }); goal.pan.set(0, 0, 0); if (old) { cur.yaw = goal.yaw - 26; } } setMode(mode, true); fit(); if (!old) { cur.dist = frame * 1.35; benchY = benchTo; } dirty = 2; stage.buildMs = Math.round(performance.now() - t0); on.built?.(model, fresh); return true;
  }

  /* ---------- swap animation: the new piece travels its own mounting path and seats ---------- */
  const PATH = { optic: [0, 0.055, 0], underbarrel: [0, 0.05, 0], tactical: [0, 0.05, 0], muzzle: [0, 0, -0.075], barrel: [0, 0, -0.14], handguard: [0, 0, -0.12], stock: [0, 0, 0.13], magazine: [0, -0.13, 0.012], grip: [0, -0.07, 0.02], slide: [0, 0.004, -0.11] };
  function startPop(slot) { const p = PATH[slot]; if (!p) return; const o = { optic: model.optic?.root, underbarrel: model.under?.root, tactical: model.tactical?.root, muzzle: model.muzzleDevice?.root }[slot]; const parts = { handguard: ['handguard', 'forend'], grip: ['grip', 'grips', 'gripPanelL', 'gripPanelR'], barrel: ['barrel', 'gasTube', 'frontSight'], magazine: ['magazine', 'belt', 'cylinder', 'cases'], slide: ['slide', 'barrel', 'extractor'], stock: ['stock', 'pad', 'cheek', 'butt'] }[slot]; pop = { slot, p, o: o ?? null, parts: o ? [] : (parts ?? [slot]).filter((k) => model.parts[k]), t: 0, seated: false, p0: o?.position.clone(), q0: o?.quaternion.clone() }; }
  function runPop(dt) {
    if (!pop) return; pop.t += dt; const D = 0.46, x = clamp(pop.t / D), k = x < 0.72 ? 1 - smooth(x / 0.72) : -0.035 * Math.sin((x - 0.72) / 0.28 * Math.PI); if (x >= 0.7 && !pop.seated) { pop.seated = true; on.sound?.(pop.slot === 'magazine' ? 'mag' : 'seat'); }
    if (pop.o) { pop.o.position.copy(pop.p0); pop.o.position.addScaledVector(A.set(...pop.p), k); pop.o.quaternion.copy(pop.q0); if (pop.slot === 'muzzle') pop.o.quaternion.multiply(q.setFromAxisAngle(A.set(0, 0, 1), Math.max(0, k) * 9)); }
    pop.k = k; dirty = Math.max(dirty, 1); if (x >= 1) { if (pop.o) { pop.o.position.copy(pop.p0); pop.o.quaternion.copy(pop.q0); } pop = null; dirty = 2; }
  }

  /* ---------- action cycle ---------- */
  function phasesOf() {
    const w = model.spec, c = model.clips?.cycle; if (c && (w.action === 'bolt' || w.action === 'pump')) { const L = [['Спуск', 0]]; for (const [et, n] of [...(c.events ?? [])].sort((a, b) => a[0] - b[0])) if (HAND[n] && L.at(-1)[0] !== HAND[n]) L.push([HAND[n], 1.15 + et * 3.4]); loop = 1.5 + c.duration * 3.4 + 0.5; return L; }
    if (w.action === 'revolver') { loop = 3.6; return WHEEL; } loop = 4.4; return model.openBolt ? OPEN : GAS;
  }
  function cycle(dt) {
    const w = model.spec, c = model.clips?.cycle, prev = t; t += dt; if (t >= loop) { t -= loop; sounded = 0; vm.cyc = null; vm.player.clip = null; vm.player.name = ''; model.setAmmo?.(model.stats.magSize, model.stats.magSize, 1); vm.hammerDown = false; }
    const pull = (up, hold, off) => clamp(smooth(t / up) - smooth((t - hold) / off)), P = vm.player; let hit = 0, seat = 0;
    if (w.action === 'revolver') { vm.triggerPull = pull(1.85, 2.5, 0.8); vm.hammerDown = t < 0.06 || t > 1.9; hit = 1.9; }
    else if (c && (w.action === 'bolt' || w.action === 'pump')) { vm.triggerPull = pull(0.9, 1.2, 0.3); vm.hammerDown = t > 0.9 && t < 1.6; hit = 0.92; const k = (t - 1.15) / 3.4; if (k >= 0 && k < c.duration) { P.clip = c; P.name = 'cycle'; P.t = k; } else { P.clip = null; P.name = ''; } const last = phases.at(-1); seat = last[1]; }
    else if (model.openBolt) { vm.triggerPull = pull(0.9, 3.4, 0.5); vm.cyc = t > 0.9 && t < 3.35 ? { t: (t - 0.9) / 2.45, dur: 1, last: false } : null; hit = 1.86; seat = 3.35; }
    else { vm.triggerPull = pull(0.9, 3.6, 0.45); if (t > 0.92 && t < 3.55) vm.hammerDown = true; if (t > 3.55) vm.hammerDown = false; vm.cyc = t > 1.15 && t < 3.55 ? { t: (t - 1.15) / 2.4, dur: 1, last: false } : null; hit = 0.93; seat = 3.5; }
    if (!(sounded & 1) && prev < hit && t >= hit) { sounded |= 1; on.sound?.('hammer'); } if (seat && !(sounded & 2) && prev < seat && t >= seat) { sounded |= 2; on.sound?.('seat', 0.7); }
    let i = 0; while (i < phases.length - 1 && t >= phases[i + 1][1]) i++; if (i !== phase) { phase = i; on.phase?.(i); } const from = phases[i][1], till = phases[i + 1]?.[1] ?? loop; on.time?.((i + clamp((t - from) / (till - from))) / phases.length);
    // the case leaves in the same slowed time
    if (casing && w.action !== 'revolver' && !(c && (w.action === 'bolt' || w.action === 'pump'))) { const at = model.openBolt ? 2.3 : 2.05; if (prev < at && t >= at) casingT = 0; }
  }
  function moveCasing(dt) {
    if (casingT < 0) { if (casing) casing.visible = false; return; } casingT += dt; const real = casingT * 0.030, o = model.anchors.ejection; if (casingT > 2.0 || mode !== 'cycle') { casingT = -1; return; }
    o.updateWorldMatrix(true, false); o.matrixWorld.decompose(A, q, B); C.set(3.6, 1.0, 0.8).applyQuaternion(q); casing.position.copy(A).addScaledVector(C, real); casing.position.y -= 4.9 * real * real; casing.rotation.set(real * 34, real * 58, 0); casing.visible = true; const s = casingT > 1.6 ? 1 - (casingT - 1.6) / 0.4 : 1; casing.scale.setScalar(Math.max(0.001, s));
  }

  /* ---------- parts: the same rules as viewmodel.update ---------- */
  function pose(dt) {
    const M = model, c = vm.player.clip, tt = vm.player.t; let open = 0; if (vm.cyc) { const k = vm.cyc.t; open = k < 0.4 ? Math.sin(k / 0.4 * Math.PI / 2) : 1 - ((k - 0.4) / 0.6) ** 1.6; } vm.open = open; if (M.openBolt) open = vm.cyc ? 1 - open : 1;
    const h = vm.hammerDown && open < 0.1 ? 0 : 1; hv = dt ? damp(hv, h, h ? 14 : 34, dt) : h;
    for (const k in M.parts) {
      const g = M.parts[k], r = M.rest[k], mo = M.motion?.[k]; g.position.copy(r.p); g.quaternion.copy(r.q);
      if (mo) { let a = mo.drive === 'trigger' || k === 'trigger' ? vm.triggerPull : k === 'hammer' ? hv : k === 'selector' ? 0 : mo.manual ? 0 : open; if (mo.from != null) a = clamp((a - mo.from) / ((mo.to ?? 1) - mo.from));
        if (k === 'selector') g.quaternion.multiply(q.setFromAxisAngle(A.set(...(mo.axis ?? [1, 0, 0])), (mo.modes?.[vm.mode] ?? 0) * DEG)); else { if (mo.p) g.position.addScaledVector(A.set(...mo.p), a); if (mo.r) g.quaternion.multiply(q.setFromEuler(e.set(mo.r[0] * DEG * a, mo.r[1] * DEG * a, mo.r[2] * DEG * a, 'XYZ'))); } }
      const tr = c?.parts?.[k]; if (tr) { sample(tr.p, tt, v); g.position.x += v[0]; g.position.y += v[1]; g.position.z += v[2]; sample(tr.r, tt, v); g.quaternion.premultiply(q.setFromEuler(e.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ'))); }
      g.visible = !!stepped(tr?.v, tt, 1); const ex = M.explode?.[k]; if (vm.dist && ex) { const d = delays[k] ?? 0, f = vm.dist >= 1 ? 1 : smooth(clamp((vm.dist - d) / (1 - 0.4))); g.position.addScaledVector(A.set(...ex), f); }
      if (pop && !pop.o && pop.parts.includes(k)) g.position.addScaledVector(A.set(...pop.p), pop.k ?? 1);
    }
    M.update?.(M.spec.action === 'revolver' && mode === 'cycle' ? dt * 0.09 : dt, vm); M.optic?.update?.(dt, vm); M.tactical?.update?.(dt, vm); M.under?.update?.(dt, vm);
  }
  function setGhost(b) { if (b === ghosted) return; ghosted = b; for (const [o, m] of shell) { o.material = b ? ghost : m; o.castShadow = !b; o.renderOrder = b ? 3 : 0; if (o.userData.decal) o.layers.set(b ? 31 : 1); } dirty = 2; }

  /* ---------- camera ---------- */
  function fit() {
    if (!model) return; const b = mode === 'strip' ? bounds.strip : bounds.built, s = b.getSize(A), T = Math.tan(cam.fov * DEG / 2), a = rect.w / rect.H, h = rect.h / rect.H; b.getCenter(C); goal.at.copy(C); goal.at.x = 0;
    frame = Math.max((s.z + 0.02) / (2 * T * a * 0.86), (s.y + 0.03) / (2 * T * h * (mode === 'strip' ? 0.80 : 0.66))) + s.x * 0.5; benchTo = Math.min(bounds.built.min.y - 0.075, mode === 'strip' ? b.min.y - 0.05 : 0);
  }
  function setMode(m, force) { if (m === mode && !force) return; mode = m; if (m === 'cycle') { phases = phasesOf(); phase = -1; t = 0; sounded = 0; on.phases?.(phases, model.spec); } else { vm.cyc = null; vm.player.clip = null; vm.player.name = ''; vm.triggerPull = 0; vm.hammerDown = false; } if (!force) { focus = null; goal.zoom = 1; goal.pan.set(0, 0, 0); if (m === 'strip') { goal.yaw = -20; goal.pitch = 10; } else if (m === 'cycle') { goal.yaw = -8; goal.pitch = 10; goal.zoom = model.spec.sidearm ? 0.86 : 0.7; } else { goal.yaw = HOME[0]; goal.pitch = HOME[1]; } } fit(); dirty = 2; }
  function look(slot) {
    idle = 0; focus = slot; vy = vp = 0; goal.pan.set(0, 0, 0); if (!slot || !model) { goal.zoom = 1; if (mode !== 'cycle') { goal.yaw = HOME[0]; goal.pitch = HOME[1]; } return; }
    const w = VIEW[slot] ?? [HOME[0], HOME[1], 0.8]; goal.yaw = w[0]; goal.pitch = w[1]; goal.zoom = Math.min(1, w[2] * clamp(0.88 / (bounds.built.max.z - bounds.built.min.z), 1, 1.45)); // short guns keep more of themselves in view
    if (slot === 'tactical') { model.anchors.tactical?.getWorldDirection(A); A.set(0, 1, 0).applyQuaternion(model.anchors.tactical?.getWorldQuaternion(q) ?? q.identity()); if (A.x < -0.5) goal.yaw = 180 - w[0]; }
    cur.yaw = ((cur.yaw - goal.yaw + 540) % 360) - 180 + goal.yaw;
  }
  function camera(dt) {
    idle += dt; if (Math.abs(vy) + Math.abs(vp) > 0.01) { goal.yaw += vy * dt; goal.pitch += vp * dt; vy *= Math.exp(-4.2 * dt); vp *= Math.exp(-4.2 * dt); }
    if (idle > 9 && !focus && mode !== 'cycle' && !stage.still) goal.yaw += 5 * dt * smooth((idle - 9) / 3); goal.pitch = clamp(goal.pitch, -62, 84);
    const k = stage.dragging ? 26 : 5.2; cur.yaw = damp(cur.yaw, goal.yaw, k, dt); cur.pitch = damp(cur.pitch, goal.pitch, k, dt);
    if (focus && model) { const o = anchorOf(focus); (o ?? model.root).getWorldPosition(A); if (focus === 'ammo') { A.y += 0.02; A.z += 0.03; } else { A.x *= 0.4; A.lerp(goal.at, 0.12); } } else A.copy(goal.at); A.add(goal.pan); cur.at.lerp(A, 1 - Math.exp(-5.2 * dt));
    let want = frame * goal.zoom; if (focus === 'ammo') want = 0.62 * goal.zoom / VIEW.ammo[2]; cur.dist = damp(cur.dist, want, 5.2, dt);
    const T = Math.tan(cam.fov * DEG / 2), ox = ((rect.x + rect.w / 2) / rect.W * 2 - 1) * T * cam.aspect * cur.dist, oy = (1 - (rect.y + rect.h / 2) / rect.H * 2) * T * cur.dist, y = cur.yaw * DEG, p = cur.pitch * DEG;
    A.set(Math.cos(y) * Math.cos(p), Math.sin(p), Math.sin(y) * Math.cos(p)); cam.position.copy(cur.at).addScaledVector(A, cur.dist); cam.lookAt(cur.at); cam.updateMatrix(); B.setFromMatrixColumn(cam.matrix, 0); C.setFromMatrixColumn(cam.matrix, 1); cam.position.addScaledVector(B, -ox).addScaledVector(C, -oy); cam.updateMatrixWorld();
    // looking from below: the bench sinks out of the way instead of hiding the gun
    const to = Math.min(benchTo, cam.position.y - 0.12), was = benchY; benchY = damp(benchY, to, 9, dt); if (Math.abs(was - benchY) > 1e-4) dirty = Math.max(dirty, 1); S.bench.position.y = benchY; S.haze(cur.dist);
  }

  const stage = {
    S, vm, build, look, setMode, model: null, dragging: false, still: false, buildMs: 0, get mode() { return mode; }, get focus() { return focus; }, get parts() { return labels; }, anchorOf, bounds, goal, cur,
    set xray(b) { xrayOn = b; }, get xray() { return xrayOn; }, get frame() { return frame; },
    resize(r) { Object.assign(rect, r); cam.aspect = rect.W / rect.H; cam.updateProjectionMatrix(); fit(); },
    drag(dx, dy, dt) { idle = 0; const k = 0.28; goal.yaw += dx * k; goal.pitch += dy * k; vy = damp(vy, dx * k / Math.max(dt, 0.004), 18, 0.016); vp = damp(vp, dy * k / Math.max(dt, 0.004), 18, 0.016); vy = clamp(vy, -170, 170); vp = clamp(vp, -110, 110); },
    rest() { vy = vp = 0; }, pan(dx, dy) { idle = 0; const s = 2 * Math.tan(cam.fov * DEG / 2) * cur.dist / rect.H; B.setFromMatrixColumn(cam.matrix, 0); C.setFromMatrixColumn(cam.matrix, 1); goal.pan.addScaledVector(B, -dx * s).addScaledVector(C, dy * s).clampLength(0, 0.6); },
    zoom(d) { idle = 0; goal.zoom = clamp(goal.zoom * Math.exp(d), 0.22, 1.5); }, wake() { idle = 0; },
    setWear(w) { if (!model) return; for (const m of Object.values(model.M)) { const u = m.userData?.u; if (u?.uWear) u.uWear.value = w; } },
    /** jump to the goal, for pictures */
    settle() { for (let i = 0; i < 240; i++) stage.update(1 / 60); },
    /** world position of an object -> CSS px. false when behind the camera */
    project(o, out) { o.getWorldPosition(A); A.project(cam); out.x = (A.x * 0.5 + 0.5) * rect.W; out.y = (0.5 - A.y * 0.5) * rect.H; return A.z < 1; },
    update(dt) {
      if (!model) { camera(dt); return; }
      const to = mode === 'strip' ? 1 : 0, was = exploded; exploded = to > exploded ? Math.min(1, exploded + dt / 1.15) : Math.max(0, exploded - dt / 0.8); if (was !== exploded) dirty = 2; vm.dist = exploded; if (mode === 'cycle') cycle(dt * (exploded > 0 ? 0 : 1));
      const gx = mode === 'cycle' && xrayOn ? 1 : 0; xray = gx ? Math.min(1, xray + dt / 0.45) : Math.max(0, xray - dt / 0.3); setGhost(xray > 0); ghost.uniforms.k.value = smooth(xray);
      runPop(dt); pose(dt); moveCasing(dt); camera(dt); S.scene.updateMatrixWorld(true); if (dirty > 0) { S.contact(); dirty--; }
    },
  };
  return stage;
}
