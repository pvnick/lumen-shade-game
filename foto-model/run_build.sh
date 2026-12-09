#!/bin/bash
# Full rebuild + quick preview renders
B=/workspace/tools-blender/blender-4.2.23-linux-x64/blender
cd /workspace/foto-model
$B -b --python build_foto.py 2>&1 | grep -E "STATS|ACTION|Error|rror|unweighted"
./apply_chest_patches.sh foto.glb   # chest-ruff smoothing is a post-build patch (see chest_patches.json); without it the forward tip comes back
if [ "$1" != "noquick" ]; then
$B -b work/foto.blend --python render_previews.py -- quick 2>&1 | grep -E "Error|rror"
python3 sheet.py work/q_sheet1.png work/q/foto_34_front.png work/q/foto_portrait.png work/q/foto_side.png work/q/foto_back34.png && COLS=5 python3 sheet.py work/q_sheet2.png work/q/action_*.png
fi
