// Capture AFTER verification shots, perf numbers, per-beat shots, and Act 1-3 greyscale/evilTint probes for L1.
// Usage: node art/worlds/tools/shoot_l1.mjs [port]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('/workspace/lumen-assets/tools/package.json');
const puppeteer = require('puppeteer-core');

const PORT = process.argv[2] || '8811';
const OUT_DIR = '/workspace/lumen-worlds-wt/art/worlds/preview/shots';
fs.mkdirSync(OUT_DIR, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  protocolTimeout: 600000,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
  ],
});

const report = {
  perf: {},
  worldStats: {},
  probes: {},
  errors: [],
  shots: [],
};

async function openGame(q, viewport) {
  const page = await browser.newPage();
  const errs = [];
  page.on('console', m => {
    if (m.type() === 'error') errs.push(m.text());
  });
  page.on('pageerror', e => errs.push(e.message));
  await page.setViewport(viewport);
  await page.goto(`http://127.0.0.1:${PORT}/?capture&q=${q}`, { timeout: 240000 });
  await page.waitForFunction('window.__game && __game.startGame && __game.frame', { timeout: 240000 });
  await page.evaluate(() => {
    const G = window.__game;
    G.startGame(1);
    try { G.hideCard(); } catch (_) {}
    G.frame(12, true);
  });
  // Allow async WebP ground textures to finish loading cleanly
  await new Promise(r => setTimeout(r, 900));
  await page.evaluate(() => window.__game.frame(4, true));
  return { page, errs };
}

async function placeAndShoot(page, filename, cfg) {
  const res = await page.evaluate(c => {
    const G = window.__game;
    const W = G.world;
    const OX = W.def.origin[0], OZ = W.def.origin[1];
    window.__l1ActOverride = c.actOverride !== undefined ? c.actOverride : null;
    if (c.f != null) G.setTime(c.f);
    if (c.pos) G.teleport(OX + c.pos[0], c.pos[1], OZ + c.pos[2]);
    if (c.yaw != null) G.yaw = c.yaw;
    if (c.pitch != null) G.pitch = c.pitch;
    if (c.dist != null) G.dist = c.dist;
    G.frame(c.steps ?? 16, false);

    // Optional manual free-camera override (for high wide establishing view)
    if (c.camPos && c.camLook) {
      G.K.camera.position.set(OX + c.camPos[0], c.camPos[1], OZ + c.camPos[2]);
      G.K.camera.lookAt(OX + c.camLook[0], c.camLook[1], OZ + c.camLook[2]);
      G.K.camera.updateMatrixWorld(true);
    }

    // Optional live evilTint verification patch on grounded terrain (proves K.v7EvilTint.patch(groundMat) works)
    if (c.evilProbe && G.v7 && G.v7.evilTint) {
      const px = G.P.pos.x, pz = G.P.pos.z;
      const ex = OX + c.evilProbe.lx, ez = OZ + c.evilProbe.lz, er = c.evilProbe.r ?? 4.5;
      G.v7.evilTint.update(
        px, pz,
        (x, z, dtOff) => {
          const d = Math.hypot(x - ex, z - ez);
          if (dtOff === 0) return d < er ? 0.92 : 0;
          return d < er + 2.4 ? 0.85 : 0;
        },
        { rows: 24, threshold: 0.5, lead: 2.75 }
      );
      G.v7.evilTint.uniforms.uEvilRect.value.w = 1;
    } else if (G.v7 && G.v7.evilTint) {
      G.v7.evilTint.uniforms.uEvilRect.value.w = 0;
    }

    // Render without ticking update() again if custom cam or evilProbe is active
    if (c.camPos || c.evilProbe) {
      G.frame(0, true);
    } else {
      G.frame(2, true);
    }

    // Project 3D world probe points to 2D pixel coords for greyscale analysis
    const proj = {};
    if (c.probes) {
      const cam = G.K.camera;
      const T = G.K.THREE;
      const vw = window.innerWidth, vh = window.innerHeight;
      const v = new T.Vector3();
      const th = W.terrain;
      for (const [name, p] of Object.entries(c.probes)) {
        const wx = OX + p[0], wz = OZ + p[2];
        let wy = p[1];
        if (wy === 'ground' && th) {
          // Sample height from terrain
          const gx = Math.max(0, Math.min(th.size[0], (wx - th.origin[0]) / th.res));
          const gz = Math.max(0, Math.min(th.size[1], (wz - th.origin[1]) / th.res));
          const ix = Math.min(Math.floor(gx), th.size[0] - 1);
          const iz = Math.min(Math.floor(gz), th.size[1] - 1);
          const fx = gx - ix, fz = gz - iz, st = th.size[0] + 1, h = th.heights;
          const h00 = h[iz * st + ix], h10 = h[iz * st + ix + 1], h01 = h[(iz + 1) * st + ix], h11 = h[(iz + 1) * st + ix + 1];
          wy = fz >= fx ? h00 + (h11 - h01) * fx + (h01 - h00) * fz : h00 + (h10 - h00) * fx + (h11 - h10) * fz;
        }
        v.set(wx, wy, wz).project(cam);
        proj[name] = {
          x: Math.round((v.x * 0.5 + 0.5) * vw),
          y: Math.round((-v.y * 0.5 + 0.5) * vh),
          ndcZ: +v.z.toFixed(3),
          wy: +Number(wy).toFixed(2),
        };
      }
    }

    const info = G.info();
    const wStats = W._groundedWorld ? W._groundedWorld.stats : null;
    const act = W._groundedWorld ? W._groundedWorld.actState?.act : null;
    return { info, wStats, act, proj };
  }, cfg);

  const outPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: outPath });
  report.shots.push(filename);
  if (cfg.probes) report.probes[filename] = res.proj;
  console.log(`shot ${filename} | calls=${res.info.calls} tris=${res.info.tris} act=${res.act}`);
  return res;
}

// ------------------------------------------------ 1) Landscape 844x390 across low / mobile / high
for (const q of ['low', 'mobile', 'high']) {
  const { page, errs } = await openGame(q, { width: 844, height: 390 });

  // Exact start view (matching BEFORE baseline at startF = 0.10, pos = Dawn Shrine)
  const startRes = await placeAndShoot(page, `L1-start-${q}.png`, {
    pos: [0, 0, 4], yaw: Math.PI, pitch: 0.36, dist: 7.5, f: 0.10, steps: 20, actOverride: { progress: 0, pushback: 0 },
  });
  report.perf[q] = startRes.info;
  report.worldStats[q] = startRes.wStats;

  // Mid-level: Meadow Stone / Hedges vista
  await placeAndShoot(page, `L1-mid-${q}.png`, {
    pos: [0, 0, 118], yaw: Math.PI, pitch: 0.34, dist: 8.0, f: 0.38, steps: 14, actOverride: { progress: 0.5, pushback: 0 },
  });

  // Goal approach: Bloom sanctuary & First Bloom
  await placeAndShoot(page, `L1-goal-${q}.png`, {
    pos: [0, 0, 286], yaw: Math.PI, pitch: 0.32, dist: 8.5, f: 0.52, steps: 14, actOverride: { progress: 1.0, pushback: 0.4 },
  });

  // High wide establishing shot (mobile & high) showing grounded valley & zero voids to horizon
  if (q !== 'low') {
    await placeAndShoot(page, `L1-wide-${q}.png`, {
      pos: [0, 0, 80], f: 0.34, steps: 8, actOverride: { progress: 0, pushback: 0 },
      camPos: [-34, 28, -10], camLook: [4, 2, 130],
    });
  }

  // On Mobile & Low: Three-Act + Greyscale + EvilTint probe shots
  if (q === 'mobile' || q === 'low') {
    // Act 1 probe: facing +Z from z=52 (flat sunlit path, sunlit west bank slope, spine shade, W hedge ahead)
    await placeAndShoot(page, `L1-act1-probe-${q}.png`, {
      pos: [0, 0, 56], yaw: Math.PI, pitch: 0.38, dist: 8.5, f: 0.14, steps: 14,
      actOverride: { progress: 0.0, pushback: 0 },
      probes: {
        sunFlat: [0, 0, 65],
        sunSlope: [-4.0, 'ground', 62],
        shadeSpine: [0.5, 0, 52],
        wWall: [-1.0, 0.22, 74],
      },
    });
    // Act 2 probe: quiet red-violet Counter-Sun on horizon + meadow cloud shadow + bank slope
    await placeAndShoot(page, `L1-act2-probe-${q}.png`, {
      pos: [0, 0, 126], yaw: Math.PI, pitch: 0.24, dist: 8.0, f: 0.35, steps: 14,
      actOverride: { progress: 0.5, pushback: 0 },
      probes: {
        sunFlat: [-3.0, 0, 136],
        sunSlope: [-8.0, 'ground', 138],
        shadeCloud: [0.0, 0, 152],
      },
    });
    // Act 3 probe: opposing Counter-Sun + W wall + sunlit slope + LIVE evilTint patch on grounded terrain!
    await placeAndShoot(page, `L1-act3-probe-${q}.png`, {
      pos: [-5.5, 0, 246], yaw: Math.PI - 0.12, pitch: 0.30, dist: 8.2, f: 0.48, steps: 14,
      actOverride: { progress: 1.0, pushback: 0 },
      evilProbe: { lx: -4.5, lz: 257, r: 3.4 },
      probes: {
        sunFlat: [-7.5, 0, 253],
        sunSlope: [-12.0, 'ground', 256],
        evilGround: [-4.5, 0, 257],
        wWall: [0.0, 0.22, 258],
      },
    });
    // Act 3 Relieved (after lighting Bloom Lamp)
    if (q === 'mobile') {
      await placeAndShoot(page, `L1-act3-relieved-${q}.png`, {
        pos: [-5.5, 0, 246], yaw: Math.PI - 0.12, pitch: 0.24, dist: 8.2, f: 0.48, steps: 10,
        actOverride: { progress: 1.0, pushback: 1.0 },
      });
    }
  }

  // Per-beat Mobile screenshots (all 8 beats)
  if (q === 'mobile') {
    const beats = [
      ['beat1-move', [0, 0, 8], Math.PI, 0.34, 0.28, { progress: 0 }],
      ['beat2-jump', [0, 0, 28], Math.PI, 0.34, 0.28, { progress: 0 }],
      ['beat3-interact', [0, 0, 44], Math.PI, 0.32, 0.28, { progress: 0 }],
      ['beat4-lamps', [0, 0, 56], Math.PI, 0.34, 0.30, { progress: 0 }],
      ['beat5-shade', [0, 0, 64], Math.PI, 0.36, 0.14, { progress: 0 }],
      ['beat6-umbral', [4, 0, 74], Math.PI + 0.25, 0.36, 0.34, { progress: 0.15 }],
      ['beat7-clouds', [0, 0, 134], Math.PI, 0.30, 0.38, { progress: 0.5 }],
      ['beat7-tunnel', [0, 0, 192], Math.PI, 0.28, 0.74, { progress: 0.55 }],
      ['beat8-combine', [-5, 0, 244], Math.PI - 0.08, 0.30, 0.50, { progress: 1.0 }],
    ];
    for (const [id, pos, yaw, pitch, f, actOv] of beats) {
      await placeAndShoot(page, `L1-${id}-mobile.png`, {
        pos, yaw, pitch, dist: 8.0, f, steps: 10, actOverride: actOv,
      });
    }
  }

  if (errs.length) report.errors.push({ q, viewport: '844x390', errs: errs.slice(0, 8) });
  await page.close();
}

// ------------------------------------------------ 2) Portrait 412x915 (Mobile touch layout)
for (const q of ['low', 'mobile', 'high']) {
  const { page, errs } = await openGame(q, { width: 412, height: 915, isMobile: true, hasTouch: true });
  await placeAndShoot(page, `L1-portrait-start-${q}.png`, {
    pos: [0, 0, 4], yaw: Math.PI, pitch: 0.36, dist: 8.0, f: 0.10, steps: 16, actOverride: { progress: 0, pushback: 0 },
  });
  if (q !== 'high') {
    await placeAndShoot(page, `L1-portrait-mid-${q}.png`, {
      pos: [0, 0, 118], yaw: Math.PI, pitch: 0.34, dist: 8.0, f: 0.38, steps: 12, actOverride: { progress: 0.5, pushback: 0 },
    });
    await placeAndShoot(page, `L1-portrait-goal-${q}.png`, {
      pos: [0, 0, 286], yaw: Math.PI, pitch: 0.32, dist: 8.5, f: 0.52, steps: 12, actOverride: { progress: 1.0, pushback: 0.4 },
    });
  }
  if (errs.length) report.errors.push({ q, viewport: '412x915', errs: errs.slice(0, 8) });
  await page.close();
}

await browser.close();
const reportPath = path.join(OUT_DIR, 'report.json');
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log('DONE ->', reportPath);
if (report.errors.length) console.log('CONSOLE ERRORS:', JSON.stringify(report.errors, null, 2));
