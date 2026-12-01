import puppeteer from 'puppeteer-core';
const [,, base = 'http://localhost:8765/', out = '/tmp/sky', fs_ = ''] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(base + `?capture&autoplay&q=${process.env.Q || 'low'}&level=5`, { waitUntil: 'load' }); await p.waitForFunction('window.__game && window.__game.frame && window.__game.foto');
for (const f of [0.06, 0.3, 0.92, 1.1]) {
  await p.evaluate((f) => { const G = __game; G.enter(5); G.clockT = f * G.DAY; G.teleport(4012, 12, 45); G.P.face = Math.PI; G.yaw = 0; G.pitch = -0.15; G.dist = 6; G.meter = 100; G.frame(20, false); G.clockT = f * G.DAY; G.meter = 100; G.frame(1, true); }, f);
  await p.screenshot({ path: `${out}-${f}.png` });
}
await b.close();
