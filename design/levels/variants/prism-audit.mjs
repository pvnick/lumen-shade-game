// Soft-lock audit for the Prism redesign (var=prism3): every checkpoint x all 64 crystal states x start times.
// Reloads the page if the tab crashes. Usage: node prism-audit.mjs [times=0,0.25,0.45,0.7] [q=var=prism3]
import puppeteer from 'puppeteer-core';
const [,, TS = '0,0.25,0.45,0.7', Q = 'var=prism3'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--js-flags=--max-old-space-size=4096'] });
let p;
async function open() { if (p) await p.close().catch(() => {}); p = await b.newPage(); await p.setViewport({ width: 320, height: 180 });
  await p.goto(`http://localhost:8812/?capture&autoplay&q=low&level=3&${Q}`, { waitUntil: 'load', timeout: 120000 }); await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 }); }
await open();
const A = await p.evaluate(() => { const w = __game.world, nav = w.nav;
  const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const cps = [{ name: 'maze start', node: nav.start }]; for (const L of w.lamps) { const ro = L.respawn || [1.6, 1.6]; cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]) }); }
  return { cps, CYC: w.day + w.night, day: w.day }; });
let runs = 0, fails = [], crashes = 0, worst = 0;
for (const c of A.cps) for (let s = 0; s < 64; s++) for (const tf of TS.split(',').map(Number)) {
  const sw = [s & 3, (s >> 2) & 3, (s >> 4) & 3], t0 = tf * A.day;
  let res = null;
  for (let tries = 0; tries < 2 && !res; tries++) { try { res = await p.evaluate((o) => { const x = __game.solve(3, o); return { ok: x.ok, tEnd: x.tEnd }; }, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * A.CYC, maxExpansions: 1500000 }); } catch (e) { crashes++; await open(); } }
  runs++; if (!res) fails.push(`CRASH ${c.name} sw=${sw.join('')} f=${tf}`); else if (!res.ok) fails.push(`${c.name} sw=${sw.join('')} f=${tf}`); else worst = Math.max(worst, res.tEnd - t0);
  if (runs % 16 === 0) console.log('progress', runs, 'fails', fails.length, 'crashes', crashes);
}
console.log(`PRISM AUDIT ${runs} runs (${A.cps.length} checkpoints x 64 crystal states x ${TS.split(',').length} times), ${fails.length} soft-locks/crashes, tab crashes recovered ${crashes}, longest time-to-goal ${Math.round(worst)} s`);
for (const f of fails.slice(0, 30)) console.log('  FAIL', f); console.log(fails.length ? 'RESULT FAIL' : 'RESULT PASS'); await b.close();
