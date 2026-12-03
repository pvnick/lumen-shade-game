#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v72
for d in pixel7-portrait pixel7-landscape iphone14-portrait iphone14-landscape; do LV=1 PAD=2 TAG=_pad2 OUT_ROOT=$V BASE=https://lumen-shade-game.pvnick.workers.dev/ node mobile72dbg.mjs $d > $V/logs/mobile_pad2_$d.log 2>&1; done
echo PAD_DONE > $V/logs/chainPad.log
