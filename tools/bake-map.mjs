// Export just the physics data registered by the procedural builders. Chrome is
// needed when the map changes, never when starting a match or building a client.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';

const vite = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0, hmr: false } });
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 250)); });
  for (const map of ['range', 'bazaar']) {
    await bake(page, map, errors);
  }
} finally {
  await browser?.close();
  await vite.close();
}

async function bake(page, map, errors) {
  await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/?auto&quality=low&map=${map}`);
  await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
  const data = await page.evaluate(async () => {
    G.manual = true;
    const range = G.map.id === 'range';
    const DRILLS = range ? (await import('/src/game/drill-defs.js')).DRILLS : [];
    const pads = {};
    for (const d of DRILLS) for (const sidearm of [false, true]) {
      const { x, z, yaw, pitch } = d.place(G, { stats: { weapon: { sidearm } }, data: {} });
      pads[d.id + (d.id === 'group' && sidearm ? '-pistol' : '')] = [x, z, yaw, pitch];
    }
    const boxes = [];
    const gate = G.world.colliders.find(c => c.door);
    // The server imports the Bazaar plan directly. Only export extra scenery.
    for (const { center, half, yaw, local, door, piece } of G.world.colliders) {
      if (door || local || (!range && piece) || Math.abs(center[0]) > 110 || center[2] < -145 || center[2] > 72) continue;
      const row = [...center, ...half, yaw];
      if (!row.every(Number.isFinite)) throw Error('Invalid collider');
      const box = row.map(v => +v.toFixed(5));
      // Sample the short axis to preserve the material of thin cover.
      const axis = half.indexOf(Math.min(...half)), radius = half[axis] + 0.08;
      const dir = new G.THREE.Vector3().setComponent(axis, 1).applyAxisAngle(new G.THREE.Vector3(0, 1, 0), yaw);
      const start = new G.THREE.Vector3(...center).addScaledVector(dir, -radius);
      const h = G.world.raycast(start, dir, 2 * radius);
      if (h?.target || h?.surface === 'paper') box.push('target');
      else if (h && h.thickness > 0 && h.thickness < 0.3) box.push(h.surface, h.thickness);
      boxes.push(box);
    }
    if (!range) return { boxes };
    return { pads, door: { center: gate.center, half: gate.half }, ladders: G.structures.ladders.list, boxes };
  });
  if (errors.length || !data.boxes.length || (map === 'range' && (!data.ladders.length || data.boxes.length < 100))) throw Error('Incomplete map: ' + errors.join('\n'));
  const { boxes, ...rest } = data;
  const head = Object.keys(rest).length ? JSON.stringify(rest).slice(0, -1) + ',' : '{';
  const json = head + '\n"boxes":[\n' + boxes.map(b => JSON.stringify(b)).join(',\n') + '\n]}\n';
  const file = map === 'range' ? 'map.json' : 'bazaar.json';
  await writeFile(new URL('../server/' + file, import.meta.url), json);
  console.log(`${map}: saved ${boxes.length} colliders and ${data.ladders?.length ?? 0} ladders`);
}
