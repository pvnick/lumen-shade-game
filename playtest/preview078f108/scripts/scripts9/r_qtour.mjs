import {open} from './r8lib.mjs'; import fs from 'fs';
const DEV=process.argv[2]||'pixel7-portrait'; const OUT=`/workspace/lumen-playtest/preview078f108/tour/${DEV}/`; fs.mkdirSync(OUT,{recursive:true});
const L=await open(DEV,{cine:false}); const {p}=L;
const PTS=[[0,16,0.10],[0,40,0.12],[0,62,0.15],[-1,80,0.16],[-4,100,0.19],[-4,118,0.21],[-4,134,0.23],[-4,150,0.26],[0,164,0.31],[0,178,0.335],[-4,196,0.39],[0,210,0.41],[0,229,0.49],[0,254,0.54]];
const R=[];
for(const [x,z,f] of PTS){
  await p.evaluate(([x,z,f])=>{const G=__game; G.hideCard(); G.world.fingers.reset(); G.setTime(f); G.teleport(21000+x,G.groundAt(21000+x,z)+0.05,z); G.yaw=Math.PI; G.pitch=0.36; G.dist=7;},[x,z,f]);
  await L.step(40); const q=await L.snap(); R.push({x,z,f,hint:q.hint,prompt:q.prompt,status:q.status,meter:q.meter});
  await L.shot(OUT+'z'+String(z).padStart(3,'0')+'.png');
}
fs.writeFileSync(OUT+'tour.json',JSON.stringify(R,null,1)); console.log(L.errs.length); await L.b.close();
