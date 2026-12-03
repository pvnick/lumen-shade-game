import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={}; window.G=G;
 const reset=(f)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 // path-walk helper
 const walk=(pts,o2={})=>{ let tt=0; for(const [x,z,jmp] of pts){ let t=0,jumped=false; while(t<12){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.5||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.keys.ShiftLeft=!!o2.sprint; if(jmp&&!jumped&&jmp(q)){G.jump();jumped=true;} G.step(1/30,1); t+=1/30; tt+=1/30; if(t>3&&Math.hypot(dx,dz)>3){ } } } G.keys.KeyW=false;G.keys.ShiftLeft=false; G.step(1/30,3); const q=G.P.pos; return [+(q.x-OX).toFixed(1),+q.y.toFixed(2),+q.z.toFixed(1),G.state]; };
 // 1. brook edge wading at x extremes
 o.brookEdge=[9.6,-9.6,9.9,-9.9].map(x=>{reset(0.12);tp(x,32);return [x,walk([[x,41]])];});
 // 2. brook jump takeoff window (walk speed): jump at z = 31..36
 o.brookWindow=[]; for(const sp of [false,true]) for(let z=31;z<=36.01;z+=0.5){ reset(0.12);tp(0,29); o.brookWindow.push([sp?'sprint':'walk',z,walk([[0,41,q=>q.z>=z]],{sprint:sp})]); }
 // 3. standing jump at slope bottom
 reset(0.12);tp(0,35.4); G.jump(); G.keys.KeyW=true; G.yaw=Math.PI; G.step(1/30,30); G.keys.KeyW=false; o.brookStanding=[+G.P.pos.z.toFixed(1),+G.P.pos.y.toFixed(2)];
 // 4. Ditch: walk around the ditch's east end to the bell
 reset(0.4); G.world.sw[0]=1; tp(0,184); o.ditchAround=walk([[0,189],[-3,191],[-7.5,192.2]]); o.nearBell=G.nearestInter();
 reset(0.4); G.world.sw[0]=1; tp(0,184); o.ditchAround2=walk([[-3.8,186],[-3.8,193],[-7.5,192.4]]);
 reset(0.4); G.world.sw[0]=1; tp(-8.5,185); o.ditchDirect=walk([[-8.5,193]]);
 reset(0.4); G.world.sw[0]=1; tp(-8.5,185); o.ditchJumpWindow=[]; for(let z=184;z<=188.01;z+=0.5){ reset(0.4);G.world.sw[0]=1;tp(-8.5,181); o.ditchJumpWindow.push([z,walk([[-8.5,193,q=>q.z>=z]])]); }
 // 5. bell reachable & swing: ditch west/east edges x
 o.ditchEdges=[-12.5,-12,-5,-4.6].map(x=>{reset(0.4);G.world.sw[0]=1;tp(x,184);return [x,walk([[x,194]])];});
 return o;});
console.log(JSON.stringify(R,null,0).replace(/\],\[/g,'],\n['));
fs.writeFileSync('/workspace/lumen-playtest/v711/l1/jump711.json',JSON.stringify(R,null,1)); await b.close();
