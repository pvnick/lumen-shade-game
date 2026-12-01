import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
for (const l of [0,5]) console.log(l, await p.evaluate(l => { __game.enter(l); const W = __game.world; let root = W.group; while (root.parent) root = root.parent; const cnt = {}, names = {}; let n=0, inst=0;
  root.traverse(o => { if (!o.isMesh) return; n++; if (o.isInstancedMesh) inst++; const k = (o.name || o.parent?.name || '?'); names[k] = (names[k] || 0) + 1; });
  return JSON.stringify({ rootKids: root.children.length, groupKids: W.group.children.length, groupVisible: W.group.visible, n, inst, names: Object.entries(names).sort((a,b)=>b[1]-a[1]).slice(0,40), bounds: W.bounds, boxes: W.boxes.length, cyls: W.cyls.length, floorY: W.floorY, killY: W.killY }); }, l));
await b.close();
