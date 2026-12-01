// Collision sweep v2. Visual geometry is merged per world, so instead of per-prop AABBs we bake every opaque rendered
// triangle (instances expanded, world space) into a 1 m xz grid and query vertical rays cheaply.
//  1) ground grid (CELL m): physics floor height ph = findGround(x,z,floorY+STEP)/top, vs rendered surfaces:
//     - inside: first rendered face above ph+0.5 is a back face (normal up) -> Foto's body is inside a rendered solid at a spot physics lets him stand
//     - sink:   a rendered up-face lies 0.15..0.9 m above ph (feet buried) with no physics there
//     - float:  nearest rendered up-face is >0.2 m below ph (standing on air) / no rendered surface but physics floor
//     - hole:   rendered walkable surface but no physics floor (fall-through)
//  2) colliders: drive at every box/cyl from 4 sides (2 walk, 2 sprint): penetration, step-pop (max upward per-frame dy), jitter (dy sign flips on ground), stuck.
//  3) confirm: drive Foto into each 'inside' cluster centre from 4 sides and record whether he reaches it.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const LV = (process.argv[2] || '0,1,2,3,4,5').split(',').map(Number); const CELL = +(process.env.CELL || 1);
const MOB = !!process.env.MOBILE; const OUT = '/workspace/lumen-playtest/ac6da95/collision/'; fs.mkdirSync(OUT, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--js-flags=--max-old-space-size=6000'] });
const p = await b.newPage(); await p.setViewport(MOB ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
p.on('pageerror', e => console.log('pageerror', e.message));
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
await p.evaluate(() => {
  const G = __game;
  const alphaOnly = m => { const ms = Array.isArray(m.material) ? m.material : [m.material]; return ms.every(x => x && (x.alphaTest > 0 || x.transparent || x.depthWrite === false || x.blending !== 1 || x.colorWrite === false)); };
  window.__cs = {
    bake() {
      const W = G.world; W.group.updateMatrixWorld(true); const tris = []; const names = []; const V3 = G.P.pos.constructor; const a = new V3(), bb = new V3(), c = new V3();
      let M4; const grid = new Map(); const [x0, x1, z0, z1] = W.bounds;
      const push = (A, B, C, ni) => { const minx = Math.min(A.x, B.x, C.x), maxx = Math.max(A.x, B.x, C.x), minz = Math.min(A.z, B.z, C.z), maxz = Math.max(A.z, B.z, C.z);
        if (maxx < x0 - 2 || minx > x1 + 2 || maxz < z0 - 2 || minz > z1 + 2) return; if (maxx - minx > 400 || maxz - minz > 400) return;
        const i = tris.length / 10; tris.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z, ni);
        for (let gx = Math.floor(minx); gx <= Math.floor(maxx); gx++) for (let gz = Math.floor(minz); gz <= Math.floor(maxz); gz++) { const k = gx * 100003 + gz; let L = grid.get(k); if (!L) grid.set(k, L = []); L.push(i); } };
      W.group.traverse(o => { if (!o.isMesh || o.isSkinnedMesh || !o.visible || alphaOnly(o)) return; let vis = true; for (let q = o; q; q = q.parent) if (!q.visible) vis = false; if (!vis) return;
        const g = o.geometry, pos = g.attributes.position, idx = g.index; M4 = o.matrixWorld.constructor; const ni = names.length;
        const mn = Array.isArray(o.material) ? o.material.map(m => m.name).join('/') : o.material?.name; names.push((o.name || o.parent?.name || '?') + ':' + (mn || o.material?.type || '') + ':' + (g.type || '') + (g.type === 'PlaneGeometry' ? '[' + g.parameters.width + 'x' + g.parameters.height + ']' : g.type === 'BoxGeometry' ? '[' + [g.parameters.width, g.parameters.height, g.parameters.depth].map(v => +v.toFixed(2)).join('x') + ']' : '') + (o.isInstancedMesh ? '{inst}' : ''));
        const mats = []; if (o.isInstancedMesh) { const im = new M4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); mats.push(new M4().multiplyMatrices(o.matrixWorld, im)); } } else mats.push(o.matrixWorld);
        const n = idx ? idx.count : pos.count;
        for (const m of mats) { const flip = m.determinant() < 0; for (let t = 0; t < n; t += 3) { const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
          a.fromBufferAttribute(pos, i0).applyMatrix4(m); bb.fromBufferAttribute(pos, i1).applyMatrix4(m); c.fromBufferAttribute(pos, i2).applyMatrix4(m); flip ? push(a, c, bb, ni) : push(a, bb, c, ni); } } });
      this.T = new Float32Array(tris); this.grid = grid; this.names = names; return { tris: tris.length / 10, cells: grid.size, meshes: names.length };
    },
    vray(x, z) { // all rendered faces on the vertical line (x,z): [y, ny(sign of normal y * |ny|), nameIdx]
      const L = this.grid.get(Math.floor(x) * 100003 + Math.floor(z)); if (!L) return []; const T = this.T, out = [];
      for (const i of L) { const o = i * 10; const ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3], by = T[o + 4], bz = T[o + 5], cx = T[o + 6], cy = T[o + 7], cz = T[o + 8];
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue; const y = l1 * ay + l2 * by + l3 * cy;
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1;
        out.push([y, ny / nl, T[o + 9]]); }
      return out.sort((p, q) => q[0] - p[0]);
    },
    phys(x, z) { const W = G.world, out = []; const fy = W.floorY < -1e6 ? null : W.floorY; const cand = new Set(); if (fy != null) cand.add(fy);
      for (const b of W.boxes) { const px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz; if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd) cand.add(b.y1); }
      for (const r of W.ramps) { const g = G.findGround(x, z, 1e4); cand.add(g); }
      return [...cand].filter(y => y != null && y > -1e6).sort((a, b) => a - b); },
    blocked(x, y, z) { const W = G.world; for (const b of W.boxes) { const px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz; if (Math.abs(lx) <= b.hw + 0.36 && Math.abs(lz) <= b.hd + 0.36 && y + 0.05 < b.y1 && y + 1 > b.y0) return true; }
      for (const c of W.cyls) if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.36 && y + 0.05 < c.y1 && y + 1 > c.y0) return true; return false; },
    sweep(cell) { const W = G.world; const [x0, x1, z0, z1] = W.bounds; const rows = [];
      for (let x = x0 + cell / 2; x < x1; x += cell) for (let z = z0 + cell / 2; z < z1; z += cell) {
        const R = this.vray(x, z); const up = R.filter(h => h[1] > 0.5);
        const Ps = this.phys(x, z);
        for (const ph of Ps) { if (this.blocked(x, ph, z)) continue; // a standable physics surface
          const g = G.findGround(x, z, ph + 0.01); if (Math.abs(g - ph) > 0.01) continue;
          const above = R.filter(h => h[0] > ph + 0.5).sort((p, q) => p[0] - q[0]); const first = above[0];
          const nm = first ? this.names[first[2]] : ''; const sheet = /PlaneGeometry|Shape|Ring|Circle/.test(nm);
          const clipF = R.find(h => h[0] > ph + 0.2 && h[0] < ph + 0.95); // a rendered face passes through his body
          const inside = !!clipF || (first && !sheet && first[1] > 0.3 && first[0] - ph < 12); // or: looking up from his chest we meet the back of a closed solid's top
          if (clipF && !(first && !sheet && first[1] > 0.3)) { rows.push({ x: +x.toFixed(2), z: +z.toFixed(2), ph, kind: 'clip', dv: +(clipF[0] - ph).toFixed(2), mesh: this.names[clipF[2]], top: +clipF[0].toFixed(2) }); continue; }
          const near = up.length ? up.reduce((m, h) => Math.abs(h[0] - ph) < Math.abs(m[0] - ph) ? h : m) : null;
          const dv = near ? near[0] - ph : null;
          let kind = null; if (inside) kind = 'inside'; else if (!near) kind = 'float-nomesh'; else if (dv > 0.15 && dv < 0.9) kind = 'sink'; else if (dv < -0.2 && !up.some(h => h[0] > ph - 0.2 && h[0] < ph + 0.15)) kind = 'float';
          if (kind) rows.push({ x: +x.toFixed(2), z: +z.toFixed(2), ph, kind, dv: dv == null ? null : +dv.toFixed(2), mesh: this.names[(inside ? first : near || [0, 0, -1])[2]] || null, top: inside ? +first[0].toFixed(2) : null });
        }
        // holes: a rendered, flat, walkable-looking top surface with no physics floor below it within 0.3 m
        if (up.length) { const top = up[0]; if (top[1] > 0.85 && !Ps.some(ph => Math.abs(ph - top[0]) < 0.3) && !(W.floorY > -1e6 && top[0] - W.floorY < 0.3)) {
          const g = G.findGround(x, z, top[0] + 0.3); if (top[0] - (g < -1e6 ? -1e9 : g) > 0.3) rows.push({ x: +x.toFixed(2), z: +z.toFixed(2), ph: g < -1e6 ? null : g, kind: g < -1e6 ? 'hole-fall' : 'hole-drop', dv: null, mesh: this.names[top[2]], top: +top[0].toFixed(2) }); } }
      }
      return rows; },
    coplanar(cell) { const W = G.world; const [x0, x1, z0, z1] = W.bounds; const rows = [];
      for (let x = x0 + cell / 2; x < x1; x += cell) for (let z = z0 + cell / 2; z < z1; z += cell) { const up = this.vray(x, z).filter(h => h[1] > 0.3); if (up.length < 2) continue;
        const t = up[0]; const o = up.find(h => h !== t && Math.abs(h[0] - t[0]) < 0.03 && (h[2] !== t[2] || Math.abs(h[0] - t[0]) > 1e-4)); if (o) rows.push([+x.toFixed(2), +z.toFixed(2), +t[0].toFixed(3), +(t[0] - o[0]).toFixed(4), this.names[t[2]], this.names[o[2]]]); }
      return rows; },
    drive(cx, cz, cy, half) { const res = []; const P = G.P;
      for (const [k, a] of [[0, 0], [1, Math.PI / 2], [2, Math.PI], [3, -Math.PI / 2]]) { const sprint = k % 2 === 1; const R = half + 2.5; const sx = cx + Math.sin(a) * R, sz = cz + Math.cos(a) * R;
        const gy = G.findGround(sx, sz, cy + 0.6); const [bx0, bx1, bz0, bz1] = G.world.bounds; if (sx < bx0 + 0.5 || sx > bx1 - 0.5 || sz < bz0 + 0.5 || sz > bz1 - 0.5 || gy < -1e6 || this.blocked(sx, gy, sz)) { res.push({ k, skip: 1 }); continue; }
        G.teleport(sx, gy + 0.02, sz); P.vel.set(0, 0, 0); for (const kk in G.keys) G.keys[kk] = false; G.frame(4, false);
        let best = 1e9, bestY = 0, maxUp = 0, jit = 0, last = P.pos.y, lastDy = 0, stuck = 0, lastD = 1e9, died = null;
        for (let f = 0; f < 70; f++) { const dx = cx - P.pos.x, dz = cz - P.pos.z; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.keys.ShiftLeft = sprint; G.meter = 100; G.frame(1, false);
          if (G.state !== 'play') { died = G.state; G.enter(+G.level); break; }
          const d = Math.hypot(cx - P.pos.x, cz - P.pos.z); if (d < best) { best = d; bestY = P.pos.y; } if (Math.abs(lastD - d) < 0.005) stuck++; lastD = d;
          const dy = P.pos.y - last; if (P.ground && dy > maxUp) maxUp = dy; if (P.ground && Math.abs(dy) > 0.015 && Math.abs(lastDy) > 0.015 && Math.sign(dy) !== Math.sign(lastDy)) jit++; lastDy = P.ground ? dy : 0; last = P.pos.y; }
        for (const kk in G.keys) G.keys[kk] = false; res.push({ k, sprint, best: +best.toFixed(2), bestY: +bestY.toFixed(2), maxUp: +maxUp.toFixed(2), jit, stuck, died }); }
      return res; },
    colliders() { const W = G.world; return [...W.boxes.map((b, i) => ({ t: 'box', i, x: b.x, z: b.z, y0: b.y0, y1: b.y1, half: Math.min(b.hw, b.hd), hw: b.hw, hd: b.hd, surface: b.surface })), ...W.cyls.map((c, i) => ({ t: 'cyl', i, x: c.x, z: c.z, y0: c.y0, y1: c.y1, half: c.r, climb: c.climb }))]; },
  };
});
for (const l of LV) {
  const t0 = Date.now(); await p.evaluate(l => { __game.enter(l); __game.frame(2, false); }, l);
  const bake = await p.evaluate(() => __cs.bake()); console.log('L' + l, 'bake', JSON.stringify(bake), Date.now() - t0, 'ms');
  const rows = await p.evaluate(c => __cs.sweep(c), CELL); const cop = await p.evaluate(c => __cs.coplanar(c), 0.5);
  console.log('L' + l, 'sweep', rows.length, JSON.stringify(rows.reduce((m, r) => (m[r.kind] = (m[r.kind] || 0) + 1, m), {})), 'coplanar', cop.length, Date.now() - t0, 'ms');
  const cols = await p.evaluate(() => __cs.colliders()); const cres = [];
  for (const c of cols) { if (c.half > 12) continue; const r = await p.evaluate((a, b, d, e) => __cs.drive(a, b, d, e), c.x, c.z, c.y0, c.half);
    const pen = r.filter(q => !q.skip && !q.died && q.best < c.half - 0.25 && q.bestY < c.y1 - 0.3); cres.push({ ...c, pen: pen.length, maxUp: Math.max(0, ...r.map(q => q.maxUp || 0)), jit: Math.max(0, ...r.map(q => q.jit || 0)), r }); }
  // confirm 'inside' clusters: 2 m bins
  const bins = new Map(); for (const r of rows.filter(r => r.kind === 'inside' || r.kind === 'clip')) { const k = Math.round(r.x / 2) + ',' + Math.round(r.z / 2) + ',' + Math.round(r.ph); if (!bins.has(k)) bins.set(k, r); }
  const conf = []; for (const r of [...bins.values()].slice(0, 600)) { const d = await p.evaluate((a, b, c) => __cs.drive(a, b, c, 0.2), r.x, r.z, r.ph); conf.push({ ...r, reached: d.filter(q => !q.skip && !q.died && q.best < 0.45 && Math.abs(q.bestY - r.ph) < 0.3).length, tried: d.filter(q => !q.skip).length }); }
  fs.writeFileSync(OUT + `c2${MOB ? '_mobile' : ''}_L${l}.json`, JSON.stringify({ bake, rows, cop, cres, conf }));
  console.log('L' + l, 'colliders', cres.length, 'pen', cres.filter(c => c.pen).length, 'stepPop>0.3', cres.filter(c => c.maxUp > 0.3).length, 'jit>2', cres.filter(c => c.jit > 2).length, 'insideConfirmed', conf.filter(c => c.reached).length, '/', conf.length, Date.now() - t0, 'ms');
}
await b.close();
