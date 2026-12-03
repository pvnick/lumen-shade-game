import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/gfx/alphone/'; fs.mkdirSync(OUT,{recursive:true});
const UA='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setUserAgent(UA); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
console.log(await p.evaluate(()=>__game.quality));
for(const [sp,x,z] of [['crest',0,210]]) for(const f of [0.30,0.36,0.48,0.66]){
  await p.evaluate(([f,x,z])=>{const G=__game; G.meter=100; G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.frame(60,false); G.meter=100; G.yaw=Math.PI; G.pitch=0.5; G.dist=9; G.setTime(f); G.frame(2,true);G.meter=100;},[f,x,z]);
  const L=await p.evaluate(()=>{const o=[];__game.world.group.parent.traverse(l=>{if(l.isDirectionalLight&&l.castShadow)o.push(+l.intensity.toFixed(2));});return o;});
  const tag=`${sp}_f${Math.round(f*100)}`; await new Promise(r=>setTimeout(r,100)); await p.screenshot({path:OUT+tag+'_on.png'});
  await p.evaluate(()=>{window.__al=[]; __game.world.group.parent.traverse(o=>{if(o.isDirectionalLight&&o.intensity<0)window.__al.push(o);}); window.__al.forEach(o=>o.visible=false); __game.meter=100; __game.frame(1,true);});
  await new Promise(r=>setTimeout(r,100)); await p.screenshot({path:OUT+tag+'_off.png'});
  await p.evaluate(()=>{window.__al.forEach(o=>o.visible=true);__game.frame(1,true);}); console.log(tag,L);
}
await b.close();
