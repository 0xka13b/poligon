/**
 * Drill runner: phases, shot timer, false starts, target modes, records. What counts as a hit lives in drill-defs.js.
 * phase: brief -> ready (waiting for the signal) -> run -> (ready for the next string) -> done
 * All times are game time taken at the true moment of the shot, so frame rate does not move a split.
 */
import { WEAPONS, WEAPON_ORDER, computeStats } from '../data/weapons.js';
import { DRILLS, FREE, GRADES } from './drill-defs.js';
import { rounds } from './drill-util.js';
import { createDrillboard } from '../ui/drillboard.js';

/** the HUD prints every row of a plain results list; the score sheet owns the rows, so the list itself stays empty and carries them as `lines` */
const pack = (o) => Object.assign([], o);
const BRIEF = 4.2, EVERY = 0.1, STRAY = 1.7;

export function createDrills(ctx) {
  const { bus, settings } = ctx, defs = new Map(DRILLS.map((d) => [d.id, d])); let run = null, token = 0, restore = null, home = null, since = 0, dirty = false;
  const recordKey = (d, w = ctx.handling?.id ?? settings.state.current) => (d.perWeapon ? `${d.id}.${w}` : d.id);
  const statsOf = (id) => computeStats(id, settings.loadouts[id]);
  /** the gun a drill will use: what the player carries (or carried before the last drill lent him one), else the suggested one, else any that fits */
  const own = () => home ?? ctx.handling?.id ?? settings.state.current;
  const gunFor = (d) => [own(), d.hint, ...WEAPON_ORDER].find((id) => id && WEAPONS[id] && (!d.can || d.can(statsOf(id)))) ?? null;
  const factsOf = (d, gun) => (d.factsFor ? d.factsFor(statsOf(gun ?? d.hint)) : d.facts);
  const item = (d) => ({ id: d.id, name: d.name, desc: d.desc, brief: d.brief, weaponHint: d.weaponHint, hint: d.hint ?? null, get facts() { return factsOf(d, gunFor(d)); },
    /** weapon id the drill would start with now, null when no build fits */
    get gun() { return gunFor(d); },
    /** {value, text, grade, gradeName, weapon, at} or null; prints as its text */
    get best() { const r = settings.state.records[recordKey(d)]; return r ? { ...r, toString() { return r.text; } } : null; }, get perWeapon() { return !!d.perWeapon; }, suits: () => gunFor(d) === own() });
  const list = [item(FREE), ...DRILLS.map(item)];
  const threats = ctx.killhouse?.targets?.filter((t) => t.threat).length; if (threats) list.find((x) => x.id === 'house').facts[0][1] = String(threats);

  const api = { list, active: null, start, stop, update, settle, last: null, get phase() { return run?.phase ?? null; }, get run() { return run; } };
  const toast = (text, kind = 'info') => bus.emit('toast', { text, kind });

  // ------------------------------------------------------------------ range state
  /** quiet range: free-mode pop-ups and the mover stop while a drill owns the line */
  function takeRange() {
    if (restore) return; const T = ctx.targets, pops = (T?.byKind?.('popup') ?? []).map((t) => [t, t.auto]), mover = T?.mover, on = mover?.on;
    for (const [t] of pops) { t.auto = false; t.down?.(); } if (mover) mover.on = false;
    restore = () => { restore = null; for (const [t, a] of pops) { t.auto = a; if (a) t.timer = 1 + Math.random() * 7; } if (mover) mover.on = on; };
  }

  // ------------------------------------------------------------------ life of a run
  function makeRun(def) {
    return { ctx, def, id: def.id, phase: 'brief', t: 0, t0: 0, clock: 0, hold: null, shots: [], splits: [], strings: [], score: 0, left: 0, message: '', kind: '', data: {}, spot: null, stats: null, weapon: null, delay: 0, armed: false, asked: -9, prepared: false, falseStarts: 0, voided: null, over: false,
      say(text, kind = '') { if (text === this.message) return; this.message = text; this.kind = kind; dirty = true; }, touch() { dirty = true; },
      next(text) { this.phase = 'ready'; this.armed = false; this.loaded = false; this.clock = 0; this.say(text); this.pause = 1.6; }, done() { this.over = true; },
      /** every bullet has landed */
      settled(max = 1.2) { const s = this.shots.at(-1); if (!s) return true; const d = this.t - s.t; return d > max || (d > 0.1 && !ctx.ballistics?.active?.some((b) => b.alive)); } };
  }
  /** The range, the card and the timer are ready at once; the gun comes up during the briefing. */
  function start(id) {
    const def = defs.get(id); if (!def) { stop(); if (id === 'free') { settle(); toast('Свободная стрельба: задания нет, все мишени работают'); } return; }
    if (run) finishRun(false, true); const my = ++token, h = ctx.handling, was = own(), gun = gunFor(def);
    if (!gun) { settle(); toast(`${def.name}: ${def.need ?? 'ни одна сборка не подходит'}`, 'warn'); return; }
    const r = makeRun(def); normalTime(); r.weapon = gun; r.stats = statsOf(gun); r.ammo = Object.fromEntries(Object.entries(h.ammo).map(([k, a]) => [k, { ...a }]));
    home = gun === was ? null : was; if (gun !== was) toast(`Для упражнения взят ${WEAPONS[gun].name}`);
    takeRange(); run = r; api.active = list.find((x) => x.id === id); since = 0; toSpot(r);
    bus.emit('drill:start', { id, name: def.name, desc: def.desc, brief: def.brief, facts: factsOf(def, gun), weapon: gun, rounds: def.rounds }); ctx.foley?.ui?.('drillStart'); r.say('Приготовьтесь'); send(true);
    // a switch already under way would hand over another gun a moment later: refresh() and equip() both cancel it
    const busy = h.state === 'load' || h.state === 'holster'; if (h.id === gun && !busy) return modeFor(r);
    (h.id === gun ? h.refresh() : h.equip(gun)).then(() => { if (my === token && run === r && r.weapon === gun && h.id !== gun && h.state === 'ready') { toast(`${WEAPONS[gun].name}: оружие не собрано`, 'warn'); stop(); } });
  }
  const normalTime = () => { if (ctx.timeScale >= 1) return false; ctx.timeScale = 1; bus.emit('slowmo', { on: false }); return true; };
  function toSpot(r) { const s = (r.spot = r.def.place(ctx, r)), p = ctx.player; if (ctx.net?.active) ctx.net.drill(r); else p.teleport(s.x, s.z, s.yaw, s.pitch); p.setStance?.(s.stance ?? 'stand', true); }
  /** precise courses start on single shots; whatever was set before comes back afterwards */
  function modeFor(r) {
    const h = ctx.handling, d = r.def; if (h.mode !== 'safe' && !(d.rounds <= 6 && !d.roam)) return;
    const m = ['semi', 'auto'].find((x) => h.stats.modes.includes(x)); if (m && m !== h.mode) { r.mode = { id: h.id, mode: h.mode }; h.setMode?.(m); }
  }
  function stop() { token++; if (!run) return; toast(`${run.def.name}: прервано`); finishRun(false); }
  function cancel(text) { toast(text, 'warn'); token++; finishRun(false); }
  /** hand the player's own gun back; after a finished drill this waits until the score sheet is closed, so that a retry does not swap twice */
  function settle() { if (run || !home) return; const id = home; home = null; if (ctx.handling.id !== id || ctx.handling.state === 'load') ctx.handling.equip(id); }
  /** the magazines are as they were before the drill */
  function restoreAmmo(r) {
    const h = ctx.handling, vm = ctx.viewmodel; for (const id in h.ammo) { const a = h.ammo[id], b = r.ammo[id], max = statsOf(id).magSize; if (b) Object.assign(a, b, { mag: Math.min(b.mag, max) }); else Object.assign(a, { mag: max, chamber: ['belt', 'revolver'].includes(WEAPONS[id].action) ? 0 : 1, spent: 0, open: false }); }
    const a = h.ammo[h.id]; if (!a || !vm?.model || h.state === 'load') return; vm.setLocked?.(!!a.open); if (!a.open && vm.lock > 0.99) vm.lock = 0.98; vm.model.setAmmo?.(a.mag, h.stats.magSize, a.chamber);
  }
  function spoil(r, why) { if (r.voided) return; r.voided = why; toast(`Вне зачёта: ${why}`, 'warn'); }

  function finishRun(complete, again = false) {
    const r = run, def = r.def; let res = null; r.phase = 'done'; if (complete) { try { res = def.finish(r); } catch (e) { console.error('[drills] finish', e); } } run = null; api.active = null; def.clean?.(r); restore?.(); restoreAmmo(r); if (r.mode && ctx.handling.id === r.mode.id) ctx.handling.setMode(r.mode.mode);
    const out = { id: def.id, name: def.name, results: pack({ lines: [] }), grade: '', record: null, time: r.hold ?? r.t, aborted: !res };
    if (res) {
      const key = recordKey(def, r.weapon), old = settings.state.records[key], better = !old || (def.better === 'low' ? res.value < old.value : res.value > old.value), counts = res.valid && !r.voided, isNew = counts && better && res.grade < 3;
      const gradeName = res.gradeName ?? GRADES[res.grade], text = res.text ?? def.format(res.value); if (isNew) settings.setRecord(key, { value: res.value, text, grade: res.grade, gradeName, weapon: r.weapon, at: Date.now() });
      if (r.falseStarts) res.lines.push({ label: 'Фальстарты', value: String(r.falseStarts), good: false });
      Object.assign(out, { results: pack({ ...res, text, note: r.voided ? `Вне зачёта: ${r.voided}` : null, weapon: r.weapon, weaponName: WEAPONS[r.weapon].name }), grade: gradeName, gradeIndex: res.grade, time: res.time, record: { isNew, first: isNew && !old, previous: old ? old.text : null, best: isNew ? text : old?.text ?? null, delta: old ? res.value - old.value : null, weaponName: WEAPONS[old?.weapon]?.name ?? null } });
      api.last = out;
    }
    r.say(res ? 'Упражнение окончено' : 'Прервано'); bus.emit('drill:update', state(r)); bus.emit('drill:end', out); if (!res && !again) settle();
  }

  const state = (r) => ({ id: r.id, name: r.def.name, phase: r.phase, time: r.phase === 'brief' || (r.phase === 'ready' && !r.strings.length) ? 0 : r.hold ?? r.t, score: r.phase === 'brief' ? null : r.score, targetsLeft: r.phase === 'brief' ? null : r.left, message: r.message, kind: r.kind, splits: r.splits, string: r.def.strings ? Math.min(r.def.strings, r.strings.length + 1) : 0, strings: r.def.strings ?? 0, limit: r.def.limit, scoreLabel: r.def.scoreLabel ?? 'очки' });
  function send(now) { if (!now && since < EVERY) return; since = 0; dirty = false; bus.emit('drill:update', state(run)); }

  // ------------------------------------------------------------------ shots and hits
  bus.on('weapon:fire', (e) => {
    const r = run; if (!r) return;
    if (r.phase === 'ready' && r.armed && r.def.start === 'timer') { r.falseStarts++; r.armed = false; r.pause = 1.4; r.clock = 0; r.loaded = false; r.prepared = false; r.say('Фальстарт. Ждите сигнала', 'warn'); ctx.foley?.ui?.('fail'); if (r.falseStarts >= 3) { r.over = true; r.disqualified = true; } return; }
    if (r.phase !== 'run' || r.over) return; const t = Math.max(0, ctx.time - (e.lag ?? 0) - r.t0), prev = r.shots.at(-1); r.shots.push({ t, hits: [], stats: e.stats }); r.splits.push(prev ? t - prev.t : t); r.def.shot?.(r, r.shots.at(-1)); dirty = true;
  });
  bus.on('target:hit', (e) => {
    const r = run; if (!r || r.phase !== 'run' || r.over) return; const at = e.hit?.time != null ? ctx.time - r.t0 - e.hit.time : null; let s = null;
    if (at != null) { let best = 0.12; for (let i = r.shots.length - 1; i >= 0; i--) { const d = Math.abs(r.shots[i].t - at); if (d < best) { best = d; s = r.shots[i]; } } if (!s && at < -0.03) return; } else s = r.shots.find((x) => !x.hits.length) ?? null;
    const last = e.target.last; s?.hits.push({ target: e.target, zone: e.zone, points: e.points, x: last?.x, y: last?.y, r: last?.r, travel: e.hit?.travel }); r.def.hit?.(r, e, s); dirty = true;
  });
  bus.on('weapon:equip', ({ id, stats }) => {
    const r = run; if (!r) { if (id !== home) home = null; return; } // picked a gun with the score sheet open: keep it
    if (id !== r.weapon) home = null; if (!r.def.can(stats)) return cancel(`${stats.weapon.name} не подходит, упражнение прервано`);
    if (r.phase === 'run') spoil(r, id === r.weapon ? 'изменена сборка оружия' : 'сменено оружие'); else { const { x, z } = r.spot; r.stats = stats; if (id !== r.weapon) { const s = r.def.place(ctx, r); if (Math.hypot(s.x - x, s.z - z) > 0.1) { toSpot(r); r.prepared = false; } } }
    r.weapon = id; r.stats = stats; r.armed = false; r.loaded = false; if (r.phase !== 'run') modeFor(r);
  });

  // ------------------------------------------------------------------ frame
  /** the gun is up, loaded for this string and the hands are free; otherwise says what is missing */
  function gunReady(r) {
    const h = ctx.handling, need = Math.min(r.def.rounds, h.stats?.magSize ?? 1); if (h.id !== r.weapon || h.state !== 'ready') return 'Приготовьте оружие';
    if (r.loaded) return true; if (rounds(h) < need) { if (r.clock - r.asked > 0.6) { r.asked = r.clock; h.reload(); } return 'Перезарядитесь'; }
    if (r.def.load) r.def.load(r); r.loaded = true; return true;
  }
  const away = (r) => { const p = ctx.player.position; return !r.def.roam && Math.hypot(p.x - r.spot.x, p.z - r.spot.z) > STRAY; };
  function ready(r) {
    const p = ctx.player.position; if (!r.prepared) { r.prepared = true; if (r.def.setup(r) === false) return cancel('Мишени этого рубежа не готовы'); r.armed = false; }
    if (r.pause > 0) return; let wait = gunReady(r); if (wait === true) wait = r.def.armed?.(r) ?? true; if (wait === true && Math.hypot(p.x - r.spot.x, p.z - r.spot.z) > (r.def.roam ? 1.2 : STRAY)) wait = `Вернитесь на рубеж: ${Math.max(1, Math.round(Math.hypot(p.x - r.spot.x, p.z - r.spot.z)))} м`;
    if (wait !== true) { r.armed = false; r.say(wait); return; }
    if (!r.armed) { r.armed = true; r.delay = r.def.start === 'timer' ? 1.5 + Math.random() * 2 : 0.8; r.say(r.def.start === 'timer' ? 'Внимание' : 'Огонь по готовности'); }
    if ((r.delay -= ctx.dt) > 0) return;
    r.phase = 'run'; r.t0 = ctx.time; r.t = 0; r.hold = null; r.shots = []; r.splits = []; r.asked = -9; ctx.foley?.ui?.('beep'); bus.emit('drill:signal', { id: r.id }); r.def.go(r); send(true);
  }
  function update(dt) {
    board.update(); const r = run; if (!r) return; if (normalTime()) toast('На упражнении замедление отключено'); if (dt <= 0) return; since += dt; r.clock += dt; if (r.pause > 0) r.pause -= dt;
    if (r.phase === 'brief') { if (r.clock >= BRIEF && ctx.handling.state === 'ready') { r.phase = 'ready'; r.clock = 0; dirty = true; } }
    if (r.phase === 'ready') ready(r); else if (r.phase === 'run') {
      r.t = ctx.time - r.t0; if (away(r)) spoil(r, 'покинут рубеж');
      r.def.tick(r, dt); if (!r.def.strings && r.t > r.def.limit && !r.over) { r.over = true; toast('Время вышло', 'warn'); }
    }
    if (run !== r) return; if (r.over) { if (r.disqualified) cancel('Три фальстарта, упражнение снято'); else finishRun(true); return; }
    if (r.phase === 'run' ? dirty || since >= EVERY : dirty) send(false);
  }
  /** skip the briefing */
  api.skip = () => { if (run?.phase === 'brief') run.clock = BRIEF; };
  const board = (api.board = createDrillboard(ctx, api)); return api;
}
