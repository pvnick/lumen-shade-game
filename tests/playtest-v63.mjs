#!/usr/bin/env node
// Lumen v6.3 verification suite:
//   1. Walk-through rock colliders (Canopy Rock_C/Rock_A, Isles island-top Rock_A, Vale rocks)
//   2. Visual/physics alignment (Vale plank, Temple sundial + polygonOffset, Canopy bridge ropes)
//   3. Footstep surfaces (First Light stone, Isles grass, Prism crystal vs moss/stone, Canopy wood/grass, Vale grass)
//   4. Warn cue on every level before death + gated under intro card (no warn/creep during introHold)
//   5. Input actions (sprint held, restart edge), start-card touch copy, v6.3 version
//   6. Mobile performance (Vale draw calls < 300, Canopy sim < 16 ms at 4x CPU throttle)
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = path.resolve(__dirname, '../game');
const SHOTS_DIR = '/workspace/lumen-integration-shots';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function startServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(rootDir, rel);
      if (!full.startsWith(rootDir)) { res.writeHead(403); res.end('forbidden'); return; }
      fs.stat(full, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404); res.end('not found'); return; }
        const ext = path.extname(full).toLowerCase();
        res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'access-control-allow-origin': '*' });
        fs.createReadStream(full).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

let failCount = 0;
function check(cond, msg) {
  if (!cond) {
    failCount++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const srv = await startServer(GAME_DIR);
  console.log('Serving game/ at:', srv.url);

  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const cdp = await page.context().newCDPSession(page);
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  try {
    await page.goto(`${srv.url}?capture&autoplay&q=mobile&legacy`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });

    // =========================================================================
    // 1. Walk-through rock colliders (Canopy, Isles, Vale)
    // =========================================================================
    const rockRes = await page.evaluate(() => {
      function pushInto(level, rx, ry, rz) {
        __game.enter(level);
        __game.setTime(0.35);
        // Start 2.6 m south of rock center and walk north (+z) straight into center
        __game.teleport(rx, ry, rz - 2.6);
        __game.P.vel.set(0, 0, 0);
        __game.meter = 100;
        __game.driveYaw = Math.PI; // forward = +z
        __game.keys.KeyW = true;
        let minDist = 1e9;
        for (let i = 0; i < 25; i++) {
          __game.meter = 100;
          __game.frame(1, false);
          const d = Math.hypot(__game.P.pos.x - rx, __game.P.pos.z - rz);
          if (d < minDist) minDist = d;
        }
        __game.keys.KeyW = false;
        const afterWalk = Math.hypot(__game.P.pos.x - rx, __game.P.pos.z - rz);
        // Also teleport directly to rock center and step 1 frame -> must be pushed out
        __game.teleport(rx, ry, rz);
        __game.P.vel.set(0, 0, 0);
        __game.frame(1, false);
        const afterCenter = Math.hypot(__game.P.pos.x - rx, __game.P.pos.z - rz);
        __game.driveYaw = null;
        return { minDist: +minDist.toFixed(3), afterWalk: +afterWalk.toFixed(3), afterCenter: +afterCenter.toFixed(3), y: +__game.P.pos.y.toFixed(2) };
      }

      const canopyC = pushInto(2, 997, 0, -9);
      const canopyA = pushInto(2, 982, 0, 48.5);
      const islesA = pushInto(5, 3973, 20, 44.5);
      const valeR = pushInto(0, 21.5, 0, 28);
      return { canopyC, canopyA, islesA, valeR };
    });

    check(rockRes.canopyC.minDist >= 1.1 && rockRes.canopyC.afterCenter >= 1.1, `Item 1 Canopy Rock_C (997,-9) blocks Foto (${JSON.stringify(rockRes.canopyC)})`);
    check(rockRes.canopyA.minDist >= 1.35 && rockRes.canopyA.afterCenter >= 1.35, `Item 1 Canopy Rock_A (982,48.5) blocks Foto (${JSON.stringify(rockRes.canopyA)})`);
    check(rockRes.islesA.minDist >= 1.1 && rockRes.islesA.afterCenter >= 1.1 && rockRes.islesA.y >= 19.5, `Item 1 Isles Rock_A (3973,44.5) blocks Foto on island top (${JSON.stringify(rockRes.islesA)})`);
    check(rockRes.valeR.minDist >= 0.7 && rockRes.valeR.afterCenter >= 0.7, `Item 1 Vale rock (21.5,28) blocks Foto (${JSON.stringify(rockRes.valeR)})`);

    // Screenshots of rock colliders + bridge + temple sundial
    await page.evaluate(() => {
      __game.enter(2); __game.setTime(0.32);
      __game.teleport(997, 0, -12.5); __game.yaw = Math.PI; __game.pitch = 0.25; __game.dist = 5.5;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v63-canopy-rock.png') });

    await page.evaluate(() => {
      __game.enter(2); __game.setTime(0.32);
      __game.teleport(1000 + 2.7, 7.4, -12.2); __game.yaw = Math.PI + 0.6; __game.pitch = 0.25; __game.dist = 6;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v63-canopy-bridge.png') });

    await page.evaluate(() => {
      __game.enter(5); __game.setTime(0.35);
      __game.teleport(3972, 20, 40.5); __game.yaw = Math.PI; __game.pitch = 0.3; __game.dist = 6;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v63-isles-rock.png') });

    // =========================================================================
    // 2. Visual/physics alignment checks
    // =========================================================================
    const visRes = await page.evaluate(() => {
      const T = __game.K.THREE;
      // Vale fallen plank at (15.5, 23.5)
      __game.enter(0);
      __game.world.group.updateMatrixWorld(true);
      let plank = null;
      __game.world.group.traverse(o => {
        if (!o.isInstancedMesh && o.isMesh && Math.abs(o.position.x - 15.5) < 0.5 && Math.abs(o.position.z - 23.5) < 0.5) {
          const b = new T.Box3().setFromObject(o);
          plank = { y: o.position.y, minY: +b.min.y.toFixed(3), maxY: +b.max.y.toFixed(3) };
        }
      });

      // Temple sundial + coplanar tile floor polygonOffset
      __game.enter(4);
      __game.world.group.updateMatrixWorld(true);
      let sundialY = null, sandMaxY = null, tileFloor = null;
      __game.world.group.traverse(o => {
        if (o.name === 'Sundial' && sundialY === null) {
          sundialY = +o.position.y.toFixed(3);
          const sand = o.getObjectByName('Sundial_geo_1');
          if (sand) {
            const b = new T.Box3().setFromObject(sand);
            sandMaxY = +b.max.y.toFixed(3);
          }
        }
        if (o.isMesh && o.geometry?.type === 'PlaneGeometry' && Math.abs(o.position.y - 0.035) < 0.02) {
          tileFloor = { y: +o.position.y.toFixed(3), polyOffset: !!o.material.polygonOffset };
        }
      });
      return { plank, sundialY, sandMaxY, tileFloor };
    });
    check(visRes.plank && visRes.plank.minY >= -0.08 && visRes.plank.maxY <= 0.35, `Item 2 Vale fallen plank rests on ground (${JSON.stringify(visRes.plank)})`);
    check(visRes.sundialY === -0.3 && (visRes.sandMaxY === null || visRes.sandMaxY <= 0.05), `Item 2 Temple Sundial lowered by 0.30 m (${JSON.stringify(visRes)})`);
    check(visRes.tileFloor && visRes.tileFloor.polyOffset && visRes.tileFloor.y >= 0.03, `Item 2 Temple tile floor uses polygonOffset (${JSON.stringify(visRes.tileFloor)})`);

    await page.evaluate(() => {
      __game.enter(4); __game.setTime(0.32);
      __game.teleport(3049, 0, 14); __game.yaw = Math.PI + 0.55; __game.pitch = 0.28; __game.dist = 5.5;
      __game.frame(3, true);
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v63-temple-sundial.png') });

    // =========================================================================
    // 3. Footstep surfaces
    // =========================================================================
    const surfRes = await page.evaluate(() => {
      // First Light corridor cobble/flagstone
      __game.enter(1);
      __game.frame(2, false);
      const firstLight = __game.surface;

      // Drifting Isles start island grass top
      __game.enter(5);
      __game.frame(2, false);
      const islesTop = __game.surface;

      // Prism Hollow: entry hall moss, inner prism hall crystal, raised stone
      __game.enter(3);
      __game.frame(2, false);
      const prismEntry = __game.surface;
      __game.teleport(2000 + 5 * 5 + 2.5, 0, 4 * 5 + 2.5); // prism cell (5,4)
      __game.frame(1, false);
      const prismCrystal = __game.surface;
      __game.teleport(2000 + 5 * 5 + 2.5, 1.0, 4 * 5 + 2.5); // elevated / stone pedestal
      __game.frame(1, false);
      const prismStone = __game.surface;

      // Elder Canopy: platform wood, floor grass
      __game.enter(2);
      __game.frame(2, false);
      const canopyPlat = __game.surface;
      __game.teleport(1008, 0, 18);
      __game.frame(1, false);
      const canopyFloor = __game.surface;

      // Vale ground grass
      __game.enter(0);
      __game.frame(2, false);
      const valeGround = __game.surface;

      return { firstLight, islesTop, prismEntry, prismCrystal, prismStone, canopyPlat, canopyFloor, valeGround };
    });
    check(surfRes.firstLight === 'stone', `Item 3 First Light corridor surface is 'stone' (got '${surfRes.firstLight}')`);
    check(surfRes.islesTop === 'grass', `Item 3 Drifting Isles island top surface is 'grass' (got '${surfRes.islesTop}')`);
    check(surfRes.prismCrystal === 'crystal', `Item 3 Prism Hollow crystal floor is 'crystal' (got '${surfRes.prismCrystal}')`);
    check(surfRes.prismEntry === 'moss' || surfRes.prismEntry === 'stone', `Item 3 Prism Hollow entry hall off-crystal is moss/stone (got '${surfRes.prismEntry}')`);
    check(surfRes.prismStone === 'stone', `Item 3 Prism Hollow elevated/non-crystal is 'stone' (got '${surfRes.prismStone}')`);
    check(surfRes.canopyPlat === 'wood' && surfRes.canopyFloor === 'grass', `Item 3 Elder Canopy platform='wood', floor='grass' (got '${surfRes.canopyPlat}' / '${surfRes.canopyFloor}')`);
    check(surfRes.valeGround === 'grass', `Item 3 Vale ground surface is 'grass' (got '${surfRes.valeGround}')`);

    // =========================================================================
    // 4. Warn cue vs intro card + low-meter warn on every level
    // =========================================================================
    const warnRes = await page.evaluate(() => {
      // Isles entry with intro card up -> must NOT play warn or creep while introHold
      __game.sfxLog.length = 0;
      __game.startGame(5);
      __game.frame(90, false); // 3 s under intro card
      const islesIntroLog = [...__game.sfxLog];
      const islesHold = __game.introHold;

      // Temple entry with intro card up -> must NOT play warn or creep
      __game.sfxLog.length = 0;
      __game.startGame(4);
      __game.frame(90, false);
      const templeIntroLog = [...__game.sfxLog];

      // Low-meter shade warning on Vale (level 0)
      __game.enter(0);
      __game.setTime(1.05); // night -> deep shade everywhere away from lamps
      __game.teleport(0, 0, -5);
      __game.P.vel.set(0, 0, 0);
      __game.meter = 46;
      __game.sfxLog.length = 0;
      let valeWarnAt = null;
      for (let i = 0; i < 120; i++) {
        __game.frame(1, false);
        if (valeWarnAt === null && __game.sfxLog.includes('warn')) valeWarnAt = +__game.meter.toFixed(1);
      }
      const valeWarnCount = __game.sfxLog.filter(c => c === 'warn').length;

      // Low-meter shade warning on First Light (level 1)
      __game.enter(1);
      __game.setTime(1.05); // night
      __game.meter = 45;
      __game.sfxLog.length = 0;
      let flWarnAt = null;
      for (let i = 0; i < 45; i++) {
        __game.frame(1, false);
        if (flWarnAt === null && __game.sfxLog.includes('warn')) flWarnAt = +__game.meter.toFixed(1);
      }
      const flWarnCount = __game.sfxLog.filter(c => c === 'warn').length;

      return { islesHold, islesIntroLog, templeIntroLog, valeWarnAt, valeWarnCount, flWarnAt, flWarnCount };
    });
    check(warnRes.islesHold && !warnRes.islesIntroLog.includes('warn') && !warnRes.islesIntroLog.includes('creep'), `Item 4 Isles: no warn/creep while intro card is up (log=${JSON.stringify(warnRes.islesIntroLog)})`);
    check(!warnRes.templeIntroLog.includes('warn') && !warnRes.templeIntroLog.includes('creep'), `Item 4 Temple: no warn/creep while intro card is up (log=${JSON.stringify(warnRes.templeIntroLog)})`);
    check(warnRes.valeWarnAt !== null && warnRes.valeWarnAt > 20 && warnRes.valeWarnCount === 1, `Item 4 Vale: warn fired once before death (at ${warnRes.valeWarnAt}%, count=${warnRes.valeWarnCount})`);
    check(warnRes.flWarnAt !== null && warnRes.flWarnAt > 15 && warnRes.flWarnCount === 1, `Item 4 First Light: warn fired once before death (at ${warnRes.flWarnAt}%, count=${warnRes.flWarnCount})`);

    // =========================================================================
    // 5. Input sprint/restart, start-card copy, version v6.3
    // =========================================================================
    const uiInputRes = await page.evaluate(() => {
      const touchHelp = document.getElementById('controlsTouch')?.textContent || '';
      const verStart = document.getElementById('verStart')?.textContent || '';
      const verHud = document.getElementById('ver')?.textContent || '';
      const hasSprintKey = 'sprint' in __game.input;
      const hasRestartKey = 'restart' in __game.input;
      const hasButtons = !!(document.getElementById('tSprint') && document.getElementById('tRestart'));

      // Verify sprint held level persists across frame and boosts speed
      __game.enter(0);
      __game.teleport(0, 0, -70);
      __game.P.vel.set(0, 0, 0);
      __game.driveYaw = Math.PI;
      __game.keys.KeyW = true;
      __game.frame(20, false);
      const walkSpd = Math.hypot(__game.P.vel.x, __game.P.vel.z);
      __game.press('sprint');
      __game.frame(20, false);
      const sprintStillHeld = __game.held('sprint');
      const sprintSpd = Math.hypot(__game.P.vel.x, __game.P.vel.z);
      __game.release('sprint');
      __game.keys.KeyW = false;
      __game.driveYaw = null;

      // Verify restart edge resets a maze and clears on endFrame
      __game.enter(1);
      __game.clockT = 50;
      __game.press('restart');
      __game.frame(1, false);
      const afterRestartClock = __game.clockT;
      const restartCleared = !__game.input.restart;

      return {
        touchHelp, verStart, verHud, hasSprintKey, hasRestartKey, hasButtons,
        walkSpd: +walkSpd.toFixed(2), sprintSpd: +sprintSpd.toFixed(2), sprintStillHeld,
        afterRestartClock: +afterRestartClock.toFixed(2), restartCleared,
      };
    });
    check(!uiInputRes.touchHelp.includes('E at a lamp'), `Item 5 Start-card #controlsTouch removed 'E at a lamp'`);
    check(/Sprint/i.test(uiInputRes.touchHelp) && /Restart/i.test(uiInputRes.touchHelp), `Item 5 Start-card #controlsTouch mentions Sprint and Restart`);
    check(/v(6\.[34]|7\.)/.test(uiInputRes.verStart) && /v(6\.[34]|7\.)/.test(uiInputRes.verHud), `Item 5 Version stamp is v6.3+/v7.x ('${uiInputRes.verStart}' / '${uiInputRes.verHud}')`);
    check(uiInputRes.hasSprintKey && uiInputRes.hasRestartKey && uiInputRes.hasButtons, `Item 5 input.sprint/restart & #tSprint/#tRestart exist`);
    check(uiInputRes.sprintStillHeld && uiInputRes.sprintSpd > uiInputRes.walkSpd + 2.0, `Item 5 sprint held level boosts speed (${uiInputRes.walkSpd} -> ${uiInputRes.sprintSpd} m/s)`);
    check(uiInputRes.afterRestartClock < 20 && uiInputRes.restartCleared, `Item 5 restart edge resets maze & clears (clockT=${uiInputRes.afterRestartClock}, cleared=${uiInputRes.restartCleared})`);

    // =========================================================================
    // 6. Performance (Vale mobile draw calls < 300, Canopy 4x CPU sim < 16 ms)
    // =========================================================================
    const valeCalls = await page.evaluate(() => {
      __game.enter(0);
      __game.frame(3, true);
      return __game.info().calls;
    });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'v63-vale-mobile.png') });
    check(valeCalls < 300, `Item 6A Vale mobile draw calls < 300 (got ${valeCalls})`);

    await page.evaluate(() => {
      __game.enter(2);
      __game.frame(20, false); // warm up
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const canopy4xAvg = await page.evaluate(() => {
      const N = 45;
      const t0 = performance.now();
      for (let i = 0; i < N; i++) __game.frame(1, false);
      return +((performance.now() - t0) / N).toFixed(2);
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    check(canopy4xAvg < 16, `Item 6B Canopy sim at 4x CPU throttle < 16 ms avg (got ${canopy4xAvg} ms)`);

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length})`);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Console errors:', consoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount > 0) {
    console.error(`RESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('RESULT: PASS');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
