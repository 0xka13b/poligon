// Playback for the world sounds: the sample bank, spatial voices with limits, and long-running loops.
import { BANK, ORDER, renderSound } from './foley-bank.js';
// how many voices of a kind may sound at once, and which kinds give way first when the whole budget is used
const LIMIT = { step: 5, gear: 5, case: 9, steel: 9, impact: 12, debris: 8, air: 5, mech: 6, amb: 8, body: 4, ui: 5, boom: 3 }, RANK = { debris: 0, case: 1, gear: 1, amb: 2, impact: 3, mech: 3, step: 4, air: 4, steel: 5, body: 5, boom: 6, ui: 7 };
const TOTAL = 44, HRTF_NEAR = 16, HRTF_MAX = 12, SILENT = 0.0004;

export function createVoices(ctx, engine) {
  const bank = {}, live = [], turn = {}, burstAt = new Map(); let ac = null, worker = null, hrtf = 0, left = 0; const V = { bank, live, dropped: 0, out: null, ambOut: null, get hrtf() { return hrtf; }, get pending() { return left; } };
  // ------------------------------------------------------------------ bank: starts rendering with the page, long before the first click
  const jobs = ORDER.flatMap((k) => Array.from({ length: BANK[k].n }, (_, v) => [k, v])); left = jobs.length;
  function store(r) { left--; if (!r.ch.length) return; const b = new AudioBuffer({ numberOfChannels: r.ch.length, length: r.ch[0].length, sampleRate: r.sr }); r.ch.forEach((c, i) => b.copyToChannel(c, i)); const l = (bank[r.name] ??= []); l.push(b); if (r.loop) V.onLoop?.(r.name); }
  let done = 0; try { worker = new Worker(new URL('./foley-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => { done++; store(data); if (done === jobs.length) { worker.terminate(); worker = null; } }; worker.onerror = (e) => { e.preventDefault?.(); worker = null; }; worker.postMessage(jobs); } catch { worker = null; }
  /** without a worker: a few milliseconds of synthesis per frame */
  V.pump = () => { if (worker || done >= jobs.length || !ac) return; const t0 = performance.now(); while (done < jobs.length && performance.now() - t0 < 4) store(renderSound(...jobs[done++])); };
  V.start = (audio) => { ac = audio; };
  /** the rest of a sound already playing follows time as it slows down or speeds up */
  V.retune = () => { if (ac) for (const o of live) if (!o.real) o.s.playbackRate.setTargetAtTime(o.rate * slow() ** 0.8, ac.currentTime, 0.05); };
  const pick = (name) => { const l = bank[name]; if (!l?.length) return null; let i = l.length > 1 ? (Math.random() * (l.length - 1)) | 0 : 0; if (l.length > 1 && i >= (turn[name] ?? -1)) i++; i %= l.length; turn[name] = i; return l[i]; };

  // ------------------------------------------------------------------ voices
  const slow = () => ctx.timeScale ?? 1, dist = (p) => p.distanceTo(ctx.camera.position);
  function drop(o, fade = 0.012) { if (o.dead) return; o.dead = true; const t = ac.currentTime; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, fade); try { o.s.stop(t + fade * 6); } catch { /* not started yet or already over */ } const i = live.indexOf(o); if (i >= 0) live.splice(i, 1); }
  function room(cat) { let n = 0, old = null; for (const o of live) if (o.cat === cat) { n++; old ??= o; } if (n >= (LIMIT[cat] ?? 6)) { drop(old); V.dropped++; } if (live.length >= TOTAL) { let low = live[0]; for (const o of live) if (RANK[o.cat] < RANK[low.cat]) low = o; if (RANK[low.cat] > RANK[cat]) return false; drop(low); V.dropped++; } return true; }
  const panner = (near, ref, rolloff) => { const p = ac.createPanner(); p.panningModel = near ? 'HRTF' : 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = rolloff; return p; };
  const place = (p, v) => { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; };
  /** a headset in call mode runs the whole graph at 16-24 kHz: keep cutoffs under its Nyquist */
  V.cut = (f) => Math.min(f, ac.sampleRate * 0.49);
  /** Air swallows the top first: a cutoff that comes down with distance */
  V.air = (d, k = 1) => 21000 / (1 + (d * k / 85) ** 1.15);
  /**
   * One-shot. pos: world position or null (head-locked). ref/rolloff: inverse distance law. travel: wait for the sound to arrive (also stretches in slow motion).
   * to + dur: the source flies there meanwhile. send: reverb. pan: head-locked only. haze: how much of the air's muffling applies.
   */
  V.play = (name, { gain = 1, rate = 1, vary = 0.04, pos = null, delay = 0, travel = false, send = 0, lowpass = 0, ref = 1.5, rolloff = 1, cat = 'gear', to = null, dur = 1, pan = 0, bus = null, real = false, haze = 1 } = {}) => {
    if (!ac || engine.away || ac.state === 'closed') return null; const b = pick(name); if (!b) return null; const ts = real ? 1 : slow(); let d = 0, amp = gain;
    if (pos) { d = dist(pos); amp = gain * ref / (ref + rolloff * Math.max(0, d - ref)); } if (amp < SILENT || !room(cat)) return null;
    const s = ac.createBufferSource(), g = ac.createGain(), nodes = [s, g]; s.buffer = b; rate *= 1 + (Math.random() * 2 - 1) * vary; s.playbackRate.value = rate * ts ** 0.8; g.gain.value = gain; let n = s, fc = lowpass || 22000; if (pos) fc = Math.min(fc, V.air(d, haze));
    if (fc < 16000) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = V.cut(fc); n.connect(f); n = f; nodes.push(f); } n.connect(g); n = g; let near = false; const at = ac.currentTime + (delay + (travel ? d / engine.SPEED : 0)) / ts;
    if (pos) { near = d < HRTF_NEAR && hrtf < HRTF_MAX; const p = panner(near, ref, rolloff); if (near) hrtf++; place(p, pos); if (to) for (const [k, a, z] of [['positionX', pos.x, to.x], ['positionY', pos.y, to.y], ['positionZ', pos.z, to.z]]) { p[k].setValueAtTime(a, at); p[k].linearRampToValueAtTime(z, at + dur / ts); } n.connect(p); n = p; nodes.push(p); } else if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; nodes.push(p); }
    n.connect(bus ?? (cat === 'amb' ? V.ambOut : V.out)); if (send) { const w = ac.createGain(); w.gain.value = send; n.connect(w).connect(engine.wet); nodes.push(w); }
    const o = { s, g, cat, name, rate, real, dead: false }; live.push(o); s.onended = () => { const i = live.indexOf(o); if (i >= 0) live.splice(i, 1); if (near) hrtf--; for (const q of nodes) q.disconnect(); }; s.start(at); return o;
  };
  /** Many hits of one kind in the same instant (buckshot, a volley): the first few sound, the rest are skipped */
  V.crowd = (key, max, win = 0.03) => { if (!ac) return true; const t = ac.currentTime, e = burstAt.get(key); if (!e || t - e.t > win) { burstAt.set(key, { t, n: 1 }); return false; } return ++e.n > max; };

  // ------------------------------------------------------------------ loops
  const loops = new Map();
  /** Starts when its sample is ready. set(gain, rate?, cutoff?) glides; at(pos) moves it. */
  V.loop = (name, { pos = null, ref = 2, rolloff = 1, bus = 'amb', send = 0, lowpass = 0, near = true } = {}) => {
    const L = { g: null, s: null, f: null, p: null, want: 0, pos, set(v, rate = 1, fc = 0) { L.want = v; if (!L.g) return; const t = ac.currentTime; L.g.gain.setTargetAtTime(v, t, 0.18); L.s.playbackRate.setTargetAtTime(rate * slow() ** 0.8, t, 0.25); if (fc && L.f) L.f.frequency.setTargetAtTime(V.cut(Math.max(60, fc)), t, 0.2); }, at(v) { L.pos = v; if (L.p) place(L.p, v); },
      go() { if (L.g || !ac || !bank[name]) return; L.s = ac.createBufferSource(); L.s.buffer = bank[name][0]; L.s.loop = true; L.g = ac.createGain(); L.g.gain.value = 0; let n = L.s; if (lowpass) { L.f = ac.createBiquadFilter(); L.f.type = 'lowpass'; L.f.Q.value = 0.4; L.f.frequency.value = V.cut(lowpass); n.connect(L.f); n = L.f; } n.connect(L.g); n = L.g; if (L.pos) { L.p = panner(near, ref, rolloff); place(L.p, L.pos); n.connect(L.p); n = L.p; } n.connect(bus === 'amb' ? V.ambOut : V.out); if (send) { const w = ac.createGain(); w.gain.value = send; n.connect(w).connect(engine.wet); } L.s.start(0, Math.random() * L.s.buffer.duration); L.set(L.want); } };
    if (!loops.has(name)) loops.set(name, []); loops.get(name).push(L); L.go(); return L;
  };
  V.onLoop = (name) => loops.get(name)?.forEach((L) => L.go());
  return V;
}
