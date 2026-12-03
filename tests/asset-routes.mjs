#!/usr/bin/env node
// Gate: every texture/asset the game references must be served (not a 302 fallback to /).
// Catches the v7.1 gap where /assets/worlds/tex/*.webp were not in lumen-asset-v7 and
// the main Worker redirected them to /. Checks (1) files exist under game/, (2) the
// Worker route table + asset-worker file lists cover each path, (3) built payloads if
// present, (4) optional LUMEN_LIVE_URL / PREVIEW_URL HTTP 200.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME = path.join(ROOT, 'game');
let fails = 0;
const check = (c, m) => { if (c) console.log(`PASS: ${m}`); else { fails++; console.error(`FAIL: ${m}`); } };

const EXT = new Set(['.webp', '.png', '.jpg', '.jpeg', '.glb', '.gltf', '.mp3', '.ogg', '.wasm', '.svg']);
const refs = new Set();

function addRef(p) {
  if (!p) return;
  let s = p.replace(/\\/g, '/').split('?')[0].split('#')[0];
  if (s.startsWith('./')) s = s.slice(2);
  if (s.startsWith('game/')) s = s.slice(5);
  if (/^(https?:|data:|blob:)/.test(s)) return;
  if (!s.startsWith('/') && !s.startsWith('assets/') && !s.startsWith('audio/') && !s.startsWith('vendor/')) return;
  const ext = path.extname(s).toLowerCase();
  if (!EXT.has(ext)) return;
  if (!s.startsWith('/')) s = '/' + s;
  refs.add(s);
}

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '_payloads' || ent.name === 'vendor' || ent.name.startsWith('.')) continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(fp);
    else if (/\.(js|mjs|css|html|json|md)$/.test(ent.name)) {
      const txt = fs.readFileSync(fp, 'utf8');
      const re = /['"]((?:\.?\.?\/)*(?:assets|audio|vendor)\/[-\w./]+?\.(?:webp|png|jpe?g|glb|gltf|mp3|ogg|wasm|svg))['"]/g;
      let m; while ((m = re.exec(txt))) addRef(m[1]);
    }
  }
}
walk(GAME);
// Runtime-fetched binary trees (JS under assets/worlds is bundled; these are HTTP paths)
function walkAssets(rel) {
  const dir = path.join(GAME, rel);
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) walkAssets(rel + '/' + ent.name);
    else if (EXT.has(path.extname(ent.name).toLowerCase())) addRef('/' + rel + '/' + ent.name);
  }
}
for (const rel of ['assets/worlds/tex', 'assets/v7', 'assets/packs', 'assets/vines', 'assets/foto.glb', 'audio']) {
  if (rel.endsWith('.glb')) addRef('/' + rel);
  else walkAssets(rel);
}
const texDir = path.join(GAME, 'assets/worlds/tex');

const missingFiles = [...refs].filter(r => !fs.existsSync(path.join(GAME, r)));
check(missingFiles.length === 0, `Referenced assets exist on disk (${refs.size} paths; missing ${missingFiles.length}${missingFiles.length ? ': ' + missingFiles.slice(0, 6).join(', ') : ''})`);

// Mirror deploy/build.sh routing + asset-worker contents
function assetV7Paths() {
  const out = new Set();
  const py = path.join(ROOT, 'art/v7/deploy/build-asset-v7-worker.py');
  if (fs.existsSync(py)) {
    const t = fs.readFileSync(py, 'utf8');
    const files = t.match(/FILES\s*=\s*\[([^\]]+)\]/);
    if (files) {
      for (const fn of files[1].match(/'([^']+)'/g) || []) out.add('/assets/v7/' + fn.slice(1, -1));
    }
  }
  const web = path.join(ROOT, 'art/v7/web');
  if (fs.existsSync(web)) {
    for (const fn of fs.readdirSync(web)) {
      if (EXT.has(path.extname(fn).toLowerCase())) out.add('/assets/v7/' + fn);
    }
  }
  const audioV7 = path.join(ROOT, 'audio/v7');
  function walkAudio(d, prefix) {
    if (!fs.existsSync(d)) return;
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, ent.name);
      if (ent.isDirectory()) walkAudio(fp, prefix + ent.name + '/');
      else if (ent.name.endsWith('.mp3')) out.add('/audio/v7/' + prefix + ent.name);
    }
  }
  walkAudio(audioV7, '');
  if (fs.existsSync(texDir)) {
    for (const fn of fs.readdirSync(texDir)) {
      if (fn.endsWith('.webp') || fn.endsWith('.png')) out.add('/assets/worlds/tex/' + fn);
    }
  }
  const l1 = ['Gate_Pasture','Gate_Sluice','Cloud_Puff','Fence_Meadow','Log_Oak','Hedge_Row','Cloud_Bank'];
  for (const n of l1) out.add('/assets/packs/' + n + '.glb');
  return out;
}
const v7Files = assetV7Paths();

function routed(p) {
  if (p.startsWith('/assets/v7/') || p.startsWith('/audio/v7/') || p.startsWith('/assets/worlds/tex/')) return v7Files.has(p) ? 'ASSET_V7' : null;
  if (p === '/assets/foto.glb') return 'ASSET_FOTO';
  if (p.startsWith('/assets/vines/')) return 'ASSET_FOREST';
  if (p.startsWith('/assets/packs/')) {
    const base = p.slice('/assets/packs/'.length);
    if (v7Files.has(p)) return 'ASSET_V7';
    return 'ASSET_PACKS';
  }
  if (p.startsWith('/audio/music/')) return 'ASSET_MUSIC';
  if (p.startsWith('/audio/ambience/') || p.startsWith('/audio/sfx/')) return 'ASSET_AUDIO';
  if (p === '/audio/day.mp3' || p.startsWith('/audio/day/')) return 'AUDIO_DAY';
  if (p === '/audio/night.mp3' || p.startsWith('/audio/night/')) return 'AUDIO_NIGHT';
  if (p === '/audio/shade.mp3' || p.startsWith('/audio/shade/')) return 'AUDIO_SHADE';
  if (p.startsWith('/vendor/') || p.startsWith('/assets/worlds/') && !p.startsWith('/assets/worlds/tex/')) {
    // JS modules under assets/worlds are bundled into the main Worker; textures must go through ASSET_V7
    if (EXT.has(path.extname(p)) && p.startsWith('/assets/worlds/') && !p.endsWith('.js') && !p.endsWith('.mjs')) return null;
    return 'BUNDLED';
  }
  if (p.startsWith('/assets/') && (p.endsWith('.js') || p.endsWith('.mjs'))) return 'BUNDLED';
  return null;
}

const uncovered = [...refs].filter(r => !routed(r));
check(uncovered.length === 0, `Worker routes cover every referenced asset (uncovered ${uncovered.length}${uncovered.length ? ': ' + uncovered.join(', ') : ''})`);

// Built payloads: if deploy/_payloads/deploy-asset-v7.js exists, every /assets/worlds/tex and /assets/v7 path must appear
const payload = path.join(ROOT, 'deploy/_payloads/deploy-asset-v7.js');
if (fs.existsSync(payload)) {
  const body = fs.readFileSync(payload, 'utf8');
  const need = [...refs].filter(r => r.startsWith('/assets/v7/') || r.startsWith('/assets/worlds/tex/') || r.startsWith('/audio/v7/') || (r.startsWith('/assets/packs/') && v7Files.has(r)));
  const missing = need.filter(r => !body.includes(r));
  check(missing.length === 0, `deploy-asset-v7.js payload lists every v7/tex/audio-v7 asset (missing ${missing.length}${missing.length ? ': ' + missing.join(', ') : ''})`);
} else {
  console.log('SKIP: deploy/_payloads/deploy-asset-v7.js not built this run (route table still checked)');
}

const live = process.env.LUMEN_LIVE_URL || process.env.PREVIEW_URL || '';
if (live) {
  const base = live.replace(/\/$/, '');
  const need = [...refs].filter(r => r.startsWith('/assets/') || r.startsWith('/audio/'));
  const bad = [];
  for (const r of need) {
    try {
      const res = await fetch(base + r, { method: 'HEAD', redirect: 'manual' });
      if (res.status !== 200) bad.push(`${res.status} ${r}`);
    } catch (e) { bad.push(`ERR ${r} ${e.message}`); }
  }
  check(bad.length === 0, `Live/preview ${base} returns 200 for every referenced asset (bad ${bad.length}${bad.length ? ': ' + bad.slice(0, 8).join(', ') : ''})`);
} else {
  console.log('SKIP: LUMEN_LIVE_URL/PREVIEW_URL unset (payload/route coverage is the pre-deploy check)');
}

console.log(fails ? 'RESULT: FAIL' : 'RESULT: PASS');
process.exit(fails ? 1 : 0);
