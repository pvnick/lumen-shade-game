import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/shots/'; fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
const lights=()=>p.evaluate(()=>{const L=[]; __game.world.group.parent.traverse(o=>{ if(o.isDirectionalLight)L.push([o.castShadow?'S':'-',+o.intensity.toFixed(2),o.color.getHexString()]); }); return L.filter(l=>l[1]!==0);});
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
console.log('L1 fresh',JSON.stringify(await lights()));
// advance L1 to a time when the anti light is on, then switch levels like the Next button (enter)
await p.evaluate(()=>{__game.setTime(0.54); __game.frame(30,false);});
console.log('L1 f.54',JSON.stringify(await lights()));
for(const lv of [2,3,5]){
 await p.evaluate((lv)=>{const G=__game; G.enter(lv); G.hideCard(); G.meter=100; G.setTime(0.45); G.frame(60,false); G.meter=100; G.yaw=Math.PI; G.pitch=0.45; G.dist=8; G.frame(2,true);},lv);
 console.log('L'+lv+' after L1',JSON.stringify(await lights()));
 await new Promise(r=>setTimeout(r,150)); await p.screenshot({path:OUT+`v721_stale_L${lv}_on.png`});
 await p.evaluate(()=>{window.__al=[]; __game.world.group.parent.traverse(o=>{if(o.isDirectionalLight&&o.intensity<0)window.__al.push(o);}); window.__al.forEach(o=>o.visible=false); __game.meter=100; __game.frame(1,true);});
 await new Promise(r=>setTimeout(r,150)); await p.screenshot({path:OUT+`v721_stale_L${lv}_off.png`});
 await p.evaluate(()=>{window.__al.forEach(o=>o.visible=true);});
}
await b.close();
