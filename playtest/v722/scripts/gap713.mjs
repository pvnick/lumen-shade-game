import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=31227c3&fast&norender&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.step');
const R=await p.evaluate(()=>{const G=__game,OX=21000,o={};
 const reset=(f,sw)=>{G.enter(G.level);G.hideCard();G.step(1/30,2);G.setTime(f);if(sw)G.world.sw[0]=1;for(const k in G.keys)G.keys[k]=false;G.sfxLog.length=0;};
 // groundAt inside the gap: terrain bed or box top?
 o.groundBrook=[[0,35],[0,36.5],[0,37],[0,38],[0,39],[9,37]].map(([x,z])=>[x,z,+G.groundAt(OX+x,z).toFixed(2)]);
 o.groundDitch=[[0,188],[0,189.5],[0,190],[0,191],[0,192],[8,190],[-8,190]].map(([x,z])=>[x,z,+G.groundAt(OX+x,z).toFixed(2)]);
 // drop test: fall onto the gap from above
 const drop=(nm,x,z,y,sw)=>{ reset(0.12,sw); G.teleport(OX+x,y,z); G.P.vel.set(0,0,0); G.step(1/30,60); return [nm,x,z,'->',+(G.P.pos.x-OX).toFixed(2),+G.P.pos.y.toFixed(2),+G.P.pos.z.toFixed(2),G.state]; };
 o.drops=[drop('brook center',0,37,4),drop('brook south quarter',0,36.3,4),drop('brook north quarter',0,37.7,4),drop('brook x9.5',9.5,37,4),drop('ditch center',0,190,6,1),drop('ditch south',0,189.3,6,1),drop('ditch north',0,190.8,6,1),drop('ditch x12',12,190,6,1),drop('ditch x-12',-12,190,6,1)];
 // splash cue + hint once per life
 reset(0.12); G.teleport(OX,G.groundAt(OX,33)+0.05,33); G.step(1/30,3); G.keys.KeyW=true; G.yaw=Math.PI; G.step(1/30,90); G.keys.KeyW=false;
 o.sfxWade1=[...G.sfxLog].filter(x=>x!=='footstep'); o.hint1=document.getElementById('hint')?.textContent;
 // second wade in the same life: no second hint, splash again?
 const h0=document.getElementById('hint')?.textContent; G.step(1/30,200); G.teleport(OX,G.groundAt(OX,33)+0.05,33); G.step(1/30,3); G.sfxLog.length=0; G.keys.KeyW=true; G.step(1/30,90); G.keys.KeyW=false; o.sfxWade2=[...G.sfxLog].filter(x=>!/footstep/.test(x)); o.hint2=document.getElementById('hint')?.textContent;
 // after a death the hint returns (once per life)
 G.die && G.die('shade'); G.step(1/30,5); G.respawn && G.respawn(); G.step(1/30,10);
 G.teleport(OX,G.groundAt(OX,33)+0.05,33); G.step(1/30,3); G.keys.KeyW=true; G.yaw=Math.PI; G.step(1/30,60); G.keys.KeyW=false; o.hint3afterDeath=document.getElementById('hint')?.textContent;
 return o;});
for(const k of Object.keys(R)) console.log(k, JSON.stringify(R[k]).replace(/\],\[/g,'],\n['));
fs.writeFileSync('/workspace/lumen-playtest/v713/l1/gap713.json',JSON.stringify(R,null,1)); await b.close();
