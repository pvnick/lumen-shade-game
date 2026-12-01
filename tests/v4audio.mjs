// v4 shade-audio verification: script Foto between sun / dapple / deep shade and log mixer levels in real time.
import puppeteer from 'puppeteer-core';
const URL0 = process.argv[2] || 'http://localhost:8765/';
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--window-size=960,600'] });
const page = await browser.newPage(); await page.setViewport({ width: 960, height: 600 });
const errs = []; page.on('pageerror', e => errs.push('pageerror: ' + e.message)); page.on('console', m => { if (['error', 'warning', 'warn'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); });
await page.goto(URL0 + (URL0.includes('?') ? '&' : '?') + 't=0.4&autoplay&q=low&capture', { waitUntil: 'load' });
await page.waitForFunction('window.__game && window.__game.frame', { timeout: 90000 });
await page.evaluate(() => __game.music.start());
await page.waitForFunction('window.__game.music.ready', { timeout: 90000 });
// drive the game at real time without rendering (capture mode): game seconds == audio-clock seconds
await page.evaluate(() => { let last = performance.now(); window.__drive = setInterval(() => { const now = performance.now(); const n = Math.max(1, Math.round((now - last) / (1000 / 30))); last += n * 1000 / 30; __game.frame(Math.min(n, 6), false); }, 33); });
await page.waitForFunction('window.__game.foto', { timeout: 60000 }).catch(() => errs.push('foto never loaded'));
const spots = await page.evaluate(() => { const G = __game, out = { sun: null, dapple: null, shade: null }, cands = { sun: [], dapple: [], shade: [] };
  for (let z = -80; z <= 80; z += 2) for (let x = -40; x <= 40; x += 2) {
    const e = G.expAt(x, 0.1, z); if (e === 2) continue;
    const ok = [-1.5, 0, 1.5].every(d => Math.abs(G.expAt(x + d, 0.1, z) - e) < 0.12 && Math.abs(G.expAt(x, 0.1, z + d) - e) < 0.12);
    if (!ok) continue;
    if (e < 0.05) cands.shade.push([x, z]); else if (e > 0.95) cands.sun.push([x, z]); else if (e > 0.38 && e < 0.5) cands.dapple.push([x, z]);
  }
  return cands; });
const pick = {};
for (const k of ['sun', 'shade', 'dapple']) {
  for (const c of spots[k].sort(() => 0.5 - Math.random()).slice(0, 40)) {
    const st = await page.evaluate(([x, z]) => { __game.teleport(x, 0.3, z); __game.P.vel.set(0, 0, 0); for (let i = 0; i < 4; i++) __game.frame(10, false); return { st: __game.status, y: __game.P.pos.y, x: __game.P.pos.x, z: __game.P.pos.z, meter: __game.meter }; }, c);
    if (st.st === (k === 'shade' ? 'shade' : k) && st.y < 1.5 && Math.hypot(st.x - c[0], st.z - c[1]) < 0.5) { pick[k] = c; break; }
  }
  await page.evaluate(() => { __game.meter = 100; });
}
console.log('spots', JSON.stringify(pick));
const rows = [];
async function phase(name, spot, secs) {
  await page.evaluate(([x, z]) => { __game.teleport(x, 0.3, z); __game.P.vel.set(0, 0, 0); __game.meter = 100; }, spot);
  const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    await new Promise(r => setTimeout(r, 200));
    const r = await page.evaluate(() => ({ status: __game.status, shade: +__game.audioShade.toFixed(2), meter: Math.round(__game.meter), ...__game.music.levels }));
    rows.push({ phase: name, t: +((Date.now() - t0) / 1000).toFixed(2), ...r });
  }
}
await phase('sun', pick.sun, 2.5);
await phase('shade', pick.shade, 3.0);
await phase('sun2', pick.sun, 2.5);
await phase('dapple', pick.dapple, 3.0);
await phase('sun3', pick.sun, 2.0);
for (const r of rows) console.log(`${r.phase.padEnd(6)} t=${String(r.t).padEnd(5)} ${r.status.padEnd(6)} shadeIn=${r.shadeIn} bus=${r.bus} lp=${r.lowpassHz}Hz day=${r.day} night=${r.night} shadeLayer=${r.shade} drone=${r.drone} meter=${r.meter}`);
console.log('ctx', await page.evaluate(() => __game.music.ctxState), 'errors:', JSON.stringify(errs));
await browser.close();
