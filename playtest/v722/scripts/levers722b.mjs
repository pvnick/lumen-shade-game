import puppeteer from 'puppeteer-core';
import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:800,height:450});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast&capture&autoplay&level=v7-hourpipe-gallery',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
await p.click('#playBtn').catch(()=>{});
await new Promise(r=>setTimeout(r,800));
const r=await p.evaluate(()=>{
  const G=__game; G.hideCard(); G.enter(6); G.hideCard(); G.step(1/30,20);
  const list=(G.world&&G.world.inter)||[];
  const items=list.map((it,i)=>({i,sfx:it.sfx, label: typeof it.label==='function'?it.label():it.label, pos:it.pos&&[+it.pos.x.toFixed(1),+it.pos.z.toFixed(1)]}));
  const levers=items.filter(x=>x.sfx==='lever'||x.sfx==='latch'||/lever|latch/i.test(String(x.label||'')));
  const ev=[];
  for(const it of list){
    if(it.sfx==='lever'||it.sfx==='latch'){
      const s0=(G.sfxLog||[]).length;
      if(it.pos){ G.teleport(it.pos.x, (it.pos.y||G.groundAt(it.pos.x,it.pos.z))+0.05, it.pos.z); G.step(1/30,8); }
      G.press('interact'); G.step(1/30,20);
      ev.push({sfx:it.sfx, label:typeof it.label==='function'?it.label():it.label, log:(G.sfxLog||[]).slice(s0)});
    }
  }
  return {level:G.level, id:G.world&&G.world.id, n:items.length, levers, ev, allSfx:[...new Set(items.map(x=>x.sfx))]};
});
console.log(JSON.stringify(r,null,2));
fs.writeFileSync('/workspace/lumen-playtest/v722/l1/levers722_l6.json', JSON.stringify(r,null,2));
// scan L1-8
const all=await p.evaluate(()=>{
  const G=__game, out=[];
  for(let i=1;i<=8;i++){
    G.enter(i); G.hideCard(); G.step(1/30,15);
    const list=(G.world&&G.world.inter)||[];
    out.push({i, id:G.world&&(G.world.id||G.world.name), items:list.filter(it=>it.sfx==='lever'||it.sfx==='latch').map(it=>({sfx:it.sfx, label:typeof it.label==='function'?it.label():it.label}))});
  }
  return out;
});
console.log('all levels', JSON.stringify(all));
fs.writeFileSync('/workspace/lumen-playtest/v722/l1/levers722_all.json', JSON.stringify({r,all},null,2));
await b.close();
