import {open} from './q8lib.mjs';
const L=await open('desktop',{cine:false}); const {p}=L; await p.evaluate(()=>__game.hideCard());
const TR=[-9.8,108]; const spot=[-5.5,108];
for(const [lab,spotp,stand] of [['spine -5.5',[-5.5,108],0],['spine -4.0',[-4,108],0]]){
await p.evaluate(()=>{const G=__game; G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
await p.evaluate(()=>{const G=__game; G.teleport(21000,G.groundAt(21000,95)+0.05,95);}); await L.step(6);
const yaw=Math.atan2(-(TR[0]-spotp[0]),-(TR[1]-spotp[1]));
await p.evaluate(([x,z,yaw])=>{const G=__game; G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=yaw;},[spotp[0],spotp[1],yaw]); await L.step(8);
console.log(lab,'start',JSON.stringify(await L.snap()));
let last='';
for(let i=0;i<200;i++){ await L.step(3); const q=await L.snap(); const g=await p.evaluate(()=>[__game.world.fingers.grabbedWorld(__game.P.pos.x,__game.P.pos.z),__game.world.fingers.dynHitWorld(__game.P.pos.x,__game.P.pos.z)]); const s=q.st.split(' ')[1]; const key=s.slice(0,2)+g; if(key!==last||i%10===0){ console.log(' t',q.t,s,'grab/dyn',g.join('/'),'m',q.meter,'status',q.status); last=key; } if(q.state!=='play') break; if(q.t>0&&i>150) break; }
}
await L.b.close();
