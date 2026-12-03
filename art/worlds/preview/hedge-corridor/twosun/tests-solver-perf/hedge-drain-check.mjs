// usage: node hedge-drain-check.mjs <port> <outdir> [tier] -- proves the hedge baseline shade drains like an oak's shade
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [port, out, tier = 'high'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto(`http://127.0.0.1:${port}/game/?capture&q=${tier}`, { timeout: 300000 });
await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
await p.evaluate(() => { const G = __game; G.startGame(1); try { G.hideCard() } catch (e) {} });
await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
await p.evaluate(() => { const m = __game.world.v7.movers.find(q => q.id === 'hedgeCloud'); m.motion.points = [[900, 10.5, 900], [901, 10.5, 900]]; __game.frame(4, false); });   // park the moving cloud far away: it is not what is being measured
const results = [];
async function measure(label, f, pick) {
  const r = await p.evaluate(([f, pick]) => {
    const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1], ss = W.fingers.sunShade, THREE_P = G.P.pos.constructor;
    G.setTime(f); G.frame(2, false);
    const gy = (x, z) => W.terrain.groundAt(OX + x, OZ + z);
    const pt = (x, z) => new THREE_P(OX + x, gy(x, z), OZ + z);
    const zid = (x, z) => { const q = W.v7.zoneAt(pt(x, z), G.clockT, W.sw); return q ? q.zoneId : null; };
    const lamp = (x, z) => !!G.K.nearLamp(pt(x, z));
    const st = ss.state, R = st.rect;
    // classify grid
    const step = 0.25, cells = []; let nx = 0, nz = 0;
    for (let z = R[1]; z < R[3]; z += step) { nz++; nx = 0; for (let x = R[0]; x < R[2]; x += step) { nx++; cells.push({ x, z, id: zid(x, z), lamp: lamp(x, z), hit: ss.hit(x, z) }); } }
    let inside, outside, info = {};
    // Foto's reachable ground is limited (level bounds / colliders push him back): keep only cells he can actually stand on
    const stand = (c) => { G.setTime(f); G.meter = 100; G.teleport(OX + c.x, gy(c.x, c.z), OZ + c.z); G.frame(2, false); return Math.hypot(G.P.pos.x - OX - c.x, G.P.pos.z - OZ - c.z) < 0.08; };
    const expAtC = (c) => G.expAt(OX + c.x, gy(c.x, c.z) + 0.5, OZ + c.z);
    const dist = (c, set) => { let d = 1e9; for (const q of set) { const e = Math.hypot(c.x - q.x, c.z - q.z); if (e < d) d = e; } return d; };
    if (pick === 'hedge') {
      const hits = cells.filter(c => c.hit);
      const good = cells.filter(c => c.id === 'hedgeSunShade' && !c.lamp);
      const free = cells.filter(c => c.id === null && !c.lamp && !c.hit);
      const scored = good.map(c => ({ c, d: dist(c, free) })).sort((a, b) => b.d - a.d);
      let best = null; for (const sc of scored.slice(0, 400)) { if (sc.d < 0.3) break; if (stand(sc.c) && expAtC(sc.c) > 0.9) { best = sc; break; } }
      // (the drawn shade also blocks sun nowhere: expAt stays 1 unless a cloud covers it; we only need a reachable cell)
      if (!best) for (const sc of scored.slice(0, 400)) { if (sc.d < 0.3) break; if (stand(sc.c)) { best = sc; break; } }
      inside = best && best.c;
      let ob = null; if (inside) for (const c of free) { const d = dist(c, hits); const di = Math.hypot(c.x - inside.x, c.z - inside.z); if (d > 0.4 && d < 1.2 && di < 14 && (!ob || di < ob.di)) { if (stand(c) && expAtC(c) > 0.9) ob = { c, di, d }; } }
      outside = ob && ob.c; info = { nHit: hits.length, nShadeZone: good.length, insideMargin: best && +best.d.toFixed(2), outsideMargin: ob && +ob.d.toFixed(2) };
    } else if (pick === 'lamp') {
      const c = cells.filter(c => c.hit && c.lamp && c.id === 'hedgeSunShade').find(c => stand(c)); inside = c; outside = null; info = { nHitInLamp: cells.filter(c => c.hit && c.lamp).length };
    } else {
      const oz = cells.filter(c => c.id === 'fingersMeadowOak' || c.id === 'umbralIntro').filter(c => dist(c, cells.filter(q => q.id !== c.id && q.id !== 'fingersMeadowOak' && q.id !== 'umbralIntro')) > 0.5);
      inside = oz.find(c => stand(c) && expAtC(c) > 0.9) || oz[0] || null; outside = null;
    }
    const run = (c) => {
      if (!c) return null;
      G.setTime(f); G.teleport(OX + c.x, gy(c.x, c.z), OZ + c.z); G.meter = 60; G.frame(2, false); G.setTime(f + 0.0 * 0); const m0 = G.meter; const z0 = zid(c.x, c.z);
      let minE = 9; for (let i = 0; i < 10; i++) { G.frame(3, false); }
      const m1 = G.meter; return { at: [+c.x.toFixed(2), +c.z.toFixed(2)], zone: z0, lamp: c.lamp, status: G.status, meter0: +m0.toFixed(2), meter1: +m1.toFixed(2), perSec: +((m1 - m0) / (30 / 30)).toFixed(2), state: G.state, drawnHit: ss.hit(c.x, c.z), exp: +expAtC(c).toFixed(2), px: [+(G.P.pos.x - OX).toFixed(2), +(G.P.pos.z - OZ).toFixed(2)] };
    };
    // A/B: the same inside cell with the new hook switched off = what 0004 did (full sun, no drain)
    let before = null; if (inside && pick === 'hedge') { const keep = W.extraShade; W.extraShade = null; before = run(inside); W.extraShade = keep; }
    return { f, before_hook_off: before, sun: G.K.sunDir.toArray().map(v => +v.toFixed(3)), info, inside: run(inside), outside: run(outside), insideCell: inside && [inside.x, inside.z], outsideCell: outside && [outside.x, outside.z] };
  }, [f, pick]);
  results.push({ label, ...r }); console.log(label, JSON.stringify(r));
  return r;
}
for (const f of [0.13, 0.40]) {
  const r = await measure(`hedge f${f}`, f, 'hedge');
  // HUD shot: Foto inside the shade, then at the outside point
  for (const [which, cell] of [['inside', r.insideCell], ['outside', r.outsideCell]]) {
    if (!cell) continue;
    await p.evaluate(([f, cell]) => { const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1]; G.setTime(f);
      W.group.traverse(o => { if (o.name === 'Clouds_Art_Cloud_Puff') { Object.defineProperty(o, 'castShadow', { get: () => false, set: () => {}, configurable: true }); Object.defineProperty(o, 'visible', { get: () => false, set: () => {}, configurable: true }); } });
      G.teleport(OX + cell[0], W.terrain.groundAt(OX + cell[0], OZ + cell[1]), OZ + cell[1]); G.yaw = Math.PI; G.pitch = 0.95; G.dist = 9; G.meter = 70; G.frame(25, false); G.frame(1, true); }, [f, cell]);
    await p.screenshot({ path: `${out}/drain-f${f.toFixed(2)}-${which}-${tier}.jpg`, type: 'jpeg', quality: 88 });
  }
}
await measure('oak ordinary shade f0.40', 0.40, 'oak');
await measure('oak ordinary shade f0.13', 0.13, 'oak');
await measure('hedge shade inside lamp ward f0.85', 0.85, 'lamp');
await measure('hedge shade inside lamp ward f0.80', 0.80, 'lamp');
fs.writeFileSync(`${out}/drain-check-${tier}.json`, JSON.stringify(results, null, 1));
console.log('errs', errs.slice(0, 3)); await b.close();
