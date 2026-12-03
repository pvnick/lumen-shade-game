import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const out={};
for(const [nm,q,click] of [['plain+clickPlay','?v=82606ad',true],['deeplink+clickPlay','?v=82606ad&level=v7-first-light',true]]){
 const p=await b.newPage(); const L=[]; p.on('request',r=>{ if(/\.glb/.test(r.url())) L.push(r.url().split('/').pop()); });
 await p.goto('https://lumen-shade-game.pvnick.workers.dev/'+q,{waitUntil:'load',timeout:180000}); await new Promise(r=>setTimeout(r,6000));
 const n0=L.length; await p.keyboard.press('Enter'); await new Promise(r=>setTimeout(r,12000));
 const c={}; L.forEach(x=>c[x]=(c[x]||0)+1); out[nm]={beforePlay:n0,total:L.length,dupes:Object.entries(c).filter(e=>e[1]>1).map(e=>e[0]),state:await p.evaluate(()=>window.__game&&__game.state)}; console.log(nm,JSON.stringify(out[nm])); await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/v721/logs/a1b_721.json',JSON.stringify(out,null,1)); await b.close();
