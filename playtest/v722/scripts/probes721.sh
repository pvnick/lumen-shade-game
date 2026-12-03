#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v721; export OUT=$V OUT_ROOT=$V BASE=https://lumen-shade-game.pvnick.workers.dev/
for s in cues721 skip721 afterskip721 window721 wallprobe721 loop721 jumpsweep721 splash721 byp721 twosuns721 plan721 lee721 title721; do echo "== $s" ; timeout 900 node $s.mjs > $V/logs/$s.log 2>&1; echo "$s exit $?" >> $V/logs/probes.status; done
echo PROBES_DONE >> $V/logs/probes.status
