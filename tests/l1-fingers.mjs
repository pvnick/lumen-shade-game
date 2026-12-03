#!/usr/bin/env node
// l1-shade-fingers gates: drawn == drain, fingers never pass through objects, linger telegraph / dodge / close,
// hold spots never grabbed, Stile cutscene plays once, locks Foto, is skippable, and arms the fingers.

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

async function openPage(browser, srv, extra = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  await page.goto(`${srv.url}?fast&norender&autoplay&q=low&level=v7-first-light${extra}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!(window.__game && __game.step), null, { timeout: 90000 });
  return { page, pageErrors };
}

async function main() {
  const srv = await serve(ROOT);
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
  });
  try {
    const { page, pageErrors } = await openPage(browser, srv);
    const R = await page.evaluate((OX) => {
      const G = __game;
      const reset = (f) => { G.enter(1); G.hideCard(); G.setTime(f); for (const k in G.keys) G.keys[k] = false; G.step(1 / 30, 3); };
      const tp = (x, z) => { G.teleport(OX + x, G.groundAt(OX + x, z) + 0.05, z); G.P.vel.set(0, 0, 0); G.step(1 / 30, 1); };
      const inTri = (t, i, x, z) => {
        const ax = t[i], az = t[i + 1], bx = t[i + 2], bz = t[i + 3], cx = t[i + 4], cz = t[i + 5];
        const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
        return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
      };
      const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const tt = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0; return Math.hypot(px - ax - dx * tt, pz - az - dz * tt); };
      const edgeDist = (t, x, z) => { let m = 1e9; for (let i = 0; i < t.length; i += 6) for (let e = 0; e < 3; e++) { const a = i + 2 * e, b = i + 2 * ((e + 1) % 3); m = Math.min(m, segDist(x, z, t[a], t[a + 1], t[b], t[b + 1])); } return m; };
      const drawnHit = (t, x, z) => { for (let i = 0; i < t.length; i += 6) if (inTri(t, i, x, z)) return true; return false; };
      let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

      reset(0.55);
      const W = G.world, F = W.fingers;
      const out = { hasFingers: !!F };
      if (!F) return out;
      const fingerZoneIds = new Set(W.v7.zones.list.filter(z => z.shape && z.shape.type === 'tris' && z.id !== 'hedgeSunShade').map(z => z.id));   // the hedges' baseline shade has its own drawn == drain check (tests/l1-two-sun.mjs)
      out.fingerZones = [...fingerZoneIds];
      out.oldWallBoxesGone = ['umbralIntro', 'act3UmbralS', 'act3UmbralN'].every(id => { const z = W.v7.zones.list.find(q => q.id === id); return z && z.shape.type === 'tris' && z.kind === 'shade'; });

      // 1. By construction: the GPU buffer holds exactly the zone triangles (static part, same order)
      const drawn = F.drawnTris();
      let k = 0, maxErr = 0, zoneTriVerts = 0;
      const parts = F.parts();
      for (const part of parts) {
        const z = W.v7.zones.list.find(q => q.id === part.id);
        for (let i = 0; i < part.tris.length; i++) maxErr = Math.max(maxErr, Math.abs(part.tris[i] - z.shape.tris[i]));
        const zt = z.shape.tris;
        zoneTriVerts += zt.length / 2;
        for (let i = 0; i < zt.length; i++, k++) maxErr = Math.max(maxErr, Math.abs(zt[i] - drawn[k]));
      }
      out.staticBuffer = { zoneTriVerts, drawnVerts: drawn.length / 2, maxErr };

      // 2. Sampled: drawn == drain (static hands) over the hands' bboxes + 1.5 m
      const sample = (label, n, getDrawn, isDrain, box) => {
        let agree = 0, mismatch = [], skipped = 0, boundary = 0;
        for (let i = 0; i < n; i++) {
          const x = box[0] + rnd() * (box[2] - box[0]), z = box[1] + rnd() * (box[3] - box[1]);
          const d = getDrawn(x, z), r = isDrain(x, z);
          if (r === 'skip') { skipped++; continue; }
          if (d === r) agree++;
          else if (edgeDist(drawn, x, z) < 0.005) boundary++;   // on a triangle edge to the millimetre: float rounding, not a visible difference
          else if (mismatch.length < 6) mismatch.push([+x.toFixed(2), +z.toFixed(2), d, r]);
        }
        return { label, agree, mismatch, skipped, boundary };
      };
      const zoneDrain = (x, z) => {
        const p = { x: OX + x, y: G.groundAt(OX + x, z) + 0.5, z };
        const h = W.v7.zoneAt(p, G.clockT, W.sw);
        if (h && !fingerZoneIds.has(h.zoneId)) return 'skip';   // another zone (hedge / cloud front / ridge) owns this point
        return !!(h && h.hit === 'shade');
      };
      out.staticSamples = [];
      for (const part of parts) {
        const t = part.tris; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
        for (let i = 0; i < t.length; i += 2) { x0 = Math.min(x0, t[i]); x1 = Math.max(x1, t[i]); z0 = Math.min(z0, t[i + 1]); z1 = Math.max(z1, t[i + 1]); }
        out.staticSamples.push(sample(part.id, 4000, (x, z) => drawnHit(drawn, x, z), zoneDrain, [x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5]));
      }

      // 3. Never through objects: every drawn triangle (vertices, edge midpoints, centroid, random interior points)
      //    vs the level's own blockers read independently: def.walls (>= 0.5 m), hedge boxes, water colBoxes, every
      //    collision cylinder (trunks, lamp posts), lamp wards. Also vs the fingers' own obstacle set (rocks, hold spots).
      const def = W.def;
      const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const tt = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0; return Math.hypot(px - ax - dx * tt, pz - az - dz * tt); };
      const indep = [];
      for (const wl of def.walls) if ((wl.height ?? 1) >= 0.5) for (const s of wl.segments) indep.push((x, z) => segD(x, z, s[0], s[1], s[2], s[3]) < (wl.thick ?? 1) / 2 ? wl.id : null);
      for (const zn of def.zones) if (/^hedge|^driftHedge/.test(zn.id) && zn.shape.type === 'box') indep.push((x, z) => Math.abs(x - zn.shape.x) < zn.shape.w / 2 && Math.abs(z - zn.shape.z) < zn.shape.d / 2 ? zn.id : null);
      for (const b of def.colBoxes || []) indep.push((x, z) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 ? b.id : null);
      for (const c of W.cyls) indep.push((x, z) => Math.hypot(x - (c.x - OX), z - c.z) < c.r ? 'cyl' : null);
      for (const l of W.lamps) indep.push((x, z) => Math.hypot(x - (l.pos.x - OX), z - l.pos.z) < l.r - 0.05 ? 'lampWard:' + l.name : null);
      // a tree's shadow starts at its own bark: only the source's OWN trunk cylinder and rocks (stone colliders) are exempt
      const srcOf = id => F.sources.find(q => q.id === id);
      const checkObjects = (t, srcId) => {
        const hits = {}; let pts = 0;
        const S = srcId ? srcOf(srcId) : null, own = S && S.trunk ? S.trunk : null;
        const ownCyl = (x, z) => (own && Math.hypot(x - own[0], z - own[1]) < own[2] + 0.5) || (S && (S.rocks || []).some(r => Math.hypot(x - r[0], z - r[1]) < 0.7));   // and its own stones (colliders since the stones fix)
        const test = (x, z) => { pts++; const mine = ownCyl(x, z); for (const f of indep) { const id = f(x, z); if (id && !(id === 'cyl' && mine)) { hits[id] = (hits[id] || 0) + 1; return; } } const o = F.obstacles.hitId(x, z, 0); if (o && !(srcId && (o === srcId + '_trunk' || o === srcId + '_rock'))) hits['obst:' + o] = (hits['obst:' + o] || 0) + 1; };
        for (let i = 0; i < t.length; i += 6) {
          const P = [[t[i], t[i + 1]], [t[i + 2], t[i + 3]], [t[i + 4], t[i + 5]]];
          for (const p of P) test(p[0], p[1]);
          for (let e = 0; e < 3; e++) { const a = P[e], b = P[(e + 1) % 3]; test((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
          test((P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3);
          for (let r = 0; r < 3; r++) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } test(P[0][0] + u * (P[1][0] - P[0][0]) + v * (P[2][0] - P[0][0]), P[0][1] + u * (P[1][1] - P[0][1]) + v * (P[2][1] - P[0][1])); }
        }
        return { pts, hits };
      };
      out.staticObjects = { pts: 0, hits: {} };
      for (const part of parts) { const oc = checkObjects(part.tris, part.src); out.staticObjects.pts += oc.pts; for (const k in oc.hits) out.staticObjects.hits[part.src + '>' + k] = oc.hits[k]; }

      // 4. Linger: stir telegraph (never drains Foto), close (Foto in shade), and dodge (walk out during the stir)
      const lingerRun = (src, fx, fz, dodge) => {
        reset(0.3);
        tp(-2.5, 100); G.step(1 / 30, 6);            // walking past the Stile arms the fingers (no cutscene under ?fast)
        tp(fx, fz);
        const log = { armed: F.armed, stirAt: null, closeAt: null, stirTouchedFoto: 0, statusInClosed: null, maxDynTris: 0, mismatch: 0, samples: 0, objHits: 0, minMeter: 100, dodged: null };
        for (let i = 0; i < 30 * 11 && G.state === 'play'; i++) {
          G.step(1 / 30, 1);
          const st = F.state().find(q => q.id === src);
          const t = i / 30;
          if (st.st === 'stir' && log.stirAt == null) log.stirAt = +t.toFixed(2);
          if (st.st === 'close' && log.closeAt == null) log.closeAt = +t.toFixed(2);
          if (st.st === 'stir' && F.dynHitWorld(G.P.pos.x, G.P.pos.z)) log.stirTouchedFoto++;
          if (F.dynHitWorld(G.P.pos.x, G.P.pos.z)) log.fingerFrames = (log.fingerFrames || 0) + 1;
          if (st.st === 'hold' && log.statusInClosed == null) log.statusInClosed = G.status;
          if (st.st === 'hold') {   // one continuous shadow over the ground Foto stands on, ending just beneath his feet
            log.holdFrames = (log.holdFrames || 0) + 1;
            if (log.holdFrames === 30) {
              // frame: a = metres along oak -> Foto (+ = past his feet, away from the oak), t = across the hand
              const rs = F.sources.find(q => q.id === src).rest, fx = G.P.pos.x - OX, fz = G.P.pos.z, dd = Math.hypot(fx - rs.cx, fz - rs.cz), ux = (fx - rs.cx) / dd, uz = (fz - rs.cz) / dd;
              const L = (a, t) => [fx + ux * a - uz * t, fz + uz * a + ux * t];
              const full = F.alphaFull(), al = (a, t) => { const q = L(a, t); return F.alphaAt(q[0], q[1]) / full; };
              // coverage of the disc around him (rings 0.3 / 0.6 / 0.9, 12 points each), up to 0.3 m past his feet
              let n = 0, m = 0, sum = al(0, 0), cnt = 1, minInner = sum, minDisc = sum;
              for (const r of [0.3, 0.6, 0.9]) for (let k = 0; k < 12; k++) {
                const a = Math.cos(k / 12 * 6.2832) * r, t = Math.sin(k / 12 * 6.2832) * r; if (a > 0.05) continue;
                m++; const v = al(a, t); if (v > 0) n++; sum += v; cnt++; minDisc = Math.min(minDisc, v); if (r <= 0.6) minInner = Math.min(minInner, v);
              }
              log.holdCover = +(n / m).toFixed(3); log.footD = +dd.toFixed(2);
              log.feetAlphaMean = +(sum / cnt).toFixed(3); log.feetAlphaMinInner = +minInner.toFixed(3); log.feetAlphaMinDisc = +minDisc.toFixed(3);
              // lit gaps beside him in the lower half: across the hand, 0.4 .. 1.4 m up from his feet, no lit run inside the hand's hull wider than a slit
              let widest = 0;
              for (const back of [0.4, 0.8, 1.2, 1.4]) { let run = 0, w = 0; const row = [];
                for (let t = -5; t <= 5.0001; t += 0.05) row.push(al(-back, t) > 0);
                const first = row.indexOf(true), last = row.lastIndexOf(true);
                for (let k = first; k >= 0 && k <= last; k++) { if (!row[k]) run++; else { w = Math.max(w, run); run = 0; } }
                widest = Math.max(widest, w * 0.05); }
              log.widestGap = +widest.toFixed(2);
              // no tail / bulb past him: farthest covered point beyond his feet (|t| <= 3 m)
              let farA = 0; for (let a = 0.05; a <= 2.5; a += 0.05) for (let t = -3; t <= 3.0001; t += 0.1) if (al(a, t) > 0) farA = a;
              log.belowFeet = +farA.toFixed(2);
              // five finger lobes along the outline: the far edge of the shadow beyond his feet, across the hand, has >= 5 separate bumps
              { const e = []; for (let t = -1.8; t <= 1.8001; t += 0.02) { let m2 = null; for (let a = 2.5; a >= -0.6; a -= 0.02) if (al(a, t) > 0) { m2 = a; break; } e.push(m2 == null ? -1 : m2); }
                let lobes = 0; for (let i = 1; i < e.length - 1; i++) { if (e[i] < e[i - 1] || e[i] < e[i + 1]) continue; let l = i, r = i; let dl = 0, dr = 0; while (l > 0 && e[l - 1] <= e[i]) { l--; dl = Math.max(dl, e[i] - e[l]); if (e[l] > e[i] - 0) break; } while (r < e.length - 1 && e[r + 1] <= e[i]) { r++; dr = Math.max(dr, e[i] - e[r]); } if (i > 0 && e[i] === e[i - 1]) continue; if (dl >= 0.04 && dr >= 0.04) lobes++; }
                log.lobes = lobes; log.edge = e.filter((_, i) => i % 5 === 0).map(v => +v.toFixed(2)).join(','); }
              // five countable fingers: lit slits (>= 5 cm) across the hand 2.4 m above his feet
              { const row = []; for (let t = -5; t <= 5.0001; t += 0.05) row.push(al(-2.4, t) > 0); const first = row.indexOf(true), last = row.lastIndexOf(true); let run = 0, slits = 0;
                for (let k = first; k >= 0 && k <= last; k++) { if (!row[k]) run++; else { if (run >= 1) slits++; run = 0; } } log.slits24 = slits; }
            }
          }
          log.maxDynTris = Math.max(log.maxDynTris, st.tris);
          log.minMeter = Math.min(log.minMeter, G.meter);
          if (dodge && st.st === 'stir' && t - log.stirAt > 1.0 && !log.dodgeStarted) {
            log.dodgeStarted = true;
            G.yaw = Math.atan2(-(dodge[0] - (G.P.pos.x - OX)), -(dodge[1] - G.P.pos.z)); G.keys.KeyW = true;
          }
          if (dodge && i % 15 === 0) (log.trace = log.trace || []).push([+t.toFixed(1), st.st, G.status, +G.meter.toFixed(1), +(G.P.pos.x - OX).toFixed(2), +G.P.pos.z.toFixed(2)]);
          if (log.dodgeStarted && Math.hypot(G.P.pos.x - OX - dodge[0], G.P.pos.z - dodge[1]) < 0.8) G.keys.KeyW = false;
          if (i % 6 === 0 && st.tris) {   // dynamic drawn == drain, and objects, on the live buffer
            const d = F.drawnTris();
            for (let s = 0; s < 40; s++) {
              const x = (G.P.pos.x - OX) + (rnd() - 0.5) * 16, z = G.P.pos.z + (rnd() - 0.5) * 16;
              const dd = drawnHit(d, x, z);
              const zr = W.v7.zoneAt({ x: OX + x, y: G.groundAt(OX + x, z) + 0.5, z }, G.clockT, W.sw);
              const dr = !!F.dynHitWorld(OX + x, z) || !!(zr && fingerZoneIds.has(zr.zoneId));
              if (zr && !fingerZoneIds.has(zr.zoneId)) continue;
              log.samples++; if (dd !== dr) { if (edgeDist(d, x, z) < 0.005) log.boundary = (log.boundary || 0) + 1; else { log.mismatch++; (log.mmPts = log.mmPts || []).push([+x.toFixed(2), +z.toFixed(2), dd, dr]); } }   // on a triangle edge to the millimetre = float rounding, as in the static check
            }
            const oc = checkObjects(F.parts().find(q => q.src === src).tris, src);
            log.objHits += Object.values(oc.hits).reduce((a, b) => a + b, 0);
          }
        }
        G.keys.KeyW = false;
        const st = F.state().find(q => q.id === src);
        log.final = st.st; log.minMeter = +log.minMeter.toFixed(1); log.state = G.state;
        if (dodge) { log.dodged = log.closeAt == null; log.endPos = [+(G.P.pos.x - OX).toFixed(2), +G.P.pos.z.toFixed(2)]; log.trace = log.trace; }
        return log;
      };
      out.lingerSpine = lingerRun('spineOak', -2.6, 108, null);
      out.lingerIntro = lingerRun('introOak', -7.5, 147.8, null);
      out.dodgeSpine = lingerRun('spineOak', -2.6, 108, [1.2, 108]);

      // 5. Walking past at normal speed never triggers a hand
      reset(0.3); tp(-2.5, 100); G.step(1 / 30, 6); tp(-2.5, 96);
      G.yaw = Math.PI; G.keys.KeyW = true;
      let walkStir = false;
      for (let i = 0; i < 30 * 6; i++) { G.step(1 / 30, 1); if (F.state().some(q => q.st !== 'idle' && q.st !== 'cool')) walkStir = true; }
      G.keys.KeyW = false;
      out.walkPastStir = walkStir;

      // 6. Hold spots the tutorial teaches: 12 s standing still never grabs Foto
      out.holds = [];
      for (const [hx, hz] of [[0, 82], [0, 135], [0, 150], [0, 160], [-2, 184], [0, 178], [0, 210], [0, 229]]) {
        reset(0.3); tp(-2.5, 100); G.step(1 / 30, 6); tp(hx, hz);
        let stir = false, dyn = false;
        for (let i = 0; i < 30 * 12; i++) { G.step(1 / 30, 1); if (F.state().some(q => q.st === 'stir' || q.st === 'close' || q.st === 'hold')) stir = true; if (F.dynHitWorld(G.P.pos.x, G.P.pos.z)) dyn = true; }
        out.holds.push({ at: [hx, hz], stir, dyn });
      }

      // 6b. Tendrils only after the bad sun has appeared (evilSun.active, not a parked antiSun).
      // L1 evil motion is a 20 s pingpong whose down phases last only ~2.4 s — shorter than the
      // 3 s linger — so the inactive case freezes the clock on a known-down frame (f 0.13).
      {
        const evOf = () => {
          const ev = W.v7 && W.v7.evilSun, an = W.v7 && W.v7.antiSun;
          return { active: !!(ev && ev.active), parked: !!(an && an.parked), inten: ev ? +(ev.curIntensity || 0).toFixed(2) : 0 };
        };
        const idleAtOak = (f) => { G.setTime(f); tp(-2.5, 100); G.step(1 / 30, 6); tp(-2.6, 108); G.P.vel.set(0, 0, 0); };
        const holdTime = (f, sec) => {
          const log = { ev0: null, ev1: null, stirAt: null };
          G.setTime(f); G.step(1 / 30, 1);
          log.ev0 = evOf();
          for (let i = 0; i < 30 * sec && G.state === 'play'; i++) {
            G.setTime(f); G.meter = 100; G.P.vel.set(0, 0, 0); G.step(1 / 30, 1);
            const st = F.state().find(q => q.id === 'spineOak');
            if (st && st.st === 'stir' && log.stirAt == null) log.stirAt = +(i / 30).toFixed(2);
          }
          log.ev1 = evOf();
          log.final = (F.state().find(q => q.id === 'spineOak') || {}).st;
          return log;
        };
        reset(0.13); idleAtOak(0.13);
        const off = holdTime(0.13, 6);
        // Re-place Foto at the oak at f 0.30: the rest patch follows the sun, so the f 0.13 stand
        // point may no longer be near the palm once the bad sun is up.
        reset(0.30); idleAtOak(0.30);
        const on = holdTime(0.30, 5);
        // Mid-reach: start a stir while the bad sun is up, then freeze it down; the reach should
        // finish and retract, and no new stir should start while it stays down.
        reset(0.30); idleAtOak(0.30);
        const mid = { evOn: evOf(), stirAt: null, uniq: [], newStir: null, final: null, finished: false };
        const seen = [];
        for (let i = 0; i < 30 * 16 && G.state === 'play'; i++) {
          const t = i / 30;
          const freeze = mid.stirAt != null && t >= mid.stirAt + 0.5;
          if (freeze) G.setTime(0.13);
          else G.setTime(0.30);
          G.meter = 100; G.P.vel.set(0, 0, 0); G.step(1 / 30, 1);
          const st = F.state().find(q => q.id === 'spineOak');
          if (st && st.st === 'stir' && mid.stirAt == null) mid.stirAt = +t.toFixed(2);
          if (st && (seen.length === 0 || seen[seen.length - 1] !== st.st)) seen.push(st.st);
          if (freeze && seen.includes('retract') && (st.st === 'cool' || st.st === 'idle')) mid.finished = true;
          if (freeze && mid.finished && st.st === 'stir' && mid.newStir == null) mid.newStir = +t.toFixed(2);
          mid.final = st && st.st;
        }
        mid.uniq = seen;
        mid.evOff = evOf();
        mid.reachedRetract = seen.includes('stir') && seen.includes('close') && seen.includes('hold') && seen.includes('retract');
        mid.newStirAfterOff = mid.newStir;
        out.evilGate = { off, on, mid };
      }
      return out;
    }, OX);

    check(R.hasFingers, 'L1 world has the shade-fingers runtime');
    check(R.oldWallBoxesGone, 'umbralIntro / act3UmbralS / act3UmbralN are shade-finger hands (tris, kind shade), not umbral boxes');
    check(R.staticBuffer.zoneTriVerts > 1000 && R.staticBuffer.maxErr < 1e-3,
      `GPU buffer == zone triangles, vertex for vertex (${JSON.stringify(R.staticBuffer)})`);
    for (const s of R.staticSamples) check(s.mismatch.length === 0 && s.agree > 1500 && s.boundary <= 3, `drawn == drain, ${s.label}: ${s.agree} agree, ${s.boundary} on an edge (<5 mm), ${s.skipped} skipped (other zone owns point), mismatches ${JSON.stringify(s.mismatch)}`);
    check(Object.keys(R.staticObjects.hits).length === 0, `static fingers never cover an object (${R.staticObjects.pts} points; hits ${JSON.stringify(R.staticObjects.hits)})`);
    for (const [k, L] of [['lingerSpine', R.lingerSpine], ['lingerIntro', R.lingerIntro]]) {
      check(L.armed && L.stirAt != null && L.stirAt >= 2.9 && L.stirAt <= 3.2, `${k}: lingering ~3 s starts the stir telegraph (stir at ${L.stirAt} s)`);
      check(L.closeAt != null && L.closeAt - L.stirAt >= 2.3, `${k}: hand closes only after a >= 2.3 s visible stir (close at ${L.closeAt} s)`);
      check(L.stirTouchedFoto === 0, `${k}: the stirring hand never touches Foto (${L.stirTouchedFoto} frames)`);
      check(L.statusInClosed === 'shade', `${k}: closed hand puts Foto in shade (status ${L.statusInClosed})`);
      check(L.lobes >= 5, `${k}: five finger lobes read along the outline beneath him (${L.lobes} bumps)`);
      check(L.holdCover >= 0.97, `${k}: closed hand is one continuous shadow over the ground Foto stands on (covered ${L.holdCover} of the 0.9 m disc around him, up to his feet; past his feet the five lobes end it)`);
      check(L.belowFeet <= 0.7, `${k}: the shadow ends just beneath his feet, no bulb or tail (farthest covered point ${L.belowFeet} m past his feet)`);
      check(L.slits24 >= 4, `${k}: five fingers stay countable (${L.slits24} lit slits across the hand 2.4 m above his feet)`);
      check(L.widestGap <= 0.5, `${k}: lit gaps beside Foto in the lower half are slits (widest lit run inside the hand 0.4-1.4 m above his feet: ${L.widestGap} m)`);
      check(L.feetAlphaMean >= 0.85 && L.feetAlphaMinInner >= 0.55, `${k}: the shadow is rendered strongly on the ground at his feet (mean ${L.feetAlphaMean} of full ink over the 0.9 m disc, weakest point within 0.6 m ${L.feetAlphaMinInner}, within 0.9 m ${L.feetAlphaMinDisc})`);
      check(L.samples > 300 && L.mismatch === 0 && (L.boundary || 0) <= 3, `${k}: live drawn == drain on the dynamic buffer (${L.samples} samples, ${L.boundary || 0} on an edge (<5 mm), ${L.mismatch} mismatches ${JSON.stringify(L.mmPts || [])})`);
      check(L.objHits === 0, `${k}: dynamic fingers never cover an object (${L.objHits} hits)`);
      check(L.maxDynTris > 0 && L.maxDynTris < 1200, `${k}: dynamic hand stays cheap (${L.maxDynTris} tris)`);
      check(L.state === 'play', `${k}: standing still through a full grab is survivable (min meter ${L.minMeter}%)`);
    }
    check(R.dodgeSpine.dodged === true && !R.dodgeSpine.fingerFrames, `dodge: stepping away during the stir makes the hand let go, no finger ever touches Foto (closed=${!R.dodgeSpine.dodged}, finger frames ${R.dodgeSpine.fingerFrames || 0})`);
    check(R.walkPastStir === false, 'walking down the spine past the oak never triggers a hand');
    for (const h of R.holds) check(!h.stir && !h.dyn, `hold spot ${JSON.stringify(h.at)}: 12 s still, no hand stirs or touches Foto`);
    {
      const E = R.evilGate, off = E.off, on = E.on, mid = E.mid;
      check(off.ev0 && off.ev0.active === false && off.ev0.parked === false, `evil-gate off: the bad sun is inactive and not parked at f 0.13 (${JSON.stringify(off.ev0)})`);
      check(off.stirAt == null && off.final === 'idle', `evil-gate off: 6 s still next to the spine oak does not stir while the bad sun is down (stirAt ${off.stirAt}, final ${off.final})`);
      check(on.ev0 && on.ev0.active === true, `evil-gate on: the bad sun is active at f 0.30 (${JSON.stringify(on.ev0)})`);
      check(on.stirAt != null && on.stirAt >= 2.9 && on.stirAt <= 3.3, `evil-gate on: lingering ~3 s starts the stir once the bad sun is up (stir at ${on.stirAt} s)`);
      check(mid.stirAt != null && mid.reachedRetract, `evil-gate mid-reach: a stir that started with the bad sun up finishes and retracts after it goes down (${JSON.stringify(mid.uniq)}, stir at ${mid.stirAt})`);
      const afterRetract = mid.uniq.slice(mid.uniq.indexOf('retract') + 1);
      check(mid.newStirAfterOff == null && !afterRetract.includes('stir'), `evil-gate mid-reach: no new stir starts while the bad sun stays down (path ${JSON.stringify(mid.uniq)}, final ${mid.final}, newStir ${mid.newStirAfterOff})`);
    }
    check(pageErrors.length === 0, `no page errors (${pageErrors.slice(0, 3).join(' | ')})`);
    await page.close();

    // 7. Stile cutscene (normal sessions; ?cine forces it under the test flags)
    const C = await openPage(browser, srv, '&cine');
    const S = await C.page.evaluate((OX) => {
      const G = __game; G.enter(1); G.hideCard(); G.setTime(0.2); G.step(1 / 30, 3);
      const W = G.world; const out = {};
      out.armedBefore = W.fingers.armed;
      G.teleport(OX + 0.5, G.groundAt(OX + 0.5, 79) + 0.05, 79); G.P.vel.set(0, 0, 0);
      // the lamp card shows first; the cutscene follows ~0.5 s after it clears (one message at a time)
      for (let i = 0; i < 45 && !W.cine.active; i++) { if (G.v7.prompt) G.v7.dismissPrompt(); G.step(1 / 30, 1); }
      out.started = W.cine.active;
      const p0 = [G.P.pos.x, G.P.pos.z];
      G.yaw = Math.PI; G.keys.KeyW = true; G.step(1 / 30, 60); G.keys.KeyW = false;
      out.lockedMove = Math.hypot(G.P.pos.x - p0[0], G.P.pos.z - p0[1]);
      const st = W.fingers.state().find(q => q.id === 'stileOak');
      G.step(1 / 30, 60);
      out.reachTris = W.fingers.state().find(q => q.id === 'stileOak').tris;
      out.fotoTouched = !!W.fingers.dynHitWorld(G.P.pos.x, G.P.pos.z);
      out.meterDuring = G.meter;
      // pass 4: at full reach (cine t ~ 5.3 s) the fingers run to the VISIBLE edge of the lamp's light and not into it
      G.step(1 / 30, 40);
      {
        const lamp = W.lamps.find(l => l.name === 'Stile Lamp'), LX = lamp.pos.x - OX, LZ = lamp.pos.z, RING = lamp.r;
        const T = W.fingers.parts().find(q => q.src === 'stileOak').tris, src = W.fingers.sources.find(q => q.id === 'stileOak');
        const sd = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0; return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
        let minD = 1e9;
        for (let i = 0; i < T.length; i += 6) {
          const ax = T[i], az = T[i + 1], bx = T[i + 2], bz = T[i + 3], cx = T[i + 4], cz = T[i + 5];
          const d1 = (LX - bx) * (az - bz) - (ax - bx) * (LZ - bz), d2 = (LX - cx) * (bz - cz) - (bx - cx) * (LZ - cz), d3 = (LX - ax) * (cz - az) - (cx - ax) * (LZ - az);
          const inside = !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
          minD = Math.min(minD, inside ? 0 : Math.min(sd(LX, LZ, ax, az, bx, bz), sd(LX, LZ, bx, bz, cx, cz), sd(LX, LZ, cx, cz, ax, az)));
        }
        const tips = src.geo.tips || [];
        const gaps = []; for (let i = 0; i < tips.length; i += 2) gaps.push(+(Math.hypot(tips[i] - LX, tips[i + 1] - LZ) - RING).toFixed(3));
        out.ring = { RING, minD: +minD.toFixed(3), tipGaps: gaps, midTipGap: gaps[2], tris: T.length / 6 };
      }
      G.step(1 / 30, 30 * 4 - 40);
      out.done = W.cine.done; out.activeAfter = W.cine.active; out.armedAfter = W.fingers.armed;
      // replays never: leave and come back
      G.teleport(OX, G.groundAt(OX, 70) + 0.05, 70); G.step(1 / 30, 10);
      G.teleport(OX + 0.5, G.groundAt(OX + 0.5, 79) + 0.05, 79); G.step(1 / 30, 5);
      out.replayed = W.cine.active;
      // skip: a fresh controller, any confirm / use / jump ends it at once
      W.cine.done = false; G.teleport(OX, G.groundAt(OX, 70) + 0.05, 70); G.step(1 / 30, 5);
      G.teleport(OX + 0.5, G.groundAt(OX + 0.5, 79) + 0.05, 79);
      for (let i = 0; i < 45 && !W.cine.active; i++) { if (G.v7.prompt) G.v7.dismissPrompt(); G.step(1 / 30, 1); }
      out.restarted = W.cine.active;
      G.press('jump'); G.step(1 / 30, 2);
      out.skipped = !W.cine.active && W.cine.done;
      return out;
    }, OX);
    // walking past a hero oak (even slowly) never stirs it; standing still still does, after ~3 s
    const WK = await C.page.evaluate((OX) => {
      const G = __game, out = {};
      for (const sp of [0.8, 1.5, 2.8, 3.3, 4.5]) {
        G.enter(1); G.hideCard(); G.setTime(0.3); G.meter = 100; G.step(1 / 30, 3);
        G.teleport(OX - 2.5, G.groundAt(OX - 2.5, 100) + 0.05, 100); G.step(1 / 30, 6);
        G.teleport(OX - 4, G.groundAt(OX - 4, 96) + 0.05, 96); G.P.vel.set(0, 0, 0);
        let stirred = false; for (let i = 0; i < Math.round(24 / sp * 30) && !stirred; i++) { G.P.pos.z += sp / 30; G.step(1 / 30, 1); stirred = G.world.fingers.state().some(q => q.st !== 'idle'); }
        out['walk' + sp] = stirred;
      }
      return out;
    }, OX);
    check(Object.values(WK).every(v => v === false), `walking past the spine oak never stirs it, even at 0.8 m/s (${JSON.stringify(WK)})`);
    // bottom sun-skip prompt stays empty while a hand is in stir / close / hold; the stir hint itself stays up
    const PR = await C.page.evaluate((OX) => {
      const G = __game;
      const vis = id => (document.getElementById(id) && document.getElementById(id).textContent) || '';
      G.enter(1); G.hideCard(); G.setTime(0.3); G.meter = 100; G.step(1 / 30, 3);
      G.teleport(OX - 2.5, G.groundAt(OX - 2.5, 100) + 0.05, 100); G.step(1 / 30, 6);
      G.teleport(OX, G.groundAt(OX, 96) + 0.05, 96); G.P.vel.set(0, 0, 0); G.step(1 / 30, 8);
      const idlePath = { prompt: vis('prompt'), hint: vis('hint') };
      G.teleport(OX - 2.6, G.groundAt(OX - 2.6, 108) + 0.05, 108); G.P.vel.set(0, 0, 0);
      const during = [];
      for (let i = 0; i < 30 * 10 && G.state === 'play'; i++) {
        G.step(1 / 30, 1);
        const st = G.world.fingers.state().find(q => q.id === 'spineOak');
        if (st && (st.st === 'stir' || st.st === 'close' || st.st === 'hold')) {
          during.push({ st: st.st, t: +(i / 30).toFixed(2), prompt: vis('prompt'), hint: vis('hint') });
          if (st.st === 'hold' && during.filter(d => d.st === 'hold').length >= 4) break;
        }
      }
      return { idlePath, during };
    }, OX);
    const skipRe = /skip to the next sun window/i;
    check(PR.during.length > 0, `sun-skip prompt test reached a live hand (${PR.during.length} frames)`);
    const leak = PR.during.filter(d => skipRe.test(d.prompt));
    check(leak.length === 0, `bottom sun-skip prompt is empty while a finger is in stir/close/hold (leaks ${JSON.stringify(leak.slice(0, 3))}; idle mid-path prompt was ${JSON.stringify(PR.idlePath.prompt)})`);
    const stirHint = PR.during.filter(d => d.st === 'stir');
    check(stirHint.length > 0 && stirHint.every(d => /reaching for Foto/i.test(d.hint)), `stir hint stays visible during the stir (${JSON.stringify((stirHint[0] || {}).hint)})`);
    check(S.armedBefore === false, 'fingers are asleep before the Stile (Act 1 shadows are just shadows)');
    check(S.started === true, 'reaching the Stile Lamp starts the cutscene');
    check(S.lockedMove < 0.05, `Foto is held still during the cutscene (moved ${S.lockedMove.toFixed(3)} m)`);
    check(S.reachTris > 0 && !S.fotoTouched, `the oak's shadow reaches toward Foto in the cutscene (${S.reachTris} tris) without touching him (lamp ward)`);
    check(S.ring.tris > 0 && S.ring.minD >= S.ring.RING - 1e-3, `cutscene: no finger triangle enters the lamp's visible light (closest ${S.ring.minD} m vs ring ${S.ring.RING} m)`);
    check(S.ring.midTipGap >= 0 && S.ring.midTipGap <= 0.15, `cutscene: the middle finger tip meets the visible ring edge (gap ${S.ring.midTipGap} m; tips ${JSON.stringify(S.ring.tipGaps)})`);
    check(S.done && !S.activeAfter && S.armedAfter, 'cutscene ends by itself (~6.8 s) and wakes the fingers');
    check(S.replayed === false, 'cutscene plays once');
    check(S.restarted && S.skipped, 'cutscene is skippable (jump / use / confirm)');
    check(C.pageErrors.length === 0, `no page errors in cutscene run (${C.pageErrors.slice(0, 3).join(' | ')})`);
    console.log(JSON.stringify({ R: { ...R, staticSamples: R.staticSamples.map(s => [s.label, s.agree, s.skipped]) }, S }, null, 1));
  } finally {
    await browser.close();
    srv.server.close();
  }
  console.log(failCount ? `FAILED ${failCount}` : 'ALL PASS');
  process.exit(failCount ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
