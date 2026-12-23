import { PING, PONG, encodePing, encodePong, decodePing, decodePong, ticks, tickDiff } from './proto.js';
// Transport. A Peer reaches onPeer only when both channels are proven by a pong, is dropped after 4 s of silence and comes back by itself if packets resume.
export const APP = 'poligon-range-v1', CAP = 8;
const SILENCE = 4000, CONNECT = 12000, BACKLOG = 64;
const now = () => performance.now();

/** Shared by both links. A wire is {fast(buf), sure(buf), backlog(), close()}. */
function hub({ onPeer, onLeave, onError }) {
  const all = new Map(), peers = new Map(); let beat = now(), n = 0;
  const drop = (p, why) => { if (!p.open) return; p.open = false; peers.delete(p.id); onLeave?.(p, why); };
  const ping = (p) => p.wire.fast(encodePing(ticks(now())));
  const timer = setInterval(() => {
    const t = now(); n++; const woke = t - beat > 3000; beat = t; // a suspended laptop is not the other side's fault
    for (const p of [...all.values()]) {
      if (woke) p.heard = t; const age = t - p.born;
      if (!p.proven) { if (age > CONNECT) { h.remove(p.id); onError?.({ code: 'nat', id: p.id }); } else ping(p); continue; }
      if (p.open && t - p.heard > SILENCE) drop(p, 'silence'); if (age < 3000 || n % 10 === 0) ping(p);
    }
  }, 100);
  const h = {
    all, peers,
    add(id, wire) {
      h.remove(id); const p = { id, wire, open: false, proven: false, born: now(), heard: now(), rtt: 0, jitter: 0, offset: 0, best: Infinity, onFast: null, onSure: null }; all.set(id, p); ping(p); return p;
    },
    remove(id, why) { const p = all.get(id); if (!p) return; all.delete(id); drop(p, why); p.wire.close(); },
    /** one received packet */
    rx(id, buf, sure) {
      const p = all.get(id); if (!p || !(buf instanceof ArrayBuffer) || !buf.byteLength || buf.byteLength > 255) return; const v = new DataView(buf), t = now(), type = v.getUint8(0); p.heard = t;
      if (type === PING) { const m = decodePing(v); if (m) p.wire.fast(encodePong(m.t, ticks(t))); }
      else if (type === PONG) {
        const m = decodePong(v), rtt = m ? tickDiff(ticks(t), m.echo) : -1; if (rtt < 0 || rtt > 10000) return; // offset: their clock minus ours, ms, from the fastest round trip (which slowly expires)
        p.jitter += (Math.abs(rtt - (p.rtt || rtt)) - p.jitter) * 0.1; p.rtt = p.rtt ? p.rtt + (rtt - p.rtt) * 0.2 : rtt; if (rtt <= (p.best += 0.5)) { p.best = rtt; p.offset = tickDiff(m.t, ticks(t)) + rtt / 2; } p.proven = true;
      } else if (sure) p.proven = true; // they would not use this channel before our pong
      if (p.proven && !p.open && all.get(id) === p) { p.open = true; peers.set(id, p); onPeer?.(p); }
      if (type !== PING && type !== PONG && p.open) (sure ? p.onSure : p.onFast)?.(v);
    },
    sendFast(buf) { for (const p of peers.values()) if (p.wire.backlog() <= BACKLOG) p.wire.fast(buf); },
    sendSure(buf, id) { if (id !== undefined) peers.get(id)?.wire.sure(buf); else for (const p of peers.values()) p.wire.sure(buf); },
    close() { clearInterval(timer); for (const p of all.values()) { p.open = false; p.wire.close(); } all.clear(); peers.clear(); },
  };
  return h;
}

const send = (ch, buf) => { if (ch.readyState === 'open') try { ch.send(buf); } catch { /* closing */ } };
/** onError({code: 'nat' | 'relay' | 'full' | 'other', id?}) */
export async function createLink({ code, onPeer, onLeave, onError }) {
  const { joinRoom, clearUserIdentity } = await import('trystero'), h = hub({ onPeer, onLeave, onError });
  clearUserIdentity(APP).catch(() => {}); // a fresh id for every join, nothing kept in the browser: with the old id, signals of the previous visit still on the relays spoil the new handshake
  const room = joinRoom({ appId: APP, password: code, maxUsers: CAP, identity: 'none' }, code); // default STUN servers, deliberately no TURN: a relay would cost the latency this mode is built for
  room.onError((e) => onError?.({ code: { 'peer-connect-failed': 'nat', 'relay-failed': 'relay', 'room-full': 'full' }[e.code] ?? 'other', id: e.peerId, message: e.message }));
  room.onPeerJoin(({ peerId: id }) => {
    const pc = room.getPeers()[id]?.connection; if (!pc) { onError?.({ code: 'nat', id }); return; }
    // same ids on both sides and no in-band handshake; 'negotiated' ids stay clear of trystero's own channel
    const open = (label, cid, o) => { const ch = pc.createDataChannel(label, { negotiated: true, id: cid, ordered: false, priority: 'high', ...o }); ch.binaryType = 'arraybuffer'; ch.onmessage = (e) => h.rx(id, e.data, label === 'sure'); return ch; };
    const fast = open('fast', 100, { maxRetransmits: 0 }), sure = open('sure', 101);
    const p = h.add(id, { fast: (b) => send(fast, b), sure: (b) => send(sure, b), backlog: () => fast.bufferedAmount, close() { fast.onmessage = sure.onmessage = sure.onclose = null; fast.close(); sure.close(); } });
    sure.onclose = () => { if (h.all.get(id) === p) h.remove(id); };
  });
  room.onPeerLeave(({ peerId }) => h.remove(peerId));
  let selfId; try { selfId = (await room.getSelf()).peerId; } catch (e) { h.close(); room.leave(); throw e; }
  return { selfId, peers: h.peers, sendFast: h.sendFast, sendSure: h.sendSure,
    close(now_) { const pcs = now_ ? Object.values(room.getPeers()).map((p) => p.connection) : []; h.close(); room.leave().catch(() => {}); for (const pc of pcs) pc?.close(); } }; // the page is going away: no time for a polite goodbye
}

/** Same interface over a BroadcastChannel between pages of one browser, with one-way delay, jitter (+-ms) and loss (%). */
export async function createLoopLink({ code, onPeer, onLeave, onError, lat = 0, jit = 0, loss = 0 }) {
  const selfId = 'loop-' + crypto.randomUUID().slice(0, 8), bc = new BroadcastChannel(`${APP}:${code}`), h = hub({ onPeer, onLeave, onError }); let dead = false;
  const post = (to, k, buf) => { if (!dead) bc.postMessage({ from: selfId, to, k, buf }); }, wait = () => Math.max(0, lat + (Math.random() * 2 - 1) * jit);
  const add = (id) => h.add(id, { backlog: () => 0, close() {}, fast: (b) => { if (Math.random() * 100 >= loss) { b = b.slice(0); setTimeout(post, wait(), id, 'f', b); } }, sure: (b) => { b = b.slice(0); setTimeout(post, wait() + (Math.random() * 100 < loss ? 2 * lat + 50 : 0), id, 's', b); } });
  bc.onmessage = ({ data: m }) => {
    if (m.to && m.to !== selfId) return; if (m.k === 'bye') h.remove(m.from); else if (m.k === 'full') onError?.({ code: 'full' });
    else if (m.k === 'hi' || m.k === 're') { if (h.all.size >= CAP - 1 && !h.all.has(m.from)) { post(m.from, 'full'); return; } if (m.k === 'hi') post(m.from, 're'); if (!h.all.has(m.from)) add(m.from); }
    else h.rx(m.from, m.buf, m.k === 's');
  };
  post(null, 'hi');
  return { selfId, peers: h.peers, sendFast: h.sendFast, sendSure: h.sendSure, close() { post(null, 'bye'); dead = true; h.close(); bc.close(); } };
}
