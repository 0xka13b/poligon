export function createBus() {
  const map = new Map();
  return {
    on(name, fn) { (map.get(name) ?? map.set(name, new Set()).get(name)).add(fn); return () => map.get(name)?.delete(fn); },
    emit(name, data) {
      const set = map.get(name); if (!set) return;
      for (const fn of [...set]) { try { fn(data); } catch (e) { console.error(`[bus] ${name}`, e); } }
    },
  };
}
