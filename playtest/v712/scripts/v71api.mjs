import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE=process.env.BASE||'https://lumen-shade-game.pvnick.workers.dev/';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto(BASE+'?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
const r=await p.evaluate(()=>{const G=__game; G.hideCard(); const w=G.world;
 const plan=G.solve(1,{margin:25}); const steps=plan.steps||plan;
 const waits=[]; let prevT=G.clockT;
 for(const s of steps){ if(s.type!=='walk') waits.push({type:s.type, p:s.p&&s.p.map(v=>+v.toFixed(1)), t:s.t!=null?+s.t.toFixed(1):null, dur:s.t!=null?+(s.t-prevT).toFixed(1):null, act:s.act||s.label||null, jump:s.jump}); if(s.t!=null) prevT=s.t; }
 return {keys:Object.keys(G).sort(), state:G.state, pos:[G.P.pos.x,G.P.pos.y,G.P.pos.z], f:G.f, DAY:G.DAY, inter:(w.inter||[]).map(i=>({pos:[i.pos.x,i.pos.y,i.pos.z].map(v=>+v.toFixed(2)),label:typeof i.label==='function'?i.label():i.label})), goal:w.goal, lamps:(G.lamps||[]).map(l=>({n:l.name,p:[l.pos.x,l.pos.y,l.pos.z].map(v=>+v.toFixed(2))})), planOk:plan.ok, nSteps:steps.length, stepTypes:[...new Set(steps.map(s=>s.type))], waits, stepSample:steps.slice(0,4), ter: !!w.terrain, terKeys: w.terrain?Object.keys(w.terrain):null, v7info:G.v7.info};});
fs.writeFileSync('/workspace/lumen-playtest/v71/logs/v71api.json',JSON.stringify(r,null,1)); console.log(JSON.stringify(r).slice(0,6000)); await b.close();
