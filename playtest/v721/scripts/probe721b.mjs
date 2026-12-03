import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light&q=high',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
await p.evaluate(()=>{__game.hideCard(); __game.frame(30,true);});
console.log(JSON.stringify(await p.evaluate(()=>{const c=__game.v7.counterSun; return {cs:c&&Object.keys(c), keys:Object.keys(__game.v7), sky:(()=>{try{return __game.sky()}catch(e){return String(e)}})()}})).slice(0,1500));
const r=await p.evaluate(()=>{const out=[]; for(const f of [0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,0.95]){ const o=__game.v7.orbitAt(f*160); out.push([f,JSON.stringify(o).slice(0,420)]);} return [out,JSON.stringify(__game.v7.orbit).slice(0,700)];}).catch(e=>String(e));
console.log(JSON.stringify(r));
await b.close();
