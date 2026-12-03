#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v722; export OUT=$V OUT_ROOT=$V BASE=https://lumen-shade-game.pvnick.workers.dev/
for s in cues722 skip722 afterskip722 window722 wallprobe722 loop722 jumpsweep722 splash722 byp722 twosuns722 plan722 lee722 title722; do echo "== $s" ; timeout 900 node $s.mjs > $V/logs/$s.log 2>&1; echo "$s exit $?" >> $V/logs/probes.status; done
echo PROBES_DONE >> $V/logs/probes.status
