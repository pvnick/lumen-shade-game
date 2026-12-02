import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.goto('https://lumen-shade-game.pvnick.workers.dev/?fast&norender&autoplay&level=v7-first-light',{waitUntil:'load'}); await p.waitForFunction('window.__game&&__game.step');
console.log(JSON.stringify(await p.evaluate(()=>{ const G=__game,OX=21000,o={};
 const run=(name,z0,pre,wHold)=>{ G.enter(G.level); G.hideCard(); G.step(1/30,2); G.setTime(0.12); G.teleport(OX,1.05,z0); G.step(1/30,5); G.yaw=Math.PI; G.keys.KeyW=true; G.step(1/30,pre); if(!wHold) G.keys.KeyW=false; const z1=G.P.pos.z; G.jump(); const ys=[]; for(let i=0;i<30;i++){G.step(1/30,1); ys.push([+G.P.pos.y.toFixed(2),+G.P.pos.z.toFixed(2)]);} G.keys.KeyW=false; o[name]={zAtJump:+z1.toFixed(2),maxY:Math.max(...ys.map(a=>a[0])),end:ys[ys.length-1]}; };
 run('pressedAgainstLog_Wheld',43,40,true); run('pressedAgainstLog_still',43,40,false); run('running_2m',43,8,true); run('standing_atLog1s',45,0,true);
 run('brookPressed',33,10,true);
 return o; })));
await b.close();
