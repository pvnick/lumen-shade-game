import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=303bfec&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o=[];
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const walk=(pts)=>{ const tr=[]; for(const [x,z] of pts){ let t=0; while(t<14){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.5||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.step(1/30,1); t+=1/30; if(Math.round(t*30)%15==0)tr.push([+(q.x-OX).toFixed(1),+q.z.toFixed(1),+G.meter.toFixed(0),+(G.clockT/G.DAY).toFixed(3)]); } } G.keys.KeyW=false; return tr; };
 for(const f of [0.4,0.5,0.55,0.6,0.65]){ reset(f,1); tp(0,184); const tr=walk([[0,189],[-3,191],[-7.5,192.2]]); o.push({f,state:G.state,cause:G.deathCause,end:[+(G.P.pos.x-OX).toFixed(1),+G.P.pos.z.toFixed(1)],tr:tr.slice(-4),fEnd:+(G.clockT/G.DAY).toFixed(3)}); }
 return o;});
for(const r of R) console.log(JSON.stringify(r)); await b.close();
