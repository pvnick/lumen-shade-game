// Deploy the current commit to the PREVIEW Worker only (lumen-shade-game-preview).
// Never deploys the live Worker: the name is fixed here and checked before wrangler runs.
// Guards: branch must not be main/production, tracked tree must be clean (stamp == commit).
// Usage: node scripts/deploy-preview.mjs [--dry-run]
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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
// Intro cutscene video (src/ui/intro-media.ts): Workers static assets cap a file at 25 MiB, so each MP4 from media/intro/
// is uploaded as <= 20 MiB byte parts under /media-parts/ and the Worker serves the whole file at its versioned
// /media/intro/<name>.mp4 URL with Range (206), Content-Length, ETag and a one-year immutable cache.
const PART = 20 * 1024 * 1024;
const pub = path.join(out, 'public');
fs.mkdirSync(path.join(pub, 'media-parts'), { recursive: true });
// Preview-only ?props=a|b|c skins (src/mechanics/prop-skins.ts): game/assets/props/<v>/*.glb ship as static assets of THIS
// preview Worker only (small, palette-only GLBs). The shared asset Workers (lumen-asset-v7 etc.) are not touched.
const propsSrc = path.join(game, 'assets', 'props');
let propsFiles = 0;
if (fs.existsSync(propsSrc)) {
  fs.cpSync(propsSrc, path.join(pub, 'assets', 'props'), { recursive: true, filter: (p) => fs.statSync(p).isDirectory() || p.endsWith('.glb') });
  propsFiles = fs.readdirSync(path.join(pub, 'assets', 'props'), { recursive: true }).filter((p) => String(p).endsWith('.glb')).length;
}
console.log(`[deploy] props skins: ${propsFiles} glb(s) under /assets/props/`);
const introSrc = fs.readFileSync(path.join(root, 'src/ui/intro-media.ts'), 'utf8');
const introNames = [...introSrc.matchAll(/'media\/intro\/([\w.-]+\.mp4)'/g)].map((m) => m[1]);
if (introNames.length < 2) throw new Error('intro-media.ts: expected the hd and sd file names');
const MEDIA = {};
for (const name of introNames) {
  const f = path.join(root, 'media/intro', name);
  if (!fs.existsSync(f)) throw new Error(`intro video missing: media/intro/${name}`);
  const buf = fs.readFileSync(f);
  const man = JSON.parse(fs.readFileSync(path.join(root, 'media/intro/MANIFEST.json'), 'utf8')).files[name];
  if (!man || man.sha256 !== crypto.createHash('sha256').update(buf).digest('hex')) throw new Error(`media/intro/${name} does not match media/intro/MANIFEST.json`);
  const etag = '"' + crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32) + '"';
  const parts = [];
  for (let o = 0, i = 0; o < buf.length; o += PART, i++) {
    const rel = `media-parts/${name}.part${String(i).padStart(3, '0')}`;
    fs.writeFileSync(path.join(pub, rel), buf.subarray(o, Math.min(o + PART, buf.length)));
    parts.push({ path: '/' + rel, size: Math.min(PART, buf.length - o) });
  }
  MEDIA['/media/intro/' + name] = { size: buf.length, etag, parts };
  console.log(`[deploy] intro media ${name}: ${(buf.length / 1048576).toFixed(2)} MiB in ${parts.length} part(s)`);
}
const worker = `import FOTO_GLB from './foto.glb';
const MEDIA = ${JSON.stringify(MEDIA)};
async function serveMedia(request, env, m) {
  const total = m.size;
  const base = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', etag: m.etag, 'access-control-allow-origin': '*', 'timing-allow-origin': '*' };
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  let start = 0, end = total - 1, partial = false;
  const rh = request.headers.get('range');
  const ifr = request.headers.get('if-range');
  if (rh && (!ifr || ifr === m.etag)) {
    const mm = /^bytes=(\\d*)-(\\d*)$/.exec(rh.trim());
    if (mm && (mm[1] !== '' || mm[2] !== '')) {
      if (mm[1] === '') start = Math.max(0, total - Number(mm[2]));
      else { start = Number(mm[1]); end = mm[2] === '' ? total - 1 : Math.min(Number(mm[2]), total - 1); }
      if (start > end || start >= total) return new Response(null, { status: 416, headers: { ...base, 'content-range': 'bytes */' + total } });
      partial = true;
    }
  } else if (request.headers.get('if-none-match') === m.etag) return new Response(null, { status: 304, headers: base });
  const len = end - start + 1;
  const headers = { ...base, 'content-length': String(len) };
  if (partial) headers['content-range'] = 'bytes ' + start + '-' + end + '/' + total;
  const status = partial ? 206 : 200;
  if (request.method === 'HEAD') return new Response(null, { status, headers });
  const { readable, writable } = new FixedLengthStream(len);
  const origin = new URL(request.url).origin;
  (async () => {
    let off = 0;
    try {
      for (const p of m.parts) {
        const a = Math.max(start, off), b = Math.min(end, off + p.size - 1);
        if (a <= b) {
          const ra = a - off, rb = b - off;
          const r = await env.ASSETS.fetch(new Request(origin + p.path, { headers: { range: 'bytes=' + ra + '-' + rb } }));
          if (!r.ok || !r.body) throw new Error('part ' + p.path + ' ' + r.status);
          if (r.status === 206) await r.body.pipeTo(writable, { preventClose: true });
          else {
            // the asset layer ignored the range: skip / cut the bytes ourselves
            const rd = r.body.getReader(), w = writable.getWriter();
            let pos = 0;
            for (;;) { const { done, value } = await rd.read(); if (done) break;
              const s0 = Math.max(ra - pos, 0), s1 = Math.min(rb + 1 - pos, value.length);
              if (s1 > s0) await w.write(value.subarray(s0, s1));
              pos += value.length; if (pos > rb) { await rd.cancel(); break; } }
            w.releaseLock();
          }
        }
        off += p.size;
        if (off > end) break;
      }
      await writable.close();
    } catch (e) { await writable.abort(e); }
  })();
  return new Response(readable, { status, headers });
}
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
  const MV = MEDIA[u.pathname];
  if (MV) return serveMedia(request, env, MV);
  if (u.pathname.startsWith('/media/') || u.pathname.startsWith('/media-parts/')) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  if (u.pathname === '/assets/foto.glb') return new Response(FOTO_GLB, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'no-cache' } });
  const AP = { 'lumen-trees-elder.glb': 'ASSET_FOREST', 'lumen-temple.glb': 'ASSET_FOREST', 'lumen-trees.glb': 'ASSET_NATURE',
    'lumen-foliage.glb': 'ASSET_NATURE', 'lumen-village.glb': 'ASSET_WORLD', 'lumen-mystic.glb': 'ASSET_WORLD' };
  // Style A props: pass the asset layer's 304 (browser revalidating its cached copy, forced by no-cache) and 206 through;
  // treating every non-200 as 404 broke the GLBs on any warm-cache load or reload (Sentinel v8.0.19).
  if (u.pathname.startsWith('/assets/props/') && u.pathname.endsWith('.glb')) { const r = await env.ASSETS.fetch(request); if (r.status === 200 || r.status === 206 || r.status === 304) { const h = new Headers(r.headers); h.set('content-type', 'model/gltf-binary'); h.set('cache-control', 'no-cache'); return new Response(r.status === 304 ? null : r.body, { status: r.status, headers: h }); } return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } }); }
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
[assets]
directory = "./public"
binding = "ASSETS"
not_found_handling = "none"
run_worker_first = true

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
