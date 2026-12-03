# Generates the Cloudflare MCP `execute` payload for a NEW 4th asset Worker, lumen-asset-v7 (same pattern as
# art/lumen-assets/deploy/build-asset-workers.py). NOTHING IS DEPLOYED by this script.
#   python3 build-asset-v7-worker.py   ->  deploy-asset-v7.js (gitignored)
# Why a new split: lumen-asset-world is already at ~2.9 MB of the 3 MB limit, so v7 art does not go into the existing three.
# Routes: /assets/v7/*  ->  service binding ASSET_V7 -> lumen-asset-v7  (see docs/V7_ART_INTEGRATION.md §Deploy).
# v7fx.js is NOT served from here: copy it into game/assets/v7/ so esbuild bundles it with the game.
import json, base64, os
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE, '..', 'web') + '/'
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
FILES = ['lumen-v7.glb', 'umbral_ink.webp', 'counter_sun_corona.webp', 'sun_flame.webp']
MIME = {'.glb': 'model/gltf-binary', '.webp': 'image/webp', '.mp3': 'audio/mpeg'}
name = 'lumen-asset-v7'
table = {('/assets/v7/' + f): [MIME[os.path.splitext(f)[1]], base64.b64encode(open(W + f, 'rb').read()).decode()] for f in FILES}
raw = sum(os.path.getsize(W + f) for f in FILES)
# v7.1: grounded-L1 terrain ground textures (game/assets/worlds/tex/*.webp) -> /assets/worlds/tex/*
tex_dir = os.path.join(ROOT, 'game', 'assets', 'worlds', 'tex')
if os.path.isdir(tex_dir):
    for fn in sorted(os.listdir(tex_dir)):
        if fn.endswith('.webp'):
            fp = os.path.join(tex_dir, fn)
            table['/assets/worlds/tex/' + fn] = [MIME['.webp'], base64.b64encode(open(fp, 'rb').read()).decode()]
            raw += os.path.getsize(fp)
# v7.2: L1 orbit art packs -> /assets/packs/*.glb (the six shared packs stay on forest/nature/world)
L1_PACKS = ['Gate_Pasture', 'Gate_Sluice', 'Cloud_Puff', 'Fence_Meadow', 'Log_Oak', 'Hedge_Row', 'Cloud_Bank']
packs_dir = os.path.join(ROOT, 'game', 'assets', 'packs')
for n in L1_PACKS:
    fp = os.path.join(packs_dir, n + '.glb')
    if os.path.isfile(fp):
        table['/assets/packs/' + n + '.glb'] = [MIME['.glb'], base64.b64encode(open(fp, 'rb').read()).decode()]
        raw += os.path.getsize(fp)
audio_v7 = os.path.join(ROOT, 'audio', 'v7')
if os.path.isdir(audio_v7):
    for sub in ('', 'sfx'):
        d = os.path.join(audio_v7, sub) if sub else audio_v7
        if not os.path.isdir(d): continue
        for fn in sorted(os.listdir(d)):
            if not fn.endswith('.mp3'): continue
            fp = os.path.join(d, fn)
            route = f'/audio/v7/{sub}/{fn}' if sub else f'/audio/v7/{fn}'
            table[route] = [MIME['.mp3'], base64.b64encode(open(fp, 'rb').read()).decode()]
            raw += os.path.getsize(fp)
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
out = os.path.join(HERE, 'deploy-asset-v7.js'); open(out, 'w').write(payload)
print(f'{os.path.basename(out)}  files={len(table)}  raw={raw/1e6:.3f} MB  payload={len(payload)/1e6:.3f} MB  (limit 3 MB)')
assert len(payload) < 3e6
