import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,out=[]; G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1;
 for(const f of [0.2,0.3,0.36,0.4,0.44]){ G.teleport(OX-2,G.groundAt(OX-2,184)+0.05,184); G.setTime(f); G.step(1/30,3); const li=G.world.v7.lightInfoAt(G.P.pos,G.clockT); const row={f,gap:typeof G.nextGoGap==='function'?G.nextGoGap():'n/a',li,can:G.canNonLampSunSkip(),exp:+G.exposure.toFixed(2),status:G.v7.status}; 
  // scan over time
  const scan=[]; for(let d=0; d<40; d+=4){ const t=G.clockT+d; const l2=G.world.v7.lightInfoAt(G.P.pos,t); scan.push([d,l2?+l2.value.toFixed(2):null]); } row.scan=scan; out.push(row);} return out;});
for(const r of R) console.log(JSON.stringify(r)); await b.close();
