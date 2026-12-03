import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,w=G.world,v=w.v7,OX=21000,DAY=G.DAY||1; const o={};
 const vis=v.zones.umbralVisuals.filter(q=>q.kind==='slab');
 const inVis=(x,z)=>vis.filter(q=>Math.abs(x-q.x)<=q.w/2&&Math.abs(z-q.z)<=q.d/2).map(q=>q.id);
 // static wall zones only: ids of known static walls
 const STAT=['umbralIntro','hedgeS','hedgeN','driftHedgeW','act3UmbralS','act3UmbralN'];
 const rows=[]; let lethalStatic=0, drawnStatic=0, lethalUndrawn=[], drawnSafe=[];
 for(let z=-0;z<=252;z+=0.5) for(let x=-15;x<=15;x+=0.5){ const h=G.groundAt(OX+x,z); const p={x:OX+x,y:h+0.05,z}; let q=null; try{ q=v.zoneAt(p,0.3*G.DAY,[1,1]); }catch(e){ o.err=String(e).slice(0,100); break; }
   const id=q&&q.hit==='wall'&&q.staticWall?q.zoneId:null; const dr=inVis(x,z);
   if(id&&STAT.includes(id)){ lethalStatic++; if(!dr.includes(id)) lethalUndrawn.push([x,z,id]); }
   if(dr.length){ drawnStatic++; if(!(id&&dr.includes(id))) drawnSafe.push([x,z,dr[0]]); } }
 o.lethalStatic=lethalStatic; o.drawnStatic=drawnStatic; o.lethalUndrawn=lethalUndrawn.length; o.lethalUndrawnSample=lethalUndrawn.slice(0,10); o.drawnSafe=drawnSafe.length; o.drawnSafeSample=drawnSafe.slice(0,10);
 const ext={}; for(const id of STAT){ const c=[]; for(let z=0;z<=252;z+=0.5) for(let x=-15;x<=15;x+=0.5){ const p={x:OX+x,y:G.groundAt(OX+x,z)+0.05,z}; const q=v.zoneAt(p,0.3*G.DAY,[1,1]); if(q&&q.zoneId===id&&q.hit==='wall') c.push([x,z]); } if(c.length){ ext[id]=[Math.min(...c.map(a=>a[0])),Math.max(...c.map(a=>a[0])),Math.min(...c.map(a=>a[1])),Math.max(...c.map(a=>a[1])),c.length]; } }
 o.extents=ext; o.vis=vis; return o;});
console.log(JSON.stringify(R,null,1)); fs.writeFileSync('/workspace/lumen-playtest/v713/l1/wallprobe713.json',JSON.stringify(R,null,1)); await b.close();
