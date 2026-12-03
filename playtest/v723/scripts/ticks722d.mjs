import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast=1&capture&autoplay';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});

async function setup(p, url){
  await p.goto(url,{waitUntil:'load',timeout:180000});
  await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
  await p.evaluate(()=>{
    const G=__game; G.hideCard(); G.step(1/30,20);
    const L=window.__alog={starts:[],osc:[],marks:[]};
    const bufUrl=new WeakMap();
    // hook already-decoded buffers via next starts: monkeypatch start on prototype now
    if(!AudioBufferSourceNode.prototype.__hooked722){
      const oBS=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...a){
        try{
          const buf=this.buffer; let name='buf:'+(buf&&buf.duration&&buf.duration.toFixed(2));
          // try to match known durations later
          L.starts.push({t:+this.context.currentTime.toFixed(3), dur:buf&&+buf.duration.toFixed(3), ch:buf&&buf.numberOfChannels, rate:+this.playbackRate.value.toFixed(3), f:G.f});
        }catch(e){}
        return oBS.apply(this,a);
      };
      AudioBufferSourceNode.prototype.__hooked722=true;
    }
    if(!OscillatorNode.prototype.__hooked722){
      const oOS=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...a){
        try{ L.osc.push({t:+this.context.currentTime.toFixed(3), type:this.type, f0:+(this.frequency&&this.frequency.value||0).toFixed(1), gameF:+G.f.toFixed(4)}); }catch(e){}
        return oOS.apply(this,a);
      };
      OscillatorNode.prototype.__hooked722=true;
    }
    const wrap=(obj,name)=>{
      if(!obj||typeof obj[name]!=='function'||obj[name].__w) return;
      const o=obj[name].bind(obj);
      const fn=function(...a){ L.marks.push({src:name,a:a.map(x=>typeof x==='string'||typeof x==='number'?x:typeof x), t:+G.f.toFixed(4), ct: (G.music&&G.music.ctx&&+G.music.ctx.currentTime.toFixed(3))}); return o(...a); };
      fn.__w=true; obj[name]=fn;
    };
    if(G.v7&&G.v7.audioHooks) wrap(G.v7.audioHooks,'onSundialMark');
    const A=window.__v7audio;
    if(A&&A.cues) for(const k of Object.keys(A.cues)) if(/sundial|tick|clear|go|ridge|orrery/i.test(k)) wrap(A.cues,k);
  });
}

async function cross(p,label,f0,f1){
  const r=await p.evaluate(([f0,f1])=>{
    const G=__game, L=window.__alog;
    const nS=L.starts.length, nO=L.osc.length, nM=L.marks.length, nX=(G.sfxLog||[]).length;
    G.meter=100;
    G.setTime(Math.max(0.01,f0-0.02)); G.step(1/30,6);
    for(let f=f0-0.004; f<=f1; f+=0.0005){ G.setTime(f); G.step(1/30,1); }
    // give audio a moment of ctx time? step doesn't advance AudioContext. Wait via busy? can't. Return immediately; caller waits.
    return {fEnd:+G.f.toFixed(4), pre:{nS,nO,nM,nX}, ctx:G.music&&G.music.ctx&&G.music.ctx.currentTime};
  },[f0,f1]);
  // AudioContext runs in realtime; cues fire during setTime which is sync, so starts should already be there
  const after=await p.evaluate((pre)=>{
    const L=window.__alog, G=__game;
    return {
      marks:L.marks.slice(pre.nM),
      starts:L.starts.slice(pre.nS),
      osc:L.osc.slice(pre.nO),
      sfx:(G.sfxLog||[]).slice(pre.nX),
    };
  }, r.pre);
  const row={label,f0,f1,fEnd:r.fEnd,...after};
  console.log(label, JSON.stringify({marks:after.marks, starts:after.starts, osc:after.osc.map(o=>[o.f0,o.type]), sfx:after.sfx}));
  return row;
}

const p=await b.newPage(); await p.setViewport({width:900,height:500});
await setup(p, BASE+'&level=v7-first-light');
const rows=[];
rows.push(await cross(p,'L1 Crossing',0.31,0.325));
rows.push(await cross(p,'L1 Clear',0.41,0.425));
rows.push(await cross(p,'L1 East Ridge',0.47,0.485));
rows.push(await cross(p,'L1 Lee',0.49,0.505));
rows.push(await cross(p,'L1 Go',0.52,0.535));

// measure peak after invoking each cue (isolated)
const peaks=await p.evaluate(async ()=>{
  const A=window.__v7audio, ctx=__game.music.ctx;
  const analyser=ctx.createAnalyser(); analyser.fftSize=2048;
  // tap destination? connect a silent anal? better: create analyser on sfx/music dest is hard.
  // Use ScriptProcessor? Simpler: Offline not available. Record peak via a gain probe on ctx destination is not possible.
  // Fire cues and look at new osc/starts only.
  const out={};
  const L=window.__alog;
  for(const k of (A.cues?Object.keys(A.cues):[])){
    if(!/sundial|clear|go|tick/i.test(k) && k!=='orrery') continue;
    const nS=L.starts.length, nO=L.osc.length;
    try{ A.cues[k](); }catch(e){ out[k]={err:String(e)}; continue; }
    out[k]={starts:L.starts.slice(nS), osc:L.osc.slice(nO)};
  }
  return {cueKeys:A.cues&&Object.keys(A.cues).filter(k=>/sundial|clear|go|tick|orrery|eclipse-release/i.test(k)), out};
});
console.log('cue peaks', JSON.stringify(peaks));

// L8
const p2=await b.newPage(); await p2.setViewport({width:900,height:500});
await setup(p2, BASE+'&level=v7-rimeglass-crevasse');
const l8=await cross(p2,'L8 fresh Clear',0.57,0.585);
// also other L8 marks in that window already included if we start at 0.54
await p2.close();

// L8 after L1
const l8b=await p.evaluate(()=>{
  const G=__game; G.enter(8); G.hideCard(); G.step(1/30,20);
  return {lvl:G.level, l1: window.__v7audio&&window.__v7audio.l1};
});
console.log('entered L8 after L1', JSON.stringify(l8b));
const l8after=await cross(p,'L8 after L1 Clear',0.57,0.585);

fs.writeFileSync('/workspace/lumen-playtest/v722/l1/ticks722.json', JSON.stringify({rows,peaks,l8,l8after},null,2));
await p.close(); await b.close();
