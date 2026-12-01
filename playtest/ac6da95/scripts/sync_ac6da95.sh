#!/bin/bash
# Mirror ac6da95 pass artifacts into the playtest branch checkout (PNG -> JPG to keep the repo small).
set -e
S=/workspace/lumen-playtest; D=/workspace/lumen-playtest-git/playtest/ac6da95
mkdir -p $D/scripts $D/logs
(cd $S/scripts && find . -path ./node_modules -prune -o -type f ! -name package-lock.json -print0 | xargs -0 -I{} cp --parents {} $D/scripts/)
cp -r $S/ac6da95/logs/. $D/logs/
conv() { # src_dir dst_dir [find-args]
  mkdir -p "$2"; (cd "$1" && find . -type f \( -name '*.json' -o -name '*.md' -o -name '*.txt' -o -name '*.webm' -o -name '*.gif' -o -name '*.mp4' \) -print0 | xargs -0 -I{} cp --parents {} "$2/" 2>/dev/null || true)
  (cd "$1" && find . -type f -name '*.png' "${@:3}" -print0) | while IFS= read -r -d '' f; do o="$2/${f%.png}.jpg"; mkdir -p "$(dirname "$o")"; [ -f "$o" ] && [ "$o" -nt "$1/$f" ] || python3 -c "from PIL import Image;Image.open('$1/$f').convert('RGB').save('$o',quality=84)"; done
}
for k in "$@"; do case $k in
  mobile) conv $S/ac6da95/mobile $D/mobile ;;
  shots) conv $S/ac6da95/shots $D/shots ;;
  collision) conv $S/ac6da95/collision $D/collision ;;
  art) conv $S/ac6da95/art $D/art ;;
  flicker) conv $S/ac6da95/flicker $D/flicker \( -name 'heat.png' -o -name 'zf_heat.png' -o -name 'mask_*.png' -o -name '000.png' -o -name '001.png' -o -name '002.png' \) ;;
  audio) for a in audio audio2; do mkdir -p $D/$a; cp $S/ac6da95/$a/*.json $S/ac6da95/$a/*.webm $S/ac6da95/$a/*.png $D/$a/ 2>/dev/null || true; done ;;
  annotated) mkdir -p $D/shots-annotated; cp $S/ac6da95/shots-annotated/*.jpg $D/shots-annotated/ ;;
  report) cp $S/REPORT_ac6da95-art-audio.md /workspace/lumen-playtest-git/playtest/ ;;
  review) mkdir -p $D/review; cp -r $S/ac6da95/review/. $D/review/ ;;
esac; done
