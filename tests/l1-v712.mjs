// v7.1.2 L1 gates: B11 hop-spam cannot cross water, B10 sluice cannot be
// walked around, B5 Hold Rest works on an L1 safe-light patch (filter only;
// event data unchanged). Official bank jumps must still clear both waters.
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
      const lidY = (x, z) => {
        const boxes = G.world.boxes || [];
        for (const b of boxes) {
          if (!b.gap && !b.water) continue;
          const px = (OX + x) - b.x, pz = z - b.z;
          const lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz;
          if (Math.abs(lx) <= b.hw + 0.05 && Math.abs(lz) <= b.hd + 0.05) return +b.y1.toFixed(3);
        }
        return null;
      };
      const hopSpam = (x, z0, zFar, frames = 300) => {
        tp(x, z0);
        const top = lidY(x, z0);
        G.yaw = Math.PI;
        G.keys.KeyW = true;
        let maxZ = G.P.pos.z, maxY = G.P.pos.y, died = false, cause = null, onTop = false, onTopY = null;
        for (let i = 0; i < frames; i++) {
          if (i % 20 === 0 && G.state === 'play') G.jump();
          G.step(1 / 30, 1);
          maxZ = Math.max(maxZ, G.P.pos.z);
          maxY = Math.max(maxY, G.P.pos.y);
          const ly = lidY(G.P.pos.x - OX, G.P.pos.z);
          // Standing on the box top: grounded within 8 cm of y1 (not a mid-jump apex).
          if (ly != null && G.P.ground && Math.abs(G.P.pos.y - ly) < 0.08) { onTop = true; onTopY = +G.P.pos.y.toFixed(3); }
          if (G.state === 'dead') { died = true; cause = G.deathCause; break; }
        }
        G.keys.KeyW = false;
        return { end: pos(), maxZ: +maxZ.toFixed(2), maxY: +maxY.toFixed(2), died, cause, crossed: maxZ >= zFar, onTop, onTopY, lidY: top };
      };
      const standOnLid = (x, z) => {
        const top = lidY(x, z);
        const gy = G.groundAt(OX + x, z);
        G.teleport(OX + x, (top != null ? top : gy) + 0.02, z);
        G.P.vel.set(0, 0, 0);
        G.step(1 / 30, 20);
        const ly = lidY(x, G.P.pos.z);
        const standing = !!(ly != null && G.P.ground && Math.abs(G.P.pos.y - ly) < 0.08);
        return { end: pos(), lidY: ly, standing, ground: !!G.P.ground };
      };
      const walkNoJump = (x, z0, zAim, f, sw0) => {
        reset(f);
        if (sw0) G.world.sw[0] = 1;
        tp(x, z0);
        G.yaw = Math.PI;
        G.keys.KeyW = true;
        let maxZ = G.P.pos.z;
        for (let i = 0; i < 180 && G.state === 'play'; i++) {
          G.step(1 / 30, 1);
          maxZ = Math.max(maxZ, G.P.pos.z);
        }
        G.keys.KeyW = false;
        return { end: pos(), maxZ: +maxZ.toFixed(2), blocked: maxZ < zAim };
      };
      const walk = (pts, sec = 12) => {
        let tt = 0;
        for (const [x, z] of pts) {
          let t = 0;
          while (t < sec && G.state === 'play') {
            const q = G.P.pos;
            const dx = OX + x - q.x, dz = z - q.z;
            if (Math.hypot(dx, dz) < 0.55) break;
            G.yaw = Math.atan2(-dx, -dz);
            G.keys.KeyW = true;
            G.step(1 / 30, 1);
            t += 1 / 30;
            tt += 1 / 30;
          }
        }
        G.keys.KeyW = false;
        G.step(1 / 30, 2);
        return { end: pos(), t: +tt.toFixed(2), state: G.state, cause: G.deathCause, inter: G.nearestInter && G.nearestInter() };
      };
      const bankJump = (x, zStart, zAim, jumpAt) => {
        reset(zStart < 80 ? 0.12 : 0.4);
        if (zStart > 80) G.world.sw[0] = 1;
        tp(x, zStart);
        G.yaw = Math.PI;
        G.keys.KeyW = true;
        let jumped = false, maxZ = G.P.pos.z;
        for (let i = 0; i < 180 && G.state === 'play'; i++) {
          if (!jumped && G.P.pos.z >= jumpAt && G.P.ground) { G.jump(); jumped = true; }
          G.step(1 / 30, 1);
          maxZ = Math.max(maxZ, G.P.pos.z);
        }
        G.keys.KeyW = false;
        return { end: pos(), maxZ: +maxZ.toFixed(2), jumped, state: G.state };
      };

      const out = {};

      // B11: hop-spam / lid stand — never stand on a water box top
      reset(0.12);
      out.brookLid = standOnLid(0, 37);
      out.brookHopMid = hopSpam(0, 37, 39);
      out.brookHopDip = hopSpam(0, 35.5, 39);
      out.brookWalk = walkNoJump(0, 33, 39, 0.12, false);
      reset(0.4);
      G.world.sw[0] = 1;
      out.sluiceLid = standOnLid(0, 190);
      out.sluiceHopMid = hopSpam(0, 190, 192);
      out.sluiceHopDip = hopSpam(-7.5, 188.5, 192);
      out.sluiceWalk = walkNoJump(0, 186, 192, 0.4, true);

      // Official bank jumps still clear
      out.brookJump = bankJump(0, 33, 41, 35.2);
      out.sluiceJump = bankJump(-7.5, 186, 194, 188.0);

      // B10: walk-around routes must not reach the bell (no jump)
      reset(0.4);
      G.world.sw[0] = 1;
      tp(0, 184);
      out.ditchAround = walk([[0, 189], [-3, 191], [-7.5, 192.2]]);
      reset(0.4);
      G.world.sw[0] = 1;
      tp(-12.5, 184);
      out.ditchWest = walk([[-12.5, 194]]);

      // B5: Hold Rest on the L1 safe-light patch (f=0.36, after Crossing).
      // With the Clear mark at 0.41 the skip is only ~4.5 s of sun-time (waiting
      // timeScale 12), so a fixed 18-frame step can already finish it. Record
      // that it starts, then that it stops ~3 s before Clear (~0.393), not dawn.
      reset(0.36);
      tp(-2, 184);
      G.step(1 / 30, 8);
      const gap = G.nextGoGap;
      const canSkip = G.canNonLampSunSkip();
      const evs = (G.world.events || (G.world.def && G.world.def.events) || []).length;
      G.keys.KeyE = true;
      if (G.input) G.input.restHeld = true;
      G.press('rest');
      let started = false, stoppedF = null;
      for (let i = 0; i < 120; i++) {
        G.step(1 / 30, 1);
        if (G.waiting || G.sunSkip) started = true;
        if (started && !G.waiting && !G.sunSkip) { stoppedF = G.clockT / G.DAY; break; }
      }
      out.rest = {
        gap: +(+gap).toFixed(2),
        canSkip,
        started,
        stoppedF: stoppedF != null ? +stoppedF.toFixed(4) : null,
        waiting: !!G.waiting,
        sunSkip: !!G.sunSkip,
        eventCount: evs,
        end: pos(),
        prompt: (document.getElementById('prompt') && document.getElementById('prompt').textContent) || '',
      };
      G.keys.KeyE = false;
      if (G.input) G.input.restHeld = false;

      return out;
    }, OX);

    console.log(JSON.stringify(R, null, 2));

    const noStand = (o, name) => check(o && !o.onTop && !o.standing,
      `B11 ${name} never stands on the water box top (${JSON.stringify(o)})`);
    noStand({ ...R.brookLid, onTop: R.brookLid && R.brookLid.standing }, 'brook lid teleport');
    noStand(R.brookHopMid, 'brook hop-spam from mid');
    noStand(R.brookHopDip, 'brook hop-spam from dip');
    noStand({ ...R.sluiceLid, onTop: R.sluiceLid && R.sluiceLid.standing }, 'sluice lid teleport');
    noStand(R.sluiceHopMid, 'sluice hop-spam from mid');
    noStand(R.sluiceHopDip, 'sluice hop-spam from dip');
    check(R.brookWalk && R.brookWalk.blocked,
      `B11 walking cannot cross the brook (maxZ=${R.brookWalk && R.brookWalk.maxZ}, end=${JSON.stringify(R.brookWalk && R.brookWalk.end)})`);
    check(R.sluiceWalk && R.sluiceWalk.blocked,
      `B11 walking cannot cross the sluice (maxZ=${R.sluiceWalk && R.sluiceWalk.maxZ}, end=${JSON.stringify(R.sluiceWalk && R.sluiceWalk.end)})`);

    check(R.brookJump && R.brookJump.maxZ >= 39 && R.brookJump.state === 'play',
      `Official brook jump still clears (maxZ=${R.brookJump && R.brookJump.maxZ}, end=${JSON.stringify(R.brookJump && R.brookJump.end)})`);
    check(R.sluiceJump && R.sluiceJump.maxZ >= 192 && R.sluiceJump.state === 'play',
      `Official sluice jump still clears (maxZ=${R.sluiceJump && R.sluiceJump.maxZ}, end=${JSON.stringify(R.sluiceJump && R.sluiceJump.end)})`);

    const aroundZ = R.ditchAround && R.ditchAround.end ? R.ditchAround.end[2] : -1;
    const aroundReachedBell = aroundZ >= 191.8 && Math.abs((R.ditchAround.end[0] || 0) + 7.5) < 1.5 && R.ditchAround.state === 'play';
    check(!aroundReachedBell,
      `B10 east bypass cannot walk to the bell (end=${JSON.stringify(R.ditchAround)})`);

    const westZ = R.ditchWest && R.ditchWest.end ? R.ditchWest.end[2] : -1;
    check(!(westZ >= 192 && R.ditchWest.state === 'play'),
      `B10 west x=-12.5 bypass cannot walk across the ditch (end=${JSON.stringify(R.ditchWest)})`);

    const clearLead = 0.41 - 3 / 160;
    const stopOk = R.rest && R.rest.stoppedF != null && Math.abs(R.rest.stoppedF - clearLead) < 0.03;
    check(R.rest && R.rest.gap > 3 && R.rest.canSkip && R.rest.started && stopOk && R.rest.stoppedF < 0.46,
      `B5 Hold Rest on L1 safe patch starts a sun skip and stops at Clear (~0.393) (rest=${JSON.stringify(R.rest)})`);

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length}${pageErrors.length ? ': ' + pageErrors[0] : ''})`);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount) {
    console.error(`\n${failCount} test(s) failed`);
    process.exit(1);
  }
  console.log('\nAll l1-v712 gates passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
