#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v723
export BASE=https://lumen-shade-game.pvnick.workers.dev/ OUT=$V OUT_ROOT=$V
case $1 in
A)
 node death723.mjs > $V/logs/death723.log 2>&1
 for l in 1 2 3 4 5 6 7 8; do SHOTS=$V/shots Q=high node replay723.mjs $l > $V/logs/replay_L${l}_high.log 2>&1; SHOTS=$V/shots Q=mobile node replay723.mjs $l > $V/logs/replay_L${l}_mobile.log 2>&1; done
 echo REPLAY_DONE >> $V/logs/chainA.log ;;
M)
 for d in pixel7-portrait pixel7-landscape iphone14-portrait iphone14-landscape; do OUT_ROOT=$V node mobile723.mjs $d > $V/logs/mobile_$d.log 2>&1; done
 echo MOBILE_DONE >> $V/logs/chainM.log ;;
esac
