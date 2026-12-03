import puppeteer from 'puppeteer-core';
const BASE='https://lumen-shade-game.pvnick.workers.dev/'; const OUT='/workspace/lumen-playtest/v711/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
// name, x, z, f, yaw(π = facing +z), sw
const spots=[['00_shrine',0,12,0.09,Math.PI,'00'],['01_brook',0,32,0.12,Math.PI,'00'],['02_log_latch',0,44,0.14,Math.PI,'00'],['03_gate',1,58,0.15,Math.PI,'00'],['04_stile',0,78,0.18,Math.PI,'10'],['05_spine_steps',-2.5,86,0.25,Math.PI,'10'],['06_spinegate',0,131,0.23,Math.PI,'10'],['07_ink_meadow',-6,146,0.26,Math.PI,'10'],['08_hedges_log2',0,162,0.32,Math.PI,'10'],['09_drift',0,176,0.36,Math.PI,'10'],['10_ditch_bell',-6,186,0.40,Math.PI,'10'],['11_sluice',0,194,0.42,Math.PI,'11'],['12_crestwatch',0,212,0.45,Math.PI,'11'],['13_redsun_basin',0,218,0.50,Math.PI,'11'],['14_lee',0,227,0.53,Math.PI,'11'],['15_west_lane',-9,226,0.53,Math.PI,'11'],['16_knoll_goal',0,243,0.55,Math.PI,'11'],['17_look_back',0,240,0.55,0,'11']];
for(const [tag,W,H,mob] of [['desk',1280,720,false],['p7p',412,915,true]]){
 const p=await b.newPage(); await p.setViewport({width:W,height:H,isMobile:mob,hasTouch:mob,deviceScaleFactor:1});
 await p.goto(BASE+`?capture&autoplay&level=v7-first-light&q=${mob?'mobile':'high'}`,{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
 await p.evaluate(()=>__game.hideCard());
 for(const [name,x,z,f,yaw,sw] of spots){
  const info=await p.evaluate((x,z,f,yaw,sw)=>{const G=__game,P=G.P; G.world.sw[0]=+sw[0]; G.world.sw[1]=+sw[1]; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); P.vel&&P.vel.set(0,0,0); G.yaw=yaw; G.frame(45,true); return {z, y:+P.pos.y.toFixed(2), gy:+G.groundAt(21000+x,z).toFixed(2), meter:+G.meter.toFixed(0), st:G.state, status:G.v7.status, cam:+G.cam.dist.toFixed(2)};},x,z,f,yaw,sw);
  await p.screenshot({path:`${OUT}cap71_${tag}_${name}.png`}); console.log(tag,name,JSON.stringify(info));
 }
 await p.close();
}
await b.close();
