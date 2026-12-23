// Headless screenshots with the real GPU. The dev server must run on :5180.
//   node tools/shot.mjs OUT.png "viewer.html?weapon=m4a1&view=left" [OUT2.png "index.html?auto&..."] [--size 1600x900] [--wait ms] [--eval "js"] [--timeout ms] [--quiet]
// --eval runs in the page before the picture (may be async); its return value is printed. In index.html the ctx is window.G; set G.manual=true and call G.step(n,dt) for deterministic frames.
import { chromium } from 'playwright-core';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); if (i < 0) return d; return a.splice(i, 2)[1]; }, flag = (k) => { const i = a.indexOf('--' + k); if (i < 0) return false; a.splice(i, 1); return true; };
const [w, h] = opt('size', '1600x900').split('x').map(Number), wait = +opt('wait', 300), ev = opt('eval', ''), timeout = +opt('timeout', 90000), quiet = flag('quiet'), base = opt('base', 'http://localhost:5180/');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'] }); let bad = 0;
setTimeout(() => { console.log('FAIL: shot.mjs exceeded 240 s'); process.exit(1); }, 240000).unref();
try { for (let i = 0; i < a.length; i += 2) {
  const p = await b.newPage({ viewport: { width: w, height: h } }), log = []; p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || /^\[/.test(m.text())) log.push(`${m.type()}: ${m.text().slice(0, 900)}`); }); p.on('pageerror', (e) => log.push('pageerror: ' + (e.stack || e).toString().slice(0, 900)));
  try { await p.goto(base + a[i + 1]); await p.waitForFunction(() => window.__ready, null, { timeout }); if (ev) { const r = await p.evaluate(`(async()=>{${ev.includes('return') ? ev : 'return (' + ev + ')'}})()`); if (r !== undefined) console.log('eval:', JSON.stringify(r)); } await p.waitForTimeout(wait); await p.screenshot({ path: a[i] }); console.log('ok', a[i]); } catch (e) { bad = 1; console.log('FAIL', a[i], String(e).slice(0, 400)); await p.screenshot({ path: a[i] }).catch(() => {}); }
  if (!quiet) for (const l of [...new Set(log)].slice(0, 12)) console.log('  ', l); await p.close(); } } finally { await b.close(); } process.exit(bad);
