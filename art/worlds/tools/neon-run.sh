#!/bin/bash
# usage: neon-run.sh <workdir> <promptfile> <outfile>  — retries on 429/503/quota with backoff
cd "$1"
for i in $(seq 1 30); do
  agy --model=gemini-4-neon-high --dangerously-skip-permissions --print="$(cat "$2")" > "$3" 2>&1
  if grep -qE "RESOURCE_EXHAUSTED|code 429|code 503|quota|UNAVAILABLE" "$3" && [ $(wc -c < "$3") -lt 4000 ]; then
    echo "$(date '+%F %T') neon limit, retry $i: $(grep -o 'Resets in [0-9hms]*' "$3" | head -1)" >> /workspace/lumen-worlds/neon-waits.log
    s=$(grep -o 'Resets in [0-9hms]*' "$3" | head -1 | sed 's/Resets in //'); secs=$(echo "$s" | awk -F'[hms]' '{ if ($0 ~ /h/) print $1*3600+$2*60+$3; else print $1*60+$2 }')
    [ -z "$secs" ] && secs=300; [ "$secs" -lt 120 ] && secs=120; sleep $((secs+60))
  else echo "$(date '+%F %T') done $2" >> /workspace/lumen-worlds/neon-waits.log; exit 0; fi
done
