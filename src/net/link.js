// One socket per player. The server confirms admission before any game data.
import { VERSION } from './proto.js';

export function createLink({ code, map, nick, onMessage, onDisconnect }) {
  const url = import.meta.env.VITE_GAME_SERVER || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  const socket = new WebSocket(url);
  socket.binaryType = 'arraybuffer';
  let joined = false, closed = false, last = performance.now(), resolve, reject;
  const ready = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  const timer = setInterval(() => {
    if (performance.now() - last > 12000) finish('failed');
  }, 1000);

  function finish(reason) {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    socket.close();
    if (!joined) reject(Object.assign(new Error(reason), { code: reason }));
    else if (reason !== 'left') onDisconnect(reason);
  }
  function send(data) {
    if (closed || socket.readyState !== WebSocket.OPEN) return false;
    if (socket.bufferedAmount > 32768) { finish('failed'); return false; }
    socket.send(data instanceof ArrayBuffer ? data : JSON.stringify(data));
    return true;
  }
  socket.onopen = () => send({ type: 'join', version: VERSION, code, map, nick });
  socket.onclose = socket.onerror = () => finish('failed');
  socket.onmessage = ({ data }) => {
    if (closed) return;
    last = performance.now();
    let m;
    try { m = typeof data === 'string' ? JSON.parse(data) : new DataView(data); }
    catch { return finish('failed'); }
    if (m?.type === 'error') return finish(m.code);
    if (joined) return onMessage(m);
    if (m?.type !== 'welcome' || m.version !== VERSION || m.map !== map) return finish('version');
    joined = true;
    resolve(m);
  };
  return { ready, send, close: () => finish('left') };
}
