// v6.1 regression flows for the Neon review fixes (#1 startGame checkpoint, #2 Vale dusk rest, #3 lamp respawn ground,
// #8 Elder wait flag, #10 solved-screen menu, #16 events) - exits non-zero on any failure.
import puppeteer from 'puppeteer-core';
const [,, base = 'http://localhost:8765/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const errs = [], A = [];
try {
  const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(base + '?capture&autoplay&q=low', { waitUntil: 'load', timeout: 120000 });
  await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 });
  const r = await p.evaluate(() => {
    const G = __game, out = {};
    // #1 entering mazes through startGame (Play / Levels / Next) must not hand out lamps[0] as a checkpoint
    out.cp = {}; for (const i of [1, 2, 3, 4, 5]) { G.startGame(i); out.cp[i] = G.checkpointName; }
    // #3 every lamp's respawn point (all worlds) stands on ground at the lamp's height
    out.badLamps = [];
    const check = (lamps, wname) => { for (const L of lamps) { const ro = L.respawn || [1.6, 1.6], x = L.pos.x + ro[0], z = L.pos.z + ro[1], gy = G.findGround(x, z, L.pos.y + 0.5); if (gy < L.pos.y - 0.5) out.badLamps.push(`${wname}: ${L.name} ground ${gy.toFixed(1)} vs ${L.pos.y.toFixed(1)}`); } };
    for (const i of [1, 2, 3, 4, 5]) { G.enter(i); check(G.world.lamps, G.world.def.name); }
    G.enter(0); check(G.W0lamps, 'Vale');
    // #2 resting at a Vale lamp in the late afternoon lasts until dawn
    const L = G.W0lamps[0]; G.teleport(L.pos.x + 1.0, L.pos.y + 0.05, L.pos.z + 1.0); G.clockT = 0.7 * G.DAY; G.sim(0.2); G.rest(); G.sim(0.5); out.restAfterHalfSecond = G.resting; G.sim(3); out.restAfter3s = G.resting; out.restF = +G.f.toFixed(2);
    // #8 Elder: 'East bridges fall into shade' is not a go event (waiting must not stop)
    G.enter(2); const ev = G.world.def.events; out.elderGo = ev.map(e => G.isGo(e));
    // #10 solved screen -> Levels -> Close brings the solved screen back
    G.enter(1); G.levelDone(); document.getElementById('lvlDoneLevels').click(); const menuOpen = !document.getElementById('levels').classList.contains('hidden'); document.getElementById('levelsClose').click(); out.menu = { menuOpen, solvedBack: G.levelDoneShown, state: G.state };
    return out;
  });
  console.log(JSON.stringify(r, null, 1));
  for (const [i, c] of Object.entries(r.cp)) if (c) A.push(`#1 level ${i} starts with checkpoint ${c}`);
  if (r.badLamps.length) A.push('#3 lamps respawning off ground: ' + r.badLamps.join('; '));
  if (!r.restAfterHalfSecond || !r.restAfter3s) A.push('#2 Vale afternoon rest cancelled');
  if (r.elderGo[0] !== false || r.elderGo[1] !== true) A.push('#8 Elder go flags ' + r.elderGo);
  if (!r.menu.menuOpen || !r.menu.solvedBack) A.push('#10 solved-screen menu ' + JSON.stringify(r.menu));
} finally { await b.close(); }
console.log('ERRORS', errs);
if (A.length || errs.length) { console.log('ASSERT FAIL', A); process.exitCode = 1; } else console.log('RESULT PASS');
