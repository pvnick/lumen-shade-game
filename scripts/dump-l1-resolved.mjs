// Dump the resolved Level 1 (def after ?variant=, world data, solver nav map, gate truth tables, dressing meta)
// plus the exact Float32 terrain heights, for refactor parity checks. Usage:
//   node scripts/dump-l1-resolved.mjs --out=<dir> [--slots=default,a,b,c]
// Writes <dir>/<slot>.json and <dir>/<slot>.heights.f32 (raw little-endian Float32 bytes of def.terrain.heights).
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch } from './lib-browser.mjs';

const argv = process.argv.slice(2);
const outArg = argv.find((a) => a.startsWith('--out='));
const slotArg = argv.find((a) => a.startsWith('--slots='));
if (!outArg) { console.error('--out=<dir> required'); process.exit(2); }
const outDir = path.resolve(outArg.slice(6));
const slots = slotArg ? slotArg.slice(8).split(',') : ['default', 'a', 'b', 'c'];
fs.mkdirSync(outDir, { recursive: true });

const { srv, url } = await startServer();
const browser = await launch('dump');
let exit = 0;
for (const slot of slots) {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let q = '?capture&autoplay&q=low&level=1';
  if (slot !== 'default') q += '&variant=' + slot;
  await page.goto(url + q, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction('window.__game && window.__game.solve', { timeout: 120000 });
  const r = await page.evaluate(() => {
    const G = window.__game;
    const plan = G.solve(1, {});
    const w = G.world;
    const NSW = 7;
    const states = [];
    for (let m = 0; m < 1 << NSW; m++) states.push(Array.from({ length: NSW }, (_, i) => (m >> i) & 1));
    const tt = (fn) => states.map((sw) => (fn(sw) ? '1' : '0')).join('');
    const ser = (v, depth = 0, seen = new WeakSet()) => {
      if (v === null || v === undefined) return v === null ? null : '[undef]';
      const t = typeof v;
      if (t === 'number') return Number.isFinite(v) ? v : String(v);
      if (t === 'string' || t === 'boolean') return v;
      if (t === 'function') return '[fn]';
      if (t !== 'object') return String(v);
      if (ArrayBuffer.isView(v)) return { typed: v.constructor.name, length: v.length };
      if (seen.has(v)) return '[cycle]';
      if (depth > 12) return '[deep]';
      const proto = Object.getPrototypeOf(v);
      if (!Array.isArray(v) && proto !== Object.prototype && proto !== null) return '[obj:' + (v.constructor && v.constructor.name) + ']';
      seen.add(v);
      let o;
      if (Array.isArray(v)) o = v.map((x) => ser(x, depth + 1, seen));
      else { o = {}; for (const k of Object.keys(v).sort()) o[k] = ser(v[k], depth + 1, seen); }
      seen.delete(v);
      return o;
    };
    const def = w.def;
    const nav = w.nav;
    const out = {};
    out.def = ser(def);
    out.swInit = def.swInit ? def.swInit(w) : null;
    out.world = { day: w.day, night: w.night, startF: w.startF, rules: ser(w.rules), goal: ser(w.goal), sw: ser(w.sw) };
    out.nav = {
      start: nav.start, goal: nav.goal, id: ser(nav.id),
      nodes: nav.nodes.map((n) => ser(n)),
      edges: nav.edges.map((e) => ({ ...ser(e), gateTT: e.gate ? tt((sw) => e.gate(w, sw)) : null })),
    };
    out.gateBarriers = (w._gateBarriers || []).map((g) => ({ y0: g.y0, y1: g.y1, open: tt((sw) => g.open(sw)), box: ser({ ...g.box }) }));
    const plainBox = (b) => { const o = {}; for (const k of Object.keys(b).sort()) { const x = b[k]; if (x === null || ['number', 'string', 'boolean'].includes(typeof x)) o[k] = x; else if (Array.isArray(x) && x.every((y) => typeof y === 'number')) o[k] = x; } return o; };
    out.boxes = (w.boxes || []).map(plainBox);
    out.lamps = (w.lamps || []).map((L) => ({ name: L.name, kind: L.kind, pos: L.pos ? [L.pos.x, L.pos.y, L.pos.z] : null, r: L.r, respawn: ser(L.respawn), goal: !!L.goal }));
    out.inter = (w.inter || []).map((it) => ({ pos: it.pos ? [it.pos.x, it.pos.y, it.pos.z] : null, r: it.r, sfx: it.sfx, label: typeof it.label === 'function' ? it.label() : it.label }));
    out.terrainMeta = ser(w.terrainMeta);
    out.terrainBounds = ser(w.terrainBounds);
    const T = w.terrain;
    out.terrain = T ? { origin: ser(T.origin), size: ser(T.size), res: T.res, nX: T.nX, nZ: T.nZ, heightsLen: T.heights ? T.heights.length : null } : null;
    // physics heights sampled on the grid (catches any difference in the runtime terrain instance)
    const gs = [];
    if (T && G.groundAt) for (let lz = -10; lz <= 270; lz += 2) for (let lx = -40; lx <= 40; lx += 2) gs.push(G.groundAt(21000 + lx, lz));
    out.groundAtGrid = gs;
    const gw = w._groundedWorld;
    // the art layer's spec: only the fields it reads (terrainFromSpec + water edges); heights compared bit-exactly below
    const ARTKEYS = ['id', 'origin', 'terrain', 'bounds', 'startLamp', 'spawn', 'lamps', 'zones', 'walls', 'acts', 'rooms', 'waterEdges'];
    const spec = gw && gw.spec;
    out.groundedSpec = spec ? Object.fromEntries(ARTKEYS.map((k) => [k, k === 'terrain' ? ser({ ...spec.terrain, heights: undefined }) : ser(spec[k])])) : null;
    // resolved orbits + physics, observed through the runtime (same APIs on main and the branch):
    // both suns every 0.5 s over a full day+night (switches all off and all on), light->rate decisions over a grid of
    // places / times / switch states, and the meter drain rule for each status.
    const mech = w.mechanics;
    const allOff = Array(NSW).fill(0), allOn = Array(NSW).fill(1);
    out.orbitSamples = mech && mech.orbitAt ? [allOff, allOn].map((sw) => { const a = []; for (let t = 0; t < w.day + w.night; t += 0.5) a.push(ser(mech.orbitAt(t, sw))); return a; }) : null;
    const rs = [];
    if (mech && mech.evalRate && G.K && G.K.V3) {
      for (const sw of [allOff, [1, 1, 0, 1, 0, 0, 0], allOn]) for (let lz = 10; lz <= 250; lz += 20) for (const lx of [-8, 0, 8]) for (const t of [5, 40, 80, 120, 150, 170]) {
        const p = G.K.V3(); p.x = 21000 + lx; p.z = lz; p.y = (G.groundAt ? G.groundAt(21000 + lx, lz) : 0) + 0.5;
        const e = mech.evalRate(p, t, sw);
        rs.push([lz, lx, t, sw.join(''), e.rate, e.evil, e.evilExtra, e.good, !!e.eclipse]);
      }
    }
    out.rateSamples = rs;
    out.drainRule = G.currentDrainRate ? [true, false].flatMap((isDay) => ['sun', 'dapple', 'shade'].map((status) => [isDay, status, G.currentDrainRate({ isDay, status })])).concat([[true, 'canopy', G.currentDrainRate({ isDay: true, onCanopyFloor: true })]]) : null;
    out.plan = { ok: !!plan.ok, steps: (plan.steps || []).map((s) => ser(s)), minMeter: plan.minMeter, tEndF: plan.tEndF };
    const toB64 = (f32) => { const u8 = new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    const toB64f64 = (f64) => { const u8 = new Uint8Array(f64.buffer); let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    const hDef = def.terrain && def.terrain.heights;
    const hW = T && T.heights;
    out._heightsDef = hDef ? toB64(hDef instanceof Float32Array ? hDef : Float32Array.from(hDef)) : null;
    const hS = spec && spec.terrain && spec.terrain.heights;
    out._heightsSpec = hS ? toB64(Float32Array.from(hS)) : null;
    out._heightsSpecF64 = hS ? toB64f64(Float64Array.from(hS)) : null;
    out._heightsWorld = hW ? toB64(hW instanceof Float32Array ? hW : Float32Array.from(hW)) : null;
    return out;
  });
  const hDef = r._heightsDef; const hW = r._heightsWorld;
  const hS = r._heightsSpec; const hS64 = r._heightsSpecF64;
  delete r._heightsDef; delete r._heightsWorld; delete r._heightsSpec; delete r._heightsSpecF64;
  if (hS) fs.writeFileSync(path.join(outDir, slot + '.spec-heights.f32'), Buffer.from(hS, 'base64'));
  if (hS64) fs.writeFileSync(path.join(outDir, slot + '.spec-heights.f64'), Buffer.from(hS64, 'base64'));
  r.errors = errs;
  if (hDef) fs.writeFileSync(path.join(outDir, slot + '.heights.f32'), Buffer.from(hDef, 'base64'));
  if (hW) fs.writeFileSync(path.join(outDir, slot + '.world-heights.f32'), Buffer.from(hW, 'base64'));
  fs.writeFileSync(path.join(outDir, slot + '.json'), JSON.stringify(r, null, 1) + '\n');
  console.log('[dump] ' + slot + ': nav ' + r.nav.nodes.length + ' nodes / ' + r.nav.edges.length + ' edges, boxes ' + r.boxes.length + ', plan ok=' + r.plan.ok + ' steps=' + r.plan.steps.length + ', errors ' + errs.length);
  if (errs.length) exit = 1;
  await page.close();
}
await browser.close();
srv.close();
process.exit(exit);
