// v6.1 soft-lock audit: from every checkpoint (maze start + every lamp), every switch state and N start times spread over
// the whole day+night cycle, the solver must still reach the goal within two more cycles (waiting through nights allowed).
import puppeteer from 'puppeteer-core';
const [,, lvls = '1,2,3,4,5', N = '20', base = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 }); const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
let all = 0, bad = 0;
for (const lvl of lvls.split(',').map(Number)) {
  await p.goto(base + `?capture&autoplay&q=low&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
  const r = await p.evaluate((lvl) => {
    const G = __game, w = G.world, nav = w.nav, def = w.def, CYC = w.day + w.night;
    const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return [bi, bd]; };
    const cps = [{ name: 'maze start', node: nav.start }];
    for (const L of w.lamps) { const ro = L.respawn || [1.6, 1.6]; const [i, d] = near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]); cps.push({ name: L.name, node: i, d: +d.toFixed(1) }); }
    const s0 = def.swInit(w), ns = s0.map((_, k) => { const a = nav.nodes.find(n => n.act && n.act.sw === k); return a ? (a.act.kind === 'toggle' ? 2 : a.act.n) : 1; });
    const sws = [[]]; ns.forEach(n => { const o = sws.splice(0); for (const s of o) for (let v = 0; v < n; v++) sws.push([...s, v]); });
    return { lvl, name: def.name, CYC, day: w.day, startF: w.startF, cpl: cps, cps: cps.map(c => c.name + ' -> ' + nav.nodes[c.node].name + (c.d !== undefined ? ` (${c.d} m)` : '')), swl: sws, sws: sws.map(s => s.join('') || '-'), runs: 0, fails: [], worst: null, maxExp: 0, ms: 0 };
  }, lvl);
  const T = Date.now(), SWMAX = +(process.env.SWMAX || 99);
  for (const c of r.cpl) for (const sw of r.swl.slice(0, SWMAX)) for (let k = 0; k < +N; k++) {
    let t0 = r.CYC * k / +N;
    // respawn semantics (main.js respawn): a lamp-less respawn outside def.startOK moves on to the next startF
    if (c.name === 'maze start') { const ok = await p.evaluate((t) => { const w = __game.world; return !w.def.startOK || w.def.startOK(w, __game.K, t); }, t0); if (!ok) { const t1 = r.startF * r.day; t0 = t0 < t1 ? t1 : t1 + r.CYC; } }
    const res = await p.evaluate((lvl, o) => { const x = __game.solve(lvl, o); return { ok: x.ok, expansions: x.expansions, tEnd: x.tEnd, ms: x.ms }; }, lvl, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * r.CYC, maxExpansions: 1500000, waitStep: +(process.env.WS || 2) });
    r.runs++; r.maxExp = Math.max(r.maxExp, res.expansions);
    if (process.env.V) console.log('   run', c.name, sw.join(''), (t0 / r.day).toFixed(2), JSON.stringify(res));
    if (!res.ok) r.fails.push(`${c.name} sw=${sw.join('')} start f=${(t0 / r.day).toFixed(2)} (exp ${res.expansions})`);
    else { const wait = res.tEnd - t0; if (!r.worst || wait > r.worst.s) r.worst = { s: Math.round(wait), from: c.name, sw: sw.join(''), f: +(t0 / r.day).toFixed(2) }; }
  }
  r.ms = Date.now() - T;
  all += r.runs; bad += r.fails.length;
  console.log(`=== level ${lvl} ${r.name}: ${r.runs} runs, ${r.fails.length} soft-locks, ${r.ms} ms, max expansions ${r.maxExp}`);
  console.log('  checkpoints:', r.cps.join('; ')); console.log('  switch states:', r.sws.join(' '));
  if (r.worst) console.log(`  longest time to goal: ${r.worst.s} s (from ${r.worst.from}, sw=${r.worst.sw}, start f=${r.worst.f})`);
  for (const f of r.fails.slice(0, 40)) console.log('  FAIL', f);
}
console.log(`TOTAL ${all} runs, ${bad} soft-locks`); console.log('ERRORS', errs.slice(0, 5)); await b.close();
if (bad || errs.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS');
