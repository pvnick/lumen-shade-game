import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT='/workspace/lumen-playtest/v722/l1/ticks722.json';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast&capture';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:800,height:450});
await p.evaluateOnNewDocument(()=>{
  const L=window.__tlog={starts:[],osc:[],hooks:[]};
  const bufUrl=new WeakMap(), abUrl=new WeakMap();
  const oFetch=window.fetch;
  window.fetch=function(u,...a){ const url=(typeof u==='string'?u:u&&u.url)||''; if(/\.(mp3|ogg|wav)/i.test(url)) L.lastUrl=url; return oFetch.apply(this,[u,...a]); };
  const oAB=Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer=function(){ const u=this.url; return oAB.call(this).then(ab=>{try{abUrl.set(ab,u);}catch(e){} return ab;}); };
  const oDec=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(ab,s,e){
    const u=abUrl.get(ab)||'?';
    const p=oDec.call(this,ab,buf=>{try{bufUrl.set(buf,u);}catch(err){} s&&s(buf);},e);
    if(p&&p.then) p.then(buf=>{try{bufUrl.set(buf,u);}catch(err){}}).catch(()=>{});
    return p;
  };
  const oBS=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...a){
    try{
      const u=this.buffer && bufUrl.get(this.buffer) || '';
      let g=null, n=this;
      for(let i=0;i<6&&n;i++){ if(n.gain&&n.gain.value!=null) {g=+(n.gain.value.toFixed(3)); break;} n=n._tap; }
      L.starts.push({t:+this.context.currentTime.toFixed(3), name:u.replace(/^https?:\/\/[^/]+/,'').replace(/[?#].*$/,''), rate:+this.playbackRate.value.toFixed(3), g});
    }catch(e){}
    return oBS.apply(this,a);
  };
  const oOS=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...a){
    try{ L.osc.push({t:+this.context.currentTime.toFixed(3), type:this.type, f:+(this.frequency&&this.frequency.value||0).toFixed(1)}); }catch(e){}
    return oOS.apply(this,a);
  };
});
await p.goto(BASE+'&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
await p.evaluate(()=>{ try{__game.hideCard();}catch(e){} __game.step(1/30,10); });

async function cross(label, f0, f1){
  const before=await p.evaluate(()=>({s:window.__tlog.starts.length,o:window.__tlog.osc.length,sfx:(__game.sfxLog||[]).length, ct: (window.__game.music&&__game.music.ctx&&__game.music.ctx.currentTime)||0 }));
  const r=await p.evaluate(([f0,f1])=>{
    const G=__game;
    if(G.state!=='play'){ G.enter(G.level); G.hideCard(); G.step(1/30,5); }
    G.meter=100; G.setTime(f0); G.step(1/30,4);
    const fA=+G.f.toFixed(4);
    // step the clock across the mark in small increments (0.001 f ~ 0.16 game s)
    const t0=G.clockT; const target=f1;
    for(let i=0;i<200 && G.f<target;i++) G.step(1/30,1);
    const sfx=(G.sfxLog||[]).slice(-12);
    let v7=null; try{ v7=window.__v7audio && window.__v7audio.l1; }catch(e){}
    return {fA, fEnd:+G.f.toFixed(4), clock:+(G.clockT-t0).toFixed(2), state:G.state, sfx, lvl:G.level, world:(G.world&&G.world.id)||G.info&&G.info().id };
  },[f0,f1]);
  const after=await p.evaluate((before)=>({
    starts: window.__tlog.starts.slice(before.s),
    osc: window.__tlog.osc.slice(before.o),
    sfxNew: (__game.sfxLog||[]).slice(before.sfx),
    dt: ((__game.music&&__game.music.ctx&&__game.music.ctx.currentTime)||0)-before.ct,
  }), before);
  const row={label, f0, f1, ...r, starts:after.starts, osc:after.osc, sfxNew:after.sfxNew};
  console.log(label, JSON.stringify({fA:r.fA,fEnd:r.fEnd,starts:after.starts.map(s=>s.name), oscN:after.osc.length, oscF:after.osc.map(o=>o.f), sfx:after.sfxNew}));
  return row;
}

const rows=[];
// L1 marks
await p.evaluate(()=>{ __game.enter(__game.level); __game.hideCard(); __game.step(1/30,8); __game.setTime(0.20); __game.step(1/30,4); });
rows.push(await cross('L1 Crossing 0.31', 0.300, 0.320));
rows.push(await cross('L1 Clear 0.41', 0.400, 0.420));
rows.push(await cross('L1 East Ridge 0.47', 0.460, 0.480));
rows.push(await cross('L1 Lee 0.49', 0.480, 0.505));
rows.push(await cross('L1 Go 0.52', 0.510, 0.535));

// L8 fresh (new page) Clear 0.57
const p2=await b.newPage(); await p2.setViewport({width:800,height:450});
await p2.evaluateOnNewDocument(()=>{ /* no hook needed, we'll copy from evaluate */ });
await p2.goto(BASE+'&autoplay&level=v7-rimeglass-crevasse',{waitUntil:'load',timeout:180000});
await p2.waitForFunction('window.__game&&__game.step',{timeout:180000});
const l8fresh=await p2.evaluate(()=>{
  const G=__game; G.hideCard(); G.step(1/30,8);
  const s0=(G.sfxLog||[]).slice();
  const starts0=[];
  G.setTime(0.55); G.step(1/30,6);
  const fA=+G.f.toFixed(4);
  for(let i=0;i<250 && G.f<0.59;i++) G.step(1/30,1);
  return {lvl:G.level, id:G.world&&G.world.id, fA, fEnd:+G.f.toFixed(4), sfxNew:(G.sfxLog||[]).slice(s0.length), state:G.state};
});
console.log('L8 fresh Clear', JSON.stringify(l8fresh));
rows.push({label:'L8 fresh Clear 0.57', ...l8fresh});
await p2.close();

// L8 after L1 in the same session
const l8after=await p.evaluate(()=>{
  const G=__game;
  G.enter(8); G.hideCard(); G.step(1/30,10);
  const s0=(G.sfxLog||[]).length;
  let v7=null; try{ v7=window.__v7audio && JSON.parse(JSON.stringify(window.__v7audio.l1||{})); }catch(e){}
  G.setTime(0.55); G.step(1/30,6);
  const fA=+G.f.toFixed(4);
  for(let i=0;i<250 && G.f<0.59;i++) G.step(1/30,1);
  const starts=window.__tlog.starts.slice(-15);
  const osc=window.__tlog.osc.slice(-20);
  return {lvl:G.level, id:G.world&&G.world.id, fA, fEnd:+G.f.toFixed(4), sfxNew:(G.sfxLog||[]).slice(s0), starts, osc, v7l1:{birds:v7&&v7.birds, dread:v7&&v7.dread, resolved:v7&&v7.resolved, built:v7&&v7.built}, state:G.state};
});
console.log('L8 after L1 Clear', JSON.stringify({fA:l8after.fA,fEnd:l8after.fEnd,sfx:l8after.sfxNew,starts:l8after.starts.map(s=>s.name),osc:l8after.osc.map(o=>o.f),v7:l8after.v7l1}));
rows.push({label:'L8 after L1 Clear 0.57', ...l8after});

fs.writeFileSync(OUT, JSON.stringify(rows,null,2));
await b.close();
console.log('wrote', OUT);
