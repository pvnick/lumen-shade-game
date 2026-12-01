# Generates Cloudflare MCP `execute` payloads (same pattern as /workspace/shade-game-deploy/deploy-asset-foto.js) for the
# three asset Workers. NOTHING IS DEPLOYED by this script. Each payload PUTs one Worker that serves several files by path.
#   python3 build-asset-workers.py  ->  deploy-asset-forest.js, deploy-asset-nature.js, deploy-asset-world.js
# Then (integrator, after review): user-Cloudflare execute {"code":"$file:/workspace/lumen-assets/deploy/deploy-asset-<x>.js"}
# and add the service bindings + routes in the main Worker (see INTEGRATION.md §Deploy).
import json, base64, os
W = '/workspace/lumen-assets/web/'
GROUPS = {
  'lumen-asset-forest': ['packs/lumen-trees-elder.glb', 'packs/lumen-temple.glb'] + ['vines/' + f for f in sorted(os.listdir(W + 'vines'))],
  'lumen-asset-nature': ['packs/lumen-trees.glb', 'packs/lumen-foliage.glb'],
  'lumen-asset-world':  ['packs/lumen-village.glb', 'packs/lumen-mystic.glb'],
}
MIME = {'.glb': 'model/gltf-binary', '.webp': 'image/webp'}
for name, files in GROUPS.items():
    table = {('/assets/' + f): [MIME[os.path.splitext(f)[1]], base64.b64encode(open(W + f, 'rb').read()).decode()] for f in files}
    worker = 'const FILES = ' + json.dumps(table) + """;
const CACHE = new Map();
export default { async fetch(request) {
  const p = new URL(request.url).pathname, f = FILES[p];
  if (!f) return new Response('not found', { status: 404 });
  let b = CACHE.get(p); if (!b) { const s = atob(f[1]); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); CACHE.set(p, b); }
  return new Response(b, { headers: { 'content-type': f[0], 'cache-control': 'public, max-age=604800, immutable', 'access-control-allow-origin': '*' } }); } };
"""
    payload = "async () => { const code = " + json.dumps(worker) + """;
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));
form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');
const r = await cloudflare.request({ method: 'PUT', path: `/accounts/${accountId}/workers/scripts/""" + name + """`, body: form });
return { script: '""" + name + """', success: r.success, errors: r.errors };
}"""
    out = f'/workspace/lumen-assets/deploy/deploy-{name.replace("lumen-", "")}.js'
    open(out, 'w').write(payload)
    raw = sum(os.path.getsize(W + f) for f in files)
    print(f'{os.path.basename(out)}  files={len(files)}  raw={raw/1e6:.2f} MB  payload={len(payload)/1e6:.2f} MB')
