import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { VERSION, CODE, SNAPSHOT, cleanNick, decodeInput } from '../src/net/proto.js';
import { createRoom } from './room.js';
import { MAPS, mapOfCode } from '../src/maps/room.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function roomCode(rooms, map) {
  let code;
  do {
    code = Array.from(randomBytes(6), b => alphabet[b & 31]).join('');
    if (map === 'bazaar') code = 'B' + code.slice(1);
  } while (mapOfCode(code) !== map || rooms.has(code));
  return code;
}

export function attachGame(server, { origins = process.env.GAME_ORIGINS, maxRooms = 64, maxClients = 256 } = {}) {
  const allowed = new Set(origins?.split(',').map(s => s.trim()).filter(Boolean));
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  const rooms = new Map();
  let closed = false;
  function upgrade(req, socket, head) {
    if (req.url !== '/ws') return;
    const { origin, host } = req.headers;
    if (closed || wss.clients.size >= maxClients) return socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    if (origin && !allowed.has(origin) && origin !== 'https://' + host && origin !== 'http://' + host) {
      return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  }
  server.on('upgrade', upgrade);

  wss.on('connection', ws => {
    let room, player, ended = false, budget = 120, last = performance.now(), pingAt = 0;
    const timeout = setTimeout(() => ws.terminate(), 8000);
    function cleanup() {
      if (ended) return;
      ended = true;
      clearTimeout(timeout);
      if (player) {
        room.leave(player);
        if (!room.players.size) rooms.delete(room.code);
      }
    }
    function send(m) {
      if (ended || ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > 256 * 1024) return ws.terminate();
      if (m instanceof ArrayBuffer && new Uint8Array(m)[0] === SNAPSHOT && ws.bufferedAmount > 8192) return;
      ws.send(m instanceof ArrayBuffer ? m : JSON.stringify(m));
    }
    function error(code) {
      send({ type: 'error', code });
      ws.close(1008, code);
      cleanup();
    }
    function join(m, now) {
      if (m?.type !== 'join' || typeof m.nick !== 'string') return error('failed');
      if (m.version !== VERSION) return error('version');
      if (typeof m.code !== 'string' || (m.code && !CODE.test(m.code))) return error('badcode');
      let code = m.code;
      const map = m.map === undefined ? mapOfCode(code) : m.map;
      if (typeof map !== 'string' || !Object.hasOwn(MAPS, map) || (code && mapOfCode(code) !== map)) return error('badcode');
      if (!code) {
        if (rooms.size >= maxRooms) return error('busy');
        code = roomCode(rooms, map);
        rooms.set(code, createRoom(code, now));
      }
      room = rooms.get(code);
      if (!room) return error('missing');
      player = room.join(cleanNick(m.nick) || 'Боец', send, now);
      if (!player) return error('full');
      clearTimeout(timeout);
      ws.check();
    }

    ws.check = () => {
      if (!player || ended || ws.readyState !== WebSocket.OPEN) return;
      if (pingAt) {
        if (performance.now() - pingAt > 10000) ws.terminate();
        return;
      }
      pingAt = performance.now();
      ws.ping(String(pingAt));
    };
    ws.on('pong', data => {
      if (!pingAt || data.toString() !== String(pingAt)) return;
      const ms = Math.max(1, Math.round(performance.now() - pingAt));
      player.rtt = player.rtt ? 0.8 * player.rtt + 0.2 * ms : ms;
      pingAt = 0;
    });
    ws.on('error', () => ws.terminate());
    ws.on('close', cleanup);
    ws.on('message', (data, binary) => {
      if (ended) return;
      const now = performance.now();
      budget = Math.min(120, budget + (now - last) * 0.12) - (binary ? 1 : 10);
      last = now;
      if (budget < 0) return error('rate');
      if (binary) {
        if (!player) return error('failed');
        const m = decodeInput(new DataView(data.buffer, data.byteOffset, data.byteLength));
        if (m) room.input(player, m, now);
        return;
      }
      let m;
      try { m = JSON.parse(data.toString()); } catch { return error('failed'); }
      if (!player) return join(m, now);
      if (m?.type === 'equip') player.equip(m.weapon, m.parts, now);
      else if (m?.type === 'door' && typeof m.open === 'boolean') room.door(player, m.open, now);
      else if (m?.type === 'endDrill') player.endDrill();
      else if (m?.type === 'move' && typeof m.pad === 'string') room.move(player, m.pad, now);
    });
  });

  const heartbeat = setInterval(() => { for (const ws of wss.clients) ws.check(); }, 2000);
  const tick = setInterval(() => {
    const now = performance.now();
    for (const room of rooms.values()) room.tick(now);
  }, 1000 / 60);

  function close() {
    if (closed) return;
    closed = true;
    clearInterval(tick);
    clearInterval(heartbeat);
    server.off('upgrade', upgrade);
    for (const ws of wss.clients) ws.terminate();
    wss.close();
  }
  server.once('close', close);
  return { rooms, close };
}
