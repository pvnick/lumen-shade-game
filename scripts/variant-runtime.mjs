// Variant runtime check (Sentinel v8.0.0-fb3b7da): loads Level 1 with each `?variant=` slot and asserts the
// running world uses that variant's overrides (day / night / startF / rules differ from default exactly where
// the spec overrides them), the Feel Tuner's read-only values line shows them, and the on-screen stamp names
// the variant. Exit 1 on any failure.
// Usage: node scripts/variant-runtime.mjs [--json=out.json]
import fs from 'node:fs';
import { startServer, launch } from './lib-browser.mjs';

const arg = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
const jsonArg = arg('json');
const exposed = JSON.parse(fs.readFileSync(new URL('../levels/level1_variants/exposed.json', import.meta.url), 'utf8'));
const slots = ['default', ...['a', 'b', 'c'].filter((s) => exposed.slots && exposed.slots[s])];

const { srv, url } = await startServer();
const browser = await launch('variants');
const rows = {};
const fails = [];
try {
  for (const slot of slots) {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(url + `?autoplay&capture&fast&q=low&level=1&tune=1${slot === 'default' ? '' : '&variant=' + slot}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction('window.__game && window.__game.step && window.__game.state === "play" && window.__game.variantRuntime', { timeout: 120000 });
    await page.evaluate(() => { for (let i = 0; i < 6; i++) window.__game.step(1 / 30, 1); });
    await page.waitForFunction(() => (document.getElementById('ftVarVals')?.textContent || '').includes('Day'), { timeout: 15000 }).catch(() => {});
    const r = await page.evaluate(() => ({
      rt: window.__game.variantRuntime(),
      tuner: document.getElementById('ftVarVals')?.textContent || '',
      stamp: document.getElementById('ver')?.textContent || '',
    }));
    r.errors = errs.length;
    rows[slot] = r;
    if (errs.length) fails.push(`${slot}: ${errs.length} page errors`);
    if (r.rt.slot !== slot) fails.push(`${slot}: runtime slot is ${r.rt.slot}`);
    if (!r.rt.live) fails.push(`${slot}: level not running`);
    if (!r.tuner.includes(`Day ${Math.round(r.rt.day)} s`)) fails.push(`${slot}: tuner does not show live day (${r.tuner})`);
    if (slot === 'default' ? /· var /.test(r.stamp) : !r.stamp.includes(`· var ${slot.toUpperCase()}`)) fails.push(`${slot}: stamp "${r.stamp}"`);
    if (slot === 'default') {
      // Phone pass item 4: ?tune=1 is two named-preset dropdowns + Submit, no sliders
      const t = await page.evaluate(() => {
        const root = document.getElementById('feelTuner');
        const opts = (id) => [...(document.getElementById(id)?.querySelectorAll('option') || [])].map((o) => o.textContent);
        const look = document.getElementById('ftLook'), tut = document.getElementById('ftTutorial');
        const res = { open: !!root && !root.classList.contains('hidden'), sliders: root ? root.querySelectorAll('input[type=range]').length : -1, look: opts('ftLook'), tutorial: opts('ftTutorial'), submit: !!document.getElementById('ftSubmit') };
        if (look && tut) {
          // Golden Dew is the default look: the dropdown must open on it
          res.defaultLook = look.options[look.selectedIndex]?.textContent || '';
          // Submit flow: pick a non-default look (Canon Dawn) + tutorial b, then restore Golden Dew
          look.value = String([...look.options].findIndex((o) => /Canon Dawn/.test(o.textContent)));
          tut.value = 'b';
          document.getElementById('ftSubmit').click();
          res.appliedStyle = window.__game.tutorialStyle;
          res.appliedLook = window.__feelTuner.snapshot().tuned.atmoPreset;
          look.value = String([...look.options].findIndex((o) => /Golden Dew/.test(o.textContent)));
          document.getElementById('ftSubmit').click();
          res.restoredLook = window.__feelTuner.snapshot().tuned.atmoPreset ?? 'default';
          window.__game.setTutorialStyle('a');
          try { localStorage.removeItem('lumenTutorialStyle'); } catch {}
        }
        return res;
      });
      r.tunerUi = t;
      if (!t.open) fails.push('tuner: ?tune=1 did not open the panel');
      if (t.sliders !== 0) fails.push(`tuner: ${t.sliders} sliders in the default panel (want 0)`);
      for (const n of ['Soft Peach Dawn', 'Misty Lavender', 'Golden Dew']) if (!t.look.some((o) => o.includes(n))) fails.push(`tuner: Look dropdown lacks ${n}`);
      if (!t.look.some((o) => o.includes('Canon Dawn'))) fails.push('tuner: Look dropdown lacks Canon Dawn');
      if (!/Golden Dew \(current default\)/.test(t.defaultLook || '')) fails.push(`tuner: Look dropdown does not open on Golden Dew (${t.defaultLook})`);
      if (t.tutorial.length !== 3) fails.push(`tuner: Tutorial dropdown has ${t.tutorial.length} options`);
      if (!t.submit || t.appliedStyle !== 'b' || t.appliedLook !== 0 || t.restoredLook !== 'default') fails.push(`tuner: Submit did not apply (style=${t.appliedStyle}, look=${t.appliedLook}, restored=${t.restoredLook})`);
      const dev = await browser.newPage();
      await dev.setViewport({ width: 1280, height: 720 });
      await dev.goto(url + '?autoplay&capture&fast&q=low&level=1&tune=dev', { waitUntil: 'load', timeout: 120000 });
      await dev.waitForFunction('document.getElementById("ftLook")', { timeout: 120000 });
      r.devSliders = await dev.evaluate(() => document.getElementById('feelTuner').querySelectorAll('input[type=range]').length);
      if (r.devSliders < 20) fails.push(`tuner: ?tune=dev shows only ${r.devSliders} sliders`);
      await dev.close();
      console.log(`[variants] tuner: sliders=${t.sliders} look=${JSON.stringify(t.look)} tutorial=${JSON.stringify(t.tutorial)} submit->style ${t.appliedStyle}, look ${t.appliedLook}; ?tune=dev sliders=${r.devSliders}`);
    }
    await page.close();
  }
  const base = rows.default && rows.default.rt;
  for (const slot of slots.slice(1)) {
    const o = exposed.slots[slot].overrides || {};
    const rt = rows[slot].rt;
    let differs = false;
    for (const k of ['day', 'night', 'startF']) {
      if (typeof o[k] !== 'number') continue;
      if (Math.abs(rt[k] - o[k]) > 1e-6) fails.push(`${slot}: ${k}=${rt[k]} but override is ${o[k]}`);
      if (Math.abs(rt[k] - base[k]) > 1e-6) differs = true;
    }
    for (const k of Object.keys(o.rules || {})) {
      if (Math.abs((rt.rules[k] ?? NaN) - (base.rules[k] ?? NaN)) > 1e-6) differs = true;
      else fails.push(`${slot}: rule ${k} equals default (${rt.rules[k]})`);
    }
    if (!differs) fails.push(`${slot}: runtime values identical to default`);
    if (rows[slot].tuner.replace(/^Variant \S+/, '') === rows.default.tuner.replace(/^Variant \S+/, '')) fails.push(`${slot}: tuner values identical to default`);
  }
} finally {
  await browser.close();
  srv.close();
}
const pass = fails.length === 0;
const summary = { pass, slots: Object.fromEntries(Object.entries(rows).map(([s, r]) => [s, { day: r.rt.day, night: r.rt.night, startF: r.rt.startF, rules: r.rt.rules, stamp: r.stamp }])), fails };
for (const [s, r] of Object.entries(rows)) console.log(`[variants] ${s}: ${r.tuner} | stamp "${r.stamp}"`);
for (const f of fails) console.log('   FAIL', f);
if (jsonArg) fs.writeFileSync(jsonArg, JSON.stringify(summary, null, 2));
console.log(`VARIANT_SUMMARY ${JSON.stringify(summary)}`);
process.exit(pass ? 0 : 1);
