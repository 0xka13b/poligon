# Multiplayer (lean, latency first)
Full-mesh P2P over WebRTC, up to 8 players, free for all. No game server. All code in `src/net/`; heavy modules load by dynamic import on joining. Single player must cost nothing.

**Latency rules.** (1) Two own RTCDataChannels per peer, created with `negotiated:true` and fixed ids on the RTCPeerConnection that trystero exposes: `fast` {ordered:false, maxRetransmits:0} and `sure` {ordered:false} (reliable, unordered). trystero is used ONLY for signalling and presence. (2) Binary only (DataView), no JSON in play. (3) A shot is sent synchronously inside the `weapon:fire` handler, a pose in the same tick that computed it. (4) Never queue poses: skip when `fast.bufferedAmount` > 0 backlog of one packet; the newest always wins (u16 sequence, wrap safe). (5) The shooter decides hits, against what the shooter sees: zero perceived delay. (6) Interpolation delay per peer adapts to measured jitter: target one send interval + jitter, 20..100 ms, then at most 100 ms extrapolation. (7) No allocations per frame in play. Clock offset per peer: ping/pong over `fast`, lowest-RTT sample wins.

**Identity.** Room code: 6 chars from an unambiguous alphabet, crypto random, carried in the URL hash `#room=ABC234` (never the query string). appId `poligon-range-v1`; the code is also trystero's `password`. No names of real people, no storage of others' data; nick is local, max 14 chars, sent on `sure`, rendered with textContent only. Everything received is untrusted: check length, type, finite numbers, ranges; drop bad packets; rate-limit.

## Files and exports
- `index.js` `createNet(ctx)` → `{active:false, join(code?), leave(), update(realDt), peers:Map, me, ...}`; `active` is true only while in a room. Lazily imports the rest.
- `link.js` `createLink({code, onPeer, onLeave, onError})` → `{selfId, peers:Map<id,Peer>, sendFast(buf), sendSure(buf,id?), close()}`; `Peer {id, open, rtt, jitter, offset, onFast(view), onSure(view)}`. Also `createLoopLink()` with the same interface and configurable delay/jitter/loss (BroadcastChannel between two pages of one browser context) for tests: `?net=loop&lat=40&jit=10&loss=5`.
- `proto.js` pure encode/decode for POSE, SHOT, HIT, DEATH, SPAWN, HELLO, PING, PONG; quantised; documented byte layout; unit-tested in node.
- `remote.js` per-peer snapshot ring and `sample(now, out)` → pose.
- `avatar.js` `createAvatar(ctx)` → `{root, setPose(pose, dt), setWeapon(id), fire(), hit(zone), die(dir), revive(), muzzle(outVec3), hitboxes:[Mesh{userData.zone}], setName(s), dispose()}`.
- `combat.js` `createCombat(ctx, net)` → hp, damage, death, respawn, scores, remote shots (tracer, flash, positional sound), hit registration.
- `ui.js`, `ui.css` `createNetUi(ctx, net)` → lobby entry, invite, HUD layer, kill feed, scoreboard (Tab), death screen.

**pose** `{x,y,z, yaw, pitch, lean, stance:0|1|2, moving, sprint, grounded, vaulting, ads, reloading, light, laser, weapon, away, safe, alive, t}`; world metres, radians, feet position.
**net bus events** `net:state {active, code, status}` · `net:join {id,nick}` · `net:leave {id,nick}` · `net:shot {id, weapon, origin, dir, suppressed}` · `net:hit {to|from, zone, dmg, kill}` · `net:hurt {from}` (accepted by the victim) · `net:kill {killer, victim, weapon, zone, distance}` · `net:death {by}` · `net:respawn`.
**Peer object used by all**: `net.peers.get(id)` → `{id, nick, color, pose, avatar, hp, kills, deaths, rtt, away, alive}`; `net.me` → `{id, nick, hp, kills, deaths, alive, safe}`.

**Rules.** The firing shed (|x| < 16.3, z -0.75..7.35) and the base behind it (z > -0.75) are a safe zone both ways: nobody there deals or takes player damage, so the range stays a range. Everything downrange is live. 100 hp, damage from energy at impact, zone (head x4, torso x1, limb x0.6) and remaining energy after penetration; regen none; respawn 3 s at a random point far from enemies; 1.5 s spawn protection, lost on firing. Paused/menu/hidden = `away`, cannot be hurt after 1 s. Slow motion is off in a room. Drills and targets stay local to each player and remote bullets never touch them.
