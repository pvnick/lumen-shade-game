// node shoot_v7.mjs '[["scene=walls&mode=after","out.png"], ...]'  (serve the repo root on :8799 first)
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const shots = JSON.parse(process.argv[2]);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 600000,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const meta = {};
for (const [qs, out] of shots) {
  const p = await b.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
  const u = new URLSearchParams(qs); await p.setViewport({ width: +(u.get('w') || 844), height: +(u.get('h') || 390) });
  await p.goto('http://localhost:8799/art/v7/preview/index.html?' + qs);
  await p.waitForFunction('window.__done === true', { timeout: 600000 });
  const r = await p.evaluate('({ err: window.__err, probes: window.__probes, stats: window.__stats })');
  if (r.err) console.log('ERR', qs, r.err);
  await p.screenshot({ path: out }); meta[out] = r; console.log('shot', out, JSON.stringify(r.stats), errs.slice(0, 4).join(' | ').slice(0, 900)); await p.close();
}
fs.writeFileSync(process.argv[3] || '/tmp/v7shots.json', JSON.stringify(meta, null, 1));
await b.close();
