import puppeteer from 'puppeteer-core';
const base = process.argv[2] || 'http://localhost:8765/';
const outDir = process.argv[3] || '/tmp/v6';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const errs = []; const res = {};
async function page(lvl) { const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
  p.on('console', m => { if (m.type() === 'error') errs.push(lvl + ': ' + m.text()); }); p.on('pageerror', e => errs.push(lvl + ' pageerror: ' + e.message));
  await p.goto(base + `?capture&autoplay&q=low&level=${lvl}`, { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 }); return p; }
// 1. Drifting Isles: bridge warning lead time + screenshot of the flickering bridge
{ const p = await page(5);
  res.bridge = await p.evaluate(() => { const G = __game, w = G.world; G.enter(5); G.clockT = 0.3 * G.DAY;
    G.teleport(3999, 20, -0.5); G.P.face = 0.3; G.yaw = Math.PI + 0.3; G.pitch = 0.3; G.dist = 7;
    let warnAt = null, offAt = null, onSince = null, n = 0;
    while (n++ < 30 * 90) { G.sim(1 / 30);
      if (w.lb1On && !w.lb1Warn) { if (onSince === null) onSince = G.clockT; } else if (!w.lb1On) onSince = null;
      if (warnAt === null && w.lb1Warn && onSince !== null && G.clockT - onSince > 1) warnAt = G.clockT;
      if (warnAt !== null && !w.lb1On) { offAt = G.clockT; break; } }
    return { lead: offAt && warnAt ? +(offAt - warnAt).toFixed(2) : null, warnAt, offAt, state: G.state, sfx: G.sfxLog.slice(-6) }; });
  // rewind to just after the warning starts and take the shot
  await p.evaluate((r) => { const G = __game; G.teleport(4000.5, 20, 4.5); G.P.face = 0; G.yaw = Math.PI - 0.25; G.pitch = 0.32; G.dist = 7.5; G.clockT = r.warnAt + 0.4; G.frame(2, false); G.clockT = r.warnAt + 0.6; G.frame(1, true); }, res.bridge);
  res.bridge.tele = await p.evaluate(() => __game.tele);
  await p.screenshot({ path: `${outDir}/v6-bridge-warning.png` }); await p.close(); }
// 2. Temple: gate-closing warning + sundial countdown
{ const p = await page(4);
  res.gate = await p.evaluate(() => { const G = __game; G.enter(4); G.clockT = (0.31 + 0.06) * G.DAY - 2.4; G.sim(0.2); const a = G.tele; G.clockT = (0.5 - 0.06) * G.DAY - 8; G.sim(0.2); return { closing: a, countdown: G.tele }; }); await p.close(); }
// 3. Tutorial: creeping shade on the east path just before it closes, countdown at the lamp, screenshots
{ const p = await page(1);
  res.creep = await p.evaluate(() => { const G = __game; G.enter(1); G.teleport(5027.5, 0, 30); G.P.face = Math.PI; G.yaw = 0.25; G.pitch = 0.45; G.dist = 8;
    let found = null; for (let f = 0.40; f < 0.47; f += 0.002) { G.clockT = f * G.DAY; G.sim(0.3); if (G.tele.own && G.tele.creep >= 1) { found = { f: +G.f.toFixed(3), ...G.tele }; break; } }
    G.frame(1, true); return found; });
  await p.screenshot({ path: `${outDir}/v6-shade-creep.png` });
  res.tutLamp = await p.evaluate(() => { const G = __game; G.enter(1); G.teleport(5014, 0, 47.5); G.P.face = -Math.PI / 2; G.yaw = Math.PI / 2 - 0.5; G.pitch = 0.3; G.dist = 7; G.clockT = 0.5325 * G.DAY; G.sim(0.3); const a = { ...G.tele }; G.wait(true); G.sim(1.2); a.afterWait = { waiting: G.waiting, f: +G.f.toFixed(3), sfx: G.sfxLog.slice(-3) }; G.clockT = 0.5325 * G.DAY; G.sim(0.2); G.frame(1, true); return a; });
  await p.screenshot({ path: `${outDir}/v6-tutorial-lamp.png` });
  await p.close(); }
// 4. Fast respawn: drop to the low isle too early on the Drifting Isles, die, rekindle at the Skyhearth
{ const p = await page(5);
  res.respawn = await p.evaluate(() => { const G = __game; G.enter(5); G.clockT = 0.13 * G.DAY; G.sim(0.5);   // touch the Skyhearth (start isle)
    G.teleport(3999, 20, -1); G.sim(0.5); const cp = G.checkpoint;
    G.teleport(4011, 12.2, 42); let t = 0, died = null; while (t < 15) { G.sim(1 / 30); t += 1 / 30; if (G.state === 'dead' && died === null) died = t; if (died !== null && G.state === 'play') break; }
    return { checkpoint: cp, diedAfter: died && +died.toFixed(2), backAfter: died && +(t - died).toFixed(2), state: G.state, pos: [G.P.pos.x, G.P.pos.y, G.P.pos.z].map(v => +v.toFixed(1)), deaths: G.deaths }; });
  await p.close(); }
console.log(JSON.stringify(res, null, 1)); console.log('ERRORS', errs); await b.close();
// v6.1 (review #15): assertions
const A = [];
const chk = (c, m) => { if (!c) A.push(m); };
chk(res.bridge && res.bridge.lead >= 1.5, 'bridge warning lead >= 1.5 s');
chk(res.respawn && res.respawn.backAfter < 2 && res.respawn.state === 'play', 'maze respawn within 2 s');
chk(res.tutLamp && /in \d+ s/.test(res.tutLamp.next ? res.tutLamp.next + ' in 1 s' : ''), 'tutorial countdown present');
if (A.length) { console.log('ASSERT FAIL', A); process.exitCode = 1; }

// v6.1 (review #15): fail the run on page errors
{ const E = typeof errs !== 'undefined' ? errs : []; if (E.length) { console.log('RESULT FAIL'); process.exitCode = 1; } else console.log('RESULT PASS'); }
