import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game-preview.pvnick.workers.dev/?v=923870b&fast=1&cine';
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
}
const p=await b.newPage(); await p.setViewport({width:1280,height:720}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await boot(p);
const R={};
const starts=()=>p.evaluate(()=>window.__alog.starts.length);
const step=(sec)=>p.evaluate(sec=>{const G=__game; for(let i=0;i<Math.round(sec*30);i++) G.step(1/30,1);},sec);
await p.evaluate(()=>{const G=__game; G.hideCard&&G.hideCard(); G.meter=100; G.setTime(0.2); G.teleport(21000,G.groundAt(21000,72)+0.05,72); G.yaw=Math.PI; G.keys.KeyW=true;});
let n0=await starts(); let on=false; for(let i=0;i<60&&!on;i++){ await step(0.1); on=await p.evaluate(()=>__game.world.cine.active); }
await p.evaluate(()=>{__game.keys.KeyW=false;});
const ctx0=await p.evaluate(()=>__game.music&&__game.music.ctx?__game.music.ctx.currentTime:0);
await step(7.5);
R.cine={started:on, ctx0, starts:await p.evaluate(n=>window.__alog.starts.slice(n).filter(s=>!/footstep/.test(s.name)),n0), done:await p.evaluate(()=>__game.world.cine.done)};
// linger at spine oak spot, idle 26 s
await p.evaluate(()=>{const G=__game; G.meter=100; G.setTime(0.2); G.teleport(21000-6.03,G.groundAt(20993.97,110.06)+0.05,110.06);});
n0=await starts(); const t1=await p.evaluate(()=>__game.music.ctx.currentTime);
const tl=[]; for(let i=0;i<26;i++){ await step(1); tl.push(await p.evaluate(()=>[+__game.music.ctx.currentTime.toFixed(2),__game.world.fingers.state()[1].st,+__game.meter.toFixed(0)])); }
R.linger={t1, starts:await p.evaluate(n=>window.__alog.starts.slice(n).filter(s=>!/footstep/.test(s.name)),n0), tl};
R.errs=errs; fs.writeFileSync('/workspace/lumen-playtest/preview923/audio/audio_probe.json',JSON.stringify(R,null,1)); console.log(JSON.stringify(R)); await b.close();
