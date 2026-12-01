// Do warn / creep telegraph danger before death? Capture mode, idle (and walking into shade) per level; log every cue the
// game emits (sfxLog) with game time, meter and status, until death + rekindle.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 640, height: 360 });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
const res = {};
for (const [tag, l, f, walk] of [['temple_idle', 4, null, null], ['isles_idle', 5, null, null], ['prism_idle', 3, null, null], ['canopy_floor', 2, null, 'floor'], ['vale_night', 0, 0.86, null], ['tutorial_shade', 1, 0.2, 'west']]) {
  res[tag] = await p.evaluate((l, f, walk) => { const G = __game; G.startGame(l); if (f != null) G.setTime(f); if (walk === 'floor') { const st = G.world.def.start; G.teleport(st[0] + 10, 0, st[2] + 10); } if (walk === 'west') G.teleport(5007.5, 0, 20);
    let n0 = G.sfxLog.length; const ev = []; let t = 0, died = null, last = null;
    for (let i = 0; i < 30 * 120; i++) { G.frame(1, false); t += 1 / 30; const st = G.state, m = G.meter;
      while (G.sfxLog.length > n0) { ev.push({ t: +t.toFixed(2), cue: G.sfxLog[n0], meter: +m.toFixed(1), status: G.status, state: st }); n0++; }
      if (st !== last) { ev.push({ t: +t.toFixed(2), stateChange: st, meter: +m.toFixed(1) }); last = st; }
      if (st === 'dead' && died == null) died = t; if (died != null && t > died + 8) break; }
    return { died: died == null ? null : +died.toFixed(2), ev, sfxLogLen: G.sfxLog.length }; }, l, f, walk);
  console.log(tag, JSON.stringify(res[tag]).slice(0, 900));
}
fs.writeFileSync('/workspace/lumen-playtest/ac6da95/logs/telegraph.json', JSON.stringify(res, null, 1)); await b.close();
