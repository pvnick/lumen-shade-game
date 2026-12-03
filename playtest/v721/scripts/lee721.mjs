import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720}); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 // dial marks
 o.marks=[...document.getElementById('dialMarks').children].map(g=>({f:+g.dataset.f,stroke:g.querySelector('line')?.getAttribute('stroke'),label:g.querySelector('text')?.textContent,tx:g.querySelector('text')?.getAttribute('x'),ty:g.querySelector('text')?.getAttribute('y'),cls:g.getAttribute('class')}));
 const go=(sx,sz,f0,lane,m0)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.world.sw[0]=1; G.world.sw[1]=1; G.setTime(f0); G.step(1/30,2); G.teleport(OX+sx,G.groundAt(OX+sx,sz)+0.05,sz); G.step(1/30,2); let mn=100;
   for(const [px,pz] of lane){ let t=0; while(t<15){const q=G.P.pos; const dx=OX+px-q.x,dz=pz-q.z; if(Math.hypot(dx,dz)<0.6||G.state!=='play')break; G.yaw=Math.atan2(-dx,-dz); G.keys.KeyW=true; G.step(1/30,1); t+=1/30; mn=Math.min(mn,G.meter);} if(G.state!=='play')break; }
   G.keys.KeyW=false; return G.state==='levelwon'?'W'+Math.round(mn):'d@z'+Math.round(G.P.pos.z)+'/'+(G.deathCause||'')+'@f'+(G.clockT/160).toFixed(3); };
 // from the lee straight to the bloom
 o.leeLeave=[]; for(let f=0.44;f<=0.64;f+=0.01) o.leeLeave.push([+f.toFixed(2), go(0,229,f,[[0,240],[0,250.7]]), go(0,229,f,[[3,240],[0,250.7]]), go(0,229,f,[[-3,240],[0,250.7]])]);
 // straight walk from the East Ridge mark (Crestwatch lamp 0,210) down lane x
 o.markWalk=[]; for(const f of [0.45,0.46,0.47,0.48,0.49,0.50,0.51,0.52,0.53,0.54,0.55]) o.markWalk.push([f, ...[0,4,-4].map(x=>go(0,211,f,[[x,224],[x,240],[0,250.7]]))]);
 return o;});
console.log(JSON.stringify(R.marks)); console.log('leeLeave'); for(const r of R.leeLeave) console.log(r.join('  ')); console.log('markWalk (straight lanes 0,4,-4 from Crestwatch)'); for(const r of R.markWalk) console.log(r.join('  '));
fs.writeFileSync('/workspace/lumen-playtest/v721/l1/lee721.json',JSON.stringify(R,null,1)); await b.close();
