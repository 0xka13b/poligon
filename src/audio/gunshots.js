/**
 * Gunshots and gun handling sounds, all synthesised. voices: gun-voices.js, hands: gun-mech.js, place: gun-space.js; rendered in gun-worker.js per weapon when it is equipped.
 * Own sounds are head-locked (the camera is on the shooter); their echoes are not.
 */
import { voiceOf, voiceKey, hasAction, renderShot, renderAction } from './gun-voices.js';
import { MECH, MECH_TAKES, mechOf, mechKey } from './gun-mech.js';
import { outdoorIR } from './gun-ir.js';
import { convolve } from './gun-dsp.js';
import { run } from './gun-worker.js';
import { createSpace } from './gun-space.js';
import { SR } from './engine.js';
import { clamp } from '../core/math.js';
import { computeStats } from '../data/weapons.js';
const TAKES = 6, KEEP = 5, VOICES = 28, SILENT = new Set(['ammo', 'eject']), HARD = new Set(['concrete', 'metal', 'steel', 'tile', 'wood', 'glass']);

export function createGunshots(ctx, engine) {
  const { bus } = ctx, S = createSpace(ctx, engine), banks = new Map(), mechs = new Map(), jobs = new Map(), queue = [], live = []; let busy = 0, ac = null, worker = null, workerTried = false, jobId = 0, cur = null, eq = null;
  let lastAt = -9, chain = 0, prevShot = null, duck = 0, duckTo = 0, ring = 0, ringG = null;
  const slow = () => ctx.timeScale ?? 1, rateFor = (ts, k) => Math.max(0.12, ts ** k);

  // ------------------------------------------------------------------ rendering
  function toBuffer(ch, sampleRate = SR) { const b = new AudioBuffer({ numberOfChannels: ch.length, length: ch[0].length, sampleRate }); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; }
  /** few jobs in flight, so the gun just drawn never waits behind the ones scrolled past */
  const pump = () => { while (worker && busy < 3 && queue.length) { busy++; worker.postMessage(jobs.get(queue.shift()).job); } };
  function render(job, done, list = queue) { job.id = ++jobId; job.sr ??= SR; jobs.set(job.id, { job, done }); list.push(job.id); }
  function finish(id, ch) { const j = jobs.get(id); jobs.delete(id); if (j && ch?.length) j.done(toBuffer(ch, j.job.sr)); }
  function startWorker() {
    workerTried = true; try { worker = new Worker(new URL('./gun-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { busy--; finish(data.id, data.ch); pump(); }; worker.onerror = (e) => { e.preventDefault?.(); worker = null; queue.splice(0, queue.length, ...jobs.keys()); }; } catch { worker = null; }
  }
  /** banks of one weapon in its current configuration; most needed first */
  function prepare(stats) {
    if (!worker && !workerTried) startWorker(); const mine = [], v = voiceOf(stats), key = voiceKey(v), m = mechOf(stats), mk = mechKey(m); let b = banks.get(key), h = mechs.get(mk);
    if (!b) { b = { v, shots: [], acts: [], ends: [], i: 0 }; banks.set(key, b); for (let t = 1; t <= TAKES; t++) { render({ kind: 'shot', v, take: t }, (x) => b.shots.push(x), mine); if (hasAction(v) && t <= 4) render({ kind: 'action', v, take: t }, (x) => b.acts.push(x), mine); if (hasAction(v) && t === 1) render({ kind: 'action', v, take: 9, last: true }, (x) => b.ends.push(x), mine); } }
    else { banks.delete(key); banks.set(key, b); }
    if (!h) { h = {}; mechs.set(mk, h); for (let t = 0; t < MECH_TAKES; t++) for (const type of Object.keys(MECH)) if (wanted(m, type)) render({ kind: 'mech', m, type, take: t }, (x) => (h[type] ??= []).push(x), mine); } else { mechs.delete(mk); mechs.set(mk, h); }
    for (const [map, max] of [[banks, KEEP], [mechs, KEEP]]) while (map.size > max) map.delete(map.keys().next().value);
    queue.unshift(...mine); pump();
    cur = { id: stats.id, key, bank: b, mech: h, v, m };
  }
  const only = { pump: ['pumpBack', 'pumpForward'], revolver: ['cylinderOpen', 'cylinderClose', 'casesOut'], bolt: ['boltUp', 'boltDown'], belt: ['coverOpen', 'coverClose', 'beltIn'] }, special = new Set(Object.values(only).flat());
  const wanted = (m, type) => (special.has(type) ? !!only[m.act]?.includes(type) : type === 'shellIn' ? m.act === 'pump' || m.act === 'revolver' : !((m.act === 'revolver' || m.act === 'pump') && /^(magIn|magDrop|bolt)/.test(type)));

  // ------------------------------------------------------------------ playback
  /** ts exponent k: how far the pitch follows slow motion */
  function voice(buf, { gain, at = 0, rate = 1, k = 1, pan = 0, send = 0, to = engine.dry }) {
    if (live.length >= VOICES) { const o = live.shift(); try { o.s.stop(); } catch { /* already over */ } } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; s.playbackRate.value = rate * rateFor(slow(), k); g.gain.value = gain; s.connect(g); let out = g; if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; } out.connect(to);
    let w = null; if (send) { w = ac.createGain(); w.gain.value = send; out.connect(w).connect(engine.wet); } const o = { s, g, rate, k, gain }; live.push(o); s.onended = () => { const i = live.indexOf(o); if (i >= 0) live.splice(i, 1); s.disconnect(); g.disconnect(); w?.disconnect(); if (out !== g) out.disconnect(); }; s.start(at || 0); return o;
  }
  const pick = (list, st) => { if (list.length < 2) return list[0]; let i = (Math.random() * (list.length - 1)) | 0; if (i >= (st.last ?? -1)) i++; st.last = i; return list[i % list.length]; };
  function fire({ stats, lag = 0, last = false }) {
    if (!ac || engine.away) return; if (!cur || cur.id !== stats.id || cur.v.sup !== !!stats.suppressed) prepare(stats); const b = cur.bank, v = b.v, now = ac.currentTime, ts = slow();
    // fired before the bank arrived: the nearest gun already rendered stands in, synthesis would stall the frame
    let from = b.shots; if (!from.length) for (const o of banks.values()) if (o.shots.length && (o.v.sup === v.sup || !from.length)) from = o.shots; if (!from.length) from = b.shots = [toBuffer(renderShot(v, 77, SR))];
    // frames are 8-33 ms apart, a machine gun's rhythm is not: later rounds of a burst are placed on the true cadence, a few ms late
    const period = 60 / v.rpm / ts, gap = now - lag / ts - lastAt; chain = gap < period * 1.6 ? chain + 1 : 0; let at = now; if (chain) { at = now - lag / ts + Math.min(chain * 0.007, 0.018); if (Math.abs(at - lastAt - period) < 0.013) at = lastAt + period; at = Math.max(at, now); } lastAt = at;
    const pitch = 1 + (Math.random() * 2 - 1) * 0.02; if (prevShot) { const g = prevShot.g.gain; g.cancelScheduledValues(at); g.setValueAtTime(prevShot.gain, at); g.setTargetAtTime(prevShot.gain * 0.42, at, 0.02); }
    prevShot = voice(pick(from, b), { gain: (v.sup ? 0.9 : 1.4) * (1 - 0.07 * Math.random()), at, rate: pitch, k: 0.8, to: S.input });
    S.sendG.gain.setTargetAtTime((v.sup ? 0.42 : 0.42 * Math.min(1.5, Math.cbrt(v.W / 1.6) + 0.12)) * (1 - Math.min(chain, 6) * 0.05), at, 0.01); S.far.gain.setTargetAtTime(v.sup ? 0.8 : 1.25, at, 0.01);
    const act = last && b.ends.length && stats.weapon.holdOpen ? b.ends : b.acts; if (act.length) voice(pick(act, act), { gain: v.sup ? (v.own ? 0.42 : 0.36) : 0.2, at, rate: 1 + (Math.random() - 0.5) * 0.04, k: 1, send: 0.06, pan: 0.08 });
    // the camera's gain control: the world drops away after a loud shot and creeps back
    const loud = v.sup ? 0.18 : clamp(0.45 + 0.35 * v.brake + v.W * 0.12, 0.4, 1); duckTo = now + (0.12 + 0.35 * loud) / ts; duck = Math.max(duck, loud); if (!v.sup) ring = Math.min(1, ring + (0.03 + 0.07 * v.W * (1 + v.brake)) * (1 + 1.6 * S.enclosed) * 0.6);
  }
  function mech(type, { delay = 0, gain = 1, rate = 1 } = {}) {
    if (!ac || !cur || engine.away) return; const list = cur.mech[type], [lvl, pan, send] = MECH[type] ?? []; if (!list?.length) return; const at = ac.currentTime + delay / slow();
    voice(pick(list, list), { gain: 0.85 * lvl * gain * (0.86 + 0.24 * Math.random()), at, rate: rate * (1 + (Math.random() - 0.5) * 0.05), k: 0.95, pan, send: send * (1 + S.enclosed) });
  }
  bus.on('weapon:fire', fire);
  bus.on('weapon:dryfire', ({ dead }) => mech(dead ? 'dead' : 'dry'));
  bus.on('weapon:mech', ({ type, clip }) => {
    if (SILENT.has(type)) return; if (type === 'boltLock' && !clip) return; // locking back on the last shot is part of its own sample
    mech(type);
  });
  // the dropped magazine is a real body: it sounds where and when it lands, later bounces lighter
  bus.on('mag:land', ({ pos, surface, speed = 3, n = 0 }) => {
    if (!cur || n > 3) return; const hard = HARD.has(surface), list = cur.mech[hard ? 'magDropGround' : 'magDropDirt']; if (!list?.length) return; const g = clamp(speed / 4, 0.12, 1);
    engine.play(pick(list, list), { pos: pos.clone(), gain: (hard ? 0.26 : 0.3) * g * (n ? 0.6 : 1), rate: 0.96 + Math.random() * 0.1 + n * 0.05, ref: 1.6, send: 0.08 * (1 + S.enclosed), bus: ctx.foley?.voices?.out });
  });
  bus.on('weapon:equip', ({ stats }) => prepare(stats));
  bus.on('slowmo', () => { const ts = slow(); if (!ac) return; S.setSlow(ts); for (const o of live) o.s.playbackRate.setTargetAtTime(o.rate * rateFor(ts, o.k), ac.currentTime, 0.05); chain = 0; lastAt = -9; });
  const lens = () => { if (!eq) return; const cam = ctx.settings.data.cameraMode !== 'clean'; eq.hp.frequency.value = cam ? 78 : 32; eq.pk.gain.value = cam ? 3 : 0; eq.lp.frequency.value = cam ? 9500 : 18000; };
  bus.on('settings:change', ({ key }) => key === 'cameraMode' && lens());

  engine.onReady((audio) => {
    ac = audio; const buf = {}, want = [['inn', { kind: 'ir', name: 'in' }], ['near', { kind: 'ir', dur: 0.16, seed: 5 }], ['far', { kind: 'ir', dur: 0.75, seed: 9 }], ['out', { kind: 'ir', name: 'out', part: 0 }], ['late', { kind: 'ir', name: 'out', part: 1 }]];
    const stats = ctx.handling?.stats; let left = want.length; S.input = ac.createGain();
    // a stand-in input until the reverbs are ready: the first shot must not wait for them
    const early = S.input; S.sendG = ac.createGain(); S.far = ac.createGain(); const f = (type, freq, q = 0.7) => { const n = ac.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; return n; }; eq = { hp: f('highpass', 78), pk: f('peaking', 2900, 0.8), lp: f('lowpass', 9500, 0.5) }; lens();
    early.connect(eq.hp).connect(eq.pk).connect(eq.lp).connect(engine.dry);
    if (stats && cur?.id !== stats.id) prepare(stats); for (const [name, job] of want) render({ ...job, sr: ac.sampleRate }, (b) => { buf[name] = b; if (!--left) S.build(ac, buf, () => { eq.lp.connect(S.input); S.input = early; }); }); pump();
    ringG = ac.createGain(); ringG.gain.value = 0; for (const [fr, g] of [[5230, 1], [6140, 0.5]]) { const o = ac.createOscillator(), k = ac.createGain(); o.frequency.value = fr; k.gain.value = g; o.connect(k).connect(ringG); o.start(); } ringG.connect(engine.dry);
  });

  /** test hooks: the exact samples the game plays, without WebAudio */
  function preview(id, loadout = {}, { tail = true, sr = 48000, take = 1 } = {}) {
    const v = voiceOf(computeStats(id, { ...ctx.settings.loadouts[id], ...loadout })), [l, r] = renderShot(v, take, sr), a = renderAction(v, take, sr), x = new Float32Array(Math.max(l.length, a.length)), ag = v.sup ? 0.36 : 0.2; for (let i = 0; i < x.length; i++) x[i] = ((l[i] ?? 0) + (r[i] ?? 0)) / 2 + (a[i] ?? 0) * ag; if (!tail) return x;
    const ir = outdoorIR(sr)[0]; let e = 0; for (const s of ir) e += s * s; const w = convolve(x, ir), k = 0.3 / Math.sqrt(e); for (let i = 0; i < w.length; i++) w[i] = w[i] * k + (x[i] ?? 0); return w;
  }
  return {
    space: S, renderPreview: preview, get ready() { return !!cur && cur.bank.shots.length >= TAKES && !jobs.size; }, get voices() { return live.length; }, get pending() { return jobs.size; }, get worker() { return !!worker; },
    update(dt) {
      if (!ac) return; if (!worker && queue.length) { const t0 = performance.now(); do { const id = queue.shift(), j = jobs.get(id); if (j) finish(id, run(j.job)); } while (queue.length && performance.now() - t0 < 5); }
      S.update(); const now = ac.currentTime, rd = clamp(ctx.realDt || 0, 0, 0.1), base = engine.ambience;
      if (duck > 0) { if (now > duckTo) duck *= Math.exp(-rd * 2.6); if (duck < 0.01) duck = 0; engine.ambient.gain.setTargetAtTime(base * (1 - 0.8 * duck), now, 0.03); }
      if (ring > 0.0005) { ring *= Math.exp(-rd / 1.7); ringG.gain.setTargetAtTime(0.0035 * Math.max(0, ring - 0.25), now, 0.08); }
    },
  };
}
