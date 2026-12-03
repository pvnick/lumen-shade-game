#!/usr/bin/env node
// Lumen v6.2 playtest fixes verification suite:
//   B1: Level menu during death beat stays paused/dead, no movement/clock/meter drift
//   B2: Intro card freezes clock & drain on Drifting Isles & Temple; first key dismisses cleanly without jumping
//   B3: Prism Hollow door collider follows the sliding mesh (solver apply() stays instant)
//   B4: Vale Space on death screen respawns without jumping
//   Fun #1: Hold E in a safe sunlit spot skips to the next window and auto-stops 3 s before it
//   B5: Vale E at lamp before late afternoon shows feedback hint
//   B6: Maze event line stays populated overnight away from lamps
//   B7: Responsive HUD layout at 390x844 and 320x240 has no overlap
//   B8 + Fun #3: Prism Hollow ghost beam, beam sweep, sunlit Heart Prism chamber HUD
//   B9 + Fun #4: Elder Canopy forest floor gloom respawn (< 2 s death, respawned by 3 s) + maze death causes
//   Fun #2 + Fun #5: Deep shade vignette/desat, lamp refill chime (rate-limited)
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
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  try {
    await page.goto(`${srv.url}?capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });

    // =========================================================================
    // B1: Level menu during death beat does NOT unpause/run game behind menu
    // =========================================================================
    const b1Maze = await page.evaluate(() => {
      __game.enter(1); // First Light
      __game.frame(5, false);
      __game.die();
      __game.frame(6, false); // ~0.2 s into the death beat
      __game.levelMenu();     // open #levels while dead
      const t0 = __game.clockT, m0 = __game.meter;
      const p0 = [__game.P.pos.x, __game.P.pos.y, __game.P.pos.z];
      __game.keys.KeyW = true;
      __game.frame(75, false); // 2.5 s (longer than the old 1.1 s beat; menu keeps it frozen)
      __game.keys.KeyW = false;
      const during = {
        state: __game.state,
        menuOpen: __game.menuOpen,
        levelsVisible: !document.getElementById('levels').classList.contains('hidden'),
        clockDelta: Math.abs(__game.clockT - t0),
        meter: __game.meter,
        meterDelta: Math.abs(__game.meter - m0),
        dist: Math.hypot(__game.P.pos.x - p0[0], __game.P.pos.z - p0[2]),
      };
      // Closing menu while still dead must NOT turn dead into 'play'
      __game.levelMenu();
      const rightAfterClose = { state: __game.state, menuOpen: __game.menuOpen };
      // Now let death beat finish (v7.0.2: levels show the 'Foto went dark' panel, auto-rekindle at MAZE_DEATH_T = 3.5 s)
      __game.frame(120, false);
      const afterBeat = { state: __game.state, meter: __game.meter };

      // Also test calling respawn() while menu IS open -> must land in 'paused', then 'play' on close
      __game.die();
      __game.frame(3, false);
      __game.levelMenu();
      __game.respawn();
      const respawnWhileOpen = { state: __game.state, menuOpen: __game.menuOpen, meter: __game.meter };
      __game.levelMenu();
      const afterClosePaused = { state: __game.state, menuOpen: __game.menuOpen };
      return { during, rightAfterClose, afterBeat, respawnWhileOpen, afterClosePaused };
    });
    check(b1Maze.during.state !== 'play', `B1 maze: state is not 'play' while menu open during death (${b1Maze.during.state})`);
    check(b1Maze.during.menuOpen && b1Maze.during.levelsVisible, 'B1 maze: #levels is visible');
    check(b1Maze.during.dist < 0.05, `B1 maze: Foto did not travel with KeyW held (dist=${b1Maze.during.dist.toFixed(3)})`);
    check(b1Maze.during.clockDelta < 0.01 && b1Maze.during.meterDelta < 0.01, `B1 maze: clock & meter frozen behind menu (dt=${b1Maze.during.clockDelta}, dm=${b1Maze.during.meterDelta})`);
    check(b1Maze.rightAfterClose.state === 'dead', `B1 maze: closing menu leaves still-dead Foto dead (${b1Maze.rightAfterClose.state})`);
    check(b1Maze.afterBeat.state === 'play' && b1Maze.afterBeat.meter > 90, `B1 maze: death beat finishes normally after menu closes (state=${b1Maze.afterBeat.state}, meter=${b1Maze.afterBeat.meter.toFixed(1)})`);
    check(b1Maze.respawnWhileOpen.state === 'paused' && b1Maze.respawnWhileOpen.meter === 100, `B1 respawn-while-open: goes to 'paused' with meter=100 (state=${b1Maze.respawnWhileOpen.state})`);
    check(b1Maze.afterClosePaused.state === 'play', `B1 respawn-while-open: closing menu resumes 'play' (${b1Maze.afterClosePaused.state})`);

    // B1 in Vale too (7 s auto-respawn must not fire behind open menu)
    const b1Vale = await page.evaluate(() => {
      __game.enter(0);
      __game.die();
      __game.frame(5, false);
      __game.levelMenu();
      const t0 = __game.clockT;
      __game.frame(240, false); // 8 s
      const res = { state: __game.state, menuOpen: __game.menuOpen, clockDelta: Math.abs(__game.clockT - t0) };
      __game.levelMenu();
      return res;
    });
    check(b1Vale.state === 'dead' && b1Vale.menuOpen && b1Vale.clockDelta < 0.01, `B1 Vale: 7 s auto-respawn stays frozen behind menu (${JSON.stringify(b1Vale)})`);

    // =========================================================================
    // B2: Intro card freezes clock & drain (Drifting Isles + Sundial Temple)
    // =========================================================================
    const b2Isles = await page.evaluate(() => {
      __game.startGame(5); // Drifting Isles (shows intro card)
      const promptText = document.getElementById('lvlCardP')?.textContent || '';
      const t0 = __game.clockT;
      const before = { introHold: __game.introHold, cardVisible: __game.cardVisible, meter: __game.meter, state: __game.state };
      __game.frame(225, false); // 7.5 s with no input
      const after75 = {
        state: __game.state,
        meter: __game.meter,
        clockDelta: Math.abs(__game.clockT - t0),
        cardVisible: __game.cardVisible,
        introHold: __game.introHold,
      };
      return { promptText, before, after75, t0 };
    });
    check(b2Isles.promptText.toLowerCase().includes('press any key'), `B2 Isles: intro card has press-any-key prompt ("${b2Isles.promptText}")`);
    check(b2Isles.before.cardVisible && b2Isles.before.introHold, 'B2 Isles: cardVisible and introHold true on startGame(5)');
    check(b2Isles.after75.state !== 'dead', `B2 Isles: Foto alive after 7.5 s on intro card (state=${b2Isles.after75.state})`);
    check(b2Isles.after75.meter >= 99.9, `B2 Isles: meter stayed ~100 during intro card (${b2Isles.after75.meter})`);
    check(b2Isles.after75.clockDelta < 0.01, `B2 Isles: clockT frozen during intro card (delta=${b2Isles.after75.clockDelta})`);

    // Dismiss via real keydown (Space) — must hide card, NOT jump, and let clock advance
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    const b2AfterDismiss = await page.evaluate(() => {
      const tAfterKey = __game.clockT;
      const immediate = { cardVisible: __game.cardVisible, introHold: __game.introHold };
      __game.frame(5, false);
      const vy = __game.P.vel.y;
      const y = __game.P.pos.y;
      __game.frame(30, false);
      return { immediate, vy, y, clockAdv: __game.clockT - tAfterKey };
    });
    check(!b2AfterDismiss.immediate.cardVisible && !b2AfterDismiss.immediate.introHold, 'B2 Isles: Space keydown dismissed card and ended introHold');
    check(b2AfterDismiss.vy <= 0.05 && Math.abs(b2AfterDismiss.y - 20) < 0.25, `B2 Isles: first Space press did not jump (y=${b2AfterDismiss.y.toFixed(2)}, vy=${b2AfterDismiss.vy.toFixed(2)})`);
    check(b2AfterDismiss.clockAdv > 0.8, `B2 Isles: clock advances after card dismissed (dt=${b2AfterDismiss.clockAdv.toFixed(2)})`);

    // Also verify B2 on Sundial Temple (level 4, starts in deep shade)
    const b2Temple = await page.evaluate(() => {
      __game.startGame(4);
      const t0 = __game.clockT;
      __game.frame(225, false); // 7.5 s
      const res = { state: __game.state, meter: __game.meter, clockDelta: Math.abs(__game.clockT - t0), cardVisible: __game.cardVisible };
      __game.hideCard();
      __game.frame(30, false);
      res.clockAfterHide = __game.clockT - t0;
      return res;
    });
    check(b2Temple.state !== 'dead' && b2Temple.meter >= 99.9 && b2Temple.clockDelta < 0.01 && b2Temple.cardVisible, `B2 Temple: safe & frozen for 7.5 s (${JSON.stringify(b2Temple)})`);
    check(b2Temple.clockAfterHide > 0.8, `B2 Temple: clock advances after hideCard (${b2Temple.clockAfterHide.toFixed(2)})`);

    // =========================================================================
    // B9 + Fun #4: Elder Canopy forest floor gloom drain (2x open-shade rate; alive at 3 s, dies when meter reaches 0, then respawns)
    // =========================================================================
    const b9Res = await page.evaluate(() => {
      __game.enter(2); // Elder Canopy
      const shadeRate = __game.world.rules.shade;
      const expectedRate = 2 * shadeRate;
      const expectedDeathT = 100 / expectedRate;
      // Teleport to open forest floor (y = 0, away from trunks and ladders)
      __game.teleport(1008, 0, 18);
      __game.P.vel.set(0, 0, 0);
      let at3s = null, diedAt = null, diedInfo = null;
      const maxSteps = Math.ceil((expectedDeathT + 1.5) * 30);
      for (let i = 1; i <= maxSteps; i++) { // 30 fps
        __game.frame(1, false);
        const t = i / 30;
        if (i === 90) at3s = { state: __game.state, meter: __game.meter, floorGloomT: __game.floorGloomT };
        if (diedAt === null && __game.state === 'dead') {
          diedAt = t;
          diedInfo = {
            t: +t.toFixed(2),
            state: __game.state,
            y: __game.P.pos.y,
            cause: __game.deathCause,
            deaths: __game.deaths,
            hint: document.getElementById('hint').textContent,
            prompt: document.getElementById('prompt').textContent,
          };
        }
      }
      // Step ~4 s more if respawn hasn't completed yet (v7.0.2: MAZE_DEATH_T = 3.5 s, panel shown from 0.6 s)
      if (!(__game.state === 'play' && __game.P.pos.y > 6)) __game.frame(120, false);
      const afterRespawn = { state: __game.state, y: __game.P.pos.y, meter: __game.meter, deaths: __game.deaths, floorGloomT: __game.floorGloomT };
      return { shadeRate, expectedRate, expectedDeathT, at3s, diedAt, diedInfo, afterRespawn };
    });
    const expM3 = 100 - b9Res.expectedRate * 3;
    check(b9Res.at3s && b9Res.at3s.state === 'play' && Math.abs(b9Res.at3s.meter - expM3) <= 4 && b9Res.at3s.floorGloomT >= 2.9, `B9 Canopy: alive at 3 s on floor with ~2x shade drain (expected meter ~${expM3.toFixed(1)}, got ${JSON.stringify(b9Res.at3s)})`);
    check(b9Res.diedAt !== null && Math.abs(b9Res.diedAt - b9Res.expectedDeathT) <= 0.35, `B9 Canopy: dies when meter empties at ~${b9Res.expectedDeathT.toFixed(2)} s (diedAt=${b9Res.diedAt?.toFixed?.(2)})`);
    check(b9Res.diedInfo && b9Res.diedInfo.deaths >= 1 && (b9Res.diedInfo.cause === 'fell' || b9Res.diedInfo.cause === 'shade'), `B9 Canopy: floor gloom caused death (${JSON.stringify(b9Res.diedInfo)})`);
    check(b9Res.diedInfo && (b9Res.diedInfo.hint.toLowerCase().includes('gloom') || b9Res.diedInfo.prompt.toLowerCase().includes('gloom')), `Fun #4: maze shows death cause ("${b9Res.diedInfo?.hint}" / "${b9Res.diedInfo?.prompt}")`);
    check(b9Res.afterRespawn.state === 'play' && b9Res.afterRespawn.y > 6 && b9Res.afterRespawn.meter > 90 && b9Res.afterRespawn.floorGloomT === 0, `B9 Canopy: respawned back onto canopy platform soon after (y=${b9Res.afterRespawn.y.toFixed(2)}, meter=${b9Res.afterRespawn.meter.toFixed(1)})`);

    // =========================================================================
    // B3 + B8 + Fun #3: Prism Hollow door speed, ghost beam, beam sweep, sunlit goal HUD
    // =========================================================================
    const prismRes = await page.evaluate(() => {
      __game.enter(3); // Prism Hollow
      __game.setTime(0.5);
      // Stand at sun-eye -> ghost beams should appear and interact prompt should preview next heading
      const eye = __game.world.inter[0];
      __game.teleport(eye.pos.x + 1.1, eye.pos.y, eye.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      const ghostAtEye = {
        curVis: __game.world.ghostCur.some(m => m.visible),
        nextVis: __game.world.ghostNext.some(m => m.visible),
        prompt: document.getElementById('prompt').textContent,
      };
      // Turn sun-eye toward north (0) and prism toward east (1) -> door starts opening
      __game.world.sw[0] = 0;
      __game.world.sw[1] = 1;
      __game.frame(3, false); // mid-slide: mesh is up a little, collider still solid
      const doorMidOpen = { open: __game.world.doorOpen, a: __game.world.door.a, solid: __game.world.door.solid };
      __game.frame(40, false); // finished opening
      const doorAfterOpen = { open: __game.world.doorOpen, a: __game.world.door.a, solid: __game.world.door.solid };
      // Close: mid-slide a is between 0 and 1; collider matches the 0.7 threshold
      __game.world.sw[1] = 2;
      __game.frame(8, false);
      const doorMidClose = { open: __game.world.doorOpen, a: __game.world.door.a, solid: __game.world.door.solid };
      __game.frame(40, false);
      const doorAfterClose = { open: __game.world.doorOpen, a: __game.world.door.a, solid: __game.world.door.solid };
      // Solver path: apply() snaps the collider instantly from the live beam (no tick)
      __game.world.sw[0] = 0;
      __game.world.sw[1] = 1;
      __game.world.door.a = 0; // mesh still closed
      __game.world.def.apply(__game.world, __game.K, __game.clockT, true);
      const applyInstant = { open: __game.world.doorOpen, solid: __game.world.door.solid, a: __game.world.door.a };
      // B8: inside Heart Prism goal chamber & levelDone -> HUD must NOT read DEEP SHADE
      __game.teleport(__game.world.goal.x, 0, __game.world.goal.z - 2.6);
      __game.frame(3, false);
      const chamberStatus = document.getElementById('status').textContent;
      __game.levelDone();
      __game.frame(2, false);
      const wonStatus = document.getElementById('status').textContent;
      const wonHint = document.getElementById('hint').textContent;
      return { ghostAtEye, doorMidOpen, doorAfterOpen, doorMidClose, doorAfterClose, applyInstant, chamberStatus, wonStatus, wonHint };
    });
    check(prismRes.ghostAtEye.curVis && prismRes.ghostAtEye.nextVis, `Fun #3: ghost beams visible at sun-eye (cur=${prismRes.ghostAtEye.curVis}, next=${prismRes.ghostAtEye.nextVis})`);
    check(prismRes.ghostAtEye.prompt.includes('→'), `Fun #3: interact prompt previews next heading ("${prismRes.ghostAtEye.prompt}")`);
    check(prismRes.doorMidOpen.open && prismRes.doorMidOpen.a > 0.05 && prismRes.doorMidOpen.a < 0.7 && prismRes.doorMidOpen.solid, `B3: mid-open, collider follows mesh (a=${prismRes.doorMidOpen.a.toFixed(2)}, solid=${prismRes.doorMidOpen.solid})`);
    check(prismRes.doorAfterOpen.open && prismRes.doorAfterOpen.a >= 0.95 && !prismRes.doorAfterOpen.solid, `B3: fully open, collider off (a=${prismRes.doorAfterOpen.a.toFixed(2)}, solid=${prismRes.doorAfterOpen.solid})`);
    check(!prismRes.doorMidClose.open && prismRes.doorMidClose.a > 0.05 && prismRes.doorMidClose.a < 0.95 && (prismRes.doorMidClose.solid === (prismRes.doorMidClose.a < 0.7)), `B3: mid-close, collider tracks a (a=${prismRes.doorMidClose.a.toFixed(2)}, solid=${prismRes.doorMidClose.solid})`);
    check(!prismRes.doorAfterClose.open && prismRes.doorAfterClose.a <= 0.15 && prismRes.doorAfterClose.solid, `B3: fully closed, collider solid (a=${prismRes.doorAfterClose.a.toFixed(2)})`);
    check(prismRes.applyInstant.open && !prismRes.applyInstant.solid && prismRes.applyInstant.a === 0, `B3: def.apply() snaps collider instantly while mesh a stays 0 (open=${prismRes.applyInstant.open}, solid=${prismRes.applyInstant.solid}, a=${prismRes.applyInstant.a})`);
    check(!prismRes.chamberStatus.includes('SHADE') && !prismRes.wonStatus.includes('SHADE'), `B8: Heart Prism chamber/win HUD is sunlit ("${prismRes.chamberStatus}" / "${prismRes.wonStatus}")`);

    // =========================================================================
    // B4 + B5 + Fun #5 (refill chime): Vale Space death screen & early lamp E
    // =========================================================================
    const b4b5 = await page.evaluate(() => {
      __game.enter(0);
      const L = __game.W0lamps[1]; // Market Square
      __game.teleport(L.pos.x + 1.2, L.pos.y, L.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.setTime(0.3); // morning (before late afternoon)
      __game.meter = 50;
      __game.sfxLog.length = 0;
      __game.frame(20, false); // refilling at lamp
      const refillCount = __game.sfxLog.filter(c => c === 'refill').length;
      __game.rest();
      __game.frame(2, false);
      const earlyHint = document.getElementById('hint').textContent;
      // B4: die in Vale, wait for death screen, then press Space via real keydown
      __game.die();
      __game.frame(65, false); // > deadUiT (1.7 s)
      return { refillCount, earlyHint, deadState: __game.state };
    });
    check(b4b5.refillCount >= 1 && b4b5.refillCount <= 4, `Fun #5: sfx.refill fired rate-limited while refilling at lamp (count=${b4b5.refillCount})`);
    check(b4b5.earlyHint.includes('late afternoon'), `B5: Vale E at lamp in morning gives feedback ("${b4b5.earlyHint}")`);
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    const b4After = await page.evaluate(() => {
      __game.frame(3, false);
      return { state: __game.state, y: __game.P.pos.y, vy: __game.P.vel.y };
    });
    check(b4After.state === 'play' && b4After.y < 0.2 && b4After.vy <= 0.05, `B4: Vale Space on death screen respawns without jumping (y=${b4After.y.toFixed(2)}, vy=${b4After.vy.toFixed(2)})`);

    // =========================================================================
    // B6: Event line populated overnight away from lamps
    // =========================================================================
    const b6Res = await page.evaluate(() => {
      __game.enter(4); // Sundial Temple
      __game.setTime(1.08); // Night (past DAY)
      __game.frame(6, false);
      return {
        clock: document.getElementById('clock').textContent,
        evLine: document.getElementById('evLine').textContent,
      };
    });
    check(b6Res.clock.includes('Night') && b6Res.evLine.length > 5 && b6Res.evLine.toLowerCase().includes('next:'), `B6: event line populated overnight away from lamp (clock="${b6Res.clock}", evLine="${b6Res.evLine}")`);

    // =========================================================================
    // Fun #1: C-P4 sun-skip — non-lamp spot that stays sun to next window skips ahead & auto-stops 3 s before;
    // spot that darkens before next window refuses non-lamp skip and points to nearest lamp
    // =========================================================================
    const skipRes = await page.evaluate(() => {
      // (a) Temple Court of Hours at f=0.185 (louvres in full sun all the way to West gate at f=0.25, away from Hour-stone Lamp at z=25)
      __game.enter(4);
      __game.setTime(0.185);
      __game.teleport(3052.5, 0, 15.0);
      __game.P.vel.set(0, 0, 0);
      __game.frame(4, false);
      const found = __game.status === 'sun';
      const prompt = document.getElementById('prompt').textContent;
      const t0 = __game.clockT;
      const gap0 = __game.nextGoGap;
      __game.keys.KeyE = true;
      __game.press('rest');
      __game.input.restHeld = true;
      __game.frame(15, false); // ~0.5 s real ≈ 6 s game (stops 3 s before West gate at t=40)
      const during = {
        found, status: __game.status, prompt,
        waiting: __game.waiting, sunSkip: __game.sunSkip,
        advanced: __game.clockT - t0, gap0,
        ev: document.getElementById('evLine').textContent,
        promptDuring: document.getElementById('prompt').textContent,
      };
      // let it finish reaching 3 s before the window and confirm auto-stop
      __game.frame(15, false);
      const stopped = { waiting: __game.waiting, sunSkip: __game.sunSkip, gap: __game.nextGoGap };
      __game.keys.KeyE = false;
      __game.input.restHeld = false;

      // (b) First Light start at f=0.15 (falls into shade before west window opens -> refuses non-lamp skip, shows lamp arrow)
      // (v62 loads ?legacy; this is the maze First Light, not v7 L1. Skip marks on v7 L1 do not apply here.)
      __game.enter(1);
      __game.setTime(0.15);
      __game.frame(4, false);
      const blockedPrompt = document.getElementById('prompt').textContent;
      const arrowShown = !document.getElementById('lampArrowWrap').classList.contains('hidden');
      const arrowTransform = document.getElementById('lampArrow').style.transform;
      __game.keys.KeyE = true; __game.press('rest'); __game.input.restHeld = true;
      __game.frame(6, false);
      const blockedWaiting = __game.waiting;
      __game.keys.KeyE = false; __game.input.restHeld = false;
      return { during, stopped, blocked: { prompt: blockedPrompt, arrowShown, arrowTransform, waiting: blockedWaiting } };
    });
    check(skipRes.during.found && skipRes.during.status === 'sun', `Fun #1: found a sunlit spot that stays sun to window (found=${skipRes.during.found}, status=${skipRes.during.status})`);
    check(skipRes.during.waiting && skipRes.during.sunSkip && skipRes.during.advanced > 4.5, `Fun #1: hold E in safe sun fast-forwards time (waiting=${skipRes.during.waiting}, dClock=${skipRes.during.advanced.toFixed(2)}, prompt="${skipRes.during.promptDuring}")`);
    check(/hold E|skip/i.test(skipRes.during.prompt + ' ' + skipRes.during.promptDuring + ' ' + skipRes.during.ev), `Fun #1: on-screen prompt mentions the E-skip ("${skipRes.during.prompt}" / "${skipRes.during.promptDuring}" / "${skipRes.during.ev}")`);
    check(!skipRes.stopped.waiting && skipRes.stopped.gap <= 3.3, `Fun #1: auto-stops about 3 s before the window (waiting=${skipRes.stopped.waiting}, gap=${skipRes.stopped.gap.toFixed(2)})`);
    check(!skipRes.blocked.waiting && /rest at the lamp/i.test(skipRes.blocked.prompt) && skipRes.blocked.arrowShown && /rotate\(/.test(skipRes.blocked.arrowTransform), `Fun #1 (C-P4): spot darkening before window refuses non-lamp skip & shows lamp arrow (${JSON.stringify(skipRes.blocked)})`);

    // =========================================================================
    // Fun #2: Vignette ramps strongly in deep shade (low quality too)
    // =========================================================================
    const vigRes = await page.evaluate(() => {
      __game.enter(4); // Temple starts in shade or go to night
      __game.setTime(1.05);
      __game.frame(35, false);
      return {
        vigOpacity: parseFloat(document.getElementById('vignette').style.opacity || '0'),
        filter: document.getElementById('c').style.filter || '',
      };
    });
    check(vigRes.vigOpacity >= 0.55, `Fun #2: CSS vignette strong in deep shade (opacity=${vigRes.vigOpacity.toFixed(2)})`);
    check(vigRes.filter.includes('saturate'), `Fun #2: low-quality desaturation active ("${vigRes.filter}")`);

    // =========================================================================
    // B7: No HUD overlaps at 390x844 and 320x240
    // =========================================================================
    for (const [vw, vh] of [[390, 844], [320, 240]]) {
      await page.setViewportSize({ width: vw, height: vh });
      const hudCheck = await page.evaluate(() => {
        __game.enter(4);
        __game.setTime(1.08);
        __game.setHint('Test hint message on screen', 5);
        __game.frame(3, false);
        const ids = ['meterWrap', 'status', 'music', 'sunDial', 'hint', 'dist'];
        const rects = {};
        for (const id of ids) {
          const r = document.getElementById(id).getBoundingClientRect();
          if (r.width > 0 && r.height > 0) rects[id] = { l: r.left, r: r.right, t: r.top, b: r.bottom };
        }
        const overlaps = [];
        const keys = Object.keys(rects);
        for (let i = 0; i < keys.length; i++) {
          for (let j = i + 1; j < keys.length; j++) {
            const a = rects[keys[i]], b = rects[keys[j]];
            if (a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1) {
              overlaps.push(`${keys[i]} vs ${keys[j]}`);
            }
          }
        }
        return { overlaps, rects };
      });
      check(hudCheck.overlaps.length === 0, `B7: HUD non-overlapping at ${vw}x${vh} (overlaps: ${hudCheck.overlaps.join(', ') || 'none'})`);
    }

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
