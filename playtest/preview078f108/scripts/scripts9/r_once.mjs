// Stile cutscene once per page session: after it has played, death/respawn, level restart and level re-entry must not replay it (and the Stile sequence must not repeat)
import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:true}); const {p}=L; const R={dev:DEV,ver:L.ver};
const approach=async(label)=>{ await p.evaluate(()=>{const G=__game; G.hideCard(); G.setTime(0.20); G.world.fingers.reset&&0; G.teleport(21000,G.groundAt(21000,70)+0.05,70); G.P.vel.set(0,0,0); G.yaw=Math.PI; G.keys.KeyW=true;});
  const rows=[]; let started=false, hints=new Set(), cards=new Set();
  for(let i=0;i<80;i++){ const r=await p.evaluate(()=>{ if(__game.v7.prompt) { return {card:__game.v7.prompt.title||__game.v7.prompt.id,a:__game.world.cine.active,d:__game.world.cine.done,en:__game.world.cine.enabled,z:__game.P.pos.z}; } return {a:__game.world.cine.active,d:__game.world.cine.done,en:__game.world.cine.enabled,z:__game.P.pos.z,hint:(document.getElementById('hint').innerText||'').slice(0,60)}; }); 
    await p.evaluate(()=>{__game.step(1/30,6);}); if(r.a) started=true; if(r.hint) hints.add(r.hint); if(r.card) cards.add(r.card); rows.push(r); if(r.z>86) break; }
  await p.evaluate(()=>{__game.keys.KeyW=false;}); const end=await p.evaluate(()=>({a:__game.world.cine.active,d:__game.world.cine.done,en:__game.world.cine.enabled,armed:__game.world.fingers.armed,z:+__game.P.pos.z.toFixed(1)}));
  R[label]={cutsceneStarted:started,hints:[...hints],cards:[...cards],end}; console.log(label,JSON.stringify(R[label])); };
// 1) first pass: plays
await approach('first_walk'); 
// let it finish
await p.evaluate(()=>{__game.step(1/30,300);});
R.afterFirst=await p.evaluate(()=>({done:__game.world.cine.done,armed:__game.world.fingers.armed})); console.log('afterFirst',JSON.stringify(R.afterFirst));
// 2) die and respawn, walk again
await p.evaluate(()=>{const G=__game; G.die&&G.die('test'); G.step(1/30,40); if(G.state==='dead'&&G.respawn) G.respawn(); G.step(1/30,10);}); await approach('after_death_respawn');
// 3) level restart (enter(1))
await p.evaluate(()=>{__game.enter(1); __game.hideCard(); __game.step(1/30,5);}); await approach('after_restart_enter1');
// 4) leave to another level and come back
await p.evaluate(()=>{__game.enter(2); __game.hideCard(); __game.step(1/30,20); __game.enter(1); __game.hideCard(); __game.step(1/30,5);}); await approach('after_reenter_via_L2');
// 5) real R key restart
await p.keyboard.press('KeyR'); await p.evaluate(()=>{__game.step(1/30,10);}); await approach('after_R_key');
R.errs=L.errs; fs.mkdirSync('/workspace/lumen-playtest/preview078f108/cine/',{recursive:true}); fs.writeFileSync(`/workspace/lumen-playtest/preview078f108/cine/once_${DEV}.json`,JSON.stringify(R,null,1)); await L.b.close();
