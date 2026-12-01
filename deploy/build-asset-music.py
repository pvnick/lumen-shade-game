#!/usr/bin/env python3
"""Build Cloudflare Worker payloads for Lumen Audio Batch 2 (per-world day music).

Splits audio/music/*.mp3 across two Workers so each stays well under the 3,000,000-byte limit:
  - lumen-asset-music-a: vale.mp3, first-light.mp3, elder-canopy.mp3
  - lumen-asset-music-b: prism-hollow.mp3, sundial-temple.mp3, drifting-isles.mp3

Each serves /audio/music/<name>.mp3 with audio/mpeg, public cache-control, and CORS *.

Writes under deploy/_payloads/:
  lumen-asset-music-a.worker.js  (raw Worker ES module)
  deploy-asset-music-a.js        (Cloudflare MCP execute payload)
  lumen-asset-music-b.worker.js  (raw Worker ES module)
  deploy-asset-music-b.js        (Cloudflare MCP execute payload)

NOTHING IS DEPLOYED by this script. Fails if any raw worker.js >= 3,000,000 bytes.
"""
import base64
import gzip
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MUSIC_DIR = os.path.join(ROOT, 'audio', 'music')
OUT_DIR = os.path.join(ROOT, 'deploy', '_payloads')
MAX_WORKER_BYTES = 3_000_000

SPLITS = [
    (
        'lumen-asset-music-a',
        'deploy-asset-music-a.js',
        ('vale.mp3', 'first-light.mp3', 'elder-canopy.mp3'),
    ),
    (
        'lumen-asset-music-b',
        'deploy-asset-music-b.js',
        ('prism-hollow.mp3', 'sundial-temple.mp3', 'drifting-isles.mp3'),
    ),
]


def build_worker(worker_name, payload_name, files):
    table = {}
    raw_total = 0

    for fname in files:
        fpath = os.path.join(MUSIC_DIR, fname)
        if not os.path.isfile(fpath):
            print(f'ERROR: missing music file {fpath}', file=sys.stderr)
            sys.exit(1)
        data = open(fpath, 'rb').read()
        raw_total += len(data)
        route = f'/audio/music/{fname}'
        table[route] = base64.b64encode(data).decode('ascii')

    worker = (
        'const FILES = ' + json.dumps(table, separators=(',', ':')) + ';\n'
        'const CACHE = new Map();\n'
        'export default { async fetch(request) {\n'
        '  const p = new URL(request.url).pathname, b64 = FILES[p];\n'
        "  if (!b64) return new Response('not found', { status: 404 });\n"
        '  let b = CACHE.get(p);\n'
        '  if (!b) { const s = atob(b64); b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); CACHE.set(p, b); }\n'
        "  return new Response(b, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'public, max-age=604800, immutable', 'access-control-allow-origin': '*' } });\n"
        '} };\n'
    )

    worker_bytes = worker.encode('utf-8')
    worker_size = len(worker_bytes)
    gz_size = len(gzip.compress(worker_bytes))

    payload = (
        'async () => { const code = ' + json.dumps(worker) + ';\n'
        'const form = new FormData();\n'
        "form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2026-11-01' })], { type: 'application/json' }));\n"
        "form.append('worker.js', new Blob([code], { type: 'application/javascript+module' }), 'worker.js');\n"
        f"const r = await cloudflare.request({{ method: 'PUT', path: `/accounts/${{accountId}}/workers/scripts/{worker_name}`, body: form }});\n"
        f"return {{ script: '{worker_name}', success: r.success, errors: r.errors }};\n"
        '}\n'
    )

    raw_out = os.path.join(OUT_DIR, f'{worker_name}.worker.js')
    payload_out = os.path.join(OUT_DIR, payload_name)
    with open(raw_out, 'wb') as f:
        f.write(worker_bytes)
    with open(payload_out, 'w', encoding='utf-8') as f:
        f.write(payload)

    payload_size = len(payload.encode('utf-8'))
    print(
        f'{worker_name}: files={len(files)} ({", ".join(files)})  '
        f'raw_mp3={raw_total:,} B ({raw_total/1e6:.2f} MB)  '
        f'worker.js={worker_size:,} B ({worker_size/1e6:.2f} MB, gzip={gz_size:,} B)  '
        f'payload={payload_size:,} B ({payload_size/1e6:.2f} MB)'
    )
    if worker_size >= MAX_WORKER_BYTES:
        print(
            f'FAIL: {raw_out} is {worker_size:,} bytes (>= {MAX_WORKER_BYTES:,} byte limit)',
            file=sys.stderr,
        )
        sys.exit(1)


def main():
    if not os.path.isdir(MUSIC_DIR):
        print(f'ERROR: missing directory {MUSIC_DIR}', file=sys.stderr)
        sys.exit(1)
    os.makedirs(OUT_DIR, exist_ok=True)

    assigned = {f for _, _, files in SPLITS for f in files}
    present = {f for f in os.listdir(MUSIC_DIR) if f.endswith('.mp3')}
    unassigned = sorted(present - assigned)
    if unassigned:
        print(f'ERROR: unassigned music files in {MUSIC_DIR}: {unassigned}', file=sys.stderr)
        sys.exit(1)

    for worker_name, payload_name, files in SPLITS:
        build_worker(worker_name, payload_name, files)


if __name__ == '__main__':
    main()
