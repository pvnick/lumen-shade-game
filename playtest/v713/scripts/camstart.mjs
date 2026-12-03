// Spot-check: actual camera distance from Foto at each v7 level start (camera collision pull-in) and 3 s after walking forward.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 412, height: 915, isMobile: true, hasTouch: true });
await p.goto('http://127.0.0.1:8770/?capture&q=mobile', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
const r = await p.evaluate(() => { const G = __game, out = []; for (let i = 1; i <= 8; i++) { G.startGame(i); G.hideCard(); G.frame(30, false); const c = G.cam.pos, P = G.P.pos; const d0 = Math.hypot(c.x - P.x, c.y - P.y, c.z - P.z);
  const plan = G.solve(i, { margin: 25 }); G.startGame(i); G.hideCard(); const s = plan.steps.find(s => s.type === 'walk' && Math.hypot(s.p[0] - P.x, s.p[2] - P.z) > 3); if (s) { let n = 0; while (n++ < 90) { const dx = s.p[0] - P.x, dz = s.p[2] - P.z; if (Math.hypot(dx, dz) < 0.8) break; G.yaw = Math.atan2(-dx, -dz) + Math.PI; G.keys.KeyW = true; G.frame(1, false); } G.keys.KeyW = false; }
  G.frame(20, false); const c2 = G.cam.pos; out.push({ lvl: i, startCamDist: +d0.toFixed(2), afterWalkCamDist: +Math.hypot(c2.x - P.x, c2.y - P.y, c2.z - P.z).toFixed(2), want: G.cam.dist }); } return out; });
console.log(JSON.stringify(r)); await b.close();
