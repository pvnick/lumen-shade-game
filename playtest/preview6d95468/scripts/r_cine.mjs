// Stile sequence + cutscene on 6d95468. node r_cine.mjs <dev> [skip]  (SKIP=1 variant taps/presses skip 1.2 s into the cutscene)
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop', SKIP=process.argv[3]==='skip';
const OUT='/workspace/lumen-playtest/preview6d95468/'; const SH=OUT+'cine/'+DEV+'/'; fs.mkdirSync(SH,{recursive:true});
const L=await open(DEV,{cine:true}); const {p}=L; const R={dev:DEV,skip:SKIP};
await p.evaluate(()=>{
  const ids=['meterWrap','status','sunDial','goalCallout','dist','qual','ver','music','fpsOverlay','touch','stick','tJump','tSprint','tRest','tUse','tMenu','lampArrowWrap','evLine','clock','dialMarks','sunDot','trigPrompt','hint','prompt','lvlCard','lvlToast'];
  const vis=id=>{const e=document.getElementById(id); if(!e) return false; const r=e.getBoundingClientRect(); if(!(r.width>0&&r.height>0)) return false; for(let n=e;n&&n!==document.documentElement;n=n.parentElement){const cs=getComputedStyle(n); if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity<0.05) return false;} return true;};
  const txt=id=>vis(id)?document.getElementById(id).innerText.replace(/\s+/g,' ').trim():'';
  window.__vis=vis; window.__tr=[]; window.__ids=ids;
  window.__rec=(n,dt=1/30)=>{const G=__game; for(let i=0;i<n;i++){ G.step(dt,1); const c=G.world.cine; const row={t:+((window.__T=(window.__T||0)+dt)).toFixed(3),z:+G.P.pos.z.toFixed(2),cine:c.active?1:0,pend:c.pending?1:0,done:c.done?1:0,post:c.post?(c.post.shown?2:1):0,seqBusy:c.busy?(c.busy()?1:0):null,cineT:+c.t.toFixed(2),
     card:txt('trigPrompt').slice(0,90),hint:txt('hint').slice(0,110),prompt:txt('prompt').slice(0,60),lvl:txt('lvlCard').slice(0,30),toast:txt('lvlToast').slice(0,40),
     hud:ids.filter(id=>!['trigPrompt','hint','prompt','lvlCard','lvlToast'].includes(id)&&vis(id)).join(',')}; window.__tr.push(row);} return window.__tr[window.__tr.length-1];};
});
await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.20); G.teleport(21000,G.groundAt(21000,72)+0.05,72); G.yaw=Math.PI; G.P.vel.set(0,0,0);});
await L.step(10); await p.evaluate(()=>{__game.world.fingers.reset&&0;});
R.pre=await p.evaluate(()=>({hud:window.__ids.filter(id=>__vis(id)).join(',')})); await L.shot(SH+'0_pre.png');
let STK=null; if(L.D.m){ const r=await L.rect('#stick'); STK=[r.x+r.w/2,r.y+r.h/2]; R.stickRect=r; await L.touch('touchStart',[[STK[0],STK[1],1]]); await L.touch('touchMove',[[STK[0],STK[1]-48,1]]); } else await p.evaluate(()=>{__game.keys.KeyW=true;});
let shots={card:0,a1:0,a2:0,b:0,post:0,hidden:0}; let skipped=false;
for(let i=0;i<900;i++){
  const r=await p.evaluate(()=>__rec(3)); 
  if(r.z>=78.6){ if(STK&&!R.stickUp){R.stickUp=1; await L.touch('touchEnd',[]);} await p.evaluate(()=>{__game.keys.KeyW=false;}); }
  if(r.card&&!shots.card){shots.card=1; await L.shot(SH+'1_lampcard.png');}
  if(r.cine&&r.cineT>=1.0&&!shots.a1){shots.a1=1; await L.shot(SH+'2_cineA.png'); R.hudInCineA=await p.evaluate(()=>({vis:window.__ids.filter(id=>__vis(id)),touchDisp:getComputedStyle(document.getElementById('touch')).display,bodyCls:document.body.className}));
     R.hudRects=await p.evaluate(()=>Object.fromEntries(['hudBottom','prompt','hint','touch','stick','tJump','meterWrap','sunDial'].map(id=>{const e=document.getElementById(id); if(!e) return [id,null]; const r=e.getBoundingClientRect(); return [id,{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}];})));}
  if(r.cine&&r.cineT>=2.2&&!shots.a2){shots.a2=1; await L.shot(SH+'3_cineA_late.png');}
  if(r.cine&&r.cineT>=4.4&&!shots.b){shots.b=1; await L.shot(SH+'4_cineB.png');}
  if(SKIP&&r.cine&&r.cineT>=1.2&&!skipped){skipped=true; R.skipAt=r.cineT;
     if(L.D.m){ await L.touch('touchStart',[[L.D.w*0.5,L.D.h*0.4,7]]); await L.touch('touchEnd',[]); } else { await p.keyboard.down('Space'); await p.evaluate(()=>__game.step(1/30,2)); await p.keyboard.up('Space'); } }
  if(r.post===2&&!shots.post){shots.post=1; await L.shot(SH+'5_shadeline.png');}
  if(r.done&&r.post===0&&!r.cine&&i>5){ await p.evaluate(()=>__rec(60)); break; }
}
await L.shot(SH+'6_after.png');
// walk on, away from the lamp, and see the bottom prompt come back
await p.evaluate(()=>{__game.keys.KeyW=true;}); const walkRows=[]; for(let i=0;i<10;i++){ const r=await p.evaluate(()=>__rec(15)); walkRows.push([r.z,r.prompt,r.hint,r.hud.includes('evLine')?'chip':'']); } await p.evaluate(()=>{__game.keys.KeyW=false;}); R.afterWalk=walkRows; await L.shot(SH+'7_walkon.png');
R.chip=await p.evaluate(()=>{const e=document.getElementById('evLine'); const t=document.getElementById('clock'); return {evLine:e?e.innerText.trim():null,clock:t?t.innerText.trim():null};});
const tr=await p.evaluate(()=>window.__tr); R.n=tr.length;
// timeline: segments of (card|hint|prompt) text, with cine
const seg=[]; let cur=null; const key=r=>[r.cine?'CINE':'',r.card?'CARD:'+r.card:'',r.hint?'HINT:'+r.hint:'',r.prompt?'PROMPT:'+r.prompt:''].filter(Boolean).join(' | ')||'(clear)';
for(const r of tr){const k=key(r); if(!cur||cur.k!==k){cur={k,t0:r.t,t1:r.t,z0:r.z,cineT:r.cineT}; seg.push(cur);} else cur.t1=r.t;}
R.timeline=seg.map(s=>`${s.t0.toFixed(2)}-${s.t1.toFixed(2)} (${(s.t1-s.t0+0.1).toFixed(1)}s) z=${s.z0} ${s.k}`);
// hud visible during cine rows
R.hudDuringCine=[...new Set(tr.filter(r=>r.cine).map(r=>r.hud))]; R.promptDuringCards=[...new Set(tr.filter(r=>r.card).map(r=>r.card.slice(0,12)+'|prompt='+r.prompt))];
// first cine frame/ gaps
const iC=tr.findIndex(r=>r.cine), iCe=tr.length-1-[...tr].reverse().findIndex(r=>r.cine);
R.cineStart=tr[iC]&&tr[iC].t; R.cineEnd=tr[iCe]&&tr[iCe].t;
R.errs=L.errs; fs.writeFileSync(SH+'seq'+(SKIP?'_skip':'')+'.json',JSON.stringify({R,tr},null,0));
console.log(JSON.stringify({dev:DEV,skip:SKIP,timeline:R.timeline,hudDuringCine:R.hudDuringCine,promptDuringCards:R.promptDuringCards,afterWalk:R.afterWalk,chip:R.chip,pre:R.pre,hudRects:R.hudRects,errs:L.errs.length},null,1));
await L.b.close();
