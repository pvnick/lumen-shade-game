import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1&capture&autoplay&level=v7-first-light&q=high';
const SH='/workspace/lumen-playtest/v722/shots/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto(BASE,{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
await p.evaluate(()=>{ __game.hideCard(); __game.step(1/30,20); });

const hookInfo=await p.evaluate(()=>{
  const G=__game, A=window.__v7audio;
  const hk=G.v7 && G.v7.audioHooks;
  return {
    hookKeys: hk&&Object.keys(hk),
    hasOnSundial: !!(hk&&hk.onSundialMark),
    hookLogN: (G.v7.hookLog&&G.v7.hookLog.length)||0,
    hookLogSample: (G.v7.hookLog||[]).slice(-5),
    l1: A&&A.l1,
    cues: A&&A.cues&&Object.keys(A.cues),
    l1Log: A&&A.l1Log && (typeof A.l1Log),
  };
});
console.log('hookInfo', JSON.stringify(hookInfo).slice(0,2000));

await p.evaluate(()=>{
  const G=__game, A=window.__v7audio;
  window.__marks=[];
  const wrap=(obj,name)=>{
    if(!obj||typeof obj[name]!=='function') return false;
    const o=obj[name].bind(obj);
    obj[name]=function(...a){ window.__marks.push({src:name,a:a.map(x=> (typeof x==='string'||typeof x==='number')?x:String(x).slice(0,40)), t:__game.f}); return o(...a); };
    return true;
  };
  wrap(G.v7.audioHooks,'onSundialMark');
  if(A&&A.hooks) wrap(A.hooks,'onSundialMark');
  if(A&&A.cues){ for(const k of Object.keys(A.cues)) if(/sundial|tick|clear|go|ridge/i.test(k)) wrap(A.cues,k); }
  if(typeof A.clearL1Log==='function') A.clearL1Log();
  if(typeof G.v7.clearHookLog==='function') G.v7.clearHookLog();
});

async function cross(label,f0,f1){
  const r=await p.evaluate(([f0,f1])=>{
    const G=__game, A=window.__v7audio;
    window.__marks=[];
    if(typeof A.clearL1Log==='function') A.clearL1Log();
    if(typeof G.v7.clearHookLog==='function') G.v7.clearHookLog();
    const s0=(G.sfxLog||[]).length;
    G.meter=100;
    // jump well before, then step across
    G.setTime(Math.max(0.01,f0-0.02)); G.step(1/30,8);
    const fA=+G.f.toFixed(4);
    // advance by setting small time increments so movers see prevF < mark <= f
    const marks=[];
    for(let f=f0-0.005; f<=f1+0.001; f+=0.0005){ G.setTime(f); G.step(1/30,1); }
    let l1log=null; try{ l1log=A.l1 && A.l1.log; }catch(e){}
    // some builds store log on A
    let log2=null; try{ log2=A.stats; }catch(e){}
    return {
      fA, fEnd:+G.f.toFixed(4), marks:window.__marks, hookLog:(G.v7.hookLog||[]).slice(),
      sfx:(G.sfxLog||[]).slice(s0), l1log, stats:log2, live: !!(G.music&&G.music.ctx&&G.music.ctx.state), ctx:G.music&&G.music.ctx&&G.music.ctx.state
    };
  },[f0,f1]);
  console.log(label, JSON.stringify({fA:r.fA,fEnd:r.fEnd,marks:r.marks,hook:r.hookLog,sfx:r.sfx,ctx:r.ctx}));
  return {label,...r};
}

const rows=[];
rows.push(await cross('L1 Crossing',0.31,0.325));
rows.push(await cross('L1 Clear',0.41,0.425));
rows.push(await cross('L1 East Ridge',0.47,0.485));
rows.push(await cross('L1 Lee',0.49,0.505));
rows.push(await cross('L1 Go',0.52,0.535));

// also fire cues directly and record a 1s snippet via Analyser? screenshot + invoke
const direct=await p.evaluate(()=>{
  const A=window.__v7audio, G=__game;
  const fired={};
  G.setTime(0.20); G.step(1/30,4);
  if(A.cues){
    for(const k of Object.keys(A.cues)){
      if(/sundial|tick|clear|go/i.test(k)){
        try{ A.cues[k](); fired[k]='ok'; }catch(e){ fired[k]=String(e); }
      }
    }
  }
  return {cues:A.cues&&Object.keys(A.cues), fired, marks:window.__marks};
});
console.log('direct', JSON.stringify(direct));

// L8 fresh
const p2=await b.newPage(); await p2.setViewport({width:800,height:450});
await p2.goto('https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1&capture&autoplay&level=v7-rimeglass-crevasse',{waitUntil:'load',timeout:180000});
await p2.waitForFunction('window.__game&&__game.step',{timeout:180000});
const l8=await p2.evaluate(()=>{
  const G=__game, A=window.__v7audio;
  G.hideCard(); G.step(1/30,15);
  window.__marks=[];
  const wrap=(obj,name)=>{ if(!obj||typeof obj[name]!=='function') return; const o=obj[name].bind(obj); obj[name]=function(...a){ window.__marks.push({src:name,a, t:__game.f}); return o(...a); }; };
  if(G.v7&&G.v7.audioHooks) wrap(G.v7.audioHooks,'onSundialMark');
  if(typeof G.v7.clearHookLog==='function') G.v7.clearHookLog();
  const s0=(G.sfxLog||[]).length;
  const l1before=A&&A.l1;
  G.setTime(0.54); G.step(1/30,8);
  for(let f=0.555; f<=0.585; f+=0.0005){ G.setTime(f); G.step(1/30,1); }
  return {lvl:G.level, fEnd:+G.f.toFixed(4), marks:window.__marks, hookLog:G.v7.hookLog||[], sfx:(G.sfxLog||[]).slice(s0), l1:l1before, ctx:G.music&&G.music.ctx&&G.music.ctx.state};
});
console.log('L8 fresh', JSON.stringify(l8));
await p2.close();

// L8 after L1 in first page
const l8b=await p.evaluate(()=>{
  const G=__game, A=window.__v7audio;
  G.enter(8); G.hideCard(); G.step(1/30,20);
  window.__marks=[];
  if(typeof G.v7.clearHookLog==='function') G.v7.clearHookLog();
  const s0=(G.sfxLog||[]).length;
  const l1=A&&JSON.parse(JSON.stringify({birds:A.l1&&A.l1.birds,dread:A.l1&&A.l1.dread,resolved:A.l1&&A.l1.resolved,built:A.l1&&A.l1.built}));
  G.setTime(0.54); G.step(1/30,8);
  for(let f=0.555; f<=0.585; f+=0.0005){ G.setTime(f); G.step(1/30,1); }
  return {lvl:G.level, fEnd:+G.f.toFixed(4), marks:window.__marks, hookLog:G.v7.hookLog||[], sfx:(G.sfxLog||[]).slice(s0), l1};
});
console.log('L8 after L1', JSON.stringify(l8b));

fs.writeFileSync('/workspace/lumen-playtest/v722/l1/ticks722.json', JSON.stringify({rows,direct,l8,l8b},null,2));
await b.close();
