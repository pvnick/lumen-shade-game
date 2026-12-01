#!/usr/bin/env python3
"""Build the Cloudflare Worker payload for Lumen Audio Batch 1 (ambience + SFX).

Embeds audio/ambience/*.mp3 and audio/sfx/*.mp3 into a single Worker script
named `lumen-asset-audio` serving:
  /audio/ambience/<name>.mp3
  /audio/sfx/<name>.mp3

Writes:
  deploy/_payloads/lumen-asset-audio.worker.js  (raw Worker ES module)
  deploy/_payloads/deploy-asset-audio.js        (Cloudflare MCP execute payload)

NOTHING IS DEPLOYED by this script. Fails if raw worker.js >= 3,000,000 bytes.
"""
import base64
import gzip
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, 'audio')
OUT_DIR = os.path.join(ROOT, 'deploy', '_payloads')
WORKER_NAME = 'lumen-asset-audio'
MAX_WORKER_BYTES = 3_000_000

DIRS = ('ambience', 'sfx')


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    table = {}
    raw_total = 0
    file_count = 0

    for sub in DIRS:
        folder = os.path.join(AUDIO_DIR, sub)
        if not os.path.isdir(folder):
            print(f'ERROR: missing directory {folder}', file=sys.stderr)
            sys.exit(1)
        for fname in sorted(os.listdir(folder)):
            if not fname.endswith('.mp3'):
                continue
            fpath = os.path.join(folder, fname)
            data = open(fpath, 'rb').read()
            raw_total += len(data)
            file_count += 1
            route = f'/audio/{sub}/{fname}'
            table[route] = base64.b64encode(data).decode('ascii')

    if file_count == 0:
        print('ERROR: no .mp3 files found under audio/ambience or audio/sfx', file=sys.stderr)
        sys.exit(1)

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
        f"const r = await cloudflare.request({{ method: 'PUT', path: `/accounts/${{accountId}}/workers/scripts/{WORKER_NAME}`, body: form }});\n"
        f"return {{ script: '{WORKER_NAME}', success: r.success, errors: r.errors }};\n"
        '}\n'
    )

    raw_out = os.path.join(OUT_DIR, f'{WORKER_NAME}.worker.js')
    payload_out = os.path.join(OUT_DIR, 'deploy-asset-audio.js')
    with open(raw_out, 'wb') as f:
        f.write(worker_bytes)
    with open(payload_out, 'w', encoding='utf-8') as f:
        f.write(payload)

    payload_size = len(payload.encode('utf-8'))
    print(
        f'{WORKER_NAME}: files={file_count}  '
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


if __name__ == '__main__':
    main()
