import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
const R=await p.evaluate(()=>{const G=__game; G.hideCard(); G.meter=100; G.teleport(21000,G.groundAt(21000,210)+0.05,210); G.setTime(0.0); G.frame(10,false);
 const sc=G.world.group.parent; let al=null; sc.traverse(o=>{ if(o.isDirectionalLight&&o.castShadow&&!al&&o.color.g>0.9&&o.color.r<0.8)al=o; });
 // find by sign later: grab all directional shadow lights
 const ls=[]; sc.traverse(o=>{ if(o.isDirectionalLight&&o.castShadow)ls.push(o); });
 const out=[]; let last=null;
 for(let i=0;i<5200;i++){ G.meter=100; G.frame(1,false); const f=G.clockT/G.DAY; const v=ls.map(l=>+l.intensity.toFixed(2)); const k=JSON.stringify(v); if(k!==last&&(last===null||Math.abs(v[1]-JSON.parse(last)[1])>0.3)){ out.push([+f.toFixed(3),v]); last=k; } if(G.state!=='play'){G.enter(G.level);G.hideCard();G.teleport(21000,G.groundAt(21000,210)+0.05,210);} }
 return out;});
console.log(JSON.stringify(R)); fs.writeFileSync('/workspace/lumen-playtest/v721/l1/alflip721.json',JSON.stringify(R)); await b.close();
