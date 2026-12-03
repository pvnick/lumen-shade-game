import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,DAY=G.DAY,out=[];
 const reset=(f)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.world.sw[0]=1;G.world.sw[1]=0;G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const f=()=>+(G.clockT/DAY).toFixed(3);
 const goto=(x,z,sprint,jmpZ)=>{ let t=0,jumped=false,minM=100; while(t<12){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.keys.ShiftLeft=!!sprint; if(jmpZ&&!jumped&&q.z>=jmpZ){G.jump();jumped=true;} G.step(1/30,1); t+=1/30; minM=Math.min(minM,G.meter);} G.keys.KeyW=false; G.keys.ShiftLeft=false; return minM; };
 const trial=(label,f0,fromX,fromZ,sprint)=>{ reset(f0); tp(fromX,fromZ); const log=[]; let minM=100; const leg=(nm,x,z,jz)=>{ if(G.state!=='play')return; const m=goto(x,z,sprint,jz); minM=Math.min(minM,m); log.push([nm,f(),+m.toFixed(0),G.state==='play'?'ok':'DEAD:'+G.deathCause]); };
   leg('ditch_s',-7.5,186.6,0); if(G.state==='play'){ // jump
     G.yaw=Math.PI; G.keys.KeyW=true; G.keys.ShiftLeft=!!sprint; let t=0,j=false; while(t<5&&G.state==='play'&&G.P.pos.z<192.2){ if(!j){G.jump();j=true;} G.step(1/30,1); t+=1/30; minM=Math.min(minM,G.meter);} G.keys.KeyW=false; G.keys.ShiftLeft=false; log.push(['ditch jump',f(),G.state==='play'?'ok':'DEAD:'+G.deathCause,+G.P.pos.z.toFixed(1)]); }
   if(G.state==='play'){G.press('interact'); G.step(1/30,20); log.push(['bell',f(),G.world.sw[1]]);}
   leg('g_-4_196',-4,196); leg('sgate',0,200); leg('crest',0,210); leg('act3',3,220); leg('lee',0,229); 
   out.push({label,f0,from:[fromX,fromZ],sprint,log,minM:+minM.toFixed(0),state:G.state,cause:G.deathCause}); };
 for(const f0 of [0.385,0.40,0.43,0.45,0.473,0.49]) { trial('walk from patch',f0,-2,184,false); trial('sprint from patch',f0,-2,184,true); }
 return out;});
for(const r of R) console.log(r.label,r.f0,r.state,r.cause||'','minM',r.minM,JSON.stringify(r.log.map(a=>a.slice(0,3).join(':')))); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/afterskip721.json',JSON.stringify(R,null,1)); await b.close();
