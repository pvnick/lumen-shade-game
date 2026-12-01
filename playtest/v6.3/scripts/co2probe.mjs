// Elder Canopy node Co2: compare colliders and ground under (980.5, 24.6) on High vs Low vs Mobile.
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const q of ['high', 'low', 'mobile']) {
  const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
  await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + q, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
  const r = await p.evaluate(() => { const G = __game; G.startGame(2); G.hideCard(); const W = G.world; const near = (o) => { const c = o.min && o.max ? [(o.min.x + o.max.x) / 2, (o.min.z + o.max.z) / 2] : o.x != null ? [o.x, o.z] : o.c ? [o.c.x, o.c.z] : null; return c && Math.hypot(c[0] - 980.5, c[1] - 24.6) < 4; };
    const ser = o => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
    const pts = []; for (const [x, z] of [[980.1, 24.3], [980.7, 24.7], [981.3, 25.1], [982, 25.6], [979.5, 24]]) pts.push([x, z, G.findGround(x, z, 8)]);
    const node = G.MAZE && G.K ? null : null;
    return { boxes: (W.boxes || []).filter(near).map(ser), cyls: (W.cyls || []).filter(near).map(ser), ramps: (W.ramps || []).filter(near).map(ser), ground: pts, nb: (W.boxes || []).length, nc: (W.cyls || []).length };
  });
  console.log(q, JSON.stringify(r).slice(0, 3000)); await p.close();
}
await b.close();
