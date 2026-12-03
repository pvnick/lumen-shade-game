// natural load (no test flags): stamp the player sees on title, levels, HUD
import puppeteer from 'puppeteer-core'; import fs from 'fs';
import {DEVS} from './r8lib.mjs';
const UA={p7:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', i14:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'};
const OUT='/workspace/lumen-playtest/preview56a7053/shots/';
const R={};
for(const DEV of Object.keys(DEVS)){
  const D=DEVS[DEV];
  const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const p=await b.newPage(); if(D.ua) await p.setUserAgent(UA[D.ua]); await p.setViewport({width:D.w,height:D.h,isMobile:!!D.m,hasTouch:!!D.m,deviceScaleFactor:1});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  const txt=id=>p.evaluate(id=>{const e=document.getElementById(id); if(!e) return null; const r=e.getBoundingClientRect(); return {t:e.textContent.trim(),vis:r.width>0&&getComputedStyle(e).visibility!=='hidden'};},id);
  await p.goto('https://lumen-shade-game-preview.pvnick.workers.dev/',{waitUntil:'load',timeout:180000});
  await new Promise(r=>setTimeout(r,2500));
  const r={title:await txt('verStart')}; await p.screenshot({path:OUT+`stamp_title_${DEV}.png`});
  await p.evaluate(()=>document.getElementById('playBtn')&&document.getElementById('playBtn').click());
  await new Promise(r=>setTimeout(r,4000));
  r.hud=await txt('ver'); r.state=await p.evaluate(()=>window.__game?__game.state:'(no __game)');
  await p.screenshot({path:OUT+`stamp_hud_${DEV}.png`}); r.errs=errs; R[DEV]=r; console.log(DEV,JSON.stringify(r)); await b.close();
}
fs.writeFileSync('/workspace/lumen-playtest/preview56a7053/logs/stamp.json',JSON.stringify(R,null,1));
