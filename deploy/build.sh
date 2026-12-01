#!/bin/bash
# Lumen build script: bundles game/main.js (importing levels.js, solver.js, audio.js, sfx.js, foto.js, dreamtex.js)
# into a single IIFE and emits local Cloudflare MCP execute payloads under deploy/_payloads/ (NOTHING IS DEPLOYED):
#   - deploy-audio-{day,night,shade}.js  (lumen-audio-{day,night,shade})
#   - deploy-asset-foto.js               (lumen-asset-foto -> /assets/foto.glb)
#   - deploy-asset-audio.js              (lumen-asset-audio -> /audio/ambience/*.mp3, /audio/sfx/*.mp3)
#   - deploy-asset-music-{a,b}.js        (lumen-asset-music-{a,b} -> /audio/music/*.mp3)
#   - deploy-code.js + deploy-worker.js  (lumen-shade-game main Worker)
#   - lumen-standalone.html              (standalone HTML with day/night/shade + foto embedded)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
GAME="$ROOT/game"
OUT="$ROOT/deploy/_payloads"
mkdir -p "$OUT"

cd /tmp/tnpm 2>/dev/null || { mkdir -p /tmp/tnpm && cd /tmp/tnpm && npm init -y >/dev/null && npm i esbuild >/dev/null; }
[ -x node_modules/.bin/esbuild ] || npm i esbuild >/dev/null
npx esbuild "$GAME/main.js" --bundle --format=iife --minify --outfile=/tmp/tnpm/bundle.js "--alias:three=$GAME/vendor/three.module.js"

ROOT="$ROOT" GAME="$GAME" OUT="$OUT" python3 - <<'PY'
import os, re, json, base64

d = os.environ['GAME'] + '/'
out = os.environ['OUT'] + '/'
h = open(d + 'index.html').read()
css = open(d + 'style.css').read()
js = open('/tmp/tnpm/bundle.js').read().replace('</script>', '<\\/script>')
h = re.sub(r'<script type="importmap">.*?</script>\n', '', h, flags=re.S)
h = h.replace('<link rel="stylesheet" href="style.css" />', '<style>' + css + '</style>')
web = h.replace('<script type="module" src="main.js"></script>', '<script>' + js + '</script>')

names = ['day', 'night', 'shade']
b64 = {n: base64.b64encode(open(d + 'audio/' + n + '.mp3', 'rb').read()).decode() for n in names}
foto64 = base64.b64encode(open(d + 'assets/foto.glb', 'rb').read()).decode()
emb = (
    '<script>window.LUMEN_AUDIO={'
    + ','.join('%s:"data:audio/mpeg;base64,%s"' % (n, b64[n]) for n in names)
    + '};window.LUMEN_FOTO="data:model/gltf-binary;base64,' + foto64 + '";</script>'
)
open(out + 'lumen-standalone.html', 'w').write(
    h.replace('<script type="module" src="main.js"></script>', emb + '<script>' + js + '</script>')
)

worker = "const HTML = " + json.dumps(web) + """;
export default { async fetch(request, env) { const u = new URL(request.url);
  const A = { '/audio/day.mp3': env.AUDIO_DAY, '/audio/night.mp3': env.AUDIO_NIGHT, '/audio/shade.mp3': env.AUDIO_SHADE }[u.pathname];
  if (A) return A.fetch(request);
  const M = {
    '/audio/music/vale.mp3': env.ASSET_MUSIC_A,
    '/audio/music/first-light.mp3': env.ASSET_MUSIC_A,
    '/audio/music/elder-canopy.mp3': env.ASSET_MUSIC_A,
    '/audio/music/prism-hollow.mp3': env.ASSET_MUSIC_B,
    '/audio/music/sundial-temple.mp3': env.ASSET_MUSIC_B,
    '/audio/music/drifting-isles.mp3': env.ASSET_MUSIC_B,
  }[u.pathname];
  if (M) return M.fetch(request);
  if (u.pathname.startsWith('/audio/music/')) return new Response('not found', { status: 404 });
  if (u.pathname.startsWith('/audio/ambience/') || u.pathname.startsWith('/audio/sfx/')) return env.ASSET_AUDIO.fetch(request);
  if (u.pathname === '/assets/foto.glb') return env.ASSET_FOTO.fetch(request);
  if (u.pathname !== '/' && u.pathname !== '/index.html') return Response.redirect(u.origin + '/', 302);
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } }); } };
"""
open(out + 'deploy-worker.js', 'w').write(worker)

for n in names:
    aw = "const B64 = " + json.dumps(b64[n]) + """;
let BYTES = null;
export default { async fetch(request) {
  if (!BYTES) { const s = atob(B64); BYTES = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) BYTES[i] = s.charCodeAt(i); }
  return new Response(BYTES, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' } }); } };
"""
    ac = "async () => { const code = " + json.dumps(aw) + """;
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-audio-""" + n + """`, body: form });
return { script: 'lumen-audio-""" + n + """', success: r.success, errors: r.errors };
}"""
    open(out + 'deploy-audio-%s.js' % n, 'w').write(ac)
    print('deploy-audio-%s.js bytes' % n, len(ac))

fw = "const B64 = " + json.dumps(foto64) + """;
let BYTES = null;
export default { async fetch(request) {
  if (!BYTES) { const s = atob(B64); BYTES = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) BYTES[i] = s.charCodeAt(i); }
  return new Response(BYTES, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' } }); } };
"""
fc = "async () => { const code = " + json.dumps(fw) + """;
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-asset-foto`, body: form });
return { script: 'lumen-asset-foto', success: r.success, errors: r.errors };
}"""
open(out + 'deploy-asset-foto.js', 'w').write(fc)
print('deploy-asset-foto.js bytes', len(fc), 'worker bytes', len(fw))

code = "async () => { const code = " + json.dumps(worker) + """;
const metadata = { main_module: 'worker.js', compatibility_date: '2026-11-01', bindings: [
  { type: 'service', name: 'AUDIO_DAY', service: 'lumen-audio-day' },
  { type: 'service', name: 'AUDIO_NIGHT', service: 'lumen-audio-night' },
  { type: 'service', name: 'AUDIO_SHADE', service: 'lumen-audio-shade' },
  { type: 'service', name: 'ASSET_AUDIO', service: 'lumen-asset-audio' },
  { type: 'service', name: 'ASSET_MUSIC_A', service: 'lumen-asset-music-a' },
  { type: 'service', name: 'ASSET_MUSIC_B', service: 'lumen-asset-music-b' },
  { type: 'service', name: 'ASSET_FOTO', service: 'lumen-asset-foto' } ] };
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-shade-game`, body: form });
return { success: r.success, id: r.result && r.result.id, errors: r.errors };
}"""
open(out + 'deploy-code.js', 'w').write(code)
print('deploy-code.js bytes', len(code), 'worker bytes', len(worker))
PY

python3 "$ROOT/deploy/build-asset-audio.py"
python3 "$ROOT/deploy/build-asset-music.py"
ls -l "$OUT/lumen-standalone.html"
echo -n "deploy-worker.js gzip bytes: "; gzip -c "$OUT/deploy-worker.js" | wc -c
