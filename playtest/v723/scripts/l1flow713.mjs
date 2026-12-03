import puppeteer from 'puppeteer-core'; import fs from 'fs';
const BASE=process.env.BASE||'https://lumen-shade-game.pvnick.workers.dev/'; const OUT='/workspace/lumen-playtest/v713/l1';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto(BASE+'?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step',{timeout:180000});
const R=await p.evaluate(()=>{ const G=__game; const OX=21000; const out={};
 const P=()=>{const q=G.P.pos; return [+(q.x-OX).toFixed(1),+q.y.toFixed(2),+q.z.toFixed(1),+G.meter.toFixed(0),G.state,+G.f.toFixed(3)]};
 const prompt=()=>{ const e=document.getElementById('trigPrompt'); if(!e||e.classList.contains('hidden')) return null; return document.getElementById('trigPromptTitle').textContent+' | '+document.getElementById('trigPromptText').textContent; };
 const toast=()=>{const e=document.getElementById('lvlToast'); return e&&!e.classList.contains('hidden')?e.textContent.trim():null};
 let log=[], lastP=null, lastT=null; const tick=(n=1)=>{ for(let i=0;i<n;i++){ G.step(1/30,1); const pr=prompt(); if(pr!==lastP){ if(pr) log.push(['prompt',+G.clockT.toFixed(1),P(),pr]); lastP=pr;} const ts=toast(); if(ts!==lastT){ if(ts) log.push(['toast',+G.clockT.toFixed(1),P(),ts]); lastT=ts;} } };
 const goTo=(x,z,jump)=>{ let t=0; let jumped=false; let lastd=1e9, sc=0; while(t<20){ const q=G.P.pos; const dx=x-q.x,dz=z-q.z,d=Math.hypot(dx,dz); if(d<0.45||G.state!=='play') break; if(Math.round(t*30)%15===0){ if(lastd-d<0.05){ if(++sc>=2){ out.stucks=(out.stucks||[]); out.stucks.push([+(x-OX).toFixed(1),+z.toFixed(1),+d.toFixed(2)]); break;} } else sc=0; lastd=d; } G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; if(jump&&!jumped&&d<jump){G.jump(); jumped=true;} tick(1); t+=1/30; } G.keys.KeyW=false; };
 // 1) solver-driven play-through with prompt log
 G.enter(G.level); G.hideCard(); const plan=G.solve(G.level,{margin:25}); const st=plan.steps; G.enter(G.level); G.hideCard(); tick(2);
 let prev=st[0]; const minM={v:100,at:null};
 for(let i=1;i<st.length;i++){ const s=st[i]; if(G.state!=='play') break;
  if(s.type==='walk'){ goTo(s.p[0],s.p[2]); }
  else if(s.type==='jump'){ const a=prev.p, d=Math.hypot(s.p[0]-a[0],s.p[2]-a[2]); goTo(s.p[0],s.p[2], d-0.5); }
  else if(s.type==='act'){ goTo(s.p[0],s.p[2]); G.press('interact'); tick(20); }
  else if(s.type==='wait'){ goTo(s.p[0],s.p[2]); G.keys.KeyE=true; G.input.restHeld=true; let k=0; while(G.clockT<s.t && k<3000 && G.state==='play'){ tick(1); k++; } G.keys.KeyE=false; G.input.restHeld=false; }
  if(G.meter<minM.v){minM.v=+G.meter.toFixed(1); minM.at=P();} prev=s; }
 for(let k=0;k<90&&G.state==='play';k++) tick(1);
 out.flowLog=log.slice(); out.flow={state:G.state, end:P(), deaths:G.deaths, minM, log, totalT:+G.clockT.toFixed(1)};
 // 2) West lane vs centre/east in finale, from Crestwatch with both gates open, at a range of departure f
 const lane=(x,f0)=>{ G.enter(G.level); G.hideCard(); tick(2); G.world.sw[0]=1; G.world.sw[1]=1; G.setTime(f0); tick(30); G.teleport(OX+0,G.groundAt(OX,212)+0.05,212); tick(2); let mn=100, ev=0;
   const pts=[[x,214],[x,224],[x,234],[x,244],[0,248],[0,254]]; for(const [px,pz] of pts){ let t=0; while(t<15){const q=G.P.pos; const dx=OX+px-q.x,dz=pz-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; tick(1); t+=1/30; mn=Math.min(mn,G.meter); ev=Math.max(ev,G.v7.evilAt(q.x,q.y+0.5,q.z)||0);} G.keys.KeyW=false; if(G.state!=='play')break; }
   return [x,+f0.toFixed(2),G.state,+mn.toFixed(0),+ev.toFixed(2),P().slice(0,3)]; };
 out.lanes=[]; for(const f0 of [0.25,0.35,0.45,0.5,0.53,0.56,0.6,0.65,0.7,0.8,0.85,0.9,0.95]) for(const x of [-10,-8,-4,0,4,9]) out.lanes.push(lane(x,f0));
 // 3) exposure samples of west lane points over the day
 out.westExp=[]; for(let f=0.2; f<=1.0; f+=0.05){ G.setTime(f); tick(1); const row=[+f.toFixed(2)]; for(const [x,z] of [[-9,222],[-9,230],[-9,240],[-4,238],[0,229],[4,220]]){ const y=G.groundAt(OX+x,z)+0.5; row.push([x,z,(()=>{const e=G.v7.expAtTime(OX+x,z,G.clockT,[1,1]); return typeof e==='number'?+e.toFixed(2):JSON.stringify(e).slice(0,80);})(), +(G.v7.evilAt(OX+x,y,z)||0).toFixed(2), G.v7.zoneAt(OX+x,y,z,G.clockT,[1,1])?.id||null]); } out.westExp.push(row); }
 // 4) evil-sun act states
 out.acts=[]; for(const [nm,z] of [['act1',40],['act2a',110],['act2b',170],['act3',225]]){ G.enter(G.level); G.hideCard(); tick(2); G.world.sw[0]=1;G.world.sw[1]=1; G.setTime(0.5); G.teleport(OX,G.groundAt(OX,z)+0.05,z); tick(60); const cs=G.v7.counterSun, et=G.v7.evilTint; out.acts.push({nm,z,evilAt:+(G.v7.evilAt(OX,G.P.pos.y+0.5,z)||0).toFixed(2), evil:G.v7.evil, cs: cs?{mode:cs.mode,vis:cs.visible,op:cs.opacity}:null, tint: et?JSON.stringify(et).slice(0,120):null, fx:JSON.stringify(G.v7.fx||{}).slice(0,200)}); }
 // 5) soft-lock probes
 const sl={};
 // a) open latch, die, respawn: gate state persists?
 G.enter(G.level); G.hideCard(); tick(2); G.teleport(OX+2.4,1.05,58.3); tick(2); G.press('interact'); tick(40); const sw1=[...G.world.sw]; G.die(); tick(120); G.respawn&&G.respawn(); tick(30); sl.latchThenDie={swBefore:sw1, swAfter:[...G.world.sw], pos:P(), cp:G.checkpoint};
 // b) rest at Crestwatch through to night & next day: still solvable?
 G.enter(G.level); G.hideCard(); tick(2); G.world.sw[0]=1;G.world.sw[1]=1; G.teleport(OX,G.groundAt(OX,210)+0.05,210); tick(30); G.setTime(0.97); tick(30); G.keys.KeyE=true; G.input.restHeld=true; let k=0; while(k<30*80&&G.state==='play'){tick(1);k++;} G.keys.KeyE=false; G.input.restHeld=false; sl.nightAtCrest={after:P(), cp:G.checkpoint, status:G.status};
 // c) die in brook / ditch, inside hedge, on log2 top
 for(const [nm,x,z] of [['ditchBed',-7.5,190],['brookBed',0,37],['log2top',0,167],['knollW',-12,246],['eastFlank',13,230]]){ G.enter(G.level); G.hideCard(); tick(2); G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); tick(30); const a=P(); const dirs=[]; for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){ G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z); tick(2); G.yaw=yaw; G.keys.KeyW=true; tick(45); G.keys.KeyW=false; const q=G.P.pos; dirs.push(+Math.hypot(q.x-OX-x,q.z-z).toFixed(1)); } sl[nm]={at:a, moveDist4dirs:dirs}; }
 // d) bell rung then death: sluice stays?
 G.enter(G.level); G.hideCard(); tick(2); G.world.sw[0]=1; G.teleport(OX-7.5,G.groundAt(OX-7.5,192.4)+0.05,192.4); tick(2); G.press('interact'); tick(40); const s2=[...G.world.sw]; G.die(); tick(130); sl.bellThenDie={swBefore:s2, swAfter:[...G.world.sw], cp:G.checkpoint, pos:P()};
 out.softlock=sl; return out; });
fs.writeFileSync(OUT+'/l1flow71.json',JSON.stringify({R,errs},null,1)); console.log(JSON.stringify(R.flow).slice(0,4000)); console.log('ERRS',errs); await b.close();
