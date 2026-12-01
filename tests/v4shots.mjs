import puppeteer from 'puppeteer-core';
const base = process.argv[2] || 'http://localhost:8765/';
const tag = process.argv[3] || 'v4';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = [];
p.on('console', m => { if (['error','warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('requestfailed', r => errs.push('reqfail: ' + r.url().slice(0, 80)));
await p.goto(base + '?t=0.35&capture&autoplay', { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame && window.__game.foto', { timeout: 120000 });
const run = async (name, fn, arg) => { const info = await p.evaluate(fn, arg); console.log(name, JSON.stringify(info)); await p.screenshot({ path: `/workspace/shade-game-shots/${tag}-${name}.png` }); };
// Foto running in sun, camera to the side
await run('sun-run', () => { const G = __game; G.setTime(0.35); G.teleport(-36, 0.2, -60); G.meter = 100; G.yaw = Math.PI; G.driveYaw = Math.PI / 2; G.pitch = 0.18; G.dist = 4.5;
  G.keys.KeyW = true; G.keys.ShiftLeft = false; G.frame(40, false); G.frame(1, true); return { st: G.status, clip: G.clip, pos: G.P.pos.toArray().map(v => +v.toFixed(1)) }; });
await p.evaluate(() => { __game.keys.KeyW = false; });
// smoking in shade
await run('shade-smoke', () => { const G = __game; G.setTime(0.4); G.teleport(-8, 0.2, 40); G.meter = 100; G.driveYaw = null; G.yaw = 0.9; G.pitch = 0.22; G.dist = 3.6;
  G.frame(110, false); G.frame(1, true); return { st: G.status, clip: G.clip, meter: Math.round(G.meter), shade: G.audioShade.toFixed(2) }; });
// climbing a giant trunk
await run('climb', () => { const G = __game; G.setTime(0.3); G.teleport(7.6, 0.2, -12); G.meter = 100; G.driveYaw = -Math.PI / 2; G.keys.KeyW = true; G.frame(22, false);
  G.yaw = Math.PI / 2 + 1.2; G.pitch = -0.1; G.dist = 4.5; G.frame(6, false); G.frame(1, true); return { climbing: G.P.climbing, clip: G.clip, y: +G.P.pos.y.toFixed(2) }; });
console.log('ERRORS', errs); await b.close();
