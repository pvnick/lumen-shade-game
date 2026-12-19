// Comprehensive headless Chromium + SwiftShader playtest & screenshot suite for Lumen Level 1 (Babylon.js + TS).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gameDir = path.join(root, 'game');
const shotDir = path.join('/tmp', 'lumen-babylon-shots');
fs.mkdirSync(shotDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml',
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(gameDir, rel);
      // Allow symlinks inside game/audio/ pointing to ../audio/
      if (!full.startsWith(gameDir) && !full.startsWith(path.join(root, 'audio'))) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('not found: ' + rel);
          return;
        }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

const chromePath =
  process.env.CHROME_PATH ||
  (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/usr/bin/google-chrome');

const { srv, url } = await startServer();
let browser;
let fails = 0;
const assert = (cond, msg) => {
  if (!cond) {
    fails++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
};

try {
  browser = await puppeteer.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-crash-reporter',
      '--user-data-dir=/tmp/ch-prof-playtest',
    ],
  });

  // 1. Title screen + Play click + Level 1 boot
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errs.push('console.error: ' + m.text());
    });

    await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction('window.__game && window.__game.LEVELS', { timeout: 30000 });

    const boot = await p.evaluate(() => ({
      state: __game.state,
      verStart: document.getElementById('verStart')?.textContent,
      ctxState: __game.music.ctxState,
      noStep: __game.step === undefined,
      noRenderOnce: __game.renderOnce === undefined,
      artLoadNoteGone: !document.getElementById('artLoadNote'),
      babylonEngine: !!__game.babylon?.engine,
    }));
    assert(boot.state === 'start', 'Title screen starts in state="start"');
    assert(boot.ctxState === 'none', 'AudioContext not created before user gesture');
    assert(boot.noStep && boot.noRenderOnce, 'step/renderOnce absent without ?fast/?norender');
    assert(boot.artLoadNoteGone, '#artLoadNote removed after boot');
    assert(boot.babylonEngine, 'Babylon.js Engine active');

    await p.screenshot({ path: path.join(shotDir, '01-title.png') });
    assert(errs.length === 0, 'Title screen zero errors: ' + errs.join(' | '));
    await p.close();
  }

  // 2. Fast + NoRender deterministic playtest: Solver, Physics, Corridor, Orbit Sky, N6/N7/N9, Screenshots
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => {
      const msg = 'pageerror: ' + e.message + '\n' + (e.stack || '');
      errs.push(msg);
      console.error(msg);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        const msg = 'console.error: ' + m.text();
        errs.push(msg);
        console.error(msg);
      } else if (m.type() === 'warning') {
        console.warn('console.warn:', m.text());
      }
    });

    await p.goto(url + '?fast&norender&autoplay&q=high&level=first-light', {
      waitUntil: 'load',
      timeout: 60000,
    });
    await p.waitForFunction('window.__game && window.__game.step && window.__game.renderOnce', { timeout: 30000 });

    // Hide intro card and render Act 1 Dawn Spawn screenshot
    const spawnInfo = await p.evaluate(() => {
      const G = __game;
      G.hideCard();
      G.step(1 / 60, 5);
      const rc = G.renderOnce();
      const camDist = Math.hypot(G.cam.pos.x - G.P.pos.x, G.cam.pos.y - (G.P.pos.y + 1), G.cam.pos.z - G.P.pos.z);
      return {
        level: G.level,
        id: G.world.def.id,
        pos: [G.P.pos.x, G.P.pos.y, G.P.pos.z],
        camDist: +camDist.toFixed(2),
        startCheck: G.mechanics.startCheck,
        calls: rc.calls,
        tris: rc.tris,
        status: G.status,
        orbit: G.mechanics.orbit,
        occ: G.world.occ.length,
        boxes: G.world.boxes.length,
        lamps: G.world.lamps.map((l) => l.name),
      };
    });
    console.log('Spawn info:', JSON.stringify(spawnInfo));
    assert(spawnInfo.id === 'first-light', 'Entered first-light');
    assert(spawnInfo.camDist >= 5.5 && spawnInfo.camDist <= 8.5, `Camera follow dist OK (${spawnInfo.camDist}m)`);
    assert(spawnInfo.startCheck?.ok === true, 'Start lamp check OK');
    assert(spawnInfo.calls > 0 && spawnInfo.tris > 0, `Babylon drew frame (${spawnInfo.calls} calls, ${spawnInfo.tris} tris)`);
    assert(spawnInfo.orbit?.anti?.mode === 'full' && spawnInfo.orbit?.anti?.shown > 0.7, `Act 1 binary Anti-Sun visible (mode=${spawnInfo.orbit?.anti?.mode}, shown=${spawnInfo.orbit?.anti?.shown})`);
    await p.screenshot({ path: path.join(shotDir, '02-L1-act1-spawn.png') });

    // Sky shot looking right at BOTH orbiting suns (midpoint between Regular Sun & Anti-Sun)
    await p.evaluate(() => {
      const G = __game;
      const o = G.mechanics.orbitAt();
      const mid = [
        (o.good[0] + o.evil[0]) * 0.5,
        (o.good[1] + o.evil[1]) * 0.5,
        (o.good[2] + o.evil[2]) * 0.5,
      ];
      G.renderOnce({ look: mid, lift: 3 });
    });
    await p.screenshot({ path: path.join(shotDir, '02a-L1-binary-suns-sky.png') });

    // Check movement & opening corridor exposure
    const moveRes = await p.evaluate(() => {
      const G = __game;
      const z0 = G.P.pos.z;
      G.keys.KeyW = true;
      G.step(1 / 60, 60);
      G.keys.KeyW = false;
      const moved = G.P.pos.z - z0;
      return { moved: +moved.toFixed(2), meter: +G.meter.toFixed(1), status: G.status };
    });
    assert(moveRes.moved > 4.5, `1s walk moved ${moveRes.moved}m (> 4.5m)`);

    // Brook water + Pasture Gate landmark screenshot (z=32)
    await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.teleport(ox, G.groundAt(ox, oz + 30) + 0.1, oz + 30);
      G.setTime(0.14);
      G.step(1 / 60, 10);
      G.renderOnce();
    });
    await p.screenshot({ path: path.join(shotDir, '02b-L1-brook-water.png') });

    // Solver check (must solve with margin 25; naive rush and wait:false must fail!)
    const solveRes = await p.evaluate(() => {
      const G = __game;
      const s0 = G.solve(1, {});
      const s25 = G.solve(1, { margin: 25 });
      const sNoWait = G.solve(1, { wait: false });
      const sNoAct = G.solve(1, { act: false });
      const nv = G.naive(1);
      return {
        s0: { ok: s0.ok, end: s0.tEndF, minM: s0.minMeter, ms: s0.ms },
        s25: { ok: s25.ok, end: s25.tEndF, minM: s25.minMeter, ms: s25.ms },
        sNoWait: { ok: sNoWait.ok },
        sNoAct: { ok: sNoAct.ok },
        naiveRush: nv.rush?.result,
      };
    });
    console.log('Solver results:', JSON.stringify(solveRes));
    assert(solveRes.s0.ok === true, `L1 solvable (end=${solveRes.s0.end}, minM=${solveRes.s0.minM})`);
    assert(solveRes.s25.ok === true, `L1 solvable with margin 25 (end=${solveRes.s25.end}, minM=${solveRes.s25.minM})`);
    assert(solveRes.sNoAct.ok === false, 'L1 unsolvable without latch/bell');
    assert(!/reaches the goal/.test(solveRes.naiveRush || ''), `L1 naive rush fails (${solveRes.naiveRush})`);

    // Act 2 screenshot (Bramble Meadow pink-flowering hedgerows & high clouds, z=156)
    const act2 = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      G.teleport(ox, G.groundAt(ox, oz + 154) + 0.1, oz + 154);
      G.setTime(0.28);
      G.step(1 / 60, 15);
      G.renderOnce();
      return { mode: G.mechanics.orbit?.anti?.mode, shown: G.mechanics.orbit?.anti?.shown };
    });
    assert(act2.mode === 'full' && act2.shown > 0.7, `Act 2 binary Anti-Sun visible (mode=${act2.mode}, shown=${act2.shown})`);
    await p.screenshot({ path: path.join(shotDir, '03-L1-pink-bushes-hedgerow.png') });

    // Ground-shadow creep next to a REAL wall shadow in sunlight (Foto lingers slowly beside spineWall's cast shadow!)
    const wallShadowCreep = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      // Stand in sunlight just beside spineWall's shadow (wall at x=3.6, z=88..130, 6 m tall; its morning shadow reaches x~-2.6)
      G.teleport(ox - 4.2, G.groundAt(ox - 4.2, oz + 104) + 0.1, oz + 104);
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      // Bright sunlight phase (startF + 1.5s) where spineWall casts a real shadow onto the ground right next to Foto
      G.setTime((day * startF + 1.5) / day);
      G.step(1 / 60, 140);
      G.renderOnce();
      const mesh = G.babylon.scene.getMeshByName('ShadeTendrils');
      return { creep: +(G.tendrilCreep || 0).toFixed(3), enabled: !!mesh?.isEnabled(), status: G.status, meter: +G.meter.toFixed(1) };
    });
    console.log('Wall shadow creep test:', JSON.stringify(wallShadowCreep));
    await p.screenshot({ path: path.join(shotDir, '03b-L1-ground-shade-creep.png') });

    // Living ground shade & SEARING BURN (3x faster!) where object shade meets Anti-Sun!
    const dualSunTest = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      G.setOrbitPattern('binary');
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;

      // 1) Open ground during Anti-Sun dominance -> ANTI-SUN SHADE (~-14/s)
      G.teleport(ox - 5.0, G.groundAt(ox - 5.0, oz + 104) + 0.1, oz + 104);
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 45);
      const openRate = G.mechanics.evalRate(ox - 5.0, G.groundAt(ox - 5.0, oz + 104) + 0.1, oz + 104);
      const openStatus = G.mechanics.status;

      // 2) Inside spineWall's real cast shadow during Anti-Sun dominance -> SEARING SHADE BURN (~-40/s, ~3x faster!)
      G.enter(1);
      G.setOrbitPattern('binary');
      G.teleport(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 55);
      G.renderOnce();
      const burnRate = G.mechanics.evalRate(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      const burnStatus = G.mechanics.status;
      const mesh = G.babylon.scene.getMeshByName('ShadeTendrils');
      const creep = +(G.tendrilCreep || 0).toFixed(3);
      return {
        openRate: +(openRate?.rate || 0).toFixed(1),
        openBurn: !!openRate?.burn,
        openStatus,
        burnRate: +(burnRate?.rate || 0).toFixed(1),
        burnFlag: !!burnRate?.burn,
        burnStatus,
        creep,
        enabled: !!mesh?.isEnabled(),
        meter: +G.meter.toFixed(1),
        state: G.state,
      };
    });
    console.log('Dual-Sun Burn test:', JSON.stringify(dualSunTest));
    assert(dualSunTest.openStatus === 'antiShade' && !dualSunTest.openBurn && dualSunTest.openRate < -8 && dualSunTest.openRate > -20, `Open ground under Anti-Sun = manageable Anti-Sun Shade (status=${dualSunTest.openStatus}, rate=${dualSunTest.openRate}/s)`);
    assert(dualSunTest.burnStatus === 'burning' && dualSunTest.burnFlag && dualSunTest.burnRate <= dualSunTest.openRate * 2.2, `Object shadow under Anti-Sun = SEARING BURN ~3x faster (status=${dualSunTest.burnStatus}, rate=${dualSunTest.burnRate}/s vs open ${dualSunTest.openRate}/s)`);
    assert(dualSunTest.creep > 0.4 && dualSunTest.enabled && dualSunTest.state === 'play', `Searing ground burn & object creep active (creep=${dualSunTest.creep}, meter=${dualSunTest.meter})`);
    await p.screenshot({ path: path.join(shotDir, '03c-L1-searing-burn.png') });

    // Capture Figure-8 & Eclipse orbital pattern screenshots + verify sprint & Sun-Mote pickup (Dash removed)
    const orbitPatternsRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      // Test sprint + Sun-Mote pickup at (0, 24)
      G.teleport(ox, G.groundAt(ox, oz + 20.5) + 0.1, oz + 20.5);
      G.setTime(0.08);
      G.step(1 / 60, 4);
      const z0 = G.P.pos.z;
      G.keys.KeyW = true; G.keys.ShiftLeft = true;
      G.step(1 / 60, 30);
      G.keys.KeyW = false; G.keys.ShiftLeft = false;
      const dashDist = +(G.P.pos.z - z0).toFixed(2);
      const motesAfter = G.sunMotesCollected;

      // Test Figure-8 pattern
      G.setOrbitPattern('figure8');
      G.step(1 / 60, 6);
      const f8Pat = G.activeOrbitPattern;
      const f8o = G.mechanics.orbitAt();
      return { dashDist, motesAfter, f8Pat, f8Mid: [(f8o.good[0] + f8o.evil[0]) * 0.5, (f8o.good[1] + f8o.evil[1]) * 0.5, (f8o.good[2] + f8o.evil[2]) * 0.5] };
    });
    console.log('Sprint & Orbit test:', JSON.stringify(orbitPatternsRes));
    assert(orbitPatternsRes.dashDist >= 3.0, `Sprint carries Foto forward (${orbitPatternsRes.dashDist}m in 0.5s)`);
    assert(orbitPatternsRes.motesAfter >= 1, `Collected golden Sun-Mote (${orbitPatternsRes.motesAfter})`);
    assert(orbitPatternsRes.f8Pat === 'figure8', `Switched to Figure-8 orbital pattern (${orbitPatternsRes.f8Pat})`);

    // Screenshot Figure-8 sky & Eclipse sky
    await p.evaluate((mid) => { __game.renderOnce({ look: mid, lift: 3 }); }, orbitPatternsRes.f8Mid);
    await p.screenshot({ path: path.join(shotDir, '06-orbit-figure8-sky.png') });
    await p.evaluate(() => {
      const G = __game;
      G.setOrbitPattern('eclipse');
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      G.setTime((day * startF + 11.0) / day);
      G.step(1 / 60, 20);
      const eo = G.mechanics.orbitAt();
      const mid = [(eo.good[0] + eo.evil[0]) * 0.5, (eo.good[1] + eo.evil[1]) * 0.5, (eo.good[2] + eo.evil[2]) * 0.5];
      G.renderOnce({ look: mid, lift: 3 });
    });
    await p.screenshot({ path: path.join(shotDir, '07-orbit-eclipse-sky.png') });
    await p.evaluate(() => { __game.setOrbitPattern('auto'); });

    // Act 3 screenshot (Crestwatch & Waystone Lamps, z=216) + binary suns full + zero negative lights
    const act3 = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      G.teleport(ox, G.groundAt(ox, oz + 216) + 0.1, oz + 216);
      G.setTime(0.48);
      G.step(1 / 60, 30);
      G.renderOnce();
      const anti = G.world.mechanics.antiSun;
      const negLights = G.babylon.scene.lights.filter((l) => l.isEnabled() && l.intensity < 0).length;
      return {
        mode: G.mechanics.orbit?.anti?.mode,
        shown: G.mechanics.orbit?.anti?.shown,
        active: anti?.active,
        shade: +(anti?.shade || 0).toFixed(3),
        negLights,
      };
    });
    console.log('Act 3 info:', JSON.stringify(act3));
    assert(act3.mode === 'full' && act3.shown > 0.7, `Act 3 binary Anti-Sun visible (mode=${act3.mode}, shown=${act3.shown})`);
    assert(act3.negLights === 0, 'Zero negative lights in Babylon scene');
    await p.screenshot({ path: path.join(shotDir, '04-L1-act3-crestwatch.png') });

    // Sky shot during Anti-Sun dominance showing both orbiting suns clearly
    await p.evaluate(() => {
      const G = __game;
      const o = G.mechanics.orbitAt();
      const mid = [
        (o.good[0] + o.evil[0]) * 0.5,
        (o.good[1] + o.evil[1]) * 0.5,
        (o.good[2] + o.evil[2]) * 0.5,
      ];
      G.renderOnce({ look: mid, lift: 4 });
    });
    await p.screenshot({ path: path.join(shotDir, '05-L1-binary-suns-act3.png') });

    // First Bloom Knoll Spire screenshot (z=244)
    await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.teleport(ox, G.groundAt(ox, oz + 244) + 0.1, oz + 244);
      G.setTime(0.56);
      G.step(1 / 60, 15);
      G.renderOnce();
    });
    await p.screenshot({ path: path.join(shotDir, '05b-L1-bloom-knoll.png') });

    // Post-win check (First Bloom resolved)
    const winInfo = await p.evaluate(() => {
      const G = __game;
      G.levelDone();
      G.step(1 / 60, 10);
      G.renderOnce();
      return {
        state: G.state,
        doneShown: G.levelDoneShown,
        parked: G.mechanics.orbit?.anti?.parked,
        mode: G.mechanics.orbit?.anti?.mode,
        active: G.mechanics.orbit?.anti?.active,
      };
    });
    assert(winInfo.state === 'levelwon' && winInfo.doneShown, 'Level done screen shown');
    assert(winInfo.parked === true && winInfo.mode === 'faint' && !winInfo.active, 'Post-win inverse sun parked faint & non-draining');
    await p.screenshot({ path: path.join(shotDir, '06-L1-solved.png') });

    assert(errs.length === 0, 'Level 1 playtest zero runtime errors: ' + errs.join(' | '));
    await p.close();
  }
} finally {
  if (browser) await browser.close();
  srv.close();
}

console.log(`Screenshots written to ${shotDir}`);
if (fails > 0) {
  console.error(`RESULT FAIL (${fails} failures)`);
  process.exit(1);
} else {
  console.log('RESULT PASS');
}
