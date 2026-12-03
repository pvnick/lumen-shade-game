import puppeteer from 'puppeteer-core';
import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:800,height:450});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08&fast&capture&autoplay',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
const out=await p.evaluate(()=>{
  const G=__game; const rows=[];
  const fire=(i)=>{
    G.enter(i); G.hideCard(); G.step(1/30,18); G.meter=100;
    const list=(G.world&&G.world.inter)||[];
    const hits=list.filter(it=>it.sfx==='lever'||it.sfx==='latch');
    for(const it of hits){
      const s0=(G.sfxLog||[]).length;
      if(it.pos){ G.teleport(it.pos.x,(it.pos.y||G.groundAt(it.pos.x,it.pos.z))+0.05,it.pos.z); G.step(1/30,8); }
      G.press('interact'); G.step(1/30,24);
      rows.push({lvl:G.level, sfxSpec:it.sfx, label:typeof it.label==='function'?it.label():it.label, log:(G.sfxLog||[]).slice(s0)});
    }
  };
  for(const i of [1,2,4,8]) fire(i);
  return rows;
});
console.log(JSON.stringify(out,null,2));
fs.writeFileSync('/workspace/lumen-playtest/v723/l1/levers723_fire.json', JSON.stringify(out,null,2));
await b.close();
