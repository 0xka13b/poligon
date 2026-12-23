/**
 * What the shooter does with the gun: state machine, ammunition, trigger, sights, recoil. Pose maths: handling-pose.js, recoil: handling-recoil.js.
 * ammo[id] = { mag, chamber (0|1), spent (fired case still in the chamber: pump/bolt), open (action held back on empty), reserve }
 * state: ready | draw | holster | load | reload | shell | cycle | mode | inspect | magCheck | cancel
 */
import * as THREE from 'three';
import { DEG, clamp, damp, gauss } from '../core/math.js';
import { computeStats, WEAPONS, WEAPON_ORDER } from '../data/weapons.js';
import { DEFAULT_CLIPS } from './viewmodel.js';
import { setBarrelHeat } from './materials.js';
import { createRecoil } from './handling-recoil.js';
import { createPose, classOf } from './handling-pose.js';
import { boreLine } from './handling-math.js';
import { cancelClip, sliceClip, FALLBACK } from './handling-clips.js';
const SLOT = WEAPON_ORDER.map((_, i) => 'w' + (i + 1));
const ZEROS = [25, 50, 100, 200, 300, 400, 500, 600, 700, 800], LPVO = [1, 1.5, 2, 3, 4, 5, 6], MOA = Math.PI / 10800;
// ejection: speed m/s, elevation, azimuth from +X toward the muzzle (deg, used when the port anchor itself is not yawed), delay after the shot
const EJECT = { ar: [3.4, 26, -14, 0.024], ak: [6.2, 24, 38, 0.027], scar: [4.4, 22, 14, 0.028], roller: [6.4, 20, 6, 0.022], pistol: [2.9, 52, -20, 0.020], belt: [2.6, -24, -4, 0.022], pump: [2.7, 24, -8, 0], bolt: [2.2, 28, -24, 0] };
const SCOPED = new Set(['acog', 'lpvo', 'sniper']);
const FILL = [[1, 'Магазин полный'], [0.82, 'Почти полный'], [0.58, 'Больше половины'], [0.42, 'Около половины'], [0.17, 'Меньше половины'], [1e-6, 'Почти пустой'], [-1, 'Пустой']];

export function createHandling(ctx) {
  const vm = ctx.viewmodel, { input, bus, settings } = ctx, recoil = createRecoil(), pose = createPose(ctx, recoil), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tip = new THREE.Matrix4(), bore = V(0, 0, -1), v1 = V(), v2 = V(), q1 = new THREE.Quaternion(), S1 = V(), ejects = [], heats = {}, zeros = {}, modes = {};
  let token = 0, dirty = false, goal = null, going = null, stowing = null, intent = false, prevYaw = 0, prevPitch = 0, buffer = 0, cool = 0, firing = false, burst = 0, daT = 0, sinceShot = 9, reset = true, then = null, filled = false, shellStop = false, adsLatch = false, zoomGoal = 1, mag3 = true, wantLight = false, wantLaser = false, boreKey = '', boreModel = null, toastIn = 0, clock = 0, cased = false, canted = false, cancelable = '';

  const h = {
    id: null, stats: null, ammo: {}, mode: 'semi', state: 'load', busy: true, ads: 0, adsHeld: false, zoom: 1, heat: 0, zero: 100, lightOn: false, laserOn: false,
    /** wantsGun: the trigger is asking for the gun to come up; idleFire: s since it was last needed; shotLag: s between the true moment of the last shot and this frame */
    wantsGun: false, idleFire: 9, shotLag: 0, cocked: false, bipodDeployed: false, pose, recoil, free: pose.free, tune: pose.tune,
    get mag() { return h.ammo[h.id]?.mag ?? 0; }, get chamber() { return h.ammo[h.id]?.chamber ?? 0; }, get reserve() { return settings.data.infiniteAmmo ? Infinity : h.ammo[h.id]?.reserve ?? 0; }, get sprintPose() { return pose.sprint; }, get blocked() { return pose.block; }, get bore() { return bore; },
    /** may be called at any moment, the last call wins; the promise settles when that gun is in the hands */
    equip(id) {
      if (!WEAPONS[id]) return Promise.resolve(); if (id === goal && !dirty) return going;
      if (id === h.id && !dirty && vm.model && h.state !== 'load') { goal = id; token++; stowing = null; cancel(null, 0.22); return (going = Promise.resolve()); } // changed his mind on the way down
      return go(id, true);
    },
    refresh() { return go(goal ?? h.id ?? settings.state.current, false); },
    reload, inspect: () => act(() => clip('inspect')), magCheck, resupply() { for (const id in h.ammo) h.ammo[id].reserve = computeStats(id, settings.loadouts[id]).magSize * 7; },
    setZero(d) { h.zero = zeros[h.id] = d; boreKey = ''; }, setMode(m) { if (h.stats.modes.includes(m)) applyMode(m); }, update,
  };
  const A = () => h.ammo[h.id], act_ = () => h.stats.weapon.action, manual = () => act_() === 'pump' || act_() === 'bolt', direct = () => act_() === 'belt' || act_() === 'revolver'; // direct: fires straight from the belt or cylinder
  const loaded = () => (direct() ? A().mag > 0 : A().chamber > 0), toast = (text, kind = 'info') => bus.emit('toast', { text, kind });
  const set = (s) => { h.state = s; h.busy = s !== 'ready'; }, syncAmmo = () => vm.model?.setAmmo?.(A().mag, h.stats.magSize, A().chamber), syncLock = () => { vm.setLocked(!!A().open); if (!A().open && vm.lock > 0.99) vm.lock = 0.98; };

  // ------------------------------------------------------------------ clips
  /** plays a clip as a state; every path back to 'ready' goes through here */
  function run(name, state, c, opts = {}) { if (!c) { opts.done?.(); return; } set(state); vm.player.play(name, c, { speed: opts.speed ?? 1, onDone: () => { set('ready'); opts.done?.(); } }); }
  const find = (name) => vm.model.clips?.[name] ?? DEFAULT_CLIPS[name] ?? FALLBACK[name];
  function clip(name, opts) { run(name, name, find(name), { ...opts, done: opts?.done ?? syncLock }); }
  /** run fn as soon as the hands are free. Looking at the gun is dropped at once, work on it is not. */
  function act(fn, dur = 0.16) {
    if (h.state === 'ready') return fn(); if (h.state === 'inspect' || h.state === 'magCheck') return cancel(fn, dur); if (h.state === 'cancel' || h.state === 'cycle' || h.state === 'mode') then = fn;
  }
  function cancel(fn, dur = 0.16) { const p = vm.player; then = fn; toastIn = 0; if (!p.clip) { set('ready'); return; } run('cancel', 'cancel', cancelClip(p.clip, Math.min(p.t, p.clip.duration), dur), { done: syncLock }); }

  const go = (id, slow) => { goal = id; return (going = swap(id, slow)); };
  /** the old gun goes down once, however many numbers are pressed meanwhile */
  const stow = () => (stowing ??= new Promise((ok) => {
    const put = () => { set('holster'); vm.player.play('holster', find('holster'), { speed: 1.15, onDone: ok }); };
    if (vm.player.clip) run('cancel', 'cancel', cancelClip(vm.player.clip, vm.player.t, 0.11), { done: put }); else put(); setTimeout(ok, 1500);
  }));
  async function swap(id, slow) {
    const my = ++token; dirty = false; then = null; burst = 0; buffer = 0; toastIn = 0; adsLatch = false;
    if (slow && vm.model && h.id && h.state !== 'load' && ctx.state === 'play' && !ctx.manual) { // put the old one away first
      await stow(); if (my !== token) return; stowing = null; pose.stow = 1;
    }
    set('load'); const L = settings.loadouts[id], stats = computeStats(id, L); let model = null; try { model = await vm.load(id, L); } catch (e) { console.error(`[handling] ${id}`, e); if (my === token) { pose.stow = 0; goal = h.id; set(vm.model ? 'ready' : 'load'); toast('Оружие не собрано', 'warn'); const next = WEAPON_ORDER[WEAPON_ORDER.indexOf(id) + 1]; if (!vm.model && next) return go(next, false); } return; }
    if (my !== token || !model) return; if (h.id) heats[h.id] = { heat: h.heat, at: clock };
    h.stats = stats; h.id = id; settings.setCurrent(id); const a = (h.ammo[id] ??= { mag: stats.magSize, chamber: direct() ? 0 : 1, spent: 0, open: false, reserve: stats.magSize * 7 }); a.mag = Math.min(a.mag, stats.magSize); if (!a.mag && !a.chamber && stats.weapon.openBolt) a.open = true;
    const old = heats[id]; h.heat = old ? old.heat * Math.exp(-(clock - old.at) / 48) : 0; h.zero = zeros[id] ?? (SCOPED.has(stats.loadout.optic) ? Math.max(100, stats.zero) : stats.zero); h.mode = modes[id] ?? (stats.modes.includes('auto') ? 'auto' : 'semi'); vm.mode = h.mode; vm.sel = undefined; vm.hammerDown = act_() === 'revolver';
    h.ads = 0; h.cocked = false; canted = false; cool = daT = 0; firing = false; ejects.length = 0; mag3 = true; h.zoom = zoomGoal = stats.zoom ? (stats.loadout.optic === 'holo3x' ? 1 : stats.loadout.optic === 'lpvo' ? 1 : stats.loadout.optic === 'sniper' ? 8 : stats.zoom[0]) : 1;
    recoil.set(stats); pose.setModel(model, stats); pose.stow = 0; pose.ready = 0; boreKey = ''; syncLock(); syncAmmo(); setBarrelHeat(model.M, h.heat); devices(); bus.emit('weapon:equip', { id, stats }); clip('draw'); place(0);
  }
  /** one pose write outside update, so nothing renders the new gun at the origin */
  function place(dt) { if (!ctx.player) return; pose.step(dt, h, 0, 0); pose.compose(); }

  // ------------------------------------------------------------------ ammunition
  function take(n) { const a = A(); if (settings.data.infiniteAmmo) return n; const k = Math.min(n, a.reserve); a.reserve -= k; return k; }
  function chamberRound() { const a = A(); if (direct() || a.chamber || !a.mag) return; a.mag--; a.chamber = 1; syncAmmo(); }
  function fill() { if (filled) return; filled = true; const a = A(); if (act_() === 'revolver' && !settings.data.infiniteAmmo) { a.reserve += a.mag; a.mag = 0; } a.mag += take(h.stats.magSize - a.mag); if (act_() === 'belt') a.open = false; syncAmmo(); }
  function reload() {
    if (!vm.model) return; const a = A(), max = h.stats.magSize, dry = !loaded(); if (h.state === 'reload' || h.state === 'shell') return; const port = dry && !a.mag && act_() === 'pump' && !!vm.model.clips?.reloadEmpty; if (manual() && a.spent && h.state === 'ready' && !port) { then = reload; return cycle(); }
    if (h.state !== 'ready') return act(reload); if (a.mag >= max && !dry) return toast('Магазин полный'); if (h.reserve <= 0 && a.mag < max && !(dry && a.mag)) return toast('Боекомплект пуст', 'warn');
    burst = 0; h.cocked = false; daT = 0; if (act_() === 'revolver') vm.hammerDown = true; if (act_() === 'pump') return shells(port);
    cased = false; filled = false; const name = dry ? 'reloadEmpty' : 'reload'; let c = find(name); const seat = c.events?.find((e) => e[0] !== undefined && e[1] === 'ammo');
    if (dry && a.mag >= max && !direct() && seat) { filled = true; c = sliceClip(c, seat[0]); } // interrupted after the magazine went in: only the bolt is left to do
    run(name, 'reload', c, { done() { fill(); a.open = false; chamberRound(); vm.setLocked(false); vm.hammerDown = act_() === 'revolver'; syncAmmo(); } });
  }
  /** port: nothing left at all, so the first shell goes through the open port straight into the chamber */
  function shells(port) {
    shellStop = false; const a = A(), one = () => { if (shellStop || a.mag >= h.stats.magSize || h.reserve <= 0) return clip2('shellEnd', () => { if (!a.chamber && a.mag) cycle(); else syncLock(); }); filled = false; clip2('shellInsert', () => { shellIn(); one(); }); };
    const clip2 = (name, done) => run(name, 'shell', find(name), { done, speed: name === 'shellEnd' && shellStop ? 1.35 : 1 }); if (port) { filled = false; return clip2('reloadEmpty', () => { shellIn(); chamberRound(); syncAmmo(); one(); }); } clip2('shellStart', one); filled = true;
  }
  function shellIn() { if (filled) return; filled = true; A().mag += take(1); syncAmmo(); }
  function cycle() { const a = A(); run('cycle', 'cycle', find('cycle'), { done() { throwCase(); if (!a.chamber) chamberRound(); vm.hammerDown = false; syncLock(); } }); }
  function throwCase() { const a = A(); if (!a.spent) return; a.spent = 0; eject(); }
  function magCheck() {
    if (h.state !== 'ready') return act(magCheck); if (!vm.model) return; const e = find('magCheck').events?.find((x) => x[1] === 'magOut'); toastIn = (e ? e[0] : 0.5) + 0.35; clip('magCheck');
  }
  function sayFill() { const a = A(), max = h.stats.magSize, k = a.mag / max, act = act_(); toast(act === 'revolver' ? `В барабане: ${a.mag} из ${max}` : `${FILL.find((f) => k >= f[0])[1]}${a.chamber ? ', патрон в патроннике' : direct() ? '' : ', патронник пуст'}`); }

  bus.on('weapon:mech', ({ type, clip: name }) => {
    if (!h.stats || !name) return; const a = A(), s = h.state;
    if (s === 'reload') { if (type === 'ammo') fill(); else if (type === 'casesOut') dumpCylinder(); else if (type === 'boltForward' && filled) { a.open = false; vm.hammerDown = false; chamberRound(); } else if (type === 'boltBack') vm.hammerDown = false; }
    else if (s === 'shell') { if (type === 'shellIn' || type === 'ammo') shellIn(); else if (type === 'pumpBack') { vm.hammerDown = false; if (a.spent) { a.spent = 0; ejects.push(0.1); } } else if (type === 'pumpForward') chamberRound(); }
    else if (s === 'cycle') { if (type === 'eject') throwCase(); else if (type === 'boltBack' || type === 'pumpBack') vm.hammerDown = false; else if (type === 'boltForward' || type === 'pumpForward') chamberRound(); }
    else if (s === 'mode' && type === 'selector') applyMode(nextMode());
  });
  bus.on('loadout:change', ({ weapon }) => { if (weapon !== h.id) return; dirty = true; if (ctx.state === 'play') setTimeout(() => { if (dirty && ctx.state === 'play') h.refresh(); }, 0); });
  bus.on('state', ({ state, prev }) => { if (state !== 'play') return; if (dirty) h.refresh(); if (prev === 'gunsmith') h.resupply(); });
  bus.on('drill:start', () => h.resupply()); bus.on('player:land', ({ speed }) => pose.land(speed)); bus.on('player:stance', ({ stance }) => pose.dip(stance === 'prone' ? 0.16 : 0.09));

  // ------------------------------------------------------------------ controls
  const nextMode = () => { const m = h.stats.modes; return m[(m.indexOf(h.mode) + 1) % m.length]; };
  function applyMode(m) { if (h.mode === m) return; h.mode = vm.mode = modes[h.id] = m; burst = 0; bus.emit('weapon:mode', { mode: m }); }
  function selector() {
    if (act_() === 'revolver') { if (!h.cocked && h.state === 'ready') { h.cocked = true; vm.hammerDown = false; bus.emit('weapon:mech', { type: 'selector', weapon: h.id, model: vm.model }); toast('Курок взведён'); } return; }
    if (h.stats.modes.length < 2) return; if (h.state !== 'ready') return act(selector); const m = nextMode(); run('fireMode', 'mode', find('fireMode'), { done() { applyMode(m); syncLock(); } });
    if (!find('fireMode').events?.some((e) => e[1] === 'selector')) applyMode(m);
  }
  /** lights and lasers stay "wanted" across weapons, but only burn where one is mounted */
  function devices() { const t = vm.model?.tactical, li = !!(wantLight && t?.light), la = !!(wantLaser && t?.laser); if (li !== h.lightOn) bus.emit('light:toggle', { on: (h.lightOn = li) }); if (la !== h.laserOn) bus.emit('laser:toggle', { on: (h.laserOn = la) }); }
  function controls(dt) {
    for (let i = 0; i < WEAPON_ORDER.length; i++) if (input.pressed(SLOT[i])) h.equip(WEAPON_ORDER[i]);
    if (input.pressed('reload')) reload(); if (input.pressed('inspect')) { if (h.state === 'inspect') cancel(null, 0.25); else if (h.ads < 0.1) act(() => clip('inspect')); else { adsLatch = false; act(() => clip('inspect')); } } if (input.pressed('magCheck')) magCheck(); if (input.pressed('fireMode')) selector();
    if (input.pressed('light')) { if (vm.model.tactical?.light) { wantLight = !h.lightOn; devices(); } else toast('Фонарь не установлен'); } if (input.pressed('laser')) { if (vm.model.tactical?.laser) { wantLaser = !h.laserOn; devices(); } else toast('ЛЦУ не установлен'); }
    const z = (input.pressed('zeroUp') ? 1 : 0) - (input.pressed('zeroDown') ? 1 : 0); if (z) { const max = act_() === 'pump' ? 1 : h.stats.weapon.sidearm ? 2 : act_() === 'roller' ? 3 : 9, i = ZEROS.indexOf(h.zero), n = clamp((i < 0 ? 2 : i) + z, 0, max); h.setZero(ZEROS[n]); toast(`Пристрелка: ${ZEROS[n]} м`); }
    if (input.pressed('canted')) canted = !canted; pose.canted = damp(pose.canted, canted ? 1 : 0, 13, dt); if (pose.canted < 1e-3) pose.canted = 0;
    if (settings.data.toggleAds) { if (input.pressed('ads')) adsLatch = !adsLatch; else if (adsLatch && input.pressed('sprint') && input.held('forward') && ctx.player.stance === 'stand') adsLatch = false; } /* Shift on the move: run. Standing still it holds the breath */ else adsLatch = input.held('ads'); h.adsHeld = adsLatch;
    if (h.adsHeld && h.state === 'inspect') cancel(null, 0.2);
    const range = h.stats.zoom, w = input.wheel; if (range && w && range[1] > range[0]) {
      if (h.stats.loadout.optic === 'holo3x') { const to = w < 0 ? range[1] : range[0]; if (to !== zoomGoal) { zoomGoal = to; bus.emit('weapon:mech', { type: 'tap', weapon: h.id, model: vm.model }); } }
      else if (range[0] === 1) { let i = LPVO.findIndex((x) => x >= zoomGoal - 0.01); i = clamp(i - w, 0, LPVO.length - 1); zoomGoal = Math.min(range[1], LPVO[i]); } else zoomGoal = clamp(zoomGoal * Math.pow(1.2, -w), range[0], range[1]);
    } h.zoom = damp(h.zoom, zoomGoal, 13, dt); if (Math.abs(h.zoom - zoomGoal) < 0.004) h.zoom = zoomGoal;
  }

  // ------------------------------------------------------------------ firing
  function solveBore() { const key = `${h.zero}|${h.stats.ammoId}`; if (key === boreKey && boreModel === vm.model) return; boreKey = key; boreModel = vm.model; boreLine(ctx, h.stats, h.zero, pose.aimM, pose.tipM, bore); }
  function shoot(lag) {
    const s = h.stats, a = A(), am = s.ammo, act = act_(), man = manual(); solveBore(); pose.toWorld(pose.tipM, tip); const origin = V(), quat = new THREE.Quaternion(); tip.decompose(origin, quat, S1);
    q1.setFromRotationMatrix(vm.clipNode.children[0].matrixWorld); const dir = bore.clone().applyQuaternion(q1).normalize(), right = v1.set(1, 0, 0).applyQuaternion(q1), up = v2.set(0, 1, 0).applyQuaternion(q1);
    // moa is a five-shot group: extreme spread is about 3.07 sigma. A hot barrel opens it up.
    const spread = (d, sd) => d.addScaledVector(right, gauss() * sd).addScaledVector(up, gauss() * sd).normalize(); spread(dir, s.moa * MOA / 3.07 * (1 + 0.7 * h.heat * h.heat));
    if (direct()) a.mag--; else { a.chamber = 0; if (man) a.spent = 1; else if (a.mag) { a.mag--; a.chamber = 1; } }
    const last = !loaded(); vm.hammerDown = true; if (!man && act !== 'revolver') { vm.fire({ last }); if (last && s.weapon.holdOpen) { a.open = true; bus.emit('weapon:mech', { type: 'boltLock', weapon: h.id, model: vm.model }); } const e = EJECT[act]; ejects.push(e[3] - lag); }
    syncAmmo(); h.shotLag = lag; h.cocked = false; sinceShot = 0; reset = false; h.heat += (1 - h.heat) * s.energy * 7.4e-6 * (s.suppressed ? 1.25 : 1) * Math.pow(3 / Math.max(s.mass, 2), 0.4);
    bus.emit('weapon:fire', { stats: s, origin, dir: dir.clone(), quat, model: vm.model, mag: a.mag, chamber: a.chamber, last, lag, shot: recoil.shots });
    const n = am.pellets ?? 1; if (n > 1) for (let i = 0; i < n; i++) ctx.ballistics.fire({ origin: origin.clone(), dir: spread(dir.clone(), am.spreadMoa * MOA / 3.6), stats: s, pellet: i }); else ctx.ballistics.fire({ origin: origin.clone(), dir, stats: s });
    recoil.fire(s, pose.hold(h.ads), 1 - h.ads);
  }
  function trigger(dt) {
    const hold = input.held('fire'), edge = input.pressed('fire'), st = h.state; sinceShot += dt; buffer = Math.max(0, buffer - dt);
    if (!hold) intent = false; if (edge) { intent = true; const left = vm.player.clip ? (vm.player.clip.duration - vm.player.t) / vm.player.speed : 0; buffer = st !== 'ready' && left < (st === 'cycle' ? 0.3 : 0.5) ? left + 0.1 : 0.2; if (st === 'inspect' || st === 'magCheck') { cancel(null, 0.13); buffer = 0.4; } if (st === 'shell') shellStop = true; }
    if (intent && hold && (st !== 'ready' || pose.ready > 0.3 || pose.sprint > 0.2 || pose.block > 0.4 || ctx.player.vaulting)) buffer = Math.max(buffer, 0.08); /* a trigger still held when the gun is up again fires */ if (st === 'shell' && shellStop && (buffer > 0 || hold)) buffer = 0.1;
    h.wantsGun = buffer > 0 || burst > 0 || daT > 0 || (hold && h.mode === 'auto') || sinceShot < 0.3; h.idleFire = h.wantsGun || h.ads > 0.02 ? 0 : h.idleFire + dt;
    const ready = st === 'ready' && pose.sprint < 0.22 && pose.ready < 0.3 && pose.block < 0.5 && !ctx.player.vaulting, a = A(), revolver = act_() === 'revolver';
    if (manual() && a.spent && st === 'ready' && sinceShot > 0.11 && (!hold || edge) && !ctx.player.vaulting) { cycle(); return pull(dt, hold); }
    if (manual() && !a.spent && !a.chamber && a.mag && st === 'ready' && edge) { buffer = 0; cycle(); return pull(dt, hold); } // empty chamber, rounds below it: work the action
    cool -= dt; let want = burst > 0 || (h.mode === 'auto' ? (hold && (firing || buffer > 0 || edge)) || (buffer > 0 && !firing) : buffer > 0);
    if (ready && want && h.mode === 'safe') { buffer = 0; intent = want = false; toast('Предохранитель'); }
    if (ready && want && !loaded()) { intent = want = false; if (buffer > 0 || firing) { if (buffer > 0) { bus.emit('weapon:dryfire', { stats: h.stats, dead: !!a.open || (vm.hammerDown && !revolver) }); if (!a.open) vm.hammerDown = true; } buffer = 0; } firing = false; burst = 0; h.cocked = false; daT = 0; }
    if (ready && want) {
      if (!firing && cool < 0) cool = 0; const period = manual() ? 0.2 : 60 / h.stats.rpm;
      if (revolver && !h.cocked) { buffer = Math.max(buffer, 0.05); daT += dt / 0.085; vm.hammerDown = false; if (daT < 1 || cool > 1e-9) return pull(dt, hold); daT = 0; }
      while (cool <= 1e-9) {
        const lag = clamp(-cool, 0, dt); if (h.mode === 'burst' && !burst) burst = 3; shoot(lag); intent = false; firing = h.mode !== 'semi'; buffer = 0; cool += period; if (burst) burst--;
        if (!loaded() || h.mode === 'semi' || (h.mode === 'burst' && !burst) || (h.mode === 'auto' && !hold)) { firing = false; break; } if (cool <= 1e-9) { recoil.step(period); pose.compose(); }
      }
      if (!burst && h.mode !== 'auto') firing = false;
    } else { firing = false; if (cool < 0) cool = 0; if (daT > 0 && !h.cocked) vm.hammerDown = true; daT = 0; if (!ready) burst = 0; }
    pull(dt, hold);
  }
  function pull(dt, hold) {
    const p = vm.triggerPull, live = h.state === 'ready' || h.state === 'cycle', to = daT > 0 ? 0.25 + 0.7 * daT : hold && live && h.mode !== 'safe' ? 1 : sinceShot < 0.05 ? 1 : 0; vm.triggerPull = damp(p, to, to > p ? (daT > 0 ? 60 : 95) : 32, dt); if (vm.triggerPull < 1e-3) vm.triggerPull = 0;
    if (!reset && vm.triggerPull < 0.4) { reset = true; bus.emit('weapon:mech', { type: 'triggerReset', weapon: h.id, model: vm.model }); }
    vm.fingerOn = live && h.mode !== 'safe' && pose.sprint < 0.3 && pose.block < 0.4 && (hold || h.ads > 0.35 || sinceShot < 1.6);
  }

  // ------------------------------------------------------------------ cases
  const portQ = new THREE.Quaternion(), portP = V(), inv = new THREE.Quaternion(), hand = V();
  function eject() {
    if (!vm.model.anchors.ejection) return; vm.world('ejection', portP, portQ); const e = EJECT[act_()] ?? EJECT.pistol, G = vm.group.quaternion; hand.set(1, 0, 0).applyQuaternion(portQ).applyQuaternion(inv.copy(G).invert());
    const az = Math.abs(hand.z) > 0.04 ? Math.atan2(-hand.z, Math.abs(hand.x)) : e[2] * DEG, el = (e[1] + gauss() * 5) * DEG, sp = e[0] * (1 + gauss() * 0.09), a = az + gauss() * 5 * DEG, side = hand.x < -0.2 ? -1 : 1;
    const vel = V(Math.cos(el) * Math.cos(a) * side, Math.sin(el), -Math.cos(el) * Math.sin(a)).multiplyScalar(sp).applyQuaternion(G).add(ctx.player.velocity); bus.emit('weapon:eject', { spent: true, caliber: h.stats.caliber, pos: portP.clone(), quat: G.clone(), vel });
  }
  function dumpCylinder() {
    if (cased) return; cased = true; const max = h.stats.magSize, live = A().mag, part = vm.model.parts.cylinder, G = vm.group.quaternion; if (part) part.getWorldPosition(portP); else if (vm.model.anchors.ejection) vm.world('ejection', portP, portQ); else return; if (part) part.getWorldQuaternion(portQ); else portQ.copy(G);
    for (let i = 0; i < max; i++) { const t = i / max * Math.PI * 2, pos = V(Math.cos(t) * 0.0125, Math.sin(t) * 0.0125, 0.03).applyQuaternion(portQ).add(portP), vel = V(gauss() * 0.12, gauss() * 0.12, 0.75 + Math.random() * 0.35).applyQuaternion(portQ).add(ctx.player.velocity); vel.y -= 0.25; bus.emit('weapon:eject', { spent: i >= live, caliber: h.stats.caliber, pos, quat: portQ.clone(), vel }); }
  }

  // ------------------------------------------------------------------ frame
  function update(dt) {
    if (!vm.model || !h.stats || dt <= 0) return; const pl = ctx.player; clock += dt; controls(dt); if (h.state === 'ready' && then) { const f = then; then = null; f(); }
    if (toastIn > 0 && (toastIn -= dt) <= 0) sayFill();
    let dy = pl.yaw - prevYaw, dp = pl.pitch - prevPitch; if (Math.abs(dy) > 0.6 || Math.abs(dp) > 0.6) { dy = dp = 0; pose.free.yaw = pose.free.pitch = 0; }
    const st = h.state, down = st === 'reload' || st === 'shell' || st === 'draw' || st === 'holster' || st === 'load' || st === 'inspect' || st === 'magCheck' || pose.block > 0.4 || pose.sprint > 0.6 || pl.vaulting;
    const quick = Math.max(dt, Math.min(ctx.realDt || dt, dt * 2.5)); // slow motion must not make the sights feel stuck
    h.ads = clamp(h.ads + (h.adsHeld && !down ? quick / h.stats.adsTime : -quick / (h.stats.adsTime * 0.82)));
    pose.ready = damp(pose.ready, h.idleFire > 3.5 && st === 'ready' && h.ads === 0 ? 1 : 0, h.idleFire > 3.5 ? 2.6 : 42, dt); if (pose.ready < 1e-4) pose.ready = 0;
    // free aim: aim = camera + gun offset stays exactly what the mouse asked for
    const F = pose.freeAim(dt, dy, dp, h.ads, h.zoom, settings.data.freeAim && pose.canted < 0.5); pl.yaw -= F[0]; pl.pitch -= F[1]; pose.turnCamera(F[0], F[1]);
    pose.relink(vm.model); pose.probe(dt, h); pose.step(dt, h, dy, dp); recoil.step(dt); pose.compose(); trigger(dt); pose.compose();
    for (let i = ejects.length - 1; i >= 0; i--) if ((ejects[i] -= dt) <= 0) { ejects.splice(i, 1); eject(); }
    const ck = vm.cameraKick; recoil.drive(dt, pl, dy, dp, ck.x, ck.y, ck.z); prevYaw = pl.yaw; prevPitch = pl.pitch;
    h.heat *= Math.exp(-dt / 48); if (h.heat < 1e-4) h.heat = 0; setBarrelHeat(vm.model.M, h.heat); vm.update(dt);
  }
  /** Building a gun blocks for up to a second or more. While the menu is open and nobody touches anything, build the others, so that a switch in play is instant. */
  async function warm() {
    let seen = performance.now(); const touch = () => { seen = performance.now(); }, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); for (const e of ['pointermove', 'pointerdown', 'keydown', 'wheel']) addEventListener(e, touch, { passive: true });
    for (const id of [...WEAPON_ORDER].sort((a, b) => (a === 'awm') - (b === 'awm'))) { while (ctx.state !== 'menu' || !vm.model || performance.now() - seen < 900) await wait(400); try { await vm.warm(id, settings.loadouts[id]); } catch (e) { console.warn(`[handling] ${id}`, e); } await wait(250); }
  }
  if (!ctx.test) warm();
  return h;
}
