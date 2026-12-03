import puppeteer from 'puppeteer-core';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',protocolTimeout:0,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:640,height:360});
await p.goto('https://lumen-shade-game.pvnick.workers.dev/?v=82606ad&capture&autoplay&level=v7-first-light',{waitUntil:'load',timeout:180000}); await p.waitForFunction('window.__game&&__game.frame');
const r=await p.evaluate(()=>{const G=__game; G.hideCard(); const out=[]; const root=G.world.group; const L=[];
 root.traverse(o=>{ if(!o.isMesh)return; const g=o.geometry; const at=Object.keys(g.attributes).join(','); if(g.attributes.aWin){ const pos=g.attributes.position; let mnz=1e9,mxz=-1e9,mnx=1e9,mxx=-1e9; for(let i=0;i<pos.count;i++){const z=pos.getZ(i); const x=pos.getX(i); if(z<mnz)mnz=z; if(z>mxz)mxz=z; if(x<mnx)mnx=x; if(x>mxx)mxx=x;} const W={}; const aw=g.attributes.aWin; for(let i=0;i<pos.count;i++){const k=aw.getX(i).toFixed(3)+'-'+aw.getY(i).toFixed(3)+' z'+Math.round(pos.getZ(i)/10)*10; W[k]=(W[k]||0)+1;} L.push([W,o.name,o.parent&&o.parent.name,at,pos.count,[mnx,mxx,mnz,mxz].map(v=>+v.toFixed(1)),o.material.type,Object.keys(o.material.uniforms||{}).join(',')]);}});
 return L;});
console.log(JSON.stringify(r)); await b.close();
