// prints a light map (row = time) along the nav nodes of one harness row for a ported level. Usage: node v7port-probe.mjs <id> <q> <row> <f0> <f1> <df>
import puppeteer from 'puppeteer-core';
const [,, lid, Q = 'high', row = '3', f0 = '0.05', f1 = '0.95', df = '0.05', base = 'http://localhost:8840/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.goto(base + `?capture&autoplay&q=${Q}&level=${lid}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 });
const out = await p.evaluate((row, f0, f1, df) => { const G = __game, w = G.world, K = G.K, LM = w.v7 && w.v7.light; const ns = w.nav.nodes.filter(n => n.name.endsWith(',' + row)).sort((a, b) => +a.name.split(',')[0] - +b.name.split(',')[0]);
  const lines = []; for (let f = f0; f <= f1 + 1e-9; f += df) { const t = f * w.day; K.setSunAt(t); w.def.apply(w, K, t, true, w.sw || []); let s = '';
    for (const n of ns) { const v3 = new K.V3(n.p[0], n.p[1], n.p[2]); if (K.nearLamp(v3)) { s += 'L'; continue; } const e = G.expAt(n.p[0], n.p[1], n.p[2]) * (LM ? LM.goodIntensity : 1); const ev = LM && LM.evilAt ? LM.evilAt(v3) : 0;
      s += ev > 0.26 ? (e > 0.62 ? 'X' : 'x') : e > 0.62 ? '.' : e > 0.26 ? 'd' : 's'; }
    lines.push(`f${f.toFixed(2)} ${s}`); } return { first: ns[0].name, last: ns[ns.length - 1].name, lines }; }, +row, +f0, +f1, +df);
console.log(`row ${row}: ${out.first} .. ${out.last}   (. sun, d dapple, s shade, L lamp, X/x evil sun on sun/shade)`); out.lines.forEach(l => console.log(l)); await b.close();
