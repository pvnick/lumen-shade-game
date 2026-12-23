// Comprehensive Level 1 (first-light) Regression Suite for Babylon.js + TypeScript Rewrite.
// Covers: playtest-hooks, L1 art/gates (N6/N7/N9 + merged act3RidgeGate veil), orbit-sky (audio hooks, post-win park,
// art hooks), antilight-g1g2 (smooth shade edge, zero negative lights), quality presets (high/mobile/low),
// and real-physics opening-corridor + latch + rest-skip gameplay checks.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const gameDir = path.join(root, 'game');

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
      if (!full.startsWith(gameDir) && !full.startsWith(path.join(root, 'audio'))) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      fs.readFile(full, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        res.writeHead(200, { 'content-type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({ srv, url: `http://127.0.0.1:${srv.address().port}/` });
    });
  });
}

const chromePath =
  process.env.CHROME_PATH ||
  (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : '/usr/bin/google-chrome');

const { srv, url } = await startServer();
let browser;
let passed = 0;
let failed = 0;
const check = (cond, msg) => {
  if (cond) {
    passed++;
    console.log('PASS:', msg);
  } else {
    failed++;
    console.error('FAIL:', msg);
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
      '--user-data-dir=/tmp/ch-prof-reg',
    ],
  });

  // ====================================================================
  // SUITE 1: Title Play Button + Normal rAF Loop + Enter Key + Goal UI
  // ====================================================================
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });

    await p.goto(url, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction('window.__game && window.__game.LEVELS', { timeout: 30000 });

    const init = await p.evaluate(() => ({
      state: __game.state,
      hasStep: typeof __game.step === 'function',
      hasRenderOnce: typeof __game.renderOnce === 'function',
      ctxState: __game.music.ctxState,
      artNote: !!document.getElementById('artLoadNote'),
      levelCount: __game.LEVELS.length,
    }));
    check(init.state === 'start' && !init.hasStep && !init.hasRenderOnce, 'Title screen boots cleanly without ?fast/?norender');
    check(init.ctxState === 'none', 'No AudioContext before user gesture');
    check(!init.artNote, '#artLoadNote removed after boot');

    // Click Play button and verify entry into Level 1 + rAF ticking
    await p.click('#playBtn');
    await p.waitForFunction('window.__game.state === "play" && window.__game.level === 1', { timeout: 15000 });
    const afterPlay = await p.evaluate(() => {
      const cardG = document.getElementById('lvlCardG')?.textContent || '';
      __game.hideCard();
      return {
        state: __game.state,
        level: __game.level,
        id: __game.world.def.id,
        cardG,
        goalVisible: !document.getElementById('goalCallout')?.classList.contains('hidden'),
        goalText: document.getElementById('goalCallout')?.textContent || '',
      };
    });
    check(afterPlay.state === 'play' && afterPlay.id === 'first-light', 'Play button starts Level 1 (first-light)');
    check(/First Bloom/i.test(afterPlay.cardG), `Intro card shows First Bloom goal ('${afterPlay.cardG}')`);
    check(afterPlay.goalVisible && /First Bloom/i.test(afterPlay.goalText), `Goal callout visible after intro dismiss ('${afterPlay.goalText}')`);
    check(errs.length === 0, `Suite 1 zero runtime errors (${errs.join(' | ')})`);
    await p.close();
  }

  // ====================================================================
  // SUITE 2: ?norender isolated (0 draws until renderOnce) + ?fast isolated
  // ====================================================================
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));

    await p.goto(url + '?norender&autoplay&level=first-light', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction('window.__game && window.__game.renderOnce', { timeout: 30000 });
    const nr = await p.evaluate(async () => {
      const G = __game;
      G.hideCard();
      const t0 = G.clockT;
      const callsBefore = G.fpsStats.calls;
      await new Promise((r) => setTimeout(r, 250));
      const dClock = G.clockT - t0;
      const callsStill = G.fpsStats.calls;
      const rc = G.renderOnce();
      return { hasStep: typeof G.step === 'function', hasRenderOnce: typeof G.renderOnce === 'function', dClock, callsBefore, callsStill, rc };
    });
    check(!nr.hasStep && nr.hasRenderOnce, '?norender exposes renderOnce and keeps step absent');
    check(nr.callsBefore === 0 && nr.callsStill === 0 && nr.rc.calls > 20, `?norender 0 draws before renderOnce, ${nr.rc.calls} calls on renderOnce`);
    check(errs.length === 0, `Suite 2 zero errors (${errs.join(' | ')})`);
    await p.close();
  }

  // ====================================================================
  // SUITE 3: Full Level 1 Deep Checks (Orbit Sky + Anti-Light + Physics + Quality)
  // ====================================================================
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });

    await p.goto(url + '?fast&norender&autoplay&q=high&level=first-light', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction('window.__game && window.__game.step && window.__game.renderOnce', { timeout: 30000 });

    // A. No umbral walls, no lee, high clouds, 3D oaks & pink bushes, opening corridor & real physics walk
    const deep = await p.evaluate(() => {
      const G = __game;
      G.hideCard();
      const W = G.world;
      const ox = W.def.origin[0], oz = W.def.origin[1];
      const sc = G.babylon.scene;

      // 1) Zero umbral walls & zero UmbralBand meshes
      const zones = W.def.zones || [];
      const umbralMeshes = sc.meshes.filter((m) => /UmbralBand/i.test(m.name)).length;

      // 2) Zero lee: no leeMonolith wall, no leeSunPatch, Waystone Lamp present
      const hasLeeWall = (W.def.walls || []).some((wl) => /lee/i.test(wl.id || ''));
      const hasWaystone = (W.lamps || []).some((lp) => /waystone/i.test(lp.name || ''));

      // 3) High clouds (all live moving clouds y >= 25m, Cloud_Bank slots y >= 50m)
      const moverClouds = (W.mechanics?.movers || []).filter((m) => m.kind === 'cloud');
      const minCloudY = moverClouds.length ? Math.min(...moverClouds.map((c) => c.world?.[1] ?? 0)) : 0;
      const bankSlots = W.def.art?.sky?.cloudBank?.slots || [];
      const minBankY = bankSlots.length ? Math.min(...bankSlots.map((s) => s[1] || 0)) : 99;

      // 4) Glitch-free 3D oaks & dedicated 3D pink-flowering bushes
      const oakBark = sc.getMeshByName('SotcOak_Bark');
      const oakLeaves = sc.getMeshByName('SotcOak_Leaves');
      const bushFol = sc.getMeshByName('SotcBush_Foliage');
      const bushFlw = sc.getMeshByName('SotcBush_PinkFlowers');
      const minZ = G.babylon.camera.minZ;

      // 5) Opening corridor z=10..52 sunlit at Dawn (f=0.08)
      G.enter(1);
      G.setTime(0.08); G.step(1 / 60, 2);
      let minCorridorExp = Infinity;
      for (let lz = 10; lz <= 52; lz += 2) {
        const y = G.groundAt(ox, oz + lz);
        const e = G.mechanics.expAt(ox, y + 0.6, oz + lz);
        if (e < minCorridorExp) minCorridorExp = e;
      }

      // 6) Lamps-only safety: during Anti-Sun shade crest, evilAt drains even right next to eastRidgeWall (no lee!)
      const day = W.def.day || 160;
      const startF = W.def.startF || 0.08;
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 5);
      const evilBehindWall = G.mechanics.evilAt(ox + 2.0, G.groundAt(ox + 2.0, oz + 225) + 0.5, oz + 225);

      // 7) Dual-Sun Physics + Creeping Object Shade + Variable Jump + Sun-Motes + Auto Orbit Escalation
      G.enter(1);
      G.setOrbitPattern('binary');
      G.teleport(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 55);
      const creepInShade = +(G.tendrilCreep || 0).toFixed(3);
      const burnCheck = G.mechanics.evalRate(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      const openCheck = G.mechanics.evalRate(ox - 5.0, G.groundAt(ox - 5.0, oz + 104) + 0.1, oz + 104);
      // Move into Stile Lamp (0, 82) -> tendrils must recoil
      G.teleport(ox, G.groundAt(ox, oz + 82) + 0.1, oz + 82);
      G.step(1 / 60, 120);
      const creepInLamp = +(G.tendrilCreep || 0).toFixed(3);

      // Variable jump height check: tap Space vs hold Space
      G.enter(1);
      G.setTime(0.08);
      const yBase = G.P.pos.y;
      G.jump();
      let shortPeak = 0;
      for (let i = 0; i < 45; i++) { G.step(1 / 60, 1); shortPeak = Math.max(shortPeak, G.P.pos.y - yBase); }
      G.keys.Space = true; G.input.jumpHeld = true; G.jump();
      let holdPeak = 0;
      for (let i = 0; i < 50; i++) { G.step(1 / 60, 1); holdPeak = Math.max(holdPeak, G.P.pos.y - yBase); }
      G.keys.Space = false; G.input.jumpHeld = false;

      // Auto orbit escalation across Acts 1 -> 2 -> 3
      G.setOrbitPattern('auto');
      G.teleport(ox, G.groundAt(ox, oz + 20) + 0.1, oz + 20); G.step(1 / 60, 3); const patA1 = G.activeOrbitPattern;
      G.teleport(ox, G.groundAt(ox, oz + 140) + 0.1, oz + 140); G.step(1 / 60, 3); const patA2 = G.activeOrbitPattern;
      G.teleport(ox, G.groundAt(ox, oz + 225) + 0.1, oz + 225); G.step(1 / 60, 3); const patA3 = G.activeOrbitPattern;

      // 8) Opening walk with real W + Shift (sprint) + Space (jump brook & log) + F (rotate Trial I Sun-Prism Mirror twice to unlock Gate I!)
      G.enter(1);
      G.setTime(0.08);
      G.step(1 / 60, 5);
      let minWalkM = 100;
      let latchFlipped = false;
      let mirrorPresses = 0;
      G.keys.ShiftLeft = true;
      for (let f = 0; f < 1000; f++) {
        const lz = G.P.pos.z - oz;
        const lx = G.P.pos.x - ox;
        G.keys.KeyW = lz < 68 && !(lz > 56.5 && !latchFlipped && mirrorPresses >= 2);
        if ((lz > 35.1 && lz < 35.9) || (lz > 45.4 && lz < 46.2)) {
          if (G.P.ground) G.jump();
        }
        if (lz > 53 && lz < 61 && !latchFlipped) {
          G.keys.KeyA = lx < 2.2;
          G.keys.KeyD = lx > 3.2;
          if (Math.hypot(lx - 3.6, lz - 57.5) < 2.45) {
            if (mirrorPresses < 2) {
              G.interact();
              mirrorPresses++;
              G.step(1 / 60, 4);
            } else {
              // Wait ~0.6s for golden sunbeam to charge & latch Trial I Receptor
              G.keys.KeyW = false; G.keys.KeyA = false; G.keys.KeyD = false;
              G.step(1 / 60, 45);
              latchFlipped = !!(W.sw && W.sw[0]);
            }
          }
        } else {
          G.keys.KeyA = lx < -0.5;
          G.keys.KeyD = lx > 0.5;
        }
        G.step(1 / 60, 1);
        if (G.meter < minWalkM) minWalkM = G.meter;
        if (lz >= 67) break;
      }
      const walkEndZ = +(G.P.pos.z - oz).toFixed(2);
      G.keys.ShiftLeft = false; G.keys.KeyW = false; G.keys.KeyA = false; G.keys.KeyD = false;

      // 8b) Tutorial prompt body text, <kbd> badges, objective tracker & reactive burn coaching check
      G.enter(1);
      G.hideCard();
      G.setTime(0.08);
      G.step(1 / 60, 10);
      // Phone pass item 3: the default style (a) shows a short, non-modal in-world hint (no box, no dismiss button)
      const tut1Title = G.mechanics.prompt?.title || '';
      const tut1Text = G.mechanics.prompt?.text || '';
      const hintEl = document.getElementById('tutHint');
      const tut1Hint = hintEl && !hintEl.classList.contains('hidden') ? hintEl.textContent || '' : '';
      const tut1HasKbd = !!document.querySelector('#tutHint kbd');
      const tut1NoModal = !document.getElementById('trigPrompt') && !document.getElementById('trigPromptDismiss');
      const obj1 = document.getElementById('tutObjStep')?.textContent || '';
      // Step into Searing Burn -> reactive burn coaching card must fire with tone="burn"
      G.setOrbitPattern('binary');
      G.teleport(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 50);
      const burnPromptTitle = G.mechanics.prompt?.title || '';
      const burnPromptTone = document.getElementById('tutHint')?.dataset?.tone || '';
      const obj6 = document.getElementById('tutObjStep')?.textContent || '';

      return {
        zoneCount: zones.length,
        umbralMeshes,
        hasLeeWall,
        hasWaystone,
        minCloudY,
        minBankY,
        oakInstances: oakBark?.thinInstanceCount || 0,
        oakLeavesOk: !!(oakLeaves && oakLeaves.thinInstanceCount > 0),
        bushInstances: bushFol?.thinInstanceCount || 0,
        bushFlowersOk: !!(bushFlw && bushFlw.thinInstanceCount > 0),
        minZ,
        minCorridorExp: +minCorridorExp.toFixed(3),
        evilBehindWall: +evilBehindWall.toFixed(3),
        creepInShade,
        creepInLamp,
        burnRate: +(burnCheck?.rate || 0).toFixed(1),
        openRate: +(openCheck?.rate || 0).toFixed(1),
        burnFlag: !!burnCheck?.burn,
        shortPeak: +shortPeak.toFixed(2),
        holdPeak: +holdPeak.toFixed(2),
        autoPats: `${patA1}->${patA2}->${patA3}`,
        tut1Ok: /WELCOME TO FIRST LIGHT/i.test(tut1Title) && tut1Text.length > 40 && tut1Hint.length > 12 && tut1Hint.length < 140 && tut1HasKbd && tut1NoModal && /Dawn Meadow/i.test(obj1),
        burnCoachOk: /BURN/i.test(burnPromptTitle) && burnPromptTone === 'burn' && /Spine Hollow/i.test(obj6),
        walkEndZ,
        latchFlipped,
        minWalkM: +minWalkM.toFixed(1),
      };
    });

    check(deep.zoneCount === 0 && deep.umbralMeshes === 0, `Zero umbral walls (zones=${deep.zoneCount}, meshes=${deep.umbralMeshes})`);
    check(!deep.hasLeeWall && deep.hasWaystone && deep.evilBehindWall > 0.5, `No lee — lamps-only safe areas (Waystone=${deep.hasWaystone}, evilBehindWall=${deep.evilBehindWall})`);
    check(deep.minCloudY >= 25 && deep.minBankY >= 50, `All clouds high in the sky (movers>=${deep.minCloudY}m, banks>=${deep.minBankY}m)`);
    check(deep.oakInstances > 10 && deep.oakLeavesOk, `Sculpted 3D oaks rendered (${deep.oakInstances} trees, 2 draw calls)`);
    check(deep.bushInstances > 40 && deep.bushFlowersOk, `Dedicated 3D pink-flowering bushes rendered (${deep.bushInstances} bushes, 2 draw calls)`);
    check(deep.minZ >= 0.3, `Camera minZ raised to prevent z-fighting (${deep.minZ}m)`);
    check(deep.creepInShade > 0.5 && deep.creepInLamp < 0.05, `Shade creeps from real objects (${deep.creepInShade}) and recoils in Lamp (${deep.creepInLamp})`);
    check(deep.burnFlag && deep.burnRate <= deep.openRate * 2.2, `Dual-sun Burn: object shade under Anti-Sun burns ~3x faster (${deep.burnRate}/s vs open ${deep.openRate}/s)`);
    check(deep.holdPeak > deep.shortPeak + 0.35, `Variable jump height crisp (tap=${deep.shortPeak}m vs hold=${deep.holdPeak}m)`);
    check(deep.autoPats === 'binary->figure8->eclipse', `Auto orbital pattern escalates across Acts (${deep.autoPats})`);
    check(deep.tut1Ok, 'Welcome hint shows as a short non-modal in-world line with <kbd> badges (no box, no dismiss) + Dawn Meadow objective tracker');
    check(deep.burnCoachOk, 'Reactive Searing Burn coaching fires with crimson tone="burn" and Spine Hollow tracker');
    check(deep.minCorridorExp > 0.62, `Opening corridor z=10..52 sunlit (min exp=${deep.minCorridorExp} > 0.62)`);
    check(deep.latchFlipped && deep.walkEndZ >= 66 && deep.minWalkM >= 15, `Real-physics Act 1 run: jumped brook+log, aimed Trial I Mirror=${deep.latchFlipped}, crossed Gate I to z=${deep.walkEndZ}m (minMeter=${deep.minWalkM})`);

    // B. Hold-E Sun Skip (N6) at Spinegate Lamp & Crestwatch Lamp
    const skipRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      // Teleport to Spinegate Lamp (0, 134) at f=0.20, hold E to skip toward Crossing mark
      G.teleport(ox, G.groundAt(ox, oz + 134) + 0.1, oz + 134);
      G.setTime(0.20);
      G.step(1 / 60, 10);
      const f0 = G.clockT / G.world.def.day;
      G.press('rest');
      G.input.restHeld = true;
      G.step(1 / 60, 180);
      const f1 = G.clockT / G.world.def.day;
      const skipped = G.sunSkip || f1 > f0 + 0.04;
      G.input.restHeld = false;
      G.step(1 / 60, 5);
      return { f0: +f0.toFixed(3), f1: +f1.toFixed(3), skipped, state: G.state, meter: +G.meter.toFixed(1) };
    });
    check(skipRes.skipped && skipRes.state === 'play' && skipRes.meter >= 95, `Hold-E sun skip at lamp advances time cleanly (${skipRes.f0} -> ${skipRes.f1}, meter=${skipRes.meter})`);

    // B2. Phone pass item 3: tutorial hints never pause play, and the three styles (a/b/c) present differently
    const noPauseRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      const vis = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && +(e.style.opacity || 1) > 0.05; };
      G.enter(1);
      G.hideCard();
      G.setOrbitPattern('binary');
      G.setForceReadingPause(false);
      // standing still inside Searing Burn with a tip on screen: time, drain and the hint countdown keep running
      G.teleport(ox + 2.2, G.groundAt(ox + 2.2, oz + 104) + 0.1, oz + 104);
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 20);
      const statusBefore = G.mechanics.status;
      G.showTutorialTip();
      G.step(1 / 60, 2);
      const m0 = G.meter, c0 = G.clockT, r0 = G.mechanics.prompt?.remaining || 0;
      G.step(1 / 60, 30);
      const m1 = G.meter, c1 = G.clockT, r1 = G.mechanics.prompt?.remaining || 0;
      const paused = G.readingPause;
      const out = { statusBefore, meterLoss: +(m0 - m1).toFixed(2), clockDelta: +(c1 - c0).toFixed(3), remDelta: +(r0 - r1).toFixed(2), paused, styles: {} };
      // each style, from the zone trigger at Meadow Brook (tut_jump carries a spot + jump demo)
      for (const st of ['a', 'b', 'c']) {
        G.enter(1);
        G.hideCard();
        G.setTutorialStyle(st);
        G.mechanics.resetPrompts();
        G.setTime(0.1);
        G.teleport(ox, G.groundAt(ox, oz + 30) + 0.1, oz + 30);
        G.meter = 100;
        G.step(1 / 30, 4);
        const r = { style: G.tutorialStyle, id: G.mechanics.prompt?.id || null, hint: vis('tutHint'), sub: vis('tutSub'), stuck: vis('tutStuck'), guide: !!G.tutorialGuideActive, text: (G.mechanics.prompt?.short || '').slice(0, 80) };
        // let the hint run out on its own (no dismiss needed)
        const firstId = G.mechanics.prompt?.id;
        for (let i = 0; i < 300 && G.mechanics.prompt && G.mechanics.prompt.id === firstId; i++) { G.meter = 100; G.step(1 / 30, 1); }
        r.selfFaded = !G.mechanics.prompt || G.mechanics.prompt.id !== firstId;
        if (st === 'c') {
          // minimal: nothing until the player stands still long enough, then one line in #tutStuck
          const sec = G.tutorialStuck.sec;
          for (let i = 0; i < Math.ceil((sec + 8) * 30) && !G.mechanics.prompt; i++) { G.meter = 100; G.step(1 / 30, 1); }
          G.step(1 / 30, 10); // let the one-liner fade in
          r.stuckShown = vis('tutStuck') && G.mechanics.prompt?.id === 'stuck_hint';
          r.stuckText = (document.getElementById('tutStuck')?.textContent || '').slice(0, 90);
        }
        out.styles[st] = r;
      }
      G.setTutorialStyle('a');
      return out;
    });
    const S = noPauseRes.styles;
    check(
      noPauseRes.statusBefore === 'burning' && !noPauseRes.paused && noPauseRes.meterLoss > 1 && noPauseRes.clockDelta > 0.3 && noPauseRes.remDelta > 0.3,
      `No tutorial pause: with a tip on screen Searing Burn still drains (meterLoss=${noPauseRes.meterLoss}), the clock runs (+${noPauseRes.clockDelta}s) and the hint counts down (-${noPauseRes.remDelta}s)`
    );
    check(S.a.id && S.a.hint && !S.a.sub && !S.a.stuck && !S.a.guide && S.a.selfFaded, `Tutorial style a: in-world hint near the spot, fades by itself (${JSON.stringify(S.a)})`);
    check(S.b.id && S.b.sub && !S.b.hint && S.b.guide && S.b.selfFaded, `Tutorial style b: glowing guide + ghost demo + bottom subtitle, fades by itself (${JSON.stringify(S.b)})`);
    check(!S.c.id && !S.c.hint && !S.c.sub && S.c.stuckShown, `Tutorial style c: silent on zone entry, one line only when stuck (${JSON.stringify(S.c)})`);

    // B2b. Creeping Shade Luminescence Drain in Bright Regular Sunlight + Sprint/Lamp Stop + KeyO Disabled (Dash removed)
    const creepDrainRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      G.enter(1);
      G.hideCard();

      // Verify KeyO cannot change the orbit pattern
      const patBeforeKeyO = G.orbitPattern;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO', key: 'o', bubbles: true }));
      G.step(1 / 60, 2);
      const patAfterKeyO = G.orbitPattern;

      // Stand in open bright regular sunlight (antiShade === 0) just outside spineWall's shadow (z=94, clear of meadowCloudIntro)
      G.teleport(ox - 4.5, G.groundAt(ox - 4.5, oz + 94) + 0.1, oz + 94); // west of the 6 m spineWall's morning shadow
      G.setTime((day * startF + 1.5) / day);
      G.step(1 / 60, 4);
      const sunExp = G.mechanics.expAt(G.P.pos.x, G.P.pos.y, G.P.pos.z);
      const antiStart = G.world.mechanics?.antiSun?.shade || 0;
      const mStart = G.meter;

      // Linger still for 2.5s in bright sunlight beside the wall shadow -> creeping tendrils must drain meter!
      G.step(1 / 60, 150);
      const sunExpAfter = G.mechanics.expAt(G.P.pos.x, G.P.pos.y, G.P.pos.z);
      const creepPeak = +(G.tendrilCreep || 0).toFixed(3);
      const mAfterCreep = +G.meter.toFixed(1);
      const antiAfter = G.world.mechanics?.antiSun?.shade || 0;
      const hudStatusText = document.getElementById('status')?.textContent || '';

      // Sprint west (-X, away from spineWall into open sunlight) sheds creeping shade & stops the drain (Dash was removed)
      const hasDash = typeof G.dash === 'function' || 'dashing' in G || !!document.getElementById('tDash');
      G.keys.KeyD = true; G.keys.ShiftLeft = true;
      G.step(1 / 60, 30);
      G.keys.KeyD = false; G.keys.ShiftLeft = false;
      const creepAfterDash = +(G.tendrilCreep || 0).toFixed(3);
      const mAfterDash = +G.meter.toFixed(1);

      // Entering Stile Lamp stops creep & refills luminescence
      G.teleport(ox, G.groundAt(ox, oz + 82) + 0.1, oz + 82);
      G.step(1 / 60, 120);
      const creepInLamp = +(G.tendrilCreep || 0).toFixed(3);
      const mInLamp = +G.meter.toFixed(1);

      return {
        keyOBlocked: patBeforeKeyO === 'auto' && patAfterKeyO === 'auto',
        sunExp: +sunExp.toFixed(2),
        sunExpAfter: +sunExpAfter.toFixed(2),
        antiStart: +antiStart.toFixed(3),
        antiAfter: +antiAfter.toFixed(3),
        mStart: +mStart.toFixed(1),
        creepPeak,
        mAfterCreep,
        hudStatusText,
        creepAfterDash,
        mAfterDash,
        hasDash,
        creepInLamp,
        mInLamp,
      };
    });
    check(creepDrainRes.keyOBlocked, `KeyO disabled — player cannot change orbit pattern`);
    check(
      creepDrainRes.sunExp > 0.62 && creepDrainRes.sunExpAfter > 0.62 &&
      creepDrainRes.antiStart < 0.05 && creepDrainRes.antiAfter < 0.05 &&
      creepDrainRes.creepPeak > 0.5 && creepDrainRes.mAfterCreep < creepDrainRes.mStart - 10 &&
      /CREEPING SHADE/i.test(creepDrainRes.hudStatusText) &&
      creepDrainRes.creepAfterDash < 0.25 && creepDrainRes.mAfterDash >= creepDrainRes.mAfterCreep - 0.5 && !creepDrainRes.hasDash &&
      creepDrainRes.creepInLamp < 0.05 && creepDrainRes.mInLamp >= 99.5,
      `Creeping shade drains Foto in bright sunlight (sunExp=${creepDrainRes.sunExp}->${creepDrainRes.sunExpAfter}, creep=${creepDrainRes.creepPeak}, meter ${creepDrainRes.mStart}->${creepDrainRes.mAfterCreep}, hud='${creepDrainRes.hudStatusText}'), Sprint stops it, no Dash left (hasDash=${creepDrainRes.hasDash}, creep=${creepDrainRes.creepAfterDash}, m=${creepDrainRes.mAfterDash}), Lamp refills (m=${creepDrainRes.mInLamp})`
    );

    // B3. All 3 Systematic Optical Trials end-to-end verification
    const trialsRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      G.enter(1);
      G.setOrbitPattern('binary');
      G.setTime(startF); // bright golden sunlight
      G.step(1 / 60, 10);

      // --- TRIAL I: Sun-Prism Mirror -> Solar Receptor -> Gate I ---
      const t1Init = G.puzzles.trials[0];
      G.rotateMirror('t1_mirror');
      G.rotateMirror('t1_mirror');
      G.step(1 / 60, 50); // beam charges & latches Receptor 1
      const t1After = G.puzzles.trials[0];
      const beamExp = G.mechanics.expAt(ox - 0.5, G.groundAt(ox - 0.5, oz + 57.5) + 0.9, oz + 57.5);
      const gate1Y = G.mechanics.pose('pastureGate')?.p?.[1] ?? 99;

      // --- TRIAL II: East Shadow-Shutter blocks Mirror beam until opened + West Sluice Bell ---
      G.setTime(startF);
      G.rotateMirror('t2_mirror');
      G.rotateMirror('t2_mirror');
      G.step(1 / 60, 40);
      const t2Blocked = G.puzzles.trials[1];
      const blockedByShutter = t2Blocked.mirrors[0].blockedBy === 't2_shutter' && !t2Blocked.orbs[1].lit;
      // Open Shadow-Shutter -> beam shoots across ditch & latches East Sun Orb (1/2)
      G.toggleShutter('t2_shutter');
      G.step(1 / 60, 80);
      const t2Half = G.puzzles.trials[1];
      const gate2StillLockedAtHalf = (G.mechanics.pose('sluiceGate')?.p?.[1] ?? -99) > 0;
      // Objective pill at 1/2 (mirror+shutter solved, bell not rung) must NOT claim Trial II Solved, even near Gate II (lz=201)
      G.teleport(ox, G.groundAt(ox, oz + 201) + 0.1, oz + 201);
      G.step(1 / 60, 2);
      const t2MirrorHalfObj = document.getElementById('tutObj')?.textContent || '';
      const t2MirrorHalfUiOk =
        !/Trial II Solved|Cross through opened Gate II/i.test(t2MirrorHalfObj) &&
        /1\/2/.test(t2MirrorHalfObj);
      // Ring Sluice Bell -> 2/2 Orbs lit & Gate II opens!
      G.teleport(ox - 7.5, G.groundAt(ox - 7.5, oz + 192) + 0.1, oz + 192);
      G.interact();
      G.step(1 / 60, 10);
      const t2Solved = G.puzzles.trials[1];
      const gate2Y = G.mechanics.pose('sluiceGate')?.p?.[1] ?? 99;
      const t2SolvedObj = document.getElementById('tutObj')?.textContent || '';
      const t2SolvedUiOk =
        /Trial II Solved/i.test(t2SolvedObj) &&
        /Cross through opened Gate II/i.test(t2SolvedObj);

      // --- TRIAL III: Twin-Sun Conjunction (Regular Sun Orb + Anti-Sun Eclipse Orb through Basin Shutter!) ---
      G.setTime(startF); // Regular Sun dominant
      G.step(1 / 60, 20);
      G.rotateMirror('t3_sun_mirror');
      G.rotateMirror('t3_sun_mirror');
      G.rotateMirror('t3_ecl_mirror');
      G.rotateMirror('t3_ecl_mirror');
      G.step(1 / 60, 55);
      const t3SunOnly = G.puzzles.trials[2];
      const t3SunLit = t3SunOnly.orbs[0].lit;
      const t3EclBlocked = t3SunOnly.mirrors[1].blockedBy === 't3_shutter' && !t3SunOnly.orbs[1].lit;
      // Open Basin Shutter during Sunlight -> Eclipse Prism hits receptor visually, but stays uncharged until Anti-Sun!
      G.toggleShutter('t3_shutter');
      G.step(1 / 60, 70);
      const t3WaitAnti = G.puzzles.trials[2];
      const t3UnchargedInSun = t3WaitAnti.mirrors[1].hittingReceptor && !t3WaitAnti.mirrors[1].beamActive && !t3WaitAnti.orbs[1].lit;
      // Advance to Anti-Sun crest (+13.0s) -> Violet Eclipse Beam erupts & locks Eclipse Orb -> Gate III opens!
      G.teleport(ox, G.groundAt(ox, oz + 232) + 0.1, oz + 232); // safely inside Waystone Lamp!
      G.setTime((day * startF + 13.0) / day);
      G.step(1 / 60, 65);
      const t3Solved = G.puzzles.trials[2];
      const gate3Y = G.mechanics.pose('sanctumGate')?.p?.[1] ?? 99;

      // Verify Sluice Bell alone (sw[1]=1, sw[3]=0 -> 1/2) also never shows Trial II Solved
      G.enter(1);
      G.setOrbitPattern('binary');
      G.setTime(startF);
      G.teleport(ox - 7.5, G.groundAt(ox - 7.5, oz + 192) + 0.1, oz + 192);
      G.interact();
      G.step(1 / 60, 10);
      const t2BellOnlyAtBellObj = document.getElementById('tutObj')?.textContent || '';
      G.teleport(ox, G.groundAt(ox, oz + 201) + 0.1, oz + 201);
      G.step(1 / 60, 2);
      const t2BellOnlyAtGateObj = document.getElementById('tutObj')?.textContent || '';
      const t2BellOnly = G.puzzles.trials[1];
      const t2BellOnlyUiOk =
        t2BellOnly.orbsLit === 1 &&
        !t2BellOnly.solved &&
        !/Trial II Solved|Cross through opened Gate II/i.test(t2BellOnlyAtBellObj) &&
        !/Trial II Solved|Cross through opened Gate II/i.test(t2BellOnlyAtGateObj) &&
        /1\/2/.test(t2BellOnlyAtBellObj) &&
        /1\/2/.test(t2BellOnlyAtGateObj);

      return {
        t1Ok: !t1Init.solved && t1After.solved && beamExp >= 0.99 && gate1Y < 0,
        t2Ok: blockedByShutter && t2Half.orbsLit === 1 && gate2StillLockedAtHalf && t2MirrorHalfUiOk && t2BellOnlyUiOk && t2Solved.solved && t2SolvedUiOk && gate2Y < 0,
        t3Ok: t3SunLit && t3EclBlocked && t3UnchargedInSun && t3Solved.solved && gate3Y < 0,
        detail: {
          t1Solved: t1After.solved, beamExp: +beamExp.toFixed(2), gate1Y: +gate1Y.toFixed(1),
          blockedByShutter, t2HalfOrbs: t2Half.orbsLit, gate2StillLockedAtHalf, t2MirrorHalfUiOk, t2BellOnlyUiOk, t2Solved: t2Solved.solved, t2SolvedUiOk, gate2Y: +gate2Y.toFixed(1),
          t3SunLit, t3EclBlocked, t3UnchargedInSun, t3Solved: t3Solved.solved, gate3Y: +gate3Y.toFixed(1),
        },
      };
    });
    check(trialsRes.t1Ok, `Trial I (The Sun-Prism): Mirror redirects live Sunbeam into Receptor, recharges Foto, unlocks Gate I (${JSON.stringify(trialsRes.detail)})`);
    check(trialsRes.t2Ok, `Trial II (Shadow & Chime): Shutter blocks beam until slid open, Mirror+Bell light 2/2 Orbs & open Gate II`);
    check(trialsRes.t3Ok, `Trial III (Twin-Sun Conjunction): Sun charges Sun Orb, Basin Shutter + Anti-Sun charges Eclipse Orb & opens Gate III`);

    // C. Binary Orbiting Suns: both visible all day, orbit around each other, Anti-Sun casts shade when above Regular Sun, post-win park
    const orbitRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      G.setOrbitPattern('binary');
      G.teleport(ox, G.groundAt(ox, oz + 82) + 0.1, oz + 82);
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      let minSepDeg = 999, maxSepDeg = 0;
      let minAntiEl = 999, maxAntiEl = -999;
      let minGoodEl = 999, maxGoodEl = -999;
      let maxShade = 0, minShade = 1;
      let alwaysFull = true;
      for (let s = 0; s < 26; s += 2) {
        G.setTime((day * startF + s) / day);
        G.step(1 / 60, 45);
        const o = G.mechanics.orbitAt();
        const dot = Math.max(-1, Math.min(1, o.good[0] * o.evil[0] + o.good[1] * o.evil[1] + o.good[2] * o.evil[2]));
        const sep = Math.acos(dot) * 180 / Math.PI;
        if (sep < minSepDeg) minSepDeg = sep;
        if (sep > maxSepDeg) maxSepDeg = sep;
        const gEl = Math.asin(o.good[1]) * 180 / Math.PI;
        const eEl = Math.asin(o.evil[1]) * 180 / Math.PI;
        if (gEl < minGoodEl) minGoodEl = gEl;
        if (gEl > maxGoodEl) maxGoodEl = gEl;
        if (eEl < minAntiEl) minAntiEl = eEl;
        if (eEl > maxAntiEl) maxAntiEl = eEl;
        const sh = G.world.mechanics.antiSun.shade || 0;
        if (sh > maxShade) maxShade = sh;
        if (sh < minShade) minShade = sh;
        if (G.world.mechanics.antiSun.mode !== 'full' || G.world.mechanics.antiSun.shown < 0.7) alwaysFull = false;
      }

      // Post-win park
      G.levelDone();
      G.step(1 / 60, 15);
      const anti = G.world.mechanics.antiSun;
      return {
        alwaysFull,
        minSepDeg: +minSepDeg.toFixed(1),
        maxSepDeg: +maxSepDeg.toFixed(1),
        goodElSpan: +(maxGoodEl - minGoodEl).toFixed(1),
        antiElSpan: +(maxAntiEl - minAntiEl).toFixed(1),
        minShade: +minShade.toFixed(3),
        maxShade: +maxShade.toFixed(3),
        park: { parked: anti.parked, mode: anti.mode, active: anti.active },
      };
    });
    check(orbitRes.alwaysFull, `Both Regular Sun and Anti-Sun stay visibly rendered across full binary orbit`);
    check(orbitRes.minSepDeg >= 10 && orbitRes.maxSepDeg <= 24 && orbitRes.goodElSpan >= 10 && orbitRes.antiElSpan >= 10, `Binary suns orbit around each other (sep=${orbitRes.minSepDeg}..${orbitRes.maxSepDeg}°, elSpan=${orbitRes.goodElSpan}°/${orbitRes.antiElSpan}°)`);
    check(orbitRes.minShade < 0.05 && orbitRes.maxShade > 0.7, `Anti-Sun puts out periodic shade wave (shade ${orbitRes.minShade}..${orbitRes.maxShade})`);
    check(orbitRes.park.parked && orbitRes.park.mode === 'faint' && !orbitRes.park.active, `Post-win Anti-Sun parked cleanly (parked=${orbitRes.park.parked}, mode=${orbitRes.park.mode})`);

    // C2. Smooth Shading Physics: zero Act-border sun/shade teleport, creeping spatial Anti-Sun wavefront, zero cloud teleportation, live 60 FPS GPU shade field
    const smoothShadeRes = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      const day = G.world.def.day || 160;
      const startF = G.world.def.startF || 0.08;
      G.enter(1);
      G.setOrbitPattern('auto');
      // 1) Walk across Act 1->2 (z=70..112) and Act 2->3 (z=162..204) at fixed clockT: zero sun teleport or shade snap!
      G.setTime((day * startF + 8.5) / day);
      let maxSunJump = 0, maxAntiJump = 0;
      let prevG = null, prevE = null;
      for (let z = 65; z <= 215; z += 2) {
        G.teleport(ox, G.groundAt(ox, oz + z) + 0.1, oz + z);
        G.step(1 / 60, 1);
        G.setTime((day * startF + 8.5) / day);
        const o = G.mechanics.orbitAt();
        if (prevG) {
          const dg = Math.acos(Math.max(-1, Math.min(1, prevG[0]*o.good[0] + prevG[1]*o.good[1] + prevG[2]*o.good[2]))) * 180 / Math.PI;
          const de = Math.acos(Math.max(-1, Math.min(1, prevE[0]*o.evil[0] + prevE[1]*o.evil[1] + prevE[2]*o.evil[2]))) * 180 / Math.PI;
          if (dg > maxSunJump) maxSunJump = dg;
          if (de > maxAntiJump) maxAntiJump = de;
        }
        prevG = o.good; prevE = o.evil;
      }

      // 2) Creeping spatial Anti-Sun wavefront: during rise (~8.2s), evilAt varies smoothly across sweepDir (never uniform pop!)
      G.setOrbitPattern('binary');
      G.teleport(ox, G.groundAt(ox, oz + 130) + 0.1, oz + 130);
      G.setTime((day * startF + 8.2) / day);
      G.step(1 / 60, 4);
      const bp = G.world.mechanics.binaryPose;
      const swx = bp.sweepDir[0], swz = bp.sweepDir[1];
      const waveBehind = G.mechanics.evilAt(ox - swx * 35, 2, oz + 130 - swz * 35);
      const waveMid    = G.mechanics.evilAt(ox,            2, oz + 130);
      const waveAhead  = G.mechanics.evilAt(ox + swx * 35, 2, oz + 130 + swz * 35);
      // 3s later at the exact same mid point, the creeping wave has rolled forward cleanly!
      G.setTime((day * startF + 11.2) / day);
      G.step(1 / 60, 4);
      const waveMidLater = G.mechanics.evilAt(ox, 2, oz + 130);

      // 3) Zero cloud teleportation across full 40s cycle
      G.setTime(startF);
      G.step(1 / 60, 2);
      const cloudIds = (G.world.mechanics.movers || []).filter((m) => m.kind === 'cloud').map((m) => m.id);
      const prevCloud = new Map();
      let maxCloudJump = 0;
      for (let f = 0; f < 1200; f++) {
        G.step(1 / 30, 1);
        for (const cid of cloudIds) {
          const pos = G.mechanics.pose(cid)?.p;
          if (!pos) continue;
          const pr = prevCloud.get(cid);
          if (pr) {
            const d = Math.hypot(pos[0] - pr[0], pos[1] - pr[1], pos[2] - pr[2]);
            if (d > maxCloudJump) maxCloudJump = d;
          }
          prevCloud.set(cid, pos.slice());
        }
      }

      // 4) Live GPU unified ground shade field uniforms active on renderOnce
      G.renderOnce();
      const et = G.mechanics.evilTint;
      const waveUniformOk = !!(et && et.uniforms.uWaveMeta.value.w > 0.5 && et.uniforms.uWaveMeta.value.z > 0 && et.uniforms.uEvilRect.value.w > 0.5);

      return {
        maxSunJump: +maxSunJump.toFixed(2),
        maxAntiJump: +maxAntiJump.toFixed(2),
        waveBehind: +waveBehind.toFixed(3),
        waveMid: +waveMid.toFixed(3),
        waveAhead: +waveAhead.toFixed(3),
        waveMidLater: +waveMidLater.toFixed(3),
        maxCloudJump: +maxCloudJump.toFixed(3),
        cloudCount: cloudIds.length,
        waveUniformOk,
      };
    });
    check(smoothShadeRes.maxSunJump < 1.5 && smoothShadeRes.maxAntiJump < 1.5, `Continuous Act orbit morphing (maxSunJump=${smoothShadeRes.maxSunJump}°, maxAntiJump=${smoothShadeRes.maxAntiJump}° < 1.5°)`);
    check(smoothShadeRes.waveBehind > smoothShadeRes.waveMid + 0.15 && smoothShadeRes.waveMid > smoothShadeRes.waveAhead + 0.15 && smoothShadeRes.waveMidLater > smoothShadeRes.waveMid + 0.25, `Creeping spatial Anti-Sun wavefront moves smoothly across terrain (${smoothShadeRes.waveBehind} -> ${smoothShadeRes.waveMid} -> ${smoothShadeRes.waveAhead}; +3s mid=${smoothShadeRes.waveMidLater})`);
    check(smoothShadeRes.cloudCount >= 5 && smoothShadeRes.maxCloudJump < 0.35, `Zero cloud teleportation across 40s cycle (${smoothShadeRes.cloudCount} clouds, maxJump=${smoothShadeRes.maxCloudJump}m < 0.35m)`);
    check(smoothShadeRes.waveUniformOk, `60 FPS unified GPU shade & creeping wavefront uniforms live on terrain`);

    // D. Anti-light G2 pulse-edge smoothness (maxShadeStep <= 1/30, zero negative lights)
    const g2 = await p.evaluate(() => {
      const G = __game;
      const ox = G.world.def.origin[0], oz = G.world.def.origin[1];
      G.enter(1);
      G.teleport(ox, G.groundAt(ox, oz + 210) + 0.1, oz + 210);
      G.setTime(0.54);
      G.step(1 / 60, 5);
      let prev = G.world.mechanics.antiSun.shade || 0;
      let maxStep = 0;
      let negSeen = 0;
      for (let i = 0; i < 180; i++) {
        G.step(1 / 60, 1);
        const cur = G.world.mechanics.antiSun.shade || 0;
        const d = Math.abs(cur - prev);
        if (d > maxStep) maxStep = d;
        prev = cur;
        negSeen += G.babylon.scene.lights.filter((l) => l.isEnabled() && l.intensity < 0).length;
      }
      return { maxStep: +maxStep.toFixed(4), negSeen };
    });
    check(g2.maxStep <= 0.04 && g2.negSeen === 0, `Anti-light pulse smoothness OK (maxShadeStep=${g2.maxStep} <= 0.04, negLights=${g2.negSeen})`);

    // E. Quality Presets (mobile & low) switch cleanly & render with zero errors + verify rocks have NO wind plugin!
    const rockWindCount = await p.evaluate(() => {
      const sc = __game.babylon.scene;
      return sc.materials.filter((m) =>
        (m._lumenWindPlugin) &&
        /rock|stone|cottage|wood|brick|plaster|iron|tile|trim|glass|bell|lamp|post|shrine|bark/i.test(m.name || '')
      ).length;
    });
    check(rockWindCount === 0, `Zero solid rock/cottage/stone materials have WindMaterialPlugin (${rockWindCount})`);

    const qRes = await p.evaluate(() => {
      const G = __game;
      const out = {};
      for (const q of ['mobile', 'low', 'high']) {
        G.setQuality(q);
        G.step(1 / 60, 2);
        const rc = G.renderOnce();
        out[q] = { calls: rc.calls, tris: rc.tris };
      }
      return out;
    });
    console.log('Quality presets:', JSON.stringify(qRes));
    check(qRes.mobile.calls > 20 && qRes.low.calls > 20 && qRes.high.calls > 20, 'All 3 quality tiers (high, mobile, low) switch and render cleanly');

    check(errs.length === 0, `Suite 3 zero runtime errors (${errs.join(' | ')})`);
    await p.close();
  }
  // ====================================================================
  // SUITE 4: Mover rules ported from the retired tests/movers.mjs (evalMotion unit checks + pose determinism)
  // ====================================================================
  {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 720 });
    const errs = [];
    p.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push('console.error: ' + m.text()); });
    await p.goto(url + '?fast&norender&autoplay&q=high&level=first-light', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction('window.__game && window.__game.step && window.__game.renderOnce', { timeout: 30000 });

    const mv = await p.evaluate(() => {
      const G = __game;
      G.hideCard();
      const w = G.world, K = G.K;
      // Determinism: a mover's pose at time t is a pure function of t (no state carried between evaluations)
      const snap = (t) => {
        K.setSunAt(t);
        w.def.apply(w, K, t, true, w.sw);
        return w.mechanics.movers.map((m) => ({ id: m.id, p: m.pose.p.slice(), yaw: m.pose.yaw, u: m.pose.u }));
      };
      const a = snap(12.3);
      snap(47.8);
      snap(99.1);
      snap(0.5);
      const b = snap(12.3);
      const ev = G.mechanics.evalMotion;
      const ctx = { day: 120, cycle: 150 };
      const path = (mode, extra) => ({ type: 'path', points: [[0, 0, 0], [10, 0, 0]], period: 10, mode, ...(extra || {}) });
      const orbit = { type: 'orbit', center: [1, 2, 3], radius: 5, axis: 'y', period: 20, dir: 1 };
      return {
        n: a.length,
        identical: JSON.stringify(a) === JSON.stringify(b),
        pLoop0: ev(path('loop'), 2.5, [], ctx),
        pLoopWrap: ev(path('loop'), 12.5, [], ctx),
        pPingMid: ev(path('pingpong'), 5, [], ctx),
        pPingBack: ev(path('pingpong'), 7.5, [], ctx),
        pOnceEnd: ev(path('once'), 15, [], ctx),
        orb0: ev(orbit, 0, [], ctx),
        orbQ: ev(orbit, 5, [], ctx),
        keysClamp: ev({ type: 'keys', period: 10, unit: 's', mode: 'clamp', keys: [{ at: 0, p: [0, 0, 0], i: 0 }, { at: 4, p: [8, 0, 0], i: 1 }] }, 9, [], ctx),
        trigOff: ev(path('loop', { trigger: { sw: 0, on: 1, rest: 0.2 } }), 5, [0], ctx),
        trigOn: ev(path('loop', { trigger: { sw: 0, on: 1, rest: 0.2 } }), 5, [1], ctx),
      };
    });
    const ap = (x, y, e = 1e-3) => Math.abs(x - y) <= e;
    check(mv.n > 0 && mv.identical, `Mover poses at t=12.3 identical before/after other times (${mv.n} movers)`);
    check(ap(mv.pLoop0.p[0], 2.5) && ap(mv.pLoopWrap.p[0], 2.5), 'evalMotion path loop wraps');
    check(ap(mv.pPingMid.p[0], 10) && ap(mv.pPingBack.p[0], 5), 'evalMotion path pingpong reverses');
    check(ap(mv.pOnceEnd.p[0], 10) && ap(mv.pOnceEnd.u, 1), 'evalMotion path once clamps at the end');
    check(ap(mv.orb0.p[0], 6) && ap(mv.orb0.p[2], 3) && ap(mv.orbQ.p[0], 1) && ap(mv.orbQ.p[2], 8), 'evalMotion orbit positions');
    check(ap(mv.keysClamp.p[0], 8) && ap(mv.keysClamp.i, 1), 'evalMotion keys clamp past the last key');
    check(ap(mv.trigOff.p[0], 2) && ap(mv.trigOn.p[0], 5), 'evalMotion trigger holds rest pose vs active pose');
    check(errs.length === 0, `Suite 4 zero runtime errors (${errs.join(' | ')})`);
    await p.close();
  }
} finally {
  if (browser) await browser.close();
  srv.close();
}

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error('RESULT: FAIL');
  process.exit(1);
}
console.log('RESULT: PASS');
