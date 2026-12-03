#!/bin/bash
# Mirror v721 pass artifacts into the playtest branch checkout (PNG -> JPG to keep the repo small).
set -e
S=/workspace/lumen-playtest; D=/workspace/lumen-playtest-git/playtest/v721
mkdir -p $D/scripts $D/logs
(cd $S/scripts7 && find . -path ./node_modules -prune -o -type f ! -name package-lock.json ! -type l -print0 | xargs -0 -I{} cp --parents {} $D/scripts/)
cp -r $S/v721/logs/. $D/logs/
conv() { # src_dir dst_dir [find-args]
  mkdir -p "$2"; (cd "$1" && find . -type f \( -name '*.json' -o -name '*.md' -o -name '*.txt' -o -name '*.webm' -o -name '*.gif' -o -name '*.mp4' \) -print0 | xargs -0 -I{} cp --parents {} "$2/" 2>/dev/null || true)
  (cd "$1" && find . -type f -name '*.png' "${@:3}" -print0) | while IFS= read -r -d '' f; do o="$2/${f%.png}.jpg"; mkdir -p "$(dirname "$o")"; [ -f "$o" ] && [ "$o" -nt "$1/$f" ] || python3 -c "from PIL import Image;Image.open('$1/$f').convert('RGB').save('$o',quality=84)"; done
}
for k in "$@"; do case $k in
  mobile) conv $S/v721/mobile $D/mobile ;;
  shots) conv $S/v721/shots $D/shots ;;
  collision) conv $S/v721/collision $D/collision ;;
  art) conv $S/v721/art $D/art ;;
  flicker) conv $S/v721/flicker $D/flicker \( -name 'heat.png' -o -name 'zf_heat.png' -o -name 'mask_*.png' -o -name '000.png' -o -name '001.png' -o -name '002.png' \) ;;
  audio) for a in audio audio2; do mkdir -p $D/$a; cp $S/v721/$a/*.json $S/v721/$a/*.webm $S/v721/$a/*.png $S/v721/$a/*.py $S/v721/$a/mix.wav $D/$a/ 2>/dev/null || true; done ;;
  annotated) mkdir -p $D/shots-annotated; cp $S/v721/shots-annotated/*.jpg $D/shots-annotated/ ;;
  progress) cp $S/PROGRESS.md $D/PROGRESS.md ;;
  report) cp $S/REPORT_v7.2.1-3189c88.md /workspace/lumen-playtest-git/playtest/ ;;
  l1) mkdir -p $D/l1; cp $S/v721/l1/*.json $D/l1/ ;;
  l1mob) conv $S/v721/l1mob $D/l1mob ;;
  perf) conv $S/v721/perf $D/perf ;;
  review) mkdir -p $D/review; cp -r $S/v721/review/. $D/review/ ;;
esac; done
