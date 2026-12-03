// Is the bottom sun-skip prompt hidden during stir/close/hold, and does the stir hint stay readable? Idle grab at 4 oaks; per-frame prompt/hint text.
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard()); await L.step(5);
const OUT='/workspace/lumen-playtest/preview56a7053/prompt/'+DEV+'/'; fs.mkdirSync(OUT,{recursive:true});
const SP={stileOak:[9.6,78.6,5.4,77.5,0],spineOak:[-9.8,108,-6.1,110.2,1],introOak:[-12.2,144,-9.2,147,2],meadowOak:[12.8,151,9.1,153.2,3]};
const R={dev:DEV,ver:L.ver,oaks:{}};
const txt=()=>p.evaluate(()=>{const g=i=>{const e=document.getElementById(i); if(!e) return null; const cs=getComputedStyle(e); const r=e.getBoundingClientRect(); return {t:e.textContent.trim(),vis:cs.visibility!=='hidden'&&cs.display!=='none'&&+cs.opacity>0.05&&r.width>0&&r.height>0,y:Math.round(r.y),h:Math.round(r.height),x:Math.round(r.x),w:Math.round(r.width)};}; return {prompt:g('prompt'),hint:g('hint')};});
for(const [id,[tx,tz,sx,sz,si]] of Object.entries(SP)){
  const toTrunk=Math.atan2(-(tx-sx),-(tz-sz));
  await p.evaluate(()=>{const G=__game; if(G.state==='dead') G.respawn&&G.respawn(); G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(30);
  await p.evaluate(([sx,sz,yaw])=>{const G=__game; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,95)+0.05,95); G.step(1/30,4); G.teleport(21000+sx,G.groundAt(21000+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.yaw=yaw; G.pitch=0.36; G.dist=7;},[sx,sz,toTrunk]); await L.step(30);
  const pre=await txt(); await L.shot(OUT+id+'_0_idle.png');
  const rows=[]; const shot={};
  for(let i=0;i<30*14;i++){ const st=await p.evaluate(([si])=>{const G=__game; G.step(1/30,1); G.meter=100; return G.world.fingers.state()[si].st;},[si]); const t=await txt();
    rows.push({f:i,st:st.slice(0,2),pt:t.prompt.t,pv:t.prompt.vis,ht:t.hint.t,hv:t.hint.vis,hy:t.hint.y,py:t.prompt.y});
    const cnt=k=>rows.filter(r=>r.st===k).length;
    for(const [k,when,need] of [['1_stir','st',45],['2_close','cl',3],['3_hold','ho',30],['4_retract','re',15],['5_cool','co',20]]){ if(!shot[k]&&rows[rows.length-1].st===when&&cnt(when)>=need){ shot[k]=1; await L.shot(OUT+id+'_'+k+'.png'); } }
    if(shot['5_cool']) break; }
  const by={}; for(const r of rows){ (by[r.st]=by[r.st]||[]).push(r); }
  const sum={}; for(const [k,v] of Object.entries(by)){ sum[k]={frames:v.length,promptShown:v.filter(r=>r.pv&&r.pt).length,promptTexts:[...new Set(v.map(r=>r.pt))],hintShown:v.filter(r=>r.hv&&r.ht).length,hintTexts:[...new Set(v.map(r=>r.ht))]}; }
  R.oaks[id]={pre:{prompt:pre.prompt.t,promptVis:pre.prompt.vis,hint:pre.hint.t,hintVis:pre.hint.vis},sum};
  console.log(L.ver,DEV,id,'pre prompt:',JSON.stringify(pre.prompt.t),'| per state (frames, prompt shown, hint shown):',Object.entries(sum).map(([k,v])=>`${k}:${v.frames}/${v.promptShown}/${v.hintShown}`).join(' '));
  console.log('   hint during stir/close/hold:',JSON.stringify([...new Set(['st','cl','ho'].flatMap(k=>sum[k]?sum[k].hintTexts:[]))]),' prompt texts in those states:',JSON.stringify([...new Set(['st','cl','ho'].flatMap(k=>sum[k]?sum[k].promptTexts:[]))]),' prompt after (re/co/id):',JSON.stringify([...new Set(['re','co'].flatMap(k=>sum[k]?sum[k].promptTexts:[]))]));
}
fs.writeFileSync(OUT+'prompt.json',JSON.stringify(R,null,1)); await L.b.close();
