import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v722/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const set=(f,x,z,yaw,pitch,dist)=>p.evaluate(([f,x,z,yaw,pitch,dist])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(40,false); G.meter=100; G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.setTime(f); G.frame(2,true);G.meter=100;},[f,x,z,yaw,pitch,dist]);
const views=[['lee55',0.55,0,229,Math.PI,1.2,15],['lee45',0.45,0,229,Math.PI,1.2,15],['hedge44',0.44,-8,174.5,Math.PI,1.25,16],['meadow30',0.30,0,30,Math.PI,0.5,9],['lane60',0.60,0,120,Math.PI,0.5,9],['crest80',0.80,0,210,Math.PI,0.5,9],['gate_lee55',0.55,0,230,Math.PI,0.4,6]];
const res=[];
for(const [nm,f,x,z,yaw,pitch,dist] of views){
 await set(f,x,z,yaw,pitch,dist);
 const info=await p.evaluate(()=>{const sc=__game.world.group.parent; const L=[]; sc.traverse(o=>{ if(o.isDirectionalLight)L.push([o.castShadow,+o.intensity.toFixed(2),o.color.getHexString(),o.position.toArray().map(v=>Math.round(v))]); }); return {L,sky:__game.sky&&0,act:null};});
 await new Promise(r=>setTimeout(r,150)); await p.screenshot({path:OUT+`v722_al_on_${nm}.png`});
 await p.evaluate(()=>{const sc=__game.world.group.parent; window.__al=[]; sc.traverse(o=>{ if(o.isDirectionalLight&&o.intensity<0){window.__al.push(o);} }); window.__al.forEach(o=>{o.visible=false;}); __game.meter=100; __game.frame(1,true);});
 await new Promise(r=>setTimeout(r,150)); await p.screenshot({path:OUT+`v722_al_off_${nm}.png`});
 await p.evaluate(()=>{window.__al.forEach(o=>o.visible=true); __game.frame(1,true);});
 res.push({nm,f,...info}); console.log(nm,JSON.stringify(info.L));
}
fs.writeFileSync('/workspace/lumen-playtest/v722/l1/antilight722.json',JSON.stringify(res,null,1)); await b.close();
