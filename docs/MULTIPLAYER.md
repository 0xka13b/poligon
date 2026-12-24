# Multiplayer

One Node.js process owns the rooms. Each browser has one WebSocket connection to that process. The browser opens the connection only when the user accepts an invitation, creates a room or joins by code. The game does not exchange player IP addresses.

## Local play

Use Node.js 22.13+ and run `npm ci`. For development, `npm run dev` runs both parts at http://localhost:5180. For a production build, run `npm run build` followed by `npm start`. The default address is http://127.0.0.1:8080. `npm run preview` also includes the multiplayer server.

1. Open the game, pick **Полигон** or **Базар** under **Карта комнаты**, and click **Создать комнату** in the menu.
2. Share the six-character code or click **Скопировать ссылку**. Invitations put the code in the URL fragment, for example `#room=ABC234`. Codes starting with **B** select Bazaar. Entering a code for the other map reloads the game there and completes the join.
3. On another computer, open the invitation and click **Войти в комнату**, or type the code in **Код комнаты**. Choose **Выйти на рубеж** to play. Hold Tab to see the scores.

For a LAN, run `HOST=0.0.0.0 npm start` after building, then open the game via the server's LAN address on both computers. A link copied from localhost only works on the same computer. If the browser blocks clipboard access over HTTP, copy the address bar or use the code.

## Hosting

### One container

```bash
docker build -t poligon .
docker run --rm -p 127.0.0.1:8080:8080 poligon
```

The container serves the game on port 8080. For public play, put a TLS reverse proxy in front of it. The proxy must forward the original host and support WebSocket upgrades on `/ws`. For example, a Caddyfile on the same host can use the following configuration after you replace the domain.

```caddyfile
range.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

A direct Node deployment needs `server/`, `src/`, `package.json`, the lockfile, production dependencies and the built `dist/`. `HOST` and `PORT` configure the listener. The server returns HTTP 200 at `GET /healthz`. SIGINT and SIGTERM close the sockets and stop the server.

### Separate static site and game server

For a static frontend such as the Vercel deployment, set the public WebSocket URL **when building the client**. Clients on an HTTPS page need `wss://`.

```bash
VITE_GAME_SERVER=wss://game.example.com/ws npm run build
```

Publish `dist/` to the static site. On the machine running Node, set the exact browser origin including scheme and any nondefault port, without a trailing slash. Use a comma-separated list to allow multiple sites.

```bash
npm ci --omit=dev
GAME_ORIGINS=https://range.example.com PORT=8080 npm start
```

This process can run without `dist/` when only the WebSocket endpoint and health check are needed. Serve it behind TLS as above. Without an override, the browser uses the current page's host and `/ws`. Matching the page host is allowed by default. With `VITE_GAME_SERVER` set in Vite's process environment, dev and preview use that endpoint as well.

Use one running instance per pool of rooms. A room exists in memory until its last connection leaves or the process exits. Anyone with the code may join. There are no accounts or durable scores. Rejoining creates a fresh player and keeps the scores of the players who stayed. Running replicas behind a random load balancer will split rooms. Default admission limits are 64 rooms, 256 connections in total and 8 players per room. These are resource limits, not measured capacity guarantees.

## Simulation and protocol

- `server/socket.js` owns admission, version checks, random room codes, connection budgets, heartbeats and cleanup. The first JSON message is `join`. An empty code creates a room on the requested map. The server checks the map against the room code on join. A nonempty code must identify an existing room. `welcome` contains the player's slot, spawn, roster, scores and door state. Error messages distinguish a missing room, a full room, bad code and version mismatch.
- `src/net/proto.js` defines the versioned binary format. `INPUT` carries a sequence number, spawn generation, elapsed time, key mask, stance, view angles and optional shot. The server accepts no client health, kills, damage, victim IDs, spawn coordinates or movement coordinates. Equipment changes use part IDs from the shared catalogue. Reload duration and magazine capacity are checked on the server. Reserve ammunition and the gun animations remain local.
- `server/player.js` runs the shared controller on received inputs with a server-time budget. It caps banked movement time at 150 ms. `src/net/commands.js` predicts movement locally and corrects the difference at the acknowledged sequence. The server can move a player to their assigned lane or to a known drill start. A move or respawn invalidates commands from the previous location.
- `server/room.js` updates projectiles, hitboxes and respawns about 60 times a second. It broadcasts binary snapshots at a target of 30 Hz. `src/net/remote.js` interpolates poses and limits extrapolation to 100 ms. The server sends accepted shots immediately and publishes confirmed damage and scores as events. The HUD shows the local round trip to the server.
- The server checks the shot against the equipped weapon, muzzle position, aim, cadence and ammo. It runs the shared 120 Hz projectile solver with drag, gravity, wind, penetration and ricochets. A short history of hitbox transforms compensates for measured delay up to 160 ms. The client supplies its aim and animated muzzle offset, so these checks cannot prevent aim assistance.
- On the range, the firing line and base (`z > -0.75`) are safe both ways. Bazaar has no safe zone or drill teleports. The server chooses among its 26 spawn points, preferring cover and distance from other players. First entry to Bazaar grants the same protection as a respawn. Players have 100 HP. A kill triggers a three-second wait, then a server-selected spawn away from live players and 1.5 seconds of protection that ends on firing. Players in menus or hidden tabs become invulnerable after one second. Slow motion is disabled in a room. All participants use the same wind with a mean of 2 m/s. Drills, targets and breakables run locally.
- The server refuses messages over 1 KiB and limits message frequency. Slow sockets skip intermediate snapshots, then disconnect if their backlog keeps growing. If the connection is lost, the client removes peers and returns to solo play. Rejoin via the menu.

## Map and tests

`server/world.js` builds the range terrain from the same triangles as the browser. Bazaar uses the shared plan for walls, roofs, props, stairs and ramps. It represents cover using oriented collision boxes and sampled material thickness. A box can differ from detailed scenery, especially furniture, thin props and vehicle openings. The shoot house door switches between open and closed on the server while clients animate it. The server uses the same avatar bone transforms and hitboxes as the browser.

After changing procedural structures, collision boxes, ladders or drill starts, run `npm run bake:map` and include the updated range data in `server/map.json` and extra Bazaar colliders in `server/bazaar.json`. The exporter opens a temporary Vite server and headless Chrome. No browser is needed at server runtime.

| Command | Coverage |
|---|---|
| `npm test` | Binary codecs, interpolation, real WebSocket connections, room limits, invalid messages, movement, combat, respawn and door state |
| `npm run test:net` | Production build and two Chrome pages playing through an ephemeral local server |
| `node tools/test-map.mjs --net` | Create a Bazaar room from the range, join by code and verify kills and respawns |
| `node tools/test-map-play.mjs net maps range` | Cover, spawn selection, map switching, invitations and range loading |
| `node tools/live-shot.mjs http://127.0.0.1:8080/` | Invitation link from the regular start menu against a running build |
| `node tools/test-ballistics.mjs` | Shared projectile solver |
| `node tools/smoke.mjs http://127.0.0.1:8080/` | Solo startup, weapons and drills against a running build |

The Chrome checks require an installed Chrome browser with WebGL2.
