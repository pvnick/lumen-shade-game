import {open} from './r8lib.mjs'; const L=await open('desktop',{cine:false}); const {p}=L;
const r=await p.evaluate(()=>{const G=__game,OX=21000; G.hideCard(); G.world.fingers.reset(); G.setTime(0.3);
 const tx=-9.8,tz=108,fx=-7.6,fz=108; G.teleport(OX+fx,G.groundAt(OX+fx,fz)+0.05,fz); G.yaw=Math.atan2(-(tx-fx),-(tz-fz))+Math.PI; G.pitch=0.36; G.dist=7; G.step(1/30,25);
 const c=G.cam; const out={cam:[c.pos.x-OX,c.pos.y,c.pos.z],foto:[G.P.pos.x-OX,G.P.pos.y,G.P.pos.z],keysK:Object.keys(G.K).filter(k=>/box|cyl|col/i.test(k))};
 const K=G.K; const tgt=[G.P.pos.x,G.P.pos.y+1,G.P.pos.z]; const off=[Math.sin(G.yaw)*Math.cos(G.pitch),Math.sin(G.pitch),Math.cos(G.yaw)*Math.cos(G.pitch)]; out.hits=[];
 for(const b of K.boxes){ const t=K.rayBox(b,tgt[0],tgt[1],tgt[2],off[0],off[1],off[2]); if(t>=0&&t<7) out.hits.push({t:+t.toFixed(2),x:+(b.x-OX).toFixed(2),z:+b.z.toFixed(2),y0:+b.y0.toFixed(2),y1:+b.y1.toFixed(2),hw:b.hw,hd:b.hd,thin:b.thin,noCam:b.noCam,surf:b.surface}); }
 out.ncyl=K.cyls.length; out.nearCyl=K.cyls.filter(c=>Math.hypot(c.x-OX+9.8,c.z-108)<2.5).map(c=>({x:+(c.x-OX).toFixed(2),z:+c.z.toFixed(2),r:c.r,y0:+c.y0.toFixed(2),y1:+c.y1.toFixed(2),noCam:c.noCam,surf:c.surface}));
 return out;});
console.log(JSON.stringify(r));
await L.b.close();
