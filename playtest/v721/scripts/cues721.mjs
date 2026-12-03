import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const run=(name,x,z,f,pre)=>{ reset(f); if(pre)pre(); tp(x,z); const n0=G.sfxLog.length; let t=0; G.press('interact'); const rows=[]; for(let i=0;i<150;i++){ const n=G.sfxLog.length; G.step(1/60,1); t+=1/60; if(G.sfxLog.length>n) for(let k=n;k<G.sfxLog.length;k++) rows.push([+t.toFixed(3),JSON.stringify(G.sfxLog[k]).slice(0,60)]); } o[name]={rows,sw:[...G.world.sw]}; };
 run('latch1',2.4,58.3,0.12);
 // second use of the latch / bell: no new open cue
 { const n=G.sfxLog.length; G.press('interact'); G.step(1/60,120); o.latch2=G.sfxLog.slice(n).map(x=>JSON.stringify(x).slice(0,60)); }
 run('bell1',-7.5,192.4,0.4,()=>{G.world.sw[0]=1;});
 { const n=G.sfxLog.length; G.press('interact'); G.step(1/60,120); o.bell2=G.sfxLog.slice(n).map(x=>JSON.stringify(x).slice(0,60)); }
 // death after use then re-ring: cue shouldn't re-fire? (sw persists)
 return o;});
console.log(JSON.stringify(R,null,1)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/cues721.json',JSON.stringify(R,null,1)); await b.close();
