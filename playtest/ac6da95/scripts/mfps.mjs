// FPS at phone viewports (real-time, not capture), default quality (no ?q), rAF timing; optional CPU throttle 4x.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const DEV = { 'iphone-portrait': [390, 844, 3], 'iphone-landscape': [844, 390, 3], 'pixel-portrait': [412, 915, 2.625], 'pixel-landscape': [915, 412, 2.625], 'desktop': [1280, 720, 1] };
const out = []; const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const dev of (process.argv[2] || 'iphone-portrait,pixel-landscape,desktop').split(',')) for (const thr of [1, 4]) {
  const [W, H, dpr] = DEV[dev]; const p = await b.newPage(); const m = dev !== 'desktop';
  await p.setViewport({ width: W, height: H, isMobile: m, hasTouch: m, deviceScaleFactor: dpr });
  const c = await p.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: thr });
  await p.goto('https://lumen-shade-game.pvnick.workers.dev/', { waitUntil: 'load', timeout: 300000 }); await p.waitForFunction('window.__game', { timeout: 300000 });
  for (const l of [0, 2, 5]) {
    await p.evaluate(l => __game.startGame(l), l); await new Promise(r => setTimeout(r, 2500));
    const r = await p.evaluate(() => new Promise(res => { const ts = []; const f = t => { ts.push(t); if (ts.length < 61 && t - ts[0] < 8000) requestAnimationFrame(f); else { const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b); res({ fps: +(1000 * (ts.length - 1) / (ts.at(-1) - ts[0])).toFixed(1), p50: +d[d.length >> 1].toFixed(0), p95: +d[Math.floor(d.length * 0.95)].toFixed(0), q: document.getElementById('qual').textContent, px: [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio] }); } }; requestAnimationFrame(f); }));
    const row = { dev, dpr, thr, level: l, ...r }; out.push(row); console.log(JSON.stringify(row));
  }
  await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/ac6da95/logs/fps.json', JSON.stringify(out, null, 1)); await b.close();
