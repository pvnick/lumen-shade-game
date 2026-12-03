import puppeteer from 'puppeteer-core';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const set=(f,x,z,yaw,pitch,dist)=>p.evaluate(([f,x,z,yaw,pitch,dist])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(40,false); G.meter=100; G.yaw=yaw; G.pitch=pitch; G.dist=dist; G.setTime(f); G.frame(2,true);G.meter=100;},[f,x,z,yaw,pitch,dist]);
const views=[['lee55',0.55,0,229,Math.PI,1.2,15],['lee45',0.45,0,229,Math.PI,1.2,15],['hedge44',0.44,-8,174.5,Math.PI,1.25,16],['meadow40',0.30,0,30,Math.PI,0.5,9]];
for(const [nm,f,x,z,yaw,pitch,dist] of views){
 await set(f,x,z,yaw,pitch,dist);
 const info=await p.evaluate(()=>{const sc=__game.world.group.parent; let lights=[],n=0; sc.traverse(o=>{ if(o.isLight)lights.push([o.type,o.castShadow,+o.intensity.toFixed(2),o.color.getHexString()]); });return {lights,type:sc.type};});
 if(nm==='lee55')console.log(JSON.stringify(info));
 await new Promise(r=>setTimeout(r,200)); await p.screenshot({path:OUT+`v721_sh_on_${nm}.png`});
 await p.evaluate(()=>{const sc=__game.world.group.parent; window.__rs=[]; sc.traverse(o=>{ if(o.isMesh&&o.receiveShadow){window.__rs.push(o);o.receiveShadow=false;} }); __game.meter=100; __game.frame(1,true);});
 await new Promise(r=>setTimeout(r,200)); await p.screenshot({path:OUT+`v721_sh_off_${nm}.png`});
 await p.evaluate(()=>{window.__rs.forEach(o=>o.receiveShadow=true); __game.frame(1,true);});
 console.log(nm,'done');
}
await b.close();
