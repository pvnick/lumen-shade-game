import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o=[];
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;};
 const tp=(x,z)=>{G.teleport(OX+x,G.groundAt(OX+x,z)+0.05,z);G.step(1/30,3);};
 const run=(x,f)=>{ reset(f,1); tp(x,183); let t=0,jumped=false; while(t<8){ const q=G.P.pos; if(G.state!=='play'||q.z>=196)break; G.yaw=Math.PI; G.keys.KeyW=true; if(!jumped&&q.z>=186.8){G.jump();jumped=true;} G.step(1/30,1); t+=1/30;} G.keys.KeyW=false; return [G.state==='play'?'ok':'DEAD:'+G.deathCause, +G.P.pos.z.toFixed(1), +(G.clockT/G.DAY).toFixed(3)]; };
 for(const f of [0.30,0.33,0.36,0.40,0.45,0.48]){ const row={f}; for(const x of [-14,-12.5,-10,-8,-6,-4,-3,-1,0,3,6,10,13]) row[x]=run(x,f); o.push(row); }
 // cloud front position vs f
 const cf=[]; for(const f of [0.30,0.33,0.36,0.40,0.45]){ reset(f,1); const row=[f]; for(const z of [186,189,192,195]){ const q=G.world.v7.zoneAt({x:OX+0,y:3,z},f*G.DAY,[1,1]); row.push([z,q?q.zoneId+':'+q.hit:null]); } cf.push(row); } o.push({cloudFront:cf});
 return o;});
for(const r of R) console.log(JSON.stringify(r)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/jumpsweep721.json',JSON.stringify(R)); await b.close();
