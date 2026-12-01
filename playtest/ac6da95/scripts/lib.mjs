import puppeteer from 'puppeteer-core';
export const LIVE = process.env.BASE || 'https://lumen-shade-game.pvnick.workers.dev/';
export async function open(query = '', { w = 1280, h = 720, gl = 'swiftshader' } = {}) {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', protocolTimeout: 0,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); await p.setViewport({ width: w, height: h });
  const errs = []; p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  await p.goto(LIVE + query, { waitUntil: 'load', timeout: 180000 });
  await p.waitForFunction('window.__game', { timeout: 60000 });
  return { b, p, errs };
}
export const SHOTS = process.env.SHOTS || '/workspace/lumen-playtest/shots/';
export const shot = (p, name) => p.screenshot({ path: SHOTS + name + '.png' });
