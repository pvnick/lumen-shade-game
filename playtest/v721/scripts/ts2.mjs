import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,DAY=G.DAY,o={sections:[],rush:null};
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.world.sw[0]=1;G.world.sw[1]=1;G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const f=()=>+(G.clockT/DAY).toFixed(3);
 const goto=(x,z,sprint,jmpZ,st)=>{ let t=0,jumped=false; while(t<15){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.keys.ShiftLeft=!!sprint; if(jmpZ&&!jumped&&q.z>=jmpZ){G.jump();jumped=true;} G.step(1/30,1); t+=1/30; st.minM=Math.min(st.minM,G.meter);} G.keys.KeyW=false; G.keys.ShiftLeft=false; };
 const section=(f0,sprint,nodes,label)=>{ reset(f0); tp(0,210); const st={minM:100}; let prevZ=210; const trace=[]; for(const [x,z,type] of nodes){ if(G.state!=='play')break; goto(x,z,sprint,type==='jump'?prevZ-0.8:0,st); prevZ=z; trace.push([z,f(),+G.meter.toFixed(0)]); }
   if(G.state==='play'&&G.P.pos.z<250){ for(let i=0;i<90&&G.state==='play'&&G.P.pos.z<251;i++){G.yaw=Math.PI;G.keys.KeyW=true;G.keys.ShiftLeft=true;G.step(1/30,1);st.minM=Math.min(st.minM,G.meter);} G.keys.KeyW=false;G.keys.ShiftLeft=false;}
   return {label,f0,sprint,end:f(),state:G.state,cause:G.deathCause,z:+G.P.pos.z.toFixed(1),minM:+st.minM.toFixed(0),trace}; };
 const N={ plan:[[4.2,220],[0,229],[-4,232],[-4.2,238],[0,245],[0,248,'jump'],[0,254]], direct:[[0,220],[0,229],[0,238],[0,245],[0,248,'jump'],[0,254]], westlane:[[-9,222],[-9,238],[-4,244],[0,248,'jump'],[0,254]], lee_hug:[[0,229],[-4,232],[-4.2,238],[0,245],[0,248,'jump'],[0,254]] };
 for(const [nm,nodes] of Object.entries(N)) for(const f0 of [0.415,0.425,0.435,0.465,0.47,0.475,0.48,0.485,0.49,0.50,0.51,0.52]) o.sections.push(section(f0,true,nodes,nm));
 o.sections.push(section(0.43,false,N.plan,'plan-walk'));
 // full-level sprint rush from spawn using solver nodes, no waits
 reset(0.08); G.world.sw[0]=0; G.world.sw[1]=0; G.teleport(OX+1.4,G.groundAt(OX+1.4,10.4)+0.05,10.4); G.step(1/30,3);
 const s=G.solve(1,{margin:25}); const steps=s.steps.slice(1); const st={minM:100}; const log=[]; let prevZ=10.4;
 for(const sp of steps){ if(G.state!=='play')break; const x=sp.p[0]-OX,z=sp.p[2];
   if(sp.type==='wait')continue; if(sp.type==='act'){ G.press('interact'); G.step(1/30,25); continue; }
   goto(x,z,true,sp.type==='jump'?prevZ-0.8:0,st); prevZ=z; if(G.state!=='play'){ log.push([sp.node,'DEAD:'+G.deathCause,f()]); } }
 o.rush={state:G.state,cause:G.deathCause,z:+G.P.pos.z.toFixed(1),f:f(),minM:+st.minM.toFixed(0),log};
 return o;});
for(const r of R.sections) console.log(r.label,r.f0,r.sprint?'sprint':'walk',r.state,r.cause||'','z',r.z,'end f',r.end,'minM',r.minM); console.log('RUSH',JSON.stringify(R.rush)); fs.writeFileSync('/workspace/lumen-playtest/v713/l1/twosuns713_b.json',JSON.stringify(R,null,1)); await b.close();
