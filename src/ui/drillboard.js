/**
 * In-game drill picker (M), briefing card and score sheet. Works under pointer lock: keys are taken in the capture phase,
 * before the game input sees them, and only the ones the visible panel needs.
 */
import './drillboard.css';
import { num } from '../game/drill-util.js';
import { WEAPONS } from '../data/weapons.js';
const el = (cls, parent, tag = 'div', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
const NS = 'http://www.w3.org/2000/svg', s = (name, attrs, parent, text) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
/** stencil bridge: a counter that would fall out of a real stencil is tied with a gap */
const stencil = (parent, text, tag = 'h2') => { const h = el('db-st', parent, tag); h.setAttribute('aria-label', text); for (const c of text) /[оО]/.test(c) ? el('cut', h, 'span', c) : h.append(c); return h; };
const keys = (parent, list) => { const f = el('db-keys', parent, 'footer'); for (const [k, t] of list) { const g = el('', f, 'span'); for (const x of [].concat(k)) el('', g, 'kbd', x); g.append(t); } return f; };

export function createDrillboard(ctx, drills) {
  const hud = document.getElementById('hud'), root = el('layer db'); root.hidden = true; hud ? hud.after(root) : document.body.append(root);
  const { bus } = ctx, ui = (n) => ctx.foley?.ui?.(n), list = drills.list; let sel = 0, view = null, last = null, playing = ctx.state === 'play', guard = 0;
  const size = () => root.style.setProperty('--u', `${Math.min(1.8, Math.max(0.8, Math.min(innerWidth / 1600, innerHeight / 900)))}px`); size(); bus.on('resize', size);
  const show = (v) => { const closed = view === 'sheet' && !v; view = v; root.replaceChildren(); root.dataset.view = v ?? ''; root.hidden = !v || !playing; if (closed) drills.settle(); };

  // ------------------------------------------------------------------ picker
  let rows = [], detail = null;
  function open() {
    sel = Math.max(0, list.findIndex((d) => d === (drills.active ?? (last && list.find((x) => x.id === last))))); show('pick'); const p = el('db-pick', root, 'section'); p.setAttribute('aria-label', 'Упражнения');
    const h = el('db-head', p, 'header'); stencil(h, 'Упражнения'); el('', h, 'span', drills.active ? 'идёт упражнение' : 'лучший результат');
    const ol = el('db-list', p, 'ol'); rows = list.map((d, i) => { const li = el('', ol, 'li'); el('n', li, 'b', String(i + 1)); el('nm', li, 'span', i || !drills.active ? d.name : 'Прервать упражнение'); el('best', li, 'b', d.best?.text ?? (i ? '—' : '')); if (drills.active === d) li.classList.add('run'); return li; });
    detail = el('db-detail', p); keys(p, [[['↑', '↓'], 'выбор'], ['Enter', 'начать'], ['1–9', 'сразу'], ['M', 'закрыть']]); mark(); ui('click');
  }
  function mark() {
    rows.forEach((r, i) => r.classList.toggle('sel', i === sel)); const d = list[sel], gun = ctx.handling?.stats?.weapon?.name ?? '', swap = d.id !== 'free' && !d.suits(); detail.replaceChildren();
    el('', detail, 'p', sel === 0 && drills.active ? 'Таймер остановится, результат не сохранится. Мишени вернутся в свободный режим.' : d.brief ?? d.desc); const f = el('db-facts', detail, 'dl'), add = (k, v, c = '') => { const g = el(c, f); el('', g, 'dt', k); el('', g, 'dd', v); };
    for (const [k, v] of d.facts) add(k, v); add('Оружие', swap ? (d.gun ? `${WEAPONS[d.gun].name}, замена` : 'нет подходящей сборки') : WEAPONS[d.gun]?.name ?? gun, 'gun');
  }
  const move = (k) => { sel = (sel + k + list.length) % list.length; mark(); ui('hover'); };
  function go(i) { const d = list[i]; if (!d) return; last = d.id; ui('click'); show(null); drills.start(d.id); }
  const close = () => { if (view === 'pick') ui('back'); show(null); };

  // ------------------------------------------------------------------ briefing
  function brief(d) {
    show('brief'); const p = el('db-brief', root, 'section'); stencil(p, d.name); el('', p, 'p', d.brief); const f = el('db-facts', p, 'dl');
    for (const [k, v] of [...(d.facts ?? []), ['Оружие', WEAPONS[d.weapon]?.name ?? '']]) { const g = el('', f); el('', g, 'dt', k); el('', g, 'dd', v); } keys(p, [['G', 'пропустить'], ['M', 'другое упражнение']]);
  }

  // ------------------------------------------------------------------ score sheet
  function sheet(r) {
    show('sheet'); guard = 0.7; const R = r.results, p = el(`db-sheet g${r.gradeIndex}`, root, 'section'), h = el('db-head', p, 'header'); stencil(h, r.name); el('', h, 'span', R.weaponName);
    const top = el('db-total', p), m = R.text.match(/^([\d,−]+)(.*)$/), t = el('v', top); el('', t, 'b', m ? m[1] : R.text); if (m?.[2]) el('', t, 'span', m[2].trim()); el('unit', t, 'small', R.unit); el('db-grade', top, 'strong', r.grade);
    const c = r.record, rec = el('db-rec', p, 'p'); if (R.note) { rec.classList.add('note'); rec.textContent = R.note; } else if (c.isNew) { rec.classList.add('new'); el('', rec, 'b', c.first ? 'Первый результат записан' : 'Новый рекорд'); if (c.previous) el('', rec, 'span', `прежний ${c.previous}`); } else { rec.append(c.best ? `Рекорд ${c.best}` : 'Рекорда ещё нет'); if (c.best && c.weaponName && c.weaponName !== R.weaponName) el('', rec, 'span', c.weaponName); }
    plot(p, R.plot); const dl = el('db-lines', p, 'dl'); for (const l of R.lines) { const g = el(l.good === false ? 'bad' : l.good ? 'ok' : '', dl); el('', g, 'dt', l.label); el('', g, 'dd', l.value); }
    keys(p, [[['Enter', 'G'], 'закрыть'], ['M', 'ещё раз']]);
  }
  /** all plots share one 520-wide frame */
  function plot(p, d) {
    if (!d) return; const W = 520, box = (h) => s('svg', { viewBox: `0 0 ${W} ${h}`, class: 'db-plot', 'aria-hidden': 'true' }, p);
    if (d.type === 'string' || d.type === 'strings') {
      const S = d.type === 'string' ? [d] : d.rows, H = S.length > 1 ? 34 : 50, g = box(S.length * H + 22), max = Math.max(0.5, ...S.map((x) => Math.max(x.time, ...x.marks.map((m) => m.t)))), step = [0.25, 0.5, 1, 2, 5, 10, 20, 30, 60].find((v) => max / v <= 9) ?? 120, x0 = 8, k = (W - 26) / max, X = (t) => x0 + t * k;
      for (let t = 0; t <= max + 1e-6; t += step) { s('path', { d: `M${X(t)} 4V${S.length * H + 2}`, class: 'grid' }, g); s('text', { x: X(t), y: S.length * H + 18, class: 'tick', 'text-anchor': t ? 'middle' : 'start' }, g, num(t, step < 1 ? (step < 0.5 ? 2 : 1) : 0)); }
      S.forEach((row, i) => { const y = i * H + H - 6; s('path', { d: `M${x0} ${y}H${X(row.time)}`, class: 'axis' }, g); if (row.band) s('rect', { x: X(row.band[0]), y: y - 6, width: Math.max(0, X(row.band[1]) - X(row.band[0])), height: 6, class: 'band' }, g); let lx = -99; for (const m of row.marks) { const x = X(m.t); s('path', { d: `M${x} ${y}V${y - (S.length > 1 ? 12 : 22)}`, class: m.bad ? 'shot bad' : 'shot' }, g); if (x - lx > 12) { s('text', { x, y: y - (S.length > 1 ? 15 : 27), class: m.bad ? 'lab bad' : 'lab', 'text-anchor': 'middle' }, g, m.label); lx = x; } } });
    } else if (d.type === 'table') {
      const D = [50, 75, 100, 150, 200, 250, 300], g = box(D.length * 19 + 4), names = [20, 30], cx = (i) => 46 + i * 11.3 + (i >= 30 ? 14 : i >= 20 ? 7 : 0); D.forEach((m, i) => { const y = i * 19 + 14; s('text', { x: 30, y, class: 'tick', 'text-anchor': 'end' }, g, String(m)); s('path', { d: `M42 ${y + 5}H${W - 4}`, class: 'grid' }, g); });
      for (const n of names) s('path', { d: `M${cx(n) - 5.5} 2V${D.length * 19}`, class: 'axis' }, g);
      d.cells.forEach((c, i) => { const x = cx(i), y = D.indexOf(c.d) * 19 + 3; s('rect', { x: x + (c.hit ? 0 : 0.75), y: y + (c.hit ? 0 : 0.75), width: c.hit ? 8 : 6.5, height: c.hit ? 13 : 11.5, class: c.hit ? 'fig' : 'fig miss' }, g); });
    } else if (d.type === 'gongs') {
      const g = box(92), n = d.rows.length, w = (W - 8) / n; d.rows.forEach((r, i) => { const x = 4 + w * (i + 0.5), rad = r.s * 0.42; s('circle', { cx: x, cy: 34, r: rad, class: r.hit ? 'gong hit' : 'gong' }, g); if (r.first) s('circle', { cx: x, cy: 34, r: 4, class: 'dot' }, g); s('text', { x, y: 76, class: 'lab', 'text-anchor': 'middle' }, g, `${r.d}`); s('text', { x, y: 90, class: 'tick', 'text-anchor': 'middle' }, g, r.hit ? `${r.tries} выстр.` : r.tries ? 'мимо' : 'не дошло'); });
    } else if (d.type === 'group') {
      const g = box(190), ext = Math.max(d.own, ...d.hits.map((h) => Math.max(Math.abs(h.x), Math.abs(h.y)) * 2 + d.hole * 2), 12), k = 172 / ext, cx = 96, cy = 95, unit = [1, 2, 5, 10, 20, 50, 100].find((v) => v * k > 26) ?? 200;
      s('rect', { x: cx - 88, y: cy - 88, width: 176, height: 176, class: 'frame' }, g); s('path', { d: `M${cx - 88} ${cy}h176M${cx} ${cy - 88}v176`, class: 'grid' }, g); const mx = cx + d.cx * k, my = cy - d.cy * k; for (const h of d.hits) { s('circle', { cx: cx + h.x * k, cy: cy - h.y * k, r: Math.max(2.5, d.hole * k), class: 'hole' }, g); s('circle', { cx: cx + h.x * k, cy: cy - h.y * k, r: 2, class: 'pt' }, g); } s('circle', { cx: mx, cy: my, r: Math.max(2, d.own * k / 2), class: 'own' }, g); s('path', { d: `M${mx - 6} ${my}h12M${mx} ${my - 6}v12`, class: 'mean' }, g);
      const L = (y, c, a) => { c(210, y - 4); s('text', { x: 236, y, class: 'txt' }, g, a); }; L(40, (x, y) => s('circle', { cx: x + 6, cy: y, r: 4, class: 'hole' }, g), 'пробоины, перекрестие листа в точке прицеливания'); L(66, (x, y) => s('circle', { cx: x + 6, cy: y, r: 7, class: 'own' }, g), 'что может само оружие (пять выстрелов)'); L(92, (x, y) => s('path', { d: `M${x} ${y}h12M${x + 6} ${y - 6}v12`, class: 'mean' }, g), 'средняя точка попаданий');
      s('path', { d: `M210 166h${unit * k}M210 162v8M${210 + unit * k} 162v8`, class: 'axis' }, g); s('text', { x: 218 + unit * k, y: 170, class: 'tick' }, g, `${unit} мм`);
    }
  }

  // ------------------------------------------------------------------ keys and events
  addEventListener('keydown', (e) => {
    if (!view || !playing || ctx.state !== 'play' || e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return; const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (view === 'pick') { const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code); if (n) { take(); if (!e.repeat && +n[1] >= 1 && +n[1] <= list.length) go(+n[1] - 1); } else if (e.code === 'ArrowDown') { take(); move(1); } else if (e.code === 'ArrowUp') { take(); move(-1); } else if (e.code === 'Enter' || e.code === 'NumpadEnter') { take(); if (!e.repeat) go(sel); } }
    else if (view === 'brief' && e.code === 'KeyG') { take(); drills.skip(); }
    else if (view === 'sheet' && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyG')) { take(); if (guard <= 0 && !e.repeat) { ui('back'); show(null); } }
  }, true);
  bus.on('state', ({ state }) => { playing = state === 'play'; if (!playing && view === 'pick') show(null); root.hidden = !view || !playing; });
  bus.on('drill:start', (d) => { last = d.id; brief(d); });
  bus.on('drill:update', (d) => { if (view === 'brief' && d.phase !== 'brief') show(null); });
  bus.on('drill:end', (d) => { if (d.aborted) { if (view === 'brief') show(null); return; } sheet(d); ui(d.gradeIndex < 3 ? 'success' : 'fail'); });
  return {
    open, close, get view() { return view; },
    update() { if (guard > 0) guard -= ctx.realDt; if (!ctx.input.pressed('drills')) return; if (view === 'pick') close(); else if (view === 'sheet') { if (guard <= 0) drills.start(last); } else open(); },
  };
}
