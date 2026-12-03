// Follow-camera + canopy pass near the hero oaks. LIVE camera (no ?capture): trunks/canopies are not in the follow ray.
import {open} from './r8lib.mjs'; import fs from 'fs'; import {execFileSync} from 'child_process';
const DEV=process.argv[2]||'desktop'; const OUT=`/workspace/lumen-playtest/preview56698f6/cam/${DEV}/`; fs.mkdirSync(OUT,{recursive:true});
const L=await open(DEV,{extra:'',cine:false}); const {p}=L;
const OAKS={stileOak:[9.6,78.6,0.55],spineOak:[-9.8,108,0.55],introOak:[-12.2,144,0.55],meadowOak:[12.8,151,0.55],act3S:[-13.2,220,0.55]};
// path-side unit vector from trunk toward x=-2 (the route side), so Foto stands in the open
const R={dev:DEV,views:[]};
const stat=async(name)=>{ const s=await p.evaluate(()=>{const G=__game,OX=21000,c=G.cam; return {fx:G.P.pos.x-OX,fy:G.P.pos.y,fz:G.P.pos.z,cx:c.pos.x-OX,cy:c.pos.y,cz:c.pos.z,gy:G.groundAt(c.pos.x,c.pos.z),yaw:c.yaw,pitch:c.pitch,dist:c.dist};}); return s; };
const segDist=(s,tx,tz)=>{ // 2D distance from trunk axis to the Foto->camera segment (m) and whether the segment passes through the trunk disc
  const ax=s.fx,az=s.fz,bx=s.cx,bz=s.cz,dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1; let t=((tx-ax)*dx+(tz-az)*dz)/l2; t=Math.max(0,Math.min(1,t)); return Math.hypot(ax+dx*t-tx,az+dz*t-tz); };
for(const [id,[tx,tz,tr]] of Object.entries(OAKS)){
  const a=Math.atan2(0-tz>0?1:-1,0)||0; // placeholder
  // route-side direction: toward x=-3 at the trunk's z
  let ux=(-3-tx), uz=0; const ul=Math.hypot(ux,uz)||1; ux/=ul; uz/=ul;      // unit from trunk toward route
  const views=[
   ['far9',  9,  'toward', 0.36,7],
   ['mid5',  5,  'toward', 0.36,7],
   ['near2.2', 2.2,'toward',0.36,7],
   ['behind2.2',2.2,'away', 0.36,7],      // camera on the far side: trunk between camera and Foto
   ['under1.6', 1.6,'toward',1.15,7],      // looking down from high pitch (camera up in the canopy)
   ['wide3_p0.8', 3.0,'toward',0.8,13],
   ['side2.6', 2.6,'side', 0.36,7],
  ];
  for(const [nm,r,mode,pitch,dist] of views){
    // Foto position at distance r from the trunk on the route side (or across it), camera yaw chosen per mode
    let fx=tx+ux*r, fz=tz+uz*r, yaw;
    // camera sits behind Foto along -forward; forward=(-sin yaw,-cos yaw). 'toward': forward points at trunk
    const toTrunk=Math.atan2(-(tx-fx),-(tz-fz));          // yaw whose forward = direction Foto->trunk
    if(mode==='toward') yaw=toTrunk; else if(mode==='away') yaw=toTrunk+Math.PI; else yaw=toTrunk+Math.PI/2;
    await p.evaluate(()=>{const G=__game; if(G.state==='dead'){ G.respawn&&G.respawn(); } G.world.fingers.reset(); G.setTime(0.30); G.teleport(21000,G.groundAt(21000,10)+0.05,10);}); await L.step(25);
    await p.evaluate(([fx,fz,yaw,pitch,dist])=>{const G=__game; G.world.fingers.reset(); G.hideCard(); G.setTime(0.30); G.teleport(21000+fx,G.groundAt(21000+fx,fz)+0.05,fz); G.yaw=yaw; G.pitch=pitch; G.dist=dist;},[fx,fz,yaw,pitch,dist]);
    await L.step(20);   // let the follow cam converge (lerp 0.33/frame)
    const stt=await p.evaluate(()=>({state:__game.state,meter:+__game.meter.toFixed(0),status:__game.status})); if(stt.state!=='play'){ console.log('NOT PLAY',id,nm,JSON.stringify(stt)); }
    const s=await stat(); const file=OUT+id+'_'+nm+'.png'; await L.shot(file);
    const m=JSON.parse(execFileSync('python3',['-c',`
import json,sys
from PIL import Image
im=Image.open('${file}').convert('RGB'); w,h=im.size; px=im.load()
n=0;white=0;lum=0;gw=0;gn=0
for y in range(0,h,3):
  for x in range(0,w,3):
    r,g,b=px[x,y]; l=0.2126*r+0.7152*g+0.0722*b; lum+=l; n+=1
    if min(r,g,b)>225: white+=1
print(json.dumps({'lum':round(lum/n,1),'white':round(white/n,4)}))`]).toString());
    const sd=segDist(s,tx,tz); R.views.push({oak:id,view:nm,st:stt,r,foto:[+s.fx.toFixed(1),+s.fz.toFixed(1)],cam:[+s.cx.toFixed(1),+s.cy.toFixed(1),+s.cz.toFixed(1)],camAGL:+(s.cy-s.gy).toFixed(2),camToTrunk:+Math.hypot(s.cx-tx,s.cz-tz).toFixed(2),segMinToTrunk:+sd.toFixed(2),lineThroughTrunk:sd<tr+0.15,camDist:+s.dist.toFixed(2),...m});
  }
}
fs.writeFileSync(OUT+'cam.json',JSON.stringify(R,null,1));
for(const v of R.views) console.log(v.oak.padEnd(10),v.view.padEnd(12),'camAGL',v.camAGL,'camToTrunk',v.camToTrunk,'seg',v.segMinToTrunk,v.lineThroughTrunk?'THROUGH-TRUNK':'', 'lum',v.lum,'white',v.white,JSON.stringify(v.st));
console.log(L.errs.length); await L.b.close();
