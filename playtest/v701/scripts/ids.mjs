import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('requestfailed',r=>errs.push('FAIL '+r.url())); p.on('response',r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url())});
await p.goto('http://127.0.0.1:8770/?capture&q=high',{timeout:180000}); await p.waitForFunction('window.__game && __game.frame',{timeout:180000});
console.log(await p.evaluate(()=>JSON.stringify({ver:document.body.innerText.match(/v7[^\n]*/)?.[0], levels:__game.LEVELS.map((l,i)=>[i,l.id||l.def?.id,l.def?.name, l.def?.start]), menu:[...document.querySelectorAll('.lvlBtn')].map(e=>e.textContent.slice(0,40))})));
console.log(errs.slice(0,10)); await b.close();
