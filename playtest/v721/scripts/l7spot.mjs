// Spot-check: L7 start/mid camera obstruction in normal play (no harness camera overrides).
import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
for (const [w, h, mob, tag] of [[1280, 720, false, 'desktop'], [412, 915, true, 'pixel7p']]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
  await p.goto('http://127.0.0.1:8770/?capture&q=' + (mob ? 'mobile' : 'high'), { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
  const info = await p.evaluate(() => { const G = __game; G.startGame(7); G.hideCard(); G.frame(30, true); return { pos: [G.P.pos.x, G.P.pos.y, G.P.pos.z].map(v => +v.toFixed(1)), cam: G.cam, sun: G.v7.counterSun ? 'cs' : null, info: G.v7.info }; });
  console.log(tag, JSON.stringify(info).slice(0, 900)); await p.screenshot({ path: `/workspace/lumen-playtest/v7rc/shots/spot_L7_start_${tag}.png` });
  // walk the first 40% of the plan with real physics, then shoot again
  const mid = await p.evaluate(() => { const G = __game, plan = G.solve(7, { margin: 25 }); G.startGame(7); G.hideCard(); const P = G.P; const steps = plan.steps.slice(1, Math.floor(plan.steps.length * 0.45));
    for (const s of steps) { if (s.type !== 'walk' && s.type !== 'climb' && s.type !== 'drop') { if (s.type === 'wait') { let n = 0; while (G.clockT < s.t && n++ < 20000) G.sim(1 / 30); } if (s.type === 'act') { G.interact(); G.sim(0.1); } continue; }
      let n = 0; while (n++ < 900) { const dx = s.p[0] - P.pos.x, dz = s.p[2] - P.pos.z; if (Math.hypot(dx, dz) < 0.8) break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.sim(1 / 30); } }
    G.keys.KeyW = false; G.frame(20, true); return { pos: [P.pos.x, P.pos.y, P.pos.z].map(v => +v.toFixed(1)), cam: G.cam, state: G.state }; });
  console.log(tag, 'mid', JSON.stringify(mid)); await p.screenshot({ path: `/workspace/lumen-playtest/v7rc/shots/spot_L7_mid_${tag}.png` }); await p.close();
}
await b.close();
