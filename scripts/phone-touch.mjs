// Phone/touch regression (Sentinel v8.0.0-34f7024 #2-#4): on emulated touch phones (390x844 portrait and
// 844x390 landscape) there is no Dash button (Dash was removed; Sprint is the only burst move), holding Sprint
// sprints, the action buttons do not overlap; visible copy carries no keyboard/mouse wording; and in landscape the tutorial objective box
// does not overlap the "Graphics" label; the build stamp and Graphics label clear the sundial event line and
// the Restart/Gfx/Menu row. Exit 1 on any failure.
// Usage: node scripts/phone-touch.mjs [--json=out.json] [--shots=dir]
import fs from 'node:fs';
import path from 'node:path';
import { startServer, launch } from './lib-browser.mjs';

const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
const jsonArg = arg('json'), shots = arg('shots');
const KEYBOARD = /\bW ?A ?S ?D\b|\bMouse\b|Right-Click|\bEsc\b|H: tip|\(C\)|\bC dash\b|`[CEFH]`|\bSpace\b|\bShift\b|\bDash\b/;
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
    await page.waitForFunction(() => { const e = document.getElementById('tJump'); return e && e.getBoundingClientRect().width > 0; }, { timeout: 30000 }).catch(() => {});
    const lay = await page.evaluate(() => {
      const box = (id) => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); const b = e.getBoundingClientRect();
        return cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('hidden') || b.width === 0 ? null : { x: b.left, y: b.top, r: b.right, b: b.bottom }; };
      const ids = ['tJump', 'tSprint', 'tUse', 'tRest', 'stick', 'tMenu', 'tQual', 'tRestart', 'qual', 'tutObj', 'ver', 'dist', 'evLine', 'clock', 'hudMore', 'sunDial', 'meterWrap'];
      const o = {}; for (const id of ids) o[id] = box(id); return o;
    });
    r.layout = lay;
    const hit = (a, b) => a && b && a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1;
    r.dashButton = await page.evaluate(() => !!document.getElementById('tDash'));
    if (r.dashButton) r.fails.push('#tDash still exists (Dash was removed)');
    const acts = ['tJump', 'tSprint', 'tUse', 'tRest', 'stick', 'tMenu'];
    for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) if (hit(lay[acts[i]], lay[acts[j]])) r.fails.push(`${acts[i]} overlaps ${acts[j]}`);
    for (const o of ['tJump', 'tSprint', 'tUse', 'tRest']) if (!lay[o]) r.fails.push(`${o} not visible`);
    if (hit(lay.tutObj, lay.qual)) r.fails.push('tutObj overlaps Graphics label (#qual)');
    if (hit(lay.tutObj, lay.ver)) r.fails.push('tutObj overlaps #ver');
    for (const o of ['tMenu', 'hudMore', 'sunDial', 'evLine', 'meterWrap']) if (hit(lay.tutObj, lay[o])) r.fails.push(`tutObj overlaps ${o}`);
    // build stamp (#ver) and Graphics label must stay clear of the sundial event line and the top button row
    for (const o of ['evLine', 'clock', 'qual', 'tRestart', 'tQual', 'tMenu']) if (hit(lay.ver, lay[o])) r.fails.push(`#ver overlaps ${o}`);
    for (const o of ['evLine', 'tRestart', 'tQual', 'tMenu']) if (hit(lay.qual, lay[o])) r.fails.push(`#qual overlaps ${o}`);
    // Phone pass item 1: the stamp, Graphics label, distance, music, Restart and Gfx collapse into the "⋯" tray;
    // the stamp must stay one tap away for QA, and the always-on HUD must stay small
    r.hudCoverage = await page.evaluate(() => {
      const ids = ['meterWrap', 'status', 'sunDial', 'evLine', 'tutObj', 'goalCallout', 'hudBottom', 'dist', 'qual', 'ver', 'music', 'tMenu', 'tQual', 'tRestart', 'hudMore', 'stick', 'tJump', 'tSprint', 'tUse', 'tRest'];
      let a = 0;
      for (const id of ids) { const e = document.getElementById(id); if (!e) continue; const cs = getComputedStyle(e); const b = e.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('hidden') || !b.width || !e.offsetParent && cs.position !== 'fixed') continue; a += b.width * b.height; }
      return +(100 * a / (innerWidth * innerHeight)).toFixed(1);
    });
    if (lay.ver) r.fails.push('#ver should sit in the collapsed tray, not on the play screen');
    const more = await page.evaluate(() => { const b = document.getElementById('hudMore')?.getBoundingClientRect(); return b && b.width ? { x: b.left + b.width / 2, y: b.top + b.height / 2 } : null; });
    if (!more) r.fails.push('no "⋯" tray button (#hudMore)');
    else {
      await page.touchscreen.tap(more.x, more.y);
      await new Promise((s) => setTimeout(s, 250));
      r.tray = await page.evaluate(() => {
        const box = (id) => { const e = document.getElementById(id); if (!e) return null; const cs = getComputedStyle(e); const b = e.getBoundingClientRect();
          return cs.display === 'none' || cs.visibility === 'hidden' || b.width === 0 ? null : { x: b.left, y: b.top, r: b.right, b: b.bottom, text: (e.textContent || '').slice(0, 80) }; };
        return { ver: box('ver'), qual: box('qual'), tRestart: box('tRestart'), tQual: box('tQual') };
      });
      if (!r.tray.ver || !/v\d+\.\d+\.\d+(-[\w.]+)? · \w+/.test(r.tray.ver.text)) r.fails.push(`tray does not show the build stamp (${JSON.stringify(r.tray.ver)})`);
      else if (r.tray.ver.r > v.width || r.tray.ver.b > v.height) r.fails.push('tray stamp off-screen');
      if (!r.tray.tRestart || !r.tray.tQual) r.fails.push('tray lacks Restart / Gfx');
      await page.touchscreen.tap(more.x, more.y);
      await new Promise((s) => setTimeout(s, 150));
    }
    if (r.hudCoverage > 20) r.fails.push(`HUD covers ${r.hudCoverage}% of the screen (cap 20%; a59ff0b was ~31-33% plus an ~18% tutorial box)`);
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
        const o = {}; for (const id of ['tutObj', 'goalCallout', 'trigPrompt', 'ver', 'qual', 'tRestart', 'tQual', 'tMenu', 'hudBottom', 'tJump', 'tSprint', 'tUse', 'tRest', 'stick']) o[id] = box(id);
        o.objText = document.getElementById('tutObj')?.innerText || ''; return o;
      });
      r.portraitObj = pl.tutObj;
      if (!pl.tutObj) r.fails.push(`portrait objective (#tutObj) not visible${pl.trigPrompt ? ' (tutorial toast still open)' : ''}`);
      else {
        if (pl.tutObj.b > v.height * 0.6) r.fails.push('portrait objective sits in the control area');
        for (const o of ['goalCallout', 'trigPrompt', 'ver', 'qual', 'tRestart', 'tQual', 'tMenu', 'hudBottom', 'tJump', 'tSprint', 'tUse', 'tRest', 'stick']) if (hit(pl.tutObj, pl[o])) r.fails.push(`portrait objective overlaps ${o}`);
      }
    }
    // hold Sprint -> Foto sprints (Sprint replaced the removed Luminous Dash)
    if (lay.tSprint) {
      await page.evaluate(() => { const G = window.__game; G.meter = 100; G.yaw = Math.PI; });
      const sx = (lay.tSprint.x + lay.tSprint.r) / 2, sy = (lay.tSprint.y + lay.tSprint.b) / 2;
      const cdp = await page.target().createCDPSession();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 7 }] });
      r.sprinted = await page.evaluate(() => { const G = window.__game; let d = !!G.sprinting; for (let i = 0; i < 6 && !d; i++) { G.step(1 / 30, 1); d = !!G.sprinting; } return d; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      if (!r.sprinted) r.fails.push('holding tSprint did not sprint');
    }
    // tutorial tip + objective copy must be touch wording
    await page.evaluate(() => { window.__game.showTutorialTip?.(); });
    await new Promise((s) => setTimeout(s, 400));
    const playText = await page.evaluate(() => document.body.innerText);
    r.tipText = await page.evaluate(() => (document.getElementById('tutHint')?.innerText || document.getElementById('tutSub')?.innerText || '').slice(0, 300));
    r.noModal = await page.evaluate(() => !document.getElementById('trigPrompt'));
    if (!r.noModal) r.fails.push('modal tutorial box (#trigPrompt) still exists');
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
        const t = G.mechanics.prompt ? G.mechanics.prompt.id : '';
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
    console.log(`[phone] ${v.id}: ${r.pass ? 'PASS' : 'FAIL'} hud=${r.hudCoverage}% sprint=${r.sprinted} tip="${r.tipText.replace(/\s+/g, ' ').slice(0, 90)}" obj="${r.objText.replace(/\s+/g, ' ')}"`);
    for (const f of r.fails) console.log('   FAIL', f);
    await page.close();
  }
} finally {
  await browser.close();
  srv.close();
}
if (jsonArg) fs.writeFileSync(jsonArg, JSON.stringify(results, null, 2));
const pass = results.length === VIEWS.length && results.every((r) => r.pass);
console.log(`PHONE_SUMMARY ${JSON.stringify({ pass, views: results.map((r) => ({ view: r.view, pass: r.pass, hudCoverage: r.hudCoverage, fails: r.fails })) })}`);
process.exit(pass ? 0 : 1);
