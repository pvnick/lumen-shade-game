import puppeteer from 'puppeteer-core';
import fs from 'fs';
const SHOTS='/workspace/lumen-playtest/v722/shots/';
const OUT='/workspace/lumen-playtest/v722/l1/gfxquick722.json';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&capture&autoplay&q=high';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});

async function lights(p){
  return p.evaluate(()=>{
    const sc=__game.world.group.parent || __game.world.group;
    const L=[];
    sc.traverse(o=>{
      if(o.isDirectionalLight) L.push({int:+o.intensity.toFixed(3), col:o.color&&o.color.getHexString(), shadow:!!o.castShadow, vis:o.visible, parent:o.parent&&o.parent.name||o.parent&&o.parent.type});
    });
    return {lvl:__game.level, f:+__game.f.toFixed(3), L};
  });
}

const out={};

// G2: L1 pulse — capture crest at an ON f and OFF f, and toggle anti-light
{
  const p=await b.newPage(); await p.setViewport({width:1280,height:720});
  await p.goto(BASE+'&level=v7-first-light',{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
  await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
  for(const [nm,f] of [['on_f30',0.30],['off_f36',0.36],['on_f48',0.48],['off_f50',0.50]]){
    await p.evaluate(f=>{
      const G=__game; G.meter=100; G.setTime(f); G.teleport(21000, G.groundAt(21000,210)+0.05, 210);
      G.yaw=Math.PI; G.pitch=0.45; G.dist=8; G.frame(40,true); G.meter=100;
    }, f);
    const info=await lights(p);
    await p.screenshot({path:SHOTS+'g2_crest_'+nm+'.png'});
    out['G2_'+nm]=info;
    console.log('G2', nm, JSON.stringify(info));
  }
  // force anti-light off at f 0.48
  await p.evaluate(()=>{
    const G=__game; G.setTime(0.48); G.teleport(21000,G.groundAt(21000,210)+0.05,210); G.frame(10,false);
    const sc=G.world.group.parent; sc.traverse(o=>{ if(o.isDirectionalLight && o.intensity<0) o.visible=false; });
    G.frame(20,true);
  });
  out.G2_forced_off=await lights(p);
  await p.screenshot({path:SHOTS+'g2_crest_on_f48_forcedoff.png'});
  await p.close();
}

// G1: finish L1-ish enter at an ON window then enter L2
{
  const p=await b.newPage(); await p.setViewport({width:1280,height:720});
  await p.goto(BASE+'&level=v7-first-light',{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
  await p.evaluate(()=>{__game.hideCard(); __game.frame(20,true);});
  // leave L1 at f 0.54 (ON window)
  await p.evaluate(()=>{ const G=__game; G.setTime(0.54); G.frame(20,true); });
  out.G1_L1_before=await lights(p);
  await p.evaluate(()=>{
    const G=__game; G.enter(2); G.hideCard(); G.setTime(0.30);
    G.frame(40,true);
  });
  out.G1_L2_afterL1_on=await lights(p);
  await p.screenshot({path:SHOTS+'g1_L2_afterL1_on.png'});
  console.log('G1 after L1 on', JSON.stringify(out.G1_L2_afterL1_on));
  await p.close();
}

// fresh L2 deep link
{
  const p=await b.newPage(); await p.setViewport({width:1280,height:720});
  await p.goto(BASE+'&level=v7-elder-canopy',{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game&&__game.frame',{timeout:180000});
  await p.evaluate(()=>{__game.hideCard(); __game.setTime(0.30); __game.frame(40,true);});
  out.G1_L2_fresh=await lights(p);
  await p.screenshot({path:SHOTS+'g1_L2_fresh.png'});
  console.log('G1 fresh L2', JSON.stringify(out.G1_L2_fresh));
  await p.close();
}

fs.writeFileSync(OUT, JSON.stringify(out,null,2));
await b.close();
console.log('wrote', OUT);
