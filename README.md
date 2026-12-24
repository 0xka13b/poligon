# Полигон

A first-person firing range in the browser, shot like body-camera footage. Built with three.js.

**[Play it](https://poligon-ten.vercel.app)** (desktop, mouse and keyboard, a decent GPU). The interface is in Russian.

![Firing line](docs/range.jpg)

## What is in it

- **Ten guns:** M4A1, AK-74M, SCAR-H, MP5A3, Glock 17, M1911A1, Python .357, Remington 870, AWM and M249, modelled in code at real-world scale, with reload, inspect and field-strip views.
- **Gunsmith:** optics, muzzle devices, barrels, stocks, grips, lights and lasers, magazines, ammunition, finishes and wear. Parts change how the gun handles.
- **Ballistics:** flight time, drop, drag, wind, penetration and ricochets. Magnified optics render a real second view.
- **Range:** paper, steel, pop-ups, breakables, gongs out to 800 m, a kill house, a battlefield, eight timed drills.
- **Bazaar:** a second map made for player against player, a desert town with three lanes and two sites. Pick it in the menu.
- **Multiplayer:** free-for-all for up to 8 players over WebRTC, joined by link.
- **Look and sound:** body camera, clean camera and night vision, four times of day. Models, textures and sounds are generated in code.

![Battlefield](docs/battlefield.jpg)
![Gunsmith](docs/gunsmith.jpg)
![Bazaar](docs/bazaar.jpg)

## Controls

| Key | Action |
|---|---|
| WASD, Shift, Alt, Space | move, sprint, slow walk, jump or vault |
| C / Z, Q / E | crouch / prone, lean |
| LMB / RMB, wheel | fire / toggle aim, zoom |
| R, T, X, F | reload, check magazine, fire mode, inspect |
| B, M | gunsmith, drills |
| 1–9, 0 | choose a gun |
| L, P | weapon light, laser |
| K, N, J, H | clean camera, night vision, slow motion, HUD |

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:5180. `npm run build` writes a static site to `dist`.

`viewer.html?weapon=m4a1` shows a single gun. The scripts in `tools/` drive an installed Chrome for screenshots and checks, for example `node tools/smoke.mjs` while the dev server is running.

## Multiplayer notes

Players connect directly to each other, so people in a room can learn each other's IP addresses. Public relays are used only to set up the connection. There is no TURN server, so some networks cannot connect. Hits are decided by the shooter's browser and there is no anti-cheat: play with friends.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md) and [docs/MAPS.md](docs/MAPS.md).
