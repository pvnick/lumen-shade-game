// Phone/touch regression (Sentinel v8.0.0-34f7024 #2-#4): on emulated touch phones (390x844 portrait and
// 844x390 landscape) the Dash button exists, is visible, does not overlap other touch controls and triggers a
// Luminous Dash; visible copy carries no keyboard/mouse wording; and in landscape the tutorial objective box
// does not overlap the "Graphics" label; the build stamp and Graphics label clear the sundial event line and
// the Restart/Gfx/Menu row. Exit 1 on any failure.
// Usage: node scripts/phone-touch.mjs [--json=out.json] [--shots=dir]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch } from './lib-browser.mjs';

const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
const jsonArg = arg('json'), shots = arg('shots');
const KEYBOARD = /\bW ?A ?S ?D\b|\bMouse\b|Right-Click|\bEsc\b|H: tip|\(C\)|\bC dash\b|`[CEFH]`|\bSpace\b/;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const VIEWS = [
  { id: 'portrait-390x844', width: 390, height: 844 },
  { id: 'landscape-844x390', width: 844, height: 390 },
];

const { srv, url } = await startServer();
const browser = await launch('phone');
const results = [];
try {
  for (const v of VIEWS) {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.setUserAgent(UA);
    await page.setViewport({ width: v.width, height: v.height, deviceScaleFactor: 1, isMobile: true, hasTouch: true, isLandscape: v.width > v.height });
    await page.goto(url + '?capture&fast&q=low&level=1', { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.__game && window.__game.step && window.__game.LEVELS', { timeout: 120000 });
    const r = { view: v.id, fails: [] };
    const titleText = await page.evaluate(() => document.body.innerText);
    r.touchClass = await page.evaluate(() => document.documentElement.classList.contains('touch'));
    if (!r.touchClass) r.fails.push('html.touch not set');
    if (KEYBOARD.test(titleText)) r.fails.push('title keyboard copy: ' + titleText.match(KEYBOARD)[0]);
    // real phone path: tap Play on the title screen, then dismiss the level card if it shows
    const pb = await page.evaluate(() => { const b = document.getElementById('playBtn')?.getBoundingClientRect(); return b && b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; });
    if (pb) await page.touchscreen.tap(pb.x, pb.y); else r.fails.push('no Play button');
    await page.waitForFunction(() => window.__game.state === 'play', { timeout: 60000 }).catch(() => r.fails.push('tap Play did not start'));
    await page.evaluate(() => { const G = window.__game; if (G.cardVisible) G.hideCard?.(); for (let i = 0; i < 20; i++) G.step(1 / 30, 1); });
    await page.waitForFunction(() => { const e = document.getElementById('tDash'); return e && e.getBoundingClientRect().width > 0; }, { timeout: 30000 }).catch(() => {});
    const lay = await page.evaluate(() => {
      const box = (id) => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); const b = e.getBoundingClientRect();
        return cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('hidden') || b.width === 0 ? null : { x: b.left, y: b.top, r: b.right, b: b.bottom }; };
      const ids = ['tDash', 'tJump', 'tSprint', 'tUse', 'tRest', 'stick', 'tMenu', 'tQual', 'tRestart', 'qual', 'tutObj', 'ver', 'dist', 'evLine', 'clock'];
      const o = {}; for (const id of ids) o[id] = box(id); return o;
    });
    r.layout = lay;
    const hit = (a, b) => a && b && a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
    if (!lay.tDash) r.fails.push('tDash not visible');
    for (const o of ['tJump', 'tSprint', 'tUse', 'tRest', 'stick', 'tMenu']) if (hit(lay.tDash, lay[o])) r.fails.push(`tDash overlaps ${o}`);
    if (hit(lay.tutObj, lay.qual)) r.fails.push('tutObj overlaps Graphics label (#qual)');
    if (hit(lay.tutObj, lay.ver)) r.fails.push('tutObj overlaps #ver');
    // build stamp (#ver) and Graphics label must stay clear of the sundial event line and the top button row
    for (const o of ['evLine', 'clock', 'qual', 'tRestart', 'tQual', 'tMenu']) if (hit(lay.ver, lay[o])) r.fails.push(`#ver overlaps ${o}`);
    for (const o of ['evLine', 'tRestart', 'tQual', 'tMenu']) if (hit(lay.qual, lay[o])) r.fails.push(`#qual overlaps ${o}`);
    if (!lay.ver) r.fails.push('#ver (build stamp) not visible');
    // portrait: with the tutorial toast closed, the objective shows and clears the goal pill, HUD labels and controls
    if (v.height > v.width) {
      const dm = await page.evaluate(() => { const b = document.getElementById('trigPromptDismiss'); const p = document.getElementById('trigPrompt');
        if (!p || p.classList.contains('hidden') || !b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      if (dm) await page.touchscreen.tap(dm.x, dm.y);
      await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__game.step(1 / 30, 1); });
      await new Promise((s) => setTimeout(s, 350));
      const pl = await page.evaluate(() => {
        const box = (id) => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); const b = e.getBoundingClientRect();
          return cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('hidden') || b.width === 0 ? null : { x: b.left, y: b.top, r: b.right, b: b.bottom }; };
        const o = {}; for (const id of ['tutObj', 'goalCallout', 'trigPrompt', 'ver', 'qual', 'tRestart', 'tQual', 'tMenu', 'hudBottom', 'tDash', 'tJump', 'tSprint', 'tUse', 'tRest', 'stick']) o[id] = box(id);
        o.objText = document.getElementById('tutObj')?.innerText || ''; return o;
      });
      r.portraitObj = pl.tutObj;
      if (!pl.tutObj) r.fails.push(`portrait objective (#tutObj) not visible${pl.trigPrompt ? ' (tutorial toast still open)' : ''}`);
      else {
        if (pl.tutObj.b > v.height * 0.6) r.fails.push('portrait objective sits in the control area');
        for (const o of ['goalCallout', 'trigPrompt', 'ver', 'qual', 'tRestart', 'tQual', 'tMenu', 'hudBottom', 'tDash', 'tJump', 'tSprint', 'tUse', 'tRest', 'stick']) if (hit(pl.tutObj, pl[o])) r.fails.push(`portrait objective overlaps ${o}`);
      }
    }
    // tap Dash -> a Luminous Dash starts on the next sim steps
    if (lay.tDash) {
      await page.evaluate(() => { const G = window.__game; G.meter = 100; G.yaw = Math.PI; });
      await page.touchscreen.tap((lay.tDash.x + lay.tDash.r) / 2, (lay.tDash.y + lay.tDash.b) / 2);
      r.dashed = await page.evaluate(() => { const G = window.__game; let d = !!G.dashing; for (let i = 0; i < 6 && !d; i++) { G.step(1 / 30, 1); d = !!G.dashing; } return d; });
      if (!r.dashed) r.fails.push('tapping tDash did not dash');
    }
    // tutorial tip + objective copy must be touch wording
    await page.evaluate(() => { window.__game.showTutorialTip?.(); });
    await new Promise((s) => setTimeout(s, 400));
    const playText = await page.evaluate(() => document.body.innerText);
    r.tipText = await page.evaluate(() => (document.getElementById('trigPrompt')?.innerText || '').slice(0, 300));
    r.objText = await page.evaluate(() => (document.getElementById('tutObj')?.innerText || '').slice(0, 200));
    const m = playText.match(KEYBOARD);
    if (m) r.fails.push('in-game keyboard copy: ' + m[0]);
    // walk the valley so every zone-triggered tutorial prompt / hint fires, and check each one's copy
    r.sweep = await page.evaluate((src) => {
      const re = new RegExp(src);
      const G = window.__game, W = G.world, [OX, OZ] = W.def.origin, bad = [];
      let seen = 0, last = '';
      for (let z = 2; z <= 262; z += 4) {
        const x = OX, wz = OZ + z;
        G.teleport(x, G.groundAt(x, wz) + 0.05, wz);
        for (let i = 0; i < 4; i++) { G.meter = 100; G.step(1 / 30, 1); }
        const t = document.getElementById('trigPrompt')?.innerText || '';
        if (t && t !== last) { seen++; last = t; }
        const mm = document.body.innerText.match(re);
        if (mm) bad.push(`z=${z}: ${mm[0]} in "${(mm.input || '').slice(Math.max(0, mm.index - 40), mm.index + 40).replace(/\s+/g, ' ')}"`);
      }
      return { prompts: seen, bad: bad.slice(0, 6) };
    }, KEYBOARD.source);
    for (const b of r.sweep.bad) r.fails.push('sweep keyboard copy ' + b);
    if (r.sweep.prompts < 3) r.fails.push(`sweep saw only ${r.sweep.prompts} prompts`);
    if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `phone-${v.id}.png`) }); }
    r.errors = errs;
    if (errs.length) r.fails.push(`${errs.length} page errors`);
    r.pass = r.fails.length === 0;
    results.push(r);
    console.log(`[phone] ${v.id}: ${r.pass ? 'PASS' : 'FAIL'} dash=${r.dashed} tip="${r.tipText.replace(/\s+/g, ' ').slice(0, 90)}" obj="${r.objText.replace(/\s+/g, ' ')}"`);
    for (const f of r.fails) console.log('   FAIL', f);
    await page.close();
  }
} finally {
  await browser.close();
  srv.close();
}
if (jsonArg) fs.writeFileSync(jsonArg, JSON.stringify(results, null, 2));
const pass = results.length === VIEWS.length && results.every((r) => r.pass);
console.log(`PHONE_SUMMARY ${JSON.stringify({ pass, views: results.map((r) => ({ view: r.view, pass: r.pass, fails: r.fails })) })}`);
process.exit(pass ? 0 : 1);
