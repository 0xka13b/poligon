/**
 * The courses of fire. The runner (drills.js) owns phases, the timer and records; a definition only says what counts.
 * def: { id, name, desc, brief, weaponHint, hint (weapon id), can(stats), rounds (needed in the gun at the signal), start: 'timer'|'open', limit s,
 *   better: 'low'|'high', perWeapon, format(v), facts:[[label, value]], place(ctx, run), setup(run), armed(run) -> true | text of what is missing, go(run), shot(run, s), hit(run, e, s), tick(run, dt), finish(run), clean(run) }
 * run: { t, phase, shots:[{t, hits:[]}], splits, strings, score, left, message, data, say(text), next(), done(), settled() }
 */
import { num, sec, plural, tier, facing, sees, clearSpot, crossWind, windText, GRADES } from './drill-util.js';

const PISTOL = (s) => !!s.weapon.sidearm, LONG = (s) => !PISTOL(s), cal = (s, ...a) => a.includes(s.caliber), selfLoading = (s) => s.weapon.action !== 'belt' && s.weapon.action !== 'bolt';
const NB = '\u00a0', DOWN = { A: 0, C: 1, D: 3 }, MISS = 5, board = (ctx) => ctx.targets.get?.('paper-10-2') ?? ctx.targets.byKind('paper').find((t) => t.print?.id === 'ipsc');
const paperRow = (run) => (run.data.target?.reset?.(), true);
/** the best pellet or bullet of a shot on the given sheet */
const bestOf = (s, target) => s.hits.filter((h) => h.target === target).reduce((a, b) => (!a || b.points > a.points ? b : a), null);
const string = (run, marks) => ({ type: 'string', time: run.t, marks });
const firstLines = (run) => { const s = run.shots, gaps = s.slice(1).map((x, i) => x.t - s[i].t); return [{ label: 'Первый выстрел', value: s[0] ? sec(s[0].t) : '—', good: s[0] ? s[0].t < 1.2 : false }, { label: 'Средний темп', value: gaps.length ? sec(gaps.reduce((a, b) => a + b, 0) / gaps.length) : '—' }]; };
const zoneCount = (zones) => ['A', 'C', 'D'].map((z) => `${zones.filter((x) => x === z).length}${NB}${z}`).join(' · ');

const bill = {
  id: 'bill', name: 'Билл', desc: 'Шесть выстрелов в грудь с семи метров на время. Проверка хвата и работы спуском в темпе.', weaponHint: 'Пистолет, автомат', hint: 'g17', rounds: 6, start: 'timer', limit: 25, better: 'low', format: (v) => sec(v),
  brief: 'После звукового сигнала шесть выстрелов в центр груди коричневой мишени прямо перед вами. Выстрел до сигнала считается фальстартом. Каждый промах добавляет 5 секунд.', facts: [['Дистанция', '7 м'], ['Патроны', '6'], ['Норматив', '3,50 с']],
  can: (s) => selfLoading(s) && s.magSize >= 6, place: (ctx, run) => facing((run.data.target = board(ctx)), 7), setup: paperRow,
  go(run) { run.left = 6; run.score = 0; run.say('Шесть в грудь'); },
  shot(run) { run.left = Math.max(0, 6 - run.shots.length); if (run.shots.length === 6) run.hold = run.shots[5].t; },
  hit(run) { run.score = run.shots.slice(0, 6).reduce((a, s) => a + (bestOf(s, run.data.target)?.points ?? 0), 0); },
  tick(run) { if (run.shots.length >= 6 && run.settled()) run.done(); },
  finish(run) {
    const six = run.shots.slice(0, 6), z = six.map((s) => bestOf(s, run.data.target)?.zone), missed = 6 - z.filter(Boolean).length, extra = Math.max(0, run.shots.length - 6), time = six.length === 6 ? six[5].t : run.t, plus = z.reduce((a, k) => a + (k ? DOWN[k] ?? 3 : 0), 0) + missed * MISS + extra * 3, v = time + plus;
    return { value: v, grade: missed ? 3 : tier(v, [2.4, 3.5, 6]), valid: missed < 6, time, unit: 'время со штрафом', lines: [{ label: 'Чистое время', value: sec(time) }, ...firstLines({ shots: six }), { label: 'Попадания', value: `${zoneCount(z)}${missed ? ` · ${missed}${NB}мимо` : ''}`, good: z.every((k) => k === 'A') }, { label: 'Штраф', value: plus ? `+${sec(plus, 0)}` : 'нет', good: !plus }, ...(extra ? [{ label: 'Лишние выстрелы', value: String(extra), good: false }] : [])], plot: string({ t: time }, six.map((s, i) => ({ t: s.t, label: z[i] ?? '×', bad: !z[i] || z[i] === 'D' }))) };
  },
};

const isHead = (h) => h && h.y !== undefined && h.y > 229;
const mozambique = {
  id: 'mozambique', name: 'Мозамбик', desc: 'Два выстрела в корпус, пауза на оценку, один в голову. Смена темпа внутри одной серии.', weaponHint: 'Пистолет, автомат', hint: 'm1911', rounds: 3, start: 'timer', limit: 25, better: 'low', format: (v) => sec(v),
  brief: 'После звукового сигнала два выстрела в грудь, затем один точный в голову. Промах или другой порядок добавляет 5 секунд.', facts: [['Дистанция', '7 м'], ['Патроны', '3'], ['Норматив', '3,00 с']],
  can: (s) => selfLoading(s) && s.magSize >= 3, place: bill.place, setup: paperRow,
  go(run) { run.left = 3; run.score = 0; run.say('Два в корпус'); },
  shot(run) { const n = run.shots.length; run.left = Math.max(0, 3 - n); if (n === 2) run.say('Один в голову'); if (n === 3) run.hold = run.shots[2].t; },
  hit: (run) => { run.score = run.shots.slice(0, 3).reduce((a, s) => a + (bestOf(s, run.data.target)?.points ?? 0), 0); },
  tick(run) { if (run.shots.length >= 3 && run.settled()) run.done(); },
  finish(run) {
    const s3 = run.shots.slice(0, 3), h = [0, 1, 2].map((i) => (s3[i] ? bestOf(s3[i], run.data.target) : null)), extra = Math.max(0, run.shots.length - 3), time = s3[2]?.t ?? run.t;
    const cost = h.map((x, i) => (!x ? MISS : isHead(x) !== (i === 2) ? MISS : DOWN[x.zone] ?? 3)), plus = cost.reduce((a, b) => a + b, 0) + extra * 3, v = time + plus, name = (x, i) => (!x ? 'мимо' : isHead(x) !== (i === 2) ? (i === 2 ? 'корпус' : 'голова не по порядку') : `зона ${x.zone}`), failed = cost.some((c) => c === MISS);
    return { value: v, grade: failed ? 3 : tier(v, [2, 3, 5]), valid: h.some(Boolean), time, unit: 'время со штрафом', lines: [{ label: 'Чистое время', value: sec(time) }, { label: 'Первый выстрел', value: s3[0] ? sec(s3[0].t) : '—' }, { label: 'Переход на голову', value: s3[2] ? sec(s3[2].t - s3[1].t) : '—' }, { label: 'Корпус', value: `${name(h[0], 0)}, ${name(h[1], 1)}`, good: cost[0] + cost[1] === 0 }, { label: 'Голова', value: name(h[2], 2), good: cost[2] === 0 }, { label: 'Штраф', value: plus ? `+${sec(plus, 0)}` : 'нет', good: !plus }], plot: string({ t: time }, s3.map((s, i) => ({ t: s.t, label: h[i] ? (isHead(h[i]) ? 'Г' : h[i].zone) : '×', bad: cost[i] >= 3 }))) };
  },
};

const rackUp = (ctx) => ctx.targets.rack?.targets.every((t) => !t.isDown && (t.a === undefined || t.a < 0.05));
const steelSix = {
  id: 'rack', name: 'Стальная шестёрка', desc: 'Шесть падающих тарелок, три серии подряд. Считается сумма времени.', weaponHint: 'Пистолет, ПП', hint: 'g17', rounds: 6, start: 'timer', limit: 30, better: 'low', format: (v) => sec(v), strings: 3,
  scoreLabel: 'упало', brief: 'После звукового сигнала уроните все шесть белых тарелок. Три серии, между ними стойка поднимается сама. На серию 30 секунд, каждая неупавшая тарелка добавляет 3.', facts: [['Дистанция', '10 м'], ['Серии', '3 × 6'], ['Норматив', '18,00 с']],
  can: (s) => s.weapon.action !== 'belt' && s.weapon.action !== 'bolt' && s.magSize >= 6, place: () => ({ x: -3.6, z: -5, yaw: 0, pitch: -0.1, stance: 'stand' }),
  setup(run) { run.data.fallen = new Set(); run.ctx.targets.rack?.targets.forEach((t) => t.plate?.repaint?.()); run.ctx.targets.rack?.reset(); return true; },
  armed: (run) => rackUp(run.ctx) || 'Стойка поднимается',
  go(run) { run.data.fallen.clear(); run.data.marks = []; run.left = 6; run.say(`Серия ${run.strings.length + 1} из 3`); },
  hit(run, e, s) { if (e.kill && e.target.group === 'rack') this.fell(run, e.target, run.t); if (s && e.target.group !== 'rack') s.stray = true; },
  fell(run, t, at) { const f = run.data.fallen; if (f.has(t)) return; f.add(t); run.data.marks.push({ t: at, label: String(t.index + 1) }); run.left = 6 - f.size; run.score = run.strings.length * 6 + f.size; run.touch(); },
  tick(run) { for (const t of run.ctx.targets.rack?.targets ?? []) if (t.isDown) this.fell(run, t, run.t); if (run.data.fallen.size >= 6 || run.t >= 29.9) this.close(run); },
  close(run) { const up = 6 - run.data.fallen.size, marks = run.data.marks, time = up ? run.t : marks[5].t; run.strings.push({ time, total: time + up * 3, up, shots: run.shots.length, first: run.shots[0]?.t, marks }); if (run.strings.length < 3) { run.ctx.targets.rack?.reset(); run.next(`Серия ${run.strings.length}: ${sec(time)}`); } else run.done(); },
  finish(run) {
    const S = run.strings, v = S.reduce((a, s) => a + s.total, 0), shots = S.reduce((a, s) => a + s.shots, 0), up = S.reduce((a, s) => a + s.up, 0), best = Math.min(...S.map((s) => s.total));
    return { value: v, grade: up ? 3 : tier(v, [12, 18, 30]), valid: S.length === 3, time: v, unit: 'сумма трёх серий', lines: [...S.map((s, i) => ({ label: `Серия ${i + 1}`, value: `${sec(s.time)}${s.up ? ` + ${s.up * 3}${NB}с` : ''}`, good: s.up ? false : s.total === best || undefined })), { label: 'Реакция, лучшая', value: sec(Math.min(...S.map((s) => s.first ?? s.time))) }, { label: 'Точность', value: `${18 - up} из ${shots} ${plural(shots, 'выстрела', 'выстрелов', 'выстрелов')}`, good: shots <= 20 && !up }], plot: { type: 'strings', rows: S.map((s) => ({ time: s.time, marks: s.marks })) } };
  },
  clean(run) { run.ctx.targets.rack?.reset(); },
};

// exposure in seconds by distance; two targets at once get 2 s more
const HOLD = { 50: 4, 75: 4.5, 100: 5, 150: 6, 200: 7, 250: 8, 300: 9 };
const STAGES = [
  { stance: 'prone', eye: 0.32, title: 'Лёжа', key: 'Z', table: [[100], [150], [200], [100, 200], [300], [150], [250], [200, 300], [100], [150, 250], [300], [200], [75, 150], [300], [250], [100]] },
  { stance: 'crouch', eye: 1.05, title: 'С колена', key: 'C', table: [[100], [150], [75, 150], [200], [100], [50, 150], [100], [200]] },
  { stance: 'stand', eye: 1.68, title: 'Стоя', key: 'C', table: [[50], [75], [100], [50, 100], [150], [75], [50, 75], [100]] },
];
const qualification = {
  id: 'qual', name: 'Квалификация', desc: 'Армейская таблица: сорок появлений фигур на 50–300 метров из трёх положений.', weaponHint: 'Автомат, винтовка', hint: 'm4a1', rounds: 10, start: 'timer', limit: 900, better: 'high', format: (v) => `${v} из 40`,
  brief: 'Впереди сами встают тёмные фигуры, по одной и парами, на 4–9 секунд. Попадите, пока стоят: двадцать лёжа, десять с колена, десять стоя.', facts: [['Дальность', '50–300 м'], ['Фигуры', '40'], ['Норматив', '23 из 40']],
  can: (s) => LONG(s) && !cal(s, '12ga', '9mm') && s.magSize >= 5, need: 'нужен автомат или винтовка', scoreLabel: 'попаданий', place: () => ({ x: 0, z: -1.2, yaw: 0, pitch: 0, stance: 'prone' }),
  setup(run) {
    const { ctx } = run, P = ctx.targets.popups?.targets ?? ctx.targets.byKind('popup'), D = run.data; D.log = []; D.stage = -1; D.up = []; D.total = 40;
    D.sets = STAGES.map((s) => { const p = run.spot, ok = P.filter((t) => { return (t.form === 'E' ? [0.5, 0.85] : [0.42, 0.65]).every((up) => { const v = (t.piv ?? t).position.clone(); if (t.piv) v.y += up; return sees(ctx, p.x, p.z, s.eye - 0.04, v, 1.6); }); }); return ok.length > 4 ? ok : P; }); return true;
  },
  go(run) { run.left = 40; run.score = 0; this.stage(run, 0); },
  stage(run, i) { const D = run.data, s = STAGES[i]; D.stage = i; D.ev = 0; D.wait = i ? 4 : 1.6; run.say(i ? `${s.title}: клавиша ${s.key}. Перезарядитесь (R)` : `${s.title}. Ждите фигуры впереди`); },
  tick(run, dt) {
    const D = run.data, s = STAGES[D.stage];
    if (D.up.length) { D.open -= dt; if (D.open <= 0 || D.up.every((u) => u.hit)) { for (const u of D.up) { D.log.push({ d: u.t.distance, hit: u.hit, stage: D.stage }); if (!u.hit) u.t.down(); } D.up.length = 0; run.left = 40 - D.log.length; D.wait = 1.1 + Math.random() * 1.6; run.touch(); if (D.ev >= s.table.length) { if (D.stage === 2) return run.done(); this.stage(run, D.stage + 1); } } return; }
    // figures wait for the right stance: that is the whole point of the table
    if (run.ctx.player.stance !== s.stance) { D.wait = Math.max(D.wait, 1.5); run.say(`${s.title}: клавиша ${s.key}`, D.ev ? 'warn' : ''); return; }
    if ((D.wait -= dt) > 0) return;
    const want = s.table[D.ev++], used = D.used ??= []; for (const d of want) {
      const free = D.sets[D.stage].filter((t) => t.isDown && !D.up.some((u) => u.t === t)), near = Math.min(...free.map((t) => Math.abs(t.distance - d))), pool = free.filter((t) => Math.abs(t.distance - d) === near), fresh = pool.filter((t) => !used.includes(t)), t = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
      if (!t) { D.log.push({ d, hit: false, stage: D.stage }); continue; } used.push(t); if (used.length > 5) used.shift(); t.up(); D.up.push({ t, hit: false });
    }
    D.open = Math.max(...want.map((d) => HOLD[d])) + (want.length > 1 ? 2 : 0) + 0.6; run.say(`${s.title}, ${D.log.length + 1}-е появление`);
  },
  hit(run, e) { const u = run.data.up.find((x) => x.t === e.target); if (u && !u.hit && (e.kill || e.points > 0)) { u.hit = true; run.score++; run.touch(); } },
  finish(run) {
    const L = run.data.log, hits = L.filter((x) => x.hit).length, shots = run.shots.length, g = tier(hits, [36, 30, 23], true), by = (i) => { const a = L.filter((x) => x.stage === i); return `${a.filter((x) => x.hit).length} из ${a.length}`; }, far = L.filter((x) => x.d >= 250), ok = far.filter((x) => x.hit).length;
    return { value: hits, grade: g, gradeName: ['Эксперт', 'Меткий стрелок', 'Стрелок', 'Не аттестован'][g], valid: L.length >= 40, time: run.t, unit: 'поражено фигур', lines: [...STAGES.map((s, i) => ({ label: s.title, value: by(i) })), { label: '250–300 м', value: `${ok} из ${far.length}`, good: ok >= far.length * 0.6 }, { label: 'Израсходовано', value: `${shots} ${plural(shots, 'патрон', 'патрона', 'патронов')}`, good: shots <= 40 }], plot: { type: 'table', cells: L } };
  },
  clean(run) { for (const u of run.data.up ?? []) u.t.down(); },
};

const house = {
  id: 'house', name: 'Тактический дом', desc: 'Зачистка дома на время. Угроза снимается двумя попаданиями, белые мишени с ладонью не трогать.', weaponHint: 'Автомат, ПП, дробовик', hint: 'mp5', rounds: 6, start: 'timer', limit: 300, better: 'low', format: (v) => sec(v, 1),
  scoreLabel: 'снято', need: 'нужно оружие без ручной перезарядки затвором', brief: 'После звукового сигнала входите и ищите тёмные силуэты с пистолетом, по два попадания в каждый. Белые с ладонью не трогайте: +5 секунд. Часть мишеней появляется, когда вы вошли. Стрелки на стенах ведут к выходу.', facts: [['Угрозы', '—'], ['Пропуск', '+10 с'], ['Норматив', '65,0 с']],
  can: (s) => s.weapon.action !== 'bolt', place: (ctx) => { const s = ctx.killhouse?.start ?? { x: -30.3, z: -32, yaw: Math.PI / 2 }; return { x: s.x, z: s.z, yaw: s.yaw, pitch: -0.08, stance: 'stand' }; }, roam: true,
  setup(run) { const k = run.ctx.killhouse; if (!k?.targets?.length) return false; const D = run.data; D.threats = k.targets.filter((t) => t.threat); D.clear = new Set(); D.marks = []; D.wrong = 0; k.begin(); return true; },
  go(run) { run.data.threats.forEach((t) => t.neutralised && t.reset()); run.left = run.data.threats.length; run.score = 0; run.say('Входите'); },
  hit(run, e, s) {
    if (e.target.group !== 'killhouse') return; if (e.target.threat) return this.scan(run); const D = run.data; // a shell full of pellets is one mistake
    if (s ? s.wrong : D.wrongAt === run.t) return; if (s) s.wrong = true; D.wrongAt = run.t; D.wrong++; run.say('Не стрелять! +5 секунд', 'warn');
  },
  scan(run) { const D = run.data; for (const t of D.threats) if (t.neutralised && !D.clear.has(t)) { D.clear.add(t); D.marks.push({ t: run.t, label: String(D.clear.size) }); run.left = D.threats.length - D.clear.size; run.score = D.clear.size; run.say(run.left ? `Осталось угроз: ${run.left}` : 'Чисто'); } },
  tick(run) {
    this.scan(run); if (run.left === 0) return run.done(); const D = run.data, p = run.ctx.player.position, room = run.ctx.killhouse.room?.id;
    if (room === 8) D.last = true; else if (room) D.last = false; else if (D.last && p.x > -41.2 && p.z > -29) { run.say(`Вы вышли, осталось угроз: ${run.left}`, 'warn'); run.done(); } // out through the yard door: the run is over
  },
  finish(run) {
    const D = run.data, left = D.threats.length - D.clear.size, H = D.threats.flatMap((t) => t.hits ?? []), a = H.filter((h) => h.zone === 'A').length, v = run.t + D.wrong * 5 + left * 10, shots = run.shots.length, pace = D.marks.map((m, i) => m.t - (D.marks[i - 1]?.t ?? 0));
    return { value: v, grade: left ? 3 : D.wrong > 1 ? Math.max(2, tier(v, [45, 65, 100])) : Math.max(D.wrong, tier(v, [45, 65, 100])), valid: !left, time: run.t, unit: 'время со штрафом', lines: [{ label: 'Чистое время', value: sec(run.t, 1), good: run.t <= 65 }, { label: 'Снято угроз', value: `${D.clear.size} из ${D.threats.length}`, good: !left }, { label: 'Не стрелять', value: D.wrong ? `${D.wrong} ${plural(D.wrong, 'попадание', 'попадания', 'попаданий')}, +${D.wrong * 5}${NB}с` : 'чисто', good: !D.wrong }, { label: 'В зону A', value: H.length ? `${Math.round(a / H.length * 100)}${NB}%` : '—', good: H.length ? a / H.length > 0.6 : undefined }, { label: 'Выстрелов', value: String(shots) }, { label: 'Дольше всего', value: pace.length ? sec(Math.max(...pace), 1) : '—' }], plot: string(run, D.marks) };
  },
  clean(run) { const k = run.ctx.killhouse; k?.end(); k?.reset(); },
};

const SEQ = [['gong-400-40', 400, 40], ['gong-500-60', 500, 60], ['gong-600-60', 600, 60], ['gong-600-40', 600, 40], ['gong-800-60', 800, 60], ['gong-800-40', 800, 40]]; let farX = null; // the steel stands of the near bay hide the 800 m gongs from some spots
const far = {
  id: 'far', name: 'Дальний рубеж', desc: 'Шесть гонгов от 400 до 800 метров, десять патронов. Поправки на падение и ветер вводите сами.', weaponHint: 'Снайперская винтовка', hint: 'awm', rounds: 1, start: 'open', limit: 300, better: 'high', format: (v) => `${v} ${plural(v, 'очко', 'очка', 'очков')}`,
  need: 'поставьте на AWM или SCAR-H прицел с кратностью от 3× (оружейная, B)', brief: 'Стальные круги на склоне, строго по порядку: какой сейчас, пишет строка задания. Дальность прицела меняют PgUp и PgDn (на Mac Fn+↑ и Fn+↓), ветер берите выносом. Попадание 10 очков, с первого выстрела 15.', facts: [['Дальность', '400–800 м'], ['Патроны', '10'], ['Норматив', '50 очков']],
  can: (s) => LONG(s) && cal(s, '338', '762n') && (s.zoom?.[1] ?? 1) >= 3, place: (ctx) => ({ x: (farX ??= clearSpot(ctx, -1.2, 0.32, SEQ.map(([id]) => ctx.targets.get(id)).filter(Boolean))), z: -1.2, yaw: 0.02, pitch: 0.02, stance: 'prone' }),
  setup(run) { const T = run.ctx.targets, D = run.data; D.seq = SEQ.map(([id, d, s]) => ({ t: T.get(id) ?? T.list.find((x) => x.group === 'gongs' && x.distance === d), d, s, tries: 0, hit: false })).filter((g) => g.t); D.i = 0; D.clock = 0; for (const g of D.seq) g.t.reset?.(); return D.seq.length > 0; },
  go(run) { run.score = 0; this.call(run); },
  call(run) { const D = run.data, g = D.seq[D.i]; run.left = D.seq.length - D.i; if (!g) return; D.wind = crossWind(run.ctx, g.t); run.say(`${g.d} м ${g.t.position.x < 0 ? 'левее' : 'правее'} центра, гонг ${g.s} см. ${windText(D.wind).replace('в', 'В')}. Патронов: ${Math.max(0, 10 - run.shots.length)}`); },
  shot(run, s) { const D = run.data, g = D.seq[D.i]; s.over = run.shots.length > 10; if (g && !s.over) { g.tries++; s.gong = g; s.no = g.tries; } this.call(run); },
  hit(run, e, s) { const D = run.data, g = D.seq[D.i]; if (!g || s?.over || e.target !== g.t) return; g.hit = true; g.first = (s?.gong === g ? s.no : g.tries) <= 1; if (s) s.done = true; run.score += g.first ? 15 : 10; D.i++; this.call(run); run.touch(); },
  tick(run, dt) { const D = run.data; if (D.i >= D.seq.length || (run.shots.length >= 10 && run.settled(8))) return run.done(); if ((D.clock += dt) > 2) { D.clock = 0; const w = crossWind(run.ctx, D.seq[D.i].t); if (Math.abs(w - D.wind) > 0.4) this.call(run); } },
  finish(run) {
    const D = run.data, n = D.seq.filter((g) => g.hit).length, first = D.seq.filter((g) => g.first).length, shots = Math.min(10, run.shots.length), top = D.seq.filter((g) => g.hit).at(-1);
    return { value: run.score, grade: tier(run.score, [75, 50, 30], true), valid: shots > 0, time: run.t, unit: `из ${D.seq.length * 15} возможных`, lines: [{ label: 'Гонги', value: `${n} из ${D.seq.length}`, good: n === D.seq.length || (n < 3 ? false : undefined) }, { label: 'С первого выстрела', value: String(first), good: first > 3 || undefined }, { label: 'Дальнее попадание', value: top ? `${top.d}${NB}м` : '—' }, { label: 'Патроны', value: `${shots} из 10` }, { label: 'Время', value: sec(run.t, 0) }], plot: { type: 'gongs', rows: D.seq.map((g) => ({ d: g.d, s: g.s, tries: g.tries, hit: g.hit, first: g.first })) } };
  },
};

const grouping = {
  id: 'group', name: 'Кучность', desc: 'Пять выстрелов без спешки в одну точку. Группа сравнивается с техническим рассеиванием оружия.', weaponHint: 'Любое нарезное', hint: 'awm', rounds: 5, start: 'open', limit: 240, better: 'low', perWeapon: true, format: (v) => `${num(v, 2)} MOA`,
  scoreLabel: 'в листе', need: 'нужно нарезное оружие', brief: 'Пять выстрелов в центр круга на листе прямо перед вами. Важен только разброс, а не куда он сместился. Считаем в угловых минутах (MOA): одна минута это 7 мм на 25 метрах.', facts: [], factsFor: (s) => [['Дистанция', PISTOL(s) ? '10 м' : '25 м'], ['Патроны', '5'], ['Норматив', `${num(s.moa * 2 + 0.5, 1)} MOA`]],
  can: (s) => (s.ammo.pellets ?? 1) === 1 && s.magSize >= 5, place(ctx, run) { const p = PISTOL(run.stats), T = ctx.targets; run.data.target = T.get(p ? 'paper-15-5' : 'paper-25-6') ?? T.byKind('paper')[0]; return facing(run.data.target, p ? 10 : 27.2, 0.01); }, setup: paperRow,
  go(run) { run.left = 5; run.score = 0; run.say('Пять выстрелов, без спешки'); },
  shot(run) { run.left = Math.max(0, 5 - run.shots.length); },
  hit(run, e) { if (e.target === run.data.target) { run.score = Math.min(5, run.score + 1); const g = e.target.group; if (g?.shots > 1) run.say(`Группа ${num(g.moa, 2)} MOA`); } },
  tick(run) { if (run.shots.length >= 5 && run.settled()) run.done(); },
  finish(run) {
    const t = run.data.target, S = run.shots.slice(0, 5).map((s) => bestOf(s, t)).filter((h) => h?.x !== undefined), n = S.length, stats = run.stats; let es = 0; for (const a of S) for (const b of S) es = Math.max(es, Math.hypot(a.x - b.x, a.y - b.y));
    const d = S[0]?.travel || Math.hypot(t.position.x - run.spot.x, t.position.z - run.spot.z), k = d * 0.290888, moa = es / k, cx = S.reduce((a, h) => a + h.x, 0) / (n || 1), cy = S.reduce((a, h) => a + h.y, 0) / (n || 1), mr = S.reduce((a, h) => a + Math.hypot(h.x - cx, h.y - cy), 0) / (n || 1), ratio = moa / stats.moa, dy = cy - 12, off = `${num(Math.abs(cx), 0)}${NB}мм ${cx < 0 ? 'влево' : 'вправо'}, ${num(Math.abs(dy), 0)}${NB}мм ${dy < 0 ? 'вниз' : 'вверх'}`;
    const g = n < 5 ? 3 : tier(moa, [stats.moa * 1.25 + 0.25, stats.moa * 2 + 0.5, stats.moa * 3 + 1]);
    return { value: moa, text: n < 2 ? 'нет группы' : undefined, grade: g, valid: n === 5, time: run.t, unit: n < 5 ? `в листе ${n} из 5` : 'разброс пяти выстрелов', lines: [{ label: 'Разброс', value: `${num(es, 1)}${NB}мм` }, { label: 'Паспорт оружия', value: `${num(stats.moa, 2)} MOA` }, { label: 'Относительно паспорта', value: n > 1 ? `× ${num(ratio, 1)}` : '—', good: g < 2 || (g === 3 ? false : undefined) }, { label: 'Средний радиус', value: `${num(mr, 1)}${NB}мм` }, { label: 'Средняя точка', value: n ? off : '—', good: n ? Math.hypot(cx, dy) < 1.5 * k + 8 || undefined : false }], plot: { type: 'group', hits: S.map((h) => ({ x: h.x, y: h.y - 12 })), cx, cy: dy, es, own: stats.moa * k, hole: Math.max(2, S[0]?.r ?? 3) } };
  },
};

const clipTime = (ctx) => { const c = ctx.viewmodel?.model?.clips ?? {}, d = (k) => c[k]?.duration ?? 0; return ctx.handling.stats.weapon.action === 'pump' ? d('shellStart') + d('shellInsert') + d('shellEnd') + 2 * d('cycle') || 3 : (d('reloadEmpty') || 2.8) + (ctx.handling.stats.weapon.action === 'bolt' ? d('cycle') : 0); }; // manual actions also have to clear the fired case
const reload = {
  id: 'reload', name: 'Скоростная перезарядка', desc: 'Выстрел, смена магазина, выстрел. Три повтора, считается среднее между выстрелами.', weaponHint: 'Любое', hint: 'g17', rounds: 1, start: 'timer', limit: 25, better: 'low', perWeapon: true, format: (v) => sec(v), strings: 3,
  scoreLabel: 'повторы', brief: 'В оружии остаётся один патрон. После звукового сигнала выстрел, перезарядка (R), ещё выстрел, оба по коричневой мишени прямо перед вами. Сама перезарядка у каждого оружия своя, на реакцию и наводку даётся секунда.', facts: [['Дистанция', '7 м'], ['Повторы', '3'], ['Норматив', 'перезарядка + 1 с']],
  can: () => true, place: bill.place, setup: paperRow,
  /** leave exactly one live round; runs once per string while the hands are free */
  load(run) { const h = run.ctx.handling, a = h.ammo[h.id], direct = ['belt', 'revolver'].includes(h.stats.weapon.action); a.mag = direct ? 1 : 0; a.chamber = direct ? 0 : 1; run.ctx.viewmodel.model?.setAmmo?.(a.mag, h.stats.magSize, a.chamber); },
  go(run) { run.left = 2; run.say(`Повтор ${run.strings.length + 1} из 3`); },
  shot(run) { const n = run.shots.length; run.left = Math.max(0, 2 - n); if (n === 1) run.say(run.stats.weapon.action === 'pump' ? 'Перезарядка: R, после первого патрона сразу огонь' : 'Перезарядка: R'); if (n === 2) run.hold = run.shots[1].t; },
  tick(run) {
    if (run.shots.length < 2) { if (run.t >= 24.9) { run.strings.push({ split: 25, missed: 2, marks: run.shots.map((s) => ({ t: s.t, label: '1' })), time: run.t }); this.close(run); } return; } if (!run.settled()) return;
    const [a, b] = run.shots, ok = [a, b].map((s) => !!bestOf(s, run.data.target)); run.strings.push({ split: b.t - a.t, first: a.t, missed: ok.filter((x) => !x).length, time: b.t, marks: [{ t: a.t, label: ok[0] ? '1' : '×', bad: !ok[0] }, { t: b.t, label: ok[1] ? '2' : '×', bad: !ok[1] }] }); this.close(run);
  },
  close(run) { const s = run.strings.at(-1); run.score = run.strings.length; if (run.strings.length < 3) run.next(`Повтор ${run.strings.length}: ${sec(s.split)}`); else run.done(); },
  finish(run) {
    const S = run.strings, missed = S.reduce((a, s) => a + s.missed, 0), avg = S.reduce((a, s) => a + s.split, 0) / S.length, v = avg + missed, mech = clipTime(run.ctx), best = Math.min(...S.map((s) => s.split));
    return { value: v, grade: tier(v - mech, [0.5, 1, 2]), valid: S.length === 3 && missed < 3, time: v, unit: missed ? 'среднее со штрафом' : 'среднее между выстрелами', lines: [...S.map((s, i) => ({ label: `Повтор ${i + 1}`, value: `${sec(s.split)}${s.missed ? `, мимо ${s.missed}` : ''}`, good: s.missed ? false : s.split === best || undefined })), { label: 'Сама перезарядка', value: sec(mech) }, { label: 'Потеряно', value: sec(Math.max(0, avg - mech)), good: avg - mech <= 1 }, { label: 'Промахи', value: missed ? `${missed}, +${missed}${NB}с` : 'нет', good: !missed }], plot: { type: 'strings', rows: S.map((s) => ({ time: s.time, marks: s.marks, band: s.marks.length > 1 ? [s.marks[0].t, s.marks[1].t] : null })) } };
  },
};

export const FREE = { id: 'free', name: 'Свободная стрельба', desc: 'Без задания и таймера. Все мишени работают сами, стреляйте по чему угодно.', weaponHint: 'Любое', facts: [['Рубеж', 'весь полигон'], ['Патроны', '—'], ['Норматив', '—']] };
export const DRILLS = [qualification, bill, mozambique, steelSix, house, far, grouping, reload];
export { GRADES };
