import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720}); const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&q=high&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step&&__game.v7&&__game.world&&__game.world.v7',{timeout:180000});
await p.evaluate(()=>{const G=__game; G.hideCard(); G.step(1/60,10);});
const res=[];
const F=JSON.parse(process.env.F||'[0.08,0.2,0.3,0.45,0.6,0.75,0.85,0.9,0.95]'); const Z=+(process.env.Z||120);
for(const f of F){
  const info=await p.evaluate(([f,Z])=>{const G=__game,OX=21000; const gy=G.world.terrain.groundAt(OX,Z); G.teleport(OX,gy+0.2,Z); G.meter=100; G.clockT=f*G.DAY; G.step(1/60,4); const o=G.v7.orbitAt(); return {o:{gz:o.goodAzEl,ez:o.evilAzEl,i:o.evilI,sep:o.sepDeg,good:o.good,evil:o.evil},anti:G.v7.orbit&&G.v7.orbit.anti};},[f,Z]);
  const views=info.o.sep<55?[['both',info.o.good.map((v,i)=>v+info.o.evil[i])]]:[['good',info.o.good],['evil',info.o.evil]];
  for(const [nm,dir] of views){
    await p.evaluate(([dir])=>{const G=__game; G.renderOnce({look:dir,lift:0.6});},[dir]);
    await new Promise(r=>setTimeout(r,250));
    const fn=`sky_f${String(Math.round(f*100)).padStart(2,'0')}_${nm}.png`; await p.screenshot({path:OUT+fn});
    console.log(fn,JSON.stringify({good:info.o.gz,evil:info.o.ez,evilI:info.o.i,sep:info.o.sep,anti:info.anti&&{mode:info.anti.mode,shown:info.anti.shown}}));
  }
}
console.log('ERRS',JSON.stringify(errs)); await b.close();
