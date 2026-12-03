#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v713
export BASE=https://lumen-shade-game.pvnick.workers.dev/ OUT=$V
case $1 in
A)
 node retest713.mjs > $V/logs/retest713.log 2>&1
 node death713.mjs > $V/logs/death713.log 2>&1
 for l in 1 2 3 4 5 6 7 8; do SHOTS=$V/shots Q=high node replay713.mjs $l > $V/logs/replay_L${l}_high.log 2>&1; SHOTS=$V/shots Q=mobile node replay713.mjs $l > $V/logs/replay_L${l}_mobile.log 2>&1; done
 echo REPLAY_DONE >> $V/logs/chainA.log ;;
B)
 OUT_ROOT=$V Q=high node collision713.mjs > $V/logs/collision_desktop.log 2>&1
 OUT_ROOT=$V Q=mobile MOBILE=1 node collision713.mjs > $V/logs/collision_mobile.log 2>&1
 echo COLL_DONE >> $V/logs/chainB.log ;;
M)
 for d in pixel7-portrait pixel7-landscape iphone14-portrait iphone14-landscape; do OUT_ROOT=$V node mobile713.mjs $d > $V/logs/mobile71_$d.log 2>&1; done
 echo MOBILE_DONE >> $V/logs/chainM.log ;;
esac
