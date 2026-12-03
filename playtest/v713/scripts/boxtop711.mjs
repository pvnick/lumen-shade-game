import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 reset(0.12);
 o.ground=[[0,34],[0,35],[0,36],[0,37],[0,38],[0,39],[5,37]].map(([x,z])=>[x,z,+G.groundAt(OX+x,z).toFixed(2)]);
 o.dg=[[-8.5,189],[-8.5,190],[-8.5,191],[-8.5,192]].map(([x,z])=>[x,z,+G.groundAt(OX+x,z).toFixed(2)]);
 // drop onto the box top
 G.teleport(OX,3,37); G.P.vel.set(0,0,0); G.step(1/30,40); o.drop=[+G.P.pos.y.toFixed(2),+G.P.pos.z.toFixed(2)];
 // walk across the top
 G.keys.KeyW=true; G.yaw=Math.PI; G.step(1/30,90); G.keys.KeyW=false; o.afterWalk=[+G.P.pos.y.toFixed(2),+G.P.pos.z.toFixed(2),G.state];
 // landing of too-short jumps: take-off z 32.0..35.5, where does Foto end?
 o.shortJumps=[];
 for(let z=30;z<=35.6;z+=0.5){ reset(0.12); G.teleport(OX,G.groundAt(OX,z)+0.05,z); G.P.vel.set(0,0,0); G.step(1/30,3); G.yaw=Math.PI; G.keys.KeyW=true; let j=false,mxY=0; for(let i=0;i<200;i++){ if(!j&&G.P.pos.z>=z+0.01){} if(!j){G.jump();j=true;} G.step(1/30,1); mxY=Math.max(mxY,G.P.pos.y);} G.keys.KeyW=false; o.shortJumps.push([+z.toFixed(1),+G.P.pos.z.toFixed(2),+G.P.pos.y.toFixed(2),+mxY.toFixed(2)]); }
 return o;});
console.log(JSON.stringify(R)); fs.writeFileSync('/workspace/lumen-playtest/v711/l1/boxtop711.json',JSON.stringify(R,null,1)); await b.close();
