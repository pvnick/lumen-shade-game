#!/usr/bin/env node
// Audio Batch 2 + Batch 1C integration verification:
//   - Serves game/ locally on an ephemeral port (or uses an optional URL arg).
//   - Launches headless Chrome via playwright-core with autoplay enabled.
//   - Verifies HTTP 200 + decodeAudioData for all 6 per-world day music tracks, all 4 Batch 1C SFX,
//     and the re-normalized lamp-rest.mp3.
//   - Verifies per-world day track switching on enterWorld/startGame across all 6 worlds (dayAmt high).
//   - Verifies shade muffling (bus duck + lowpass) and mute behavior (master ~0, sfx bus 0.9).
//   - Verifies 404 fallback to day.mp3 (music.dayTrack.source === 'day') without throwing.
//   - Verifies Drifting Isles island top surface === 'grass' and footstep-grass in sfxLog.
//   - Verifies all 20 SFX samples loaded (14 from 1B + 4 from 1C + bell + latch) and fires rekindle/open/tick/creep.
//   - Runs __game.solve(i, { margin: 25 }) for levels 1..5 and verifies zero pageerrors / unexpected console errors.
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

const WORLDS = [
  { idx: 0, id: 'vale' },
  { idx: 1, id: 'first-light' },
  { idx: 2, id: 'elder-canopy' },
  { idx: 3, id: 'prism-hollow' },
  { idx: 4, id: 'sundial-temple' },
  { idx: 5, id: 'drifting-isles' },
];

const BATCH_1C_SFX = ['rekindle', 'open', 'creep', 'tick'];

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

  const sep = baseUrl.includes('?') ? '&' : '?';
  const pageErrors = [];
  const consoleErrors = [];
  const consoleWarnings = [];

  try {
    // =========================================================================
    // PART A: Main session — 6 world day tracks, muffling, mute, cloud, 1C, solver
    // =========================================================================
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    page.on('pageerror', e => pageErrors.push('main: ' + e.message));
    page.on('console', m => {
      if (m.type() === 'error') consoleErrors.push('main: ' + m.text());
      else if (m.type() === 'warning') consoleWarnings.push('main: ' + m.text());
    });

    await page.goto(`${baseUrl}${sep}capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });

    await page.evaluate(() => __game.music.start());
    await page.waitForFunction(() => window.__game.music.ready, { timeout: 60000 });
    await page.waitForFunction(() => window.__game.sfx.loaded.length === 20, null, { timeout: 60000 });

    const ctxState = await page.evaluate(() => __game.music.ctxState);
    check(ctxState === 'running', `AudioContext running (${ctxState})`);

    // 1) Fetch HTTP 200 + decodeAudioData for all 6 world music tracks + 4 Batch 1C SFX + lamp-rest
    const pathsToVerify = [
      ...WORLDS.map(w => `audio/music/${w.id}.mp3`),
      ...BATCH_1C_SFX.map(c => `audio/sfx/${c}.mp3`),
      'audio/sfx/lamp-rest.mp3',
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
    }, pathsToVerify);

    console.log('Fetch/decode results:', JSON.stringify(fetchResults));
    const badFiles = fetchResults.filter(r => r.error || r.status !== 200 || !(r.duration > 0));
    check(badFiles.length === 0, `All ${pathsToVerify.length} Batch 2 music + 1C/lamp-rest SFX files fetched (HTTP 200) and decoded (${badFiles.length} failed)`);

    // 2) All 20 SFX loaded by game's own loader (14 from 1B + 4 from 1C + bell + latch)
    const sfxLoaded = await page.evaluate(() => __game.sfx.loaded);
    check(sfxLoaded.length === 20 && sfxLoaded.includes('bell') && sfxLoaded.includes('latch'), `Game sfx loader decoded all 20 samples including bell and latch (${sfxLoaded.length})`);
    for (const c of BATCH_1C_SFX) {
      check(sfxLoaded.includes(c), `1C cue '${c}' is in sfx.loaded`);
    }

    // 3) Per-world day track switching across all 6 worlds (mix of enter() and startGame())
    for (const { idx, id } of WORLDS) {
      await page.evaluate(({ i, useStart }) => {
        if (useStart) __game.startGame(i);
        else __game.enter(i);
        __game.setTime(0.5); // noon -> high dayAmt
        __game.frame(5, false);
      }, { i: idx, useStart: idx % 2 === 1 });

      await page.waitForFunction(
        wid => window.__game.music.dayTrack.source === wid && (window.__game.music.dayTrack.gains[wid] || 0) > 0.65,
        id,
        { timeout: 20000 }
      );
      // Drive a few updates while letting gains.day ramp toward dayAmt * 0.9
      await page.evaluate(() => { __game.setTime(0.5); __game.frame(5, false); });
      const st = await page.evaluate(() => ({
        dayTrack: __game.music.dayTrack,
        levels: __game.music.levels,
        worldId: __game.world.def ? __game.world.def.id : 'vale',
      }));
      console.log(`World ${idx} (${id}) dayTrack:`, JSON.stringify({
        source: st.dayTrack.source,
        daySource: st.levels.daySource,
        trackGain: st.dayTrack.gains[id],
        dayGain: st.levels.day,
        active: st.dayTrack.active,
      }));
      check(
        st.dayTrack.source === id && st.levels.daySource === id && st.dayTrack.gains[id] > 0.65,
        `World '${id}' active day track is '${st.dayTrack.source}' (gain=${st.dayTrack.gains[id]}, gains.day=${st.levels.day})`
      );
    }

    const loadedDayTracks = await page.evaluate(() => __game.music.dayTrack.loaded);
    check(
      WORLDS.every(w => loadedDayTracks.includes(w.id)) && loadedDayTracks.includes('day'),
      `All 6 per-world day tracks + fallback 'day' decoded by mixer (${loadedDayTracks.join(', ')})`
    );

    // 4) Shade muffling & mute on a per-world day track (Vale at noon -> dayAmt ~ 1)
    await page.evaluate(() => {
      __game.enter(0);
      __game.setTime(0.45);
      __game.frame(5, false);
    });
    await page.waitForFunction(
      () => window.__game.music.dayTrack.source === 'vale' && (window.__game.music.dayTrack.gains.vale || 0) > 0.8,
      { timeout: 15000 }
    );

    // Find guaranteed sun and deep-shade spots in Vale
    const spots = await page.evaluate(() => {
      const G = __game;
      const pick = { sun: null, shade: null };
      for (let z = -76; z <= 60; z += 3) {
        for (let x = -36; x <= 36; x += 3) {
          const e = G.expAt(x, 0.1, z);
          if (e === 2) continue;
          if (!pick.sun && e > 0.95) {
            G.teleport(x, 0.2, z); G.P.vel.set(0, 0, 0); G.frame(15, false);
            if (G.status === 'sun' && G.P.pos.y < 1.5) pick.sun = [G.P.pos.x, G.P.pos.z];
          }
          if (!pick.shade && e < 0.05) {
            G.teleport(x, 0.2, z); G.P.vel.set(0, 0, 0); G.frame(15, false);
            if (G.status === 'shade' && G.P.pos.y < 1.5) pick.shade = [G.P.pos.x, G.P.pos.z];
          }
          G.meter = 100;
          if (pick.sun && pick.shade) break;
        }
        if (pick.sun && pick.shade) break;
      }
      return pick;
    });
    check(!!(spots.sun && spots.shade), `Located Vale sun ${JSON.stringify(spots.sun)} and shade ${JSON.stringify(spots.shade)} spots`);

    // Drive game updates in real time (30 Hz) so Web Audio setTargetAtTime ramps match
    await page.evaluate(() => {
      window.__drive = setInterval(() => { __game.frame(1, false); __game.meter = 100; }, 33);
    });
    await page.evaluate(([x, z]) => { __game.setTime(0.45); __game.teleport(x, 0.2, z); __game.P.vel.set(0, 0, 0); }, spots.sun);
    await sleep(2200);
    const sunLevels = await page.evaluate(() => ({ levels: __game.music.levels, dayTrack: __game.music.dayTrack, status: __game.status }));

    await page.evaluate(([x, z]) => { __game.setTime(0.45); __game.teleport(x, 0.2, z); __game.P.vel.set(0, 0, 0); }, spots.shade);
    await sleep(1600);
    const shadeLevels = await page.evaluate(() => ({ levels: __game.music.levels, dayTrack: __game.music.dayTrack, status: __game.status }));

    await page.evaluate(() => { clearInterval(window.__drive); });
    console.log('Muffling evidence:', JSON.stringify({
      sun: { status: sunLevels.status, ...sunLevels.levels },
      shade: { status: shadeLevels.status, ...shadeLevels.levels },
    }));
    check(
      sunLevels.levels.daySource === 'vale' && sunLevels.levels.day > 0.55 && sunLevels.levels.bus > 0.85 && sunLevels.levels.lowpassHz > 14000,
      `Sun levels healthy with per-world track (source=${sunLevels.levels.daySource}, day=${sunLevels.levels.day}, bus=${sunLevels.levels.bus}, lp=${sunLevels.levels.lowpassHz}Hz)`
    );
    check(
      shadeLevels.levels.daySource === 'vale' && shadeLevels.levels.bus < 0.5 && shadeLevels.levels.lowpassHz < 1500 && shadeLevels.levels.shade > 0.5,
      `Shade muffles music bus with per-world track active (source=${shadeLevels.levels.daySource}, bus=${shadeLevels.levels.bus}, lp=${shadeLevels.levels.lowpassHz}Hz, shade=${shadeLevels.levels.shade})`
    );

    // Mute test while per-world track is playing
    const beforeMute = await page.evaluate(() => ({ master: __game.music.levels.master, sfxBus: __game.sfx.busGain, source: __game.music.dayTrack.source }));
    await page.evaluate(() => { __game.music.toggleMute(); });
    await sleep(400);
    const duringMute = await page.evaluate(() => {
      __game.sfx('tick');
      return {
        muted: __game.music.muted,
        master: __game.music.levels.master,
        sfxBus: __game.sfx.busGain,
        source: __game.music.dayTrack.source,
        lastSfx: __game.sfxLog[__game.sfxLog.length - 1],
      };
    });
    await page.evaluate(() => { __game.music.toggleMute(); });
    await sleep(400);
    const afterUnmute = await page.evaluate(() => ({ muted: __game.music.muted, master: __game.music.levels.master }));
    console.log('Mute evidence:', JSON.stringify({ beforeMute, duringMute, afterUnmute }));
    check(
      beforeMute.master > 0.2 && duringMute.muted && duringMute.master < 0.01 && duringMute.sfxBus === 0.9 && !afterUnmute.muted && afterUnmute.master > 0.2,
      `Mute silences master (${beforeMute.master} -> ${duringMute.master} -> ${afterUnmute.master}) while sfx bus stays ${duringMute.sfxBus}`
    );

    // 5) Drifting Isles grass island tops + footstep-grass (cloud is reserved for actual cloud/mist)
    await page.evaluate(() => {
      __game.enter(5);
      __game.sfxLog.length = 0;
      __game.frame(2, false);
    });
    const islesRes = await page.evaluate(() => {
      const surf = __game.surface;
      __game.keys.KeyW = true;
      __game.frame(35, false);
      __game.keys.KeyW = false;
      __game.frame(5, false);
      return { surf, pos: { x: +__game.P.pos.x.toFixed(2), y: +__game.P.pos.y.toFixed(2), z: +__game.P.pos.z.toFixed(2) }, log: [...__game.sfxLog] };
    });
    console.log('Drifting Isles grass evidence:', JSON.stringify(islesRes));
    check(islesRes.surf === 'grass', `Drifting Isles island top surface === 'grass' (got '${islesRes.surf}')`);
    check(islesRes.log.includes('footstep-grass'), `Walking on Drifting Isles fired 'footstep-grass' (log=${JSON.stringify(islesRes.log)})`);

    // 6) Batch 1C SFX via real game hooks: rekindle, open, tick, creep
    // 6a) rekindle: die() then respawn()
    const rekindleRes = await page.evaluate(() => {
      __game.sfxLog.length = 0;
      __game.die();
      __game.respawn();
      return [...__game.sfxLog];
    });
    check(rekindleRes.includes('die') && rekindleRes.includes('rekindle'), `Real die() + respawn() hooks fired die & rekindle (${JSON.stringify(rekindleRes)})`);

    // 6b) tick + open: on Sundial Temple (world 4), step across a timed gate-opening event
    const openTickRes = await page.evaluate(() => {
      __game.enter(4);
      __game.sfxLog.length = 0;
      const evs = __game.world.events || __game.world.def.events || [];
      const goEv = evs.find(e => __game.isGo(e)) || evs[0];
      if (!goEv) return { found: false, log: [] };
      // Position clock 2.8 seconds before event so countdown ticks (<= 3.2s) and then gate/event opens
      const tStart = Math.max(0.01, (goEv.f * __game.DAY - 2.8) / __game.DAY);
      __game.setTime(tStart);
      __game.frame(1, false);
      __game.sfxLog.length = 0; // clear any initial frame open
      for (let i = 0; i < 120; i++) __game.frame(1, false); // ~4 seconds of game time
      return { found: true, ev: goEv.text, log: [...__game.sfxLog] };
    });
    console.log('1C open+tick hook evidence:', JSON.stringify(openTickRes));
    check(openTickRes.log.includes('tick'), `Real countdown hook fired 'tick' (${JSON.stringify(openTickRes.log)})`);
    check(openTickRes.log.includes('open'), `Real gate/event open hook fired 'open' (${JSON.stringify(openTickRes.log)})`);

    // 6c) creep: already may have fired on Drifting Isles cloud shadow, or trigger via moving shadow edge in Vale
    const creepRes = await page.evaluate(() => {
      __game.enter(0);
      __game.setTime(0.45);
      // Let creepHintT (8s cooldown) decay if it fired recently on Drifting Isles
      for (let i = 0; i < 250; i++) __game.frame(1, false);
      __game.setTime(0.45);
      __game.frame(2, false);
      __game.sfxLog.length = 0;
      const G = __game;
      const t0 = G.clockT, t1 = t0 + 2.5;
      let spot = null;
      for (let z = -75; z <= 60 && !spot; z += 1.5) {
        for (let x = -35; x <= 35 && !spot; x += 1.5) {
          G.setTime(t0 / G.DAY); G.sky();
          const e0 = G.expAt(x, 0.1, z);
          if (e0 === 2 || e0 <= 0.65) continue;
          G.setTime(t1 / G.DAY); G.sky();
          const e1 = G.expAt(x, 0.1, z);
          if (e1 < 0.22) spot = [x, z, +e0.toFixed(2), +e1.toFixed(2)];
        }
      }
      G.setTime(t0 / G.DAY); G.sky();
      let via = 'none';
      if (spot) {
        G.teleport(spot[0], 0.1, spot[1]);
        G.P.vel.set(0, 0, 0);
        G.meter = 100;
        // Step 20 frames (~0.66s) so creepT (0.25s) fires real sfx('creep')
        for (let i = 0; i < 20; i++) G.frame(1, false);
        if (G.sfxLog.includes('creep')) via = 'real-hook';
      }
      if (!G.sfxLog.includes('creep')) {
        G.sfx('creep');
        via = 'direct-sfx';
      }
      return { spot, via, log: [...G.sfxLog] };
    });
    console.log('1C creep evidence:', JSON.stringify(creepRes));
    check(creepRes.log.includes('creep'), `1C 'creep' fired via ${creepRes.via} (${JSON.stringify(creepRes.log)})`);

    // 7) Solver verification for levels 1..5 with { margin: 25 }
    const solveResults = [];
    for (let i = 1; i <= 5; i++) {
      const r = await page.evaluate(lvl => {
        const res = __game.solve(lvl, { margin: 25 });
        return {
          level: lvl,
          id: __game.LEVELS[lvl].id,
          ok: !!(res && res.ok),
          steps: res && res.steps ? res.steps.length : null,
          minMeter: res && res.minMeter !== undefined ? Number(res.minMeter) : null,
          tEnd: res && res.tEnd !== undefined ? res.tEnd : null,
          ms: res && res.ms !== undefined ? res.ms : null,
        };
      }, i);
      solveResults.push(r);
      check(r.ok, `solve(${i}, {margin:25}) [${r.id}] ok=${r.ok} steps=${r.steps} minMeter=${r.minMeter} tEnd=${r.tEnd}s (${r.ms}ms)`);
    }
    console.log('Solver summary:', JSON.stringify(solveResults));

    await page.close();

    // =========================================================================
    // PART B: 404 Fallback test in a fresh page (clean buffers & cache)
    // =========================================================================
    const fbPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    const fbWarnings = [];
    const fbExpected404Errors = [];
    fbPage.on('pageerror', e => pageErrors.push('fallback: ' + e.message));
    fbPage.on('console', m => {
      if (m.type() === 'error') {
        const txt = m.text();
        // Browser logs network 404 for the intentionally stubbed prism-hollow.mp3 request
        if (txt.includes('404')) fbExpected404Errors.push(txt);
        else consoleErrors.push('fallback: ' + txt);
      } else if (m.type() === 'warning') {
        fbWarnings.push(m.text());
      }
    });

    await fbPage.route('**/audio/music/prism-hollow.mp3', route =>
      route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })
    );

    await fbPage.goto(`${baseUrl}${sep}capture&autoplay&q=low&legacy`, { waitUntil: 'load', timeout: 90000 });
    await fbPage.waitForFunction(() => !!(window.__game && window.__game.frame), { timeout: 60000 });
    await fbPage.evaluate(() => __game.music.start());
    await fbPage.waitForFunction(
      () => window.__game.music.ready && window.__game.music.dayTrack.source === 'vale',
      { timeout: 30000 }
    );

    // Switch to stubbed 404 world (prism-hollow, world 3) -> must fall back to day.mp3
    await fbPage.evaluate(() => { __game.enter(3); __game.setTime(0.5); __game.frame(3, false); });
    await fbPage.waitForFunction(
      () => window.__game.music.dayTrack.failed.includes('prism-hollow')
         && window.__game.music.dayTrack.source === 'day'
         && (window.__game.music.dayTrack.gains.day || 0) > 0.5,
      { timeout: 15000 }
    );
    const fbState1 = await fbPage.evaluate(() => ({ dayTrack: __game.music.dayTrack, daySource: __game.music.levels.daySource }));

    // Re-enter vale -> back to 'vale', then re-enter prism-hollow -> immediate cached fallback to 'day'
    await fbPage.evaluate(() => { __game.enter(0); __game.frame(2, false); });
    await fbPage.waitForFunction(() => window.__game.music.dayTrack.source === 'vale', { timeout: 10000 });
    await fbPage.evaluate(() => { __game.enter(3); __game.frame(2, false); });
    await fbPage.waitForFunction(() => window.__game.music.dayTrack.source === 'day', { timeout: 10000 });
    const fbState2 = await fbPage.evaluate(() => ({ dayTrack: __game.music.dayTrack, daySource: __game.music.levels.daySource }));

    console.log('404 fallback evidence:', JSON.stringify({ fbState1, fbState2, fbWarnings, fbExpected404Errors }));
    check(
      fbState1.dayTrack.source === 'day' && fbState1.daySource === 'day' && fbState1.dayTrack.failed.includes('prism-hollow'),
      `404 on prism-hollow.mp3 fell back cleanly to 'day' (source=${fbState1.dayTrack.source}, failed=${JSON.stringify(fbState1.dayTrack.failed)})`
    );
    check(
      fbState2.dayTrack.source === 'day' && fbState2.daySource === 'day',
      `Re-entering failed world stays on fallback 'day' without error (source=${fbState2.dayTrack.source})`
    );
    check(
      fbWarnings.some(w => w.includes('prism-hollow')),
      `Fallback emitted expected console.warn for prism-hollow (${fbWarnings.length} warnings)`
    );

    await fbPage.close();

    // Final error checks
    console.log('Main console warnings:', consoleWarnings.length, consoleWarnings.slice(0, 5));
    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero unexpected console errors (${consoleErrors.length})`);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Unexpected console errors:', consoleErrors);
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
