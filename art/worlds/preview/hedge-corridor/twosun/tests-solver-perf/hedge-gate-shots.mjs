// usage: node hedge-gate-shots.mjs <port> <outdir> <label> <f> [tier]
// rest shots (Foto far), then Foto close and still for ~7 s at an oak and at the hedges; logs finger states.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [port, out, label, F, tier = 'high'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/game/?capture&q=${tier}`, { timeout: 300000 });
await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
await p.evaluate(() => { __game.startGame(1); try { __game.hideCard() } catch (e) {} });
await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
await p.evaluate(() => { __game.frame(30, true); });
const f = parseFloat(F);
await p.evaluate(() => { __game.world.group.traverse(o => { if (o.name === 'Clouds_Art_Cloud_Puff') { Object.defineProperty(o, 'castShadow', { get: () => false, set: () => {}, configurable: true }); Object.defineProperty(o, 'visible', { get: () => false, set: () => {}, configurable: true }); } }); });
const place = (x, z, yaw, pitch, dist) => p.evaluate(([x, z, yaw, pitch, dist]) => { const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1]; G.teleport(OX + x, W.terrain.groundAt(OX + x, OZ + z), OZ + z); G.yaw = yaw; G.pitch = pitch; G.dist = dist; G.frame(2, false); }, [x, z, yaw, pitch, dist]);
const run = (n) => p.evaluate(([n, f]) => { for (let i = 0; i < n; i += 4) { __game.meter = 100; __game.setTime(f); __game.frame(Math.min(4, n - i), false); } }, [n, f]);
const st = () => p.evaluate(() => { const W = __game.world, F = W.fingers, e = W.v7.evilSun; return `evil act=${e.active} i=${e.curIntensity.toFixed(2)} y=${e.dir.y.toFixed(2)} | ` + F.sources.filter(s => /meadowOak|stileOak|hedgeShade[SN]/.test(s.id)).map(s => `${s.id}:${s.st}`).join(' '); });
const shot = async (n) => { await p.evaluate((f) => { __game.setTime(f); __game.frame(1, true); }, f); await p.screenshot({ path: `${out}/${label}-${n}.jpg`, type: 'jpeg', quality: 90 }); };
await p.evaluate((f) => __game.setTime(f), f); await run(12);
const log = [];
// (1) resting shade, Foto far
await place(5.4, 151, Math.PI * 1.5, 1.15, 15); await run(20); await shot('oak-rest'); log.push('oak rest: ' + await st());
await place(0, 159, Math.PI, 1.3, 21); await run(20); await shot('hedge-rest'); log.push('hedge rest: ' + await st());
// (2/3) Foto close and still at the oak
await place(8.4, 151, Math.PI * 1.5, 1.15, 14); await run(60); log.push('oak t=2s: ' + await st()); await shot('oak-close-2s');
await run(100); log.push('oak t=5.3s: ' + await st()); await shot('oak-close-5s');
await run(60); log.push('oak t=7.3s: ' + await st()); await shot('oak-close-7s');
await run(120); log.push('oak t=11s: ' + await st());
// hedge: Foto close and still
await place(0, 163.4, Math.PI, 1.4, 10); await run(60); log.push('hedge t=2s: ' + await st());
await run(100); log.push('hedge t=5.3s: ' + await st()); await shot('hedge-close-5s');
await run(60); log.push('hedge t=7.3s: ' + await st()); await shot('hedge-close-7s');
console.log(log.join('\n')); console.log(errs.slice(0, 5)); await b.close();
