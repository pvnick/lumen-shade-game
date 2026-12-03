import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
await p.goto((process.env.BASE||'https://lumen-shade-game.pvnick.workers.dev/') + '?capture&autoplay&level=1&q=mobile', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
console.log(JSON.stringify(await p.evaluate(() => { const G = __game, out = []; G.hideCard(); for (const n of [1, 30, 120, 300]) { G.frame(n === 1 ? 1 : n - (out.at(-1)?.n || 0), false); const c = G.cam.pos, P = G.P.pos; out.push({ n, dist: +Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z).toFixed(2), want: G.cam.dist }); } G.keys.KeyW = true; G.yaw = Math.PI; G.frame(60, false); G.keys.KeyW = false; const c = G.cam.pos, P = G.P.pos; out.push({ afterWalk: +Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z).toFixed(2) }); return out; })));
await b.close();
