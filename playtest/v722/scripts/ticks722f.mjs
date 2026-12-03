import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:800,height:450});
await p.evaluateOnNewDocument(()=>{
  const L=window.__alog={starts:[]};
  const bufUrl=new WeakMap(), abUrl=new WeakMap();
  const oAB=Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer=function(){ const u=this.url; return oAB.call(this).then(ab=>{try{abUrl.set(ab,u);}catch(e){} return ab;}); };
  const oDec=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(ab,s,e){
    const u=abUrl.get(ab)||'?';
    const pr=oDec.call(this,ab,buf=>{try{bufUrl.set(buf,u);}catch(err){} s&&s(buf);},e);
    if(pr&&pr.then) pr.then(buf=>{try{bufUrl.set(buf,u);}catch(err){}}).catch(()=>{});
    return pr;
  };
  const oBS=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...a){
    try{ const u=(this.buffer&&bufUrl.get(this.buffer)||'').replace(/^https?:\/\/[^/]+/,'').replace(/[?#].*$/,'');
      L.starts.push({t:+this.context.currentTime.toFixed(3), name:u||('buf:'+(this.buffer.duration||0).toFixed(2)), rate:+this.playbackRate.value.toFixed(3)});
    }catch(e){}
    return oBS.apply(this,a);
  };
  const oOS=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...a){ try{ (L.osc=L.osc||[]).push({t:+this.context.currentTime.toFixed(3), type:this.type, f:+(this.frequency.value||0).toFixed(1)});}catch(e){} return oOS.apply(this,a); };
});
await p.goto(BASE+'&level=v7-rimeglass-crevasse',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game',{timeout:180000});
await p.click('#playBtn').catch(()=>p.keyboard.press('Enter'));
await p.waitForFunction('window.__game&&__game.state==="play"',{timeout:20000});
await new Promise(r=>setTimeout(r,1500));
await p.evaluate(()=>{ __game.hideCard(); if(__game.step) __game.step(1/30,12);
  const G=__game;
  const o=G.v7.audioHooks.onSundialMark.bind(G.v7.audioHooks);
  G.v7.audioHooks.onSundialMark=function(...a){ (window.__alog.marks=window.__alog.marks||[]).push({a,t:+G.f.toFixed(4)}); return o(...a); };
});
// settle at 0.560 without crossing 0.57
await p.evaluate(()=>{ const G=__game; G.setTime(0.560); if(G.step) G.step(1/30,10); });
await new Promise(r=>setTimeout(r,300));
const clean=await p.evaluate(()=>{
  const G=__game, L=window.__alog, A=window.__v7audio;
  const nS=L.starts.length, nO=(L.osc||[]).length, nM=(L.marks||[]).length;
  const l1=A&&A.l1 && {birds:A.l1.birds,dread:A.l1.dread,resolved:A.l1.resolved,built:A.l1.built};
  for(let f=0.565; f<=0.580; f+=0.0004){ G.setTime(f); if(G.step) G.step(1/30,1); }
  return {l1, marks:(L.marks||[]).slice(nM), starts:L.starts.slice(nS), osc:(L.osc||[]).slice(nO), fEnd:+G.f.toFixed(4), lvl:G.level};
});
console.log('L8 clean Clear only', JSON.stringify(clean));
fs.writeFileSync('/workspace/lumen-playtest/v722/l1/ticks722_l8clean.json', JSON.stringify(clean,null,2));
await b.close();
