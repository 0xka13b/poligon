# Maps

The game has two maps. A page shows one of them; changing the map reloads the page.

| Map | Address | What it is |
|---|---|---|
| Полигон (`range`) | `/` | the firing range: targets, drills, long distances |
| Базар (`bazaar`) | `/?map=bazaar` | a desert town for player against player: three lanes, two sites, 26 spawns |

## Switching

The browser and server share map IDs and the room code format in `src/maps/room.js`. The browser builds links in `src/maps/maps.js`. Codes that start with **B** are bazaar rooms, all others are range rooms, so a code or a link always leads to the right map. `travel(id)` changes the map and keeps the other query parameters. Useful in development: `?map=bazaar&auto&weapon=m4a1&pos=x,z,yaw,pitch&time=night`.

`src/main.js` loads one map module, which exports `createMap()`, `createDrills()` and `build(ctx, step)`. The rest of the game reads `ctx.map`:

- `id, name, pvp, bounds, spawn, view, spawns, markers, isSafe`
- `groundHeight(x, z)`, `groundNormal`, `surfaceAt`: the floor under feet and bullets
- `climb: false`: no scrambling up terrain, and a vault over a high edge ends in a fall
- `times, time, timeKey`: the times of day in the menu, the default, and the setting that stores the choice
- optional: `plan`, `createAmbience`, `lamps` and `cover` (light under roofs for the gun and other players)

## The plan of the bazaar

`src/maps/bazaar/plan.js` is plain data in metres: north is -Z, y is absolute, rectangles sit on a 0.5 m grid. `FLOORS` (flat, sloped or stairs; the later one wins), `ROOFS`, `TOPS` (parapets and ledges), `MASSES` (building heights), `PROPS`, `SPAWNS`, `ZONES`. Walls (`WALLS`, `FACES`) and all their colliders are derived from it, so moving a wall means changing a floor rectangle. A ledge up to 1.15 m can be climbed from the ground, about 1.55 m with a jump.

After any change run `node tools/test-map.mjs --node`. The game server reads the plan directly. Run `npm run bake:map` after changing additional colliders in zone builders.

## Dressing

Every `zone-*.js` in the folder draws part of the plan. It names what it takes over; anything not taken is drawn as a greybox, and the plan's colliders always stay.

```js
export const takes = ['mid', 'catwalk:walls', 'p-short'];   // zones, zone:floors|walls|roofs|props, or single ids
export default function build(ctx, plan, kit) {
  const b = kit.batch('mid'), Z = plan.ofZone('mid');
  for (const f of Z.floors) kit.ground(b, f, plan);
  for (const f of Z.faces) kit.face(b, f, { tint: 'cream' });
  for (const r of Z.roofs) kit.roof(b, { x: r.x, z: r.z, y: r.y, t: r.top - r.y });
  for (const p of Z.props) kit.prop(b, p, plan);
  b.build();                                                 // merges the meshes and registers them for bullets
}
```

`kit.js` holds about 40 builders (walls with openings, arches, doors, windows, awnings, crates, cars, palms, signs, decals); the comment at its top lists every option with an example. Rules that keep the map fast and clean:

- Never add lights. Lamps are `kit.lamp`; covered rooms use `litKit` from `zone-west-light.js`, a fixed table of lamps inside the material. Lamps listed there also reach the gun and other players through `cover.js`.
- Two surfaces must not share a plane: end one of them a few millimetres short.
- Props of your own bring their colliders unless you pass `solid: false`.
- The dev server runs without hot reload. After adding a new `zone-*.js`, touch `src/maps/bazaar/index.js`.

`sky.js` has the times of day, the skyline and the flood lamps, `look-ambience.js` the sound. `/maps-kit.html?time=noon&at=x,y,z,yaw,pitch` shows the kit on a bench street.

## Tests

Run `npm run dev` for standalone browser checks. The multiplayer tests start a temporary server automatically.

| Command | Checks |
|---|---|
| `node tools/test-map.mjs --node` | geometry: reachable floor, roofs out of reach, spawns, route times, sightlines |
| `node tools/test-map.mjs` | the same on the drawn map, then real walks; writes `shots/map-plan.png` |
| `node tools/test-map.mjs --net` | two pages in a room: kills and respawns |
| `node tools/test-map-play.mjs [walk grid rays maps net range]` | random walks, picture against colliders, bullets against walls, room links, bodies on stairs. `SLOW=3` in front gives a busy machine more time |

`walk` and `grid` are strict: they report every frame with the lens touching an awning and every floor ornament over 5 cm, so a few `FAIL` lines there are expected. Look at the examples they print.
