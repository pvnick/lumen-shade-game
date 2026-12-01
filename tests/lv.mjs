import puppeteer from 'puppeteer-core';
const [,, lvl = '1', mode = 'solve', base = 'http://localhost:8765/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = [];
p.on('console', m => { if (['error','warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); else if (process.env.LOG) console.log('log:', m.text()); }); p.on('pageerror', e => errs.push('pageerror: ' + e.message + ' ' + (e.stack||'').slice(0,400)));
await p.goto(base + `?capture&autoplay&q=low&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 }).catch(e => errs.push('no game'));
const t0 = Date.now();
const info = await p.evaluate(() => { const G = __game; return { level: G.level, occ: G.world.occ.length, boxes: G.world.boxes.length, lamps: G.world.lamps.map(l => l.name), nodes: G.world.nav && G.world.nav.nodes.length, edges: G.world.nav && G.world.nav.edges.length }; }).catch(e => ({ err: e.message }));
console.log('info', JSON.stringify(info), 'buildms', Date.now() - t0);
if (mode.includes('solve')) {
  const EXTRA = { 1: [{ tEnd: 0.55 * 160 }], 2: [{ act: false }], 3: [{ act: false }], 4: [{ act: false }], 5: [{ ban: ['Ane'] }, { ban: ['Aw'], tEnd: 0.4 * 160 }] }[lvl] || [];
  for (const o of [{}, { margin: 25 }, { wait: false }, { wait: false, speed: 9 }, ...EXTRA]) {
    const r = await p.evaluate((l, o) => __game.solve(+l, o), lvl, o).catch(e => ({ err: e.message }));
    console.log('SOLVE', JSON.stringify(o), JSON.stringify({ ok: r.ok, exp: r.expansions, ms: r.ms, end: r.tEndF, minM: r.minMeter, err: r.err }));
    if (r.steps && o.margin) for (const s of r.steps) if (s.type !== 'walk' || true) console.log('  ', s.type.padEnd(5), String(s.node).padEnd(10), 'f=' + s.f, 'm=' + s.m, s.label || '', s.gate || '');
  }
  console.log('NAIVE', JSON.stringify(await p.evaluate(l => __game.naive(+l), lvl).catch(e => ({ err: e.message }))));
}
if (mode.includes('shot')) {
  await p.evaluate(() => { __game.frame(30, false); __game.frame(1, true); });
  await p.screenshot({ path: `/tmp/lv${lvl}-${Date.now() % 100000}.png` });
}
console.log('ERRORS', errs.slice(0, 10)); await b.close();
