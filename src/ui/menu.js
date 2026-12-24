import './menu.css';
import './menu-map.css';
import { WEAPONS, WEAPON_ORDER, computeStats } from '../data/weapons.js';
import { CALIBERS } from '../data/calibers.js';
import { ATTACHMENTS } from '../data/attachments.js';
import { DEFAULTS } from '../core/settings.js';
import { MAP_ID, MAPS, mapLabel, travel } from '../maps/maps.js';
import { trajectory } from '../ballistics/solver.js';
import { SILHOUETTES } from './menu-silhouettes.js';
import { ON_MAP, FACTS, KEYS, SETTINGS, TIMES, cap } from './menu-text.js';

const RELOCK = 1300;   // ms: after Esc the browser refuses to capture the mouse again for about this long
const T = ON_MAP[MAP_ID], ARENA = MAPS[MAP_ID].kind === 'PvP', TITLE = MAPS[MAP_ID].title;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ru = (v, d = 0) => v.toFixed(d).replace('.', ',').replace('-', '−');
const pickFacts = (n) => { const pool = [...FACTS]; return Array.from({ length: n }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); };
/** stencil digits: the bridges are cut by a CSS mask, one pattern per shape */
const stencil = (n) => `<span class="m-num" aria-hidden="true">${[...String(n)].map((c) => `<i data-d="${c}">${c}</i>`).join('')}</span>`;
const word = (t) => [...t].map((c) => (c === 'О' ? '<i>О</i>' : c)).join('');
const gunShape = (id) => { const s = SILHOUETTES[id]; return s ? `<svg viewBox="0 0 ${s.w} ${s.h}" style="--w:${(Math.pow(s.w / 1924, 0.55) * 100).toFixed(1)}%" aria-hidden="true"><path fill-rule="evenodd" d="${s.d}"/></svg>` : ''; };

export function createMenu(ctx, root) {
  const { settings, input, bus } = ctx, S = settings.data, $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)];
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const TIME = ctx.map?.timeKey ?? 'time', ui = (n) => ctx.foley?.ui?.(n); let mode = 'boot', page = 'home', shown = true, played = false, lostAt = -1e9, attempt = 0, live = 0, equipTimer = 0, wrap;

  root.innerHTML = `<div class="m" data-mode="boot" data-page="home">
    <div class="m-cover"><ol class="m-rules">${pickFacts(4).map(([n, a, b]) => `<li>${stencil(n)}<p><strong>${a}</strong><span>${b}</span></p></li>`).join('')}</ol></div>
    <div class="m-panel"></div>
    <h1 class="m-title" aria-label="${MAPS[MAP_ID].name}">${word(TITLE)}</h1>
    <ol class="m-log" aria-label="${T.log}">${T.steps.map(([n, d]) => `<li data-step="${n}"><b>${n}</b><span>${d}</span><time></time></li>`).join('')}</ol>
    <div class="m-ruler" role="progressbar" aria-label="Загрузка" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="m-ruler-line"><i class="m-flag"></i></div><output class="m-pct">${stencil(0)}</output></div>
    <nav class="m-nav" aria-label="Меню"></nav>
    <div class="m-pick"><fieldset class="m-time m-map"><legend>Карта</legend><div class="m-seg">${Object.values(MAPS).map((m) => `<label><input type="radio" name="m-map" value="${m.id}"><span>${mapLabel(m.id)}</span></label>`).join('')}</div><small></small></fieldset>
    <fieldset class="m-time"><legend>Время суток</legend><div class="m-seg">${(ctx.map?.times ?? TIMES).map(([v, n]) => `<label><input type="radio" name="m-time" value="${v}"><span>${n}</span></label>`).join('')}</div></fieldset></div>
    <aside class="m-dope" aria-live="off"></aside>
    <fieldset class="m-guns"><legend class="m-sr">Оружие</legend>${WEAPON_ORDER.map((id, i) => { const w = WEAPONS[id]; return `<label data-id="${id}"><input type="radio" name="m-gun" value="${id}"><span class="m-gun">${stencil((i + 1) % 10)}${gunShape(id)}<b>${w.name}</b><em>${CALIBERS[w.caliber].name}</em><small>${w.type}</small></span></label>`; }).join('')}</fieldset>
    <section class="m-page" tabindex="-1"></section>
  </div>`;
  wrap = root.firstElementChild;

  // ------------------------------------------------------------------ boot log
  const t0 = performance.now(); let stepAt = t0, stepName = null;
  const row = (n) => root.querySelector(`[data-step="${CSS.escape(n)}"]`);
  function progress(k, text) {
    const now = performance.now(), old = stepName && row(stepName); if (old) { old.dataset.s = 'done'; old.lastElementChild.textContent = ru((now - stepAt) / 1000, 1) + ' с'; }
    stepName = text; stepAt = now; let r = row(text); if (r) r.dataset.s = 'now';
    const pc = Math.round(k * 100), bar = $('.m-ruler'); bar.style.setProperty('--k', k); bar.setAttribute('aria-valuenow', pc); bar.setAttribute('aria-valuetext', text); $('.m-pct').innerHTML = stencil(pc);
  }

  // ------------------------------------------------------------------ taking the mouse
  bus.on('input:lock', ({ locked }) => { if (!locked) lostAt = performance.now(); catcher(); });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), say = (t) => { const n = $('.m-say'); if (n) n.textContent = t; };
  /** The click may come while the browser still refuses the mouse: count down on the button and retry, never fail silently. */
  async function enter(then) {
    if (touchOnly) return; const my = ++attempt, btn = $('.m-go'), until = performance.now() + 4200; ctx.audio?.start(); say('');
    try {
      // ask at once: only a real Esc makes the browser refuse
      if (!input.locked) { await input.lock(); if (!input.locked) await wait(50); }
      while (my === attempt && ctx.state === 'menu') {
        if (input.locked) { ui('equip'); ctx.setState('play'); then?.(); return; }
        const left = lostAt + RELOCK - performance.now();
        if (left > 0) { btn.dataset.wait = '1'; btn.style.setProperty('--left', left / RELOCK); btn.querySelector('.m-aux').textContent = `мышь через ${ru(left / 1000, 1)} с`; await wait(Math.min(left, 50)); continue; }
        btn.querySelector('.m-aux').textContent = 'беру мышь';
        await input.lock(); if (!input.locked) await wait(120); if (input.locked) continue;
        if (performance.now() > until) { say('Браузер не отдал мышь. Нажмите ещё раз.'); return; }
        await wait(180);
      }
    } finally { if (my === attempt) { delete btn.dataset.wait; if (btn.isConnected) btn.querySelector('.m-aux').textContent = btn.dataset.aux; } }
  }
  // in play without the mouse (back from the gunsmith, or the browser refused): say so, and let Esc reach the pause screen
  const hint = document.createElement('p'); hint.className = 'm-catch'; hint.textContent = 'Щёлкните, чтобы взять оружие'; hint.hidden = true; document.body.append(hint); let hintTimer = 0;
  function catcher() { clearTimeout(hintTimer); hint.hidden = true; if (ctx.state === 'play' && !input.locked && !ctx.test) hintTimer = setTimeout(() => { hint.hidden = ctx.state !== 'play' || input.locked; }, 500); }
  bus.on('state', catcher);

  // ------------------------------------------------------------------ navigation
  const drills = () => ctx.drills?.list ?? [], modeName = () => ({ clean: 'чистая камера', bodycam: 'бодикам', nvg: 'ПНВ' })[S.cameraMode] ?? '';
  const qName = () => ({ low: 'низкое', medium: 'среднее', high: 'высокое', ultra: 'ультра' })[S.quality] ?? '';
  function kitLine() { const L = settings.loadouts[settings.state.current], o = ATTACHMENTS.optic[L.optic], m = ATTACHMENTS.muzzle[L.muzzle]; return [o?.name, L.muzzle !== 'none' && m?.name.toLowerCase()].filter(Boolean).join(', '); }
  function countDrills() { const list = drills().filter((d) => d.id !== 'free'), n = list.length, done = list.filter((d) => best(d)).length; return n ? (done ? `выполнено ${done} из ${n}` : `${n} на выбор`) : 'не готовы'; }
  function nav() {
    const pause = mode === 'pause', items = [];
    if (pause && ctx.drills?.active) items.push(['stop', 'Прервать упражнение', esc(ctx.drills.active.name ?? '')]);
    items.push(['gunsmith', 'Оружейная', esc(kitLine())], ...(ARENA ? [] : [['drills', 'Упражнения', countDrills()]]), ['settings', 'Настройки', `${modeName()}, ${qName()}`], ['keys', 'Управление', 'все клавиши']);
    if (pause && !(ARENA && ctx.net?.active)) items.push(['line', ...T.back]); // in a room that would be a free teleport
    const aux = pause ? '' : WEAPONS[settings.state.current].name;
    $('.m-nav').innerHTML = touchOnly ? '<p class="m-touch"><strong>Нужны мышь и клавиатура</strong>' + T.touch + '</p>'
      : `<button class="m-go" data-go="play" data-aux="${aux}"><b>${pause ? 'Продолжить' : T.go}</b><span class="m-aux">${aux}</span></button><p class="m-say" role="status"></p>` + items.map(([k, n, a]) => `<button data-go="${k}"${page === k ? ' aria-current="page"' : ''}><b>${n}</b><span>${a}</span></button>`).join('');
  }
  function go(k) {
    if (k === 'play') return enter(); attempt++;
    if (k === 'gunsmith') return ctx.setState('gunsmith');
    if (k === 'stop') { ctx.drills.stop?.(); return nav(); }
    if (k === 'line') { ctx.drills?.active && ctx.drills.stop?.(); ctx.targets?.resetAll?.(); home(); return enter(); }
    open(k === page ? 'home' : k);
  }
  const home = () => { if (ctx.net?.home?.()) return; const p = ctx.map.spawn; ctx.player?.teleport(p.x, p.z, p.yaw, 0); };
  function open(p) {
    const from = page; page = p; wrap.dataset.page = p; nav(); const el = $('.m-page'); el.innerHTML = p === 'drills' ? drillsPage() : p === 'settings' ? settingsPage() : p === 'keys' ? keysPage() : ''; el.scrollTop = 0;
    if (p === 'settings') syncSettings(); if (p === 'home') { dope(); if (from !== 'home') $(`[data-go="${from}"]`)?.focus({ preventScroll: true }); } else $(`[data-go="${p}"]`)?.focus({ preventScroll: true });
  }
  const head = (t, extra = '') => `<header><h2>${t}</h2>${extra}<button class="m-back" data-go="${page}"><kbd>Esc</kbd>Назад</button></header>`;

  // ------------------------------------------------------------------ pages
  function best(d) { const b = d.best ?? settings.state.records?.[d.id]; if (b == null || b === false) return ''; if (typeof b === 'object') return esc(b.text ?? b.label ?? (b.time != null ? ru(+b.time, 2) + ' с' : b.score ?? '')); return typeof b === 'number' ? ru(b, Number.isInteger(b) ? 0 : 2) + (d.unit ? ' ' + esc(d.unit) : '') : esc(b); }
  function drillsPage() {
    return head('Упражнения') + (drills().length ? `<ol class="m-drills">${drills().map((d, i, a) => `<li><button data-drill="${esc(d.id)}">${stencil(a[0].id === 'free' ? i : i + 1)}<b>${esc(d.name)}</b><span>${esc(d.desc)}</span><em>${best(d) ? `<small>${esc(d.best?.gradeName ?? 'лучший')}</small>${best(d)}` : ''}${d.weaponHint && d.id !== 'free' ? `<small>${esc(d.weaponHint)}</small>` : ''}</em></button></li>`).join('')}</ol>` : '<p class="m-empty">Список упражнений пуст. Рубеж открыт для свободной стрельбы.</p>');
  }
  function keysPage() {
    const B = input.BINDINGS, keys = (a) => (a[0] === '=' ? [a.slice(1)] : (B[a] ?? []).map(cap)), caps = (list) => list.map((a) => `<span class="m-alt">${keys(a).map((k) => `<kbd>${k}</kbd>`).join('<i>или</i>')}</span>`).join('');
    const group = ([t, rows]) => `<section><h3>${t}</h3><table>${rows.map(([n, a, note]) => `<tr><th scope="row">${n}${note === 'ads' ? (S.toggleAds ? ', нажатием' : ', удержанием') : ''}</th><td>${caps(a)}</td></tr>`).join('')}</table></section>`;
    const guns = `<section class="m-wide"><h3>Выбор оружия</h3><ul>${WEAPON_ORDER.map((id, i) => `<li><kbd>${keys('w' + (i + 1))[0] ?? ''}</kbd>${WEAPONS[id].name}</li>`).join('')}</ul></section>`;
    return head('Управление') + `<div class="m-keys">${KEYS.map(([t, rows]) => group([t === 'Полигон' ? T.group : t, rows.filter(([, a]) => !T.skip.includes(a[0]))])).join('')}${guns}</div>`;
  }
  const control = (r) => {
    const id = 'm-' + r.k.replace('@', '');
    if (r.type === 'range') return `<div class="m-row" data-row="${r.k}"><label for="${id}">${r.label}</label><output for="${id}"></output><input type="range" id="${id}" data-k="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}"></div>`;
    if (r.type === 'check') return `<label class="m-row m-check" data-row="${r.k}"><input type="checkbox" data-k="${r.k}"><span>${r.label}</span></label>`;
    return `<fieldset class="m-row" data-row="${r.k}"><legend>${r.label}</legend><div class="m-seg">${r.options.map(([v, n], i) => `<label><input type="radio" name="${id}" data-k="${r.k}" value="${i}"><span>${n}</span></label>`).join('')}</div></fieldset>`;
  };
  const schema = Object.fromEntries(SETTINGS.flat().flatMap((g) => g.rows).map((r) => [r.k, r]));
  function settingsPage() { return head('Настройки', '<button class="m-reset" data-reset>Вернуть исходные</button>') + `<div class="m-set">${SETTINGS.map((c) => `<div>${c.map((g) => `<section><h3>${g.title}</h3>${g.rows.map(control).join('')}</section>`).join('')}</div>`).join('')}</div>`; }
  function syncSettings() {
    for (const el of $$('.m-page [data-k]')) {
      const r = schema[el.dataset.k], v = r.k === '@fullscreen' ? !!document.fullscreenElement : S[r.k];
      if (r.type === 'range') { el.value = v; el.style.setProperty('--v', (v - r.min) / (r.max - r.min)); const t = r.fmt(+v); el.previousElementSibling.textContent = t; el.setAttribute('aria-valuetext', t); } else if (r.type === 'check') el.checked = !!v !== !!r.invert; else el.checked = r.options[el.value][0] === v;
      if (r.k === 'lens') el.disabled = S.cameraMode !== 'bodycam';
    }
    for (const n of $$('.m-page [data-row]')) { const m = schema[n.dataset.row].mode; n.hidden = !!m && !m.includes(S.cameraMode); }
  }
  function change(el) {
    const r = schema[el.dataset.k]; if (r.k === '@fullscreen') { (el.checked ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.())?.catch?.(syncSettings); return; }
    if (r.k === 'volume' || r.k === 'ambience') ctx.audio?.start(); settings.set(r.k, r.type === 'range' ? +el.value : r.type === 'check' ? el.checked !== !!r.invert : r.options[el.value][0]);
  }

  // ------------------------------------------------------------------ range card: real numbers from the same solver the bullets use
  function dope() {
    const id = settings.state.current, s = computeStats(id, settings.loadouts[id]), zero = ctx.handling?.id === id ? ctx.handling.zero : s.zero, tr = new Map(trajectory(s, { zero, max: 800, step: 5 }).map((p) => [p.d, p]));
    $('.m-dope').innerHTML = `<h2>${s.weapon.name}</h2><p>${CALIBERS[s.caliber].name}, ${s.ammo.name}</p>
      <dl><div><dt>Масса</dt><dd>${ru(s.mass, 1)} кг</dd></div><div><dt>Магазин</dt><dd>${s.magSize}</dd></div><div><dt>Темп</dt><dd>${s.rpm}/мин</dd></div><div><dt>Кучность</dt><dd>${ru(s.moa, 1)} MOA</dd></div></dl>
      ${!ctx.map.markers.length ? '' : `<table><thead><tr><th scope="col">м</th><th scope="col">поправка, MIL</th><th scope="col">м/с</th></tr></thead><tbody>${ctx.map.markers.map((d) => { const p = tr.get(d), up = p && -p.drop / d * 1000; return `<tr${d === zero ? ' class="m-zero"' : ''}><th scope="row">${d}</th><td>${p ? (Math.abs(up) < 0.05 ? '0,0' : (up > 0 ? '+' : '') + ru(up, 1)) : 'не долетает'}</td><td>${p ? Math.round(p.v) : ''}</td></tr>`; }).join('')}</tbody></table>`}`;
  }
  function pick(id) {
    if (!WEAPONS[id] || !ctx.handling) return; settings.setCurrent(id); sync(); clearTimeout(equipTimer);
    equipTimer = setTimeout(async () => { const el = $(`.m-guns [data-id="${id}"]`); el.dataset.busy = ''; await wait(30); await ctx.handling.equip(id); delete el.dataset.busy; if (settings.state.current === id && ctx.handling.id && ctx.handling.id !== id) { settings.setCurrent(ctx.handling.id); sync(); say(`${WEAPONS[id].name}: не удалось собрать.`); } }, 140);
  }
  function sync() { const g = $(`.m-guns input[value="${settings.state.current}"]`); if (g) g.checked = true; const t = $(`.m-time input[value="${S[TIME] ?? ctx.map?.time ?? S.time}"]`); if (t) t.checked = true; maps(); nav(); if (page === 'home') dope(); if (page === 'settings') syncSettings(); }

  function maps() { const busy = !!ctx.net?.active; for (const i of $$('.m-map input')) { i.checked = i.value === MAP_ID; i.disabled = busy && !i.checked; } $('.m-map small').textContent = busy ? 'Чтобы сменить карту, выйдите из комнаты.' : ''; }
  bus.on('net:state', () => { if (shown && mode !== 'boot') { maps(); nav(); } });

  // ------------------------------------------------------------------ input
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.go !== 'play') ui(b.classList.contains('m-back') ? 'back' : 'click');
    if (b.dataset.go) go(b.dataset.go); else if (b.dataset.drill) { const id = b.dataset.drill; enter(() => ctx.drills.start(id)); } else if ('reset' in b.dataset) { for (const k in schema) if (k in DEFAULTS) settings.set(k, DEFAULTS[k]); syncSettings(); }
  });
  root.addEventListener('input', (e) => { const el = e.target; if (el.dataset.k) change(el); else if (el.name === 'm-map') { if (el.value !== MAP_ID) travel(el.value); } else if (el.name === 'm-time') settings.set(TIME, el.value); else if (el.name === 'm-gun') pick(el.value); if (el.type === 'radio' || el.type === 'checkbox') ui(el.name === 'm-gun' ? 'equip' : 'click'); });
  let over = null; root.addEventListener('pointerover', (e) => { const n = e.target.closest('button, label:has(input[type=radio], input[type=checkbox])'); if (n !== over && (over = n) && mode !== 'boot') ui('hover'); });
  bus.on('settings:change', () => { if (shown && page === 'settings') { syncSettings(); const a = $('[data-go="settings"] span'); if (a) a.textContent = `${modeName()}, ${qName()}`; } });
  document.addEventListener('fullscreenchange', () => { if (page === 'settings') syncSettings(); });
  // Capture phase: while the menu is up its keys must not reach the game (which also swallows Tab).
  addEventListener('keydown', (e) => {
    if (!shown) { if (e.code === 'Escape' && ctx.state === 'play' && !input.locked && !ctx.test) ctx.setState('menu', 'pause'); return; }
    e.stopPropagation(); if (mode === 'boot' || e.metaKey || e.ctrlKey || e.altKey) return; const a = document.activeElement, free = !root.contains(a) || a === $('.m-page');
    if (e.code === 'Escape') { if (page !== 'home') { e.preventDefault(); ui('back'); open('home'); } return; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat && (free || a.tagName === 'INPUT')) { e.preventDefault(); if (a.type === 'checkbox') a.click(); else go('play'); return; }
    if (/^Digit\d$/.test(e.code) && page === 'home') { ui('equip'); pick(WEAPON_ORDER[(+e.code[5] + 9) % 10]); return; }
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { const list = a?.closest?.('.m-drills') ? $$('.m-drills button') : $$('.m-nav button'); if (!free && !list.includes(a)) return; e.preventDefault(); const i = list.indexOf(a), n = list.length; list[i < 0 ? 0 : (i + (e.code === 'ArrowDown' ? 1 : n - 1)) % n]?.focus(); }
    if (e.code === 'ArrowRight' && a?.closest?.('.m-nav') && page !== 'home') { e.preventDefault(); $('.m-page .m-drills button, .m-page input:not(:disabled)')?.focus(); }
  }, true);

  // ------------------------------------------------------------------ the start screen is a live view: breathing, the draw animation, wind. A pause stays frozen.
  function simulate() {
    let last = 0; const my = ++live;
    const frame = (now) => {
      if (my !== live) return; requestAnimationFrame(frame); const dt = last ? Math.min(Math.max(0, now - last) / 1000, 0.05) : 0; last = now; if (!dt || ctx.manual || ctx.state !== 'menu') return;
      try { ctx.time += dt; ctx.player.update(dt); ctx.handling.update(dt); ctx.world.update(dt); ctx.env?.update(dt); } catch (e) { live++; console.error('[menu] live view stopped', e); }
    };
    requestAnimationFrame(frame);
  }

  progress(0, '');
  return {
    show(visible, m) {
      if (!visible) { if (mode === 'start' && !ctx.net?.active) home(); if (ctx.state === 'play') played = true; live++; shown = false; root.hidden = true; delete wrap.dataset.reveal; return; }
      mode = m ?? (played ? 'pause' : 'start'); shown = true; root.hidden = false; const boot = wrap.dataset.mode === 'boot'; if (boot) wrap.dataset.reveal = ''; wrap.dataset.mode = mode; attempt++;
      const h = $('.m-title'), t = mode === 'pause' ? 'ПАУЗА' : TITLE; h.innerHTML = word(t); h.setAttribute('aria-label', t[0] + t.slice(1).toLowerCase());
      page = 'home'; wrap.dataset.page = 'home'; $('.m-page').innerHTML = ''; sync(); document.activeElement?.blur?.();
      if (mode === 'start' && ctx.player && !ctx.test) { const V = ctx.map.view; ctx.player.teleport(V.x, V.z, V.yaw, V.pitch); simulate(); }
    },
    progress,
  };
}
