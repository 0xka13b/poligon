/**
 * Every sight from data/attachments.js. buildOptic -> { root, kind:'dot'|'holo'|'scope', aim, zoom, height, reticleBrightness, lens?, update(dt, vm) }
 *   reticleBrightness  0..2 multiplier on top of the automatic scene matching (1 = automatic)
 *   lens               ocular of a magnified optic, driven by render/scope.js (see optics-lens.js)
 *   zoomNow            magnification asked for by the shooter; scope.js writes it, zoom rings and the flip magnifier follow it
 */
import { buildT2, buildHolo, buildRMR } from './optics-reflex.js';
import { buildHolo3x, buildAcog, buildLpvo, buildSniper } from './optics-scopes.js';
const BUILD = { t2: buildT2, holo: buildHolo, rmr: buildRMR, holo3x: buildHolo3x, acog: buildAcog, lpvo: buildLpvo, sniper: buildSniper };
export function buildOptic(id, { M, spec, stats }) {
  const state = { reticleBrightness: 1, zoomNow: stats?.zoom?.[0] ?? 1, zeroNow: stats?.zero ?? 100 };
  const o = (BUILD[id] ?? buildT2)({ M, spec, stats, state }); o.id = id; o.zoom = stats?.zoom ?? null;
  for (const k of ['reticleBrightness', 'zoomNow', 'zeroNow']) Object.defineProperty(o, k, { get: () => state[k], set: (v) => { state[k] = v; }, enumerable: true });
  return o;
}
