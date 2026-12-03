// Measure L1 death-panel timing in GAME time via ?v=303bfec&fast step, then Space/Enter/tap/auto-rekindle.
import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
const BASE = (process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/').replace(/\/?$/, '/');
const OUT = process.env.OUT || '/workspace/lumen-playtest/v702';
const SHOTS = path.join(OUT, 'shots');
const wait = ms => new Promise(r => setTimeout(r, ms));

const vis = () => {
  const d = document.getElementById('dead');
  const cs = d && getComputedStyle(d);
  const rec = d ? d.getBoundingClientRect() : null;
  const re = document.getElementById('respawnBtn');
  const hidden = !d || d.classList.contains('hidden') || cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0 || !rec || rec.width <= 0;
  return {
    state: __game.state, cause: __game.deathCause || null,
    shown: !hidden, cls: d?.className, display: cs?.display, opacity: cs?.opacity,
    text: (d?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 220),
    hint: (document.getElementById('hint')?.textContent || '').trim(),
    prompt: (document.getElementById('prompt')?.textContent || '').trim(),
    pos: [+__game.P.pos.x.toFixed(1), +__game.P.pos.z.toFixed(1)],
    rekindle: re ? { id: re.id, text: re.textContent.trim(), rect: [re.getBoundingClientRect()].map(r => [r.x, r.y, r.width, r.height].map(v => +v.toFixed(1)))[0] } : null,
  };
};

const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 720 });
await p.goto(BASE + '?v=303bfec&fast&autoplay&level=v7-first-light', { waitUntil: 'load', timeout: 180000 });
await p.waitForFunction('window.__game && __game.step', { timeout: 180000 });

const stepUntil = async (pred, maxSteps = 600) => {
  const series = [];
  for (let i = 0; i <= maxSteps; i++) {
    const v = await p.evaluate(vis);
    const t = +(i / 60).toFixed(3);
    series.push({ step: i, t, ...v });
    if (pred(v, i, t)) return { series, hit: { step: i, t, ...v } };
    await p.evaluate(() => __game.step(1 / 60, 1));
  }
  return { series, hit: null };
};

const freshDie = async () => {
  await p.evaluate(() => { const G = __game; G.enter(1); G.hideCard(); G.step(1 / 60, 2); G.die(); });
};

const R = {};

// 1) auto: time to panel, time to auto-rekindle, hint text
await freshDie();
const toPanel = await stepUntil(v => v.shown, 400);
const afterPanel = toPanel.hit ? await stepUntil(v => v.state === 'play', 400) : { hit: null, series: [] };
R.auto = {
  panelAtSec: toPanel.hit?.t ?? null,
  panel: toPanel.hit,
  autoRekindleAtSec: afterPanel.hit?.t != null && toPanel.hit ? +(toPanel.hit.t + afterPanel.hit.t).toFixed(3) : afterPanel.hit?.t ?? null,
  autoFromPanelSec: afterPanel.hit?.t ?? null,
  after: afterPanel.hit,
  leverInHint: /lever/i.test((afterPanel.hit?.hint || '') + (toPanel.hit?.hint || '') + (toPanel.hit?.text || '')),
  hintAfter: afterPanel.hit?.hint,
  textAtPanel: toPanel.hit?.text,
};
console.log('AUTO', JSON.stringify({ panel: R.auto.panelAtSec, auto: R.auto.autoRekindleAtSec, fromPanel: R.auto.autoFromPanelSec, hint: R.auto.hintAfter, levers: R.auto.leverInHint, text: R.auto.textAtPanel }));

if (toPanel.hit) {
  // screenshot at first shown: re-die and step to that point with render
  await freshDie();
  const n = Math.max(1, toPanel.hit.step);
  await p.evaluate(n => { __game.step(1 / 60, n); if (__game.renderOnce) __game.renderOnce(); }, n);
  await p.screenshot({ path: path.join(SHOTS, 'dead_panel_fast.png') });
}

// 2) inputs: step to panel, then input, then step until play
R.inputs = {};
for (const name of ['space', 'enter', 'tap']) {
  await freshDie();
  const panel = await stepUntil(v => v.shown, 200);
  if (!panel.hit) { R.inputs[name] = { error: 'panel never shown' }; console.log('INPUT', name, 'no panel'); continue; }
  await p.screenshot({ path: path.join(SHOTS, `dead_fast_before_${name}.png`) });
  const tAct = Date.now();
  if (name === 'space') await p.keyboard.press('Space');
  else if (name === 'enter') await p.keyboard.press('Enter');
  else {
    const r = panel.hit.rekindle?.rect;
    if (r) await p.mouse.click(r[0] + r[2] / 2, r[1] + r[3] / 2);
    else await p.evaluate(() => document.getElementById('respawnBtn')?.click());
  }
  const after = await stepUntil(v => v.state === 'play', 120);
  R.inputs[name] = {
    panelAtSec: panel.hit.t,
    playAtSecFromPanel: after.hit?.t ?? null,
    playSteps: after.hit?.step ?? null,
    worked: !!after.hit && after.hit.state === 'play',
    hint: after.hit?.hint,
    leverMention: /lever/i.test(after.hit?.hint || ''),
    pos: after.hit?.pos,
    wallMsToAct: Date.now() - tAct,
  };
  console.log('INPUT', name, JSON.stringify(R.inputs[name]));
  if (after.hit) await p.screenshot({ path: path.join(SHOTS, `dead_fast_after_${name}.png`) });
}

// 3) also a natural umbral death (no G.die) to confirm same timing
await p.evaluate(() => { const G = __game, P = G.P; G.enter(1); G.hideCard(); G.teleport(20990, 0.05, 76); P.vel.set(0, 0, 0); });
const umbralToDead = await stepUntil(v => v.state === 'dead', 400);
const umbralPanel = umbralToDead.hit ? await (async () => {
  // already dead; continue from here counting from 0 by resetting a counter in series
  return stepUntil(v => v.shown, 200);
})() : { hit: null };
const umbralHint = await p.evaluate(vis);
R.umbral = {
  diedAtSec: umbralToDead.hit?.t ?? null,
  panelAtSecFromDeath: umbralPanel.hit?.t ?? null,
  text: umbralPanel.hit?.text || umbralHint.text,
  hint: umbralHint.hint,
  leverMention: /lever/i.test((umbralHint.hint || '') + (umbralPanel.hit?.text || '')),
};
console.log('UMBRAL', JSON.stringify(R.umbral));

// respawn from umbral without clicking, to read hint
if (umbralPanel.hit) {
  const play = await stepUntil(v => v.state === 'play', 400);
  R.umbral.autoRekindleFromPanelSec = play.hit?.t ?? null;
  R.umbral.hintAfter = play.hit?.hint;
  R.umbral.leverAfter = /lever/i.test(play.hit?.hint || '');
  R.umbral.posAfter = play.hit?.pos;
  console.log('UMBRAL after', R.umbral.hintAfter, R.umbral.leverAfter, R.umbral.posAfter, 'autoFromPanel', R.umbral.autoRekindleFromPanelSec);
}

fs.writeFileSync(path.join(OUT, 'logs', 'death702.json'), JSON.stringify(R, null, 2));
console.log('wrote death702.json');
await b.close();
