// Real-physics replay of the solver's plan: steer Foto node to node with the game's own controls/physics,
// wait for real (game clock advances, luminescence drains/refills as in play), pull levers with F.
import puppeteer from 'puppeteer-core';
const [,, lvl = '1', margin = '25', base = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto(base + `?capture&autoplay&q=${process.env.Q || "low"}&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
let PLAN = null; if (process.env.PLANQ) { const p2 = await b.newPage(); await p2.goto(base + `?capture&q=${process.env.PLANQ}`, { waitUntil: 'load', timeout: 120000 }); await p2.waitForFunction('window.__game && window.__game.frame'); PLAN = await p2.evaluate((l, mg) => __game.solve(+l, { margin: +mg }), lvl, margin); await p2.close(); console.log('plan from', process.env.PLANQ, PLAN.steps.length, 'steps'); }
const out = await p.evaluate((l, mg, TA, PLAN) => {
  const G = __game, log = [];
  const plan = PLAN || G.solve(+l, { margin: +mg }); if (!plan.ok) return { ok: false, log: ['no plan'] };
  G.enter(+l); const P = G.P;
  let minM = 100, minAt = '', cur = 'start';
  const ring = []; const tick = () => { G.sim(1 / 30); ring.push([+G.f.toFixed(4), +P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2), +G.meter.toFixed(1), G.status, cur, +G.exposure?.toFixed?.(2)]); if (ring.length > 150) ring.shift(); if (G.meter < minM) { minM = G.meter; minAt = cur + ' f=' + G.f.toFixed(3); } if (G.state === 'dead') throw new Error(`went dark / fell at f=${G.f.toFixed(3)} pos=${P.pos.x.toFixed(1)},${P.pos.y.toFixed(1)},${P.pos.z.toFixed(1)}`); };
  try {
    for (const s of plan.steps.slice(1)) {
      if (G.state === 'levelwon') break; cur = s.type + '>' + s.node;
      if (s.type === 'act') { G.interact(); tick(); tick(); log.push(`act ${s.label} @f=${G.f.toFixed(3)} m=${G.meter.toFixed(0)}`); continue; }
      if (s.type === 'wait') { for (const k in G.keys) G.keys[k] = false; let n = 0; while (G.clockT < s.t && n++ < 20000 && G.state === 'play') tick(); log.push(`wait@${s.node} until f=${G.f.toFixed(3)} m=${G.meter.toFixed(0)}`); if (s.node === TA) log.push('TRACE@' + TA + ' ' + JSON.stringify(ring.filter((_, i) => i % 5 === 0))); continue; }
      const [tx, ty, tz] = s.p; let n = 0, best = 1e9, stuck = 0;
      while (G.state === 'play') {
        const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.8 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
        G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; tick();
        if (d < best - 0.05) { best = d; stuck = 0; } else if (++stuck > 12 && d < 2.0 && s.type !== 'climb') break; else if (stuck > 150 && s.type !== 'climb') { throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)})`); }
        if (++n > 1200) throw new Error(`timeout going to ${s.node}`);
      }
    }
    G.keys.KeyW = false; for (let i = 0; i < 30 && G.state === 'play'; i++) tick();
  } catch (e) { log.push('FAIL ' + e.message); log.push('TRACE ' + JSON.stringify(ring.filter((_, i) => i % 5 === 0))); }
  for (const k in G.keys) G.keys[k] = false;
  return { ok: G.state === 'levelwon', state: G.state, f: +G.f.toFixed(3), minM: Math.round(minM), minAt, deaths: G.deaths, log };
}, lvl, margin, process.env.TRACEAT || '', PLAN);
console.log('REPLAY', lvl, JSON.stringify({ ok: out.ok, state: out.state, f: out.f, minM: out.minM, minAt: out.minAt, deaths: out.deaths }));
for (const l of out.log) if (!/^wait/.test(l) || process.env.V) console.log('  ', l);
await p.evaluate(() => __game.frame(1)); await p.screenshot({ path: (process.env.SHOTS || '/workspace/lumen-playtest/v6.3/shots/') + 'replay_L' + lvl + '_' + (process.env.Q || 'low') + '_end.png' }); console.log('ERRORS', errs); await b.close();
if (!out.ok || errs.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS');
