import fs from 'fs'; import {open} from './r8lib.mjs';
const DEV=process.argv[2]||'desktop'; const L=await open(DEV,{cine:false}); const {p}=L;
const ROCKS=process.env.ONLY?{spineOak:[[-11.0,107.2],[-10.9,109.1]]}:{stileOak:[[10.8,78.0],[10.3,79.7]],spineOak:[[-11.0,107.2],[-10.9,109.1]],introOak:[[-13.4,143.3],[-13.3,145.0]],meadowOak:[[13.9,150.3],[13.9,151.9]],lastOak:[[-14.2,219.2],[-14.2,221.0]]};
const R={dev:DEV,hasRockA:await p.evaluate(()=>!!(__game.K.lib&&__game.K.lib.has('Rock_A'))),rows:[]};
for(const [id,rs] of Object.entries(ROCKS)) for(const [x,z] of rs){
  const row={id,rock:[x,z],tries:[]};
  for(let k=0;k<8;k++){ const ang=k*Math.PI/4, d=+(process.env.D||2.8);
    const out=await p.evaluate(([x,z,ang,d])=>{const G=__game,OX=21000; G.world.fingers.reset(); G.setTime(0.2); G.hideCard(); G.meter=100;
      const sx=x+Math.cos(ang)*d, sz=z+Math.sin(ang)*d; G.teleport(OX+sx,G.groundAt(OX+sx,sz)+0.05,sz); G.P.vel.set(0,0,0); G.step(1/30,12);
      const sp=[G.P.pos.x-OX,G.P.pos.z]; const off=Math.hypot(sp[0]-sx,sp[1]-sz); if(off>0.3) return {valid:false,off:+off.toFixed(2)};
      const dx=x-sp[0], dz=z-sp[1]; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; let minD=9,maxRel=0,crossed=false; const d0=[dx,dz];
      for(let i=0;i<75;i++){G.step(1/30,1); G.meter=100; const px=G.P.pos.x-OX,pz=G.P.pos.z; minD=Math.min(minD,Math.hypot(px-x,pz-z)); maxRel=Math.max(maxRel,G.P.pos.y-G.groundAt(G.P.pos.x,G.P.pos.z)); if((x-px)*d0[0]+(z-pz)*d0[1]<0) crossed=true;}
      G.keys.KeyW=false; return {valid:true,minD:+minD.toFixed(2),maxRel:+maxRel.toFixed(2),crossed};},[x,z,ang,d]);
    row.tries.push({deg:k*45,...out}); }
  const v=row.tries.filter(t=>t.valid); row.valid=v.length; row.blocked=v.filter(t=>t.minD>=0.8&&!t.crossed&&t.maxRel<0.3).length; row.walkthrough=v.filter(t=>t.minD<0.5).length;
  R.rows.push(row); console.log(DEV,id,row.rock.join(','),'valid',row.valid,'blocked',row.blocked,'walkthrough/crossed',row.walkthrough,'minD range',v.length?[Math.min(...v.map(t=>t.minD)),Math.max(...v.map(t=>t.minD))].join('..'):'-','maxRel',v.length?Math.max(...v.map(t=>t.maxRel)):'-');
}
console.log('RockA',R.hasRockA);
fs.mkdirSync('/workspace/lumen-playtest/preview56a7053/collision',{recursive:true}); fs.writeFileSync(`/workspace/lumen-playtest/preview56a7053/collision/stones_${DEV}.json`,JSON.stringify(R,null,1)); await L.b.close();
