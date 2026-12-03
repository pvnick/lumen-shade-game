#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v72; export OUT=$V OUT_ROOT=$V BASE=https://lumen-shade-game.pvnick.workers.dev/
for s in cues72 skip72 afterskip72 window72 wallprobe72 loop72 jumpsweep72 splash72 byp72 twosuns72 plan72 lee72 title72; do echo "== $s" ; timeout 900 node $s.mjs > $V/logs/$s.log 2>&1; echo "$s exit $?" >> $V/logs/probes.status; done
echo PROBES_DONE >> $V/logs/probes.status
