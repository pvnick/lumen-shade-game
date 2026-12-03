import puppeteer from 'puppeteer-core';
import fs from 'fs';
const BASE='https://lumen-shade-game.pvnick.workers.dev/?v=13e1a08';
const OUT='/workspace/lumen-playtest/v723/shots/';
fs.mkdirSync(OUT,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const out={};
async function shot(p,name){ await p.screenshot({path:OUT+name+'.png'}); }
async function stamps(p){
  return p.evaluate(()=>{
    const t=(id)=>document.getElementById(id)?.textContent||'';
    const all=[...document.querySelectorAll('*')].map(e=>e.textContent||'').filter(s=>/v7\.2/.test(s)).map(s=>s.trim().slice(0,80));
    const uniq=[...new Set(all)].slice(0,20);
    return {
      title: document.title,
      stampEls: {
        ver: t('ver')||t('version')||t('stamp'),
        hud: document.querySelector('#hudVer,#stamp,.stamp,.ver')?.textContent||null,
      },
      uniq,
      ac: (window.__alog&&window.__alog.acCreates&&window.__alog.acCreates.length)|| (typeof AudioContext!=='undefined'?0:null),
      state: window.__game&&__game.state,
      level: window.__game&&__game.level,
    };
  });
}
// desktop title
{
 const p=await b.newPage(); await p.setViewport({width:1280,height:720});
 await p.goto(BASE,{waitUntil:'load',timeout:180000});
 await p.waitForFunction('window.__game',{timeout:180000});
 await new Promise(r=>setTimeout(r,800));
 out.title_desk=await stamps(p); await shot(p,'title_idle');
 // levels menu
 try{ await p.click('#levelsBtn, #levels, button.levels'); }catch(e){ await p.evaluate(()=>{const b=[...document.querySelectorAll('button,a')].find(x=>/levels/i.test(x.textContent)); b&&b.click();}); }
 await new Promise(r=>setTimeout(r,400));
 out.levels_desk=await stamps(p); await shot(p,'title_levels');
 // enter L1
 await p.keyboard.press('Escape');
 await p.click('#playBtn').catch(()=>{});
 await new Promise(r=>setTimeout(r,1200));
 await p.evaluate(()=>{try{__game.hideCard();}catch(e){}});
 out.play_desk=await stamps(p); await shot(p,'hud_desktop');
 await p.close();
}
// pixel 7 portrait
{
 const p=await b.newPage(); await p.setViewport({width:412,height:915,isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await p.setUserAgent('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36');
 await p.goto(BASE,{waitUntil:'load',timeout:180000});
 await p.waitForFunction('window.__game',{timeout:180000});
 await new Promise(r=>setTimeout(r,800));
 out.title_p7=await stamps(p); await shot(p,'title_pixel7p');
 await p.evaluate(()=>{const b=document.getElementById('playBtn'); if(b){const r=b.getBoundingClientRect(); b.dispatchEvent(new Event('click',{bubbles:true}));}});
 await new Promise(r=>setTimeout(r,1500));
 await p.evaluate(()=>{try{__game.hideCard();}catch(e){}});
 out.play_p7=await stamps(p); await shot(p,'hud_pixel7p');
 await p.close();
}
fs.writeFileSync('/workspace/lumen-playtest/v723/l1/stamp723.json',JSON.stringify(out,null,2));
console.log(JSON.stringify(out,null,2));
await b.close();
