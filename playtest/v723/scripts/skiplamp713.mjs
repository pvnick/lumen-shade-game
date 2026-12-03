import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,out=[];
 const run=(x,z,f0,sw1)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1; if(sw1)G.world.sw[1]=1; G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.step(1/30,5); G.setTime(f0); G.step(1/30,3);
  G.press('rest'); G.input.restHeld=true; G.keys.KeyE=true; let n=0,minM=100,w0=false; for(;n<3000;n++){ G.step(1/30,1); minM=Math.min(minM,G.meter); if(!G.waiting && n>3) break; if(G.state!=='play')break; }
  const r={x,z,f0,realSec:+(n/30).toFixed(1),fEnd:+(G.clockT/160).toFixed(3),minM:+minM.toFixed(0),state:G.state,waiting:G.waiting}; G.keys.KeyE=false; G.input.restHeld=false; G.step(1/30,5); r.afterRelease={state:G.state,m:+G.meter.toFixed(0),f:+(G.clockT/160).toFixed(3)}; return r;};
 for(const f of [0.15,0.30,0.40,0.46,0.52,0.60]) out.push(run(0,210.2,f,true)); for(const f of [0.10,0.20]) out.push(run(0,135.2,f));

 return out;});
for(const r of R) console.log(JSON.stringify(r)); await b.close();
