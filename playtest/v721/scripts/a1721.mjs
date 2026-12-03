import puppeteer from 'puppeteer-core'; import fs from 'fs';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const out={};
for(const [nm,q] of [['plain','?v=82606ad'],['deeplink','?v=82606ad&level=v7-first-light'],['deeplink_autoplay_fast','?v=82606ad&fast&autoplay&level=v7-first-light']]){
 const p=await b.newPage(); const L=[]; p.on('request',r=>{ if(/\.glb/.test(r.url())) L.push(r.url().split('/').pop()+'|'+r.resourceType()); }); const R=[]; p.on('response',r=>{ if(/\.glb/.test(r.url())) R.push([r.status(),r.fromCache()]); });
 await p.goto('https://lumen-shade-game.pvnick.workers.dev/'+q,{waitUntil:'load',timeout:180000}); await new Promise(r=>setTimeout(r,15000));
 const c={}; L.forEach(x=>c[x]=(c[x]||0)+1); out[nm]={total:L.length,counts:c,resp:R.length}; console.log(nm,L.length,JSON.stringify(c)); await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/v721/logs/a1_721.json',JSON.stringify(out,null,1)); await b.close();
