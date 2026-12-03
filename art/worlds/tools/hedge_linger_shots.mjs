// usage: node hedge-linger-shots.mjs <port> <outdir> <label> <tier> [views...]
// Foto stands still near a hedge; captures rest hands, the stir (fingers reaching) and the close; plus oak comparison.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [port, out, label, tier = 'high'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/game/?capture&q=${tier}`, { timeout: 300000 });
await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
await p.evaluate(() => { const G = __game; G.startGame(1); try { G.hideCard() } catch (e) {} });
await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
await p.evaluate(() => { __game.frame(30, true); });
const placeAt = (x, z, yaw, pitch, dist) => p.evaluate(([x, z, yaw, pitch, dist]) => {
  const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1];
  const gy = (W.terrain && W.terrain.groundAt) ? W.terrain.groundAt(OX + x, OZ + z) : 0;
  G.teleport(OX + x, gy, OZ + z); G.yaw = yaw; G.pitch = pitch; G.dist = dist; G.frame(2, false);
}, [x, z, yaw, pitch, dist]);
const states = () => p.evaluate(() => { const F = __game.world.fingers; return F.sources.filter(s => /hedge|meadow/i.test(s.id)).map(s => `${s.id}:${s.st}:${s.lingerT.toFixed(1)}`).join(' ') + ' state=' + __game.state + ' pos=' + __game.P.pos.x.toFixed(1) + ',' + __game.P.pos.z.toFixed(1); });
const shot = async (n) => { await p.evaluate(() => __game.frame(1, true)); await p.screenshot({ path: `${out}/${label}-${n}-${tier}.jpg`, type: 'jpeg', quality: 90 }); };
const run0 = async (frames) => { await p.evaluate((n) => { for (let i = 0; i < n; i += 4) { __game.meter = 100; __game.frame(Math.min(4, n - i), false); } }, frames); };
const run = async (frames) => { for (let k = 0; k < frames; k += 8) { await run0(Math.min(8, frames - k)); if (HIDE_CLOUD) await hideCloud(); } };
const log = [];
const HIDE_CLOUD = process.env.HIDE_CLOUD !== '0';
const hideCloud = () => p.evaluate(() => { __game.world.group.traverse(o => { if (o.name === 'Clouds_Art_Cloud_Puff') { Object.defineProperty(o, 'castShadow', { get: () => false, set: () => {}, configurable: true }); Object.defineProperty(o, 'visible', { get: () => false, set: () => {}, configurable: true }); } }); });
const TIME = parseFloat(process.env.TIME || '0.4');
await p.evaluate((f) => __game.setTime(f), TIME);   // hedgeVeil (the timed corridor gate) is off for f 0.248..0.68
// 1: rest hands from above (top-down-ish), Foto well clear
await placeAt(0, 156, Math.PI, 0.9, 11); await shot('rest-above'); log.push('rest ' + await states());
// 2: Foto stands still by the hedges
const V = [0.0, 163.4, Math.PI, 0.7, 9.5];   // camera looks north (yaw PI), hedge hands left/right of Foto
await placeAt(...V); await run(60); log.push('t=2s ' + await states()); await shot('still-2s');
await run(60); log.push('t=4s ' + await states());      // stir begins at 3.0 s
await run(24); log.push('t=4.8s ' + await states()); await shot('stir-early');
await run(24); log.push('t=5.6s ' + await states()); await shot('stir-late');
await run(36); log.push('t=6.8s ' + await states()); await shot('close');
await run(90); log.push('t=9.8s ' + await states());
// 2b: drift hedge (south-bank plateau)
await placeAt(-6.8, 174.4, Math.PI, 0.75, 8.5); await run(40); await shot('drift-rest'); await run(100); log.push('drift t=4.6s ' + await states()); await shot('drift-stir'); await run(50); log.push('drift t=6.3s ' + await states()); await shot('drift-close');
// 3: hero oak comparison: Foto still beside meadowOak (12.8,151) / introOak
await placeAt(8.4, 151, Math.PI * 1.5, 0.7, 11); await run(150); log.push('oak t=5s ' + await states()); await shot('oak-stir');
await run(40); await shot('oak-close'); log.push('oak t=6.3s ' + await states());
console.log(log.join('\n')); console.log(errs.slice(0, 5));
await b.close();
