// usage: node hedge-sunshade-shots.mjs <port> <outdir> <tiers> <times> <views> [variants=on]
// variants: on (baseline shade), off (hidden), shadowmap (decal hidden, bush instances castShadow) — comparison only
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const [port, out, tiersArg = 'mobile,high', timesArg = '0.13,0.40', viewsArg = 'corridor,close', varArg = 'on'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const VIEWS = { corridor: [1.5, 146, Math.PI, 0.28, 8.2], close: [0.0, 158, Math.PI, 0.2, 4.6], above: [0, 166, Math.PI, 1.2, 19], above2: [0, 157.5, Math.PI, 1.15, 19], top: [0, 160, Math.PI, 1.3, 22], west: [-3.0, 158, Math.PI * 0.75, 0.55, 11], reverse: [0, 176.5, 0, 0.42, 9.5] };
const res = {};
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 300000, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
for (const tier of tiersArg.split(',')) {
  const p = await b.newPage(); await p.setViewport({ width: 1024, height: 576 });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(`http://127.0.0.1:${port}/game/?capture&q=${tier}`, { timeout: 300000 });
  await p.waitForFunction('window.__game&&__game.startGame', { timeout: 180000 });
  await p.evaluate(() => { const G = __game; G.startGame(1); try { G.hideCard() } catch (e) {} });
  await p.waitForFunction("__game.K.lib && __game.K.lib.has('Bush')", { timeout: 120000 });
  await new Promise(r => setTimeout(r, 4000));
  await p.evaluate(() => { __game.frame(30, true); });
  for (const f of timesArg.split(',').map(Number)) for (const v of viewsArg.split(',')) {
    const [x, z, yaw, pitch, dist] = VIEWS[v];
    await p.evaluate(([x, z, yaw, pitch, dist, f, process_hide]) => {
      const G = __game, W = G.world, OX = W.def.origin[0], OZ = W.def.origin[1];
      G.setTime(f); G.teleport(OX + x, W.terrain.groundAt(OX + x, OZ + z), OZ + z); G.yaw = yaw; G.pitch = pitch; G.dist = dist;
      if (process_hide || 1) W.group.traverse(o => { if (o.name === 'Clouds_Art_Cloud_Puff') { Object.defineProperty(o, 'castShadow', { get: () => false, set: () => {}, configurable: true }); Object.defineProperty(o, 'visible', { get: () => false, set: () => {}, configurable: true }); } });
      for (let i = 0; i < 48; i += 4) { G.meter = 100; G.setTime(f); G.frame(4, false); }
    }, [x, z, yaw, pitch, dist, f, v === 'above']);
    for (const variant of varArg.split(',')) {
      const r = await p.evaluate(([variant, f]) => {
        const G = __game, W = G.world, ss = W.fingers.sunShade;
        if (ss.mesh) ss.mesh.visible = variant === 'on' || variant === 'red'; if (variant === 'red') { ss.mesh.material.uniforms.uCol = { value: new G.K.THREE.Color(1, 0, 0) }; ss.mesh.material.uniforms.uA = { value: 0.85 }; }
        W.group.traverse(o => { if (/^Art_Bush.*_scatter/.test(o.name)) { o.castShadow = variant === 'shadowmap';
          if (o.castShadow && !o.__sd) { const T = G.K.THREE; o.__sd = 1; o.customDepthMaterial = new T.MeshDepthMaterial({ map: o.material.map, alphaTest: o.material.alphaTest || 0.5, depthPacking: T.RGBADepthPacking }); } } });
        G.setTime(f); G.meter = 100; G.frame(1, true);
        const i = G.info(); return { calls: i.calls, tris: i.tris, sun: G.K.sunDir.toArray().map(q => +q.toFixed(3)), key: ss.state && ss.state.key };
      }, [variant, f]);
      const name = `${v}-${tier}-f${f.toFixed(2)}${variant === 'on' ? '' : '-' + variant}`;
      if (process.env.DUMP_MASK) { const d = await p.evaluate(() => __game.world.fingers.sunShade.mesh.material.uniforms.uMask.value.image.toDataURL('image/png')); fs.writeFileSync(`${out}/${name}-mask.png`, Buffer.from(d.split(',')[1], 'base64')); }
      await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90 });
      res[name] = r; console.log(name, JSON.stringify(r));
    }
  }
  res[`errs-${tier}`] = errs.slice(0, 5);
  await p.close();
}
fs.writeFileSync(`${out}/perf.json`, JSON.stringify(res, null, 1));
await b.close();
