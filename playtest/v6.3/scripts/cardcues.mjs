// v6.3: intro-card hold vs cues. Per level: start, no input, step 1 frame at a time for 25 s; record card/introHold transitions,
// each cue with card state, and death (cause). Then Canopy floor drop: deathCause + meter curve.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + (process.env.Q || 'high'), { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
await p.evaluate(() => { const L = __game.sfxLog; window.__cues = []; const o = L.push.bind(L); L.push = (...a) => { window.__cues.push(...a); return o(...a); }; });
const R = {};
for (const l of [1, 2, 3, 4, 5]) R['L' + l] = await p.evaluate(l => { const G = __game; G.startGame(l); const ev = []; let n0 = __cues.length, lc = null, lh = null, ls = null;
  for (let i = 0; i < 30 * 25; i++) { G.frame(1, false); const t = +((i + 1) / 30).toFixed(2); const c = G.cardVisible, h = G.introHold, s = G.state;
    if (c !== lc || h !== lh) { ev.push({ t, card: c, introHold: h, f: +G.f.toFixed(4), meter: +G.meter.toFixed(1) }); lc = c; lh = h; }
    while (__cues.length > n0) ev.push({ t, cue: __cues[n0++], card: c, meter: +G.meter.toFixed(1), status: G.status });
    if (s !== ls) { ev.push({ t, state: s, cause: G.deathCause }); ls = s; } if (s === 'dead') break; }
  return ev; }, l);
R.canopyFloor = await p.evaluate(() => { const G = __game; G.startGame(2); G.hideCard(); G.press('begin'); G.frame(2, false); const st = G.world.def.start; G.teleport(st[0] + 10, 0, st[2] + 10); const tr = [];
  for (let i = 0; i < 30 * 12; i++) { G.frame(1, false); if (i % 6 === 0) tr.push([+(i / 30).toFixed(2), +G.P.pos.y.toFixed(2), +G.meter.toFixed(1), G.status, G.state]); if (G.state === 'dead') { tr.push(['dead', G.deathCause, [G.P.pos.x, G.P.pos.y, G.P.pos.z].map(v => +v.toFixed(1))]); break; } } return { start: st, tr }; });
fs.writeFileSync('/workspace/lumen-playtest/v6.3/logs/cardcues_' + (process.env.Q || 'high') + '.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R).slice(0, 6000)); await b.close();
