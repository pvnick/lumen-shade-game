import puppeteer from 'puppeteer-core';
const [port] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 });
await p.goto(`http://127.0.0.1:${port}/game/?capture&q=low`, { timeout: 300000 });
await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
await p.evaluate(() => { __game.startGame(1); try { __game.hideCard() } catch (e) {} });
await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
await new Promise(r => setTimeout(r, 3000));
console.log(await p.evaluate(() => { const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1]; G.setTime(0.6);
  G.teleport(OX, W.terrain.groundAt(OX, OZ + 163.4), OZ + 163.4); G.frame(2, false); const F = W.fingers, S = F.sources.find(s => s.id === 'hedgeShadeS'); const out = [];
  for (let i = 0; i < 600; i++) { G.meter = 100; G.setTime(0.6); G.frame(1, false); if (S.st === 'hold') break; }
  out.push('state ' + S.st);
  const P = G.P.pos; const z = W.v7.zoneAt(P, G.clockT, W.sw); out.push('zoneAt at Foto: ' + JSON.stringify(z && { hit: z.hit, id: z.zoneId, kind: z.kind }));
  // meter drain over 1 s of hold (frames keep Foto still)
  G.meter = 80; const m0 = G.meter; let n = 0; while (n < 30 && S.st === 'hold') { G.setTime(0.6); G.frame(1, false); n++; } out.push(`meter ${m0} -> ${G.meter.toFixed(1)} over ${n} frames, state ${S.st}`);
  out.push('hedge tris in hold: S=' + S.geo.tris.length / 6); return out.join('\n'); }));
await b.close();
