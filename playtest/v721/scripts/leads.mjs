// Spot-check the parent's visible-browser leads on v7.0-rc L1 (real-time page, no ?capture) + capture page for movement/exposure.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const URLS = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const out = {};
for (const u of URLS) {
  const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const cons = [];
  p.on('console', m => cons.push(m.type() + ': ' + m.text().slice(0, 160)));
  await p.goto(u, { waitUntil: 'load', timeout: 180000 }); await p.waitForFunction('window.__game', { timeout: 180000 });
  const snap = () => p.evaluate(() => { const v = id => { const e = document.getElementById(id); return e ? { text: e.textContent.trim().slice(0, 40), shown: !!(e.offsetParent || e.getClientRects().length) && getComputedStyle(e).visibility !== 'hidden' } : null; };
    const st = document.getElementById('start'); return { state: __game.state, startVisible: st && !st.classList.contains('hidden'), ver: v('ver'), verStart: v('verStart'), artNote: v('artLoadNote'), playHit: (() => { const pb = document.getElementById('playBtn'); if (!pb) return null; const r = pb.getBoundingClientRect(); const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return h ? (h.id || h.tagName) : null; })(), dist: document.getElementById('dist')?.textContent }; });
  const s1 = await snap(); await new Promise(r => setTimeout(r, 8000)); const s2 = await snap();
  await p.screenshot({ path: `/workspace/lumen-playtest/v7rc/shots/lead_title_${URLS.indexOf(u)}.png` });
  // click Play and press Enter
  const pb = await p.$('#playBtn'); let clickErr = null; try { await pb.click(); } catch (e) { clickErr = e.message.slice(0, 80); } await new Promise(r => setTimeout(r, 1500)); const s3 = await snap();
  out[u] = { s1, s2, afterPlayClick: s3, clickErr, audioWarnings: cons.filter(c => /AudioContext/.test(c)).length, audioWarnSample: cons.find(c => /AudioContext/.test(c)), consoleErrors: cons.filter(c => c.startsWith('error')).slice(0, 5) };
  await p.close();
}
if (process.env.NOSIM) { console.log(JSON.stringify(out).slice(0, 3000)); await b.close(); process.exit(0); }
// movement + first-stretch exposure in deterministic sim
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 });
await p.goto('http://127.0.0.1:8770/?capture&q=high', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame');
out.sim = await p.evaluate(() => { const G = __game; G.startGame(1); G.hideCard(); G.frame(5, false); const P = G.P, z0 = P.pos.z, x0 = P.pos.x, d0 = G.world.goal ? Math.hypot(G.world.goal.x - P.pos.x, G.world.goal.z - P.pos.z) : null;
  const plan = G.solve(1, { margin: 25 }); G.startGame(1); G.hideCard(); const tr = []; const s = plan.steps.filter(s => s.type === 'walk').slice(0, 6); let t = 0;
  for (const st of s) { let n = 0; while (n++ < 300) { const dx = st.p[0] - P.pos.x, dz = st.p[2] - P.pos.z; if (Math.hypot(dx, dz) < 0.8) break; G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; G.sim(1 / 30); t += 1 / 30; if (n % 15 === 0) tr.push([+t.toFixed(1), +P.pos.x.toFixed(1), +P.pos.z.toFixed(1), G.status, +G.meter.toFixed(0), G.v7.status]); } }
  G.keys.KeyW = false; const moved = Math.hypot(P.pos.x - x0, P.pos.z - z0); return { secs: +t.toFixed(1), moved: +moved.toFixed(1), speed: +(moved / t).toFixed(2), goalDist0: d0, firstStretch: tr.slice(0, 14), dist: document.getElementById('dist').textContent }; });
fs.writeFileSync('/workspace/lumen-playtest/v7rc/logs/leads.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out).slice(0, 4000)); await b.close();
