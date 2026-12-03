// usage: node hedge-corridor-shots.mjs <port> <outdir> <label> [tiers=mobile,low,high] [views=corridor,close,side]
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [port, out, label = 'run', tiersArg = 'mobile,low,high', viewsArg = 'corridor,close,side'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const VIEWS = { corridor: [1.5, 146, Math.PI, 0.28, 8.2], close: [0.0, 158, Math.PI, 0.2, 4.6], side: [-1.5, 150, Math.PI * 0.72, 0.3, 7.5], drift: [-3, 190, 0, 0.3, 7.5] };
const res = {};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const tier of tiersArg.split(',')) {
  const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://127.0.0.1:${port}/game/?capture&q=${tier}`, { timeout: 300000 });
  await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
  await p.evaluate(() => { const G = __game; G.startGame(1); try { G.hideCard() } catch (e) {} window.__started = 1; });
  await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush') && __game.K.lib.has('Hedge_Row')", { timeout: 120000 });
  await new Promise(r => setTimeout(r, 4000));
  await p.evaluate(() => { __game.frame(30, true); });
  for (const v of viewsArg.split(',')) {
    const [x, z, yaw, pitch, dist] = VIEWS[v];
    const r = await p.evaluate(([x, z, yaw, pitch, dist]) => {
      const G = __game; if (!G.world || !G.world.def || G.world.def.id !== (G.world.def.id)) {}
      if (!window.__started) { G.startGame(1); try { G.hideCard() } catch (e) {} window.__started = 1; }
      const W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1];
      const gAt = (a, c) => (W.terrain && W.terrain.groundAt) ? W.terrain.groundAt(OX + a, OZ + c) : 0;
      G.teleport(OX + x, gAt(x, z), OZ + z); G.yaw = yaw; G.pitch = pitch; G.dist = dist; G.frame(14, false); G.frame(2, true);
      const i = G.info(); return { calls: i.calls, tris: i.tris };
    }, [x, z, yaw, pitch, dist]);
    await p.screenshot({ path: `${out}/${label}-${v}-${tier}.jpg`, type: 'jpeg', quality: 90 });
    res[`${v}-${tier}`] = r; console.log(v, tier, JSON.stringify(r));
  }
  res[`errs-${tier}`] = errs.slice(0, 5);
  await p.close();
}
fs.writeFileSync(`${out}/${label}-perf.json`, JSON.stringify(res, null, 1));
await b.close();
