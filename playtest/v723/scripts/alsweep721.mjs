import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/gfx/alsweep/'; fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
const rows=[];
for(const [sp,x,z] of [['crest',0,210],['lane',0,120]]){
 for(let f=0.06;f<0.97;f+=0.06){
  await p.evaluate(([f,x,z])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(40,false); G.meter=100; G.yaw=Math.PI; G.pitch=0.5; G.dist=9; G.setTime(f); G.frame(2,true);G.meter=100;},[f,x,z]);
  const info=await p.evaluate(()=>{const sc=__game.world.group.parent; const L=[]; sc.traverse(o=>{ if(o.isDirectionalLight&&o.castShadow)L.push(+o.intensity.toFixed(2)); }); return L;});
  const tag=`${sp}_f${String(Math.round(f*100)).padStart(2,'0')}`;
  await new Promise(r=>setTimeout(r,100)); await p.screenshot({path:OUT+tag+'_on.png'});
  await p.evaluate(()=>{const sc=__game.world.group.parent; window.__al=[]; sc.traverse(o=>{ if(o.isDirectionalLight&&o.intensity<0)window.__al.push(o); }); window.__al.forEach(o=>o.visible=false); __game.meter=100; __game.frame(1,true);});
  await new Promise(r=>setTimeout(r,100)); await p.screenshot({path:OUT+tag+'_off.png'});
  await p.evaluate(()=>{window.__al.forEach(o=>o.visible=true); __game.frame(1,true);});
  rows.push({sp,f:+f.toFixed(2),L:info}); }
}
fs.writeFileSync(OUT+'meta.json',JSON.stringify(rows)); await b.close();
