import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
for(const f of [0.30,0.45,0.505,0.515,0.521,0.525,0.53,0.55,0.70]){
 await p.evaluate((f)=>{const G=__game; if(G.state!=='play'){G.enter(G.level);G.hideCard();} G.meter=100; G.setTime(f); G.teleport(21000,G.groundAt(21000,229)+0.05,229); G.frame(40,false); G.meter=100; G.yaw=Math.PI; G.pitch=1.2; G.dist=15; G.setTime(f); G.frame(40,true); G.meter=100;},f);
 await new Promise(r=>setTimeout(r,200)); await p.screenshot({path:OUT+'v721_gatetop_f'+Math.round(f*1000)+'.png'}); console.log(f, await p.evaluate(()=>[__game.state, +__game.f.toFixed(3)]));
}
await b.close();
