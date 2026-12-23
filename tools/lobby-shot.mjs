import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] }), errs = [];
const k = setTimeout(() => process.exit(1), 80000);
try { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.goto('http://localhost:5191/'); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 }); await p.waitForTimeout(600); await p.screenshot({ path: 'shots/_lobby1.png' });
  const w = await p.evaluate(() => G.handling.id); await p.getByText('Создать комнату').first().click(); await p.waitForTimeout(5000); await p.screenshot({ path: 'shots/_lobby2.png' });
  console.log(JSON.stringify({ hash: await p.evaluate(() => location.hash.replace(/=.*/, '=…')), active: await p.evaluate(() => G.net.active), gunSame: w === await p.evaluate(() => G.handling.id), errs }));
} finally { clearTimeout(k); await b.close(); }
