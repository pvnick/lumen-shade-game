// 2D light map of a ported level at given times. Usage: node v7port-probe2.mjs <id> <q> <f1,f2,..> [sw e.g. 0,1] [base]
// Each map: one line per harness row; '.' sun, 'd' dapple, 's' shade, 'L' lamp, 'X'/'x' evil sun on sun/shade, ' ' not walkable, '|' gate shut on an edge into the cell
import puppeteer from 'puppeteer-core';
const [,, lid, Q = 'high', fl = '0.2', swS = '', base = 'http://localhost:8840/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.goto(base + `?capture&autoplay&q=${Q}&level=${lid}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 });
const out = await p.evaluate((fl, swS) => { const G = __game, w = G.world, K = G.K, LM = w.v7 && w.v7.light; const sw = swS ? swS.split(',').map(Number) : w.def.swInit(w);
  const cells = w.nav.nodes.map((n, i) => { const [x, z] = n.name.split(',').map(Number); return { x, z, n, i }; }); const NX = Math.max(...cells.map(c => c.x)) + 1, NZ = Math.max(...cells.map(c => c.z)) + 1;
  const res = []; for (const fs of fl.split(',')) { const t = fs.startsWith('t') ? +fs.slice(1) : +fs * w.day; K.setSunAt(t); w.def.apply(w, K, t, true, sw);
    const g = Array.from({ length: NZ }, () => Array(NX).fill(' '));
    for (const c of cells) { const n = c.n, v3 = new K.V3(n.p[0], n.p[1], n.p[2]); let ch; if (K.nearLamp(v3)) ch = 'L'; else { let e = t >= w.day ? 0 : K.sunExposure(v3) * (LM ? LM.goodIntensity : 1); if (w.def.light) e = Math.max(e, w.def.light(w, K, v3)); const ev = LM && LM.evilAt ? LM.evilAt(v3) : 0; ch = ev > 0.26 ? (e > 0.62 ? 'X' : 'x') : e > 0.62 ? '.' : e > 0.26 ? 'd' : 's'; } g[c.z][c.x] = ch; }
    for (const e of w.nav.edges) if (e.gate && !e.gate(w, sw)) { const A = cells[e.a], B = cells[e.b]; g[B.z][B.x] = '|'; }
    res.push(`t=${t.toFixed(1)} f=${(t / w.day).toFixed(3)} sw=${sw.join('')}\n` + g.map((r, z) => String(z).padStart(2) + ' ' + r.join('')).join('\n')); }
  return res; }, fl, swS);
console.log(out.join('\n')); await b.close();
