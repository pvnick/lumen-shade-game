#!/bin/bash
# Lumen release build: bundles game/main.js (levels, solver, audio, sfx, foto, art pack loader)
# as an ES module (top-level await for art packs). Packs are not inlined; standalone skips
# pack load and uses procedural visuals. Emits local Cloudflare MCP execute payloads
# (NOTHING IS DEPLOYED):
#   - deploy-audio-{day,night,shade}.js  (lumen-audio-{day,night,shade} -> /audio/{day,night,shade}.mp3)
#   - deploy-asset-foto.js               (lumen-asset-foto -> /assets/foto.glb)
#   - deploy-asset-forest/nature/world   (built separately by art/lumen-assets/deploy/build-asset-workers.py)
#   - deploy-asset-audio.js              (lumen-asset-audio -> /audio/ambience/*, /audio/sfx/*)
#   - deploy-asset-music-{a,b}.js        (lumen-asset-music-{a,b} -> /audio/music/*)
#   - deploy-code.js + deploy-worker.js  (lumen-shade-game main Worker)
#   - lumen-standalone.html
set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$SCRIPT_DIR/../game/main.js" ]; then
  ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
  GAME="$ROOT/game"
  OUT="$SCRIPT_DIR/_payloads"
else
  # copy living in /workspace/shade-game-deploy
  ROOT="${LUMEN_REPO:-/workspace/lumen-repo}"
  GAME="${SHADE_GAME:-/workspace/shade-game}"
  OUT="${SHADE_DEPLOY:-$SCRIPT_DIR}"
fi
mkdir -p "$OUT"

cd "$ROOT"
[ -d node_modules ] || npm install >/dev/null
# Release channel: version/commit stamp injected at build time; Feel Tuner + ?variant= compiled out.
mkdir -p /tmp/tnpm && node "$ROOT/scripts/build.mjs" --release --outfile=/tmp/tnpm/bundle.js

ROOT="$ROOT" GAME="$GAME" OUT="$OUT" python3 - <<'PY'
import os, re, json, base64

d = os.environ['GAME'] + '/'
out = os.environ['OUT'] + '/'
h = open(d + 'index.html').read()
css = open(d + 'style.css').read()
mcss = open(d + 'mobile.css').read() if os.path.exists(d + 'mobile.css') else ''
js = open('/tmp/tnpm/bundle.js').read().replace('</script>', '<\\/script>')
h = re.sub(r'<script type="importmap">.*?</script>\n', '', h, flags=re.S)
h = h.replace('<link rel="stylesheet" href="style.css" />', '<style>' + css + '</style>')
h = h.replace('<link rel="stylesheet" href="mobile.css" />', ('<style>' + mcss + '</style>') if mcss else '')
web = h.replace('<script type="module" src="main.js"></script>', '<script type="module">' + js + '</script>')

names = ['day', 'night', 'shade']
b64 = {n: base64.b64encode(open(d + 'audio/' + n + '.mp3', 'rb').read()).decode() for n in names}
foto64 = base64.b64encode(open(d + 'assets/foto.glb', 'rb').read()).decode()
# v8.0.15: Style A puzzle-kit skins ship live (src/v7/prop-skins.ts loads /assets/props/a/<Prop>.glb); small, inlined here
import os as _os
props64 = {'/assets/props/a/' + n: base64.b64encode(open(d + 'assets/props/a/' + n, 'rb').read()).decode() for n in sorted(_os.listdir(d + 'assets/props/a')) if n.endswith('.glb')}
print('live props glbs', sorted(props64))
emb = (
    '<script>window.LUMEN_AUDIO={'
    + ','.join('%s:"data:audio/mpeg;base64,%s"' % (n, b64[n]) for n in names)
    + '};window.LUMEN_FOTO="data:model/gltf-binary;base64,' + foto64 + '";</script>'
)
open(out + 'lumen-standalone.html', 'w').write(
    h.replace('<script type="module" src="main.js"></script>', emb + '<script type="module">' + js + '</script>')
)

worker = "const HTML = " + json.dumps(web) + ";\nconst PROPS = " + json.dumps(props64) + """;
const PROPS_BYTES = {};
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
  if (u.pathname.startsWith('/assets/v7/') || u.pathname.startsWith('/audio/v7/') || u.pathname.startsWith('/assets/worlds/tex/')) return env.ASSET_V7.fetch(request);
  if (u.pathname === '/assets/foto.glb') return env.ASSET_FOTO.fetch(request);
  const AP = { 'lumen-trees-elder.glb': 'ASSET_FOREST', 'lumen-temple.glb': 'ASSET_FOREST', 'lumen-trees.glb': 'ASSET_NATURE',
    'lumen-foliage.glb': 'ASSET_NATURE', 'lumen-village.glb': 'ASSET_WORLD', 'lumen-mystic.glb': 'ASSET_WORLD' };
  if (u.pathname.startsWith('/assets/vines/')) return env.ASSET_FOREST.fetch(request);
  if (u.pathname.startsWith('/assets/packs/')) { const b = AP[u.pathname.slice(14)]; if (b) return env[b].fetch(request); return env.ASSET_V7.fetch(request); }
  if (PROPS[u.pathname]) { let by = PROPS_BYTES[u.pathname]; if (!by) { const s = atob(PROPS[u.pathname]); by = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) by[i] = s.charCodeAt(i); PROPS_BYTES[u.pathname] = by; } return new Response(by, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=300' } }); }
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
  { type: 'service', name: 'ASSET_FOTO', service: 'lumen-asset-foto' },
  { type: 'service', name: 'ASSET_FOREST', service: 'lumen-asset-forest' },
  { type: 'service', name: 'ASSET_NATURE', service: 'lumen-asset-nature' },
  { type: 'service', name: 'ASSET_WORLD', service: 'lumen-asset-world' },
  { type: 'service', name: 'ASSET_AUDIO', service: 'lumen-asset-audio' },
  { type: 'service', name: 'ASSET_MUSIC_A', service: 'lumen-asset-music-a' },
  { type: 'service', name: 'ASSET_MUSIC_B', service: 'lumen-asset-music-b' },
  { type: 'service', name: 'ASSET_V7', service: 'lumen-asset-v7' } ] };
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
python3 "$ROOT/art/v7/deploy/build-asset-v7-worker.py"
cp "$ROOT/art/v7/deploy/deploy-asset-v7.js" "$OUT/deploy-asset-v7.js"
ls -l "$OUT/lumen-standalone.html" "$OUT/deploy-asset-v7.js"
echo -n "deploy-worker.js gzip bytes: "; gzip -c "$OUT/deploy-worker.js" | wc -c
