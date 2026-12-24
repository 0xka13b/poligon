/**
 * In-game overlay. Three columns (left: drill, spotter, ballistics; centre: messages; right: recorder, sheet, weapon) so blocks can never overlap.
 * settings.hudMode: 'min' (default) | 'full' | 'off', cycled with the `hud` action. settings.showBallistics: spotter card and the distant steel tick.
 */
import './hud.css';
import { AMMO, CALIBERS } from '../data/calibers.js';
import { el, svg, text, flag, num, metres, pulse, clockText } from './hud-util.js';
import { createRecorder } from './hud-recorder.js';
import { createBallisticPanel } from './hud-ballistics.js';
import { createSheet } from './hud-sheet.js';

const MODES = ['min', 'full', 'off'], MODE_TEXT = { min: 'Интерфейс: минимальный', full: 'Интерфейс: полный', off: 'Интерфейс выключен. Вернуть: H' };
const FIRE = { safe: ['Предохранитель', 0], semi: ['Одиночный', 1], burst: ['По три', 3], auto: ['Автомат', 5] }, ACTION = { pump: 'Помпа', bolt: 'Скользящий затвор', revolver: 'Самовзвод' };
const ZONE = { head: 'голова', chest: 'грудь', body: 'корпус', plate: '', hit: '', 'no-shoot': 'не цель', X: 'центр, X', 'вне': 'вне зон', 'мимо': 'мимо зон' }, GROUP = { rack: 'Тарелка', tree: 'Дерево, пластина', star: 'Звезда, пластина', poppers: 'Поппер', spinner: 'Вертушка' }, KIND = { steel: 'Сталь', plate: 'Тарелка', popup: 'Силуэт', paper: 'Мишень', breakable: 'Предмет', mover: 'Подвижная' };
/** limbs as strokes: [width, path]; the head is a zero-length round stroke */
const STANCE = {
  stand: [[7, 'M16 5.6h.01'], [6.4, 'M16 13.5 15.5 23'], [3.8, 'M15.5 24 11.5 39.5M16 24l4 7.5.6 8'], [3.2, 'M17 13.5l5.5 4.6 4.6-4.4'], [2.5, 'M17.5 11.6H37M31 11v3']],
  crouch: [[7, 'M15 14.6h.01'], [6.4, 'M14.6 22.5 12.8 29.5'], [3.8, 'M13 30.5l9.4-.6.4 9.6M12.6 31 9.4 38.6 2.4 39.4'], [3.2, 'M16 22.5l5.5 4.4 4.6-4.4'], [2.5, 'M16.5 20.6H36M30 20v3']],
  prone: [[7, 'M22.4 29h.01'], [6, 'M18.6 35.2 10 37'], [3.8, 'M10 37.4 1 39.2M10 36.6 2 35.6'], [3.2, 'M19.6 35.4l6.6 3.6 3-4.4'], [2.5, 'M25 32.8h14.5M34 33l-1.4 6']],
};
const figure = (k) => ['#0d0e0c', '#e4e0d2'].map((c, i) => STANCE[k].map(([w, d]) => `<path d="${d}" stroke="${c}" stroke-width="${w + (i ? 0 : 2.4)}"/>`).join('')).join('');
const HINTS = [['WASD', 'идти', ['forward', 'back', 'left', 'right']], ['Shift', 'бег', ['sprint']], ['Alt', 'медленный шаг', ['walk']], ['Пробел', 'прыжок, перелезть', ['jump']], ['ЛКМ', 'огонь', ['fire']], ['ПКМ', 'прицел', ['ads']], ['R', 'перезарядка', ['reload']], ['X', 'режим огня', ['fireMode']], ['F', 'осмотр', ['inspect']], ['B', 'оружейная', ['gunsmith']], ['M', 'упражнения', ['drills']], ['K', 'чистая камера', ['cameraMode']], ['N', 'ПНВ', ['nvg']], ['J', 'замедление', ['slowmo']], ['H', 'интерфейс', ['hud']]];
/** shown instead while aiming */
const AIM_HINTS = [['Shift', 'задержать дыхание', ['sprint']], ['Колесо', 'кратность', ['wheel']], ['PgUp PgDn', 'пристрелка', ['zeroUp', 'zeroDown']], ['СКМ', 'прицел сбоку', ['canted']]];
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const nameOf = (t) => cap(t?.label ?? t?.name ?? GROUP[t?.group] ?? KIND[t?.kind] ?? 'Мишень');
function zoneOf(t, z) {
  if (z === undefined || z === null) return ''; z = String(z); if (z in ZONE) return ZONE[z]; if (z.startsWith('gong') || z.toLowerCase() === String(t?.name ?? '').toLowerCase()) return ''; if (/^([A-D]|\d+)$/.test(z)) return `зона ${z}`;
  const m = z.match(/^([\d.]+)([←→]) ([\d.]+)([↑↓])$/); return m ? `${m[2] === '←' ? 'влево' : 'вправо'} ${m[1].replace('.', ',')}, ${m[4] === '↑' ? 'вверх' : 'вниз'} ${m[3].replace('.', ',')} см` : z;
}

export function createHud(ctx, root) {
  const { bus, input, settings } = ctx, S = settings.data; root.innerHTML = ''; root.classList.add('hud');
  const L = el('hud-l', root), C = el('hud-c', root), R = el('hud-r', root), rec = createRecorder(ctx, R), sheet = createSheet(ctx, R), hits = [];
  let mode = MODES.includes(S.hudMode) ? S.hudMode : 'min'; root.dataset.mode = mode;

  // ------------------------------------------------------------------ drill
  const D = { box: el('hud-drill plate', L), run: false, left: 0, fresh: false }, Don = flag(D.box, 'on', false); { const h = el('head', D.box); D.name = text(el('', h, 'span')); D.state = text(el('dim', h, 'span')); const m = el('main', D.box); D.time = text(el('time', m, 'b')); const c = el('counts', m); const f = (k) => { const e = el('', c), b = text(el('', e, 'b')), u = text(el('dim', e, 'span', k)); return [b, u, flag(e, 'none', false)]; }; D.score = f('очки'); D.targets = f('осталось'); D.msgEl = el('msg', D.box); D.msg = text(D.msgEl); D.warn = flag(D.msgEl, 'warn', false); D.res = el('res', D.box); }
  const value = (v) => (v == null ? '—' : typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : typeof v === 'boolean' ? (v ? 'да' : 'нет') : String(v));
  /** results may be [[label, value]], [{label|name, value}], {label: value} or plain strings */
  const rows = (r) => (!r ? [] : typeof r === 'string' ? [[r, '']] : Array.isArray(r) ? r.map((x) => (Array.isArray(x) ? [x[0], value(x[1])] : typeof x === 'object' && x ? [x.label ?? x.name ?? x.text ?? '', value(x.value ?? x.time ?? x.score ?? '')] : [String(x), ''])) : Object.entries(r).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k, value(v)]));
  function drill(d = {}, state) {
    if (d.name) D.name(d.name); if (d.time !== undefined) D.time(clockText(d.time)); if (d.scoreLabel) D.score[1](d.scoreLabel); else if (D.fresh) D.score[1]('очки'); if (d.score !== undefined) D.score[0](value(d.score)); if (D.fresh || d.score !== undefined) D.score[2](d.score == null); if (d.targetsLeft !== undefined) D.targets[0](value(d.targetsLeft)); if (D.fresh || d.targetsLeft !== undefined) D.targets[2](d.targetsLeft == null);
    if (d.message !== undefined) { D.msg(d.message ?? ''); D.msgEl.hidden = !d.message; } if (d.kind !== undefined) D.warn(d.kind === 'warn'); D.fresh = false;
    const s = state ?? (d.phase && d.phase !== 'run' ? { brief: 'задание', ready: 'готовность' }[d.phase] : d.strings ? `серия ${d.string} из ${d.strings}` : d.phase ? 'идёт' : null); if (s) D.state(s);
  }
  bus.on('drill:start', (d) => { D.run = true; D.left = 0; D.fresh = true; D.res.replaceChildren(); D.msgEl.hidden = true; D.msg(''); D.box.classList.remove('done'); drill({ time: 0, ...d }, 'идёт'); Don(true); });
  bus.on('drill:update', (d) => { if (!D.run) { D.run = true; D.left = 0; D.res.replaceChildren(); Don(true); } drill(d); });
  bus.on('drill:end', (d) => { D.run = false; D.left = d?.aborted ? 2.5 : 10; drill(d, d?.aborted ? 'прервано' : 'итог'); D.box.classList.toggle('done', !d?.aborted); D.res.replaceChildren(); for (const [k, v] of rows(d?.results).slice(0, 6)) { const e = el('', D.res); el('dim', e, 'span', k); if (v !== '') el('', e, 'b', v); } Don(true); });

  // ------------------------------------------------------------------ spotter card
  const spot = el('hud-spot', L), cards = Array.from({ length: 4 }, () => { const e = el('card', spot), d = el('d', e), c = { e, t: 0, target: null, n: 0, pts: 0, time: -9, dist: text(el('', d, 'b')) }; el('', d, 'span', 'м'); const b = el('b', e), l1 = el('l1', b); el('sq', l1, 'i'); c.name = text(el('nm', l1, 'span')); c.zone = text(el('zn', l1, 'span')); c.sub = text(el('l2', b)); c.p = text(el('p', e, 'b')); c.on = flag(e, 'on', false); c.kill = flag(e, 'kill', false); c.bad = flag(e, 'bad', false); return c; });
  bus.on('target:hit', ({ target, hit = {}, zone, points = 0, kill, distance }) => {
    distance = distance ?? hit.travel ?? 0; if (target?.canvas) sheet.hit(target, distance); if (!S.showBallistics) return; const now = ctx.time; let c = cards[0];
    if (!(c.t > 0 && c.target === target && now - c.time < 0.35 && now >= c.time)) { c = cards.pop(); cards.unshift(c); c.target = target; c.n = c.pts = 0; c.kill(false); c.name(nameOf(target)); spot.prepend(c.e); pulse(c.e, 'new'); }
    c.n++; c.pts += points; c.time = now; c.t = 6.5; c.on(true); if (kill) c.kill(true); c.bad(c.pts < 0); c.dist(metres(distance)); const z = zoneOf(target, zone); c.zone([z, c.n > 1 ? `×${c.n}` : ''].filter(Boolean).join('  ')); c.p(c.pts ? (c.pts > 0 ? '+' : '') + num(c.pts) : kill ? '' : '0');
    const v = []; if (hit.energy !== undefined) v.push(`${num(hit.energy, hit.energy < 10 ? 1 : 0)} Дж`); if (hit.time !== undefined) v.push(`${num(hit.time, 2)} с`); if (hit.velocity !== undefined) v.push(`${num(hit.velocity)} м/с`); c.sub(v.join('   '));
    if (distance >= 45 && (target?.kind === 'steel' || target?.kind === 'plate')) pulse(tick, 'go');
  });
  const clearHits = () => { for (const c of cards) { c.t = 0; c.target = null; c.on(false); } }; bus.on('targets:reset', clearHits);
  const tick = svg('hud-tick', root, '-40 -40 80 80', '<path d="M-24-5v10M24-5v10" fill="none" stroke="#0d0e0c" stroke-opacity=".7" stroke-width="4"/><path d="M-24-4v8M24-4v8" fill="none" stroke="#e4e0d2" stroke-width="1.8"/>');

  // ------------------------------------------------------------------ stance + ballistics
  el('gap', L); const low = el('hud-low', L), man = svg('hud-man', low, '0 0 40 42', `<g>${Object.keys(STANCE).map((k) => `<g data-s="${k}">${figure(k)}</g>`).join('')}</g>`), manG = man.firstChild, figs = Object.fromEntries([...manG.children].map((e) => [e.dataset.s, e])), manOn = flag({ classList: man.classList }, 'on', false), bal = createBallisticPanel(ctx, low);
  let stance = '', stanceT = 0, lean = 0; const setStance = (s) => { stance = s; for (const k in figs) figs[k].style.display = k === s ? '' : 'none'; }; setStance('stand');

  // ------------------------------------------------------------------ centre: slow motion, messages, prompt, breath, key hints
  const slow = el('hud-slow', C), slowOn = flag(slow, 'on', false); el('', slow, 'i'); el('', slow, 'span', 'Замедление'); const slowK = text(el('', slow, 'b')); el('gap', C);
  const toasts = el('hud-toasts', C), live = []; function toast(msg, kind = 'info', force) {
    if (!msg || (mode === 'off' && !force) || (promptKey && msg.startsWith(promptKey + ' '))) return; const same = live.find((t) => t.msg === msg); if (same) { same.t = 2.8; pulse(same.e, 'new'); return; }
    const e = el(`toast ${kind}`, toasts, 'div', msg); live.push({ e, msg, t: kind === 'hint' ? 5 : 2.8 }); if (live.length > 3) live.shift().e.remove(); pulse(e, 'new');
  }
  bus.on('toast', ({ text: s, kind } = {}) => toast(s, kind));
  const pr = el('hud-prompt', C), prOn = flag(pr, 'on', false), prK = text(el('key', pr, 'kbd')), prT = text(el('', pr, 'span')); let promptKey = ''; bus.on('prompt', (p) => { const s = p?.text; if (s) { promptKey = p.key ?? 'G'; prK(promptKey); prT(s); } else promptKey = ''; prOn(!!s); });
  const br = el('hud-breath', C), brOn = flag(br, 'on', false), brLow = flag(br, 'low', false); el('', br, 'span', 'Дыхание'); const bar = el('', el('bar', br), 'i'); let brV = -1;
  const hint = el('hud-hints', C), hintOn = flag(hint, 'on', false), hintAim = flag(hint, 'aim', false), hintRow = (list, cls) => { const r = el(cls, hint); return list.map(([k, s, acts]) => { const e = el('', r); el('key', e, 'kbd', k); el('', e, 'span', s); return { e, acts, done: false, zoom: acts[0] === 'wheel' }; }); }, walkHints = hintRow(ctx.map?.pvp ? HINTS.filter((h) => h[2][0] !== 'drills') : HINTS, 'walk'), aimHints = hintRow(AIM_HINTS, 'aimed'), zoomHint = flag(aimHints[1].e, 'none', false); let used = 0, hintT = 0, hinting = !S.hintsDone;
  function mark(list) { for (const h of list) if (!h.done) for (const a of h.acts) if (a === 'wheel' ? input.wheel : input.pressed(a)) { h.done = true; used++; h.e.classList.add('done'); break; } }
  function hints(dt) {
    if (!hinting) return; const aim = ctx.handling?.ads > 0.6; hintOn(!D.run); hintAim(aim); mark(aim ? aimHints : walkHints); if (aim) { const z = ctx.viewmodel?.model?.optic?.zoom; zoomHint(!z || z[0] === z[1]); }
    if (used) hintT += dt; if (used >= 10 || hintT > 100) settings.set('hintsDone', true);
  }
  /** the settings page can bring the strip back at any moment */
  function hintsReset(done) { hinting = !done; used = hintT = 0; if (done) hintOn(false); else for (const h of [...walkHints, ...aimHints]) { h.done = false; h.e.classList.remove('done'); } }

  // ------------------------------------------------------------------ weapon
  el('gap', R); const W = el('hud-gun', R), am = el('ammo', W), amOn = flag(am, 'on', false), empty = flag(am, 'empty', false), belt = el('belt', am), full = el('', belt, 'i'), cnt = el('cnt', am), magT = text(el('', cnt, 'b')), chT = text(el('ch', cnt, 'span')), resT = text(el('dim', cnt, 'span')), gunT = text(el('name', W)), calT = text(el('cal dim', W)), modes = el('modes', W), modeT = text(el('', modes, 'span')), pipBox = el('set', modes);
  const A = { t: 0, mag: -1, ch: -1, res: -1, per: 1, pitch: 4, size: 0 }; let u = 1, pips = {}, fireMode = '';
  const wake = (t = 3.8) => { A.t = Math.max(A.t, t); };
  function gun() {
    const h = ctx.handling, s = h?.stats; if (!s) return; gunT(s.weapon.name); calT(`${CALIBERS[s.caliber].name}  ${AMMO[s.caliber][s.ammoId]?.name ?? ''}`); A.size = s.magSize; A.per = s.magSize > 60 ? 5 : 1; const n = Math.ceil(s.magSize / A.per); A.pitch = Math.max(2, Math.floor(Math.min(8 * u, 214 * u / n))); const w = A.pitch, b = Math.max(1, w - Math.max(1, Math.round(w * 0.36)));
    belt.style.width = `${n * w - (w - b)}px`; belt.style.setProperty('--w', `${w}px`); belt.style.setProperty('--b', `${b}px`); A.mag = A.ch = A.res = -1;
    pipBox.replaceChildren(); pips = {}; for (const m of s.modes) { const e = el(`pips m-${m}`, pipBox); for (let i = 0; i < Math.max(1, FIRE[m][1]); i++) el('', e, 'i'); pips[m] = flag(e, 'act', false); } fireMode = '';
  }
  function ammo(dt) {
    const h = ctx.handling; if (!h?.stats) return; if (A.t > 0) A.t -= dt; amOn(mode === 'full' || A.t > 0);
    const m = h.mag, c = h.chamber, r = h.reserve; if (h.mode !== fireMode || h.cocked !== A.cocked) { fireMode = h.mode; A.cocked = h.cocked; for (const k in pips) pips[k](k === fireMode); modeT(h.cocked ? 'Курок взведён' : (fireMode === 'semi' && ACTION[h.stats.weapon.action]) || FIRE[fireMode]?.[0] || ''); }
    if (m !== A.mag || c !== A.ch || A.size !== h.stats.magSize) { if (A.size !== h.stats.magSize) return gun(); A.mag = m; A.ch = c; magT(String(m)); chT(c ? '+1' : ''); full.style.width = `${Math.ceil(m / A.per) * A.pitch}px`; empty(!m && !c); }
    if (r !== A.res) { A.res = r; resT(r === Infinity ? '' : `запас ${r}`); }
  }
  bus.on('weapon:equip', () => { gun(); wake(4.5); }); bus.on('weapon:fire', () => wake()); bus.on('weapon:dryfire', () => wake(3)); bus.on('weapon:mech', ({ type }) => { if ((type === 'magOut' && ctx.handling?.state === 'magCheck') || type === 'ammo' || type === 'shellIn') wake(4.5); });
  bus.on('player:stance', ({ stance: s }) => { setStance(s); stanceT = 3; });

  // ------------------------------------------------------------------ modes, size, frame
  const setMode = (m) => { mode = root.dataset.mode = m; }; bus.on('settings:change', ({ key, value: v }) => { if (key === 'hudMode' && MODES.includes(v)) { setMode(v); for (const t of live.splice(0)) t.e.remove(); } if (key === 'showBallistics' && !v) clearHits(); if (key === 'hintsDone') hintsReset(v); });
  /** --u: one pixel of a 1600x900 layout */
  function size(w, h) { u = Math.min(1.8, Math.max(0.92, Math.min(w / 1600, h / 900))); root.style.setProperty('--u', `${u}px`); const d = Math.min(3, devicePixelRatio || 1); bal.size(u, d); sheet.size(u, d); gun(); }
  bus.on('resize', ({ w, h }) => size(w, h)); size(innerWidth, innerHeight);

  return {
    get mode() { return mode; }, setMode(m) { settings.set('hudMode', m); },
    show(b) { root.hidden = !b; },
    update(dt) {
      if (root.hidden) return; const p = ctx.player, h = ctx.handling;
      if (input.pressed('hud')) { const m = MODES[(MODES.indexOf(mode) + 1) % 3]; for (const t of live.splice(0)) t.e.remove(); setMode(m); settings.set('hudMode', m); toast(MODE_TEXT[m], 'info', true); }
      hints(dt); for (let i = live.length - 1; i >= 0; i--) if ((live[i].t -= dt) <= 0) { const { e } = live.splice(i, 1)[0]; e.classList.add('out'); setTimeout(() => e.remove(), 260); }
      const vis = mode !== 'off'; rec.update(vis); if (!vis) return;
      ammo(dt); bal.update(dt, mode === 'full'); sheet.update(dt, S.showBallistics);
      for (const c of cards) if (c.t > 0 && (c.t -= dt) <= 0) c.on(false);
      if (D.left > 0 && (D.left -= dt) <= 0 && !D.run) Don(false);
      slowOn(ctx.timeScale < 1); if (ctx.timeScale < 1) slowK(`×${num(ctx.timeScale, 2)}`);
      if (!p) return; if (p.stance !== stance) setStance(p.stance); if (stanceT > 0) stanceT -= dt; manOn(mode === 'full' || stanceT > 0 || stance !== 'stand' || Math.abs(p.lean) > 0.2);
      const l = Math.round(p.lean * 14); if (l !== lean) { lean = l; manG.style.transform = `rotate(${l}deg)`; }
      const hold = p.holdingBreath && h?.ads > 0.5; brOn(hold); if (hold) { const b = Math.round(p.breath * 200); if (b !== brV) { brV = b; bar.style.transform = `scaleX(${b / 200})`; brLow(b < 50); } }
    },
  };
}
