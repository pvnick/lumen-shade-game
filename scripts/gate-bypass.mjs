// Gate-bypass regression (Sentinel v8.0.0-34f7024 #1): with every trial unsolved, scripted jump / double-jump /
// extra-tap / sprint sequences (Luminous Dash was removed) launched at each closed gate line (Gate I z=62, Gate II z=198, Gate III z=244) across
// the whole valley width must never put Foto on the far side. Exit 1 on any crossing.
// Usage: node scripts/gate-bypass.mjs [--json=out.json]
import fs from 'node:fs';
import { startServer, launch } from './lib-browser.mjs';

const jsonArg = process.argv.find((a) => a.startsWith('--json='));
const { srv, url } = await startServer();
const browser = await launch('gates');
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
    const W = G.world, [OX, OZ] = W.def.origin;
    const K = G.keys;
    const DT = 1 / 30;
    const run = (sec) => { for (let i = 0; i < Math.round(sec / DT); i++) { G.meter = 100; G.step(DT, 1); } };
    const clear = () => { for (const k of Object.keys(K)) K[k] = false; };
    const gates = [{ name: 'Gate I', z: 62 }, { name: 'Gate II', z: 198 }, { name: 'Gate III', z: 244 }];
    const seqs = [
      { id: 'sentinel', hold: 1.5, gap: 0.3, tapAt: 0.4 },
      { id: 'quick', hold: 0.25, gap: 0.15, tapAt: 0.2 },
      { id: 'late-tap', hold: 0.9, gap: 0.35, tapAt: 0.7 },
    ];
    const out = { runs: 0, crossings: [], maxHeight: 0 };
    for (const g of gates) {
      for (let x = -16.5; x <= 16.51; x += 1.5) {
        for (const d of [2.2, 3.5, 5]) {
          for (const s of seqs) {
            W.sw.fill(0);
            clear();
            G.setTime(0.2);
            const sx = OX + x, sz = OZ + g.z - d;
            G.teleport(sx, G.groundAt(sx, sz) + 0.05, sz);
            G.P.vel.set(0, 0, 0);
            G.yaw = Math.PI; // face north (+Z)
            run(0.3);
            const y0 = G.P.pos.y;
            K.KeyW = true; K.ShiftLeft = true;
            K.Space = true; G.jump();
            let peak = 0, crossed = false, warped = false, lx = G.P.pos.x, lzp = G.P.pos.z;
            // a crossing is a continuous trajectory to the far side (respawn/teleport warps are not crossings)
            const watch = (sec) => {
              for (let i = 0; i < Math.round(sec / DT); i++) {
                G.meter = 100; G.step(DT, 1);
                const p = G.P.pos;
                if (Math.hypot(p.x - lx, p.z - lzp) > 2.5) warped = true;
                lx = p.x; lzp = p.z;
                if (!warped) { peak = Math.max(peak, p.y - y0); if (p.z - OZ > g.z + 0.9) crossed = true; }
              }
            };
            watch(s.hold);
            K.Space = false;
            watch(s.gap);
            G.jump();
            watch(s.tapAt);
            K.Space = true; G.jump(); // extra mid-air tap (no third jump may exist)
            watch(2.5);
            K.Space = false; K.ShiftLeft = false;
            watch(3);
            clear();
            out.runs++;
            out.maxHeight = Math.max(out.maxHeight, peak);
            const lz = G.P.pos.z - OZ;
            if (warped) out.warps = (out.warps || 0) + 1;
            if (crossed) out.crossings.push({ gate: g.name, x, d, seq: s.id, endZ: +lz.toFixed(2), peak: +peak.toFixed(2) });
          }
        }
      }
    }
    // Positive control: once a gate's trial switches are solved, Foto walks straight through the opening.
    const openSw = { 'Gate I': [0], 'Gate II': [0, 1, 3], 'Gate III': [0, 1, 3, 4, 6] };
    out.openPass = {};
    for (const g of gates) {
      W.sw.fill(0);
      for (const i of openSw[g.name]) W.sw[i] = 1;
      clear();
      G.setTime(0.2);
      const sz = OZ + g.z - 3;
      G.teleport(OX, G.groundAt(OX, sz) + 0.05, sz);
      G.P.vel.set(0, 0, 0);
      G.yaw = Math.PI;
      run(4); // let the gate mover sink
      K.KeyW = true;
      run(3);
      clear();
      out.openPass[g.name] = +(G.P.pos.z - OZ - g.z).toFixed(2);
    }
    W.sw.fill(0);
    return out;
  });
  res.errors = errs;
} finally {
  await browser.close();
  srv.close();
}
const byGate = {};
for (const c of res.crossings) byGate[c.gate] = (byGate[c.gate] || 0) + 1;
console.log(`[gates] ${res.runs} scripted jump/double-jump/sprint-jump runs at closed Gates I-III, peak jump height ${res.maxHeight.toFixed(2)} m, crossings: ${res.crossings.length} ${JSON.stringify(byGate)}`);
for (const c of res.crossings.slice(0, 12)) console.log('   BYPASS', JSON.stringify(c));
if (jsonArg) fs.writeFileSync(jsonArg.slice(7), JSON.stringify(res, null, 2));
const openOk = Object.values(res.openPass || {}).length === 3 && Object.values(res.openPass).every((dz) => dz > 1.5);
console.log(`[gates] solved gates walkable: ${openOk} ${JSON.stringify(res.openPass)}`);
const pass = res.runs > 0 && res.crossings.length === 0 && res.errors.length === 0 && openOk;
console.log(`GATES_SUMMARY ${JSON.stringify({ pass, runs: res.runs, crossings: res.crossings.length, byGate, openPass: res.openPass })}`);
process.exit(pass ? 0 : 1);
