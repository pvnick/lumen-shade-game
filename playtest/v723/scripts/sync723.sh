#!/bin/bash
# Mirror v723 pass artifacts into the playtest branch checkout (PNG -> JPG to keep the repo small).
set -e
S=/workspace/lumen-playtest; D=/workspace/lumen-playtest-git/playtest/v723
mkdir -p $D/scripts $D/logs
(cd $S/scripts7 && find . -path ./node_modules -prune -o -type f ! -name package-lock.json ! -type l -print0 | xargs -0 -I{} cp --parents {} $D/scripts/)
cp -r $S/v723/logs/. $D/logs/
conv() { # src_dir dst_dir [find-args]
  mkdir -p "$2"; (cd "$1" && find . -type f \( -name '*.json' -o -name '*.md' -o -name '*.txt' -o -name '*.webm' -o -name '*.gif' -o -name '*.mp4' \) -print0 | xargs -0 -I{} cp --parents {} "$2/" 2>/dev/null || true)
  (cd "$1" && find . -type f -name '*.png' "${@:3}" -print0) | while IFS= read -r -d '' f; do o="$2/${f%.png}.jpg"; mkdir -p "$(dirname "$o")"; [ -f "$o" ] && [ "$o" -nt "$1/$f" ] || python3 -c "from PIL import Image;Image.open('$1/$f').convert('RGB').save('$o',quality=84)"; done
}
for k in "$@"; do case $k in
  mobile) conv $S/v723/mobile $D/mobile ;;
  shots) conv $S/v723/shots $D/shots ;;
  collision) conv $S/v723/collision $D/collision ;;
  art) conv $S/v723/art $D/art ;;
  flicker) conv $S/v723/flicker $D/flicker \( -name 'heat.png' -o -name 'zf_heat.png' -o -name 'mask_*.png' -o -name '000.png' -o -name '001.png' -o -name '002.png' \) ;;
  audio) for a in audio audio2; do mkdir -p $D/$a; cp $S/v723/$a/*.json $S/v723/$a/*.py $D/$a/ 2>/dev/null || true; done ;;
  annotated) mkdir -p $D/shots-annotated; cp $S/v723/shots-annotated/*.jpg $D/shots-annotated/ ;;
  progress) cp $S/PROGRESS.md $D/PROGRESS.md ;;
  report) cp $S/REPORT_v7.2.3-13e1a08.md /workspace/lumen-playtest-git/playtest/ ;;
  l1) mkdir -p $D/l1; cp $S/v723/l1/*.json $D/l1/ ;;
  l1mob) conv $S/v723/l1mob $D/l1mob ;;
  perf) conv $S/v723/perf $D/perf ;;
  gfx) conv $S/v723/gfx $D/gfx ! -path './[pi]*/pulse_*' ! -path './beam/*' ;;
  review) mkdir -p $D/review; cp -r $S/v723/review/. $D/review/ ;;
esac; done
