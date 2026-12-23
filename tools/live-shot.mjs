import { chromium } from 'playwright-core';
const u = process.argv[2], b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] }), errs = [], k = setTimeout(() => { console.log('TIMEOUT', errs); process.exit(1); }, 85000);
try { const cx = await b.newContext({ viewport: { width: 1280, height: 720 } }), pg = async (url) => { const p = await cx.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); await p.goto(url); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); return p; };
  const A = await pg(u); await A.getByText('Создать комнату').first().click(); await A.waitForFunction(() => /room=/.test(location.hash)); const link = await A.evaluate(() => location.href);
  const B = await pg(link); await B.getByText('Войти в комнату').last().click(); await B.waitForFunction(() => G.net.peers.size === 1, null, { timeout: 30000 }); await A.waitForFunction(() => G.net.peers.size === 1, null, { timeout: 15000 });
  await A.waitForTimeout(2500); console.log('two players joined by link; rtt ms', await A.evaluate(() => [...G.net.peers.values()][0].rtt), 'errors', errs);
} finally { clearTimeout(k); await b.close(); }
