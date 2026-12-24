/** Which map this page is, and how rooms, links and reloads name it. Knows nothing about the game: it runs before anything loads. */
export const MAPS = {
  range: { id: 'range', name: 'Полигон', title: 'ПОЛИГОН', kind: 'стрельбище' },
  bazaar: { id: 'bazaar', name: 'Базар', title: 'БАЗАР', kind: 'PvP' },
};
const Q = new URLSearchParams(location.search), GO = 'poligon.go';
export const MAP_ID = Q.get('map') === 'bazaar' ? 'bazaar' : 'range';
/** the first letter of a room code is its map: B is the bazaar, everything else the range */
export const mapOfCode = (code) => (/^b/i.test(code ?? '') ? 'bazaar' : 'range');
export const mapLabel = (id) => (MAPS[id].kind === 'PvP' ? `${MAPS[id].name}, PvP` : MAPS[id].name);
/** what is sent to a friend: no test or display parameters of the sender */
export const inviteUrl = (code) => `${location.origin}${location.pathname}${mapOfCode(code) === 'bazaar' ? '?map=bazaar' : ''}#room=${code}`;

/** Leaves for the other map, keeping every other query parameter. code: stays in the address as an invitation; go: {create:true} or {join:code} is done as soon as the new page is ready. */
export function travel(id, { code = '', go = null } = {}) {
  const u = new URL(location.href); if (id === 'range') u.searchParams.delete('map'); else u.searchParams.set('map', id); u.hash = code ? `room=${code}` : '';
  try { if (go) sessionStorage.setItem(GO, JSON.stringify({ ...go, map: id, at: Date.now() })); else sessionStorage.removeItem(GO); } catch { /* blocked storage: the invitation in the address still works */ }
  location.replace(u.href);
}
/** the errand left by travel(), once */
export function takeErrand() {
  try { const o = JSON.parse(sessionStorage.getItem(GO) ?? 'null'); sessionStorage.removeItem(GO); return o && o.map === MAP_ID && Date.now() - o.at < 60000 ? o : null; } catch { return null; }
}
/** An invitation for the other map opened on this one: go there and never come back to the caller. */
export function settleMap() {
  const code = location.hash.match(/^#room=([a-z0-9]{6})$/i)?.[1]; if (!code || mapOfCode(code) === MAP_ID) return;
  travel(mapOfCode(code), { code }); return new Promise(() => {});
}
