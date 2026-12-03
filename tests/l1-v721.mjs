#!/usr/bin/env node
// v7.2.1 L1 gates (LD af78c98 / CODER-L1 v7.1.4): Clear skip mark, wider
// driftCloudFront, act3RidgeGate. N6 / N7 / N9.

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
        if (window.__touch) { __touch.move.x = 0; __touch.move.y = 0; }
        G.step(1 / 30, 4);
      };
      const tp = (x, z) => {
        G.teleport(OX + x, G.groundAt(OX + x, z) + 0.05, z);
        G.P.vel.set(0, 0, 0);
        G.step(1 / 30, 3);
      };
      const pos = () => [+(G.P.pos.x - OX).toFixed(2), +G.P.pos.y.toFixed(2), +G.P.pos.z.toFixed(2), G.state];
      const frac = () => G.clockT / G.DAY;

      const driveTo = (x, z, opts = {}) => {
        const sprint = !!opts.sprint;
        const duty = opts.duty == null ? 1 : opts.duty;
        const touch = !!opts.touch;
        const jumpAt = opts.jumpAt;
        const maxSec = opts.maxSec ?? 16;
        let jumped = false, minM = G.meter, t = 0, i = 0, interacted = false;
        while (t < maxSec && G.state === 'play') {
          const q = G.P.pos;
          const dx = OX + x - q.x, dz = z - q.z;
          if (Math.hypot(dx, dz) < 0.6) break;
          G.yaw = Math.atan2(-dx, -dz);
          const on = duty >= 0.999 || ((i % 25) < Math.round(duty * 25));
          if (touch) {
            G.keys.KeyW = false;
            if (window.__touch) { __touch.move.x = 0; __touch.move.y = on ? -1 : 0; }
          } else {
            G.keys.KeyW = on;
            if (window.__touch) { __touch.move.x = 0; __touch.move.y = 0; }
          }
          G.keys.ShiftLeft = sprint;
          if (!jumped && jumpAt != null && q.z >= jumpAt && G.P.ground) { G.jump(); jumped = true; }
          if (opts.interact && !interacted) {
            const it = G.nearestInter && G.nearestInter();
            if (it) { G.press('interact'); interacted = true; }
          }
          G.step(1 / 30, 1);
          minM = Math.min(minM, G.meter);
          t += 1 / 30;
          i++;
        }
        G.keys.KeyW = false;
        G.keys.ShiftLeft = false;
        if (window.__touch) { __touch.move.x = 0; __touch.move.y = 0; }
        return { end: pos(), minM: +minM.toFixed(1), jumped, interacted, t: +t.toFixed(2), state: G.state, cause: G.deathCause, f: +frac().toFixed(3) };
      };

      const bellRoute = (f, mode) => {
        reset(f);
        G.world.sw[0] = 1;
        tp(-2, 184);
        const duty = mode === 'slow' ? 0.72 : 1;
        const sprint = mode === 'sprint';
        const touch = mode === 'touch';
        const a = driveTo(-7.5, 188, { duty, sprint, touch, jumpAt: 187, maxSec: 14 });
        const b = driveTo(-7.5, 192, { duty, sprint, touch, interact: true, maxSec: 6 });
        if (G.state === 'play' && G.nearestInter && G.nearestInter()) G.press('interact');
        G.step(1 / 30, 4);
        const c = driveTo(0, 207.5, { duty, sprint, touch, maxSec: 16 });
        const minM = Math.min(a.minM, b.minM, c.minM);
        const survived = G.state === 'play' && G.P.pos.z >= 207;
        return {
          f, mode, minM: +minM.toFixed(1), survived, state: G.state, cause: G.deathCause,
          z: +G.P.pos.z.toFixed(2), sw1: !!(G.world.sw && G.world.sw[1]),
          jumped: a.jumped || b.jumped,
        };
      };

      // ---- data actually took effect in-engine ----
      reset(0.36);
      const def = G.world.def || G.world;
      const marks = (def.marks || []).map(m => ({ f: m.f, label: m.label, go: m.go, labelR: m.labelR }));
      const zones = (def.zones || []);
      const front = zones.find(z => z.id === 'driftCloudFront');
      const ridge = zones.find(z => z.id === 'act3RidgeGate');
      const zlist = G.world.v7 && G.world.v7.zones;
      const ridgeZ = zlist && zlist.byId && zlist.byId.get && zlist.byId.get('act3RidgeGate');
      const frontZ = zlist && zlist.byId && zlist.byId.get && zlist.byId.get('driftCloudFront');
      const clipWarnings = (zlist && zlist.clipWarnings) || [];
      const trigs = def.triggers || [];
      const tutDrift = (trigs.find(t => t.id === 'tut_drift') || {}).desktop || '';
      const tutLee = (trigs.find(t => t.id === 'tut_lee') || {}).desktop || '';
      const hitAt = (x, z, f) => {
        G.setTime(f);
        G.step(1 / 30, 2);
        const gy = G.groundAt(OX + x, z);
        const p = { x: OX + x, y: gy + 0.5, z };
        const hit = G.world.v7.zoneAt(p, G.clockT, G.world.sw);
        const gate = G.world.v7.zones.evalZoneHit('act3RidgeGate', p, G.clockT, G.world.sw);
        return { hit: hit && (hit.hit || hit), zoneId: hit && hit.zoneId, gate };
      };
      const probeVeil = (f) => {
        G.setTime(f);
        G.step(1 / 30, 4);
        const veils = [];
        (G.world.group || G.world.scene || { traverse() {} }).traverse(o => { if (o.name === 'UmbralBand_Veil') veils.push(o); });
        let uF = null, gateVerts = 0, gateOn = 0;
        for (const v of veils) {
          const uf = v.material && v.material.uniforms && v.material.uniforms.uF;
          if (uf) uF = uf.value;
          const aWin = v.geometry && v.geometry.getAttribute('aWin');
          if (!aWin) continue;
          for (let i = 0; i < aWin.count; i++) {
            const w0 = aWin.getX(i), w1 = aWin.getY(i);
            if (w0 < -0.5) continue;
            if (Math.abs(w0 - 0) < 1e-6 && Math.abs(w1 - 0.52) < 1e-6) {
              gateVerts++;
              const cur = (uf && uf.value);
              if (cur != null && cur >= w0 && cur <= w1) gateOn++;
            }
          }
        }
        const nRidge = (def.zones || []).filter(z => z.id === 'act3RidgeGate').length
          + ((zlist && zlist.list) ? zlist.list.filter(z => z.id === 'act3RidgeGate').length : 0);
        return {
          f: +frac().toFixed(4), uF, visKind: ridgeZ && ridgeZ.visKind,
          ownFx: !!(ridgeZ && ridgeZ.fxObj), nVeils: veils.length,
          gateVerts, gateOn, nRidgeDef: (def.zones || []).filter(z => z.id === 'act3RidgeGate').length,
        };
      };
      const data = {
        marks,
        frontMech: (front && front.mech) || (frontZ && frontZ.mech) || (frontZ && frontZ.raw && frontZ.raw.mech) || null,
        ridge: ridge && { id: ridge.id, kind: ridge.kind, windows: ridge.windows, shape: ridge.shape },
        ridgeVisKind: ridgeZ && ridgeZ.visKind,
        ridgeWindows: ridgeZ && ridgeZ.windows,
        clipWarnings,
        tutDrift, tutLee,
        ridgeHit045: hitAt(0, 241, 0.45),
        ridgeHit053: hitAt(0, 241, 0.53),
        veil045: probeVeil(0.45),
        veil053: probeVeil(0.53),
      };

      // ---- N6: skip from several start f stops at ~0.393; leave for the bell and live ----
      const skipFrom = (f) => {
        reset(f);
        tp(-2, 184);
        G.step(1 / 30, 6);
        const gap0 = G.nextGoGap;
        const can = G.canNonLampSunSkip();
        G.keys.KeyE = true;
        if (G.input) G.input.restHeld = true;
        G.press('rest');
        let stoppedF = null;
        for (let i = 0; i < 120; i++) {
          G.step(1 / 30, 1);
          if (!G.waiting && !G.sunSkip) { stoppedF = frac(); break; }
        }
        G.keys.KeyE = false;
        if (G.input) G.input.restHeld = false;
        return { f, gap0: +(+gap0).toFixed(2), can, stoppedF: stoppedF != null ? +stoppedF.toFixed(4) : null, waiting: !!G.waiting };
      };
      const n6skips = [0.336, 0.361, 0.386].map(skipFrom);
      // leave from the last skip (~0.393) for the bell
      const leaveF = n6skips[1] && n6skips[1].stoppedF;
      let n6leave = null;
      if (leaveF) {
        // already at patch after skipFrom(0.361); re-run stop then walk
        reset(leaveF);
        G.world.sw[0] = 1;
        tp(-2, 184);
        const a = driveTo(-7.5, 188, { jumpAt: 187, maxSec: 12 });
        const b = driveTo(-7.5, 192, { interact: true, maxSec: 6 });
        if (G.state === 'play' && G.nearestInter && G.nearestInter()) G.press('interact');
        G.step(1 / 30, 6);
        n6leave = {
          fromF: +leaveF.toFixed(4),
          minM: +Math.min(a.minM, b.minM, G.meter).toFixed(1),
          state: G.state, cause: G.deathCause, z: +G.P.pos.z.toFixed(2),
          sw1: !!(G.world.sw && G.world.sw[1]),
          survived: G.state === 'play' && (G.P.pos.z >= 191.5 || !!(G.world.sw && G.world.sw[1])),
        };
      }

      // ---- N7: sweep walk / slow departure window (minM >= 31) ----
      const sweep = (mode, f0, f1, step) => {
        const hits = [];
        for (let f = f0; f <= f1 + 1e-9; f = +(f + step).toFixed(4)) {
          hits.push(bellRoute(f, mode));
        }
        const good = hits.filter(h => h.survived && h.minM >= 31);
        const width = good.length ? +((good[good.length - 1].f - good[0].f) * 160).toFixed(1) : 0;
        return {
          mode,
          first: good[0] ? good[0].f : null,
          last: good.length ? good[good.length - 1].f : null,
          widthS: width,
          n: good.length,
          sample: hits,
        };
      };
      // slightly coarser than LD's 0.0025 so the suite stays short
      const n7walk = sweep('walk', 0.3575, 0.48, 0.0075);
      const n7slow = sweep('slow', 0.3575, 0.46, 0.0075);
      const n7touch = bellRoute(0.40, 'touch');

      // ---- N9: sprint from Crestwatch at 0.42 / 0.47 / 0.485 dies; careful from lee at 0.515 lives ----
      const ridgeRun = (f, x, z0, sprint, zAim) => {
        reset(f);
        G.world.sw[0] = 1;
        G.world.sw[1] = 1;
        tp(x, z0);
        const r = driveTo(x, zAim, { sprint, maxSec: 18 });
        return {
          f, x, sprint, minM: r.minM, state: r.state, cause: r.cause,
          z: +G.P.pos.z.toFixed(2), died: G.state === 'dead',
          passed: (G.state === 'play' || G.state === 'levelwon') && G.P.pos.z >= 245.5,
        };
      };
      const n9sprint = [0.42, 0.47, 0.485].map(f => ridgeRun(f, 0, 210, true, 252));
      const n9careful = ridgeRun(0.515, 0, 229, false, 252);
      const solver = G.solve(G.level, { margin: 25 });
      const n9solver = { ok: !!solver.ok, tEnd: solver.tEnd, minM: solver.minMeter || solver.minM };

      return { data, n6skips, n6leave, n7walk, n7slow, n7touch, n9sprint, n9careful, n9solver };
    }, OX);

    console.log(JSON.stringify(R, null, 2));

    const d = R.data || {};
    const clear = (d.marks || []).find(m => m.label === 'Clear');
    const crossing = (d.marks || []).find(m => m.label === 'Crossing');
    const east = (d.marks || []).find(m => m.label === 'East Ridge');
    const lee = (d.marks || []).find(m => m.label === 'Lee');
    const go = (d.marks || []).find(m => m.label === 'Go');
    check(clear && clear.f === 0.41 && clear.go === true && crossing && crossing.go === true && east && east.go === false && lee && lee.go === true && lee.labelR === 24 && go && go.go === true && go.labelR === 15,
      `Marks include Clear 0.41 go:true and explicit go flags (marks=${JSON.stringify(d.marks)})`);
    const fm = d.frontMech || {};
    check(fm.len === 16 && fm.period === 32 && fm.phase === 22 && fm.speed === 2,
      `In-engine driftCloudFront is len 16 / period 32 / phase 22 / speed 2 (${JSON.stringify(fm)})`);
    check(d.ridge && d.ridge.kind === 'wall' && JSON.stringify(d.ridge.windows) === '[[0,0.52]]' && d.ridgeVisKind === 'merged-window-band',
      `act3RidgeGate is a windowed wall merged into the shared umbralBand (${JSON.stringify({ ridge: d.ridge, vis: d.ridgeVisKind })})`);
    check((d.clipWarnings || []).length === 0,
      `keepPlateauRuns did not clip act3RidgeGate or any static lethal wall (${JSON.stringify(d.clipWarnings)})`);
    check(d.ridgeHit045 && d.ridgeHit045.gate === 'wall' && d.ridgeHit045.hit === 'wall',
      `act3RidgeGate is lethal at f=0.45 (${JSON.stringify(d.ridgeHit045)})`);
    check(d.ridgeHit053 && d.ridgeHit053.gate !== 'wall',
      `act3RidgeGate is gone after Go at f=0.53 (${JSON.stringify(d.ridgeHit053)})`);
    check(d.veil045 && d.veil045.nRidgeDef === 1 && !d.veil045.ownFx,
      `exactly one act3RidgeGate zone and no second window-band-fx veil (${JSON.stringify({ a: d.veil045, b: d.veil053 })})`);
    check(d.veil045 && d.veil045.gateVerts > 0 && d.veil045.gateOn === d.veil045.gateVerts && d.veil045.uF != null && d.veil045.uF > 0.44 && d.veil045.uF < 0.47,
      `ridge-gate veil verts are on at f=0.45 (${JSON.stringify(d.veil045)})`);
    check(d.veil053 && d.veil053.gateVerts > 0 && d.veil053.gateOn === 0 && d.veil053.uF != null && d.veil053.uF > 0.52,
      `ridge-gate veil verts are discarded after f=0.52 (${JSON.stringify(d.veil053)})`);
    check(/Clear mark/.test(d.tutDrift || '') && /ink ahead lifts/.test(d.tutLee || ''),
      `tut_drift / tut_lee text updated (${JSON.stringify({ d: d.tutDrift, l: d.tutLee })})`);

    const stops = (R.n6skips || []).map(s => s.stoppedF);
    const allNear = stops.length === 3 && stops.every(s => s != null && Math.abs(s - 0.393) < 0.01);
    check(allNear,
      `N6 Hold Rest from 0.336/0.361/0.386 stops at ~0.393 (${JSON.stringify(R.n6skips)})`);
    check(R.n6leave && R.n6leave.survived && R.n6leave.state === 'play',
      `N6 leaving for the bell from ~0.393 survives (${JSON.stringify(R.n6leave)})`);

    check(R.n7slow && R.n7slow.widthS >= 8,
      `N7 slow (72% W) minM>=31 window is much wider than v7.1.3's 2.4 s (got ${R.n7slow && R.n7slow.widthS} s, ${R.n7slow && R.n7slow.first}–${R.n7slow && R.n7slow.last})`);
    check(R.n7walk && R.n7walk.widthS >= 10,
      `N7 walk minM>=31 window is wide (got ${R.n7walk && R.n7walk.widthS} s, ${R.n7walk && R.n7walk.first}–${R.n7walk && R.n7walk.last})`);
    check(R.n7touch && R.n7touch.survived && R.n7touch.minM >= 31,
      `N7 touch-driven departure at f=0.40 survives with minM>=31 (${JSON.stringify(R.n7touch)})`);

    const sprintsDie = (R.n9sprint || []).every(r => r.died);
    check(sprintsDie,
      `N9 sprint from Crestwatch at f 0.42/0.47/0.485 dies at the ridge gate (${JSON.stringify(R.n9sprint)})`);
    check(R.n9careful && R.n9careful.passed && !R.n9careful.died,
      `N9 careful leave from the lee at f=0.515 still clears the ridge (${JSON.stringify(R.n9careful)})`);
    check(R.n9solver && R.n9solver.ok,
      `N9 careful solver still wins (tEnd=${R.n9solver && R.n9solver.tEnd}, minM=${R.n9solver && R.n9solver.minM})`);

    check(pageErrors.length === 0, `Zero pageerrors (${pageErrors.length}${pageErrors.length ? ': ' + pageErrors[0] : ''})`);
  } finally {
    await browser.close();
    srv.server.close();
  }

  if (failCount) {
    console.error(`\n${failCount} test(s) failed`);
    process.exit(1);
  }
  console.log('\nAll l1-v721 gates passed');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
