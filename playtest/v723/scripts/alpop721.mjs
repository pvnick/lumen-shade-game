import puppeteer from 'puppeteer-core'; import fs from 'fs';
const OUT='/workspace/lumen-playtest/v721/gfx/alpop/'; fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{const G=__game; G.hideCard(); G.meter=100; G.teleport(21000,G.groundAt(21000,210)+0.05,210); G.setTime(0.3); G.frame(30,false); G.yaw=Math.PI; G.pitch=0.5; G.dist=9; window.__ls=[]; G.world.group.parent.traverse(o=>{ if(o.isDirectionalLight&&o.castShadow)window.__ls.push(o); });});
// run until just before the off ramp
await p.evaluate(()=>{const G=__game; for(let i=0;i<4000;i++){G.meter=100; G.frame(1,false); if(G.clockT/G.DAY>0.4843)break;} });
const rows=[];
for(let k=0;k<10;k++){ const r=await p.evaluate(()=>{const G=__game; G.meter=100; G.frame(1,true); return [+(G.clockT/G.DAY).toFixed(4),+window.__ls[1].intensity.toFixed(2)];}); await new Promise(r=>setTimeout(r,80)); await p.screenshot({path:OUT+`pop_k${k}.png`}); rows.push(r); console.log(r); }
fs.writeFileSync(OUT+'meta.json',JSON.stringify(rows)); await b.close();
