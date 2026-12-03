import {open} from './q8lib.mjs';
const L=await open('pixel7-portrait',{cine:false}); const {p}=L;
const r=await p.evaluate(()=>{const w=__game.world; const out={}; w.group.traverse(o=>{ if(o.isInstancedMesh){ const n=(o.name||o.parent&&o.parent.name||'?'); const m=new (o.matrix.constructor)(); const pos=[]; for(let i=0;i<Math.min(o.count,200);i++){ o.getMatrixAt(i,m); pos.push([+(m.elements[12]-21000).toFixed(0),+m.elements[14].toFixed(0)]); } if(/oak|tree/i.test(n)) out[n+'#'+o.uuid.slice(0,4)]={count:o.count,tris:o.geometry.index?o.geometry.index.count/3:0,pos:pos.slice(0,12)}; } }); return out;});
console.log(JSON.stringify(r)); await L.b.close();
