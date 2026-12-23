// node tools/smoke.mjs BASEURL : 3 cold starts (player must stand on the floor), all guns fire + reload, every drill starts and stops
import { chromium } from 'playwright-core';
const base = process.argv[2] || 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] }), err = new Set(), out = {};
const kill = setTimeout(() => { console.log('TIMEOUT', JSON.stringify(out), [...err]); process.exit(1); }, 110000);
try {
  const open = async (q) => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('console', (m) => m.type() === 'error' && err.add(m.text().slice(0, 260))); p.on('pageerror', (e) => err.add(String(e).slice(0, 260))); await p.goto(base + q); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); return p; };
  out.startY = []; let p; for (let i = 0; i < 3; i++) { await p?.close(); p = await open('index.html?auto&weapon=' + ['awm', 'm4a1', 'm4a1'][i]); await p.waitForTimeout(700); out.startY.push(await p.evaluate(() => +G.player.position.y.toFixed(2))); }
  out.guns = await p.evaluate(async () => { G.manual = true; const R = G.pipeline.render, S = G.scope.render; G.pipeline.render = () => {}; G.scope.render = () => {}; const I = G.input.sim, r = [];
    for (const id of ['ak74m', 'scarh', 'mp5', 'g17', 'm1911', 'python', 'r870', 'awm', 'm249', 'm4a1']) { await G.handling.equip(id); G.step(60, 1 / 20); const a = G.handling.mag; for (let i = 0; i < 3; i++) { I.down('fire'); G.step(3, 1 / 30); I.up('fire'); G.step(45, 1 / 25); } const m = G.handling.mag; I.down('reload'); G.step(1); I.up('reload'); G.step(260, 1 / 20); const ok = G.viewmodel.model.id === id && m < a && G.handling.mag >= a - 1 && Number.isFinite(G.player.position.y); r.push(ok ? id : `BAD ${id} ${a}>${m}>${G.handling.mag}`); }
    G.pipeline.render = R; G.scope.render = S; return r; });
  out.drills = await p.evaluate(() => { const R = G.pipeline.render; G.pipeline.render = () => {}; const r = []; for (const d of G.drills.list) { try { G.drills.start(d.id); G.step(120, 1 / 20); r.push(`${d.id}:${G.drills.active ? 'runs' : '-'}`); G.drills.stop(); G.step(2); } catch (e) { r.push(`BAD ${d.id} ${e.message}`); } } G.pipeline.render = R; return r; });
  console.log(JSON.stringify(out, null, 1), 'errors:', [...err]);
} finally { clearTimeout(kill); await b.close(); }
