// node tools/check-release.mjs URL OUTPREFIX : loading screen, gunsmith -> range -> aim, console errors
import { chromium } from 'playwright-core';
const [url, out] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(1); }, 100000);
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } }), err = []; p.on('console', (m) => m.type() === 'error' && err.push(m.text().slice(0, 300))); p.on('pageerror', (e) => err.push(String(e).slice(0, 300)));
  await p.goto(url, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.m-rules'); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: out + '-load.png' });
  await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); await p.evaluate(() => G.setState('gunsmith')); await p.waitForTimeout(2000);
  const click = (t) => p.evaluate((t) => [...document.querySelectorAll('#gunsmith button, #gunsmith [role=radio], #gunsmith [role=option], #gunsmith label')].find((x) => x.textContent.includes(t)).click(), t);
  await click('LPVO'); await p.waitForTimeout(1500); await click('Взять на рубеж'); await p.waitForTimeout(3500);
  const r = await p.evaluate(async () => { G.input.force(true); G.input.sim.tap('ads'); await new Promise((r) => setTimeout(r, 1800)); let n = 0; const e = performance.now() + 1500; while (performance.now() < e) { await new Promise((r) => requestAnimationFrame(r)); n++; } return { state: G.state, optic: G.handling.stats.loadout.optic, ads: G.handling.ads, zoom: G.handling.zoom, audio: G.audio.ac?.state, fps: Math.round(n / 1.5) }; });
  await p.screenshot({ path: out + '-ads.png' }); console.log(JSON.stringify(r), 'errors:', [...new Set(err)]);
} finally { clearTimeout(kill); await b.close(); }
