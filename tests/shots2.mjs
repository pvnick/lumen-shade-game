import puppeteer from 'puppeteer-core';
const only = process.argv[2];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({width:1280,height:720}); const errs=[];
p.on('console', m => { if (['error','warning'].includes(m.type())) errs.push(m.type()+': '+m.text()); }); p.on('pageerror', e => errs.push('pageerror: '+e.message));
await p.goto((process.argv[3]||'http://localhost:8765/') + '?t=0.3&autoplay', {waitUntil:'load'}); await new Promise(r=>setTimeout(r,3000));
const wait = ms => new Promise(r=>setTimeout(r,ms));
const shots = {
  village: `__game.setTime(0.3); __game.teleport(0,0,-62); __game.yaw=Math.PI+0.3; __game.pitch=0.3; __game.dist=8; __game.sim(1.5);`,
  canopy: `__game.setTime(0.24); __game.teleport(13.2,7.4,-9.5); __game.yaw=Math.atan2(-(18.7-13.2), -(1+9.5)); __game.pitch=0.15; __game.dist=6.5; __game.sim(2);`,
  canopy2: `__game.setTime(0.3); __game.teleport(16,7.4,38); __game.yaw=Math.atan2(-(10-16), -(45-38)) + Math.PI; __game.pitch=0.25; __game.dist=8; __game.sim(2);`,
  forest: `__game.setTime(0.2); __game.teleport(-24,0,3); __game.yaw=Math.PI*0.6; __game.pitch=0.25; __game.dist=7; __game.sim(2);`,
  smoking: `__game.setTime(0.4); __game.teleport(-40,0,40); __game.yaw=2.4; __game.pitch=0.2; __game.dist=3.2; __game.sim(2.5);`,
  ruins: `__game.setTime(0.5); __game.teleport(0,0,66); __game.yaw=Math.PI; __game.pitch=0.55; __game.dist=12; __game.sim(1.5);`,
  night: `__game.setTime(1.12); const l=__game.lamps[2]; __game.teleport(l.pos.x+2,0,l.pos.z+2); __game.yaw=0.7; __game.pitch=0.3; __game.dist=7; __game.sim(1.5);`,
  glade: `__game.setTime(0.7); __game.teleport(2,0,124); __game.yaw=Math.PI; __game.pitch=0.2; __game.dist=7; __game.sim(1.5);`,
  dead: `__game.setTime(0.4); __game.teleport(-40,0,40); __game.sim(13);`,
};
for (const [k, code] of Object.entries(shots)) {
  if (only && !only.split(',').includes(k)) continue;
  await p.evaluate(code); await wait(3500);
  const info = await p.evaluate(() => JSON.stringify({st: __game.status, m: Math.round(__game.meter), s: __game.state, shade: __game.shade.toFixed(2), fps: __game.fps.toFixed(1)}));
  console.log(k, info);
  await p.screenshot({path:`/workspace/shade-game-shots/v2-${k}.png`});
  if (k === 'dead') { await p.evaluate(() => __game.respawn()); }
}
console.log('ERRORS', errs); await b.close();
