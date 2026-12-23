/** Keyboard/mouse -> actions. `held(a)` level, `pressed(a)`/`released(a)` edges valid for one frame, `look` accumulated mouse px. */
export const BINDINGS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  sprint: ['ShiftLeft'], jump: ['Space'], walk: ['AltLeft'], crouch: ['KeyC', 'ControlLeft'], prone: ['KeyZ'],
  leanL: ['KeyQ'], leanR: ['KeyE'],
  fire: ['Mouse0'], ads: ['Mouse2'], reload: ['KeyR'], magCheck: ['KeyT'], inspect: ['KeyF'], fireMode: ['KeyX'],
  light: ['KeyL'], laser: ['KeyP'], canted: ['Mouse1'],
  zeroUp: ['PageUp'], zeroDown: ['PageDown'],
  gunsmith: ['KeyB', 'Tab'], drills: ['KeyM'], interact: ['KeyG'], cameraMode: ['KeyK'], nvg: ['KeyN'], slowmo: ['KeyJ'], hud: ['KeyH'],
  w1: ['Digit1'], w2: ['Digit2'], w3: ['Digit3'], w4: ['Digit4'], w5: ['Digit5'], w6: ['Digit6'], w7: ['Digit7'], w8: ['Digit8'], w9: ['Digit9'], w10: ['Digit0'],
};
export function createInput(dom, bus) {
  const down = new Set(), hit = new Set(), up = new Set();
  const look = { x: 0, y: 0 }; let wheel = 0, locked = false, forced = false;
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '');
  const press = (c) => { if (!down.has(c)) hit.add(c); down.add(c); };
  const release = (c) => { if (down.delete(c)) up.add(c); };
  addEventListener('keydown', (e) => { if (typing(e)) return; if (e.code === 'Tab' || (locked && !e.metaKey)) e.preventDefault(); if (!e.repeat) press(e.code); });
  addEventListener('keyup', (e) => release(e.code));
  addEventListener('blur', () => { for (const c of [...down]) release(c); });
  addEventListener('mousedown', (e) => { if (locked) { press('Mouse' + e.button); e.preventDefault(); } });
  addEventListener('mouseup', (e) => release('Mouse' + e.button));
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousemove', (e) => { if (locked && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { look.x += e.movementX; look.y += e.movementY; } });
  addEventListener('wheel', (e) => { if (locked) wheel += Math.sign(e.deltaY); }, { passive: true });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === dom; if (!locked) for (const c of [...down]) release(c); bus.emit('input:lock', { locked }); });
  const any = (set, a) => (BINDINGS[a] || []).some((c) => set.has(c));
  return {
    look, BINDINGS,
    get locked() { return locked || forced; },
    get wheel() { return wheel; },
    held: (a) => any(down, a), pressed: (a) => any(hit, a), released: (a) => any(up, a),
    async lock() { try { await dom.requestPointerLock({ unadjustedMovement: true }); } catch { try { await dom.requestPointerLock(); } catch { /* the browser refuses for ~1 s after Esc; the menu stays up */ } } },
    unlock() { document.exitPointerLock?.(); },
    /** test hooks: drive the game without a real pointer lock */
    force(v) { forced = v; }, sim: { down: (a) => press(BINDINGS[a][0]), up: (a) => release(BINDINGS[a][0]), tap: (a) => { press(BINDINGS[a][0]); setTimeout(() => release(BINDINGS[a][0]), 60); }, look: (x, y) => { look.x += x; look.y += y; }, wheel: (n) => { wheel += n; } },
    endFrame() { hit.clear(); up.clear(); look.x = look.y = 0; wheel = 0; },
  };
}
