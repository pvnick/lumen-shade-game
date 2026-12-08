// Fence-escape regression (phone pass item 7): Foto must never get over the brown fence that runs along both
// long sides of Level 1. Scripted jump / sprint / double-jump / sprint-jump / sprint-double-jump runs are
// launched at every fence run (start, middle and end of each run, so every corner and both chain ends),
// head-on and diagonally into the corners. Every frame Foto must stay inside the walkable polygon (the fence
// line sits just outside it) and must never stand on top of the fence. After each run Foto must still be able
// to walk away from the fence (no softlock). Exit 1 on any escape, perch or softlock.
// Usage: node scripts/fence-escape.mjs [--json=out.json]
import fs from 'node:fs';
import { startServer, launch } from './lib-browser.mjs';

const jsonArg = process.argv.find((a) => a.startsWith('--json='));
const { srv, url } = await startServer();
const browser = await launch('fence');
let res;
try {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(url + '?capture&fast&norender&autoplay&q=low&level=1', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.step && window.__game.LEVELS', { timeout: 120000 });
  res = await page.evaluate(() => {
    const G = window.__game;
    G.enter(1);
    let W = G.world;
    const [OX, OZ] = W.def.origin;
    const K = G.keys;
    const DT = 1 / 30;
    const poly = W.def.bounds.walkable;
    const fence = W.fence;
    if (!fence) return { error: 'no fence on Level 1 (world.fence missing)' };
    const run = (sec) => { for (let i = 0; i < Math.round(sec / DT); i++) { G.meter = 100; G.step(DT, 1); } };
    const clear = () => { for (const k of Object.keys(K)) K[k] = false; };
    const inPoly = (x, z) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
      return c;
    };
    const segD = (x, z, ax, az, bx, bz) => {
      const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
      return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    };
    const edgeD = (x, z) => { let d = Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, segD(x, z, a[0], a[1], b[0], b[1])); } return d; };
    const fenceD = (x, z) => { let d = Infinity; for (const ch of fence.chains) for (let i = 0; i < ch.length - 1; i++) d = Math.min(d, segD(x, z, ch[i][0], ch[i][1], ch[i + 1][0], ch[i + 1][1])); return d; };
    // outside = beyond the walkable edge by more than 5 cm (the fence rail line is 16 cm out)
    const escaped = (x, z) => !inPoly(x, z) && edgeD(x, z) > 0.05;
    const seqs = {
      jump: { sprint: false, jumps: [0] },
      sprint: { sprint: true, jumps: [] },
      'double-jump': { sprint: false, jumps: [0, 0.32] },
      'sprint-jump': { sprint: true, jumps: [0.25] },
      'sprint-double-jump': { sprint: true, jumps: [0.25, 0.55, 0.85] }, // third tap: no triple jump may exist
    };
    const NEAR = ['jump', 'sprint', 'double-jump', 'sprint-jump', 'sprint-double-jump'];
    const CORNER = ['double-jump', 'sprint-jump', 'sprint-double-jump'];
    const FAR = ['sprint-double-jump'];
    const out = { runs: 0, escapes: [], perches: [], softlocks: [], skippedStarts: 0, maxHeight: 0, samples: 0 };
    const attempt = (sx, sz, yaw, seqId, tag) => {
      const sq = seqs[seqId];
      if (G.state !== 'play') { G.enter(1); W = G.world; out.reenters = (out.reenters || 0) + 1; }
      W.sw.fill(0);
      clear();
      G.setTime(0.2);
      G.teleport(OX + sx, G.groundAt(OX + sx, OZ + sz) + 0.05, OZ + sz);
      G.P.vel.set(0, 0, 0);
      G.yaw = yaw;
      run(0.25);
      const lx0 = G.P.pos.x - OX, lz0 = G.P.pos.z - OZ;
      if (Math.hypot(lx0 - sx, lz0 - sz) > 0.6) { out.skippedStarts++; return; } // start sits inside another solid
      const y0 = G.P.pos.y;
      K.KeyW = true;
      if (sq.sprint) K.ShiftLeft = true;
      let t = 0, ji = 0, peak = 0, warped = false, px = G.P.pos.x, pz = G.P.pos.z;
      let esc = null, perch = null;
      const total = 2.6;
      while (t < total) {
        if (ji < sq.jumps.length && t >= sq.jumps[ji]) { K.Space = true; G.jump(); ji++; }
        else if (K.Space && ji > 0) K.Space = false;
        G.meter = 100; G.step(DT, 1); t += DT;
        const p = G.P.pos;
        if (Math.hypot(p.x - px, p.z - pz) > 2.5) warped = true;
        px = p.x; pz = p.z;
        if (warped) break;
        if (G.state !== 'play') break; // reached First Bloom etc.
        const lx = p.x - OX, lz = p.z - OZ;
        peak = Math.max(peak, p.y - y0);
        if (!esc && escaped(lx, lz)) esc = { x: +lx.toFixed(2), z: +lz.toFixed(2), y: +(p.y - y0).toFixed(2), t: +t.toFixed(2) };
        const gy = G.groundAt(p.x, p.z);
        if (!perch && G.P.ground && p.y > gy + 0.9 && fenceD(lx, lz) < 0.7) perch = { x: +lx.toFixed(2), z: +lz.toFixed(2), above: +(p.y - gy).toFixed(2) };
      }
      clear();
      run(0.6);
      out.runs++;
      out.maxHeight = Math.max(out.maxHeight, peak);
      const rec = { ...tag, seq: seqId };
      if (esc) out.escapes.push({ ...rec, ...esc });
      if (perch) out.perches.push({ ...rec, ...perch });
      if (G.state !== 'play' || warped) return;
      // softlock: from where Foto ended, some direction (away from the fence or along it) must move him >= 0.8 m
      const ex = G.P.pos.x, ez = G.P.pos.z;
      let moved = 0;
      for (const dy of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
        G.teleport(ex, G.P.pos.y, ez);
        G.P.vel.set(0, 0, 0);
        G.yaw = yaw + dy;
        K.KeyW = true; run(0.7); clear();
        moved = Math.max(moved, Math.hypot(G.P.pos.x - ex, G.P.pos.z - ez));
        if (moved >= 0.8) break;
      }
      if (moved < 0.8) out.softlocks.push({ ...rec, x: +(ex - OX).toFixed(2), z: +(ez - OZ).toFixed(2), moved: +moved.toFixed(2) });
    };
    // Detector self-check: a point 0.5 m beyond every fence run must count as escaped, its mirror inside must not
    out.detectorOk = true;
    // Each fence run: start, middle, end (ends land on corners / chain ends)
    for (let c = 0; c < fence.chains.length; c++) {
      const ch = fence.chains[c];
      for (let i = 0; i < ch.length - 1; i++) {
        const [ax, az] = ch[i], [bx, bz] = ch[i + 1];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.5) continue;
        const ux = (bx - ax) / len, uz = (bz - az) / len;
        // outward = from polygon interior towards the fence: pick the normal whose small step leaves the polygon
        let nx = uz, nz = -ux;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (inPoly(mx + nx * 0.4, mz + nz * 0.4)) { nx = -nx; nz = -nz; }
        if (!escaped(mx + nx * 0.5, mz + nz * 0.5) || escaped(mx - nx * 0.6, mz - nz * 0.6)) out.detectorOk = false;
        for (const tt of [Math.min(0.6 / len, 0.25), 0.5, 1 - Math.min(0.6 / len, 0.25)]) {
          const fx = ax + (bx - ax) * tt, fz = az + (bz - az) * tt;
          const isEnd = tt !== 0.5;
          const headings = [[nx, nz, 'head-on']];
          if (isEnd) {
            const s = tt < 0.5 ? -1 : 1; // diagonal into the nearer corner / chain end
            headings.push([nx * 0.7 + ux * s * 0.7, nz * 0.7 + uz * s * 0.7, 'into-corner']);
          }
          for (const d of [1.3, 3.0]) {
            const sx = fx - nx * d, sz = fz - nz * d;
            out.samples++;
            for (const [hx, hz, hname] of headings) {
              const yaw = Math.atan2(-hx, -hz); // forward = (-sin yaw, -cos yaw)
              for (const seqId of d > 2 ? FAR : hname === 'head-on' ? NEAR : CORNER) {
                attempt(sx, sz, yaw, seqId, { chain: c, run: i, at: tt === 0.5 ? 'mid' : tt < 0.5 ? 'start' : 'end', d, heading: hname });
              }
            }
          }
        }
      }
    }
    out.fence = { posts: fence.posts, rails: fence.rails, colliders: fence.colliders, hiddenSpans: fence.hiddenSpans, chains: fence.chains.length };
    W.sw.fill(0);
    return out;
  });
  res.errors = errs;
} finally {
  await browser.close();
  srv.close();
}
if (res.error) { console.log('[fence]', res.error); console.log(`FENCE_SUMMARY ${JSON.stringify({ pass: false, error: res.error })}`); process.exit(1); }
console.log(`[fence] ${res.runs} scripted runs at ${res.samples} fence start points (${res.skippedStarts} starts inside other solids skipped), peak jump ${res.maxHeight.toFixed(2)} m`);
console.log(`[fence] detector self-check ${res.detectorOk ? 'ok' : 'FAILED'}; fence ${JSON.stringify(res.fence)}; escapes ${res.escapes.length}, perches ${res.perches.length}, softlocks ${res.softlocks.length}`);
for (const e of res.escapes.slice(0, 10)) console.log('   ESCAPE', JSON.stringify(e));
for (const e of res.perches.slice(0, 10)) console.log('   PERCH', JSON.stringify(e));
for (const e of res.softlocks.slice(0, 10)) console.log('   SOFTLOCK', JSON.stringify(e));
if (res.errors.length) console.log('   page errors', res.errors.slice(0, 5));
if (jsonArg) fs.writeFileSync(jsonArg.slice(7), JSON.stringify(res, null, 2));
const pass = res.runs > 200 && res.detectorOk && !res.escapes.length && !res.perches.length && !res.softlocks.length && !res.errors.length;
console.log(`FENCE_SUMMARY ${JSON.stringify({ pass, runs: res.runs, escapes: res.escapes.length, perches: res.perches.length, softlocks: res.softlocks.length, skippedStarts: res.skippedStarts, peak: +res.maxHeight.toFixed(2) })}`);
process.exit(pass ? 0 : 1);
