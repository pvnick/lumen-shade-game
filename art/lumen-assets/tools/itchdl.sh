#!/bin/bash
# usage: itchdl.sh <creator> <slug> <outdir>  -- free (pay-what-you-want, $0) itch.io download, Standard/non-source uploads
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36"; G=https://$1.itch.io/$2; J=$(mktemp)
tok=$(curl -sA "$UA" -c $J $G | rg -o 'csrf_token" value="[^"]+"' | head -1 | sed 's/.*value="//;s/"$//')
url=$(curl -sA "$UA" -b $J -c $J -X POST --data-urlencode "csrf_token=$tok" $G/download_url | python3 -c "import json,sys;print(json.load(sys.stdin)['url'])")
page=$(curl -sA "$UA" -b $J -c $J "$url"); tok2=$(echo "$page" | rg -o 'csrf_token" value="[^"]+"' | head -1 | sed 's/.*value="//;s/"$//')
echo "$page" | python3 -c "
import re,sys; h=sys.stdin.read()
for m in re.finditer(r'data-upload_id=\"(\d+)\".*?title=\"([^\"]+)\".*?file_size\"><span>([^<]+)', h, re.S): print(m.group(1)+'\t'+m.group(2)+'\t'+m.group(3))" | while IFS=$'\t' read id name size; do
  echo "upload $id $name $size"
  if echo "$name" | rg -qi "source|unity|unreal|godot|fbx|obj"; then echo " skip"; continue; fi
  f=$(curl -sA "$UA" -b $J -H "Referer: $url" --data-urlencode "csrf_token=$tok2" "$G/file/$id?source=game_download" | python3 -c "import json,sys;print(json.load(sys.stdin)['url'])")
  curl -sL "$f" -o "$3/$name"; ls -la "$3/$name"
done
