import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,out=[];
 const lane=(x,f0)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1; G.world.sw[1]=1; G.setTime(f0); G.step(1/30,2); G.teleport(OX,G.groundAt(OX,212)+0.05,212); G.step(1/30,2); let mn=100;
   for(const [px,pz] of [[x,214],[x,224],[x,234],[x,244],[0,248],[0,254]]){ let t=0; while(t<15){const q=G.P.pos; const dx=OX+px-q.x,dz=pz-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.step(1/30,1); t+=1/30; mn=Math.min(mn,G.meter);} G.keys.KeyW=false; if(G.state!=='play')break; }
   return G.state==='levelwon'?'W'+Math.round(mn):('d@z'+Math.round(G.P.pos.z)+':'+G.deathCause+'@f'+G.f.toFixed(3)); };
 for(const f of [0.46,0.47,0.48,0.49,0.50]) out.push([f, lane(0,f), lane(4,f)]);
 return out;});
for(const r of R) console.log(r.join('  ')); await b.close();
