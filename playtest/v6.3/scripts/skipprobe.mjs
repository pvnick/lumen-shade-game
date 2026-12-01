// v6.1 fun proposal check: hold E in sunlight skips to the next sun window and auto-stops ~3 s early (Isles start, Temple).
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=low', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
const R = {};
for (const l of [5, 4, 1]) R['L' + l] = await p.evaluate(l => { const G = __game; G.startGame(l); G.hideCard(); G.press('begin'); G.frame(2, false); const s0 = { f: +G.f.toFixed(4), status: G.status, gap: G.nextGoGap, ev: document.getElementById('evLine').innerText };
  G.keys.KeyE = true; const tr = []; let realSec = 0; for (let i = 0; i < 30 * 40; i++) { G.frame(1, false); realSec += 1 / 30; if (i % 15 === 0) tr.push([+realSec.toFixed(1), +G.f.toFixed(4), G.waiting, G.sunSkip, G.status, +(+G.nextGoGap).toFixed(1), Math.round(G.meter)]); if (i > 10 && !G.waiting) break; }
  G.keys.KeyE = false; G.frame(2, false); return { s0, end: { f: +G.f.toFixed(4), waiting: G.waiting, gap: G.nextGoGap, hint: document.getElementById('hint').innerText, status: G.status, meter: Math.round(G.meter) }, realSec: +realSec.toFixed(1), gameSecSkipped: +((G.f - s0.f) * G.DAY).toFixed(1), tr: tr.slice(0, 40) }; }, l);
fs.writeFileSync('/workspace/lumen-playtest/v6.3/logs/skipprobe.json', JSON.stringify(R, null, 1)); for (const [k, v] of Object.entries(R)) console.log(k, JSON.stringify({ s0: v.s0, end: v.end, realSec: v.realSec, skipped: v.gameSecSkipped })); await b.close();
