import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1&capture&autoplay&level=v7-first-light';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:800,height:450});
await p.goto(BASE,{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
// wait for v7 audio
await p.waitForFunction(()=>window.__v7audio || (__game.v7 && __game.v7.audio) || true,{timeout:10000});
const info=await p.evaluate(()=>{
  const G=__game; G.hideCard(); G.step(1/30,15);
  const keys=[];
  const grab=(o,p,d=0)=>{ if(!o||d>2) return; for(const k of Object.keys(o)){ if(/sundial|onSundial|audioHook|v7audio|hooks/i.test(k+p)) keys.push(p+k+':'+(typeof o[k])); if(typeof o[k]==='object'&&o[k]&&d<1) grab(o[k],p+k+'.',d+1);} };
  grab(G,'G.');
  if(window.__v7audio) grab(window.__v7audio,'v7a.');
  // try hook
  const hookKeys=Object.keys(G).filter(k=>/audio|v7|hook|sfx/i.test(k));
  return {state:G.state, keys:hookKeys, found:keys, hasV7a:!!window.__v7audio, v7keys: window.__v7audio?Object.keys(window.__v7audio):null, sfxN:(G.sfxLog||[]).length};
});
console.log('info', JSON.stringify(info,null,0).slice(0,2000));

// wrap hooks if we can find them
const wrap=await p.evaluate(()=>{
  const L=window.__ml=[];
  const tryWrap=(obj,name)=>{
    if(!obj||typeof obj[name]!=='function') return false;
    const orig=obj[name].bind(obj);
    obj[name]=function(...a){ L.push({name, a:a.map(x=>typeof x==='string'||typeof x==='number'?x:typeof x), t: performance.now()}); return orig(...a); };
    return true;
  };
  const hits=[];
  const cands=[{o:window.__v7audio,n:'onSundialMark'},{o:window.__v7audio,n:'cueSundialTick'}];
  if(window.__v7audio) for(const k of Object.keys(window.__v7audio)) if(/sundial|tick|Mark/i.test(k)) cands.push({o:window.__v7audio,n:k});
  if(__game.v7) for(const k of Object.keys(__game.v7)) if(/sundial|audio|hook/i.test(k)) cands.push({o:__game.v7,n:k});
  for(const c of cands) if(tryWrap(c.o,c.n)) hits.push(c.n);
  // also patch callAudioHook if present in modules - look on G
  for(const k of Object.keys(__game)) if(typeof __game[k]==='function' && /sundial|audioHook/i.test(k)) { tryWrap(__game,k); hits.push('G.'+k); }
  return {hits, v7aType: typeof window.__v7audio, v7aKeys: window.__v7audio && Object.keys(window.__v7audio)};
});
console.log('wrap', JSON.stringify(wrap));

// inspect audio-hooks via import? Look at __game.v7 more deeply
const deep=await p.evaluate(()=>{
  const G=__game;
  const out={};
  out.v7type=typeof G.v7;
  if(G.v7){ out.v7keys=Object.keys(G.v7); out.v7audio=typeof G.v7.audio; if(G.v7.audio) out.v7audioKeys=Object.keys(G.v7.audio).slice(0,40); }
  // music hooks
  try{ out.hooks = window.__audioHooks || window.audioHooks || null; }catch(e){}
  // search global
  const names=Object.getOwnPropertyNames(window).filter(k=>/audio|v7|hook/i.test(k));
  out.win=names;
  return out;
});
console.log('deep', JSON.stringify(deep).slice(0,2000));
await b.close();
