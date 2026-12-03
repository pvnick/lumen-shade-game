#!/usr/bin/env node
// Audio Batch 1 integration verification:
//   - Serves game/ locally on an ephemeral port (or uses an optional URL arg).
//   - Launches headless Chrome via playwright-core with autoplay enabled.
//   - Verifies HTTP 200 + Web Audio decodeAudioData for all 20 Batch 1 files and 3 shipped music loops.
//   - Drives a live gameplay session covering footsteps (multiple surfaces), jump/double-jump/land,
//     lamp-rest, lever vs crystal-turn, beam-hit, level-solved (chime), die, warn, world ambience crossfade, and mute.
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
      // Allow symlinks inside game/audio/ (e.g. ambience -> ../../audio/ambience) while blocking path traversal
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

const AMBIENCE_WORLDS = ['vale', 'first-light', 'elder-canopy', 'prism-hollow', 'sundial-temple', 'drifting-isles'];
const SFX_FILES = [
  'footstep-grass.mp3', 'footstep-stone.mp3', 'footstep-wood.mp3', 'footstep-crystal.mp3', 'footstep-cloud.mp3',
  'jump.mp3', 'land.mp3', 'lever.mp3', 'bell.mp3', 'crystal-turn.mp3', 'beam-hit.mp3', 'lamp-rest.mp3',
  'warn.mp3', 'death.mp3', 'level-solved.mp3',
  'rekindle.mp3', 'open.mp3', 'creep.mp3', 'tick.mp3',
];
const MUSIC_FILES = ['day.mp3', 'night.mp3', 'shade.mp3'];

let failCount = 0;
function check(cond, msg) {
  if (!cond) {
    failCount++;
    console.error('FAIL:', msg);
  } else {
    console.log('PASS:', msg);
  }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const argUrl = process.argv[2];
  let srv = null;
  let baseUrl = argUrl;
  if (!baseUrl) {
    srv = await startServer(GAME_DIR);
    baseUrl = srv.url;
  }
  console.log('Serving/testing URL:', baseUrl);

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
  const consoleWarnings = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error') consoleErrors.push(m.text());
    else if (m.type() === 'warning') consoleWarnings.push(m.text());
  });

  try {
    const sep = baseUrl.includes('?') ? '&' : '?';
    await page.goto(`${baseUrl}${sep}capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });

    // Start music explicitly (capture mode skips music.start inside startGame)
    await page.evaluate(() => __game.music.start());
    await page.waitForFunction(() => window.__game.music.ready, { timeout: 60000 });
    await page.waitForFunction(() => window.__game.sfx.loaded.length === 20, null, { timeout: 60000 });

    const ctxState = await page.evaluate(() => __game.music.ctxState);
    check(ctxState === 'running', `AudioContext running (${ctxState})`);

    // 1) Fetch HTTP 200 + decodeAudioData for every Batch 1 file + shipped music
    const allPaths = [
      ...MUSIC_FILES.map(f => `audio/${f}`),
      ...AMBIENCE_WORLDS.map(w => `audio/ambience/${w}.mp3`),
      ...SFX_FILES.map(f => `audio/sfx/${f}`),
    ];
    const fetchResults = await page.evaluate(async paths => {
      const ctx = __game.music.ctx;
      const out = [];
      for (const p of paths) {
        try {
          const r = await fetch(p);
          const buf = await r.arrayBuffer();
          const decoded = await new Promise((res, rej) => ctx.decodeAudioData(buf.slice(0), res, rej));
          out.push({ path: p, status: r.status, bytes: buf.byteLength, duration: +decoded.duration.toFixed(2), channels: decoded.numberOfChannels });
        } catch (e) {
          out.push({ path: p, error: e.message });
        }
      }
      return out;
    }, allPaths);

    const badFiles = fetchResults.filter(r => r.error || r.status !== 200 || !(r.duration > 0));
    check(badFiles.length === 0, `All ${allPaths.length} audio files fetched (HTTP 200) and decoded cleanly (${badFiles.length} failed)`);
    if (badFiles.length) console.error('Bad files:', badFiles);

    const sfxLoaded = await page.evaluate(() => __game.sfx.loaded);
    check(sfxLoaded.length === 20 && sfxLoaded.includes('bell') && sfxLoaded.includes('latch'), `Game sfx loader decoded all 20 samples including bell and latch (${sfxLoaded.join(', ')})`);

    // 2) Live gameplay session across worlds
    // Start in Vale (world 0): verify grass footsteps, jump + double jump + land, lamp-rest
    await page.evaluate(() => { __game.enter(0); __game.sfxLog.length = 0; });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('vale'), { timeout: 20000 });
    const valeSurf = await page.evaluate(() => __game.surface);
    check(valeSurf === 'grass', `Vale floor surface is grass (${valeSurf})`);

    // Walk in Vale -> footstep-grass
    await page.evaluate(() => {
      __game.keys.KeyW = true;
      __game.frame(35, false);
      __game.keys.KeyW = false;
      __game.frame(10, false);
    });
    // Jump + double jump + land in Vale
    await page.evaluate(() => {
      __game.jump();
      __game.frame(8, false);
      __game.jump();
      __game.frame(50, false);
    });
    // Rest by lamp in Vale (evening time so canRest is true)
    const restRes = await page.evaluate(() => {
      const L = __game.W0lamps[0];
      __game.teleport(L.pos.x + 1.2, L.pos.y, L.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.setTime(0.75);
      __game.frame(2, false);
      __game.rest();
      __game.frame(3, false);
      return { resting: __game.resting, log: [...__game.sfxLog] };
    });
    check(restRes.resting, 'Vale lamp rest started via real rest hook');
    check(restRes.log.includes('footstep-grass'), 'Vale walk fired footstep-grass');
    check(restRes.log.filter(c => c === 'jump').length >= 2, 'Jump and double-jump fired jump cue');
    check(restRes.log.includes('land'), 'Landing fired land cue');
    check(restRes.log.includes('lamp-rest'), 'Resting at lamp fired lamp-rest cue');

    // Wait for Vale ambience equal-power fade-in to rise near target gain (0.35)
    await page.waitForFunction(() => (window.__game.music.ambience.gains.vale || 0) > 0.25, { timeout: 15000 });
    const valeAmb = await page.evaluate(() => ({ amb: __game.music.ambience, levels: __game.music.levels }));
    console.log('Vale ambience state:', JSON.stringify(valeAmb));
    check(valeAmb.amb.world === 'vale' && valeAmb.amb.gains.vale > 0.25, `Vale ambience active near target 0.35 (gain=${valeAmb.amb.gains.vale})`);

    // 3) Elder Canopy (world 2): wood platform surface + grass floor surface + real lever hook + ambience crossfade
    await page.evaluate(() => { __game.enter(2); });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('elder-canopy'), { timeout: 20000 });
    // Wait until elder-canopy rises near target (0.38) and vale finishes fading out
    await page.waitForFunction(() => {
      const g = window.__game.music.ambience.gains;
      return (g['elder-canopy'] || 0) > 0.28 && (g.vale || 0) < 0.05;
    }, { timeout: 15000 });
    const canopyAmb = await page.evaluate(() => ({ amb: __game.music.ambience, levels: __game.music.levels }));
    console.log('Elder Canopy ambience state (after crossfade):', JSON.stringify(canopyAmb));
    check(
      canopyAmb.amb.world === 'elder-canopy' && canopyAmb.amb.gains['elder-canopy'] > 0.28 && (canopyAmb.amb.gains.vale || 0) < 0.05,
      `Ambience crossfaded vale -> elder-canopy (elder-canopy=${canopyAmb.amb.gains['elder-canopy']}, vale=${canopyAmb.amb.gains.vale || 0})`
    );

    const canopyRes = await page.evaluate(() => {
      const startSurf = __game.surface;
      // Walk on canopy platform -> footstep-wood
      __game.keys.KeyW = true;
      __game.frame(35, false);
      __game.keys.KeyW = false;
      __game.frame(5, false);
      // Check forest floor surface heuristic (y <= 2 -> grass)
      __game.teleport(__game.P.pos.x, 0.1, __game.P.pos.z);
      const floorSurf = __game.surface;
      // Real lever hook: teleport to root-bell lever and interact
      const lv = __game.world.inter[0];
      __game.teleport(lv.pos.x, lv.pos.y, lv.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      __game.interact();
      __game.frame(2, false);
      return { startSurf, floorSurf, sw: [...__game.world.sw], log: [...__game.sfxLog] };
    });
    check(canopyRes.startSurf === 'wood', `Elder Canopy platform surface is wood (${canopyRes.startSurf})`);
    check(canopyRes.floorSurf === 'grass', `Elder Canopy forest floor surface is grass (${canopyRes.floorSurf})`);
    check(canopyRes.log.includes('footstep-wood'), 'Elder Canopy walk fired footstep-wood');
    check(canopyRes.log.includes('lever'), 'Elder Canopy root-bell interact fired lever cue');

    // 4) Prism Hollow (world 3): moss at the entry hall, crystal on the inner tiled floor + crystal-turn + beam-hit + chime
    await page.evaluate(() => { __game.enter(3); });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('prism-hollow'), { timeout: 20000 });
    const prismRes = await page.evaluate(() => {
      const entrySurf = __game.surface;
      // Inner crystal-tiled floor (grid z >= 3), then walk -> footstep-crystal
      __game.teleport(2027.5, 0, 17.5);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      const surf = __game.surface;
      __game.keys.KeyW = true;
      __game.frame(30, false);
      __game.keys.KeyW = false;
      // Real crystal-turn via sun-eye interact
      const eye = __game.world.inter[0];
      __game.teleport(eye.pos.x, eye.pos.y, eye.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      __game.interact();
      __game.frame(2, false);
      // Trigger real beam-hit: find sunlit clock time and valid crystal orientations that light lockLit
      __game.setTime(0.5);
      let hitLock = false;
      for (let d0 = 0; d0 < 4 && !hitLock; d0++) {
        for (let d1 = 0; d1 < 4 && !hitLock; d1++) {
          __game.world.sw[0] = d0;
          __game.world.sw[1] = d1;
          __game.frame(1, false);
          if (__game.world.lockLit) hitLock = true;
        }
      }
      // Level solved -> chime (level-solved.mp3)
      __game.levelDone();
      return { entrySurf, surf, hitLock, log: [...__game.sfxLog] };
    });
    check(prismRes.entrySurf === 'moss' || prismRes.entrySurf === 'stone', `Prism Hollow entry hall is moss/stone (${prismRes.entrySurf})`);
    check(prismRes.surf === 'crystal', `Prism Hollow inner floor is crystal (${prismRes.surf})`);
    check(prismRes.log.includes('footstep-crystal'), 'Prism Hollow walk fired footstep-crystal');
    check(prismRes.log.includes('crystal-turn'), 'Prism Hollow sun-eye interact fired crystal-turn cue');
    check(prismRes.hitLock && prismRes.log.includes('beam-hit'), 'Prism Hollow lockLit fired beam-hit cue');
    check(prismRes.log.includes('chime'), 'levelDone() fired chime (level-solved) cue');

    // 5) Sundial Temple (world 4): stone surface + dawn lever
    await page.evaluate(() => { __game.enter(4); });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('sundial-temple'), { timeout: 20000 });
    const templeRes = await page.evaluate(() => {
      const surf = __game.surface;
      __game.keys.KeyW = true;
      __game.frame(30, false);
      __game.keys.KeyW = false;
      const lv = __game.world.inter[0];
      __game.teleport(lv.pos.x, lv.pos.y, lv.pos.z);
      __game.P.vel.set(0, 0, 0);
      __game.frame(2, false);
      __game.interact();
      __game.frame(2, false);
      return { surf, log: [...__game.sfxLog] };
    });
    check(templeRes.surf === 'stone', `Sundial Temple surface is stone (${templeRes.surf})`);
    check(templeRes.log.includes('footstep-stone'), 'Sundial Temple walk fired footstep-stone');

    // 6) Drifting Isles (world 5): grass island tops + footstep-grass + die + respawn (rekindle)
    await page.evaluate(() => { __game.enter(5); });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('drifting-isles'), { timeout: 20000 });
    const islesRes = await page.evaluate(() => {
      const surf = __game.surface;
      __game.keys.KeyW = true;
      __game.frame(30, false);
      __game.keys.KeyW = false;
      __game.die();
      __game.respawn();
      return { surf, log: [...__game.sfxLog] };
    });
    check(islesRes.surf === 'grass', `Drifting Isles walkable island surface is grass (${islesRes.surf})`);
    check(islesRes.log.includes('footstep-grass'), 'Drifting Isles walk fired footstep-grass');
    check(islesRes.log.includes('die'), 'die() fired die (death.mp3) cue');
    check(islesRes.log.includes('rekindle'), 'respawn() fired rekindle (rekindle.mp3) cue');

    // 7) First Light (world 1): stone cobble/flagstone surface + ambience load (so all 6 worlds loaded via game's own ambience loader)
    await page.evaluate(() => { __game.enter(1); });
    await page.waitForFunction(() => window.__game.music.ambience.loaded.includes('first-light'), { timeout: 20000 });
    const firstLightState = await page.evaluate(() => ({ surf: __game.surface, amb: __game.music.ambience }));
    check(firstLightState.surf === 'stone', `First Light surface is stone (${firstLightState.surf})`);
    check(firstLightState.amb.loaded.length === 6, `All 6 world ambience loops loaded by game (${firstLightState.amb.loaded.join(', ')})`);

    // 8) Mute test: muting music drops master to ~0 (muting ambience too), while sfx bus remains 0.9 and cues still log/play
    const beforeMute = await page.evaluate(() => ({ muted: __game.music.muted, master: __game.music.levels.master, sfxBus: __game.sfx.busGain }));
    await page.evaluate(() => { __game.music.toggleMute(); });
    await sleep(400);
    const duringMute = await page.evaluate(() => {
      __game.sfx('warn');
      return { muted: __game.music.muted, master: __game.music.levels.master, sfxBus: __game.sfx.busGain, lastSfx: __game.sfxLog[__game.sfxLog.length - 1] };
    });
    await page.evaluate(() => { __game.music.toggleMute(); });
    await sleep(400);
    const afterUnmute = await page.evaluate(() => ({ muted: __game.music.muted, master: __game.music.levels.master }));

    console.log('Mute evidence:', JSON.stringify({ beforeMute, duringMute, afterUnmute }));
    check(beforeMute.master > 0.2, `Unmuted master gain > 0.2 (${beforeMute.master})`);
    check(duringMute.muted && duringMute.master < 0.01, `Muted master gain near 0 (${duringMute.master})`);
    check(duringMute.sfxBus === 0.9 && duringMute.lastSfx === 'warn', `SFX bus unmuted (${duringMute.sfxBus}) and warn cue logged/played while muted`);
    check(!afterUnmute.muted && afterUnmute.master > 0.2, `Unmuted master gain recovered (${afterUnmute.master})`);

    const finalLog = await page.evaluate(() => [...__game.sfxLog]);
    console.log('Final sfxLog:', JSON.stringify(finalLog));
    console.log('Console warnings:', consoleWarnings.length, consoleWarnings.slice(0, 5));

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length})`);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Console errors:', consoleErrors);
  } finally {
    await browser.close();
    if (srv) srv.server.close();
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
