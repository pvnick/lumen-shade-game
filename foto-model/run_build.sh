#!/bin/bash
# Full rebuild + quick preview renders
B=/workspace/tools-blender/blender-4.2.23-linux-x64/blender
cd "$(dirname "$0")"
$B -b --python build_foto.py 2>&1 | grep -E "STATS|ACTION|Error|rror|unweighted"
$B -b --python check_chest_profile.py -- foto.glb 2>&1 | grep -E "CHEST_PROFILE|PROTRUDE ALL|rror"   # no forward chest point in any action frame
if [ "$1" != "noquick" ]; then
$B -b work/foto.blend --python render_previews.py -- quick 2>&1 | grep -E "Error|rror"
python3 sheet.py work/q_sheet1.png work/q/foto_34_front.png work/q/foto_portrait.png work/q/foto_side.png work/q/foto_back34.png && COLS=5 python3 sheet.py work/q_sheet2.png work/q/action_*.png
fi
