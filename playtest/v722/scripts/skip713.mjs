import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,out={runs:[]};
 out.lamps=G.world.lamps.map(l=>[l.name||l.label||l.id,+(l.pos.x-OX).toFixed(1),+l.pos.z.toFixed(1)]);
 out.marks=(G.world.def.marks||[]).map(m=>[m.label,m.f]);
 const DAY=G.DAY;
 const run=(name,x,z,f0,sw1,sprintOut)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1; if(sw1)G.world.sw[1]=1; G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); G.step(1/30,5); G.setTime(f0); G.step(1/30,3);
  const nSkipHint=G.sunSkipInfo&&G.sunSkipInfo.reason; G.press('rest'); G.input.restHeld=true; G.keys.KeyE=true; let n=0,minM=100,sawSkip=false; for(;n<4500;n++){ G.step(1/30,1); minM=Math.min(minM,G.meter); if(G.sunSkipInfo&&G.sunSkipInfo.active)sawSkip=true; if(sawSkip && !(G.sunSkipInfo&&G.sunSkipInfo.active) && !G.waiting) break; if(n>40&&!sawSkip&&!G.waiting)break; if(G.state!=='play')break; }
  const r={name,x,z,f0,realSec:+(n/30).toFixed(1),fEnd:+(G.clockT/DAY).toFixed(3),minM:+minM.toFixed(0),state:G.state,sawSkip,still:G.waiting}; G.keys.KeyE=false; G.input.restHeld=false; G.step(1/30,10); r.after={state:G.state,m:+G.meter.toFixed(0),f:+(G.clockT/DAY).toFixed(3)}; out.runs.push(r); };
 run('spawn shrine f.13',1.4,10.4,0.13);
 run('spawn shrine f.25',1.4,10.4,0.25);
 for(const f of [0.20,0.26]) run('safe patch f'+f,-1,180,f);
 for(const f of [0.33,0.36,0.40,0.44,0.47]) run('safe patch f'+f,-1,180,f);
 for(const f of [0.35,0.45]) run('crestwatch f'+f,0,210,f,1);
 for(const f of [0.30,0.40,0.46,0.49,0.50,0.52,0.55]) run('lee f'+f,0,229,f,1);
 return out;});
console.log(JSON.stringify(R.lamps),JSON.stringify(R.marks)); for(const r of R.runs) console.log(JSON.stringify(r)); fs.writeFileSync('/workspace/lumen-playtest/v713/l1/skip713.json',JSON.stringify(R,null,1)); await b.close();
