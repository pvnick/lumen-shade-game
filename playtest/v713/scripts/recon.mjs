import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 720 }); const cons=[], reqs=[];
p.on('console', m => cons.push(m.type()+': '+m.text().slice(0,200))); p.on('pageerror', e=>cons.push('PAGEERROR '+e.message)); p.on('response', r=>{ if(r.status()>=400) reqs.push(r.status()+' '+r.url()); });
await p.goto(BASE + (process.env.Q||''), { waitUntil: 'domcontentloaded', timeout: 120000 });
const t0 = Date.now(); const snaps=[];
for (let i=0;i<6;i++){ snaps.push(await p.evaluate(()=>({ t: performance.now()|0, game: !!window.__game, ver: ['ver','verStart','verLevels','verDone'].map(id=>document.getElementById(id)?.textContent), art: document.getElementById('artLoadNote')?.textContent||null, startHidden: document.getElementById('start')?.classList.contains('hidden'), canvasOpacity: document.querySelector('canvas') ? getComputedStyle(document.querySelector('canvas')).visibility+'/'+getComputedStyle(document.querySelector('canvas')).opacity : null, ac: (window.__acCount||0) }))); await new Promise(r=>setTimeout(r,2500)); }
console.log(JSON.stringify(snaps));
await p.screenshot({ path: '/workspace/lumen-playtest/v701/shots/recon_title.png' });
console.log(JSON.stringify(await p.evaluate(()=>({ keys: window.__game ? Object.keys(window.__game).slice(0,200) : null, levels: window.__game?.LEVELS?.map((l,i)=>[i,l.id||l.def?.id]) }))));
console.log('consoleWarnErr', cons.filter(c=>/warn|error|PAGEERROR/i.test(c)).slice(0,10)); console.log('bad', reqs.slice(0,10));
await b.close();
