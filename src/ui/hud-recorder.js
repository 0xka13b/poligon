// Text the body camera burns into its footage. It runs on game time, so slow motion slows the frame counter too.
import { el, svg, text, flag, P2 } from './hud-util.js';
const START = { overcast: 11 * 3600 + 42 * 60 + 8, golden: 16 * 3600 + 21 * 60 + 35, dusk: 17 * 3600 + 14 * 60 + 51, night: 23 * 3600 + 7 * 60 + 19 }, FPS = 30, DRAIN = 210;
export function createRecorder(ctx, parent) {
  const box = el('hud-rec', parent), a = el('row', box), mark = el('mark', a, 'i'); el('', a, 'span', 'ЗАПИСЬ'); const cell = svg('batt', a, '0 0 25 12', '<path d="M.75.75h20.5v10.5H.75z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M22.5 3.6h2v4.8h-2z" fill="currentColor"/><path class="b" d="M3 3h3.4v6H3z"/><path class="b" d="M7.4 3h3.4v6H7.4z"/><path class="b" d="M11.8 3h3.4v6h-3.4z"/><path class="b" d="M16.2 3h3v6h-3z"/>'), pct = text(el('', a, 'span'));
  const b = el('row', box); el('', b, 'span', ctx.map?.pvp ? 'НР-04  БАЗАР-2' : 'НР-04  ПОЛИГОН-7'); const c = el('row', box); el('date', c, 'span', `${new Date().getFullYear()}-11-14`); const hms = text(el('', c, 'span')), ff = text(el('ff', c, 'span'));
  const on = flag(box, 'on', false), blink = flag(mark, 'off', false), bars = [...cell.querySelectorAll('.b')], shown = [1, 1, 1, 1]; let sec = -1, fr = -1, charge = -1, active = false;
  return {
    get active() { return active; },
    update(visible) {
      active = visible && ctx.settings.data.cameraMode === 'bodycam'; on(active); if (!active) return;
      const t = ctx.time + (START[ctx.settings.data.time] ?? START.overcast), s = Math.floor(t) % 86400, f = Math.floor((t % 1) * FPS);
      if (f !== fr) { fr = f; ff(P2[f]); blink(f >= FPS / 2); }
      if (s !== sec) { sec = s; hms(`${P2[Math.floor(s / 3600)]}:${P2[Math.floor(s / 60) % 60]}:${P2[s % 60]}`); const q = Math.min(87, Math.max(4, 87 - Math.floor(ctx.time / DRAIN))); if (q !== charge) { charge = q; pct(`${q}%`); bars.forEach((e, i) => { const v = q > i * 25 + 4 ? 1 : 0; if (v !== shown[i]) { shown[i] = v; e.style.opacity = v ? 1 : 0.15; } }); } }
    },
  };
}
