import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE=process.env.BASE||'https://lumen-shade-game.pvnick.workers.dev/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto(BASE+'?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
const r=await p.evaluate(()=>{ const G=__game; G.hideCard(); const w=G.world; const nodes=w.nav.nodes; const DAY=G.DAY;
 const idx=n=>nodes.findIndex(x=>(x.name||x.id)===n);
 const out={nodeKeys:Object.keys(nodes[0]), names:nodes.filter(n=>!/^g_/.test(n.name||n.id||'')).map(n=>n.name||n.id)};
 const cps=[['start','00'],['stile_lamp','10'],['spinegate_lamp','10'],['hedgewatch_lamp','10'],['crestwatch_lamp','11']];
 for(const [n,sw] of cps){ const i=idx(n); const rows=[]; if(i<0){out[n]='noidx';continue;}
  for(let f=0.08; f<=0.97; f+=0.01){ const s=G.solve(G.level,{margin:25,start:i,t0:f*DAY,sw0:sw.split('').map(Number),m0:100}); const st=s.steps||[]; if(!s.ok){rows.push([+f.toFixed(2),'FAIL']);continue;}
   let wait=0, prev=f*DAY, waits=[]; for(const x of st){ if(x.type==='wait'){ wait+=x.t-prev; waits.push([x.node,+(x.t-prev).toFixed(1)]);} prev=x.t; }
   const tot=st[st.length-1].t-f*DAY; rows.push([+f.toFixed(2), +tot.toFixed(1), +wait.toFixed(1), waits.filter(w=>w[1]>=3)]); }
  out[n]=rows; }
 return out; });
fs.writeFileSync('/workspace/lumen-playtest/v711/l1/waits71.json',JSON.stringify(r,null,1));
console.log(r.names.join(' ')); for(const k of ['start','stile_lamp','spinegate_lamp','hedgewatch_lamp','crestwatch_lamp']){ console.log('==',k); for(const row of r[k]||[]) console.log(JSON.stringify(row)); }
await b.close();
