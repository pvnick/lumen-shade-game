import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={}; window.G=G;
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const walk=(pts,o2={})=>{ const fl=[]; for(const [x,z,jmp] of pts){ let t=0,jumped=false; while(t<14){ const q=G.P.pos; const dx=OX+x-q.x,dz=z-q.z; if(Math.hypot(dx,dz)<0.5||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.keys.ShiftLeft=!!o2.sprint; if(jmp&&!jumped&&jmp(q)){G.jump();jumped=true;} G.step(1/30,1); t+=1/30; } } G.keys.KeyW=false; G.keys.ShiftLeft=false; const q=G.P.pos; return [+(q.x-OX).toFixed(2),+q.y.toFixed(2),+q.z.toFixed(2),G.state]; };
 // 1. wading: stuck z for each x at brook & ditch
 o.brookWade=[-14,-12,-10,-9.9,-8,-5,0,5,8,9.9,10,12,14].map(x=>{reset(0.12);tp(x,31);return [x,walk([[x,45]])];});
 o.ditchWade=[-14.5,-14,-12.5,-12,-10,-8,-5,-3,0,3,5,8,10,12,14,14.5].map(x=>{reset(0.4,1);tp(x,183);return [x,walk([[x,196]])];});
 // 2. brook jump window (walk), ditch jump window (walk + sprint)
 o.brookWindow=[]; for(const sp of [false,true]) for(let z=30;z<=36.01;z+=0.5){ reset(0.12);tp(0,28); o.brookWindow.push([sp?'sprint':'walk',z,walk([[0,42,q=>q.z>=z]],{sprint:sp})]); }
 o.ditchWindow=[]; for(const sp of [false,true]) for(let z=181;z<=189.01;z+=0.5){ reset(0.4,1);tp(0,178); o.ditchWindow.push([sp?'sprint':'walk',z,walk([[0,196,q=>q.z>=z]],{sprint:sp})]); }
 // lateral ditch jump at several x
 o.ditchJumpX=[-14,-12.5,-8.5,-3,0,5,10,14].map(x=>{reset(0.4,1);tp(x,180);return [x,walk([[x,196,q=>q.z>=186.5]])];});
 // 3. old bypasses
 reset(0.4,1); tp(0,184); o.bypassA=walk([[0,189],[-3,191],[-7.5,192.2]]); o.nearBellA=G.nearestInter();
 reset(0.4,1); tp(-12.5,184); o.bypassB=walk([[-12.5,194]]);
 reset(0.4,1); tp(0,184); o.bypassC=walk([[-3.8,186],[-3.8,193],[-7.5,192.4]]);
 // 4. hop-spam: stand at the edge, hold W + spam jump
 const spam=(nm,x,z,f,sw)=>{ reset(f,sw); tp(x,z); G.yaw=Math.PI; G.keys.KeyW=true; let mxZ=-1,minY=99,pushes=0; let prev=null; for(let i=0;i<400;i++){ if(i%15===0)G.jump(); G.step(1/30,1); const q=G.P.pos; mxZ=Math.max(mxZ,q.z); minY=Math.min(minY,q.y); } G.keys.KeyW=false; return [nm,x,z,'end z',+G.P.pos.z.toFixed(2),'maxZ',+mxZ.toFixed(2),G.state]; };
 o.hopSpam=[spam('brook edge',0,35.2,0.12),spam('brook edge x9.6',9.6,35.2,0.12),spam('brook slope-top',0,33,0.12),spam('ditch edge',0,188.3,0.4,1),spam('ditch edge x-8',-8,188.3,0.4,1),spam('ditch edge x12',12,188.3,0.4,1)];
 // 5. short jumps: end position (pushed back to edge, not standing in the bed)
 o.shortBrook=[]; for(let z=29;z<=35.6;z+=0.6){ reset(0.12); tp(0,z); G.yaw=Math.PI; G.keys.KeyW=true; G.jump(); let mxY=0; for(let i=0;i<150;i++){G.step(1/30,1); mxY=Math.max(mxY,G.P.pos.y);} G.keys.KeyW=false; o.shortBrook.push([+z.toFixed(1),+G.P.pos.z.toFixed(2),+G.P.pos.y.toFixed(2),G.state]); }
 o.shortDitch=[]; for(let z=181;z<=189;z+=0.6){ reset(0.4,1); tp(0,z); G.yaw=Math.PI; G.keys.KeyW=true; G.jump(); for(let i=0;i<150;i++){G.step(1/30,1);} G.keys.KeyW=false; o.shortDitch.push([+z.toFixed(1),+G.P.pos.z.toFixed(2),+G.P.pos.y.toFixed(2),G.state]); }
 // 6. water hint once per life + splash cue
 reset(0.12); tp(0,33); G.keys.KeyW=true; G.yaw=Math.PI; const n0=G.sfxLog.length; G.step(1/30,90); G.keys.KeyW=false; o.hint1=document.getElementById('hint')?.textContent; o.sfxAfterWade=G.sfxLog.slice(n0);
 return o;});
for(const k of Object.keys(R)) console.log(k, JSON.stringify(R[k]).replace(/\],\[/g,'],\n['));
fs.writeFileSync('/workspace/lumen-playtest/v713/l1/jump713.json',JSON.stringify(R,null,1)); await b.close();
