// Full mode: what the round will do between the muzzle and the thing under the sight.
import * as THREE from 'three';
import { el, svg, text, flag, num, metres } from './hud-util.js';
const MOA = Math.PI / 10800, EVERY = 0.2;
export function createBallisticPanel(ctx, parent) {
  const box = el('hud-bal plate', parent), on = flag(box, 'on', false), head = el('head', box); el('', head, 'span', 'Баллистика'); const round = text(el('dim', head, 'span'));
  const top = el('top', box), dist = el('dist', top), dV = text(el('big', dist, 'b')); el('unit', dist, 'span', 'м'); const wind = el('wind', top), arrow = svg('arrow', wind, '-12 -12 24 24', '<circle r="11.2" fill="none" stroke="var(--line)"/><path d="M0-9.5 4.2-2.4H1.1V8.5H-1.1V-2.4H-4.2z" fill="currentColor"/>').lastChild, wt = el('wt', wind), wV = text(el('', wt, 'b')), wX = text(el('dim', wt, 'span'));
  const plot = el('plot', box, 'canvas'), g = plot.getContext('2d'), tab = el('tab', box), row = (name) => { el('dim', tab, 'span', name); const a = text(el('', tab, 'b')), b = text(el('dim r', tab, 'span')); return (x, y) => { a(x); b(y); }; };
  const zero = row('Пристрелка'), drop = row('По вертикали'), drift = row('Снос ветром'), fly = row('Подлёт');
  const m = new THREE.Matrix4(), o = new THREE.Vector3(), d = new THREE.Vector3(), w = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), key = { D: -1, cross: 99, tail: 99, zero: 0, stats: null, model: null };
  let clock = 9, turn = 0, sh = 0.06, cross = 0, tail = 0, px = [0, 0, 1], last = null;
  function sample() {
    const h = ctx.handling, s = h.stats, pose = h.pose; if (!s) return;
    const sight = pose?.aimM && (h.ads > 0.3 || h.idleFire < 1.2);
    if (sight) { pose.toWorld(pose.aimM, m); o.setFromMatrixPosition(m); d.setFromMatrixColumn(m, 2).negate().normalize(); } else { o.copy(ctx.camera.position); ctx.camera.getWorldDirection(d); }
    if (pose?.aimM) { u.setFromMatrixColumn(pose.aimM, 1).normalize(); sh = v.setFromMatrixPosition(pose.aimM).sub(w.setFromMatrixPosition(pose.tipM)).dot(u); }
    const hit = ctx.world.raycast(o, d, 1500), D = hit ? Math.max(1, hit.distance) : 0;
    ctx.env?.windAt?.(o, ctx.time, w); const l = Math.hypot(d.x, d.z) || 1, fx = d.x / l, fz = d.z / l; cross += (-fz * w.x + fx * w.z - cross) * 0.35; tail += (fx * w.x + fz * w.z - tail) * 0.35;
    const a = Math.atan2(cross, tail) * 180 / Math.PI, step = ((a - turn) % 360 + 540) % 360 - 180; if (Math.abs(step) > 3) { turn += step; arrow.style.transform = `rotate(${turn.toFixed(0)}deg)`; }
    wV(`${num(Math.hypot(cross, tail), 1)} м/с`); wX(Math.abs(cross) < 0.15 ? 'вдоль линии' : `боковой ${num(Math.abs(cross), 1)}`);
    if (Math.abs(D - key.D) < Math.max(0.3, D * 0.004) && Math.abs(cross - key.cross) < 0.2 && Math.abs(tail - key.tail) < 0.6 && key.zero === h.zero && key.stats === s && key.model === pose?.aimM.elements[13]) return;
    Object.assign(key, { D, cross, tail, zero: h.zero, stats: s, model: pose?.aimM.elements[13] }); round(`${Math.round(s.mv)} м/с`); zero(`${h.zero} м`, ''); dV(D ? metres(D) : '—');
    const T = D ? ctx.ballistics.trajectory(s, { zero: h.zero, sightHeight: sh, wind: { cross, tail }, max: D, step: D / 32 }) : null, p = T?.length ? T[T.length - 1] : null, ok = p && p.d > D * 0.98;
    if (ok) { const ang = (x) => Math.abs(x) < 5e-4 ? '' : `${num(Math.abs(Math.atan2(x, D)) / MOA, 1)} MOA`, side = (x, a, b) => Math.abs(x) < 5e-4 ? 'нет' : `${Math.abs(x) >= 1 ? `${num(Math.abs(x), 1)} м` : `${num(Math.abs(x) * 100, Math.abs(x) < 0.1 ? 1 : 0)} см`} ${x < 0 ? a : b}`; drop(Math.abs(p.drop) < 5e-4 ? 'в точку' : side(p.drop, 'ниже', 'выше'), ang(p.drop)); drift(side(p.windage, 'влево', 'вправо'), ang(p.windage)); fly(`${num(p.t, 2)} с`, `${num(p.energy)} Дж`); } else { drop('—', ''); drift('—', ''); fly(D ? 'не долетит' : '—', ''); }
    last = ok ? T : null; draw();
  }
  /** side view of the path against the line of sight; the vertical scale adapts, the zero crossing is the tick */
  function draw() {
    const [W, H, k] = px; if (!W) return; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); const T = last; let hi = 0.05, lo = -0.05; if (T) for (const p of T) { hi = Math.max(hi, p.drop); lo = Math.min(lo, p.drop); }
    const pad = 5, y = (v) => pad + (hi - v) / (hi - lo) * (H - pad * 2), X = (i) => 1 + (W - 7) * i / 32, y0 = Math.round(y(0)) + 0.5;
    g.strokeStyle = 'rgba(169,167,152,.55)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, y0); g.lineTo(W, y0); g.stroke(); g.setLineDash([]); if (!T) return;
    g.strokeStyle = '#e4e0d2'; g.lineWidth = 1.6; g.beginPath(); T.forEach((p, i) => (i ? g.lineTo(X(i), y(p.drop)) : g.moveTo(X(i), y(p.drop)))); g.stroke();
    if (key.zero < key.D) { const x = Math.round(1 + (W - 7) * key.zero / key.D) + 0.5; g.strokeStyle = 'rgba(228,224,210,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y0 - 4); g.lineTo(x, y0 + 4); g.stroke(); }
    g.fillStyle = '#ff5a1f'; g.fillRect(X(32) - 2.5, y(T[32]?.drop ?? 0) - 2.5, 5, 5);
  }
  return {
    size(u1, dpr) { px = [Math.round(256 * u1), Math.round(44 * u1), dpr]; plot.width = px[0] * dpr; plot.height = px[1] * dpr; draw(); },
    update(dt, visible) { on(visible); if (!visible) { clock = 9; return; } if ((clock += dt) >= EVERY) { clock = 0; sample(); } },
  };
}
