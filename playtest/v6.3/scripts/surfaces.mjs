// Footstep surface tags vs what is rendered under Foto's feet. Walk each level's solver route (Vale: waypoint route) in ?capture,
// hook sfxLog for footstep-* cues, and for every step look up the topmost rendered up-face under Foto (triangle bake from collision2.mjs).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const src = fs.readFileSync(new URL('./collision2.mjs', import.meta.url), 'utf8').split('\n');
const s0 = src.findIndex(l => l.startsWith('await p.evaluate(() => {')), s1 = src.findIndex(l => l.trim().startsWith('phys(x, z)'));
const setup = src.slice(s0 + 1, s1).join('\n') + '\n  };';
const Q = process.env.Q || 'high';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=' + Q, { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
await p.evaluate(new Function(setup));
await p.evaluate(() => { const L = __game.sfxLog; window.__cues = []; const o = L.push.bind(L); L.push = (...a) => { window.__cues.push(...a); return o(...a); }; });
const R = {};
for (const l of [0, 1, 2, 3, 4, 5]) {
  R['L' + l] = await p.evaluate(async l => { const G = __game, P = G.P; G.startGame(l); G.hideCard(); G.press('begin'); G.frame(2, false); __cs.bake();
    let pts;
    if (l === 0) pts = [[0, -60], [0, -36], [6, -31], [9.5, -15], [12.4, -13.2], [11.3, -10], [14.4, -5.2], [18.7, 1], [11.4, 15], [8.3, 16.2], [11.2, 19.2], [14.5, 21.5], [19.4, 28.6], [20.6, 33.2], [11.6, 43.2], [4, 61], [0, 63], ...G.MAZE.path.map(q => [q[0], q[1]])];
    else { const pl = G.solve(l, { margin: 25 }); G.startGame(l); G.hideCard(); G.press('begin'); G.frame(2, false); pts = pl.steps.filter(s => s.p && s.type !== 'wait' && s.type !== 'act').map(s => [s.p[0], s.p[2]]); }
    const rows = []; let n0 = __cues.length; const agg = {};
    for (const [tx, tz] of pts) { let n = 0; while (n++ < 400 && G.state === 'play') { const dx = tx - P.pos.x, dz = tz - P.pos.z; if (Math.hypot(dx, dz) < 0.8) break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.meter = 100; G.frame(1, false);
        while (__cues.length > n0) { const c = __cues[n0++]; if (!c.startsWith('footstep-')) continue; const R2 = __cs.vray(P.pos.x, P.pos.z).filter(h => h[1] > 0.3 && h[0] < P.pos.y + 0.3 && h[0] > P.pos.y - 0.6); const top = R2[0]; const mesh = top ? __cs.names[top[2]] : '(none)';
          const key = c.slice(9) + ' | ' + mesh.replace(/_inst|_geo_\d+|_LOD\d/g, '').split(':').slice(0, 2).join(':'); agg[key] = (agg[key] || 0) + 1; if (rows.length < 400) rows.push([+P.pos.x.toFixed(1), +P.pos.y.toFixed(1), +P.pos.z.toFixed(1), c.slice(9), mesh, G.surface]); } }
      if (G.state !== 'play') { G.startGame(l); G.hideCard(); G.press('begin'); G.frame(2, false); } }
    G.keys.KeyW = false; return { agg, rows }; }, l);
  console.log('L' + l, JSON.stringify(Object.entries(R['L' + l].agg).sort((a, b) => b[1] - a[1]).slice(0, 14)));
}
fs.writeFileSync('/workspace/lumen-playtest/v6.3/logs/surfaces_' + Q + '.json', JSON.stringify(R, null, 1)); await b.close();
