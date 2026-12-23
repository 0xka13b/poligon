/** The armoury: weapon list, slots, stat plate and drop chart around the bench in gunsmith-stage.js. Changes are written straight to ctx.settings. */
import './gunsmith.css';
import { WEAPONS, slotsOf, computeStats, defaultLoadout } from '../data/weapons.js';
import { FINISHES } from '../data/attachments.js';
import { CALIBERS } from '../data/calibers.js';
import { clamp, damp } from '../core/math.js';
import { SILHOUETTES } from './menu-silhouettes.js';
import { el, num, text, flag } from './hud-util.js';
import { createStage } from './gunsmith-stage.js';
import { createSounds } from './gunsmith-sound.js';
import { createPlot } from './gunsmith-plot.js';
import { dress } from './gunsmith-look.js';
const GROUPS = [['Винтовки', ['m4a1', 'ak74m', 'scarh']], ['Пистолет-пулемёт', ['mp5']], ['Пистолеты и револьвер', ['g17', 'm1911', 'python']], ['Ружьё, снайперская, пулемёт', ['r870', 'awm', 'm249']]];
const IDS = GROUPS.flatMap((g) => g[1]), MODES = [['built', 'Собрано'], ['strip', 'Разборка'], ['cycle', 'Цикл']], TOP = new Set(['optic', 'barrel', 'handguard', 'muzzle', 'tactical', 'slide']);
const PEAK = { '556': 165, '545': 163, '762n': 168, '338': 172, '9mm': 160, '45': 157, '357': 165, '12ga': 163 };
const spread = (s) => Math.max(s.moa, s.ammo.spreadMoa ?? 0), root2 = (max) => (x) => Math.sqrt(x / max), lin = (max, min = 0) => (x) => (x - min) / (max - min);
/** key, label, unit, value, bar scale, better: +1 more, -1 less, 0 neither; digits */
const STATS = [
  ['mv', 'Начальная скорость', 'м/с', (s) => s.mv, lin(1000), 1, 0], ['energy', 'Дульная энергия', 'Дж', (s) => s.energy, root2(8000), 1, 0], ['recoil', 'Подброс', '°/выстр', (s) => s.recoil.pitch, root2(6), -1, 2],
  ['moa', 'Рассеивание', 'MOA', spread, root2(16), -1, 1], ['ads', 'Вскидка', 'мс', (s) => s.adsTime * 1000, lin(700), -1, 0], ['mass', 'Масса', 'кг', (s) => s.mass, lin(9), -1, 2],
  ['rpm', 'Темп', 'выстр/мин', (s) => s.rpm, lin(1200), 0, 0], ['mag', 'Магазин', 'патр', (s) => s.magSize, root2(200), 1, 0], ['loud', 'Громкость', 'дБ', (s) => PEAK[s.caliber] + 50 * Math.log10(s.loud) - (s.mv < 330 ? 6 : 0), lin(180, 110), -1, 0],
];
const SHORT = { mv: 'скорость', recoil: 'подброс', moa: 'рассеивание', ads: 'вскидка', mass: 'масса', mag: 'магазин', loud: 'звук' }, EXTRA = [['kick', 'увод вбок', (s) => s.recoil.yaw / s.recoil.pitch], ['sway', 'качание', (s) => s.sway], ['flash', 'вспышка', (s) => s.flash]];
/** the shared part names are generic; these guns call theirs differently */
const CALLED = { m1911: { selector: 'Предохранитель' }, r870: { selector: 'Предохранитель', magazine: 'Трубчатый магазин', lower: 'УСМ' }, awm: { selector: 'Предохранитель' }, m249: { selector: 'Предохранитель' }, scarh: { bolt: 'Затворная рама' }, mp5: { bolt: 'Затворная рама' }, ak74m: { bolt: 'Затворная рама', boltHead: 'Затвор' } };
const signed = (v, d) => (v > 0 ? '+' : '') + num(v, d);

export function createGunsmith(ctx, root) {
  let ui = null, stage = null, sounds = null, id = 'm4a1', L = null, slots = [], slot = 'optic', isOpen = false, stats = null, preview = null, prevOverride = null;
  const loadout = () => ctx.settings.loadouts[id], snd = (n) => (ctx.foley?.ui ? ctx.foley.ui(n) : sounds?.tick()), leave = () => { snd('back'); ctx.setState('play'); };

  function make() {
    root.classList.add('gs'); root.replaceChildren(); const g = el('gs-grid', root); ui = { grid: g };
    const head = el('gs-head', g, 'header'), name = el('gs-name', head, 'h1'), cells = el('gs-cells', head), cell = (k) => { const c = el('', cells); el('gs-k', c, 'span', k); return text(el('', c, 'b')); };
    ui.name = text(name); ui.type = cell('Тип'); ui.cal = cell('Калибр'); ui.origin = cell('Происхождение'); ui.desc = text(el('gs-desc', head, 'p'));
    const acts = el('gs-acts', head), act = (cls, t, key, fn) => { const b = el(`gs-btn ${cls}`, acts, 'button', t); if (key) el('gs-key', b, 'kbd', key); b.type = 'button'; b.onclick = fn; return b; };
    act('', 'Случайно', 'R', () => { snd('click'); random(); }); act('', 'Сбросить', '', () => { snd('back'); reset(); }); ui.take = act('go', 'Взять на рубеж', 'F', take);
    // --- weapons and finish
    const left = el('gs-left', g, 'nav'); left.setAttribute('aria-label', 'Оружие'); const list = el('gs-guns', left); list.dataset.zone = 'guns'; ui.guns = {};
    for (const [title, ids] of GROUPS) { el('gs-group', list, 'h2', title); for (const w of ids) { const b = el('gs-gun', list, 'button'), s = SILHOUETTES?.[w]; b.type = 'button'; const n = el('', b, 'span'); el('', n, 'b', WEAPONS[w].name); el('', n, 'i', CALIBERS[WEAPONS[w].caliber].name.replace(' Magnum', '')); if (s?.d) { const h = 26, k = Math.min(76 / s.w, h / s.h, 0.092 * (WEAPONS[w].sidearm ? 1.35 : 1)); b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 ${s.w} ${s.h}" style="width:calc(var(--u)*${(s.w * k).toFixed(1)});height:calc(var(--u)*${(s.h * k).toFixed(1)})" aria-hidden="true"><path d="${s.d}" fill-rule="evenodd"/></svg>`); } b.onclick = () => pick(w); ui.guns[w] = b; } }
    const fin = el('gs-finish', left), fh = el('gs-row', fin); el('gs-k', fh, 'span', 'Покрытие'); ui.finName = text(el('', fh, 'b')); ui.swatches = el('gs-swatches', fin); ui.swatches.dataset.zone = 'finish';
    const wh = el('gs-row', fin); el('gs-k', wh, 'span', 'Износ'); ui.wearNum = text(el('gs-num', wh, 'b')); const range = ui.wear = el('gs-range', fin, 'input'); Object.assign(range, { type: 'range', min: 0, max: 100, step: 1 }); range.setAttribute('aria-label', 'Износ, проценты'); range.oninput = () => { const w = +range.value / 100; ui.wearNum(`${range.value} %`); range.style.setProperty('--f', w); stage.setWear(w); ctx.settings.setLoadout(id, { wear: w }); };
    // --- the bench
    const mid = ui.stage = el('gs-stage', g); mid.setAttribute('aria-label', 'Верстак: тяните, чтобы повернуть'); const ns = 'http://www.w3.org/2000/svg'; ui.svg = document.createElementNS(ns, 'svg'); ui.svg.classList.add('gs-lines'); ui.svg.setAttribute('aria-hidden', 'true'); mid.appendChild(ui.svg);
    const bar = el('gs-modes', mid); bar.dataset.zone = 'modes'; ui.modes = {}; MODES.forEach(([k, t], i) => { const b = el('', bar, 'button', t); el('gs-key', b, 'kbd', String(i + 1)); b.type = 'button'; b.onclick = () => setMode(k); ui.modes[k] = b; });
    ui.whole = el('gs-whole', mid, 'button', 'Общий вид'); el('gs-key', ui.whole, 'kbd', '0'); ui.whole.type = 'button'; ui.whole.onclick = () => { snd('back'); stage.look(null); mark(); }; ui.busy = flag(el('gs-busy', mid, 'div', 'Сборка')); ui.tags = el('gs-tags', mid);
    const cy = ui.cycle = el('gs-cycle', mid); cy.hidden = true; ui.phases = el('gs-phases', cy, 'ol'); ui.xray = el('gs-xray', cy, 'button', 'Рентген'); el('gs-key', ui.xray, 'kbd', 'X'); ui.xray.type = 'button'; ui.xray.setAttribute('aria-pressed', 'true'); ui.xray.onclick = () => { stage.xray = !stage.xray; ui.xray.setAttribute('aria-pressed', stage.xray); snd('click'); };
    // --- slots
    const right = el('gs-right', g, 'aside'); right.setAttribute('aria-label', 'Комплектация'); ui.slots = el('gs-slots', right); ui.slots.dataset.zone = 'slots'; const oh = el('gs-opthead', right); ui.optTitle = text(el('', oh, 'h2')); ui.optCount = text(el('gs-num', oh, 'span')); ui.opts = el('gs-opts', right); ui.opts.dataset.zone = 'opts'; ui.opts.setAttribute('role', 'radiogroup');
    // --- stat plate
    const plate = el('gs-plate', g, 'section'); plate.setAttribute('aria-label', 'Характеристики'); const sb = el('gs-stats', plate); ui.stats = STATS.map(([, label, unit, , scale]) => { const b = el('gs-stat', sb); el('gs-k', b, 'span', label); const v = el('gs-num', b, 'b'), d = el('gs-delta', b, 'i'); el('gs-unit', b, 'small', unit); const t = el('gs-bar', b); return { v: text(v), d: text(d), de: d, scale, fill: el('fill', t), ghost: el('ghost', t), base: el('base', t), x: 0, g: 0 }; });
    ui.plot = createPlot(ctx, el('gs-plot', plate));
    let over = null; root.addEventListener('pointerover', (e) => { const b = e.target.closest('button:not(:disabled)'); if (b !== over && (over = b)) snd('hover'); });
    pointer(mid); addEventListener('keydown', key, true); ctx.bus.on('resize', () => isOpen && layout());
  }

  /* ---------- data to page ---------- */
  function refresh(all) {
    L = loadout(); stats = computeStats(id, L); preview = null; const w = WEAPONS[id];
    if (all) {
      ui.name(w.name); ui.type(w.type); ui.cal(CALIBERS[w.caliber].name); ui.origin(w.origin); ui.desc(w.desc); for (const k in ui.guns) ui.guns[k].setAttribute('aria-pressed', k === id);
      slots = slotsOf(id).filter((s) => s.slot !== 'finish'); if (!slots.some((s) => s.slot === slot)) slot = slots[0].slot; tags();
      ui.swatches.replaceChildren(...w.finishes.map((k) => { const f = FINISHES[k], b = document.createElement('button'); b.type = 'button'; b.className = `sw ${f.camo ?? ''}`; b.title = f.name; b.setAttribute('aria-label', `Покрытие ${f.name}`); b.style.setProperty('--a', f.receiver); b.style.setProperty('--b', f.furniture === 'wood' ? '#6d3d20' : f.furniture); b.dataset.k = k; b.onclick = () => apply({ finish: k }, 'finish'); return b; }));
    }
    for (const b of ui.swatches.children) b.setAttribute('aria-pressed', b.dataset.k === L.finish); ui.finName(FINISHES[L.finish]?.name ?? ''); const wear = Math.round((L.wear ?? 0.35) * 100); ui.wear.value = wear; ui.wear.style.setProperty('--f', wear / 100); ui.wearNum(`${wear} %`);
    drawSlots(); drawOptions(); paint(); ui.plot.set(stats);
  }
  const blocked = (s) => s === 'muzzle' && WEAPONS[id].parts.barrel?.[L.barrel]?.noMuzzle, valueOf = (s) => (blocked(s.slot) ? 'занято стволом' : s.options.find((o) => o.id === L[s.slot])?.name ?? '—');
  function drawSlots() { const keep = document.activeElement?.dataset?.slot; ui.slots.replaceChildren(...slots.map((s) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.slot = s.slot; b.setAttribute('aria-pressed', s.slot === slot); el('', b, 'span', s.name); el('', b, 'b', valueOf(s)); b.onclick = () => choose(s.slot); return b; })); if (keep) ui.slots.querySelector(`[data-slot="${keep}"]`)?.focus(); }
  function diffs(next, from) {
    const out = []; for (const [k, , unit, get, , better, dg] of STATS) { if (!SHORT[k]) continue; const a = get(from), b = get(next), d = b - a; if (Math.abs(d) < Math.max(1e-3, Math.abs(a) * 0.008)) continue; const abs = k === 'mass' || k === 'mag' || k === 'loud', shown = abs ? signed(d, dg) : signed(d / a * 100, 0); if (/^[+−]?0(,0*)?$/.test(shown)) continue; out.push([SHORT[k], shown + (abs ? ` ${unit}` : ' %'), Math.sign(d) * better, Math.abs(k === 'loud' ? d / 12 : d / a)]); }
    for (const [, n, get] of EXTRA) { const a = get(from), b = get(next), r = b / a - 1; if (Math.abs(r) > 0.02) out.push([n, `${signed(r * 100, 0)} %`, -Math.sign(r), Math.min(0.5, Math.abs(r)) * 0.8]); } return out.sort((a, b) => b[3] - a[3]).slice(0, 4);
  }
  function drawOptions() {
    const s = slots.find((x) => x.slot === slot), at = ui.opts.scrollTop, had = ui.opts.contains(document.activeElement); if (!s) return; ui.optTitle(s.name); ui.optCount(`${s.options.findIndex((o) => o.id === L[slot]) + 1}/${s.options.length}`); const no = blocked(slot);
    ui.opts.replaceChildren(...s.options.map((o) => {
      const b = document.createElement('button'), on = o.id === L[slot] && !no; b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on); b.disabled = !!no; const h = el('t', b); el('box', h, 'i'); el('', h, 'b', o.name); if (on) el('now', h, 'em', 'установлено'); if (o.desc) el('d', b, 'p', o.desc);
      if (!on && !no) { const next = computeStats(id, { ...L, ...fix({ [slot]: o.id }) }), D = diffs(next, stats), c = el('c', b); if (!D.length) el('same', c, 'span', 'без изменений'); for (const [n, val, good] of D) { const x = el(good > 0 ? 'up' : good < 0 ? 'dn' : '', c, 'span', n + ' '); el('', x, 'b', val); } const show = () => { preview = next; paint(); ui.plot.ghost(next); }, hide = () => { if (preview === next) { preview = null; paint(); ui.plot.ghost(null); } }; b.onmouseenter = b.onfocus = show; b.onmouseleave = b.onblur = hide; b.onclick = () => apply({ [slot]: o.id }, slot); }
      return b;
    }));
    if (no) { const p = el('gs-note', null, 'p', 'Интегрированный глушитель занимает дуло. Чтобы ставить насадки, смените ствол.'); ui.opts.prepend(p); }
    ui.opts.scrollTop = at; if (had) ui.opts.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
  }
  function paint() {
    const base = computeStats(id, defaultLoadout(id)), next = preview ?? stats; STATS.forEach(([, , , get, scale, better, dg], i) => { const r = ui.stats[i], a = get(stats), b = get(next), d = b - a, same = !preview || num(a, dg) === num(b, dg); r.v(num(b, dg)); r.d(same ? '' : signed(d, dg)); r.de.className = `gs-delta ${same ? '' : d * better > 0 ? 'up' : d * better < 0 ? 'dn' : ''}`; r.to = clamp(scale(a), 0.004, 1); r.gto = clamp(scale(b), 0.004, 1); r.same = same; r.good = d * better; r.base.style.left = `${clamp(scale(get(base))) * 100}%`; });
  }
  /** choices that need each other: a slip-on barrel has no thread for a muzzle device */
  function fix(p) { const parts = WEAPONS[id].parts.barrel; if (parts?.thread) { if (p.muzzle && p.muzzle !== 'none' && (p.barrel ?? L.barrel) !== 'thread') p.barrel = 'thread'; else if (p.barrel && p.barrel !== 'thread' && (p.muzzle ?? L.muzzle) !== 'none') p.muzzle = 'none'; } return p; }

  /* ---------- actions ---------- */
  let builds = 0; async function rebuild(changed) { const n = ++builds; ui.busy(true); await new Promise((r) => (ctx.manual ? r() : requestAnimationFrame(() => setTimeout(r)))); if (n !== builds) return; await stage.build(id, { ...loadout() }, changed); if (n === builds) ui.busy(false); }
  function apply(patch, changed) { patch = fix(patch); if (Object.entries(patch).every(([k, x]) => L[k] === x)) return; ctx.settings.setLoadout(id, patch); snd('click'); refresh(); stage.wake(); return rebuild(changed === 'finish' || changed === 'ammo' ? null : changed); }
  function pick(w) { if (w === id) return; id = w; snd('equip'); sounds.cloth(); refresh(true); return rebuild(null); }
  function choose(s, quiet) { if (stage.mode !== 'built') setMode('built'); const again = slot === s && stage.focus === s; slot = s; stage.look(again ? null : s); drawSlots(); drawOptions(); ui.opts.scrollTop = 0; mark(); if (!quiet) snd('click'); }
  function setMode(m) { if (m !== stage.mode) { snd('click'); if (m === 'strip') sounds.strip(); } stage.setMode(m); mark(); tags(); }
  function mark() { for (const [k, b] of Object.entries(ui.modes)) b.setAttribute('aria-pressed', k === stage.mode); ui.cycle.hidden = stage.mode !== 'cycle'; for (const t of tagList) t.b.classList.toggle('on', stage.mode === 'built' && t.id === stage.focus), t.line.classList.toggle('on', stage.mode === 'built' && t.id === stage.focus); ui.whole.hidden = !stage.focus; }
  function random() { const p = { wear: Math.round(Math.random() * 90) / 100, finish: WEAPONS[id].finishes[Math.floor(Math.random() * WEAPONS[id].finishes.length)] }; for (const s of slots) p[s.slot] = s.options[Math.floor(Math.random() * s.options.length)].id; if (WEAPONS[id].parts.barrel?.thread && p.muzzle !== 'none') p.barrel = 'thread'; ctx.settings.setLoadout(id, p); sounds.seat(); stage.look(null); refresh(); mark(); return rebuild(null); }
  function reset() { ctx.settings.setLoadout(id, defaultLoadout(id)); sounds.cloth(); stage.look(null); refresh(); mark(); return rebuild(null); }
  async function take() { if (ui.take.disabled) return; ui.take.disabled = true; snd('equip'); sounds.mag(); try { await ctx.handling?.equip?.(id); } catch (e) { console.error('[gunsmith]', e); } ui.take.disabled = false; if (isOpen) ctx.setState('play'); }

  /* ---------- labels tied to the gun ---------- */
  let tagList = [], order = []; const pt = { x: 0, y: 0 }, NS = 'http://www.w3.org/2000/svg';
  function tags() {
    const mode = stage?.mode ?? 'built'; ui.tags.replaceChildren(); ui.svg.replaceChildren(); tagList = []; if (mode === 'cycle' || !stage?.model || stage.model.id !== id) { mark(); return; }
    const src = mode === 'strip' ? stage.parts.map((p) => ({ id: p.id, name: CALLED[id]?.[p.id] ?? p.name, o: () => p.o })) : slots.map((s) => ({ id: s.slot, name: s.name, value: valueOf(s), o: () => stage.anchorOf(s.slot) }));
    const u = unit(), cap = mode === 'strip' ? Math.min(14, Math.floor(box.w / (112 * u)) * 2) : 99;
    for (const s of src.slice(0, cap)) { const b = el(`gs-tag ${s.value ? '' : 'part'}`, ui.tags, s.value ? 'button' : 'div'); el('', b, 'span', s.name); if (s.value) { el('', b, 'b', s.value); b.type = 'button'; b.tabIndex = -1; b.onclick = () => choose(s.id); } const line = document.createElementNS(NS, 'g'), path = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle'); dot.setAttribute('r', 2.6 * u); line.append(path, dot); ui.svg.append(line); tagList.push({ ...s, b, line, path, dot, x: NaN, tx: 0, ax: 0, ay: 0, w: 0, up: s.value ? TOP.has(s.id) : null, last: '' }); }
    for (const t of tagList) { t.w = t.b.offsetWidth; t.h = t.b.offsetHeight; } order = [...tagList]; mark();
  }
  /** keep a row of labels apart while each stays as near its own point as the neighbours allow (pool adjacent violators) */
  const pool = []; function spread1(up, gap) {
    let n = 0, run = 0; for (const t of order) { if (t.up !== up) continue; const g = (pool[n] ??= { sum: 0, n: 0, from: null }); t.shift = run; run += t.w + gap; g.sum = t.ax - t.w / 2 - t.shift; g.n = 1; g.last = t; n++; while (n > 1 && pool[n - 2].sum / pool[n - 2].n > pool[n - 1].sum / pool[n - 1].n) { pool[n - 2].sum += pool[n - 1].sum; pool[n - 2].n += pool[n - 1].n; pool[n - 2].last = pool[n - 1].last; n--; } }
    const lo = 8 * unit(), hi = box.w - lo - (run - gap); let i = 0, left = pool[0]?.n ?? 0; for (const t of order) { if (t.up !== up) continue; if (!left) left = pool[++i].n; t.tx = clamp(pool[i].sum / pool[i].n, lo, Math.max(lo, hi)) + t.shift; left--; }
  }
  function place(dt) {
    if (!tagList.length) return; const u = unit(), gap = 7 * u, strip = stage.mode === 'strip';
    for (const t of tagList) { const o = t.o(); if (o) stage.S && stage.project(o, pt); t.ax = pt.x - box.x; t.ay = pt.y - box.y; }
    if (strip && tagList[0].up === null) { const s = [...tagList].sort((a, b) => a.ay - b.ay); s.forEach((t, i) => (t.up = i < Math.ceil(s.length / 2))); }
    order.sort((a, b) => a.ax - b.ax); spread1(true, gap); spread1(false, gap);
    const y1 = box.top, y2 = box.bottom;
    for (const t of tagList) { t.x = Number.isNaN(t.x) || !dt ? t.tx : damp(t.x, t.tx, 12, dt); const cx = t.x + t.w / 2, y = t.up ? y1 : y2, k = `${t.x.toFixed(1)}|${t.ax.toFixed(1)}|${t.ay.toFixed(1)}`; if (k === t.last) continue; t.last = k; const out = t.ax < 0 || t.ax > box.w || t.ay < 0 || t.ay > box.h; if (out !== t.out) { t.out = out; t.b.classList.toggle('far', out); t.line.style.display = out ? 'none' : ''; } t.b.style.transform = `translate(${t.x.toFixed(1)}px, ${(t.up ? y1 - t.h : y2).toFixed(1)}px)`; const s = t.up ? 1 : -1; t.path.setAttribute('d', `M${cx.toFixed(1)} ${y.toFixed(1)}v${(s * 9 * u).toFixed(1)}L${t.ax.toFixed(1)} ${t.ay.toFixed(1)}`); t.dot.setAttribute('cx', t.ax.toFixed(1)); t.dot.setAttribute('cy', t.ay.toFixed(1)); }
  }

  /* ---------- layout, pointer, keys ---------- */
  const box = { x: 0, y: 0, w: 1, h: 1, top: 0, bottom: 0 }, unit = () => parseFloat(getComputedStyle(ui.grid).getPropertyValue('--px')) || clamp(Math.min(innerWidth / 1280, innerHeight / 720), 0.8, 2.6);
  function layout() { const r = ui.stage.getBoundingClientRect(), u = unit(); Object.assign(box, { x: r.left, y: r.top, w: r.width, h: r.height, top: 46 * u + 33 * u, bottom: r.height - 10 * u - 33 * u }); ui.svg.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`); stage.resize({ x: r.left, y: r.top + box.top + 6 * u, w: r.width, h: box.bottom - box.top - 12 * u, W: innerWidth, H: innerHeight }); tags(); }
  function pointer(n) {
    let b = -1, x = 0, y = 0, at = 0; n.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; b = e.button; x = e.clientX; y = e.clientY; at = performance.now(); stage.dragging = b === 0; stage.rest(); n.setPointerCapture(e.pointerId); n.classList.add('grab'); document.activeElement?.blur?.(); });
    n.addEventListener('pointermove', (e) => { if (b < 0) return; const dx = e.clientX - x, dy = e.clientY - y, now = performance.now(), k = 1.4 / unit(); x = e.clientX; y = e.clientY; if (b === 0 && !e.shiftKey) stage.drag(dx * k, dy * k, (now - at) / 1000); else stage.pan(dx, dy); at = now; });
    const up = () => { if (b >= 0 && performance.now() - at > 70) stage.rest(); b = -1; if (stage) stage.dragging = false; n.classList.remove('grab'); }; n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up); n.addEventListener('lostpointercapture', up);
    n.addEventListener('dblclick', (e) => { if (e.target.closest('button')) return; stage.look(null); mark(); }); n.addEventListener('wheel', (e) => { e.preventDefault(); stage.zoom(clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * 0.0016); }, { passive: false });
  }
  const ZONES = ['guns', 'finish', 'modes', 'slots', 'opts'];
  function key(e) {
    if (!isOpen || e.metaKey || e.ctrlKey || e.altKey) return; const input = e.target?.tagName === 'INPUT', c = e.code;
    if (c === 'Escape' || (input && (c === 'KeyB' || c === 'Tab'))) { e.preventDefault(); e.stopImmediatePropagation(); leave(); return; } // B and Tab outside the slider reach main.js through input.js
    if (e.repeat && !c.startsWith('Arrow')) return;
    const go = { KeyR: () => { snd('click'); random(); }, KeyF: take, KeyX: () => stage.mode === 'cycle' && ui.xray.click(), Digit1: () => setMode('built'), Digit2: () => setMode('strip'), Digit3: () => setMode('cycle'), Digit0: () => { stage.look(null); mark(); }, KeyQ: () => pick(IDS[(IDS.indexOf(id) + 9) % 10]), KeyE: () => pick(IDS[(IDS.indexOf(id) + 1) % 10]) }[c]; if (go) { go(); return; }
    if (!c.startsWith('Arrow')) return; if (input && (c === 'ArrowLeft' || c === 'ArrowRight')) return; e.preventDefault(); const a = document.activeElement, z = a?.closest?.('[data-zone]'), zone = z?.dataset.zone, items = z ? [...z.querySelectorAll('button:not(:disabled)')] : [], i = items.indexOf(a), side = zone === 'finish' || zone === 'modes', step = c === 'ArrowDown' || c === 'ArrowRight' ? 1 : -1;
    const enter = (k) => { const n = root.querySelector(`[data-zone="${k}"]`); (n?.querySelector('[aria-pressed="true"], [aria-checked="true"]') ?? n?.querySelector('button:not(:disabled)'))?.focus(); };
    if (!z && !input) return enter('guns'); if (input) return enter('finish'); const along = side ? c === 'ArrowLeft' || c === 'ArrowRight' : c === 'ArrowUp' || c === 'ArrowDown', next = items[i + step];
    if (along && next) { next.focus(); next.scrollIntoView({ block: 'nearest' }); } else if (along && zone === 'guns' && step > 0) enter('finish'); else if (along && zone === 'slots' && step > 0) enter('opts'); else if (along && zone === 'opts' && step < 0) enter('slots'); else if (zone === 'finish' && c === 'ArrowUp') ui.guns[IDS.at(-1)].focus(); else if (zone === 'finish' && c === 'ArrowDown') ui.wear.focus(); else if (!along || side) { const k = zone === 'finish' ? 0 : ZONES.indexOf(zone), to = { 0: step > 0 ? 'modes' : null, 2: step > 0 ? 'slots' : 'guns', 3: step < 0 ? 'modes' : 'opts', 4: step < 0 ? 'slots' : null }[k]; if (to) enter(to); }
  }

  const api = {
    get stage() { return stage; }, get weapon() { return id; }, pick, apply, choose, setMode, layout,
    open(arg) {
      if (!ui) { make(); sounds = createSounds(ctx); stage = createStage(ctx, { built: (m) => { if (m.id === id) tags(); }, sound: (k, r) => sounds[k]?.(r), phases: (p) => { ui.phases.replaceChildren(...p.map(([n]) => { const li = document.createElement('li'); li.textContent = n; return li; })); }, phase: (i) => [...ui.phases.children].forEach((n, j) => { n.classList.toggle('on', j === i); }), time: (k) => ui.phases.style.setProperty('--k', k.toFixed(3)) }); dress(stage, ctx.renderer); }
      const want = typeof arg === 'string' ? arg : arg?.weapon; id = WEAPONS[want] ? want : WEAPONS[ctx.settings.state.current] ? ctx.settings.state.current : 'm4a1'; isOpen = true; root.hidden = false; ui.busy(false); prevOverride = ctx.pipeline.override ?? null; ctx.pipeline.override = { scene: stage.S.scene, camera: stage.S.camera, exposure: 1, ao: 1 };
      ctx.input?.endFrame?.(); // main.js tests the same key press again later in this tick and would close the armoury at once
      refresh(true); layout(); mark(); if (arg?.slot) slot = arg.slot; api.ready = rebuild(null); return api.ready;
    },
    close() { isOpen = false; builds++; if (ctx.pipeline.override?.scene === stage?.S.scene) ctx.pipeline.override = prevOverride?.scene === stage?.S.scene ? null : prevOverride; document.activeElement?.blur?.(); },
    update(dt) {
      if (!isOpen || !stage) return; stage.update(dt); place(dt);
      for (const r of ui.stats) { const x = damp(r.x, r.to, 14, dt), g = damp(r.g, r.same ? r.to : r.gto, 18, dt); if (Math.abs(x - r.x) + Math.abs(g - r.g) < 1e-5 && r.was === r.same) continue; r.x = x; r.g = g; r.was = r.same; const a = Math.min(x, g), b = Math.max(x, g); r.fill.style.transform = `scaleX(${(r.same ? x : a).toFixed(4)})`; r.ghost.style.left = `${(a * 100).toFixed(2)}%`; r.ghost.style.width = `${((b - a) * 100).toFixed(2)}%`; r.ghost.className = `ghost ${r.same ? '' : r.good > 0 ? 'up' : r.good < 0 ? 'dn' : ''}`; }
    },
  };
  return api;
}
