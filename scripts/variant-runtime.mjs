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
