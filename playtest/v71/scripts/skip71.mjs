import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.step');
console.log(JSON.stringify(await p.evaluate(()=>{const G=__game,OX=21000,o=[];
 const test=(lz,f0,f1,mode)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1;G.world.sw[1]=1; G.teleport(OX,G.groundAt(OX,lz+1.5)+0.05,lz+1.5); G.step(1/30,10); G.setTime(f0); G.step(1/30,2);
  let frames=0; const c0=G.clockT;
  if(mode==='tap'){ G.press('rest'); } if(mode==='hold'){ G.keys.KeyE=true; G.input.restHeld=true; G.press('rest'); }
  while(G.f<f1 && frames<30*400){ G.step(1/30,1); frames++; if(mode==='hold' && frames%2===0){} }
  G.keys.KeyE=false; G.input.restHeld=false; return {lamp:lz,f0,f1,mode,realSec:+(frames/30).toFixed(1),gameSec:+(G.clockT-c0).toFixed(1),waiting:G.waiting,sunSkip:JSON.stringify(G.sunSkipInfo||null).slice(0,160),status:G.status}; };
 const t2=(x,z,f0,f1,mode)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1;G.world.sw[1]=1; G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.step(1/30,5); G.setTime(f0); G.step(1/30,2); let fr=0; const c0=G.clockT; if(mode==='hold'){G.keys.KeyE=true;G.input.restHeld=true;G.press('rest');} while(G.f<f1&&fr<30*200&&G.state==='play'){G.step(1/30,1);fr++;} G.keys.KeyE=false;G.input.restHeld=false; return {x,z,f0,f1,mode,realSec:+(fr/30).toFixed(1),gameSec:+(G.clockT-c0).toFixed(1),st:G.state,m:+G.meter.toFixed(0),status:G.status,canNon:G.canNonLampSunSkip,hint:document.getElementById('hint')?.textContent}; };
 for(const [x,z,f0,f1] of [[-2,184,0.36,0.41],[0,229,0.47,0.50],[0,160,0.30,0.32]]){ o.push(t2(x,z,f0,f1,'none')); o.push(t2(x,z,f0,f1,'hold')); }
 return o;})));
await b.close();
