#!/bin/bash
cd /workspace/lumen-playtest/scripts7
V=/workspace/lumen-playtest/v721
for pad in 4 6; do for d in pixel7-portrait pixel7-landscape iphone14-portrait iphone14-landscape; do LV=1 PAD=$pad TAG=_pad$pad OUT_ROOT=$V BASE=https://lumen-shade-game.pvnick.workers.dev/ node mobile721dbg.mjs $d > $V/logs/mobile_pad${pad}_$d.log 2>&1; done; done
echo PAD_DONE > $V/logs/chainPad.log
