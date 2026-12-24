export const CODE = /^[A-HJ-NP-Z2-9]{6}$/;
export const MAPS = {
  range: { id: 'range', name: 'Полигон', title: 'ПОЛИГОН', kind: 'стрельбище' },
  bazaar: { id: 'bazaar', name: 'Базар', title: 'БАЗАР', kind: 'PvP' },
};
/** the first letter of a room code is its map: B is the bazaar, everything else the range */
export const mapOfCode = (code) => (/^b/i.test(code ?? '') ? 'bazaar' : 'range');
