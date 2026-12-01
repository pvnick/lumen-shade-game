// Solver checks for the draft mazes (levels 6,7,8 in the sandbox copy). Usage: node draft-solver-check.mjs [lvls] [auditN] [base]
// Mirrors shade-game-tests/lv.mjs (solve variants + naive) and audit.mjs (soft-lock: every checkpoint x switch state x start time).
import puppeteer from 'puppeteer-core';
const [,, lvls = '3,4,5', AN = '12', Q = '', base = 'http://localhost:8812/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 }); const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
let bad = 0;
for (const lvl of lvls.split(',').map(Number)) {
  await p.goto(base + `?capture&autoplay&q=low&level=${lvl}${Q ? '&' + Q : ''}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 });
  const info = await p.evaluate(() => { const w = __game.world; return { name: w.def.name, nodes: w.nav.nodes.length, edges: w.nav.edges.length, lamps: w.lamps.map(l => l.name), occ: w.occ.length, scan: w.scan || null, events: (w.events || w.def.events || []).map(e => `${e.f.toFixed(3)} ${e.text}`), CYC: w.day + w.night, day: w.day }; });
  console.log(`\n=== level ${lvl} ${info.name} [${Q || 'baseline'}]`); console.log('info', JSON.stringify({ nodes: info.nodes, edges: info.edges, lamps: info.lamps, occ: info.occ })); console.log('events', info.events.join(' | '));
  const H2 = 2 * info.CYC, EX0 = { 6: [{ wait: false, t0: 0.21 * 160, tag: 'rush from dawn pipe 1 open' }], 7: [{ t0: 0.40 * 160, tEnd: 0.985 * 160, tag: 'day only (no night allowed)' }], 8: [{ act: false, tag: 'no crystal turns (act:false)' }, { sw0: [3, 0], tag: 'forgot-eye: from Mid-Shelf Lamp at f=0.30, eye unaimed', startName: 'Mid', t0f: 0.30 }] }; const EX = { 4: [{ wait: false, t0: 0.10 * 160, tag: 'rush from f=0.10' }, { wait: false, t0: 0.20 * 160, tag: 'rush from f=0.20' }, { wait: false, t0: 0.30 * 160, tag: 'rush from f=0.30' }], 3: [{ act: false, tag: 'no crystal turns (act:false)' }] }[lvl] || [];
  for (const o0 of [{ tag: 'default (2-cycle horizon)', show: true }, { margin: 15, tag: 'margin 15' }, { margin: 25, tag: 'margin 25' }, { wait: false, tag: 'rush (no waiting)' }, { wait: false, speed: 9, tag: 'rush sprint' }, ...EX]) {
    const r = await p.evaluate((l, o0, H2) => { const w = __game.world, o = { ...o0 }; delete o.tag; delete o.show; delete o.startName; delete o.t0f;
      if (o0.startName) { const L = w.lamps.find(x => x.name.startsWith(o0.startName)); let bi = 0, bd = 1e9; w.nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - L.pos.x, n.p[2] - L.pos.z); if (d < bd) { bd = d; bi = i; } }); o.start = bi; o.t0 = o0.t0f * w.day; o.m0 = 100; }
      const t0 = o.t0 ?? w.startF * w.day; o.tEnd = o.tEnd ?? t0 + H2;
      const x = __game.solve(l, o); return { ok: x.ok, exp: x.expansions, ms: x.ms, endT: x.tEnd, endF: x.tEndF, t0, minM: x.minMeter, steps: x.steps }; }, lvl, o0, H2);
    if ((o0.tag.startsWith('default') || o0.tag === 'margin 15') && !r.ok) bad++;
    if ((o0.tag.startsWith('rush') || o0.act === false || o0.tag.startsWith('day only')) && r.ok) bad++;
    console.log('SOLVE', o0.tag.padEnd(28), JSON.stringify({ ok: r.ok, exp: r.exp, ms: r.ms, secs: r.ok ? +(r.endT - r.t0).toFixed(1) : null, endF: r.endF, minM: r.minM }));
    if (r.steps && (o0.show || o0.startName)) for (const s of r.steps) if (s.type !== 'walk') console.log('    ', s.type.padEnd(5), String(s.node).padEnd(10), 'day' + s.day, 'f=' + s.f, 'm=' + s.m, s.label || '', s.gate || '');
  }
  console.log('NAIVE', JSON.stringify(await p.evaluate(l => __game.naive(l), lvl)));
  if (+AN === 0) continue;
  // soft-lock audit
  const A = await p.evaluate(() => { const w = __game.world, nav = w.nav, def = w.def;
    const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const cps = [{ name: 'maze start', node: nav.start }]; for (const L of w.lamps) { const ro = L.respawn || [1.6, 1.6]; cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]) }); }
    const s0 = def.swInit(w), ns = s0.map((_, k) => { const a = nav.nodes.find(n => n.act && n.act.sw === k); return a ? (a.act.kind === 'toggle' ? 2 : a.act.n) : 1; });
    const sws = [[]]; ns.forEach(n => { const o = sws.splice(0); for (const s of o) for (let v = 0; v < n; v++) sws.push([...s, v]); });
    const okT = []; for (let k = 0; k < 48; k++) okT.push(def.startOK ? !!def.startOK(w, __game.K || window.K, (w.day + w.night) * k / 48) : true); return { cps, sws, CYC: w.day + w.night, day: w.day, hasOK: !!def.startOK }; });
  let runs = 0, fails = [], worst = 0, skipped = 0;
  for (const c of A.cps) for (const sw of A.sws) for (let k = 0; k < +AN; k++) { const t0 = A.CYC * k / +AN;
    if (c.name === 'maze start' && A.hasOK) { const okS = await p.evaluate(t => { const w = __game.world; return !!w.def.startOK(w, null, t % (w.day + w.night)); }, t0); if (!okS) { skipped++; continue; } }
    const res = await p.evaluate((l, o) => { const x = __game.solve(l, o); return { ok: x.ok, tEnd: x.tEnd }; }, lvl, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * A.CYC, maxExpansions: 1500000 });
    runs++; if (runs % 24 === 0) console.log('  audit progress', runs); if (!res.ok) fails.push(`${c.name} sw=${sw.join('') || '-'} f=${(t0 / A.day).toFixed(2)}`); else worst = Math.max(worst, res.tEnd - t0); }
  bad += fails.length;
  console.log(`AUDIT (maze-start samples outside startOK skipped: ${skipped}) ${runs} runs (${A.cps.length} checkpoints x ${A.sws.length} switch states x ${AN} times), ${fails.length} soft-locks, longest time-to-goal ${Math.round(worst)} s game time`);
  for (const f of fails.slice(0, 20)) console.log('  FAIL', f);
}
console.log('\nERRORS', errs.slice(0, 8)); console.log(bad ? `RESULT FAIL (${bad})` : 'RESULT PASS'); await b.close();
