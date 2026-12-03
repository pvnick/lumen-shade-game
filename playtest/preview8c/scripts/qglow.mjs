import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const out={};
for(const [n,base] of [['live','https://lumen-shade-game.pvnick.workers.dev/'],['branch','https://lumen-shade-game-preview.pvnick.workers.dev/']]){
 for(const steps of [40,150]){
  const p=await b.newPage(); await p.setViewport({width:1280,height:720});
  await p.goto(base+'?fast&norender&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step&&__game.renderOnce');
  await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.10); G.teleport(21000,G.groundAt(21000,16)+0.05,16); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;});
  for(let i=0;i<steps;i++) await p.evaluate(()=>__game.step(1/30,1));
  await p.evaluate(()=>__game.renderOnce()); const f=`/workspace/lumen-playtest/preview8c/tour/glow_${n}_${steps}.png`; await p.screenshot({path:f});
  const st=await p.evaluate(()=>({meter:__game.meter,status:__game.status,f:__game.f}));
  console.log(n,steps,JSON.stringify(st)); await p.close(); }
}
await b.close();
