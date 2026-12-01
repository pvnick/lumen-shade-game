// v6.1 missed-window test: follow the safe plan up to its last wait, overstay until the window is gone, go dark,
// check that Foto rekindles at his checkpoint with the clock and switches kept (no restart), then re-plan from there
// (waiting through the night if needed, E-waiting at lamps) and drive Foto to the goal with real physics.
import puppeteer from 'puppeteer-core';
const [,, lvl = '1', base = 'http://localhost:8765/', over = '0.22'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 800, height: 450 }); const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
await p.goto(base + `?capture&autoplay&q=low&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 40000 });
const out = await p.evaluate((l, over) => {
  const G = __game, log = [], P = G.P;
  const plan = G.solve(+l, { margin: 25 }); if (!plan.ok) return { ok: false, log: ['no plan'] };
  G.enter(+l); const w = G.world, CYC = w.day + w.night, nodes = w.nav.nodes;
  let elapsed = 0, prevT = G.clockT, cur = 'start', deadSeen = 0;
  const tick = (allowDeath) => { G.sim(1 / 30); const d = ((G.clockT - prevT) % CYC + CYC) % CYC; elapsed += d; prevT = G.clockT;
    if (G.state === 'dead' && !allowDeath) throw new Error(`went dark at f=${G.f.toFixed(3)} (${cur})`); };
  const drive = (steps, t0) => {
    for (const s of steps.slice(1)) {
      if (G.state === 'levelwon') return; cur = s.type + '>' + s.node;
      if (s.type === 'act') { G.interact(); tick(); tick(); log.push(`act ${s.label} @f=${G.f.toFixed(3)} m=${G.meter.toFixed(0)}`); continue; }
      if (s.type === 'wait') { for (const k in G.keys) G.keys[k] = false; const until = s.t - t0; let n = 0;
        while (elapsed < until - 0.2 && n++ < 60000 && G.state === 'play') { const lampy = G.status === 'lamp'; G.wait(lampy && until - elapsed > 6); tick(); }
        G.wait(false); log.push(`wait@${s.node} until f=${G.f.toFixed(3)} day+${Math.floor(elapsed / CYC)} m=${G.meter.toFixed(0)}`); continue; }
      const [tx, ty, tz] = s.p; let n = 0, best = 1e9, stuck = 0;
      while (G.state === 'play') {
        const dx = tx - P.pos.x, dz = tz - P.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.8 && (s.type !== 'climb' || P.pos.y > ty - 0.6) && (s.type !== 'drop' || P.pos.y < ty + 0.5)) break;
        G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; tick();
        if (d < best - 0.05) { best = d; stuck = 0; } else if (++stuck > 12 && d < 2.0 && s.type !== 'climb') break; else if (stuck > 150 && s.type !== 'climb') throw new Error(`stuck going to ${s.node} (d=${d.toFixed(1)})`);
        if (++n > 1500) throw new Error(`timeout going to ${s.node}`);
      }
      log.push(`${s.type} ${s.node} plan_m=${s.m!=null?(+s.m).toFixed(0):'?'} m=${G.meter.toFixed(0)} f=${G.f.toFixed(3)}`);
    }

    G.keys.KeyW = false; for (let i = 0; i < 30 && G.state === 'play'; i++) tick();
  };
  const res = { lvl: +l };
  try {
    // 1) follow the plan up to (not including) the step after its last wait, then overstay
    if (over < 0) {   // lamp-less death: dawdle near the entrance until f=-over, then go dark before touching any lamp
      G.clockT = -over * w.day; prevT = G.clockT; tick(true); res.missedAt = +G.f.toFixed(3); res.scenario = 'no lamp touched';
    } else {
      const lastWait = plan.steps.map(s => s.type).lastIndexOf('wait');
      drive(plan.steps.slice(0, lastWait), plan.t0);
      const missUntil = plan.steps[lastWait].t - plan.t0 + over * w.day; let n = 0;
      while (elapsed < missUntil && G.state === 'play' && n++ < 60000) { G.wait(G.status === 'lamp'); tick(true); }
      G.wait(false);
      res.missedAt = +G.f.toFixed(3); res.planWindowF = plan.steps[lastWait].f; res.scenario = 'overstayed the last wait';
    }
    // 2) go dark (if the overstay has not already done it) and rekindle
    const swBefore = (w.sw || []).join(''); const tBefore = elapsed;
    if (G.state === 'play') G.die();
    let k = 0; while (G.state === 'dead' && k++ < 200) tick(true);
    res.respawnAfter = +(elapsed - tBefore).toFixed(2); res.checkpoint = G.checkpointName || 'maze entrance'; res.swKept = (w.sw || []).join('') === swBefore; res.state = G.state; res.deaths = G.deaths;
    res.clockKept = G.level === +l && elapsed > tBefore;   // clock moved forward from the death, never reset to the level start
    res.rekindleF = +G.f.toFixed(3); log.push(`rekindled at ${res.checkpoint} f=${G.f.toFixed(3)} (sw kept: ${res.swKept})`);
    // 3) re-plan from wherever Foto now is, at this time of day, with the current switches
    let bi = 0, bd = 1e9; nodes.forEach((nd, i) => { const d = Math.hypot(nd.p[0] - P.pos.x, (nd.p[1] - P.pos.y) * 2, nd.p[2] - P.pos.z); if (d < bd) { bd = d; bi = i; } });
    const t0 = G.clockT; let re = { ok: false };
    for (const mg of [40, 30, 20, 10]) { re = G.solve(+l, { start: bi, t0, sw0: (w.sw || []).slice(), tEnd: t0 + 2 * CYC, margin: mg }); if (re.ok) { res.replanMargin = mg; break; } }
    G.enter; // (solve() re-enters only if needed; the world state is untouched)
    res.replanOk = re.ok; res.replanFrom = nodes[bi].name; res.replanDays = re.ok ? +((re.tEnd - t0) / CYC).toFixed(2) : null;
    if (!re.ok) throw new Error('no plan from the checkpoint');
    elapsed = 0; prevT = G.clockT; drive(re.steps, t0);
  } catch (e) { log.push('FAIL ' + e.message); }
  for (const k in G.keys) G.keys[k] = false;
  return { ...res, ok: G.state === 'levelwon', final: G.state, f: +G.f.toFixed(3), log };
}, lvl, +over);
console.log('MISSED', lvl, JSON.stringify({ ...out, log: undefined }));
for (const l of out.log) console.log('  ', l);
console.log('ERRORS', errs); await b.close();
const good = out.ok && out.swKept && out.clockKept && out.state === 'play';
if (!good || errs.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS');
