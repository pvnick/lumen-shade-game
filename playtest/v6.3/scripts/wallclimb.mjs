// Adversarial: can Foto jump / double-jump onto maze walls and walk over them (sequence break)? Also: does dropping
// in from random points leave him stuck inside geometry or below the floor?
import { open, shot } from './lib.mjs';
const { b, p, errs } = await open('?capture&autoplay&q=low&level=1', { w: 960, h: 540 });
await p.waitForFunction('window.__game.frame');
for (const lvl of [1, 2, 3, 4, 5]) {
  const r = await p.evaluate((lvl) => {
    const G = __game; G.enter(lvl); const w = G.world, P = G.P, out = { lvl, name: w.def.name, nc: 0, tries: 0, tops: [], stuck: [], under: [] };
    const rnd = (() => { let s = 12345 + lvl; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const cands = w.boxes.filter(bx => !bx.thin && bx.y1 - w.floorY > 0.8 && bx.y1 - w.floorY < 3.2 && (bx.hw < 1.5 || bx.hd < 1.5)); out.nc = cands.length;
    for (let k = 0; k < 120 && cands.length; k++) {
      const bx = cands[Math.floor(rnd() * cands.length)];
      const thinX = bx.hw < bx.hd, side = rnd() < 0.5 ? -1 : 1;
      const lx = thinX ? side * (bx.hw + 1.4) : (rnd() - 0.5) * bx.hw, lz = thinX ? (rnd() - 0.5) * bx.hd : side * (bx.hd + 1.4);
      const x = bx.x + bx.c * lx + bx.s * lz, z = bx.z - bx.s * lx + bx.c * lz;
      const gy = G.findGround(x, z, bx.y0 + 0.6);
      if (gy > bx.y0 + 0.3) continue; out.tries++;
      G.enter(lvl); G.teleport(x, gy, z); P.vel.set(0, 0, 0); G.meter = 100;
      G.yaw = Math.atan2(-(bx.x - x), -(bx.z - z)); G.keys.KeyW = true; G.keys.ShiftLeft = true;
      G.jump(); for (let i = 0; i < 10; i++) G.frame(1, false); G.jump(); for (let i = 0; i < 25; i++) G.frame(1, false);
      G.keys.KeyW = false; G.keys.ShiftLeft = false; for (let i = 0; i < 10; i++) G.frame(1, false);
      if (P.pos.y > gy + 0.7 && P.ground) out.tops.push({ wallTop: +bx.y1.toFixed(2), from: [+x.toFixed(1), +gy.toFixed(1), +z.toFixed(1)], at: [+P.pos.x.toFixed(1), +P.pos.y.toFixed(2), +P.pos.z.toFixed(1)] });
    }
    const bd = w.bounds;
    for (let k = 0; k < 80; k++) {
      const x = bd[0] + rnd() * (bd[1] - bd[0]), z = bd[2] + rnd() * (bd[3] - bd[2]);
      G.enter(lvl); G.teleport(x, (w.def.start[1] || 0) + 12, z); P.vel.set(0, 0, 0);
      for (let i = 0; i < 60; i++) { G.frame(1, false); G.meter = 100; }
      if (G.state !== 'play') continue;
      const y0 = P.pos.y; let moved = 0;
      for (const yaw of [0, 1.57, 3.14, 4.71]) { const sx = P.pos.x, sz = P.pos.z; G.yaw = yaw; G.keys.KeyW = true; for (let i = 0; i < 15; i++) { G.frame(1, false); G.meter = 100; } G.keys.KeyW = false; moved = Math.max(moved, Math.hypot(P.pos.x - sx, P.pos.z - sz)); }
      if (moved < 0.3) out.stuck.push([+x.toFixed(1), +y0.toFixed(2), +z.toFixed(1)]);
      if (y0 < w.floorY - 0.5 && w.killY < -1e8) out.under.push([+x.toFixed(1), +y0.toFixed(2), +z.toFixed(1)]);
    }
    return out;
  }, lvl);
  console.log(JSON.stringify(r));
  if (r.tops.length) { const t = r.tops[0]; await p.evaluate((lvl, t) => { const G = __game; G.enter(lvl); G.teleport(...t.at); G.pitch = 0.7; G.dist = 9; G.frame(20); }, lvl, t); await shot(p, `wallclimb_L${lvl}`); }
}
console.log('ERRS', errs.slice(0, 5)); await b.close();
