import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});

async function boot(p, extra=''){
  await p.evaluateOnNewDocument(()=>{
    const L=window.__alog={starts:[],osc:[],ac:[]};
    const bufUrl=new WeakMap(), abUrl=new WeakMap();
    const hookCtx=(Orig,name)=>{ if(!Orig)return; const w=function(...a){ const c=new Orig(...a); L.ac.push({t:performance.now()|0,state:c.state,name}); return c; }; w.prototype=Orig.prototype; window[name]=w; };
    hookCtx(window.AudioContext,'AudioContext'); hookCtx(window.webkitAudioContext,'webkitAudioContext');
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
        L.starts.push({t:+this.context.currentTime.toFixed(3), name:u||('buf:'+((this.buffer&&this.buffer.duration)||0).toFixed(2)), rate:+this.playbackRate.value.toFixed(3)});
      }catch(e){}
      return oBS.apply(this,a);
    };
    const oOS=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...a){
      try{ L.osc.push({t:+this.context.currentTime.toFixed(3), type:this.type, f:+(this.frequency&&this.frequency.value||0).toFixed(1)}); }catch(e){}
      return oOS.apply(this,a);
    };
  });
  await p.goto(BASE+extra,{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game',{timeout:180000});
  // click Play (user gesture starts AudioContext)
  const play=await p.$('#playBtn');
  if(play){ await play.click(); } else { await p.keyboard.press('Enter'); }
  await p.waitForFunction('window.__game&&__game.state==="play"',{timeout:30000});
  await new Promise(r=>setTimeout(r,1500));
  await p.evaluate(()=>{ try{__game.hideCard();}catch(e){} if(__game.step) __game.step(1/30,10); });
  const st=await p.evaluate(()=>{
    const G=__game, A=window.__v7audio;
    if(G.v7&&G.v7.audioHooks){
      const o=G.v7.audioHooks.onSundialMark.bind(G.v7.audioHooks);
      G.v7.audioHooks.onSundialMark=function(...a){ (window.__alog.marks=window.__alog.marks||[]).push({a, t:+G.f.toFixed(4)}); return o(...a); };
    }
    const ctx=G.music&&G.music.ctx;
    return {state:G.state, ctx:ctx&&ctx.state, ac:window.__alog.ac, startsN:window.__alog.starts.length, v7stats:A&&A.stats, startedHint:A&&A.l1};
  });
  console.log('boot', JSON.stringify(st).slice(0,500));
  return st;
}

async function cross(p,label,f0,f1){
  const r=await p.evaluate(([f0,f1])=>{
    const G=__game, L=window.__alog, A=window.__v7audio;
    const nS=L.starts.length, nO=L.osc.length, nM=(L.marks||[]).length;
    const drop0=A&&A.stats&&A.stats.droppedSuspended;
    G.meter=100;
    G.setTime(Math.max(0.01,f0-0.02)); if(G.step) G.step(1/30,6);
    for(let f=f0-0.004; f<=f1; f+=0.0005){ G.setTime(f); if(G.step) G.step(1/30,1); }
    return {
      fEnd:+G.f.toFixed(4),
      marks:(L.marks||[]).slice(nM),
      starts:L.starts.slice(nS),
      osc:L.osc.slice(nO),
      dropped:(A&&A.stats&&A.stats.droppedSuspended)-drop0,
      stats:A&&A.stats,
      ctx:G.music&&G.music.ctx&&G.music.ctx.state,
    };
  },[f0,f1]);
  console.log(label, JSON.stringify({marks:r.marks, starts:r.starts, osc:r.osc, dropped:r.dropped, ctx:r.ctx, fEnd:r.fEnd}));
  return {label,...r};
}

const p=await b.newPage(); await p.setViewport({width:900,height:500});
await boot(p, '');
// if we landed not on L1, enter 1
await p.evaluate(()=>{ if(__game.level!==1){ __game.enter(1); __game.hideCard(); }});
const rows=[];
for(const [lab,a,b2] of [['L1 Crossing',0.31,0.325],['L1 Clear',0.41,0.425],['L1 East Ridge',0.47,0.485],['L1 Lee',0.49,0.505],['L1 Go',0.52,0.535]]){
  rows.push(await cross(p,lab,a,b2));
}

// L8 after L1, audio still running
await p.evaluate(()=>{ __game.enter(8); __game.hideCard(); if(__game.step) __game.step(1/30,15); });
const l8after=await cross(p,'L8 after L1 Clear',0.57,0.585);

// L8 fresh page
const p2=await b.newPage(); await p2.setViewport({width:900,height:500});
await boot(p2, '&level=v7-rimeglass-crevasse');
const l8=await cross(p2,'L8 fresh Clear',0.57,0.585);
await p2.close();

fs.writeFileSync('/workspace/lumen-playtest/v722/l1/ticks722.json', JSON.stringify({rows,l8,l8after},null,2));
await p.close(); await b.close();
console.log('done');
