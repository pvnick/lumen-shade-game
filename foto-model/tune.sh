#!/bin/bash
cd /workspace/foto-model; rm -f work/t/*.png
/workspace/tools-blender/blender-4.2.23-linux-x64/blender -b work/foto.blend --python tune.py -- "$@" 2>&1 | grep -E "Error|rror|line [0-9]"
N=$(date +%s); COLS=${COLS:-4} python3 sheet.py work/t_sheet_$N.png $(cat work/t/list.txt) && echo work/t_sheet_$N.png
