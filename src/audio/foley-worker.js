// Renders the sound bank off the main thread, in the order the page asks for it.
import { renderSound } from './foley-bank.js';
self.onmessage = ({ data }) => { for (const [name, v] of data) { let r; try { r = renderSound(name, v); } catch (e) { console.error('[foley-worker]', name, e); r = { name, v, ch: [] }; } self.postMessage(r, r.ch.map((c) => c.buffer)); } };
