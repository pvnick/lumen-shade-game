#!/usr/bin/env node
// v7.1.3 L1 gates: B12 cue latency (wallDt through the movers wrapper),
// N1/N2 LD 5a5fa01 driftHedgeW on the south-bank plateau (clip guard + coverage),
// N3 Hold-Rest stops at
// the next safe/go mark (not the next dawn), N5 one splash per water contact.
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
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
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

const OX = 21000;

async function main() {
  const srv = await serve(ROOT);
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  try {
    await page.goto(`${srv.url}?fast&norender&autoplay&q=low&level=v7-first-light`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => !!(window.__game && __game.step), null, { timeout: 90000 });

    const R = await page.evaluate((OX) => {
      const G = __game;
      const reset = (f) => {
        G.enter(1);
        G.hideCard();
        G.setTime(f);
        for (const k in G.keys) G.keys[k] = false;
        if (G.input) G.input.restHeld = false;
        G.step(1 / 30, 4);
      };
      const tp = (x, z) => {
        G.teleport(OX + x, G.groundAt(OX + x, z) + 0.05, z);
        G.P.vel.set(0, 0, 0);
        G.step(1 / 30, 3);
      };
      const pos = () => [+(G.P.pos.x - OX).toFixed(2), +G.P.pos.y.toFixed(2), +G.P.pos.z.toFixed(2), G.state];

      const cueLatency = (lx, lz, expected) => {
        reset(0.2);
        tp(lx, lz);
        G.sfxLog.length = 0;
        G.press('interact');
        let wall = 0, openAt = null;
        for (let i = 0; i < 90; i++) {
          G.step(1 / 30, 1);
          wall += 1 / 30;
          if (openAt == null && G.sfxLog.includes('open')) openAt = wall;
        }
        return {
          openAt, expected,
          err: openAt == null ? null : +(openAt - expected).toFixed(3),
          log: G.sfxLog.slice(),
          end: pos(),
        };
      };

      // B12: lever 0.35 s, bell 1.1 s, wall-time, ±0.05 s even under interact hit-stop
      const latch = cueLatency(2.4, 59.5, 0.35);
      const bell = cueLatency(-7.5, 192, 1.1);

      // N1/N2 (LD 5a5fa01): driftHedgeW lives on the south-bank plateau
      // (x −11..−5, z 178..183). The ditch at x −3 must be safe. keepPlateauRuns
      // must not clip any static lethal wall (load-time guard).
      reset(0.4);
      G.world.sw[0] = 1;
      const zones = G.world.v7.zones;
      const visuals = (zones && zones.umbralVisuals) || [];
      const clipWarnings = (zones && zones.clipWarnings) || [];
      const visCovers = (lx, lz) => {
        for (const v of visuals) {
          const yaw = v.yaw || 0;
          const dx = lx - v.x, dz = lz - v.z;
          const c = Math.cos(yaw), s = Math.sin(yaw);
          const rx = c * dx + s * dz, rz = -s * dx + c * dz;
          if (Math.abs(rx) <= v.w / 2 + 0.2 && Math.abs(rz) <= v.d / 2 + 0.2) return true;
        }
        return false;
      };
      const zoneHit = (lx, lz) => {
        const gy = G.groundAt(OX + lx, lz);
        return G.world.v7.zoneAt({ x: OX + lx, y: gy + 0.5, z: lz }, G.clockT, G.world.sw);
      };
      const misses = [];
      const driftSamples = [];
      for (const z of (zones && zones.list) || []) {
        if (z.kind !== 'wall' || !z.isStatic) continue;
        const s = z.shape || {};
        if (s.x == null || s.z == null) continue;
        const bw = s.w ?? 2, bd = s.d ?? 2;
        const x0 = s.x - bw / 2, x1 = s.x + bw / 2, z0 = s.z - bd / 2, z1 = s.z + bd / 2;
        const nx = 7, nz = 7;
        for (let i = 0; i < nx; i++) {
          for (let j = 0; j < nz; j++) {
            const lx = x0 + (i + 0.5) / nx * (x1 - x0);
            const lz = z0 + (j + 0.5) / nz * (z1 - z0);
            const ok = visCovers(lx, lz);
            if (!ok) misses.push({ id: z.id, x: +lx.toFixed(2), z: +lz.toFixed(2) });
            if (z.id === 'driftHedgeW') {
              const hit = zoneHit(lx, lz);
              driftSamples.push({
                x: +lx.toFixed(2), z: +lz.toFixed(2), ok,
                hit: hit && (hit.hit || hit), zoneId: hit && hit.zoneId,
              });
            }
          }
        }
      }
      const driftVis = visuals.filter(v => v.id === 'driftHedgeW');
      const leftoverBell = visuals.filter(v => {
        const x0 = v.x - v.w / 2, x1 = v.x + v.w / 2, z0 = v.z - v.d / 2, z1 = v.z + v.d / 2;
        // old north-bank leftover: x −5..−2, z 193–196.5
        return x0 < -2 && x1 > -5 && z0 < 196.5 && z1 > 193;
      });
      const midDitch = (() => {
        const hit = zoneHit(-3, 188.5);
        return { hit: hit && (hit.hit || hit), zoneId: hit && hit.zoneId, vis: visCovers(-3, 188.5) };
      })();
      // Standing at the old invisible-kill spot must not die of umbral
      tp(-3, 188.5);
      const y188 = G.P.pos.y;
      let midState = G.state, midCause = G.deathCause, midMeter = G.meter;
      for (let i = 0; i < 45 && G.state === 'play'; i++) G.step(1 / 30, 1);
      const standMid = { startY: +y188.toFixed(2), end: pos(), state: G.state, cause: G.deathCause, meter: +G.meter.toFixed(1), midMeter };
      // Official-style ditch jump at x −3 must survive (cloud front may still be a factor — wait to 0.44)
      reset(0.44);
      G.world.sw[0] = 1;
      tp(-3, 186);
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      let jumped = false, jumpMaxZ = G.P.pos.z, jumpDied = false, jumpCause = null, crossedAlive = false;
      for (let i = 0; i < 180 && G.state === 'play'; i++) {
        if (!jumped && G.P.pos.z >= 188.0 && G.P.ground) { G.jump(); jumped = true; }
        G.step(1 / 30, 1);
        jumpMaxZ = Math.max(jumpMaxZ, G.P.pos.z);
        if (G.P.pos.z >= 192 && G.state === 'play') { crossedAlive = true; break; }
      }
      if (G.state === 'dead') { jumpDied = true; jumpCause = G.deathCause; }
      G.keys.KeyW = false;
      const jumpX3 = { end: pos(), maxZ: +jumpMaxZ.toFixed(2), jumped, died: jumpDied, cause: jumpCause, state: G.state, crossedAlive };

      // N3/N6: Hold Rest at f=0.36 on the safe patch stops 3 s before Clear 0.41 (~0.393), not Lee/dawn
      reset(0.36);
      tp(-2, 184);
      G.step(1 / 30, 8);
      const gap0 = G.nextGoGap;
      const f0 = G.clockT / G.DAY;
      G.keys.KeyE = true;
      if (G.input) G.input.restHeld = true;
      G.press('rest');
      let stoppedF = null, stillWaiting = true;
      for (let i = 0; i < 120; i++) {
        G.step(1 / 30, 1);
        if (!G.waiting && !G.sunSkip) { stoppedF = G.clockT / G.DAY; stillWaiting = false; break; }
      }
      const f1 = G.clockT / G.DAY;
      G.keys.KeyE = false;
      if (G.input) G.input.restHeld = false;
      const n3 = {
        gap0: +(+gap0).toFixed(2),
        f0: +f0.toFixed(3),
        f1: +f1.toFixed(3),
        stoppedF: stoppedF != null ? +stoppedF.toFixed(3) : null,
        stillWaiting,
        canSkip: G.canNonLampSunSkip(),
        prompt: (document.getElementById('prompt') && document.getElementById('prompt').textContent) || '',
      };

      // N5: one splash per contact; re-arms after leaving the face
      reset(0.12);
      tp(0, 33);
      G.sfxLog.length = 0;
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      for (let i = 0; i < 90 && G.state === 'play'; i++) G.step(1 / 30, 1);
      const firstPush = G.sfxLog.filter(s => s === 'splash').length;
      G.keys.KeyW = false;
      // leave the face, then push again
      tp(0, 30);
      G.step(1 / 30, 8);
      const midCount = G.sfxLog.filter(s => s === 'splash').length;
      G.yaw = Math.PI;
      G.keys.KeyW = true;
      for (let i = 0; i < 90 && G.state === 'play'; i++) G.step(1 / 30, 1);
      G.keys.KeyW = false;
      const secondPush = G.sfxLog.filter(s => s === 'splash').length;
      const n5 = { firstPush, midCount, secondPush, log: G.sfxLog.filter(s => s === 'splash' || s === 'open') };

      return {
        latch, bell,
        visuals: visuals.map(v => ({ id: v.id, x: +v.x.toFixed(2), z: +v.z.toFixed(2), w: +v.w.toFixed(2), d: +v.d.toFixed(2), kind: v.kind })),
        missCount: misses.length,
        misses: misses.slice(0, 12),
        clipWarnings,
        driftVis,
        leftoverBell,
        midDitch,
        standMid,
        jumpX3,
        driftSample: driftSamples[24] || driftSamples[0] || null,
        n3, n5,
      };
    }, OX);

    console.log(JSON.stringify(R, null, 2));

    const near = (got, exp, tol = 0.05) => got != null && Math.abs(got - exp) <= tol;
    check(near(R.latch && R.latch.openAt, 0.35, 0.05),
      `B12 Pasture Latch open cue is within 0.05 s of 0.35 s (${JSON.stringify(R.latch)})`);
    check(near(R.bell && R.bell.openAt, 1.1, 0.05),
      `B12 Sluice Bell open cue is within 0.05 s of 1.1 s (${JSON.stringify(R.bell)})`);

    check((R.clipWarnings || []).length === 0,
      `N1/N2 keepPlateauRuns does not clip any static lethal wall (${JSON.stringify(R.clipWarnings)})`);
    check(R.missCount === 0,
      `N1/N2 every static drain-zone footprint is covered by a visual (misses=${R.missCount}, sample=${JSON.stringify(R.misses)})`);
    const dv = R.driftVis && R.driftVis[0];
    check(dv && Math.abs(dv.x + 8) < 0.05 && Math.abs(dv.z - 180.5) < 0.05 && Math.abs(dv.w - 6) < 0.05 && Math.abs(dv.d - 5) < 0.05,
      `N1/N2 driftHedgeW visual is the full new plateau box (${JSON.stringify(R.driftVis)})`);
    check(!(R.leftoverBell && R.leftoverBell.length),
      `N1/N2 no leftover visual on the north bank by the bell (${JSON.stringify(R.leftoverBell)})`);
    check(R.midDitch && R.midDitch.zoneId !== 'driftHedgeW',
      `N1/N2 mid-ditch (-3, 188.5) is no longer a hidden drain (${JSON.stringify(R.midDitch)})`);
    check(R.standMid && R.standMid.state === 'play' && R.standMid.cause == null,
      `N1/N2 standing at (-3, 188.5) does not kill Foto (${JSON.stringify(R.standMid)})`);
    check(R.jumpX3 && R.jumpX3.jumped && R.jumpX3.crossedAlive && R.jumpX3.maxZ >= 192 && R.jumpX3.state === 'play',
      `N1/N2 ditch jump at x=-3 survives (${JSON.stringify(R.jumpX3)})`);

    const clearF = 0.41, lead = 3 / 160;
    const stopOk = R.n3 && R.n3.stoppedF != null && Math.abs(R.n3.stoppedF - (clearF - lead)) < 0.03;
    const notDawn = R.n3 && R.n3.f1 > 0.2 && R.n3.f1 < 0.46;
    check(R.n3 && R.n3.gap0 > 3 && R.n3.gap0 < 16 && stopOk && notDawn && !R.n3.stillWaiting,
      `N3 Hold Rest stops at Clear (~0.393), not Lee or dawn (${JSON.stringify(R.n3)})`);

    check(R.n5 && R.n5.firstPush === 1 && R.n5.midCount === 1 && R.n5.secondPush === 2,
      `N5 splash plays once per contact and re-arms after leaving the face (${JSON.stringify(R.n5)})`);

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length}${pageErrors.length ? ': ' + pageErrors[0] : ''})`);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount) {
    console.error(`\n${failCount} test(s) failed`);
    process.exit(1);
  }
  console.log('\nAll l1-v713 gates passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
