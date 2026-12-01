// Collision sweep (capture mode, update-only frames). Per level:
//  A) props: every top-level object / instance in W.group with a solid-looking AABB -> drive Foto at its centre from 4 directions
//     (2 walk, 2 sprint), record the closest approach, whether he got inside the AABB core, and whether a physics collider covers the centre.
//  B) ground grid: raycast down onto the rendered meshes (visual top) vs findGround (physics) every GSTEP m; drop-test flagged points.
//  C) coplanar surfaces: ray hits from two different meshes within 2 cm of each other at the top (z-fight candidates).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const LV = (process.argv[2] || '0,1,2,3,4,5').split(',').map(Number); const GSTEP = +(process.env.GSTEP || 2.5);
const OUT = '/workspace/lumen-playtest/ac6da95/collision/'; fs.mkdirSync(OUT, { recursive: true });
const MOB = !!process.env.MOBILE;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport(MOB ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 720 });
p.on('pageerror', e => console.log('pageerror', e.message));
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
await p.evaluate(() => {
  const G = __game;
  const cls = (m) => { const ms = Array.isArray(m.material) ? m.material : [m.material]; return ms.every(x => x && (x.alphaTest > 0 || x.transparent)); };
  window.__cs = {
    props() {
      const W = G.world, root = W.group; root.updateMatrixWorld(true); const out = [];
      const add = (name, box, kind, alpha) => { const s = box.getSize(new box.min.constructor()); out.push({ name, kind, alpha, min: box.min.toArray().map(v => +v.toFixed(2)), max: box.max.toArray().map(v => +v.toFixed(2)), size: s.toArray().map(v => +v.toFixed(2)) }); };
      for (const c of root.children) {
        let gbox = null, nm = c.name, allAlpha = true, any = false;
        c.traverse(o => { if (!o.isMesh) return; const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const M4 = o.matrixWorld.constructor;
          if (o.isInstancedMesh) { const im = new M4(), m = new M4(); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); m.multiplyMatrices(o.matrixWorld, im); add((o.name || o.parent?.name || 'inst') + '#' + i, g.boundingBox.clone().applyMatrix4(m), 'inst', cls(o)); } return; }
          any = true; const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld); gbox = gbox ? gbox.union(bb) : bb; if (!cls(o)) allAlpha = false; nm = nm || o.name || (o.material && o.material.name); });
        if (any && gbox) add(nm || c.type, gbox, 'obj', allAlpha);
      }
      return out;
    },
    colliderAt(x, z, y) { const W = G.world; const hits = [];
      for (const b of W.boxes) { const px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz; if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd && y < b.y1 && y + 1 > b.y0) hits.push('box'); }
      for (const c of W.cyls) if (Math.hypot(x - c.x, z - c.z) <= c.r && y < c.y1 && y + 1 > c.y0) hits.push('cyl');
      return hits; },
    drive(cx, cz, ymin, ymax, half) {
      const res = []; const P = G.P;
      for (const [k, a] of [[0, 0], [1, Math.PI / 2], [2, Math.PI], [3, -Math.PI / 2]]) {
        const sprint = k % 2 === 1; const R = Math.max(half + 2.5, 3); const sx = cx + Math.sin(a) * R, sz = cz + Math.cos(a) * R;
        const gy = G.findGround(sx, sz, ymin + 1.5); if (!isFinite(gy) || gy < -1e6) { res.push({ k, skip: 'noGround' }); continue; }
        G.teleport(sx, gy + 0.05, sz); P.vel.set(0, 0, 0); for (const kk in G.keys) G.keys[kk] = false; G.frame(3, false);
        let best = 1e9, inside = 0, maxUp = 0, jit = 0, last = P.pos.y, lastDy = 0, bestY = null;
        for (let f = 0; f < 75; f++) { const dx = cx - P.pos.x, dz = cz - P.pos.z; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.keys.ShiftLeft = sprint; G.meter = 100;
          G.frame(1, false); if (G.state !== 'play') { G.enter(+G.level); break; }
          const d = Math.hypot(cx - P.pos.x, cz - P.pos.z); if (d < best) { best = d; bestY = P.pos.y; }
          if (d < half * 0.35 && P.pos.y < ymax - 0.3 && P.pos.y + 0.9 > ymin) inside++;
          const dy = P.pos.y - last; if (P.ground && dy > maxUp) maxUp = dy; if (P.ground && Math.abs(dy) > 0.01 && Math.abs(lastDy) > 0.01 && Math.sign(dy) !== Math.sign(lastDy)) jit++; lastDy = dy; last = P.pos.y; }
        for (const kk in G.keys) G.keys[kk] = false;
        res.push({ k, sprint, best: +best.toFixed(2), bestY: bestY == null ? null : +bestY.toFixed(2), inside, maxUp: +maxUp.toFixed(2), jit, end: [P.pos.x, P.pos.y, P.pos.z].map(v => +v.toFixed(2)) });
      }
      return res;
    },
    meshes() { const ms = []; G.world.group.traverse(o => { if (o.isMesh && !cls(o)) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); ms.push(o); } }); return ms; },
    ground(step) {
      const W = G.world; const ms = this.meshes(); const V3 = G.P.pos.constructor; const [x0, x1, z0, z1] = W.bounds; const rows = [];
      const boxes = ms.map(m => { if (m.isInstancedMesh) { if (m.computeBoundingBox) m.computeBoundingBox(); return (m.boundingBox || m.geometry.boundingBox).clone().applyMatrix4(m.matrixWorld); } return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); });
      const rc = { ray: { origin: new V3(), direction: new V3(0, -1, 0) }, near: 0, far: 1e4, params: { Mesh: {}, Line: { threshold: 1 }, Points: { threshold: 1 } }, layers: { test: () => true }, camera: null };
      for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) {
        rc.ray.origin.set(x, 300, z); const hits = [];
        for (let i = 0; i < ms.length; i++) { const bb = boxes[i]; if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) continue; const h = []; try { ms[i].raycast(rc, h); } catch (e) { continue; }
          for (const q of h) { const ny = q.face ? q.face.normal.clone().transformDirection(ms[i].matrixWorld).y : 1; hits.push({ y: q.point.y, ny, n: ms[i].name || ms[i].parent?.name || ms[i].material?.name || '?', id: ms[i].id }); } }
        hits.sort((a, b) => b.y - a.y); const up = hits.filter(h => h.ny > 0.3);
        const vis = up.length ? up[0].y : null; const phys = G.findGround(x, z, (vis ?? 0) + 0.6);
        const cop = up.length > 1 ? up.filter(h => h.id !== up[0].id && Math.abs(h.y - up[0].y) < 0.02).map(h => h.n) : [];
        rows.push([+x.toFixed(2), +z.toFixed(2), vis == null ? null : +vis.toFixed(3), phys < -1e6 ? null : +phys.toFixed(3), up[0]?.n || null, cop.length ? up[0].n + '|' + [...new Set(cop)].join(',') : null]);
      }
      return rows;
    },
    drop(x, z, vy) { const P = G.P; G.teleport(x, vy + 1.2, z); P.vel.set(0, 0, 0); for (const k in G.keys) G.keys[k] = false; let st = 'ok'; for (let i = 0; i < 45; i++) { G.meter = 100; G.frame(1, false); if (G.state !== 'play') { st = G.state; G.enter(+G.level); break; } } return { y: +P.pos.y.toFixed(3), st, ground: P.ground }; },
  };
});
for (const l of LV) {
  const t0 = Date.now(); await p.evaluate(l => { __game.enter(l); __game.frame(2, false); }, l);
  const props = await p.evaluate(() => __cs.props());
  const test = props.filter(q => !q.alpha && q.size[1] >= 0.6 && Math.max(q.size[0], q.size[2]) >= 0.3 && Math.max(q.size[0], q.size[2]) <= 25);
  const pr = [];
  for (const q of test) {
    const cx = (q.min[0] + q.max[0]) / 2, cz = (q.min[2] + q.max[2]) / 2, half = Math.min(q.size[0], q.size[2]) / 2;
    const gy = await p.evaluate((x, z, y) => __game.findGround(x, z, y), cx, cz, q.min[1] + 0.6);
    if (q.min[1] > (gy < -1e6 ? -1e6 : gy) + 2.2) continue;
    const col = await p.evaluate((x, z, y) => __cs.colliderAt(x, z, y), cx, cz, Math.max(q.min[1], gy < -1e6 ? q.min[1] : gy) + 0.2);
    const r = await p.evaluate((a, b, c, d, e) => __cs.drive(a, b, c, d, e), cx, cz, q.min[1], q.max[1], half);
    const thr = r.filter(x => !x.skip && x.inside > 2 && x.bestY != null && x.bestY < q.max[1] - 0.3);
    pr.push({ ...q, c: [+cx.toFixed(2), +cz.toFixed(2)], collider: col.length > 0, through: thr.length, r });
  }
  const ground = await p.evaluate(s => __cs.ground(s), GSTEP);
  const flags = ground.filter(g => (g[2] != null && (g[3] == null || Math.abs(g[2] - g[3]) > 0.25)) || (g[2] == null && g[3] != null));
  const drops = [];
  for (const g of flags.slice(0, 400)) { if (g[2] == null) continue; const d = await p.evaluate((x, z, v) => __cs.drop(x, z, v), g[0], g[1], g[2]); drops.push([...g, d.y, d.st]); }
  console.log(`L${l} props ${props.length} tested ${pr.length} through ${pr.filter(x => x.through).length} noCollider ${pr.filter(x => !x.collider).length} grid ${ground.length} flags ${flags.length} coplanar ${ground.filter(g => g[5]).length} ${Date.now() - t0}ms`);
  fs.writeFileSync(OUT + `collision${MOB ? '_mobile' : ''}_L${l}.json`, JSON.stringify({ props: pr, ground, drops }));
}
await b.close();
