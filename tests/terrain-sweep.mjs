// Lumen terrain collision sweep, self-occlusion, solver, trigger-prompt, and scripted evil-sun test suite.
// Exercises ?level=sandbox-terrain across desktop and mobile viewports.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['/usr/local/lib/node_modules/playwright-core', '/node_modules/playwright-core', 'playwright-core']) {
    try { return require(p); } catch (e) {}
  }
  throw new Error('Could not locate playwright-core');
}
const { chromium } = loadPlaywright();

const ROOT = path.resolve('game');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

function serve(dir) {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let fp = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) fp = path.join(dir, 'index.html');
      const ext = path.extname(fp);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

let failCount = 0;
function check(cond, msg) {
  if (cond) console.log(`PASS: ${msg}`);
  else { failCount++; console.error(`FAIL: ${msg}`); }
}

async function main() {
  const srv = await serve(ROOT);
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

  const pageErrors = [], consoleErrors = [];

  try {
    // =========================================================================
    // 1. Desktop sweep (slopes, steps, ledges, cliff walls, seams, bounds, occlusion, solver, triggers, evil sun)
    // =========================================================================
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
    page.on('pageerror', e => pageErrors.push(`desktop: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(`desktop: ${m.text()}`); });

    await page.goto(`${srv.url}?capture&autoplay&q=low&level=sandbox-terrain`, { waitUntil: 'load', timeout: 90000 });
    await page.waitForFunction(() => !!(window.__game && window.__game.mechanics && window.__game.terrain && window.__game.frame), { timeout: 60000 });

    const sweep = await page.evaluate(() => {
      const G = __game;
      const T = G.terrain;
      const [OX, OZ] = G.world.def.origin;
      G.hideCard();
      G.mechanics.resetPrompts();
      G.mechanics.clearHookLog();
      G.frame(2, true);

      const results = { calls: G.info().calls };
      const drive = (yaw, sec, { jumpAt = -1, sprint = false } = {}) => {
        G.yaw = yaw;
        G.keys.KeyW = true;
        G.keys.ShiftLeft = sprint;
        let minClearance = Infinity;
        let maxY = -Infinity, minY = Infinity;
        const steps = Math.round(sec * 30);
        for (let i = 0; i < steps; i++) {
          if (i === Math.round(jumpAt * 30)) G.jump();
          G.frame(1, false);
          const th = T.groundAt(G.P.pos.x, G.P.pos.z);
          const cl = G.P.pos.y - th;
          if (cl < minClearance) minClearance = cl;
          if (G.P.pos.y > maxY) maxY = G.P.pos.y;
          if (G.P.pos.y < minY) minY = G.P.pos.y;
        }
        G.keys.KeyW = false;
        G.keys.ShiftLeft = false;
        return { x: +(G.P.pos.x - OX).toFixed(2), y: +G.P.pos.y.toFixed(2), z: +(G.P.pos.z - OZ).toFixed(2), minClearance: +minClearance.toFixed(3), maxY: +maxY.toFixed(2), minY: +minY.toFixed(2) };
      };

      // A. Heightfield groundAt & normalAt sanity
      const h0 = T.groundAt(OX, OZ + 5);
      const hPeak = T.groundAt(OX, OZ + 23);
      const nFlat = T.normalAt(OX, OZ + 5);
      const nSlope = T.normalAt(OX, OZ + 17);
      const nCliff = T.normalAt(OX + 11, OZ + 15);
      results.api = {
        h0: +h0.toFixed(2),
        hPeak: +hPeak.toFixed(2),
        nFlatLen: +Math.hypot(nFlat.x, nFlat.y, nFlat.z).toFixed(4),
        slopeDeg: +T.slopeAt(OX, OZ + 17).toFixed(1),
        cliffDeg: +T.slopeAt(OX + 11, OZ + 15).toFixed(1),
        nSlopeY: +nSlope.y.toFixed(3),
        nCliffY: +nCliff.y.toFixed(3),
      };

      // B. Snapped lamp check (y omitted -> snapped to groundAt)
      const midLamp = G.world.lamps.find(l => l.name === 'Ridge Rest Lamp');
      results.lampSnap = midLamp ? { y: +midLamp.pos.y.toFixed(3), expected: +T.groundAt(midLamp.pos.x, midLamp.pos.z).toFixed(3) } : null;

      // C. Walkable gentle hill (up & down, z = 5 -> 33)
      G.teleport(OX, T.groundAt(OX, OZ + 6), OZ + 6);
      G.meter = 100;
      const hillUp = drive(Math.PI, 3.4); // reaches hill top around z=25 (triggers sb_trig_box at z=14)
      // Check box trigger prompt fired during hill climb (desktop wording) + non-overlap with HUD
      const boxPrompt = G.mechanics.prompt;
      const overlapCheck = (() => {
        const tp = document.getElementById('trigPrompt');
        if (!tp || tp.classList.contains('hidden')) return { visible: false, overlaps: [] };
        const r = tp.getBoundingClientRect();
        const hudIds = ['meterWrap', 'status', 'music', 'sunDial', 'evLine', 'hint', 'prompt', 'dist'];
        const overlaps = [];
        for (const id of hudIds) {
          const el = document.getElementById(id);
          if (!el || el.classList.contains('hidden')) continue;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') continue;
          const b = el.getBoundingClientRect();
          if (b.width < 2 || b.height < 2) continue;
          if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) overlaps.push(id);
        }
        return { visible: true, rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }, overlaps };
      })();
      // Dismiss prompt via button click
      document.getElementById('trigPromptDismiss')?.click();
      const afterDismiss = G.mechanics.prompt;
      results.promptDesktop = { fired: boxPrompt, overlapCheck, dismissedOk: afterDismiss === null };

      const hillDown = drive(Math.PI, 1.5); // descends to z~33 (still south of circle trigger at z=40, r=4.5)
      results.hill = { up: hillUp, down: hillDown };

      // D. Steep ~50-deg cliff wall (walk east +x from x=4, z=15 toward x=13; yaw = -PI/2 => -sin(-PI/2)=+1)
      G.teleport(OX + 5, T.groundAt(OX + 5, OZ + 15), OZ + 15);
      G.meter = 100;
      const cliffPush = drive(-Math.PI / 2, 2.5);
      // Slide diagonally NE along the cliff to verify no stuck state
      const cliffSlide = drive(-Math.PI * 0.75, 1.5);
      results.cliff = { push: cliffPush, slide: cliffSlide };

      // E. Auto-step up (two 0.36 m steps at z=38..46 WITHOUT jumping)
      G.teleport(OX, T.groundAt(OX, OZ + 36), OZ + 36);
      G.meter = 100;
      const autoStep = drive(Math.PI, 2.0);
      const circlePrompt = G.mechanics.prompt;
      results.autoStep = { end: autoStep, circlePrompt };

      // F. High ledge (0.85 m at z=47): blocked walking, cleared jumping
      G.teleport(OX, T.groundAt(OX, OZ + 45), OZ + 45);
      G.meter = 100;
      const ledgeBlocked = drive(Math.PI, 1.5);
      const ledgeJumped = drive(Math.PI, 0.85, { jumpAt: 0.1 });
      // Walk off terrace down to z=56 (no fall-through)
      const ledgeDrop = drive(Math.PI, 1.4);
      results.ledge = { blocked: ledgeBlocked, jumped: ledgeJumped, drop: ledgeDrop };

      // G. Box + Ramp seam on terrain (z=56 -> ramp -> stone deck y=2.0 -> exit ramp -> terrain z=73)
      G.teleport(OX, T.groundAt(OX, OZ + 56), OZ + 56);
      G.meter = 100;
      const ontoDeck = drive(Math.PI, 2.0);
      const polyPrompt = G.mechanics.prompt;
      const offDeck = drive(Math.PI, 2.2);
      results.seams = { ontoDeck, offDeck, polyPrompt };

      // H. Walkable polygon bounds (push hard against angled NE chamfer & west edge & south edge)
      const boundChecks = [];
      for (const [sx, sz, yaw, label] of [
        [10, 96, -Math.PI * 0.75, 'NE_chamfer'],
        [-12, 50, Math.PI / 2, 'west_edge'],
        [0, 2, 0, 'south_edge'],
        [11, 4, -Math.PI * 0.25, 'SE_chamfer'],
      ]) {
        G.teleport(OX + sx, T.groundAt(OX + sx, OZ + sz), OZ + sz);
        G.meter = 100;
        const r = drive(yaw, 2.0, { sprint: true });
        boundChecks.push({ label, ...r, inBounds: T.inBounds(G.P.pos.x, G.P.pos.z, 0) });
      }
      results.bounds = boundChecks;

      // I. Terrain self-occlusion (east ridge y=11 at x=9..24, z=72..92 blocks low morning sun at valley (0,82) while crest (18,82) is lit)
      G.setTime(0.06);
      G.sky();
      const expValleyDawn = G.expAt(OX + 0, T.groundAt(OX + 0, OZ + 82), OZ + 82);
      const expCrestDawn = G.expAt(OX + 18, T.groundAt(OX + 18, OZ + 82), OZ + 82);
      G.setTime(0.5);
      G.sky();
      const expValleyNoon = G.expAt(OX + 0, T.groundAt(OX + 0, OZ + 82), OZ + 82);
      results.occlusion = {
        valleyDawn: +expValleyDawn.toFixed(3),
        crestDawn: +expCrestDawn.toFixed(3),
        valleyNoon: +expValleyNoon.toFixed(3),
      };

      // J. Scripted evil-sun rise trigger (enter z=74 -> sw[0]=1, telegraph hook fires, evilSun activates, ambience hooks fire)
      G.enter(G.level);
      G.mechanics.clearHookLog();
      G.setTime(0.2);
      G.sky();
      G.frame(2, false);
      const evilBefore = G.mechanics.info.evilSun;
      G.teleport(OX + 0, T.groundAt(OX + 0, OZ + 74), OZ + 74);
      G.frame(3, false);
      const evilAfter = G.mechanics.info.evilSun;
      const hooks = G.mechanics.hookLog.slice();
      const fired = G.mechanics.firedEvents.slice();
      results.evilTrigger = {
        beforeActive: evilBefore?.active,
        afterActive: evilAfter?.active,
        sw0: G.world.sw[0],
        firedIds: fired.map(x => x.id),
        hasEvilTelegraph: hooks.some(h => h.name === 'onMoverTelegraph' && h.args[0] === 'evil' && h.args[2] >= 2.5 && h.args[2] <= 3.0),
        hasAmbience: hooks.some(h => h.name === 'setAmbienceGain' && h.args[0] === 0),
        hasDread: hooks.some(h => h.name === 'setDreadMotif' && h.args[0] > 0),
      };

      // K. Prompt once-per-save persistence check (re-entering box trigger does NOT re-show already-seen prompt)
      G.enter(G.level);
      G.teleport(OX, T.groundAt(OX, OZ + 14), OZ + 14);
      G.frame(3, false);
      results.promptPersistence = { reShown: G.mechanics.prompt !== null };

      // L. Solver terrain awareness (normal solve succeeds; steep cliff & OOB nodes unreachable)
      const solMain = G.solve(G.level, { margin: 15 });
      const nav = G.world.nav;
      const origGoal = nav.goal;
      nav.goal = nav.id.cliff_top;
      const solCliff = G.solve(G.level, {});
      nav.goal = nav.id.oob_node;
      const solOob = G.solve(G.level, {});
      nav.goal = origGoal;
      results.solver = {
        mainOk: solMain.ok,
        mainEnd: solMain.tEnd,
        mainMinM: solMain.minMeter,
        cliffBlocked: !solCliff.ok,
        oobBlocked: !solOob.ok,
      };

      return results;
    });

    await page.close();

    // =========================================================================
    // 2. Mobile touch viewport check (auto-picks touch wording, non-overlapping with touch HUD)
    // =========================================================================
    const mCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const mPage = await mCtx.newPage();
    mPage.on('pageerror', e => pageErrors.push(`mobile: ${e.message}`));
    mPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`mobile: ${m.text()}`); });
    await mPage.goto(`${srv.url}?capture&autoplay&q=mobile&level=sandbox-terrain`, { waitUntil: 'load', timeout: 90000 });
    await mPage.waitForFunction(() => !!(window.__game && window.__game.mechanics && window.__game.terrain && window.__game.frame), { timeout: 60000 });

    const mobilePrompt = await mPage.evaluate(() => {
      const G = __game;
      const T = G.terrain;
      const [OX, OZ] = G.world.def.origin;
      G.hideCard();
      G.mechanics.resetPrompts();
      G.teleport(OX, T.groundAt(OX, OZ + 14), OZ + 14);
      G.frame(4, true);
      const p = G.mechanics.prompt;
      const tp = document.getElementById('trigPrompt');
      const r = tp ? tp.getBoundingClientRect() : null;
      const hudIds = ['meterWrap', 'status', 'music', 'sunDial', 'evLine', 'tMenu', 'tQual', 'tRestart', 'stick', 'tJump', 'tSprint', 'tRest', 'tUse', 'hint', 'prompt', 'dist'];
      const overlaps = [];
      if (r && r.width > 0) {
        for (const id of hudIds) {
          const el = document.getElementById(id);
          if (!el || el.classList.contains('hidden')) continue;
          const s = getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') continue;
          const b = el.getBoundingClientRect();
          if (b.width < 2 || b.height < 2) continue;
          if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) overlaps.push(id);
        }
      }
      return { calls: G.info().calls, prompt: p, overlaps };
    });
    await mCtx.close();

    // =========================================================================
    // 3. Exact triangle-match assertion: groundAt(x,z) == rendered mesh height
    //    Checks actual rendered BufferGeometry triangles on L1 (Art splat mesh)
    //    and sandbox-terrain (terrain.js chunked mesh, stride=1) including twisted cells.
    // =========================================================================
    const meshPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    meshPage.on('pageerror', e => pageErrors.push(`mesh: ${e.message}`));
    meshPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`mesh: ${m.text()}`); });

    await meshPage.goto(`${srv.url}?capture&autoplay&q=low&level=first-light`, { waitUntil: 'load', timeout: 90000 });
    await meshPage.waitForFunction(() => !!(window.__game && window.__game.terrain && window.__game.world?._groundedWorld?.terrainMesh), null, { timeout: 60000 });

    const l1MeshMatch = await meshPage.evaluate(() => {
      const G = __game;
      const T = G.terrain;
      const [OX, OZ] = G.world.def.origin;
      const mesh = G.world._groundedWorld.terrainMesh;
      const pos = mesh.geometry.attributes.position;
      const idx = mesh.geometry.index;
      // Compute rendered triangle height at world (wx, wz) by finding the containing triangle in mesh geometry
      const sampleMeshY = (wx, wz) => {
        const arr = idx.array;
        const eps = 1e-5;
        for (let t = 0; t < arr.length; t += 3) {
          const i0 = arr[t], i1 = arr[t + 1], i2 = arr[t + 2];
          const x0 = pos.getX(i0), z0 = pos.getZ(i0);
          const x1 = pos.getX(i1), z1 = pos.getZ(i1);
          const x2 = pos.getX(i2), z2 = pos.getZ(i2);
          if (wx < Math.min(x0, x1, x2) - eps || wx > Math.max(x0, x1, x2) + eps) continue;
          if (wz < Math.min(z0, z1, z2) - eps || wz > Math.max(z0, z1, z2) + eps) continue;
          const denom = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
          if (Math.abs(denom) < 1e-10) continue;
          const w0 = ((z1 - z2) * (wx - x2) + (x2 - x1) * (wz - z2)) / denom;
          const w1 = ((z2 - z0) * (wx - x2) + (x0 - x2) * (wz - z2)) / denom;
          const w2 = 1 - w0 - w1;
          if (w0 >= -eps && w1 >= -eps && w2 >= -eps) {
            return w0 * pos.getY(i0) + w1 * pos.getY(i1) + w2 * pos.getY(i2);
          }
        }
        return null;
      };
      // Sample twisted cells (Bloom Knoll ramp corners, Meadow Brook, Sluice Ditch, West Escarpment) + grid across walkable valley
      const pts = [
        [5.3, 242.7], [5.8, 243.2], [7.2, 244.6], [4.5, 245.5], [6.4, 246.3],
        [0.4, 34.8], [-5.3, 35.4], [-7.6, 39.3], [9.4, 37.2],
        [-7.3, 187.4], [-11.4, 192.6], [-5.2, 191.4],
        [-13.5, 102.3], [-14.2, 220.7], [12.8, 84.3],
      ];
      for (let z = 6; z <= 258; z += 11.3) {
        for (let x = -11.4; x <= 11.4; x += 5.7) pts.push([x, z]);
      }
      let maxDiff = 0, worstPt = null, tested = 0;
      for (const [lx, lz] of pts) {
        const wx = OX + lx, wz = OZ + lz;
        const my = sampleMeshY(wx, wz);
        if (my == null) continue;
        const gy = T.groundAt(wx, wz);
        const d = Math.abs(gy - my);
        tested++;
        if (d > maxDiff) { maxDiff = d; worstPt = { lx: +lx.toFixed(2), lz: +lz.toFixed(2), gy: +gy.toFixed(4), my: +my.toFixed(4), d: +d.toFixed(5) }; }
      }
      return { tested, maxDiff: +maxDiff.toFixed(5), worstPt, maxSlopeDeg: T.maxSlopeDeg };
    });

    await meshPage.close();

    const sbMeshPage = await browser.newPage({ viewport: { width: 960, height: 600 } });
    sbMeshPage.on('pageerror', e => pageErrors.push(`sbMesh: ${e.message}`));
    sbMeshPage.on('console', m => { if (m.type() === 'error') consoleErrors.push(`sbMesh: ${m.text()}`); });
    await sbMeshPage.goto(`${srv.url}?capture&autoplay&q=high&level=sandbox-terrain`, { waitUntil: 'load', timeout: 90000 });
    await sbMeshPage.waitForFunction(() => !!(window.__game && window.__game.terrain && window.__game.world?.terrainMesh?.chunks?.length), null, { timeout: 60000 });

    const sbMeshMatch = await sbMeshPage.evaluate(() => {
      const G = __game;
      const T = G.terrain;
      const [OX, OZ] = G.world.def.origin;
      const chunks = G.world.terrainMesh.chunks;
      const sampleChunksY = (wx, wz) => {
        const eps = 1e-5;
        for (const mesh of chunks) {
          const bb = mesh.geometry.boundingBox;
          if (bb && (wx < bb.min.x - eps || wx > bb.max.x + eps || wz < bb.min.z - eps || wz > bb.max.z + eps)) continue;
          const pos = mesh.geometry.attributes.position;
          const arr = mesh.geometry.index.array;
          for (let t = 0; t < arr.length; t += 3) {
            const i0 = arr[t], i1 = arr[t + 1], i2 = arr[t + 2];
            const x0 = pos.getX(i0), z0 = pos.getZ(i0);
            const x1 = pos.getX(i1), z1 = pos.getZ(i1);
            const x2 = pos.getX(i2), z2 = pos.getZ(i2);
            if (wx < Math.min(x0, x1, x2) - eps || wx > Math.max(x0, x1, x2) + eps) continue;
            if (wz < Math.min(z0, z1, z2) - eps || wz > Math.max(z0, z1, z2) + eps) continue;
            const denom = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2);
            if (Math.abs(denom) < 1e-10) continue;
            const w0 = ((z1 - z2) * (wx - x2) + (x2 - x1) * (wz - z2)) / denom;
            const w1 = ((z2 - z0) * (wx - x2) + (x0 - x2) * (wz - z2)) / denom;
            const w2 = 1 - w0 - w1;
            if (w0 >= -eps && w1 >= -eps && w2 >= -eps) {
              return w0 * pos.getY(i0) + w1 * pos.getY(i1) + w2 * pos.getY(i2);
            }
          }
        }
        return null;
      };
      let maxDiff = 0, tested = 0;
      for (let z = 2.3; z <= 96; z += 4.7) {
        for (let x = -13.3; x <= 13.3; x += 3.7) {
          const wx = OX + x, wz = OZ + z;
          const my = sampleChunksY(wx, wz);
          if (my == null) continue;
          const gy = T.groundAt(wx, wz);
          const d = Math.abs(gy - my);
          tested++;
          if (d > maxDiff) maxDiff = d;
        }
      }
      return { tested, maxDiff: +maxDiff.toFixed(5), stride: G.world.terrainMesh.stride };
    });
    await sbMeshPage.close();

    // =========================================================================
    // Assertions
    // =========================================================================
    check(sweep.api.h0 === 0 && sweep.api.hPeak > 2.2, `groundAt triangle-match heights accurate (h0=${sweep.api.h0}, hPeak=${sweep.api.hPeak})`);
    check(l1MeshMatch.tested >= 100 && l1MeshMatch.maxDiff <= 0.005 && l1MeshMatch.maxSlopeDeg === 20, `L1 groundAt matches rendered terrain mesh (tested=${l1MeshMatch.tested}, maxDiff=${l1MeshMatch.maxDiff}m, maxSlopeDeg=${l1MeshMatch.maxSlopeDeg}, worst=${JSON.stringify(l1MeshMatch.worstPt)})`);
    check(sbMeshMatch.tested >= 100 && sbMeshMatch.maxDiff <= 0.002 && sbMeshMatch.stride === 1, `sandbox-terrain groundAt matches rendered mesh (tested=${sbMeshMatch.tested}, maxDiff=${sbMeshMatch.maxDiff}m)`);
    check(Math.abs(sweep.api.nFlatLen - 1) < 0.002 && sweep.api.slopeDeg < 21 && sweep.api.cliffDeg > 40, `normalAt/slopeAt accurate (slope=${sweep.api.slopeDeg}°, cliff=${sweep.api.cliffDeg}°)`);
    check(sweep.lampSnap && Math.abs(sweep.lampSnap.y - sweep.lampSnap.expected) < 0.01, `lamp snaps to groundAt when y omitted (${JSON.stringify(sweep.lampSnap)})`);
    check(sweep.hill.up.maxY > 2.2 && sweep.hill.down.z > 32 && sweep.hill.up.minClearance >= -0.05 && sweep.hill.down.minClearance >= -0.05, `gentle hill walk up/down smooth, no fall-through (${JSON.stringify(sweep.hill)})`);
    check(sweep.cliff.push.x < 10.5 && sweep.cliff.push.minClearance >= -0.05 && sweep.cliff.slide.z > sweep.cliff.push.z + 1.5, `steep cliff blocks climb and allows clean tangent slide (${JSON.stringify(sweep.cliff)})`);
    check(sweep.autoStep.end.y >= 0.70 && sweep.autoStep.end.z > 42 && sweep.autoStep.end.minClearance >= -0.05, `auto-step climbs <=0.45m stairs without jumping (${JSON.stringify(sweep.autoStep.end)})`);
    check(sweep.ledge.blocked.z < 47.4 && sweep.ledge.jumped.y >= 1.5 && sweep.ledge.jumped.z > 48 && sweep.ledge.drop.minClearance >= -0.05, `high ledge blocks walk, clears on jump, drops without fall-through (${JSON.stringify(sweep.ledge)})`);
    check(sweep.seams.ontoDeck.maxY >= 1.95 && sweep.seams.offDeck.z > 71 && sweep.seams.ontoDeck.minClearance >= -0.05 && sweep.seams.offDeck.minClearance >= -0.05, `terrain<->ramp<->box seams smooth with no fall-through/stuck (${JSON.stringify(sweep.seams)})`);
    check(sweep.bounds.every(b => b.inBounds && b.minClearance >= -0.05), `walkable polygon bounds hold Foto inside on all edges/corners (${JSON.stringify(sweep.bounds)})`);
    check(sweep.occlusion.valleyDawn < 0.2 && sweep.occlusion.crestDawn > 0.7 && sweep.occlusion.valleyNoon > 0.7, `terrain self-occlusion shades valley at dawn and clears at noon (${JSON.stringify(sweep.occlusion)})`);
    check(sweep.promptDesktop.fired && sweep.promptDesktop.fired.text.includes('WASD') && sweep.promptDesktop.dismissedOk, `box trigger prompt shows desktop wording & dismisses (${JSON.stringify(sweep.promptDesktop.fired)})`);
    check(sweep.autoStep.circlePrompt && sweep.autoStep.circlePrompt.id === 'sb_trig_circle', `circle trigger prompt fires on enter`);
    check(sweep.seams.polyPrompt && sweep.seams.polyPrompt.id === 'sb_trig_poly', `polygon trigger prompt fires on enter`);
    check(sweep.promptDesktop.overlapCheck.visible && sweep.promptDesktop.overlapCheck.overlaps.length === 0, `desktop trigger prompt has zero HUD overlap (${JSON.stringify(sweep.promptDesktop.overlapCheck)})`);
    check(!sweep.promptPersistence.reShown, `seen prompt persists once-per-save (not re-shown)`);
    check(mobilePrompt.prompt && mobilePrompt.prompt.text.includes('Stick') && mobilePrompt.overlaps.length === 0, `mobile touch auto-picks touch wording with zero HUD/touch overlap (${JSON.stringify(mobilePrompt)})`);
    check(!sweep.evilTrigger.beforeActive && sweep.evilTrigger.afterActive && sweep.evilTrigger.sw0 === 1 && sweep.evilTrigger.hasEvilTelegraph && sweep.evilTrigger.hasAmbience && sweep.evilTrigger.hasDread, `scripted evil-sun rise trigger fires 2.75s telegraph, ambience, dread, activates evil sun (${JSON.stringify(sweep.evilTrigger)})`);
    check(sweep.solver.mainOk && sweep.solver.cliffBlocked && sweep.solver.oobBlocked, `solver solves terrain + rejects steep cliff & OOB (${JSON.stringify(sweep.solver)})`);
    check(sweep.calls <= 250 && mobilePrompt.calls <= 250, `sandbox-terrain draw calls <= 250 (low=${sweep.calls}, mobile=${mobilePrompt.calls})`);
    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length})`);
    check(consoleErrors.length === 0, `Zero console errors (${consoleErrors.length})`);
    if (pageErrors.length) console.error('Page errors:', pageErrors);
    if (consoleErrors.length) console.error('Console errors:', consoleErrors);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount > 0) {
    console.error(`\nRESULT: FAIL (${failCount} failed checks)`);
    process.exit(1);
  }
  console.log('\nRESULT: PASS');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
