// Asset & web budget gate (PREVIEW_FEEL_TUNER_SPEC.md §2.4).
//  - every .glb under game/assets stays within its triangle / file-size / embedded-texture ceilings
//  - every audio file stays within its web KB ceiling for its role
//  - every asset the code names statically (sfx table, music/ambience ids, pack names, foto.glb) exists
//  - the preview bundle and the release bundle stay within web size budgets, and the release bundle
//    contains no preview-only code (Feel Tuner / ?variant=)
// Ceilings are explicit below; raise one only with a reason in the commit message.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { root } from './lib-browser.mjs';

const game = path.join(root, 'game');
const KB = 1024;
const BUDGET = {
  glb: {
    hero: { match: /(^|\/)foto\.glb$/, maxTris: 30000, maxKB: 2048, maxTex: 2048 },
    pack: { match: /\/packs\//, maxTris: 80000, maxKB: 2560, maxTex: 1024 },
    other: { match: /./, maxTris: 120000, maxKB: 1024, maxTex: 1024 },
  },
  audio: [
    { role: 'sfx', match: /\/sfx\//, maxKB: 300 },
    { role: 'ambience', match: /\/ambience\//, maxKB: 400 },
    { role: 'music', match: /\/music\//, maxKB: 900 },
    { role: 'cue', match: /\/v7\//, maxKB: 300 },
    { role: 'theme', match: /audio\/(day|night|shade)\.mp3$/, maxKB: 1600 },
  ],
  bundle: { previewKB: 12288, releaseKB: 6144 },
};

const problems = [];
const notes = [];
const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  const st = fs.statSync(p); // follows symlinks (game/audio/* -> ../audio/*)
  return st.isDirectory() ? walk(p) : [p];
}) : [];
const rel = (p) => path.relative(game, p).split(path.sep).join('/');

function imageDims(buf, mime) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const fmt = buf.toString('ascii', 12, 16);
    if (fmt === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
    if (fmt === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
    if (fmt === 'VP8L') { const b = buf.readUInt32LE(21); return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)]; }
  }
  return null;
}

function inspectGlb(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8;
  let tris = 0;
  for (const m of json.meshes || []) for (const pr of m.primitives || []) {
    const mode = pr.mode ?? 4;
    if (mode !== 4) continue;
    const acc = pr.indices != null ? json.accessors[pr.indices] : json.accessors[pr.attributes.POSITION];
    tris += Math.floor((acc?.count || 0) / 3);
  }
  // count instanced use too (EXT_mesh_gpu_instancing is not used here; node reuse multiplies draw tris)
  let maxTex = 0;
  for (const img of json.images || []) {
    if (img.bufferView == null) continue;
    const bv = json.bufferViews[img.bufferView];
    const b = buf.subarray(binStart + (bv.byteOffset || 0), binStart + (bv.byteOffset || 0) + bv.byteLength);
    const d = imageDims(b, img.mimeType);
    if (d) maxTex = Math.max(maxTex, d[0], d[1]);
  }
  return { tris, maxTex, images: (json.images || []).length };
}

// 1. GLB budgets
const glbs = walk(path.join(game, 'assets')).filter((f) => f.endsWith('.glb'));
let glbRows = 0;
for (const f of glbs) {
  const r = rel(f);
  const kb = fs.statSync(f).size / KB;
  const b = Object.values(BUDGET.glb).find((x) => x.match.test(r));
  try {
    const g = inspectGlb(f);
    glbRows++;
    if (g.tris > b.maxTris) problems.push(`${r}: ${g.tris} tris > ${b.maxTris}`);
    if (kb > b.maxKB) problems.push(`${r}: ${kb.toFixed(0)} KB > ${b.maxKB} KB`);
    if (g.maxTex > b.maxTex) problems.push(`${r}: embedded texture ${g.maxTex}px > ${b.maxTex}px`);
    notes.push(`${r}: ${g.tris} tris, ${kb.toFixed(0)} KB, tex<=${g.maxTex || '-'}px`);
  } catch (e) {
    problems.push(`${r}: unreadable GLB (${e.message})`);
  }
}

// 2. Audio budgets
const audio = walk(path.join(game, 'audio')).filter((f) => /\.(mp3|ogg|m4a|wav)$/.test(f));
for (const f of audio) {
  const r = rel(f);
  if (r.endsWith('.wav')) problems.push(`${r}: raw WAV shipped in web root`);
  const kb = fs.statSync(f).size / KB;
  const b = BUDGET.audio.find((x) => x.match.test(r));
  if (!b) { problems.push(`${r}: no audio budget role`); continue; }
  if (kb > b.maxKB) problems.push(`${r}: ${kb.toFixed(0)} KB > ${b.role} ${b.maxKB} KB`);
}

// 3. Missing references (static names in code)
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const need = new Set(['assets/foto.glb', 'audio/day.mp3', 'audio/night.mp3', 'audio/shade.mp3']);
for (const m of read('src/audio/sfx.ts').matchAll(/file:\s*'([^']+\.mp3)'/g)) need.add('audio/sfx/' + m[1]);
const amb = /const AMB_GAINS[^{]*\{([^}]*)\}/s.exec(read('src/audio/music.ts'));
// worlds with a music bed are listed in DAY_WORLDS (ambience-only worlds such as the village have none); older code used AMB_GAINS for both
const dayW = /const DAY_WORLDS = new Set\(\[([^\]]*)\]\)/.exec(read('src/audio/music.ts'));
const dayIds = dayW ? new Set([...dayW[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1])) : null;
if (amb) for (const m of amb[1].matchAll(/'?([a-z-]+)'?\s*:/g)) { need.add(`audio/ambience/${m[1]}.mp3`); if (!dayIds || dayIds.has(m[1])) need.add(`audio/music/${m[1]}.mp3`); }
if (dayIds) for (const id of dayIds) need.add(`audio/music/${id}.mp3`);
const packs = /L1_PACK_NAMES[^=]*=\s*\[([^\]]*)\]/s.exec(read('src/main.ts'));
if (packs) for (const m of packs[1].matchAll(/'([^']+)'/g)) need.add(`assets/packs/${m[1]}.glb`);
for (const p of [...need].sort()) if (!fs.existsSync(path.join(game, p))) problems.push(`missing asset referenced by code: ${p}`);

// 4. Bundle budgets + release strip check
const mainJs = path.join(game, 'main.js');
if (!fs.existsSync(mainJs)) problems.push('game/main.js missing (run npm run build)');
else {
  const kb = fs.statSync(mainJs).size / KB;
  if (kb > BUDGET.bundle.previewKB) problems.push(`preview bundle ${kb.toFixed(0)} KB > ${BUDGET.bundle.previewKB} KB`);
  const pv = fs.readFileSync(mainJs, 'utf8');
  if (!pv.includes('feelTuner')) problems.push('preview bundle is missing the Feel Tuner');
}
const relOut = '/tmp/lumen-release-check.js';
execFileSync(process.execPath, [path.join(root, 'scripts/build.mjs'), '--release', `--outfile=${relOut}`], { cwd: root, stdio: 'ignore' });
const relJs = fs.readFileSync(relOut, 'utf8');
const relKB = relJs.length / KB;
if (relKB > BUDGET.bundle.releaseKB) problems.push(`release bundle ${relKB.toFixed(0)} KB > ${BUDGET.bundle.releaseKB} KB`);
for (const marker of ['feelTuner', 'Copy Tuned JSON', 'variantSpec', 'cand-brisk-dawn']) {
  if (relJs.includes(marker)) problems.push(`release bundle contains preview-only code: "${marker}"`);
}
fs.rmSync(relOut, { force: true });
fs.rmSync(relOut + '.build-info.json', { force: true });

// 5. Style A prop GLBs: every load('<Name>') in prop-skins.ts must exist for the default style, the release bundle must
// still request them, and the preview Worker's /assets/props/ route must pass 200/304 through (304 -> 404 was the v8.0.19 bug).
{
  const ps = read('src/mechanics/prop-skins.ts');
  const dv = (/DEFAULT_PROPS: PropsVariant = '([abc])'/.exec(ps) || [])[1];
  const names = [...new Set([...ps.matchAll(/load\('(\w+)'\)/g)].map((m) => m[1]))];
  if (!dv || !names.length) problems.push('prop-skins.ts: could not read DEFAULT_PROPS / load() names');
  for (const n of names) {
    const rel = 'assets/props/' + dv + '/' + n + '.glb';
    const f = path.join(game, rel);
    if (!fs.existsSync(f)) problems.push('missing Style ' + dv + ' prop: ' + rel);
    else if (fs.readFileSync(f).subarray(0, 4).toString() !== 'glTF') problems.push('not a GLB: ' + rel);
  }
  if (!relJs.includes('assets/props/')) problems.push('release bundle no longer requests assets/props/ (Style A default)');
  const dp = read('scripts/deploy-preview.mjs');
  const line = (/^\s*if \(u\.pathname\.startsWith\('\/assets\/props\/'\).*$/m.exec(dp) || [])[0];
  if (!line) problems.push('deploy-preview.mjs: /assets/props/ route not found');
  else {
    const route = new Function('u', 'request', 'env', 'return (async () => { ' + line + ' return null; })();');
    for (const want of [200, 304, 404]) {
      const env = { ASSETS: { fetch: async () => new Response(want === 200 ? 'glTF' : null, { status: want, headers: { etag: '"x"' } }) } };
      const r = await route(new URL('https://x/assets/props/a/Arch.glb'), new Request('https://x/assets/props/a/Arch.glb'), env);
      if (!r || r.status !== want) problems.push('preview Worker props route: asset layer ' + want + ' -> ' + (r ? r.status : 'fallthrough') + ' (must be ' + want + ')');
    }
  }
  notes.push('props: style ' + dv + ', ' + names.length + ' GLBs (' + names.join(', ') + '), worker route 200/304/404 checked');
}

const summary = { glbs: glbRows, audio: audio.length, refs: need.size, releaseKB: Math.round(relKB), problems: problems.length };
if (process.argv.includes('--verbose')) notes.forEach((n) => console.log('  ' + n));
for (const p of problems) console.log('ASSET FAIL: ' + p);
console.log(`[assets] ${problems.length ? 'FAIL' : 'PASS'} ${glbRows} GLBs, ${audio.length} audio files, ${need.size} code refs, release bundle ${summary.releaseKB} KB, preview-only code stripped from release: ${problems.some((p) => p.includes('preview-only')) ? 'NO' : 'yes'}`);
console.log('ASSETS_SUMMARY ' + JSON.stringify(summary));
process.exit(problems.length ? 1 : 0);
