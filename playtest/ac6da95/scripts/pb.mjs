import { open } from '/workspace/lumen-playtest/scripts/lib.mjs';
const { b, p } = await open('?q=low', { w: 640, h: 360 });
await p.waitForSelector('#playBtn', { visible: true, timeout: 120000 }); await new Promise(r => setTimeout(r, 1500));
console.log(await p.evaluate(() => { const e = document.getElementById('playBtn'), r = e.getBoundingClientRect(); const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { r: [r.x, r.y, r.width, r.height], vh: innerHeight, at: at && (at.id || at.tagName), panelH: document.querySelector('#start .panel').getBoundingClientRect().height }; }));
await p.screenshot({ path: '/workspace/lumen-playtest/ac6da95/shots/title_640x360.png' }); await b.close();
