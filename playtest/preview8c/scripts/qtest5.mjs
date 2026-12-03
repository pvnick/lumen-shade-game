import {open} from './q8lib.mjs'; import fs from 'fs';
const L=await open('desktop',{cine:false}); const {p}=L;
const OUT='/workspace/lumen-playtest/preview8c/shots/';
const info=await p.evaluate(()=>{const G=__game,w=G.world; const out=[]; const OX=21000; w.group.traverse(o=>{ if(!(o.isMesh)||o.isInstancedMesh) return; if(!o.geometry) return; o.geometry.computeBoundingBox(); const bb=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); const sz=[bb.max.x-bb.min.x,bb.max.y-bb.min.y,bb.max.z-bb.min.z]; if(sz[0]>8&&sz[2]>8&&sz[1]<14 && bb.min.y>1.5){ const m=Array.isArray(o.material)?o.material[0]:o.material; out.push({n:o.name||o.parent&&o.parent.name,y:[+bb.min.y.toFixed(1),+bb.max.y.toFixed(1)],c:[+((bb.min.x+bb.max.x)/2-OX).toFixed(0),+((bb.min.z+bb.max.z)/2).toFixed(0)],sz:sz.map(v=>+v.toFixed(0)),col:m.color&&m.color.getHexString(),tr:m.transparent,op:m.opacity,vis:o.visible}); } }); return out.slice(0,25); });
console.log(JSON.stringify(info,null,0));
await L.b.close();
