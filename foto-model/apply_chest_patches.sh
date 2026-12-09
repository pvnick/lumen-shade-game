#!/bin/bash
# Run AFTER a fresh build_foto.py export. Re-applies the chest-ruff smoothing (chest_patches.json, in order) to foto.glb
# so a rebuild does not bring the forward chest tip / shadow notch back. Do NOT run it on an already-patched foto.glb
# (it would smooth twice): the guard below refuses when the file already matches the shipped, patched asset.
set -e
cd "$(dirname "$0")"
PATCHED_SHA=0945a10a60990cc4a7ef42fae6d5f7a639d53527d4a2f84ad991d3736fd93705
IN=${1:-foto.glb}
if [ "$(sha256sum "$IN" | cut -d' ' -f1)" = "$PATCHED_SHA" ]; then echo "chest patches already applied to $IN"; exit 0; fi
python3 - "$IN" <<'PY'
import json, subprocess, sys, shutil, tempfile, os
src = sys.argv[1]; cur = src
tmp = tempfile.mkdtemp()
for i, p in enumerate(json.load(open('chest_patches.json'))):
    p = {k: v for k, v in p.items() if k != 'note'}
    nxt = os.path.join(tmp, f'p{i}.glb')
    subprocess.check_call([sys.executable, 'patch_chest_bump.py', cur, nxt, json.dumps(p)])
    cur = nxt
shutil.copyfile(cur, src); print('chest patches applied to', src)
PY
