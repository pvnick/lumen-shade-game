// Capture AFTER verification shots, perf numbers, sight-line checks, per-beat shots,
// and Act 1-3 + Resolve greyscale/evilTint probes for L1 (against LD's final L1.json).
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
    const gAt = (lx, lz) => (W.terrain && W.terrain.groundAt) ? W.terrain.groundAt(OX + lx, OZ + lz) : 0;

    window.__l1ActOverride = c.actOverride !== undefined ? c.actOverride : null;
    if (c.f != null) G.setTime(c.f);
    if (c.pos) {
      const py = c.pos[1] === 'ground' ? gAt(c.pos[0], c.pos[2]) : c.pos[1];
      G.teleport(OX + c.pos[0], py, OZ + c.pos[2]);
    }
    if (c.yaw != null) G.yaw = c.yaw;
    if (c.pitch != null) G.pitch = c.pitch;
    if (c.dist != null) G.dist = c.dist;
    G.frame(c.steps ?? 14, false);

    // Optional manual free-camera override (for wide establishing or west-horizon Counter-Sun check)
    if (c.camPos && c.camLook) {
      const cy = c.camPos[1] === 'ground+eye' ? gAt(c.camPos[0], c.camPos[2]) + 1.8 : c.camPos[1];
      const ly = c.camLook[1] === 'ground+1' ? gAt(c.camLook[0], c.camLook[2]) + 1.0 : c.camLook[1];
      G.K.camera.position.set(OX + c.camPos[0], cy, OZ + c.camPos[2]);
      G.K.camera.lookAt(OX + c.camLook[0], ly, OZ + c.camLook[2]);
      G.K.camera.updateMatrixWorld(true);
    }

    // Live evilTint verification on grounded terrain (proves K.v7EvilTint.patch(groundMat) works on Mobile/Low)
    if (c.evilProbe && G.v7 && G.v7.evilTint) {
      const px = G.P.pos.x, pz = G.P.pos.z;
      const ex = OX + c.evilProbe.lx, ez = OZ + c.evilProbe.lz, er = c.evilProbe.r ?? 4.2;
      G.v7.evilTint.update(
        px, pz,
        (x, z, dtOff) => {
          const d = Math.hypot(x - ex, z - ez);
          if (dtOff === 0) return d < er ? 0.92 : 0;
          return d < er + 2.4 ? 0.85 : 0;
        },
        { rows: 24, threshold: 0.26, lead: 2.75 }
      );
      G.v7.evilTint.uniforms.uEvilRect.value.w = 1;
    } else if (G.v7 && G.v7.evilTint && !c.keepLiveEvil) {
      G.v7.evilTint.uniforms.uEvilRect.value.w = 0;
    }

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
      for (const [name, p] of Object.entries(c.probes)) {
        const wx = OX + p[0], wz = OZ + p[2];
        let wy = p[1];
        if (wy === 'ground') wy = gAt(p[0], p[2]);
        else if (typeof wy === 'string' && wy.startsWith('ground+')) wy = gAt(p[0], p[2]) + parseFloat(wy.slice(7));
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
    const actSt = W._groundedWorld ? W._groundedWorld.actState : null;
    return {
      info,
      wStats,
      act: actSt?.act ?? null,
      beat: actSt?.beatId ?? null,
      csMode: actSt?.counterSunMode ?? null,
      proj,
    };
  }, cfg);

  const outPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: outPath });
  report.shots.push(filename);
  if (cfg.probes) report.probes[filename] = res.proj;
  console.log(`shot ${filename.padEnd(32)} | calls=${String(res.info.calls).padStart(3)} tris=${String(res.info.tris).padStart(6)} act=${res.act} beat=${res.beat} cs=${res.csMode}`);
  return res;
}

// ------------------------------------------------ 1) Landscape 844x390 across low / mobile / high
for (const q of ['low', 'mobile', 'high']) {
  const { page, errs } = await openGame(q, { width: 844, height: 390 });

  // Start view: Dawn Shrine meadow vista (slightly forward of shrine pillar so camera never clips pillar)
  const startRes = await placeAndShoot(page, `L1-start-${q}.png`, {
    pos: [1.4, 'ground', 12.6], yaw: Math.PI - 0.14, pitch: 0.24, dist: 7.4, f: 0.08, steps: 18,
    actOverride: 'b1_dawn',
  });
  report.perf[q] = startRes.info;
  report.worldStats[q] = startRes.wStats;

  // Mid-level: Bramble Meadow / Umbral hedges + moving clouds (Act 2)
  await placeAndShoot(page, `L1-mid-${q}.png`, {
    pos: [1.5, 'ground', 140], yaw: Math.PI - 0.08, pitch: 0.28, dist: 8.2, f: 0.34, steps: 14,
    actOverride: 'b4_creeping_dark',
  });

  // Goal approach: Two-Sun Basin -> Bloom Knoll & First Bloom (Act 3)
  await placeAndShoot(page, `L1-goal-${q}.png`, {
    pos: [0, 'ground', 238], yaw: Math.PI, pitch: 0.22, dist: 8.5, f: 0.48, steps: 14,
    actOverride: 'b5_gaze_opens',
  });

  // High wide establishing shot (mobile & high) showing full grounded valley & zero voids to horizon
  if (q !== 'low') {
    await placeAndShoot(page, `L1-wide-${q}.png`, {
      pos: [0, 'ground', 82], f: 0.16, steps: 8, actOverride: 'b1_dawn',
      camPos: [-32, 34, -8], camLook: [2, 2, 130],
    });
  }

  // On Mobile & Low: Three-Act + Resolve + Greyscale + EvilTint probe shots
  if (q === 'mobile' || q === 'low') {
    // Act 1 probe: Stile Yard — sunlit flat path, sunlit west bank slope (~18 deg), cairnEave ordinary shade
    await placeAndShoot(page, `L1-act1-probe-${q}.png`, {
      pos: [1.5, 'ground', 65], yaw: Math.PI + 0.12, pitch: 0.30, dist: 8.2, f: 0.12, steps: 14,
      actOverride: 'b1_dawn',
      probes: {
        sunFlat: [0.0, 'ground', 76],
        sunSlope: [-14.0, 'ground', 77],
        shadeCairn: [3.6, 'ground', 71],
      },
    });
    // Act 2 probe: Stile Lamp -> Spine Hollow (quiet rise smudge, spineWall shade, sunlit west lane, west slope)
    await placeAndShoot(page, `L1-act2-probe-${q}.png`, {
      pos: [-2.2, 'ground', 86], yaw: Math.PI - 0.12, pitch: 0.26, dist: 8.2, f: 0.25, steps: 14,
      actOverride: 'b3_quiet_rise',
      probes: {
        sunFlat: [-3.2, 'ground', 98],
        sunSlope: [-12.0, 'ground', 100],
        shadeSpine: [1.0, 'ground', 96],
      },
    });
    // Act 2b probe: Bramble Meadow (sunlit path + sunlit slope + umbralIntro W wall)
    await placeAndShoot(page, `L1-act2-umbral-${q}.png`, {
      pos: [2.2, 'ground', 137], yaw: Math.PI + 0.10, pitch: 0.32, dist: 8.2, f: 0.34, steps: 14,
      actOverride: 'b4_creeping_dark',
      probes: {
        sunFlat: [4.5, 'ground', 146],
        sunSlope: [16.5, 'ground', 150],
        // Slab top is ground+0.12 (visY=groundAt, h=0.20 starting at ground-0.08). ground+0.10 sits on the opaque top face. Do not use a 9x9 sample — the slab is often only ~10 px tall.
        wWall: [-2.5, 'ground+0.10', 144],
      },
    });
    // Act 3 probe: Two-Sun Basin (past Crestwatch Lamp post!) — full Counter-Sun + live evilTint + W wall + sunlit slope
    await placeAndShoot(page, `L1-act3-probe-${q}.png`, {
      pos: [0.5, 'ground', 214], yaw: Math.PI + 0.08, pitch: 0.28, dist: 7.8, f: 0.46, steps: 14,
      actOverride: 'b5_gaze_opens',
      evilProbe: { lx: 2.5, lz: 223, r: 3.4 },
      probes: {
        sunFlat: [-4.5, 'ground', 223],
        sunSlope: [-16.0, 'ground', 227],
        evilGround: [2.5, 'ground', 223],
        wWall: [-1.5, 'ground+0.10', 220],
      },
    });
    // Act 3 Relight Resolve: First Bloom golden pulse + 30% cleared fog + Counter-Sun parked low-west
    if (q === 'mobile') {
      await placeAndShoot(page, `L1-act3-resolve-${q}.png`, {
        pos: [0, 'ground', 244], yaw: Math.PI - 0.35, pitch: 0.16, dist: 8.5, f: 0.54, steps: 14,
        actOverride: 'b6_relight_resolve',
      });
      // Explicit Counter-Sun low-west horizon shot from Two-Sun Basin looking WNW
      await placeAndShoot(page, `L1-countersun-west-${q}.png`, {
        pos: [0, 'ground', 226], yaw: Math.PI * 0.5 + 0.15, pitch: 0.06, dist: 7.5, f: 0.46, steps: 12,
        actOverride: 'b5_gaze_opens',
      });
    }
  }

  // Per-beat & sight-line Mobile screenshots (all tutorial beats + 3 sight-line verifications)
  if (q === 'mobile') {
    const beats = [
      // Sight lines to First Bloom from z=10, z=82, z=210 (offset slightly off lamp post so horizon + golden beacon clearly in frame)
      ['sightline-z10',    [1.6, 'ground', 10.5], Math.PI - 0.08, 0.12, 0.08, 'b1_dawn'],
      ['sightline-z82',    [1.4, 'ground', 83.0], Math.PI - 0.06, 0.12, 0.25, 'b3_quiet_rise'],
      ['sightline-z210',   [1.4, 'ground', 211.5], Math.PI - 0.05, 0.12, 0.46, 'b5_gaze_opens'],
      // Tutorial beats 1..7 + Combination puzzles 1..3
      ['beat1-move',       [1.4, 'ground', 12.6], Math.PI - 0.14, 0.24, 0.08, 'b1_dawn'],
      ['beat2-jump',       [0, 'ground', 31],   Math.PI, 0.30, 0.12, 'b1_dawn'],
      ['beat3-interact',   [0, 'ground', 54],   Math.PI, 0.28, 0.14, 'b1_dawn'],
      ['beat4-lamps',      [1.2, 'ground', 79], Math.PI - 0.08, 0.26, 0.25, 'b3_quiet_rise'],
      ['beat5-shade',      [-2, 'ground', 96],  Math.PI, 0.30, 0.28, 'b3_quiet_rise'],
      ['beat6-umbral',     [2, 'ground', 138],  Math.PI, 0.32, 0.34, 'b4_creeping_dark'],
      ['beat7-clouds',     [0, 'ground', 156],  Math.PI, 0.30, 0.36, 'b4_creeping_dark'],
      ['puzzle2-sluice',   [-2, 'ground', 184], Math.PI + 0.18, 0.30, 0.40, 'b4_creeping_dark'],
      ['puzzle3-twosuns',  [0.5, 'ground', 214], Math.PI, 0.26, 0.46, 'b5_gaze_opens'],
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
    pos: [1.4, 'ground', 12.6], yaw: Math.PI - 0.14, pitch: 0.24, dist: 7.8, f: 0.08, steps: 14, actOverride: 'b1_dawn',
  });
  if (q !== 'high') {
    await placeAndShoot(page, `L1-portrait-mid-${q}.png`, {
      pos: [0, 'ground', 138], yaw: Math.PI, pitch: 0.28, dist: 8.2, f: 0.34, steps: 12, actOverride: 'b4_creeping_dark',
    });
    await placeAndShoot(page, `L1-portrait-goal-${q}.png`, {
      pos: [0, 'ground', 238], yaw: Math.PI, pitch: 0.24, dist: 8.5, f: 0.48, steps: 12, actOverride: 'b5_gaze_opens',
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
