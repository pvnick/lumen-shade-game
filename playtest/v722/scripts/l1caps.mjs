// Capture-only: L1 section stills with full rendering (desktop High, Pixel 7 portrait Mobile). Teleport + set time of day; no gameplay claims.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'; const OUT = '/workspace/lumen-playtest/v701/shots/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const spots = [['00_start', 4, 0.10], ['01_spine_shade', 30, 0.10], ['02_spine_lit', 30, 0.30], ['03_hedges', 84, 0.35], ['04_meadow_cloud', 150, 0.45], ['05_ledge_tunnel_shade', 206, 0.50], ['06_tunnel_evening', 206, 0.85], ['07_bloom_lanes', 262, 0.85], ['08_goal', 300, 0.85]];
for (const [tag, W, H, mob] of [['desk', 1280, 720, false], ['p7p', 412, 915, true]]) {
  const p = await b.newPage(); await p.setViewport({ width: W, height: H, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await p.goto(BASE + `?capture&autoplay&level=1&q=${mob ? 'mobile' : 'high'}`, { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
  await p.evaluate(() => __game.hideCard());
  for (const [name, z, f] of spots) {
    const info = await p.evaluate((z, f) => { const G = __game, P = G.P; G.setTime(f); G.teleport(21000, 0.05, z); P.vel.set(0, 0, 0); G.yaw = Math.PI; G.keys = G.keys; G.frame(40, true); const c = G.cam; return { z: +P.pos.z.toFixed(1), status: G.status, meter: +G.meter.toFixed(0), exp: +G.exposure.toFixed(2), prompt: document.getElementById('prompt').textContent, hint: document.getElementById('hint').textContent, ev: document.getElementById('evLine')?.textContent, cam: +c.dist }; }, z, f);
    await p.screenshot({ path: `${OUT}cap_${tag}_${name}.png` }); console.log(tag, name, JSON.stringify(info));
  }
  await p.close();
}
await b.close();
