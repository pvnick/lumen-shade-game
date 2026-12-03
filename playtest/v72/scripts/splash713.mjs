import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const spl=()=>G.sfxLog.filter(x=>x==='splash').length;
 const seq=(name,x,zS,zWall,yawIn,yawOut,f,sw,fast)=>{ const K=fast?0.5:1; reset(f,sw); tp(x,zS); G.sfxLog.length=0; const out=[]; 
   const phase=(label,yaw,secs,keys)=>{ G.yaw=yaw; for(const k of ['KeyW','KeyA','KeyD','KeyS'])G.keys[k]=false; for(const k of keys)G.keys[k]=true; G.step(1/30,Math.round(secs*K*30)); out.push([label,spl(),+(G.P.pos.z).toFixed(1),G.state]); };
   phase('push in 3s',yawIn,3,['KeyW']); phase('keep pushing 3s',yawIn,3,['KeyW']); phase('strafe along face 1.5s',yawIn,1.5,['KeyA']); phase('back off 1.5s',yawIn,1.5,['KeyS']); phase('push again 2s (re-arm?)',yawIn,2,['KeyW']); phase('back off 1.5s',yawIn,1.5,['KeyS']); phase('push third 2s',yawIn,2,['KeyW']);
   for(const k of ['KeyW','KeyA','KeyD','KeyS'])G.keys[k]=false; o[name]=out; };
 seq('brook',0,31,35.5,Math.PI,0,0.12,0); seq('ditch',0,184,188.5,Math.PI,0,0.405,1,true);
 // jump spam at the face: splash?
 reset(0.12,0); tp(0,34.6); G.sfxLog.length=0; G.yaw=Math.PI; G.keys.KeyW=true; for(let i=0;i<6;i++){G.jump(); G.step(1/30,40);} G.keys.KeyW=false; o.jumpSpamBrook=[spl(), +G.P.pos.z.toFixed(1), G.state];
 // time-based: continuous 10s push
 reset(0.12,0); tp(0,32); G.sfxLog.length=0; G.yaw=Math.PI; G.keys.KeyW=true; G.step(1/30,300); G.keys.KeyW=false; o.push10s=[spl()];
 return o;});
console.log(JSON.stringify(R,null,1)); fs.writeFileSync('/workspace/lumen-playtest/v713/l1/splash713.json',JSON.stringify(R,null,1)); await b.close();
