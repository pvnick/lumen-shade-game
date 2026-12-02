#!/bin/bash
# Mirror v7rc pass artifacts into the playtest branch checkout (PNG -> JPG to keep the repo small).
set -e
S=/workspace/lumen-playtest; D=/workspace/lumen-playtest-git/playtest/v7rc
mkdir -p $D/scripts $D/logs
(cd $S/scripts7 && find . -path ./node_modules -prune -o -type f ! -name package-lock.json ! -type l -print0 | xargs -0 -I{} cp --parents {} $D/scripts/)
cp -r $S/v7rc/logs/. $D/logs/
conv() { # src_dir dst_dir [find-args]
  mkdir -p "$2"; (cd "$1" && find . -type f \( -name '*.json' -o -name '*.md' -o -name '*.txt' -o -name '*.webm' -o -name '*.gif' -o -name '*.mp4' \) -print0 | xargs -0 -I{} cp --parents {} "$2/" 2>/dev/null || true)
  (cd "$1" && find . -type f -name '*.png' "${@:3}" -print0) | while IFS= read -r -d '' f; do o="$2/${f%.png}.jpg"; mkdir -p "$(dirname "$o")"; [ -f "$o" ] && [ "$o" -nt "$1/$f" ] || python3 -c "from PIL import Image;Image.open('$1/$f').convert('RGB').save('$o',quality=84)"; done
}
for k in "$@"; do case $k in
  mobile) conv $S/v7rc/mobile $D/mobile ;;
  shots) conv $S/v7rc/shots $D/shots ;;
  collision) conv $S/v7rc/collision $D/collision ;;
  art) conv $S/v7rc/art $D/art ;;
  flicker) conv $S/v7rc/flicker $D/flicker \( -name 'heat.png' -o -name 'zf_heat.png' -o -name 'mask_*.png' -o -name '000.png' -o -name '001.png' -o -name '002.png' \) ;;
  audio) for a in audio audio2; do mkdir -p $D/$a; cp $S/v7rc/$a/*.json $S/v7rc/$a/*.webm $S/v7rc/$a/*.png $D/$a/ 2>/dev/null || true; done ;;
  annotated) mkdir -p $D/shots-annotated; cp $S/v7rc/shots-annotated/*.jpg $D/shots-annotated/ ;;
  progress) cp $S/PROGRESS.md $D/PROGRESS.md ;;
  report) cp $S/REPORT_v7.0-rc.md /workspace/lumen-playtest-git/playtest/ ;;
  perf) conv $S/v7rc/perf $D/perf ;;
  review) mkdir -p $D/review; cp -r $S/v7rc/review/. $D/review/ ;;
esac; done
