import puppeteer from 'puppeteer-core';
import fs from 'fs';
const OUT='/workspace/lumen-playtest/v722/l1/levers722.json';
const SHOTS='/workspace/lumen-playtest/v722/shots/';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=524acfc&fast&capture&q=high';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.evaluateOnNewDocument(()=>{
  const L=window.__tlog={starts:[]};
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
    try{
      const u=(this.buffer && bufUrl.get(this.buffer) || '').replace(/^https?:\/\/[^/]+/,'').replace(/[?#].*$/,'');
      let gain=null, node=this;
      // walk output graph one hop via destination? not possible; record playbackRate
      L.starts.push({t:+this.context.currentTime.toFixed(3), name:u, rate:+this.playbackRate.value.toFixed(3)});
    }catch(e){}
    return oBS.apply(this,a);
  };
});
await p.goto(BASE+'&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000});
await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
await p.click('#playBtn').catch(()=>{}); await new Promise(r=>setTimeout(r,800));

async function fire(tag, enterIdx, where){
  const r=await p.evaluate(async ([enterIdx, where])=>{
    const G=__game;
    if(enterIdx!=null){ G.enter(enterIdx); G.hideCard(); G.step(1/30,12); }
    G.meter=100;
    let inter=null;
    if(where==='latch'){
      const ox=21000;
      G.teleport(ox+2.4, G.groundAt(ox+2.4,58.3)+0.05, 58.3); G.step(1/30,6);
    } else if(where==='near'){
      // find first inter with sfx lever or latch
    }
    const list=(G.world&&G.world.inter)||[];
    const items=list.map(it=>({sfx:it.sfx, label: typeof it.label==='function'?it.label():it.label, pos: it.pos?[+it.pos.x.toFixed(1), +it.pos.y.toFixed(1), +it.pos.z.toFixed(1)]:null}));
    const want = where==='latch' ? (it=>it.sfx==='latch') : (it=>it.sfx==='lever');
    inter=list.find(want) || list[0];
    if(inter&&inter.pos){ G.teleport(inter.pos.x, (inter.pos.y||G.groundAt(inter.pos.x, inter.pos.z))+0.05, inter.pos.z); G.step(1/30,8); }
    const s0=(G.sfxLog||[]).length;
    const t0=window.__tlog.starts.length;
    const ct0=G.music&&G.music.ctx&&G.music.ctx.currentTime;
    G.press('interact');
    // wait for open chime (~0.35s) plus a little
    G.step(1/30, 30);
    const starts=window.__tlog.starts.slice(t0);
    const sfx=(G.sfxLog||[]).slice(s0);
    return {level:G.level, world:G.world&&G.world.id, items, used: inter&&{sfx:inter.sfx, label:typeof inter.label==='function'?inter.label():inter.label, pos:inter.pos&&[+inter.pos.x.toFixed(1),+inter.pos.z.toFixed(1)]}, sfx, starts, dt:+(((G.music&&G.music.ctx&&G.music.ctx.currentTime)||0)-ct0).toFixed(3), state:G.state};
  },[enterIdx, where]);
  console.log(tag, JSON.stringify({lvl:r.level, used:r.used, sfx:r.sfx, starts:r.starts, dt:r.dt}));
  await p.screenshot({path:SHOTS+'lever_'+tag+'.png'});
  return {tag, ...r};
}

const out=[];
out.push(await fire('L1_latch', 1, 'latch'));
out.push(await fire('L2_rootbell', 2, 'lever'));
out.push(await fire('L6_dawnlever', 6, 'lever'));
fs.writeFileSync(OUT, JSON.stringify(out,null,2));
await b.close();
console.log('wrote', OUT);
