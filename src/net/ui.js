/** Multiplayer overlay: lobby block and invite prompt over the menu, health, feed, tags, scoreboard and death screen in play. Own root, nothing in src/ui is touched. */
import './ui.css';
import { Vector3 } from 'three';
import { el, svg, text, flag, pulse, num, metres } from '../ui/hud-util.js';
import { MAP_ID, MAPS, mapOfCode, mapLabel, inviteUrl, travel } from '../maps/maps.js';
import { WEAPONS } from '../data/weapons.js';

const MAX = 8, NICK = 'poligon.nick', TAG_FAR = 60, TAG_COS = Math.cos(4 * Math.PI / 180), HEAD = [1.95, 1.45, 0.75], RESPAWN = 3000;
const ZONE = { head: 'голова', torso: 'корпус', limb: 'конечность' };
const SAY = {
  connecting: 'Соединяюсь…', waiting: 'Комната открыта, ждём игроков. Отправьте им ссылку.',
  failed: 'Прямое соединение не прошло: мешает NAT или брандмауэр. Попробуйте другую сеть, например раздачу с телефона.',
  relay: 'Серверы поиска игроков не отвечают. Проверьте интернет или попробуйте позже.', badcode: 'Такого кода не бывает: в нём нет букв I и O и цифр 0 и 1.',
  full: `В комнате уже ${MAX} игроков, мест нет.`, version: 'Версии игры не совпадают. Обновите страницу у всех игроков.',
};
const norm = (s = '') => (s === 'relay' || s === 'badcode' ? s : /fail|err|nat/.test(s) ? 'failed' : /full/.test(s) ? 'full' : /version|mismatch/.test(s) ? 'version' : /connecting|joining/.test(s) ? 'connecting' : '');
const EN = 'qwertyuiopasdfghjklzxcvbnm', RU = 'йцукенгшщзфывапролдячсмить';
/** code typed on a Russian layout, or a whole pasted link */
const cleanCode = (s) => (s.match(/room=([a-z0-9]{6})/i)?.[1] ?? s).toLowerCase().replace(/[а-я]/g, (c) => EN[RU.indexOf(c)] ?? '').replace(/[^a-z0-9]/g, '').slice(0, 6).toUpperCase();
const cleanNick = (s) => [...String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 14).join('').trim();
const hashCode = () => location.hash.match(/^#room=([a-z0-9]{6})$/i)?.[1].toUpperCase() ?? '';
const css = (c) => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c?.isColor ? '#' + c.getHexString() : c || '');
const store = { get() { try { return localStorage.getItem(NICK) ?? ''; } catch { return ''; } }, set(v) { try { localStorage.setItem(NICK, v); } catch { /* private mode */ } } };

export function createNetUi(ctx, net) {
  const { bus } = ctx, root = el('nu', document.body), names = new Map(), snd = (n) => ctx.foley?.ui?.(n);
  const btn = (cls, p, t, fn) => { const b = el(cls, p, 'button', t); b.type = 'button'; b.onclick = () => { snd('click'); fn(); }; b.onpointerenter = () => snd('hover'); return b; };
  const field = (p, label, cls = '') => { const l = el('nu-field', p, 'label'); el('', l, 'span', label); const i = el(cls, l, 'input'); i.autocomplete = 'off'; i.spellcheck = false; return i; };
  const me = () => net.me ?? {}, mine = (id) => id != null && id === me().id, who = (id) => (mine(id) ? me().nick : net.peers?.get(id)?.nick ?? names.get(id)) || 'Игрок';
  const say = (t) => bus.emit('toast', { text: t, kind: 'hint' });
  let status = '', code = '', invite = hashCode(), nick = cleanNick(store.get()) || `Стрелок ${10 + Math.floor(Math.random() * 90)}`;

  /** pooled player rows shared by the lobby and the scoreboard */
  function table(parent, full) {
    const rows = Array.from({ length: MAX }, () => { const r = el('nu-row', parent, 'li'), chip = el('', r, 'i'), o = { r, chip, c: null, name: text(el('nu-nm', r, 'span')), me: flag(r, 'me', false), dim: flag(r, 'dim', false) }; if (full) { o.k = text(el('', r, 'b')); o.d = text(el('', r, 'b')); } o.ping = text(el('nu-ping', r, 'b')); r.hidden = true; return o; });
    return () => {
      const list = [me(), ...(net.peers?.values() ?? [])]; if (full) list.sort((a, b) => (b.kills || 0) - (a.kills || 0) || (a.deaths || 0) - (b.deaths || 0));
      rows.forEach((o, i) => {
        const p = list[i]; o.r.hidden = !p; if (!p) return; const self = p === me(), c = css(p.color); if (c !== o.c) { o.c = c; o.chip.style.background = c; }
        o.name(p.nick || 'Игрок'); o.me(self); o.dim(!self && !!p.away); if (full) { o.k(String(p.kills || 0)); o.d(String(p.deaths || 0)); }
        o.ping(self ? 'вы' : p.away ? 'пауза' : p.rtt > 0 && p.rtt < 1e5 ? `${Math.round(p.rtt)} мс` : '…');
      });
    };
  }

  // ------------------------------------------------------------------ lobby
  const lobby = el('nu-lobby', root, 'section'); lobby.setAttribute('aria-label', 'Играть вместе');
  const title = text(el('', lobby, 'h2')), out = el('nu-out', lobby), inside = el('nu-in', lobby);
  const nickIn = field(out, 'Имя'); nickIn.value = nick;
  // the map of the new room: this one unless chosen otherwise; the other one costs a reload
  let where = MAP_ID; const maps = el('nu-maps', out, 'fieldset'); el('', maps, 'legend', 'Карта комнаты'); for (const m of Object.values(MAPS)) { const l = el('', maps, 'label'), i = el('', l, 'input'); i.type = 'radio'; i.name = 'nu-map'; i.value = m.id; i.checked = m.id === MAP_ID; i.onchange = () => { snd('click'); where = m.id; }; el('', l, 'span', mapLabel(m.id)); }
  const make = btn('nu-btn', out, 'Создать комнату', () => { if (where === MAP_ID) join(); else { setNick(nickIn.value); net.create(where).catch(() => {}); } });
  const form = el('nu-join', out, 'form'), codeIn = field(form, 'Код комнаты', 'nu-code'), enter = el('nu-btn', form, 'button', 'Войти');
  const codeBig = text(el('nu-big', inside, 'b')), copy = btn('nu-btn', inside, 'Скопировать ссылку', async () => {
    try { await navigator.clipboard.writeText(link()); copy.textContent = 'Ссылка скопирована'; } catch { copy.textContent = 'Скопируйте адрес страницы'; } clearTimeout(copy.t); copy.t = setTimeout(() => { copy.textContent = 'Скопировать ссылку'; }, 2500);
  });
  const roomMap = text(el('nu-map', inside, 'p')); roomMap(`Карта: ${mapLabel(MAP_ID)}`);
  const lobbyRows = table(el('nu-list', inside, 'ol')); const quit = btn('nu-btn nu-quit', inside, 'Выйти', () => { net.leave?.(); setHash(''); });
  const stat = el('nu-stat', lobby, 'p'), statT = text(stat), bad = flag(stat, 'bad', false); stat.setAttribute('role', 'status');
  el('nu-note', lobby, 'p', 'Соединение прямое: браузеры игроков видят IP\u2060-\u2060адреса друг друга.');
  const OWN = MAP_ID === 'range' ? 'Мишени и упражнения у каждого свои.' : 'Безопасных мест на карте нет. Каждый сам за себя.'; el('nu-note', lobby, 'p', OWN);

  const ask = el('nu-ask', root, 'form'); ask.setAttribute('aria-label', 'Приглашение'); el('', ask, 'h2', 'Вас зовут в комнату'); const askCode = text(el('nu-big', ask, 'b')), askMap = text(el('nu-map', ask, 'p')), askNick = field(ask, 'Имя'); askNick.value = nick;
  const askGo = el('nu-go', ask, 'button', 'Войти в комнату'); btn('nu-later', ask, 'Играть одному', () => dismiss()); el('nu-note', ask, 'p', 'Соединение прямое: браузеры игроков видят IP\u2060-\u2060адреса друг друга. ' + OWN);

  const link = () => inviteUrl(code);
  const setHash = (c) => { if (hashCode() !== c) history.replaceState(history.state, '', location.pathname + location.search + (c ? `#room=${c}` : '')); };
  const setNick = (v) => { nick = cleanNick(v) || nick; nickIn.value = askNick.value = nick; store.set(nick); if (net.me) net.me.nick = nick; };
  const dismiss = () => { invite = ''; setHash(''); render(); };
  async function join(c) { setNick(invite ? askNick.value : nickIn.value); invite = ''; code = c ?? ''; if (c) codeIn.value = c; enter.disabled = codeIn.value.length < 6; status = 'connecting'; render(); try { await net.join(c); } catch (e) { if (e?.code === 'left') return; /* cancelled, maybe already joining another room */ console.warn('[net]', e); if (status === 'connecting') { status = norm(String(e?.code ?? e?.message ?? '').toLowerCase()) || 'failed'; render(); } } }
  for (const i of [nickIn, askNick]) i.onchange = () => setNick(i.value);
  codeIn.placeholder = 'ABC234'; codeIn.oninput = () => { const v = cleanCode(codeIn.value); if (v !== codeIn.value) codeIn.value = v; enter.disabled = v.length < 6; }; enter.disabled = true;
  form.onsubmit = (e) => { e.preventDefault(); if (codeIn.value.length === 6) { snd('click'); join(codeIn.value); } }; ask.onsubmit = (e) => { e.preventDefault(); snd('equip'); join(invite); };
  root.addEventListener('contextmenu', (e) => e.stopPropagation()); // the game blocks it everywhere; inputs need «Вставить»
  addEventListener('hashchange', () => { const c = hashCode(); if (!c || c === code || net.active) return; if (mapOfCode(c) !== MAP_ID) return travel(mapOfCode(c), { code: c }); { invite = c; render(); focusAsk(); } });
  const focusAsk = () => { if (invite && ctx.state === 'menu') askGo.focus({ preventScroll: true }); };

  /** what the player should read right now: a problem wins over the plain count */
  const phase = () => status || (net.active ? (net.peers?.size ? 'connected' : 'waiting') : '');
  function render() {
    const p = phase(), busy = p === 'connecting', room = net.active || busy; ask.hidden = !invite; lobby.hidden = !!invite; askCode(invite); askMap(`Карта: ${mapLabel(mapOfCode(invite))}`); inside.hidden = !room; out.hidden = room; title(room ? 'Комната' : 'Играть вместе');
    codeBig(code || '······'); copy.disabled = !code; quit.textContent = busy ? 'Отменить' : 'Выйти'; const n = net.peers?.size ?? 0;
    statT(p === 'connected' ? `На связи ${n + 1} из ${MAX}.` : SAY[p] ?? ''); bad(p in SAY && !busy && p !== 'waiting'); if (room) lobbyRows();
  }

  // ------------------------------------------------------------------ in play
  const hud = el('nu-hud', root), hpBox = el('nu-hp', hud), hpN = text(el('', hpBox, 'b')), hpBar = el('', el('nu-bar', hpBox), 'i'), hpLow = flag(hpBox, 'low', false), hpFull = flag(hpBox, 'shift', false), ping = text(el('nu-lag', hpBox, 'span'));
  const mark = svg('nu-mark', hud, '-30 -30 60 60', ['#0d0e0c', '#e4e0d2'].map((c, i) => `<path d="M-17-17l8 8M17-17l-8 8M-17 17l8-8M17 17l-8-8" fill="none" stroke="${c}" stroke-width="${i ? 2 : 4.4}"/>`).join(''));
  const dirs = Array.from({ length: 4 }, () => ({ e: svg('nu-dir', hud, '-150 -150 300 300', '<path d="M-34-119A124 124 0 0 1 34-119" fill="none" stroke="#0d0e0c" stroke-width="10"/><path d="M-33-119A124 124 0 0 1 33-119" fill="none" stroke="#ff5a1f" stroke-width="6"/>'), t: 0, x: 0, z: 0 })); let dirI = 0;
  const feed = el('nu-feed', hud), lines = [], tag = el('nu-tag', hud), tagT = text(tag), tagOn = flag(tag, 'on', false);
  const dead = el('nu-dead', hud, 'section'); const deadBy = text(el('nu-dim', dead, 'span')); const deadWho = text(el('', dead, 'h2')), deadHow = text(el('nu-how', dead, 'p')), deadT = text(el('nu-cnt', dead, 'p')); dead.hidden = true;
  const board = el('nu-board', hud, 'section'); { const h = el('nu-row nu-top', board); el('', h, 'i'); for (const t of ['Игрок', 'Убийства', 'Смерти', 'Пинг']) el('', h, 'span', t); } const boardRows = table(el('', board, 'ol'), true), boardOn = (b) => { if (board.hidden === !b) return; board.hidden = !b; if (b) boardRows(); }; board.hidden = true;
  let slow = 0, tagClock = 0, target = null, down = false, diedAt = 0, hp = -1, safeSaid = false, last = null; const a = new Vector3(), look = new Vector3(), v = new Vector3();

  function line(...parts) { const e = el('nu-line', feed); for (const [t, cls] of parts) if (t) el(cls ?? '', e, 'span', t); lines.push({ e, t: 6 }); if (lines.length > 5) lines.shift().e.remove(); }
  const how = (k) => [Number.isFinite(k.distance) && `${metres(k.distance)} м`, ZONE[k.zone]].filter(Boolean).join(', '), gun = (id) => (Object.hasOwn(WEAPONS, id ?? '') ? WEAPONS[id].name : '');
  const fillDeath = (by) => { const k = last && mine(last.victim) ? last : { killer: by }; const known = k.killer != null && !mine(k.killer); deadBy(known ? 'Вас убил игрок' : ''); deadWho(known ? who(k.killer) : 'Вы погибли'); deadHow([gun(k.weapon), how(k)].filter(Boolean).join(', ')); };
  const endDeath = () => { down = false; dead.hidden = true; last = null; };
  bus.on('net:state', (s) => { const was = net.active || !!code; if (s.code) code = s.code; status = norm(s.status); if (s.active) { setHash(code); invite = ''; } else if (!status) { code = ''; endDeath(); boardOn(false); for (const l of lines.splice(0)) l.e.remove(); } if (ctx.state === 'play' && was && SAY[status] && status !== 'connecting') say(SAY[status]); render(); });
  bus.on('net:join', ({ id, nick: n }) => { names.set(id, n); line([who(id), 'nu-nm'], ['в комнате', 'nu-dim']); render(); });
  bus.on('net:leave', ({ id, nick: n }) => { if (n) names.set(id, n); if (target?.id === id) target = null; line([who(id), 'nu-nm'], ['вышел', 'nu-dim']); names.delete(id); render(); });
  bus.on('net:hurt', ({ from }) => { const p = net.peers.get(from)?.pose; if (!p) return; const d = dirs[dirI++ % dirs.length]; d.t = 1.6; d.x = p.x; d.z = p.z; });
  bus.on('net:hit', (h) => {
    if (h.to == null || mine(h.to)) return; mark.classList.toggle('kill', !!h.kill); pulse(mark, 'go');
  });
  bus.on('net:kill', (k) => { const self = mine(k.killer) || mine(k.victim); line([who(k.killer), mine(k.killer) ? 'nu-nm nu-self' : 'nu-nm'], [gun(k.weapon) || 'убил', 'nu-dim'], [who(k.victim), mine(k.victim) ? 'nu-nm nu-self' : 'nu-nm'], [how(k), 'nu-dim']); if (self) lines.at(-1).e.classList.add('own'); if (mine(k.victim)) { last = k; if (down) fillDeath(k.killer); } });
  bus.on('net:death', ({ by } = {}) => { down = true; diedAt = performance.now(); fillDeath(by); dead.hidden = false; });
  bus.on('net:respawn', (e) => { if (e?.id == null || mine(e.id)) endDeath(); });
  bus.on('state', ({ state }) => { if (state !== 'play') boardOn(false); else if (net.active) safeHint(); if (state === 'menu') { render(); focusAsk(); } });
  const safeHint = () => { if (!safeSaid && me().safe && ctx.state === 'play') { safeSaid = true; say('Безопасная зона: у навеса игроки не ранят друг друга. Дальше по полю огонь боевой.'); } };

  addEventListener('blur', () => boardOn(false));
  /** called by index.js before the menu's own capture listener: typing a code must not pick a gun, Tab must not open the gunsmith */
  const key = (e) => {
    const own = root.contains(e.target);
    if (e.code === 'Tab' && ctx.state === 'play' && net.active && !e.metaKey) { e.preventDefault(); e.stopImmediatePropagation(); boardOn(e.type === 'keydown'); return; }
    if (!own || e.type === 'keyup') return; e.stopImmediatePropagation(); if (e.code === 'Escape') { e.preventDefault(); if (invite) dismiss(); else e.target.blur(); }
  };

  /** the player nearest to the crosshair, if nothing solid is in between */
  function pickTag() {
    target = null; if (ctx.hud?.mode === 'off') return; const o = ctx.camera.position; ctx.camera.getWorldDirection(look); let best = TAG_COS, far = 0;
    for (const p of net.peers.values()) { const q = p.pose; if (!q || p.alive === false || q.alive === false) continue; v.set(q.x, q.y + HEAD[q.stance | 0] * 0.8, q.z).sub(o); const d = v.length(); if (d > TAG_FAR || d < 0.3) continue; const c = v.dot(look) / d; if (c > best) { best = c; far = d; target = p; a.copy(v).divideScalar(d); } }
    if (target && ctx.world?.raycast(o, a, far - 0.4, (m) => m.userData.zone === undefined)) target = null;
  }
  function placeTag() {
    const q = target?.pose; if (!q) return tagOn(false); v.set(q.x, q.y + HEAD[q.stance | 0], q.z).project(ctx.camera); if (v.z > 1) return tagOn(false);
    tagT(target.nick || 'Игрок'); tag.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; tagOn(true);
  }
  const hudOn = flag(hud, 'on', false), hudOff = flag(hud, 'off', false);
  render();
  return {
    root, key,
    /** what the reload from the other map was for */
    errand(go) { if (go.join) join(go.join); else if (go.create) join(); },
    update(dt) {
      const play = net.active && ctx.state === 'play'; hudOn(play); const tick = (slow -= dt) <= 0; if (tick) slow = 0.4;
      if (!net.active) return; if (ctx.state === 'menu' && tick) render();
      if (down) { const t = (diedAt + RESPAWN - performance.now()) / 1000; deadT(t > 0 ? `Возвращение через ${num(t, 1)} с` : 'Возвращение…'); }
      for (let i = lines.length - 1; i >= 0; i--) if ((lines[i].t -= dt) <= 0) lines.splice(i, 1)[0].e.remove();
      if (!play) return; const m = me(), h = Math.max(0, Math.ceil(m.hp ?? 100)); if (h !== hp) { hp = h; hpN(String(h)); hpBar.style.transform = `scaleX(${Math.min(1, h / 100)})`; hpLow(h <= 35); }
      if (tick) { let worst = 0; for (const p of net.peers.values()) if (p.rtt > worst && p.rtt < 1e5) worst = p.rtt; ping(!net.peers.size ? 'ждём игроков' : worst ? `пинг ${Math.round(worst)} мс` : 'соединение…'); hudOff(ctx.hud?.mode === 'off'); hpFull(ctx.hud?.mode === 'full'); if (!board.hidden) boardRows(); safeHint(); }
      for (const d of dirs) if (d.t > 0) { d.t -= dt; const p = ctx.player; d.e.style.opacity = Math.max(0, Math.min(1, d.t)); d.e.style.transform = `rotate(${(Math.atan2(d.x - p.position.x, p.position.z - d.z) + p.yaw).toFixed(3)}rad)`; }
      if ((tagClock -= dt) <= 0) { tagClock = 0.1; pickTag(); } placeTag();
    },
  };
}
