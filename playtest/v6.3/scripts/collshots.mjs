// Screenshots + confirmations for the ranked collision spots.
import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT = '/workspace/lumen-playtest/v6.3/collision/shots/'; fs.mkdirSync(OUT, { recursive: true });
const SP = JSON.parse(fs.readFileSync(process.argv[2] || '/workspace/lumen-playtest/v6.3/collision/spots.json'));
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 960, height: 540 });
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?capture&q=high', { timeout: 180000 }); await p.waitForFunction('window.__game && __game.frame', { timeout: 180000 });
const out = [];
for (const s of SP) {
  const r = await p.evaluate(s => { const G = __game; if (+G.level !== s.l || G.state !== 'play') G.startGame(s.l); (__game.hideCard && __game.hideCard()); G.setTime(s.f ?? 0.45); const P = G.P; let log = null;
    if (s.box != null) log = { box: G.world.boxes[s.box] };
    if (s.from) { // drive from 'from' towards (x,z), sprinting if asked, record trajectory
      G.teleport(s.from[0], s.from[1], s.from[2]); P.vel.set(0, 0, 0); G.frame(4, false); const tr = []; let st = 'play';
      for (let i = 0; i < (s.frames || 90); i++) { const dx = s.x - P.pos.x, dz = s.z - P.pos.z; if (Math.hypot(dx, dz) > 0.3 || s.through) { G.yaw = Math.atan2(-dx, -dz); G.keys.KeyW = true; } else G.keys.KeyW = false; G.keys.ShiftLeft = !!s.sprint; if (s.jumpAt && s.jumpAt.includes(i)) G.jump(); G.meter = 100; G.frame(1, false); tr.push([+P.pos.x.toFixed(2), +P.pos.y.toFixed(2), +P.pos.z.toFixed(2)]); if (G.state !== 'play') { st = G.state; break; } if (s.stopAtFrame && i >= s.stopAtFrame) break; }
      G.keys.KeyW = false; G.keys.ShiftLeft = false; log = { ...(log || {}), st, end: tr.at(-1), minY: Math.min(...tr.map(t => t[1])), tr: tr.filter((_, i) => i % 10 === 0) };
      if (st !== 'play') { G.startGame(s.l); G.setTime(s.f ?? 0.45); G.teleport(...tr.at(-1)); }
    } else { G.teleport(s.x, s.y, s.z); P.vel.set(0, 0, 0); G.frame(s.settle ?? 2, false); }
    G.yaw = s.yaw ?? 0.6; G.dist = s.dist ?? 4; G.pitch = s.pitch ?? 0.35; G.meter = 100; G.frame(s.settle != null ? 1 : 6, true);
    return { ...log, pos: [P.pos.x, P.pos.y, P.pos.z].map(v => +v.toFixed(2)), state: G.state, status: G.status }; }, s);
  await p.screenshot({ path: OUT + s.id + '.png' }); out.push({ ...s, ...r }); console.log(s.id, JSON.stringify(r).slice(0, 400));
}
fs.writeFileSync(OUT + 'shots_' + (process.argv[2] || 'spots').split('/').pop().replace('.json', '') + '.json', JSON.stringify(out, null, 1)); await b.close();
