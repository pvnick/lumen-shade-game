L=../preview56a7053/logs
export BASE=https://lumen-shade-game-preview.pvnick.workers.dev/
Q=high SHOTS=/workspace/lumen-playtest/preview56a7053/shots node r_replay.mjs 1 25 > $L/replay_desktop.log 2>&1
Q=mobile SHOTS=/workspace/lumen-playtest/preview56a7053/shots/touch node r_replayT.mjs 1 25 > $L/replay_touch_p7.log 2>&1
echo done > $L/replay.done
