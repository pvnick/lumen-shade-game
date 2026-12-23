// Live 3D flood-fill leave-one-out progression check for Level 2 (The Hushed Village).
// Reuses the verified live-collider flood logic (Pass 2 / verify-v45) with dependency-aware
// fixpoint beat evaluation so every puzzle beat is proved necessary and all 4 solved reach
// the Light Shrine approach, Shrine interior, and LP1..LP7.
// Usage: node scripts/village-3d-flood-check.mjs [--negative]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, launch, root } from './lib-browser.mjs';

function loadVillageConfig() {
  const levelPath = path.join(root, 'levels', 'village', 'level.json');
  const L = JSON.parse(fs.readFileSync(levelPath, 'utf8'));
  const [OX, OZ] = L.origin;
  const WALK = L.bounds.walkable;
  const LP_PTS = (L.lamps || []).slice(0, 7).map((l) => [l.x, l.z]);
  return { OX, OZ, WALK, LP_PTS };
}

export async function runVillage3dFloodCheck({ browser, url, negative = false }) {
  const tStart = performance.now();
  const cfg = loadVillageConfig();
  if (negative) {
    console.log('[levels] 3d-flood negative-test mode');
  }

  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('console: ' + m.text());
  });

  let raw;
  try {
    await page.goto(url + '?level=village&autoplay=1&capture&q=low', {
      waitUntil: 'load',
      timeout: 120000,
    });
    await page.waitForFunction(
      'window.__game && window.__game.state === "play" && window.__game.escort && window.__game.groundAt',
      { timeout: 120000 },
    );

    raw = await page.evaluate(({ OX, OZ, WALK, LP_PTS }) => {
      const g = window.__game;
      const K = g.K;
      const G = (x, z) => g.groundAt(OX + x, OZ + z);
      const boxes = K.boxes;
      const cyls = K.cyls;
      const ramps = K.ramps;
      const PR = g.P.r || 0.36;
      const STEP = 0.5;
      const X0 = -64;
      const X1 = 62;
      const Z0 = -50;
      const Z1 = 54;
      const NX = Math.round((X1 - X0) / STEP) + 1;
      const NZ = Math.round((Z1 - Z0) / STEP) + 1;
      const idx = (i, j) => j * NX + i;
      const lx = (i) => X0 + i * STEP;
      const lz = (j) => Z0 + j * STEP;
      const pip = (poly, x, z) => {
        let inside = false;
        for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
          const [xi, zi] = poly[i];
          const [xj, zj] = poly[j];
          if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) {
            inside = !inside;
          }
        }
        return inside;
      };

      // gate colliders (live)
      const near = (b, x, z, r) => Math.hypot(b.x - OX - x, b.z - OZ - z) < r;
      const trenchCols = boxes.filter((b) => near(b, 28, -6, 0.6) && b.hw > 3 && b.y1 > -100);
      const trenchGap = boxes.filter((b) => b.id === 'gateLine1_gap');
      const shrineCols = boxes.filter((b) => near(b, -26.75, 25.5, 0.6) && b.hd > 4 && b.y1 > -100);
      const southCols = boxes.filter((b) => near(b, -6, -14.25, 0.6) && b.hd > 2 && b.y1 > -100);
      const bridge = ramps[0];
      const bridgeBoxes = boxes.filter((b) => near(b, -1.8, 9.7, 0.6));
      const gateCols = {
        trench: trenchCols.length + trenchGap.length,
        trenchMain: trenchCols.length,
        trenchGap: trenchGap.length,
        shrine: shrineCols.length,
        south: southCols.length,
        bridgeBoxes: bridgeBoxes.length,
        ramps: ramps.length,
      };
      if (ramps.length < 1) {
        return { gateCols, states: [] };
      }

      const snap = (arr) => arr.map((b) => [b, b.y0, b.y1]);
      const saved = {
        trench: snap([...trenchCols, ...trenchGap]),
        shrine: snap(shrineCols),
        south: snap(southCols),
        bridgeBoxes: snap(bridgeBoxes),
        ramp: [bridge.ay, bridge.by],
      };
      const closeAll = (arr) => arr.forEach(([b, y0, y1]) => { b.y0 = y0; b.y1 = y1; });
      const openAll = (arr) => arr.forEach(([b]) => { b.y0 = -1e4; b.y1 = -1e4 + 1; });
      const brDy = saved.ramp[1] - saved.ramp[0];
      const setBridge = (solid) => {
        if (solid) {
          bridge.ay = 3.0;
          bridge.by = 3.0 + brDy;
        } else {
          bridge.ay = -1e4;
          bridge.by = -1e4 + brDy;
        }
      };

      // terrain heights + base blocked (bounds)
      const H = new Float32Array(NX * NZ);
      const base = new Uint8Array(NX * NZ);
      for (let j = 0; j < NZ; j++) {
        for (let i = 0; i < NX; i++) {
          const x = lx(i);
          const z = lz(j);
          H[idx(i, j)] = G(x, z);
          base[idx(i, j)] = pip(WALK, x, z) ? 0 : 1;
        }
      }

      const active = (b) => b.y1 > -1000;
      function colliderBlocked(x, z, support) {
        for (const b of boxes) {
          if (!active(b)) continue;
          if (b.y1 <= support + 0.35) continue; // steppable top
          if (b.y0 >= support + 1.7) continue; // overhead
          const px = OX + x - b.x;
          const pz = OZ + z - b.z;
          const ax = b.c * px - b.s * pz;
          const az = b.s * px + b.c * pz;
          const dx = Math.max(Math.abs(ax) - b.hw, 0);
          const dz = Math.max(Math.abs(az) - b.hd, 0);
          if (dx * dx + dz * dz < PR * PR) return true;
        }
        for (const c of cyls) {
          if (c.y1 !== undefined && c.y1 < -1000) continue;
          if (c.y1 !== undefined && c.y1 <= support + 0.35) continue;
          if (c.y0 !== undefined && c.y0 >= support + 1.7) continue;
          if (Math.hypot(OX + x - c.x, OZ + z - c.z) < c.r + PR) return true;
        }
        return false;
      }

      const tan50 = Math.tan((50 * Math.PI) / 180);
      function deckAt(x, z, solid) {
        if (!solid) return null;
        const px = OX + x - bridge.ax;
        const pz = OZ + z - bridge.az;
        const s = px * bridge.ux + pz * bridge.uz;
        if (s < -0.2 || s > bridge.len + 0.2) return null;
        if (Math.abs(-px * bridge.uz + pz * bridge.ux) > bridge.hw) return null;
        return bridge.ay + bridge.dy * Math.max(0, Math.min(1, s / bridge.len));
      }

      function flood(start, solid) {
        const blk = new Uint8Array(NX * NZ);
        const HH = new Float32Array(NX * NZ);
        const deck = new Uint8Array(NX * NZ);
        for (let j = 0; j < NZ; j++) {
          for (let i = 0; i < NX; i++) {
            const k = idx(i, j);
            const x = lx(i);
            const z = lz(j);
            const d = deckAt(x, z, solid);
            let sup = H[k];
            for (const b of boxes) {
              if (!active(b) || b.y1 <= sup) continue;
              const px = OX + x - b.x;
              const pz = OZ + z - b.z;
              const ax = b.c * px - b.s * pz;
              const az = b.s * px + b.c * pz;
              if (Math.abs(ax) <= b.hw + 0.05 && Math.abs(az) <= b.hd + 0.05) sup = b.y1;
            }
            if (d !== null && d > sup) sup = d;
            HH[k] = sup;
            deck[k] = d !== null ? 1 : 0;
            blk[k] = base[k] || (d === null && colliderBlocked(x, z, sup)) ? 1 : 0;
            if (d !== null) {
              // deck itself is walkable; only tall blockers crossing the deck block
              blk[k] = base[k] ? 1 : 0;
              for (const b of boxes) {
                if (!active(b) || b.y1 <= sup + 0.35 || b.y0 >= sup + 1.7) continue;
                const px = OX + x - b.x;
                const pz = OZ + z - b.z;
                const ax = b.c * px - b.s * pz;
                const az = b.s * px + b.c * pz;
                const dx = Math.max(Math.abs(ax) - b.hw, 0);
                const dz = Math.max(Math.abs(az) - b.hd, 0);
                if (dx * dx + dz * dz < PR * PR) {
                  blk[k] = 1;
                  break;
                }
              }
            }
          }
        }
        const seen = new Uint8Array(NX * NZ);
        const si = Math.round((start[0] - X0) / STEP);
        const sj = Math.round((start[1] - Z0) / STEP);
        const q = [idx(si, sj)];
        seen[q[0]] = 1;
        for (let h = 0; h < q.length; h++) {
          const k = q[h];
          const j = Math.floor(k / NX);
          const i = k % NX;
          const h0 = HH[k];
          for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
              if (!di && !dj) continue;
              const a = j + dj;
              const c = i + di;
              if (a < 0 || c < 0 || a >= NZ || c >= NX) continue;
              const kk = idx(c, a);
              if (seen[kk] || blk[kk]) continue;
              if (di && dj && (blk[idx(i + di, j)] || blk[idx(i, j + dj)])) continue;
              const lim = Math.max(0.35, tan50 * STEP * Math.hypot(di, dj));
              const dh = HH[kk] - h0;
              if (dh > lim) continue;
              if (-dh > lim && !(deck[kk] || deck[k])) continue;
              seen[kk] = 1;
              q.push(kk);
            }
          }
        }
        return { seen, blk, HH };
      }

      const reach = (F, p, r = 1.6, maxDy = 1.5) => {
        const ty = G(p[0], p[1]);
        for (let j = 0; j < NZ; j++) {
          for (let i = 0; i < NX; i++) {
            const k = idx(i, j);
            if (
              F.seen[k] &&
              Math.abs(F.HH[k] - ty) <= maxDy &&
              Math.hypot(lx(i) - p[0], lz(j) - p[1]) <= r
            ) {
              return true;
            }
          }
        }
        return false;
      };

      const PTS = {
        Shrine: [-14, 27.5],
        ShrineInterior: [-14, 36],
        Prism3: [28, 23],
        Prism2: [-21, 6],
        Brazier: [-36, -3],
        ShadeCart: [28, -14],
      };
      for (let i = 0; i < LP_PTS.length; i++) {
        PTS['LP' + (i + 1)] = LP_PTS[i];
      }

      const SPAWN = [g.P.pos.x - OX, g.P.pos.z - OZ];
      const ALLOWED = [
        ['no_puzzles', []],
        ['all_except_beat1', [2, 3, 4]],
        ['all_except_beat2', [1, 3, 4]],
        ['all_except_beat3', [1, 2, 4]],
        ['all_except_beat4', [1, 2, 3]],
        ['all_4_solved', [1, 2, 3, 4]],
      ];

      // Dependency-aware playthrough: a beat counts only if its trigger spot is reachable;
      // bridge solid only if beats 1 and 3 are both effective.
      const states = [];
      try {
        for (const [name, allowed] of ALLOWED) {
          const t0 = performance.now();
          let e = new Set();
          let F = null;
          for (let it = 0; it < 6; it++) {
            const trench = e.has(2);
            const bridgeSolid = e.has(1) && e.has(3);
            const beat4 = e.has(4);
            closeAll(saved.trench);
            closeAll(saved.shrine);
            closeAll(saved.south);
            if (trench) openAll(saved.trench);
            if (beat4) {
              openAll(saved.shrine);
              openAll(saved.south);
            }
            setBridge(bridgeSolid);
            F = flood(SPAWN, bridgeSolid);
            const n = new Set(e);
            if (allowed.includes(1) && reach(F, PTS.Brazier, 3.0)) n.add(1);
            if (allowed.includes(2) && reach(F, PTS.ShadeCart, 3.0)) n.add(2);
            if (allowed.includes(3) && e.has(1) && reach(F, PTS.Prism2, 2.5)) n.add(3);
            if (allowed.includes(4) && reach(F, PTS.Prism3, 2.5)) n.add(4);
            if (n.size === e.size) break;
            e = n;
          }
          const shrineApproach = reach(F, PTS.Shrine, 2.5);
          const shrineInterior = reach(F, PTS.ShrineInterior, 3.0);
          let lps = 0;
          const missingLps = [];
          for (let i = 1; i <= LP_PTS.length; i++) {
            if (reach(F, PTS['LP' + i], 2.5)) lps++;
            else missingLps.push('LP' + i);
          }
          let cells = 0;
          for (let k = 0; k < F.seen.length; k++) cells += F.seen[k];
          states.push({
            name,
            shrineApproach,
            shrineInterior,
            shrineReached: !!(shrineApproach || shrineInterior),
            lps,
            missingLps,
            effective: [...e].sort((a, b) => a - b),
            cells,
            ms: Math.round(performance.now() - t0),
          });
        }
      } finally {
        // Restore closed start state and unsolid bridge
        closeAll(saved.trench);
        closeAll(saved.shrine);
        closeAll(saved.south);
        setBridge(false);
      }

      return { gateCols, states };
    }, cfg);
  } finally {
    try {
      await page.close();
    } catch {}
  }

  const guardFailures = [];
  if (cfg.LP_PTS.length < 7) {
    guardFailures.push(`expected 7 LP lamps in levels/village/level.json, got ${cfg.LP_PTS.length}`);
  }
  if (!raw || raw.gateCols.ramps < 1) {
    guardFailures.push(`K.ramps.length=${raw ? raw.gateCols.ramps : 0} (< 1)`);
  }
  if (raw && raw.gateCols.shrine === 0) {
    guardFailures.push('shrine gate cols == 0');
  }
  if (raw && raw.gateCols.south === 0) {
    guardFailures.push('south ledge cols == 0');
  }
  if (raw && (raw.gateCols.trench === 0 || raw.gateCols.trenchMain === 0)) {
    guardFailures.push(`trench cols == 0 (main=${raw.gateCols.trenchMain}, gap=${raw.gateCols.trenchGap})`);
  }
  if (errs.length > 0) {
    guardFailures.push(`page/console errors: ${errs.join(' | ')}`);
  }

  const states = [];
  for (const s of (raw && raw.states) || []) {
    let statePass = false;
    let failReason = '';
    if (s.name === 'all_4_solved') {
      statePass = s.shrineApproach && s.shrineInterior && s.lps === 7;
      if (!statePass) {
        failReason =
          `expected shrine approach+interior and 7/7 LPs reachable, got ` +
          `approach=${s.shrineApproach} interior=${s.shrineInterior} lp1-7=${s.lps}/7` +
          (s.missingLps.length ? ` missing=[${s.missingLps.join(',')}]` : '');
      }
    } else if (negative && s.name === 'no_puzzles') {
      statePass = s.shrineReached;
      if (!statePass) {
        failReason = 'negative-test: expected shrine reachable in no_puzzles, got unreachable';
      }
    } else {
      statePass = !s.shrineApproach && !s.shrineInterior;
      if (!statePass) {
        failReason =
          `expected shrine approach and interior both unreachable, got ` +
          `approach=${s.shrineApproach} interior=${s.shrineInterior}`;
      }
    }

    const status = statePass ? 'PASS' : 'FAIL';
    const shrineStr = s.shrineReached ? 'reachable' : 'unreachable';
    const interiorStr = s.shrineInterior ? 'reachable' : 'unreachable';
    console.log(
      `[levels] 3d-flood ${status} village ${s.name} shrine=${shrineStr} interior=${interiorStr} lp1-7=${s.lps}/7 effective=[${s.effective.join(',')}] cells=${s.cells} (${s.ms} ms)`,
    );
    if (!statePass) {
      console.log(`[levels] 3d-flood FAIL village ${s.name}: ${failReason}`);
    }

    states.push({
      name: s.name,
      pass: statePass,
      shrineReached: s.shrineReached,
      shrineInterior: s.shrineInterior,
      lps: s.lps,
      effective: s.effective,
      cells: s.cells,
    });
  }

  for (const reason of guardFailures) {
    console.log(`[levels] 3d-flood FAIL village guard: ${reason}`);
  }

  const pass = guardFailures.length === 0 && states.length === 6 && states.every((s) => s.pass);
  const ms = Math.round(performance.now() - tStart);
  return { pass, ms, states };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const negative = process.argv.includes('--negative');
  const profileDir = `/tmp/ch-prof-village-3d-flood-${process.pid}`;
  let srv;
  let browser;
  try {
    const started = await startServer();
    srv = started.srv;
    browser = await launch('village-3d-flood', { userDataDir: profileDir });
    const res = await runVillage3dFloodCheck({ browser, url: started.url, negative });
    process.exitCode = res.pass ? 0 : 1;
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    console.error(`[levels] 3d-flood FAIL village error: ${msg}`);
    process.exitCode = 1;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {}
    }
    if (srv) {
      try {
        srv.closeAllConnections?.();
      } catch {}
      try {
        srv.close();
      } catch {}
    }
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {}
  }
}
