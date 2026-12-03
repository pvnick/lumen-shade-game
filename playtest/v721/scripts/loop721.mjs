import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const walk=(pts)=>{ let minM=100; for(const [x,z] of pts){ let t=0; while(t<10){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.5||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.step(1/30,1); t+=1/30; minM=Math.min(minM,G.meter);} } G.keys.KeyW=false; return [G.state==='play'?'ok':'DEAD:'+G.deathCause,+(G.P.pos.x-OX).toFixed(1),+G.P.pos.z.toFixed(1),+minM.toFixed(0)]; };
 const T={ 'straight x-8':[[-8,172],[-8,187]], 'straight x-6':[[-6,172],[-6,187]], 'straight x-10':[[-10,172],[-10,187]], 'east loop':[[-8,174],[-3,176],[-3,185],[-8,187]], 'west pass x-12.5':[[-12.5,176],[-12.5,187]], 'west pass x-13.3':[[-13.3,176],[-13.3,187]], 'east edge x-4.5':[[-4.5,176],[-4.5,187]] };
 for(const [k,pts] of Object.entries(T)){ reset(0.46,1); tp(pts[0][0],pts[0][1]-2); o[k]=walk(pts); }
 // standing inside the old wall footprint and at 188.5
 reset(0.46,1); tp(-3,188.5); G.step(1/30,90); o.standOld=[G.state,+G.meter.toFixed(0)];
 return o;});
console.log(JSON.stringify(R,null,1)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/loop721.json',JSON.stringify(R,null,1)); await b.close();
