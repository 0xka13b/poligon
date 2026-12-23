/** Small DOM helpers: every setter touches the page only when its value really changes. */
export const el = (cls, parent, tag = 'div', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };
export const svg = (cls, parent, box, inner) => { const w = el('', null); w.innerHTML = `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${inner}</svg>`; return parent.appendChild(w.firstChild); };
export const text = (e, v = e.textContent) => (s) => { if (s !== v) { v = s; e.textContent = s; } };
export const flag = (e, cls, v = e.classList.contains(cls)) => (b) => { b = !!b; if (b !== v) { v = b; e.classList.toggle(cls, b); } };
/** restart a CSS animation class */
export const pulse = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
const NB = '\u00a0';
export const num = (v, d = 0) => { const s = Math.abs(v).toFixed(d), [i, f] = s.split('.'); return (v < 0 && +s ? '−' : '') + i.replace(/\B(?=(\d{3})+$)/g, NB) + (f ? ',' + f : ''); };
export const metres = (d) => (d < 10 ? num(d, 1) : num(d));
/** 1 выстрел, 3 выстрела, 5 выстрелов */
export const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
export const P2 = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0'));
/** m:ss,cc */
export const clockText = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60), c = Math.floor((t % 1) * 100); return `${m}:${P2[s]},${P2[c]}`; };
