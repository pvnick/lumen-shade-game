import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const view=(lv,f)=>`const G=__game; G.enter(${lv}); G.hideCard(); G.meter=100; G.setTime(${f}); G.frame(90,false); G.meter=100; G.yaw=Math.PI; G.pitch=0.45; G.dist=8; G.frame(2,true); G.meter=100;`;
async function shot(page,name){ await new Promise(r=>setTimeout(r,200)); await page.screenshot({path:OUT+name}); }
// A: fresh deep link L2
for(const [lv,id] of [[2,'v7-elder-canopy'],[3,'v7-gloamcap-hollow'],[5,'v7-temple-sundial']]){
 let p=await b.newPage(); await p.setViewport({width:1280,height:720});
 await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level='+id+'&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
 await p.evaluate(new Function(view(lv,0.45)+' return 1')); await shot(p,`v721_fresh_L${lv}.png`); await p.close();
 // B: L1 first (anti-light on), then switch like Next
 p=await b.newPage(); await p.setViewport({width:1280,height:720});
 await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
 await p.evaluate(()=>{__game.hideCard(); __game.setTime(0.54); __game.frame(40,true);});
 await p.evaluate(new Function(view(lv,0.45)+' return 1')); await shot(p,`v721_afterL1_L${lv}.png`); await p.close();
}
await b.close();
