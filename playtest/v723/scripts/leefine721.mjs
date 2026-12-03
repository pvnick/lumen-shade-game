import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,DAY=G.DAY,o={};
 const reset=(f,x,z)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.world.sw[0]=1;G.world.sw[1]=1;G.setTime(f);G.step(1/30,2);G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,2);for(const k in G.keys)G.keys[k]=false;};
 const F=()=>G.clockT/DAY;
 const walk=(lane,sprint)=>{ let mn=100; for(const [px,pz] of lane){ let t=0; while(t<15){const q=G.P.pos; const dx=OX+px-q.x,dz=pz-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.keys.ShiftLeft=!!sprint; G.step(1/30,1); t+=1/30; mn=Math.min(mn,G.meter);} if(G.state!=='play')break;} G.keys.KeyW=false;G.keys.ShiftLeft=false; return {won:G.state==='levelwon', alive:G.state==='play'||G.state==='levelwon', cause:G.deathCause||null, z:+G.P.pos.z.toFixed(1), minM:Math.round(mn)}; };
 const skip=()=>{ G.press('rest'); G.input.restHeld=true; G.keys.KeyE=true; let sw=false,n=0; for(;n<4500;n++){G.step(1/30,1); if(G.sunSkipInfo&&G.sunSkipInfo.active)sw=true; if(sw&&!(G.sunSkipInfo&&G.sunSkipInfo.active)&&!G.waiting)break; if(n>40&&!sw&&!G.waiting)break; if(G.state!=='play')break;} G.keys.KeyE=false; G.input.restHeld=false; return sw; };
 // 1 precise stop f at lee / crest / patch
 o.stops=[]; for(const [nm,x,z,f0] of [['lee',0,229,0.49],['lee',0,229,0.50],['crest',0,210,0.45],['crest',0,210,0.47],['patch',-2,184,0.36],['patch',-2,184,0.44]]){ reset(f0,x,z); const sw=skip(); o.stops.push([nm,f0,sw,+F().toFixed(4),+(F()*DAY).toFixed(2)]); }
 // 2 lee: skip (from 0.49) then immediate walk / sprint to the bloom
 const lane=[[0,240],[0,250.7]];
 reset(0.49,0,229); skip(); o.leeAfterSkip={f:+F().toFixed(4)}; o.leeAfterSkip.walk=walk(lane,false); o.leeAfterSkip.fEnd=+F().toFixed(3);
 reset(0.49,0,229); skip(); o.leeAfterSkipSprint=walk(lane,true);
 // 3 lee: skip then keep resting until Go tick (f>=0.52) then walk
 reset(0.49,0,229); skip(); let waitT=0; G.keys.KeyE=false; while(F()<0.521&&waitT<20){G.step(1/30,1);waitT+=1/30;} o.leeAfterGoWait={waitGameS:+(waitT*(DAY/ (1)) ).toFixed(1),f:+F().toFixed(4)}; o.leeAfterGoWait.res=walk(lane,false);
 // 4 fine sweep walk departure from lee
 o.fine=[]; for(let f=0.503;f<=0.5301;f+=0.001){ const row=[+f.toFixed(3)]; for(const x of [0,3,-3]){ reset(f,0,229); row.push(walk([[x,240],[0,250.7]],false).alive?'live':'die'); } o.fine.push(row); }
 // 5 sprint at crest after Go
 o.sprintCrest=[]; for(const f of [0.40,0.42,0.44,0.46,0.48,0.50,0.52,0.54]){ reset(f,0,211); const r=walk([[0,224],[0,240],[0,250.7]],true); o.sprintCrest.push([f,r.won?'W':'x',r.cause,r.z,r.minM]); }
 return o;});
console.log(JSON.stringify(R,null,0)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/leefine721.json',JSON.stringify(R,null,1)); await b.close();
