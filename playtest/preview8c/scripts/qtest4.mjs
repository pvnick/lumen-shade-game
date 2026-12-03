import {open} from './q8lib.mjs';
for(const dev of ['desktop','pixel7-portrait']){
const L=await open(dev); const {p}=L;
const r=await p.evaluate(()=>{const G=__game,w=G.world; const out=[]; const OX=21000; const THREE_Box=null;
  const g=w.group; if(!g) return 'nogroup';
  const tgt=[[9.6,78.6],[-9.8,108],[-12.2,144],[12.8,151],[-13.2,220]];
  g.updateMatrixWorld(true);
  g.traverse(o=>{ if(!o.isMesh&&!o.isInstancedMesh&&!o.isGroup) return; const x=o.matrixWorld.elements[12]-OX,z=o.matrixWorld.elements[14]; for(const [tx,tz] of tgt){ if(Math.hypot(x-tx,z-tz)<1.2){ let tris=0; if(o.geometry){const gg=o.geometry; tris=gg.index?gg.index.count/3:gg.attributes.position.count/3;} const bb=o.geometry&&o.geometry.boundingBox? o.geometry.boundingBox:(o.geometry&&(o.geometry.computeBoundingBox(),o.geometry.boundingBox)); const sc=o.matrixWorld.elements; out.push({n:o.name,type:o.type,at:[tx,tz],tris,inst:!!o.isInstancedMesh,cnt:o.count,bb:bb?[+bb.min.y.toFixed(1),+bb.max.y.toFixed(1),+(bb.max.x-bb.min.x).toFixed(1)]:null,mat:o.material&&(Array.isArray(o.material)?o.material.map(m=>m.name+':'+(m.color?m.color.getHexString():'')+(m.alphaTest?':aT'+m.alphaTest:'')+(m.transparent?':tr':'')):(o.material.name+':'+(o.material.color?o.material.color.getHexString():'')+(o.material.alphaTest?':aT'+o.material.alphaTest:'')+(o.material.transparent?':tr':'')+(o.material.side===2?':dbl':''))),lod:!!o.userData.updateLOD}); } } });
  return out; });
console.log(dev); for(const o of (Array.isArray(r)?r:[r]).slice(0,40)) console.log(JSON.stringify(o));
console.log(JSON.stringify(await p.evaluate(()=>({q:__game.quality})))); await L.b.close(); }
