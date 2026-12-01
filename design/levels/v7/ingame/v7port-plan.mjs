// prints a solver plan step by step. Usage: node v7port-plan.mjs <id> <q> [margin] [t0f] [sw0 csv]
import puppeteer from 'puppeteer-core';
const [,, lid, Q = 'high', margin = '0', t0f = '', sw0 = '', base = 'http://localhost:8840/'] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.goto(base + `?capture&autoplay&q=${Q}&level=${lid}`, { waitUntil: 'load', timeout: 120000 });
await p.waitForFunction('window.__game && window.__game.frame', { timeout: 60000 });
const r = await p.evaluate((lid, margin, t0f, sw0) => { const G = __game, w = G.world, l = G.LEVELS.findIndex(d => d.id === lid); const t0 = t0f ? +t0f * w.day : w.startF * w.day; const o = { tEnd: t0 + 2 * (w.day + w.night), t0 }; if (+margin) o.margin = +margin; if (sw0) o.sw0 = sw0.split(',').map(Number);
  const x = G.solve(l, o); if (!x.ok) return 'FAIL ' + JSON.stringify({ exp: x.expansions });
  return x.steps.map(s => `${s.type.padEnd(5)} ${s.node.padEnd(6)} t=${String(s.t).padStart(6)} f=${s.f.toFixed(3)} m=${String(s.m).padStart(3)} sw=${s.sw}${s.label ? ' ' + s.label : ''}${s.gate ? ' [' + s.gate + ']' : ''}`).join('\n'); }, lid, margin, t0f, sw0);
console.log(r); await b.close();
