import puppeteer from 'puppeteer-core';
const shots = JSON.parse(process.argv[2]);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const [qs, out] of shots) {
  const p = await b.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
  const u = new URLSearchParams(qs); await p.setViewport({ width: +(u.get('w') || 1600), height: +(u.get('h') || 900) });
  await p.goto('http://localhost:8799/preview/viewer/index.html?' + qs);
  await p.waitForFunction('window.__done === true', { timeout: 600000 });
  const err = await p.evaluate('window.__err'); if (err) console.log('ERR', qs, err);
  await p.screenshot({ path: out }); console.log('shot', out, errs.slice(0, 3).join(' | ')); await p.close();
}
await b.close();
