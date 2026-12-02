// Spot-checks (not the full traversal): blind walk vs sprint across the Spine shade, death/respawn, time to clear Spine by resting, hold-E sunskip.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto(BASE + '?fast&norender&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game && __game.step');
const r = await p.evaluate(() => { const G = __game, P = G.P, o = {}; const fresh = () => { G.enter(1); G.hideCard(); G.step(1 / 60, 5); };
  const walk = (sprint, sec) => { fresh(); G.yaw = Math.PI; G.keys.KeyW = true; G.keys.ShiftLeft = !!sprint; let min = 100, dz = null; for (let i = 0; i < sec * 60; i++) { G.step(1 / 60, 1); min = Math.min(min, G.meter); if (G.state !== 'play') { dz = +P.pos.z.toFixed(1); break; } if (P.pos.z > 66) break; } G.keys.KeyW = false; G.keys.ShiftLeft = false; return { endState: G.state, z: +P.pos.z.toFixed(1), minMeter: +min.toFixed(0), cause: G.deathCause, t: +(G.clockT).toFixed(1) }; };
  o.blindWalk = walk(false, 20); o.blindSprint = walk(true, 20);
  // death -> respawn flow
  fresh(); G.yaw = Math.PI; G.keys.KeyW = true; for (let i = 0; i < 900 && G.state === 'play'; i++) G.step(1 / 60, 1); G.keys.KeyW = false; o.afterDeath = { state: G.state, cause: G.deathCause, deaths: G.deaths, hint: document.getElementById('dead')?.textContent.trim().slice(0, 100), deadShown: !document.getElementById('dead').classList.contains('hidden') };
  G.respawn(); G.step(1 / 60, 10); o.afterRespawn = { state: G.state, z: +P.pos.z.toFixed(1), meter: G.meter, status: G.status, f: +G.f.toFixed(3), hint: document.getElementById('hint').textContent, prompt: document.getElementById('prompt').textContent };
  // rest at start lamp: how long (real step seconds at 12x/45x?) until the Spine clears; and whether pressing rest via the intent API works
  fresh(); G.press('rest'); G.step(1 / 60, 2); G.release('rest'); o.restIntent = { waiting: G.waiting, resting: G.resting, status: G.status }; G.wait(false);
  fresh(); G.wait(true); let n = 0, clear = null; while (n++ < 3000) { G.step(1 / 60, 1); const e = Math.min(G.expAt(21000, .5, 24), G.expAt(21000, .5, 40), G.expAt(21000, .5, 48)); if (e > .62) { clear = { steps: n, realSecWaiting: +(n / 60).toFixed(1), f: +G.f.toFixed(3) }; break; } } o.restClear = clear; G.wait(false);
  // after clear, walk to Hedgegate lamp
  G.keys.KeyW = true; G.yaw = Math.PI; let m = 100; for (let i = 0; i < 1200 && P.pos.z < 56 && G.state === 'play'; i++) { G.step(1 / 60, 1); m = Math.min(m, G.meter); } G.keys.KeyW = false; o.afterWaitWalk = { z: +P.pos.z.toFixed(1), state: G.state, minMeter: +m.toFixed(0), status: G.status };
  // hold-E sunskip at start lamp via 'interact' held? use API
  fresh(); o.sunSkipInfo = G.sunSkipInfo; o.canSkip = G.canNonLampSunSkip(); return o; });
fs.writeFileSync('/workspace/lumen-playtest/v701/logs/l1spot.json', JSON.stringify(r, null, 1)); console.log(JSON.stringify(r, null, 1)); await b.close();
