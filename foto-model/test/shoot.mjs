// node shoot.mjs  (needs puppeteer-core; run with NODE_PATH=/tmp/tnpm/node_modules)
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const errs = [];
for (const t of (process.argv[2] || '0.15,0.45').split(',')) {
  const page = await browser.newPage(); await page.setViewport({ width: 1400, height: 900 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  const q = t.includes('=') ? t : `t=${t}`; await page.goto(`http://127.0.0.1:8817/test/index.html?${q}`, { waitUntil: 'load' });
  try { await page.waitForFunction('window.__ready === true', { timeout: 90000 }); } catch (e) { console.log('TIMEOUT', errs, await page.evaluate(() => document.getElementById('info').textContent)); }
  await new Promise(r => setTimeout(r, 1500));
  if (t === (process.argv[2] || '0.15,0.45').split(',')[0]) console.log(JSON.stringify(await page.evaluate(() => window.__report), null, 1));
  await page.screenshot({ path: `/workspace/foto-model/renders/threejs_test_${q.replace(/[=&]/g, '_')}.png` });
  await page.close();
}
console.log('errors:', JSON.stringify(errs));
await browser.close();
