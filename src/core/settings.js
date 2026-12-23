import { defaultLoadout, WEAPONS } from '../data/weapons.js';
const KEY = 'range.v1';
export const DEFAULTS = {
  sensitivity: 1, adsSensitivity: 0.8, invertY: false, fov: 72,
  volume: 0.8, ambience: 0.6,
  quality: 'high',            // low | medium | high | ultra
  cameraMode: 'bodycam',      // clean | bodycam | nvg
  lens: 1,                    // bodycam strength 0..1
  headBob: 1, freeAim: true, toggleAds: true,
  time: 'overcast',           // overcast | golden | dusk | night
  wind: 2.0,                  // m/s mean
  infiniteAmmo: true, showBallistics: true, hudMode: 'min', hintsDone: false, nvgTube: 'white',
};
export function createSettings(bus) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* corrupted or blocked storage: use defaults */ }
  if ((saved.v ?? 1) < 2) delete saved.settings?.toggleAds; // v2: aiming became a toggle; drop the value older builds saved by default
  const data = { ...DEFAULTS, ...(saved.settings || {}) };
  const loadouts = {};
  for (const id of Object.keys(WEAPONS)) loadouts[id] = { ...defaultLoadout(id), ...(saved.loadouts?.[id] || {}) };
  const state = { current: WEAPONS[saved.current] ? saved.current : 'm4a1', records: saved.records || {} };
  let timer = 0;
  const persist = () => { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ v: 2, settings: data, loadouts, ...state })); } catch { /* storage unavailable */ } }, 200); };
  return {
    data, loadouts, state,
    get(k) { return data[k]; },
    set(k, v) { if (data[k] === v) return; data[k] = v; persist(); bus.emit('settings:change', { key: k, value: v }); },
    setLoadout(id, patch) { Object.assign(loadouts[id], patch); persist(); bus.emit('loadout:change', { weapon: id, patch }); },
    setCurrent(id) { state.current = id; persist(); },
    setRecord(k, v) { state.records[k] = v; persist(); },
  };
}
