// Sound patch 0013 on 6d95468: record the master output (raw PCM tap) through a real-time grab on a phone, plus baseline cues.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'pixel7-portrait'; const OUT='/workspace/lumen-playtest/preview6d95468/audio/'; fs.mkdirSync(OUT,{recursive:true});
const pre=()=>{
  const A=window.__A={ctxs:[],starts:[],osc:[],hooks:[],trans:[],blocks:[],sr:0,t0:null};
  const bufUrl=new WeakMap(), abUrl=new WeakMap();
  const hookCtx=(Orig,name)=>{ if(!Orig)return; const w=function(...a){ const c=new Orig(...a); A.ctxs.push(c); return c; }; w.prototype=Orig.prototype; window[name]=w; };
  hookCtx(window.AudioContext,'AudioContext'); hookCtx(window.webkitAudioContext,'webkitAudioContext');
  const oAB=Response.prototype.arrayBuffer; Response.prototype.arrayBuffer=function(){const u=this.url; return oAB.call(this).then(ab=>{try{abUrl.set(ab,u);}catch(e){} return ab;});};
  const oDec=BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData=function(ab,s,e){const u=abUrl.get(ab)||'?'; const pr=oDec.call(this,ab,buf=>{try{bufUrl.set(buf,u);}catch(err){} s&&s(buf);},e); if(pr&&pr.then) pr.then(buf=>{try{bufUrl.set(buf,u);}catch(err){}}).catch(()=>{}); return pr;};
  const cur=()=>A.ctxs.length?A.ctxs[0].currentTime:-1;
  const oBS=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...a){try{const u=(this.buffer&&bufUrl.get(this.buffer)||'').replace(/^https?:\/\/[^/]+/,'').replace(/[?#].*$/,''); A.starts.push({ct:+this.context.currentTime.toFixed(3),at:+(a[0]||0),name:u||('buf:'+((this.buffer&&this.buffer.duration)||0).toFixed(2)),rate:+this.playbackRate.value.toFixed(3),loop:!!this.loop});}catch(e){} return oBS.apply(this,a);};
  const oOS=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...a){try{A.osc.push({ct:+this.context.currentTime.toFixed(3),at:+(a[0]||0),type:this.type,f:+(this.frequency&&this.frequency.value||0).toFixed(1)});}catch(e){} return oOS.apply(this,a);};
  const oCon=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...rest){
    if(dest instanceof AudioDestinationNode && !this.__tapped){
      this.__tapped=true; const ctx=this.context;
      if(!ctx.__tap){
        const mix=ctx.createGain(); const sp=ctx.createScriptProcessor(2048,2,2); oCon.call(mix,sp); oCon.call(sp,ctx.destination);
        A.sr=ctx.sampleRate; A.chunks=[]; sp.onaudioprocess=e=>{ if(A.t0===null) A.t0=e.playbackTime; A.chunks.push([e.playbackTime,new Float32Array(e.inputBuffer.getChannelData(0)),new Float32Array(e.inputBuffer.numberOfChannels>1?e.inputBuffer.getChannelData(1):e.inputBuffer.getChannelData(0))]); };
        ctx.__tap={mix,sp};
      }
      oCon.call(this,ctx.__tap.mix);
    }
    return oCon.call(this,dest,...rest);
  };
  window.__ctxNow=cur;
};
const MM=process.env.MM||''; const CINE=process.env.CINE==='1'; const ISO=process.env.ISO==='1'; const TAG=(DEV==='pixel7-portrait'?'p7':DEV)+(CINE?'_cine':'')+(ISO?'_iso':'')+(MM?'_'+MM:''); const L=await open(DEV,{cine:CINE,pre}); const {p}=L; const R={dev:DEV};
// unlock + driver + hook wrappers
await p.evaluate(()=>{ const G=__game; G.hideCard(); G.setTime(0.2);});
await L.touch('touchStart',[[100,300,3]]); await L.touch('touchEnd',[]); await new Promise(r=>setTimeout(r,800));
R.ctxState=await p.evaluate(()=>({n:__A.ctxs.length,st:__A.ctxs.map(c=>c.state),sr:__A.sr,ready:__game.v7.audioReady,chunks:(__A.chunks||[]).length}));
console.log('ctx',JSON.stringify(R.ctxState));
await p.evaluate(()=>{
  const A=__A, G=__game; const H=window.__lumenAudioHooks.hooks; const orig=H.onShadeFinger; A.pause=false;
  H.onShadeFinger=function(ph,pan){ A.hooks.push({ct:+__ctxNow().toFixed(3),ph,pan}); return orig.apply(this,arguments); };
  const sfx0=G.sfx; 
  A.marks=[]; A.mark=m=>A.marks.push({ct:+__ctxNow().toFixed(3),m});
  let last=performance.now(), prev={};
  A.drv=setInterval(()=>{ const now=performance.now(); const dt=Math.min((now-last)/1000,0.1); last=now; if(A.pause) return; G.step(dt,1); G.meter=G.meter;
    for(const s of G.world.fingers.state()){ if(prev[s.id]!==s.st){ A.trans.push({ct:+__ctxNow().toFixed(3),id:s.id,st:s.st,lg:+s.linger.toFixed(2)}); prev[s.id]=s.st; } }
    A.last={meter:+G.meter.toFixed(1),status:G.status}; },16);
});
const mark=m=>p.evaluate(m=>__A.mark(m),m); const wait=ms=>new Promise(r=>setTimeout(r,ms));
if(ISO){
await p.evaluate(()=>{const G=__game; G.world.fingers.reset(); G.setTime(0.2); G.teleport(21000,G.groundAt(21000,10)+0.05,10); G.P.vel.set(0,0,0);}); await mark('iso_bed'); await wait(4000);
for(const [nm,ph] of [['a','stir'],['a','close'],['a','release'],['b','stir'],['b','close'],['b','release']]){ await p.evaluate(ph=>{__A.mark('iso:'+ph); window.__lumenAudioHooks.hooks.onShadeFinger(ph,-0.7);},ph); await wait(4200); }
await p.evaluate(()=>{__A.mark('iso:stir_x2_600ms'); const h=window.__lumenAudioHooks.hooks; h.onShadeFinger('stir',0); setTimeout(()=>h.onShadeFinger('stir',0),600);}); await wait(4200);
await p.evaluate(()=>{__A.mark('iso:stir_pan_L'); window.__lumenAudioHooks.hooks.onShadeFinger('stir',-0.7);}); await wait(3000);
await p.evaluate(()=>{__A.mark('iso:stir_pan_R'); window.__lumenAudioHooks.hooks.onShadeFinger('stir',0.7);}); await wait(3000);
for(const n of ['creep','warn','die','lamp-rest']){ await p.evaluate(n=>{__A.mark('isoold:'+n); __game.sfx(n);},n); await wait(3400); }
}
if(!CINE&&!ISO&&!MM){
// A) baseline: bed only, then each existing cue via the old sfx bus, 3.2 s apart
await mark('bed_start'); await wait(4000);
for(const n of ['creep','warn','lamp-rest','rekindle','tick','land','die']){ await p.evaluate(n=>{__A.mark('sfx:'+n); __game.sfx(n);},n); await wait(3400); }
await p.evaluate(()=>{__A.mark('sfx:footsteps'); for(let i=0;i<4;i++) setTimeout(()=>__game.sfx.footstep('grass'),i*420);}); await wait(2600);
// B) full idle grab at the spine oak on a lit spot (auto-pick), real time
const spot=await p.evaluate(()=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.2); const oak=[-9.8,108]; let best=null;
  for(let a=0;a<360;a+=15){const x=oak[0]+Math.cos(a*Math.PI/180)*4.3, z=oak[1]+Math.sin(a*Math.PI/180)*4.3; if(G.expAt(OX+x,G.groundAt(OX+x,z)+0.1,z)>=0.99 || true){ G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.P.vel.set(0,0,0); G.step(1/30,6); if(G.status==='sun'&&Math.hypot(G.P.pos.x-OX-x,G.P.pos.z-z)<0.3){best=[x,z]; break;} } }
  return best;});
R.spot=spot; console.log('spot',spot);
await p.evaluate(()=>{__game.world.fingers.reset(); __game.meter=100;});
await mark('grab1_idle_begin'); 
for(let i=0;i<120;i++){ await wait(250); const s=await p.evaluate(()=>({st:__game.world.fingers.state().map(s=>s.st.slice(0,2)).join(' '),m:__A.last.meter})); if(i%8==0) console.log('t',(i*0.25).toFixed(1),s.st,s.m); if(i>16 && !/st|cl|ho|re/.test(s.st.replace(/id|co/g,''))) {  /* back to idle/cooldown */ if(/co/.test(s.st)||i>60) break; } }
await mark('grab1_end'); await wait(3500);
// C) escape during stir: relight state, re-arm, walk off once stirring (real touch stick)
await p.evaluate(()=>{__game.world.fingers.reset(); __game.meter=100; __game.setTime(0.2);}); await wait(300);
await mark('grab2_escape_begin');
let stirred=false; for(let i=0;i<80;i++){ await wait(200); const s=await p.evaluate(()=>__game.world.fingers.state().map(s=>s.st.slice(0,2)).join(' ')); if(/st/.test(s)&&!stirred){stirred=true; await wait(900); // walk away from oak (toward +x/south)
    const r=await L.rect('#stick'); const c=[r.x+r.w/2,r.y+r.h/2]; await p.evaluate(()=>{__game.yaw=Math.PI/2*-1;}); await L.touch('touchStart',[[c[0],c[1],1]]); await L.touch('touchMove',[[c[0],c[1]-50,1]]); await wait(2500); await L.touch('touchEnd',[]); break; } }
await wait(3000); await mark('grab2_end');
}
if(MM){
await p.evaluate(mm=>{const G=__game; if(mm==='mute' && !G.music.muted) G.music.toggleMute(); if(mm==='ctrl' && G.music.muted) G.music.toggleMute(); G.world.fingers.reset(); G.setTime(0.2); G.teleport(21000,G.groundAt(21000,10)+0.05,10); G.P.vel.set(0,0,0); window.__mm=G.music.muted;},MM);
R.mutedFlag=await p.evaluate(()=>__mm); console.log('muted flag',R.mutedFlag); await mark('mm_bed'); await wait(4000);
for(let k=0;k<3;k++){ await mark('mm_stir'+k); await p.evaluate(()=>window.__lumenAudioHooks.hooks.onShadeFinger('stir',0)); await wait(2400); await mark('mm_close'+k); await p.evaluate(()=>window.__lumenAudioHooks.hooks.onShadeFinger('close',0)); await wait(2400); await mark('mm_release'+k); await p.evaluate(()=>window.__lumenAudioHooks.hooks.onShadeFinger('release',0)); await wait(3200); }
await mark('mm_tail'); await wait(2500); R.mutedEnd=await p.evaluate(()=>__game.music.muted);
}
if(CINE){
// D) cutscene stir cue (teleport to Stile approach, real time)
await p.evaluate(()=>{const G=__game; G.world.fingers.reset(); G.meter=100; G.setTime(0.2); G.world.cine.done=false; G.teleport(21000+0.5,G.groundAt(21000.5,79)+0.05,79); G.P.vel.set(0,0,0); G.v7.dismissPrompt&&G.v7.dismissPrompt();});
await mark('cine_begin'); await wait(500); for(let i=0;i<60;i++){ await wait(300); const c=await p.evaluate(()=>{ if(__game.v7.prompt) __game.v7.dismissPrompt(); return {a:__game.world.cine.active,d:__game.world.cine.done,t:+__game.world.cine.t.toFixed(1)};}); if(c.d&&!c.a&&i>10) break; } await wait(2500); await mark('cine_end');
}
R.final=await p.evaluate(()=>{clearInterval(__A.drv); const A=__A; return {hooks:A.hooks,trans:A.trans,marks:A.marks,starts:A.starts,osc:A.osc,sr:A.sr,t0:A.t0,sfxLog:__game.sfxLog.slice(),hookLog:__game.v7.hookLog.filter(h=>h.name==='onShadeFinger'),nchunks:A.chunks.length};});
// ship PCM as base64 int16 interleaved
const total=R.final.nchunks; let wrote=0; const fd=fs.openSync(OUT+'take_'+TAG+'.f32','w'); 
for(let i=0;i<total;i+=40){ const b64=await p.evaluate(([i,n])=>{const A=__A; const ch=A.chunks.slice(i,i+n); const out=new Float32Array(ch.length*2048*2); let k=0; for(const c of ch){ for(let j=0;j<2048;j++){ out[k++]=c[1][j]; out[k++]=c[2][j]; } } const u8=new Uint8Array(out.buffer); let s=''; for(let j=0;j<u8.length;j+=0x8000) s+=String.fromCharCode.apply(null,u8.subarray(j,j+0x8000)); return btoa(s);},[i,40]); fs.writeSync(fd,Buffer.from(b64,'base64')); }
fs.closeSync(fd);
R.chunkTimes=await p.evaluate(()=>__A.chunks.map(c=>c[0]).filter((_,i)=>i%50===0));
fs.writeFileSync(OUT+'take_'+TAG+'.json',JSON.stringify(R,null,1)); console.log('saved',total,'chunks',JSON.stringify(R.final.trans.slice(0,30))); R.errs=L.errs; console.log('errs',L.errs.length);
await L.b.close();
