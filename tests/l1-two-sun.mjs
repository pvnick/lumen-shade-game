#!/usr/bin/env node
// l1-two-sun-shade gates: the hedges' baseline shade follows both suns, drains at rules.shade where drawn (drawn == drain),
// hold spots stay safe, no double drain on the hedge walls, the solver sees it; rest hands follow the offset; hedge hands reach with five fingers.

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
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  try {
    const { page, pageErrors } = await openPage(browser, srv);
    const R = await page.evaluate(async (OX) => {
      const G = __game, TS = await import('/two-sun.js'), L1 = await import('/l1-fingers.js');
      const reset = (f) => { G.enter(1); G.hideCard(); G.setTime(f); for (const k in G.keys) G.keys[k] = false; G.step(1 / 30, 3); };
      const V = G.P.pos.constructor;
      const zoneAt = (x, z) => G.world.v7.zoneAt(new V(OX + x, G.groundAt(OX + x, z) + 0.5, z), G.clockT, G.world.sw);
      const out = { times: {} };
      let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (const f of [0.13, 0.30, 0.40, 0.70]) {
        reset(f);
        const W = G.world, F = W.fingers, S = F.sunShade, st = S.state, def = W.def;
        const T = { key: st.key, o: st.o, drains: st.drains };
        // 1. the offset is the formula, from the live suns (hedges sit in act2_hedges: smudge)
        const pres = TS.sunPresence(G.K, W), ref = TS.twoSunOffset(pres.G, pres.wg, pres.E, pres.weOn * TS.TWO_SUN.EVIL_MODE_W.smudge);
        T.formulaErr = Math.max(...Object.values(st.o).map(o => Math.hypot(o[0] - ref[0], o[1] - ref[1])));
        T.sun = [G.K.sunDir.x, G.K.sunDir.y, G.K.sunDir.z].map(v => +v.toFixed(2)); T.weOn = pres.weOn;
        // 2. drawn == drain over the mask rect: clearly drawn (mask >= 0.3) drains, undrawn (< 0.02) never drains as baseline;
        //    only points within 0.3 m of a capsule's rim edge may disagree (25 cm mask pixels, linear filtering)
        const caps = (() => { const fps = (W.zoneScatterFootprints || []).filter(q => L1.HEDGE_SUN_SHADE.zones.includes(q.zone)); return L1.hedgeShadeCapsules(fps, st.o); })();
        const rim = L1.HEDGE_SUN_SHADE.rim;
        const edgeD = (x, z) => { let m = 1e9; for (const [ax, az, bx, bz, r] of caps) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; const t = l2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; m = Math.min(m, Math.abs(Math.hypot(x - ax - dx * t, z - az - dz * t) - (r + rim))); } for (const h of L1.L1_HOLD_SPOTS) m = Math.min(m, Math.abs(Math.hypot(x - h[0], z - h[1]) - h[2])); return m; };
        const rect = st.rect; let agree = 0, edge = 0, wall = 0, other = 0; const bad = [];
        for (let i = 0; i < 3000; i++) {
          const x = rect[0] + rnd() * (rect[2] - rect[0]), z = rect[1] + rnd() * (rect[3] - rect[1]);
          const m = S.maskAt(x, z), h = zoneAt(x, z);
          if (h && h.hit === 'wall') { wall++; continue; }
          const base = !!(h && h.zoneId === 'hedgeSunShade');
          if (h && !base) { other++; if (m >= 0.3 && h.hit === 'shade') { agree++; } continue; }   // another shade zone owns it: still shade (one rate)
          const drawn = m >= 0.3, none = m < 0.02;
          if ((drawn && base) || (none && !base) || (!drawn && !none)) agree++;
          else if (edgeD(x, z) < 0.3) edge++;
          else if (bad.length < 6) bad.push([+x.toFixed(2), +z.toFixed(2), +m.toFixed(2), base]);
        }
        T.dd = { agree, edge, wall, other, bad, drawnPx: (() => { let n = 0; for (let i = 0; i < 400; i++) if (S.maskAt(rect[0] + rnd() * (rect[2] - rect[0]), rect[1] + rnd() * (rect[3] - rect[1])) > 0.3) n++; return n; })() };
        // 3. a point in the body of the shade, clear of walls / hands / holds: live drain rate and the solver's rate
        let P = null;
        for (const [ax, az, bx, bz, r] of caps) for (const u of [0.2, 0.4, 0.6, 0.8, 1.0]) {
          if (P) break;
          const x = ax + (bx - ax) * u, z = az + (bz - az) * u, h = zoneAt(x, z);
          if (h && h.zoneId === 'hedgeSunShade' && S.maskAt(x, z) > 0.9 && Math.abs(x) < 7.5 && !L1.L1_HOLD_SPOTS.some(q => Math.hypot(x - q[0], z - q[1]) < q[2] + 1) && !G.K.nearLamp(new V(OX + x, 0, z))) { P = [x, z]; break; }
        }
        T.pt = P; T.shadeRule = G.world.rules.shade;
        { const sp = G.world.fingers.sources.find(q => q.id === 'spineOak'); const t = sp.geo.tris; const cx = (t[0] + t[2] + t[4]) / 3, cz = (t[1] + t[3] + t[5]) / 3; const r = G.v7.evalRate(OX + cx, G.groundAt(OX + cx, cz) + 0.5, cz); T.oakRate = r && +(r.rate - r.evilExtra).toFixed(2); }
        if (P) {
          const rate = G.v7.evalRate(OX + P[0], G.groundAt(OX + P[0], P[1]) + 0.5, P[1]);
          T.solverRate = rate && +(rate.rate - rate.evilExtra).toFixed(2); T.evilExtra = rate && +rate.evilExtra.toFixed(2);
          G.teleport(OX + P[0], G.groundAt(OX + P[0], P[1]) + 0.05, P[1]); G.P.vel.set(0, 0, 0); G.step(1 / 30, 3);
          const m0 = G.meter; G.step(1 / 30, 30); T.liveRate = +((G.meter - m0) - T.evilExtra).toFixed(2); T.status = G.status; T.v7status = G.v7.status;
        }
        // 4. the drift hedge wall box overlapped by its own baseline: the wall rate only (no 50 + 14)
        const hb = def.zones.find(z => z.id === 'hedgeS').shape;
        const wr = G.v7.evalRate(OX + hb.x + hb.w / 2 - 0.5, G.groundAt(OX + hb.x + hb.w / 2 - 0.5, hb.z) + 0.5, hb.z);
        T.wallRate = wr && +wr.rate.toFixed(2);
        // 5. hold spots: never baseline shade
        T.holdHits = L1.L1_HOLD_SPOTS.filter(h => h[1] > 150 && h[1] < 195).map(h => { let n = 0; for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * (h[2] - 0.05); const q = zoneAt(h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r); if (q && q.zoneId === 'hedgeSunShade') n++; } return n; }).reduce((a, b) => a + b, 0);
        // 6. rest hands follow the offset: dir within one quantum (+ blend) of atan2(o) of their own spot; GPU buffer == zones
        T.rest = {};
        for (const s of L1.L1_FINGER_SOURCES) {
          const [cx, cz] = s.trunk || s.origin, tw = TS.twoSunAt(pres, def, cx, cz), r = F.rest(s.id), L = Math.hypot(...tw.o);
          let d = r.dir - Math.atan2(tw.o[1], tw.o[0]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          T.rest[s.id] = { dirErrDeg: +(Math.abs(d) * 180 / Math.PI).toFixed(1), L: +L.toFixed(2), key: r.key, tips: r.tips, tris: r.tris, lensMax: Math.max(...r.lens) };
        }
        const drawn = F.drawnTris(); let k = 0, maxErr = 0;
        for (const part of F.parts()) { const z = W.v7.zones.list.find(q => q.id === part.id); for (let i = 0; i < z.shape.tris.length; i++, k++) maxErr = Math.max(maxErr, Math.abs(z.shape.tris[i] - drawn[k])); }
        T.bufErr = maxErr; T.bufN = drawn.length;
        out.times[f] = T;
      }
      // 7. the solver view moves with time: a point shaded at f 0.13 and lit at f 0.40 (or the reverse), queried the way the solver does
      {
        reset(0.13); const cA = G.world.fingers.sunShade.state;
        const capsA = L1.hedgeShadeCapsules((G.world.zoneScatterFootprints || []).filter(q => L1.HEDGE_SUN_SHADE.zones.includes(q.zone)), cA.o);
        let found = null;
        for (const [ax, az, bx, bz] of capsA) {
          const x = ax + (bx - ax) * 0.8, z = az + (bz - az) * 0.8;
          const at = (f) => { G.K.setSunAt(f * G.DAY); G.world.def.apply(G.world, G.K, f * G.DAY, true, G.world.sw); const q = G.world.v7.zoneAt(new V(OX + x, G.groundAt(OX + x, z) + 0.5, z), f * G.DAY, G.world.sw); return q ? q.zoneId : null; };
          const a = at(0.13), b = at(0.40);
          if (a === 'hedgeSunShade' && b !== 'hedgeSunShade' && b == null) { found = { x: +x.toFixed(2), z: +z.toFixed(2), a, b }; break; }
        }
        out.solverMoves = found;
      }
      // 8. hedge hands: Foto idles in the corridor at midday -> a hedge hand stirs and reaches with five fingers, never through the bushes
      {
        reset(0.40); const F = G.world.fingers; F.arm();
        const x = 0, z = 163.4; G.teleport(OX + x, G.groundAt(OX + x, z) + 0.05, z); G.P.vel.set(0, 0, 0);
        let stir = null, close = null, tips = 0, through = 0; const boxes = G.world.def.zones.filter(q => /^hedge|^driftHedge/.test(q.id) && q.shape.type === 'box').map(q => q.shape);
        for (let i = 0; i < 30 * 7; i++) {
          G.step(1 / 30, 1);
          const S = F.sources.filter(s => /^hedge|^driftHedge/.test(s.id));
          for (const s of S) {
            if (s.st === 'stir' && !stir) stir = { id: s.id, t: +(i / 30).toFixed(2) };
            if (s.st === 'close' && !close) close = { id: s.id, t: +(i / 30).toFixed(2) };
            if (s.st === 'stir' && s.p > 0.9) tips = Math.max(tips, (s.geo.tips || []).length / 2);
            if (s.st !== 'idle') { const t = s.geo.tris; for (let j = 0; j < t.length; j += 6) { const cx = (t[j] + t[j + 2] + t[j + 4]) / 3, cz = (t[j + 1] + t[j + 3] + t[j + 5]) / 3; if (boxes.some(b => Math.abs(cx - b.x) < b.w / 2 - 0.15 && Math.abs(cz - b.z) < b.d / 2 - 0.15)) through++; } }
          }
        }
        out.hedgeLinger = { stir, close, tips, through };
      }
      return out;
    }, OX);
    console.log(JSON.stringify(R, null, 1));
    for (const [f, T] of Object.entries(R.times)) {
      check(T.formulaErr < 0.03, `f ${f}: hedge shade offset = w_g(-G.xz/G.y) + w_e(E.xz/E.y) from the live suns (err ${T.formulaErr.toFixed(4)} <= one 2.5 cm/m repaint quantum; o ${JSON.stringify(T.o.hedgeS)})`);
      check(T.dd.bad.length === 0 && T.dd.agree > 2000 && T.dd.drawnPx > 10, `f ${f}: baseline drawn == drain (${T.dd.agree} agree, ${T.dd.edge} within 0.3 m of the soft rim, ${T.dd.wall} in a hedge wall, ${T.dd.other} in another shade zone; bad ${JSON.stringify(T.dd.bad)})`);
      if (!T.pt && +f < 0.248) { console.log(`NOTE: f ${f}: no free walkable baseline point (the morning shade falls west of the hedges, the corridor is under the timed hedgeVeil gate); drain checked at the other times`); }
      else check(T.pt && Math.abs(T.solverRate + T.shadeRule) < 0.01 && T.solverRate === T.oakRate, `f ${f}: the solver reads the L1 shade rate (rules.shade 14 x drainMul 1.5 = ${T.shadeRule} /s, same as an oak hand: ${T.oakRate}) in the baseline shade, plus the existing evil-sun extra (${T.solverRate} + ${T.evilExtra} at ${JSON.stringify(T.pt)})`);
      if (T.pt || +f >= 0.248) check(T.pt && Math.abs(T.liveRate + T.shadeRule) <= 1.5 && T.status === 'shade', `f ${f}: Foto standing in it loses the shade rate (~${T.shadeRule} per second) (${T.liveRate} in 1 s after the evil extra ${T.evilExtra}; status ${T.status})`);
      check(Math.abs(T.wallRate + 50) < 0.01, `f ${f}: inside a hedge wall the wall rate only, no double drain (${T.wallRate})`);
      check(T.holdHits === 0, `f ${f}: hold spots by the hedges never read baseline shade (${T.holdHits} hits)`);
      const restBad = Object.entries(T.rest).filter(([id, r]) => r.key !== 'authored' && r.key !== 'none' && r.L > 0.35 && r.dirErrDeg > 1.5);
      check(restBad.length === 0, `f ${f}: every sun-driven rest hand points along its two-sun offset (${JSON.stringify(Object.fromEntries(Object.entries(T.rest).map(([k, r]) => [k, r.dirErrDeg])))})`);
      check(Object.values(T.rest).every(r => r.tips === 0 && (r.lensMax === 0 || r.tris === 0)), `f ${f}: every L1 hand at rest is a normal shade patch: no fingertips, finger lengths 0 (${JSON.stringify(Object.fromEntries(Object.entries(T.rest).map(([k, r]) => [k, r.tips + '/' + r.tris])))} tips/tris)`);
      check(['hedgeShadeS', 'hedgeShadeN', 'driftHedgeShade'].every(id => T.rest[id].tris === 0), `f ${f}: the hedge linger hands add no resting shade of their own (the baseline is the shade)`);
      check(T.bufErr < 1e-3 && T.bufN > 1000, `f ${f}: GPU buffer == zone triangles after the rest hands moved (err ${T.bufErr})`);
    }
    const t13 = R.times['0.13'], t40 = R.times['0.4'];
    check(t13.o.hedgeS[0] < -1 && Math.hypot(...t40.o.hedgeS) < Math.hypot(...t13.o.hedgeS), `low morning sun (east) throws the hedge shade far west; midday shorter (${JSON.stringify(t13.o.hedgeS)} -> ${JSON.stringify(t40.o.hedgeS)})`);
    check(!!R.solverMoves, `the solver sees the baseline move: shaded at f 0.13, lit at f 0.40 (${JSON.stringify(R.solverMoves)})`);
    const HL = R.hedgeLinger;
    check(HL.stir && HL.stir.t >= 2.9 && HL.stir.t <= 3.3, `hedge hand stirs after ~3 s idle in the corridor (${JSON.stringify(HL.stir)})`);
    check(HL.close && HL.close.t - HL.stir.t >= 2.3, `hedge hand closes only after the 2.4 s stir (${JSON.stringify(HL.close)})`);
    check(HL.tips === 5, `hedge hand reaches with five fingers (${HL.tips} tips)`);
    check(HL.through === 0, `hedge hand never passes through the bushes (${HL.through} triangles inside a hedge box)`);
    check(pageErrors.length === 0, `no page errors (${pageErrors.slice(0, 3).join(' | ')})`);
  } finally {
    await browser.close();
    srv.server.close();
  }
  console.log(failCount ? `FAILED ${failCount}` : 'ALL PASS');
  process.exit(failCount ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
