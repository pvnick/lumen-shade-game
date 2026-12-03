import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 reset(0.12);
 o.hop=[];
 for(const [nm,x,z,zEnd,zs0,w] of [['brook',0,35.2,40,35.9,0],['brook-edge',9.6,35.2,40,35.9,0],['ditch',-8.5,188.8,194,189,0],['ditch-cross',-8,188.9,194,189,0]]){ reset(nm==='brook'||nm==='brook-edge'?0.12:0.4); if(nm.startsWith('ditch')) G.world.sw[0]=1; G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.P.vel.set(0,0,0); G.step(1/30,3); G.yaw=Math.PI; G.keys.KeyW=true; let mxY=0,mxZ=0; for(let i=0;i<300;i++){ if(i%20===0)G.jump(); G.step(1/30,1); mxY=Math.max(mxY,G.P.pos.y); mxZ=Math.max(mxZ,G.P.pos.z);} G.keys.KeyW=false; o.hop.push([nm,x,z,'end',+G.P.pos.z.toFixed(2),+G.P.pos.y.toFixed(2),'maxY',+mxY.toFixed(2),'maxZ',+mxZ.toFixed(2),G.state]); }
 return o;});
console.log(JSON.stringify(R)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/hop711.json',JSON.stringify(R,null,1)); await b.close();
