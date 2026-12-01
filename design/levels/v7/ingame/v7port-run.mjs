// v7 engine port: real in-game solver + soft-lock audit for the Level Designer draft levels on a local lab copy of v7-engine 03f6f5d. Usage: node v7port-run.mjs <ids> <q> <auditN> [base]
// Usage: node baseline63.mjs <levels> <q> <auditN> [base]
import puppeteer from 'puppeteer-core';
const [,, lvls = 'v7-first-light', Q = 'high', AN = '4', base = 'http://localhost:8840/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 }); const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
for (const lid of lvls.split(',')) {
  await p.goto(base + `?capture&autoplay&q=${Q}&level=${lid}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 }); const lvl = await p.evaluate(id => __game.LEVELS.findIndex(d => d.id === id), lid);
  const info = await p.evaluate(() => { const G = __game, w = G.world; const s = w.def.start; let dl = 1e9, ln = null; for (const L of w.lamps) { const d = Math.hypot(L.pos.x - s[0], L.pos.z - s[2]); if (d < dl) { dl = d; ln = L.name; } }
    return { q: G.quality, name: w.def.name, rules: w.rules, startF: w.startF, lamps: w.lamps.map(l => l.name), nearestLampToStart: ln, dist: +dl.toFixed(1), nodes: w.nav.nodes.length }; });
  console.log(`\n=== L${lvl} ${info.name} q=${info.q}`, JSON.stringify(info));
  // skip probe: from the start spot, how long does it stay 'sun' (>0.62) from startF on?
  const sk = await p.evaluate(() => { const G = __game, w = G.world, K = G.K, s = w.def.start; let t = w.startF * w.day, sunT = 0, first = null;
    for (; t < w.day; t += 0.25) { K.setSunAt(t); w.def.apply(w, K, t, true, w.def.swInit(w)); const e = Math.max(G.expAt(s[0], s[1], s[2]), w.def.light ? w.def.light(w, K, new K.V3(s[0], s[1], s[2])) : 0); if (e > 0.62) sunT += 0.25; else { first = t; break; } }
    return { startExposureHeldSun_s: sunT, leavesSunAtF: first ? +(first / w.day).toFixed(3) : null }; });
  console.log('SKIPPROBE', JSON.stringify(sk));
  const H2 = await p.evaluate(() => 2 * (__game.world.day + __game.world.night));
  for (const o0 of [{ tag: 'default2cyc' }, { margin: 25, tag: 'margin25' }, { margin: 15, tag: 'margin15' }, { wait: false, tag: 'rush' }, { wait: false, speed: 9, tag: 'rushSprint' }]) {
    const r = await p.evaluate((l, o0, H2) => { const w = __game.world, o = { ...o0 }; delete o.tag; const t0 = w.startF * w.day; o.tEnd = t0 + H2; const x = __game.solve(l, o); let legMax = null; if (x.ok) { const K = __game.K; let last = null, chg = 0, prevS = null; legMax = 0; for (const st of x.steps) { const inL = K.nearLamp(new K.V3(st.p[0], st.p[1], st.p[2])) || st.node === w.nav.nodes[w.nav.goal].name; if (st.type === 'wait' && prevS && st.m >= prevS.m) chg += st.t - prevS.t; if (inL) { if (last !== null) legMax = Math.max(legMax, st.t - last - chg); last = st.t; chg = 0; } prevS = st; } legMax = +legMax.toFixed(1); }
      return { ok: x.ok, secs: x.ok ? +(x.tEnd - t0).toFixed(1) : null, minM: x.minMeter, legMax, waits: x.steps ? x.steps.filter(s => s.type === 'wait').map(s => `${s.node}@f${s.f}`).join(' ') : '' }; }, lvl, o0, H2);
    console.log('SOLVE', o0.tag.padEnd(12), JSON.stringify(r));
  }
  console.log('NAIVE', JSON.stringify((await p.evaluate(l => __game.naive(l), lvl)).rush));
  const A = await p.evaluate(() => { const w = __game.world, nav = w.nav, def = w.def;
    const near = (x, y, z) => { let bi = -1, bd = 1e9; nav.nodes.forEach((n, i) => { const d = Math.hypot(n.p[0] - x, (n.p[1] - y) * 2, n.p[2] - z); if (d < bd) { bd = d; bi = i; } }); return bi; };
    const cps = [{ name: 'maze start', node: nav.start }]; for (const L of w.lamps) { const ro = L.respawn || [1.6, 1.6]; cps.push({ name: L.name, node: near(L.pos.x + ro[0], L.pos.y, L.pos.z + ro[1]) }); }
    const s0 = def.swInit(w), ns = s0.map((_, k) => { const a = nav.nodes.find(n => n.act && n.act.sw === k); return a ? (a.act.kind === 'toggle' ? 2 : a.act.n) : 1; });
    const sws = [[]]; ns.forEach(n => { const o = sws.splice(0); for (const s of o) for (let v = 0; v < n; v++) sws.push([...s, v]); });
    return { cps, sws, CYC: w.day + w.night, day: w.day, startF: w.startF }; });
  let runs = 0, fails = [], worst = 0;
  for (const c of A.cps) for (const sw of A.sws) for (let k = 0; k < +AN; k++) { let t0 = A.CYC * k / +AN;
    if (c.name === 'maze start') { const ok = await p.evaluate(t => { const w = __game.world; return !w.def.startOK || w.def.startOK(w, __game.K, t); }, t0); if (!ok) { const t1 = A.startF * A.day; t0 = t0 < t1 ? t1 : t1 + A.CYC; } }
    const res = await p.evaluate((l, o) => { const x = __game.solve(l, o); return { ok: x.ok, tEnd: x.tEnd }; }, lvl, { start: c.node, sw0: sw, t0, tEnd: t0 + 2 * A.CYC, maxExpansions: 1500000 });
    runs++; if (!res.ok) fails.push(`${c.name} sw=${sw.join('') || '-'} f=${(t0 / A.day).toFixed(2)}`); else worst = Math.max(worst, res.tEnd - t0); }
  console.log(`AUDIT q=${Q} L${lvl}: ${runs} runs (${A.cps.length} cps x ${A.sws.length} sw x ${AN} t), softlocks=${fails.length}, worst ${Math.round(worst)} s`); for (const f of fails.slice(0, 12)) console.log('  FAIL', f);
}
console.log('ERRORS', errs.slice(0, 6)); await b.close();
