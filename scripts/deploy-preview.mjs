// Deploy the current commit to the PREVIEW Worker only (lumen-shade-game-preview).
// Never deploys the live Worker: the name is fixed here and checked before wrangler runs.
// Guards: branch must not be main/production, tracked tree must be clean (stamp == commit).
// Usage: node scripts/deploy-preview.mjs [--dry-run]
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './lib-browser.mjs';

const WORKER = 'lumen-shade-game-preview';
const LIVE = 'lumen-shade-game';
const dry = process.argv.includes('--dry-run');
const sh = (c) => execSync(c, { cwd: root }).toString().trim();

if (WORKER === LIVE || !WORKER.endsWith('-preview')) throw new Error('refusing: target is not the preview Worker');
const branch = sh('git rev-parse --abbrev-ref HEAD');
if (['main', 'master', 'production'].includes(branch)) { console.error(`refusing to deploy from ${branch}`); process.exit(1); }
if (sh('git status --porcelain --untracked-files=no') !== '') { console.error('refusing: uncommitted tracked changes (stamp would not match a commit)'); process.exit(1); }
const sha = sh('git rev-parse --short=7 HEAD');

const out = path.join(root, '_deploy/preview');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const bundle = path.join(out, 'bundle.js');
execSync(`node scripts/build.mjs --minify --outfile=${bundle}`, { cwd: root, stdio: 'inherit' });
const info = JSON.parse(fs.readFileSync(bundle + '.build-info.json', 'utf8'));
const js = fs.readFileSync(bundle, 'utf8');
if (info.sha !== sha || !js.includes(`"${sha}"`)) throw new Error(`bundle stamp ${info.sha} does not match commit ${sha}`);
const builtAt = info.builtAt;

const game = path.join(root, 'game');
let h = fs.readFileSync(path.join(game, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(game, 'style.css'), 'utf8');
const mcss = fs.existsSync(path.join(game, 'mobile.css')) ? fs.readFileSync(path.join(game, 'mobile.css'), 'utf8') : '';
h = h.replace(/<script type="importmap">[\s\S]*?<\/script>\n/, '');
h = h.replace('<link rel="stylesheet" href="style.css" />', () => '<style>' + css + '</style>');
h = h.replace('<link rel="stylesheet" href="mobile.css" />', () => (mcss ? '<style>' + mcss + '</style>' : ''));
if (!h.includes('<script type="module" src="main.js"></script>')) throw new Error('index.html main.js script tag not found');
const web = h.replace('<script type="module" src="main.js"></script>', () => '<script type="module">' + js.replace(/<\/script>/g, '<\\/script>') + '</script>');
const buildJson = JSON.stringify({ version: info.version, sha, builtAt, channel: 'preview', branch, worker: WORKER });

// Foto's GLB: the shared lumen-asset-foto Worker also backs LIVE, so the preview serves its own copy of game/assets/foto.glb
// (bundled as a binary module) and never touches that shared asset Worker.
fs.copyFileSync(path.join(game, 'assets', 'foto.glb'), path.join(out, 'foto.glb'));
const worker = `import FOTO_GLB from './foto.glb';
const HTML = ${JSON.stringify(web)};
const BUILD = ${buildJson};
export default { async fetch(request, env) { const u = new URL(request.url);
  if (u.pathname === '/build-info.json') return new Response(JSON.stringify(BUILD), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const A = { '/audio/day.mp3': env.AUDIO_DAY, '/audio/night.mp3': env.AUDIO_NIGHT, '/audio/shade.mp3': env.AUDIO_SHADE }[u.pathname];
  if (A) return A.fetch(request);
  const M = { '/audio/music/vale.mp3': env.ASSET_MUSIC_A, '/audio/music/first-light.mp3': env.ASSET_MUSIC_A, '/audio/music/elder-canopy.mp3': env.ASSET_MUSIC_A,
    '/audio/music/prism-hollow.mp3': env.ASSET_MUSIC_B, '/audio/music/sundial-temple.mp3': env.ASSET_MUSIC_B, '/audio/music/drifting-isles.mp3': env.ASSET_MUSIC_B }[u.pathname];
  if (M) return M.fetch(request);
  if (u.pathname.startsWith('/audio/music/')) return new Response('not found', { status: 404 });
  if (u.pathname.startsWith('/audio/ambience/') || u.pathname.startsWith('/audio/sfx/')) return env.ASSET_AUDIO.fetch(request);
  if (u.pathname.startsWith('/assets/v7/') || u.pathname.startsWith('/audio/v7/') || u.pathname.startsWith('/assets/worlds/tex/')) return env.ASSET_V7.fetch(request);
  if (u.pathname === '/assets/foto.glb') return new Response(FOTO_GLB, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'no-cache' } });
  const AP = { 'lumen-trees-elder.glb': 'ASSET_FOREST', 'lumen-temple.glb': 'ASSET_FOREST', 'lumen-trees.glb': 'ASSET_NATURE',
    'lumen-foliage.glb': 'ASSET_NATURE', 'lumen-village.glb': 'ASSET_WORLD', 'lumen-mystic.glb': 'ASSET_WORLD' };
  if (u.pathname.startsWith('/assets/vines/')) return env.ASSET_FOREST.fetch(request);
  if (u.pathname.startsWith('/assets/packs/')) { const b = AP[u.pathname.slice(14)]; if (b) return env[b].fetch(request); return env.ASSET_V7.fetch(request); }
  if (u.pathname !== '/' && u.pathname !== '/index.html') return Response.redirect(u.origin + '/' + u.search, 302);
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-lumen-build': BUILD.sha } }); } };
`;
fs.writeFileSync(path.join(out, 'worker.js'), worker);
const svc = [
  ['AUDIO_DAY', 'lumen-audio-day'], ['AUDIO_NIGHT', 'lumen-audio-night'], ['AUDIO_SHADE', 'lumen-audio-shade'], ['ASSET_FOTO', 'lumen-asset-foto'],
  ['ASSET_FOREST', 'lumen-asset-forest'], ['ASSET_NATURE', 'lumen-asset-nature'], ['ASSET_WORLD', 'lumen-asset-world'], ['ASSET_AUDIO', 'lumen-asset-audio'],
  ['ASSET_MUSIC_A', 'lumen-asset-music-a'], ['ASSET_MUSIC_B', 'lumen-asset-music-b'], ['ASSET_V7', 'lumen-asset-v7'],
];
fs.writeFileSync(path.join(out, 'wrangler.toml'), `# Generated by scripts/deploy-preview.mjs. PREVIEW Worker only.
name = "${WORKER}"
main = "worker.js"
compatibility_date = "2026-11-01"
workers_dev = true
preview_urls = false
[[rules]]
type = "Data"
globs = ["**/*.glb"]
fallthrough = true

${svc.map(([b, s]) => `[[services]]\nbinding = "${b}"\nservice = "${s}"\n`).join('\n')}`);
console.log(`[deploy] built ${(worker.length / 1024 / 1024).toFixed(2)} MB worker for ${WORKER} @ ${sha} (${builtAt})`);
if (dry) { console.log('[deploy] dry run: not deploying'); process.exit(0); }

const r = spawnSync('npx', ['-y', 'wrangler@4', 'deploy', '--config', path.join(out, 'wrangler.toml'), '--name', WORKER, '--message', `preview ${sha} ${branch}`],
  { cwd: out, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
process.stdout.write(r.stdout || '');
process.stderr.write(r.stderr || '');
if (r.status !== 0) process.exit(r.status || 1);
const ver = /Current Version ID:\s*([0-9a-f-]+)/i.exec(r.stdout || '');
const urlM = /(https:\/\/\S+\.workers\.dev)/.exec(r.stdout || '');
console.log('DEPLOY_SUMMARY ' + JSON.stringify({ worker: WORKER, sha, builtAt, versionId: ver ? ver[1] : null, url: urlM ? urlM[1] : `https://${WORKER}.pvnick.workers.dev` }));
