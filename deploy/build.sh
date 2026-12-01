#!/bin/bash
# Lumen v6.1: main.js imports levels.js (puzzle mazes) and solver.js; esbuild bundles them as an ES module (top-level await for art packs). Packs are not inlined; the standalone build skips pack load and uses procedural visuals.
# Rebuild lumen-standalone.html (audio embedded as data: URIs) and the Cloudflare MCP execute payload
# (deploy-code.js) that PUTs three audio Workers + the Foto model Worker (lumen-asset-foto, deploy-asset-foto.js, serves /assets/foto.glb) (lumen-audio-day/night/shade, deploy-audio-*.js) and the main Worker, which serves /audio/*.mp3 through service bindings, and PUTs the Worker "lumen-shade-game".
set -e
cd /tmp/tnpm 2>/dev/null || { mkdir -p /tmp/tnpm && cd /tmp/tnpm && npm init -y >/dev/null && npm i esbuild >/dev/null; }
[ -x node_modules/.bin/esbuild ] || npm i esbuild >/dev/null
npx esbuild /workspace/shade-game/main.js --bundle --format=esm --minify --outfile=/tmp/tnpm/bundle.js --alias:three=/workspace/shade-game/vendor/three.module.js
python3 - <<'PY'
import re, json, base64, hashlib
d='/workspace/shade-game/'
h=open(d+'index.html').read(); css=open(d+'style.css').read()
js=open('/tmp/tnpm/bundle.js').read().replace('</script>','<\\/script>')
h=re.sub(r'<script type="importmap">.*?</script>\n','',h,flags=re.S)
h=h.replace('<link rel="stylesheet" href="style.css" />','<style>'+css+'</style>')
web=h.replace('<script type="module" src="main.js"></script>','<script type="module">'+js+'</script>')
names=['day','night','shade']
b64={n:base64.b64encode(open(d+'audio/'+n+'.mp3','rb').read()).decode() for n in names}
foto64=base64.b64encode(open(d+'assets/foto.glb','rb').read()).decode()
emb='<script>window.LUMEN_AUDIO={'+','.join('%s:"data:audio/mpeg;base64,%s"'%(n,b64[n]) for n in names)+'};window.LUMEN_FOTO="data:model/gltf-binary;base64,'+foto64+'";</script>'
open(d+'lumen-standalone.html','w').write(h.replace('<script type="module" src="main.js"></script>',emb+'<script type="module">'+js+'</script>'))
worker="const HTML = "+json.dumps(web)+""";
export default { async fetch(request, env) { const u = new URL(request.url);
  const A = { '/audio/day.mp3': env.AUDIO_DAY, '/audio/night.mp3': env.AUDIO_NIGHT, '/audio/shade.mp3': env.AUDIO_SHADE }[u.pathname];
  if (A) return A.fetch(request);
  if (u.pathname === '/assets/foto.glb') return env.ASSET_FOTO.fetch(request);
  const AP = { 'lumen-trees-elder.glb': 'ASSET_FOREST', 'lumen-temple.glb': 'ASSET_FOREST', 'lumen-trees.glb': 'ASSET_NATURE',
    'lumen-foliage.glb': 'ASSET_NATURE', 'lumen-village.glb': 'ASSET_WORLD', 'lumen-mystic.glb': 'ASSET_WORLD' };
  if (u.pathname.startsWith('/assets/vines/')) return env.ASSET_FOREST.fetch(request);
  if (u.pathname.startsWith('/assets/packs/')) { const b = AP[u.pathname.slice(14)]; if (b) return env[b].fetch(request); }
  if (u.pathname !== '/' && u.pathname !== '/index.html') return Response.redirect(u.origin + '/', 302);
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } }); } };
"""
open('/workspace/shade-game-deploy/deploy-worker.js','w').write(worker)
for n in names:
    aw="const B64 = "+json.dumps(b64[n])+""";
let BYTES = null;
export default { async fetch(request) {
  if (!BYTES) { const s = atob(B64); BYTES = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) BYTES[i] = s.charCodeAt(i); }
  return new Response(BYTES, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' } }); } };
"""
    ac="async () => { const code = "+json.dumps(aw)+""";
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-audio-"""+n+"""`, body: form });
return { script: 'lumen-audio-"""+n+"""', success: r.success, errors: r.errors };
}"""
    open('/workspace/shade-game-deploy/deploy-audio-%s.js'%n,'w').write(ac)
    print('deploy-audio-%s.js bytes'%n, len(ac))
fw="const B64 = "+json.dumps(foto64)+""";
let BYTES = null;
export default { async fetch(request) {
  if (!BYTES) { const s = atob(B64); BYTES = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) BYTES[i] = s.charCodeAt(i); }
  return new Response(BYTES, { headers: { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*' } }); } };
"""
fc="async () => { const code = "+json.dumps(fw)+""";
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-asset-foto`, body: form });
return { script: 'lumen-asset-foto', success: r.success, errors: r.errors };
}"""
open('/workspace/shade-game-deploy/deploy-asset-foto.js','w').write(fc)
print('deploy-asset-foto.js bytes', len(fc), 'worker bytes', len(fw))
code="async () => { const code = "+json.dumps(worker)+""";
const metadata = { main_module: 'worker.js', compatibility_date: '2026-11-01', bindings: [
  { type: 'service', name: 'AUDIO_DAY', service: 'lumen-audio-day' },
  { type: 'service', name: 'AUDIO_NIGHT', service: 'lumen-audio-night' },
  { type: 'service', name: 'AUDIO_SHADE', service: 'lumen-audio-shade' },
  { type: 'service', name: 'ASSET_FOTO', service: 'lumen-asset-foto' },
  { type: 'service', name: 'ASSET_FOREST', service: 'lumen-asset-forest' },
  { type: 'service', name: 'ASSET_NATURE', service: 'lumen-asset-nature' },
  { type: 'service', name: 'ASSET_WORLD', service: 'lumen-asset-world' } ] };
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/lumen-shade-game`, body: form });
return { success: r.success, id: r.result && r.result.id, errors: r.errors };
}"""
open('/workspace/shade-game-deploy/deploy-code.js','w').write(code)
print('deploy-code.js bytes', len(code), 'worker bytes', len(worker))
PY
ls -l /workspace/shade-game/lumen-standalone.html; gzip -c /workspace/shade-game-deploy/deploy-worker.js | wc -c
