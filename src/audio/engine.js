import * as THREE from 'three';
/**
 * Shared WebAudio graph: dry, wet (reverb) and ambient buses -> mix -> compressor -> soft clip -> volume -> away gate.
 * All sound is synthesised; build buffers once with `render`. The volume sits after the clipper, so no setting can overload the output.
 */
export const SR = 48000; // the banks are rendered before the context exists, so the rate is fixed here
const VOICES = 32, FAR = 16;
/** Straight up to `knee`, then bends towards 0.985: a camera's converter running out of room, not digital clipping */
function clipCurve(range = 4, knee = 0.55, top = 0.985) { const n = 8193, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * range, a = Math.abs(x); c[i] = Math.sign(x) * (a < knee ? a : knee + (top - knee) * Math.tanh((a - knee) / (top - knee))); } return c; }

export function createAudioEngine(ctx) {
  let ac = null, mix, limiter, clip, master, gate, dry, wet, conv, ambient, away = false, sleepT = 0; const p = new THREE.Vector3(), f = new THREE.Vector3(), u = new THREE.Vector3(), ready = [], live = [];
  const slow = () => (ctx.timeScale ?? 1) ** 0.8, set = (q, v, tc) => q.setTargetAtTime(v, ac.currentTime, tc);
  const run = (fn) => { try { fn(ac); } catch (e) { console.error('[audio]', e); } };
  const E = {
    get ac() { return ac; }, get dry() { return dry; }, get wet() { return wet; }, get ambient() { return ambient; }, get convolver() { return conv; }, get mix() { return mix; }, get voices() { return live.length; }, SPEED: 343,
    /** true while the window is in the background: nothing may start, or it would all sound at once on return */
    get away() { return away; },
    /** gain of the ambient bus for the current setting */
    get ambience() { return Math.max(0, ctx.settings.data.ambience ?? 0.6); },
    onReady(fn) { ac ? fn(ac) : ready.push(fn); },
    /** call from a user gesture */
    start() {
      if (ac) { if (!away) ac.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; try { ac = new AC({ latencyHint: 'interactive', sampleRate: SR }); } catch { ac = new AC({ latencyHint: 'interactive' }); }
      const gain = (v = 1) => { const g = ac.createGain(); g.gain.value = v; return g; }; mix = gain(); master = gain(0); gate = gain(away ? 0 : 1); dry = gain(); wet = gain(); ambient = gain(0); conv = ac.createConvolver();
      // the first milliseconds of a shot pass the compressor and flatten in the clipper: that is the punch; the body and the tail are held down behind them
      limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -7; limiter.knee.value = 5; limiter.ratio.value = 5; limiter.attack.value = 0.004; limiter.release.value = 0.16;
      clip = ac.createWaveShaper(); clip.curve = clipCurve(); const into = gain(0.25); // the curve covers +-4
      dry.connect(mix); wet.connect(conv).connect(mix); ambient.connect(mix); mix.connect(limiter).connect(into).connect(clip).connect(master).connect(gate).connect(ac.destination); E.applySettings();
      // everyone synthesises on this click: whoever does not fit into the frame goes to the next ones
      const t0 = performance.now(); ready.splice(0).forEach((fn, i) => (i < 2 || performance.now() - t0 < 4 ? run(fn) : setTimeout(run, 40 * i, fn))); if (away) ac.suspend();
    },
    applySettings() { if (!ac) return; set(master.gain, Math.min(1, Math.max(0, ctx.settings.data.volume ?? 0.8)) ** 1.2, 0.03); set(ambient.gain, E.ambience, 0.1); },
    /** synchronous sample synthesis: fn(t, i, sr) -> sample, or fn(Float32Array, sr) if raw */
    render(dur, fn, { raw = false, channels = 1 } = {}) { const n = Math.ceil(dur * ac.sampleRate), b = ac.createBuffer(channels, n, ac.sampleRate); for (let c = 0; c < channels; c++) { const d = b.getChannelData(c); if (raw) fn(d, ac.sampleRate, c); else for (let i = 0; i < n; i++) d[i] = fn(i / ac.sampleRate, i, ac.sampleRate, c); } return b; },
    /** play a buffer. pos: world Vector3 (panner + optional speed-of-sound delay) or null for head-locked */
    play(buf, { gain = 1, rate = 1, pos = null, delay = 0, send = 0, lowpass = 0, travel = false, ref = 1.5, rolloff = 1, bus = null, detune = 0 } = {}) {
      if (!ac || !buf || away) return null; if (live.length >= VOICES) { const o = live.shift(); try { o.s.stop(); } catch { /* already over */ } }
      const s = ac.createBufferSource(), g = ac.createGain(), nodes = [s, g]; s.buffer = buf; s.playbackRate.value = rate * slow(); s.detune.value = detune; g.gain.value = gain; let n = s;
      if (lowpass) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lowpass; n.connect(l); n = l; nodes.push(l); } n.connect(g); n = g;
      if (pos) { const d = pos.distanceTo(ctx.camera.position), pn = ac.createPanner(); pn.panningModel = d < FAR ? 'HRTF' : 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = ref; pn.rolloffFactor = rolloff; pn.positionX.value = pos.x; pn.positionY.value = pos.y; pn.positionZ.value = pos.z; n.connect(pn); n = pn; nodes.push(pn); if (travel) delay += d / 343; }
      n.connect(bus ?? dry); if (send) { const w = ac.createGain(); w.gain.value = send; n.connect(w).connect(wet); nodes.push(w); } const o = { s, rate }; live.push(o);
      s.onended = () => { const i = live.indexOf(o); if (i >= 0) live.splice(i, 1); for (const q of nodes) q.disconnect(); }; s.start(ac.currentTime + delay / (ctx.timeScale || 1)); return s;
    },
    update() { if (!ac || away) return; const L = ac.listener, c = ctx.camera; p.copy(c.position); f.set(0, 0, -1).applyQuaternion(c.quaternion); u.set(0, 1, 0).applyQuaternion(c.quaternion); if (L.positionX) { L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = u.x; L.upY.value = u.y; L.upZ.value = u.z; } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); } },
  };
  /** Another tab or another window: fade out, then stop the audio thread; the scene stands still until the player is back */
  function setAway(on) {
    if (on === away) return; away = on; clearTimeout(sleepT); if (!ac) return; const t = ac.currentTime; gate.gain.cancelScheduledValues(t);
    if (on) { gate.gain.setTargetAtTime(0, t, 0.025); sleepT = setTimeout(() => ac.suspend(), 180); } else { ac.resume(); gate.gain.setTargetAtTime(1, t, 0.06); }
  }
  const look = () => setAway(document.hidden || !document.hasFocus()); document.addEventListener('visibilitychange', () => (document.hidden ? setAway(true) : look())); addEventListener('blur', () => setAway(true)); addEventListener('focus', () => setAway(document.hidden)); addEventListener('pointerdown', () => away && setAway(false), true);
  ctx.bus.on('settings:change', ({ key }) => { if (key === 'volume' || key === 'ambience') E.applySettings(); });
  ctx.bus.on('slowmo', () => { if (ac) for (const o of live) set(o.s.playbackRate, o.rate * slow(), 0.05); }); return E;
}
