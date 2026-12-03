L=../preview6d95468/logs
export V=6d95468
node r_stamp.mjs > $L/stamp.json 2>&1
for per in slow normal curious; do ( for s in 1 2 3 4 5 6; do node r_qcurious.mjs pixel7-portrait $s $per >> $L/personas_$per.log 2>&1; done; echo done > $L/personas_$per.done ) & done
( for d in desktop pixel7-portrait iphone14-portrait pixel7-landscape iphone14-landscape; do node r_cine.mjs $d > $L/cine_$d.log 2>&1; done
for d in desktop pixel7-portrait iphone14-portrait iphone14-landscape; do node r_cine.mjs $d skip > $L/cineskip_$d.log 2>&1; done
node r_once.mjs desktop > $L/once_desktop.log 2>&1; node r_once.mjs pixel7-portrait > $L/once_p7.log 2>&1
node r_stones.mjs desktop > $L/stones_desktop.log 2>&1; node r_stones.mjs pixel7-portrait > $L/stones_pixel7-portrait.log 2>&1
for d in desktop pixel7-portrait iphone14-landscape; do node r_camtrunk.mjs $d > $L/camtrunk_$d.log 2>&1; done
node r_camwalk.mjs desktop > $L/camwalk_desktop.log 2>&1; node r_camwalk.mjs pixel7-portrait > $L/camwalk_p7.log 2>&1
for d in desktop pixel7-portrait iphone14-landscape; do node r_lastoak.mjs $d > $L/lastoak_$d.log 2>&1; done
echo a > $L/chainA.done ) &
( node r_qlod.mjs > $L/lod.log 2>&1
node r_qcam.mjs desktop > $L/qcam_desktop.log 2>&1; node r_qcam.mjs pixel7-portrait > $L/qcam_pixel7-portrait.log 2>&1
node r_qpshots.mjs desktop > $L/gfx_desktop.log 2>&1; node r_qpshots.mjs pixel7-portrait > $L/gfx_p7.log 2>&1
node r_linger.mjs > $L/linger.log 2>&1
node r_qtour.mjs desktop > $L/tour_desktop.log 2>&1; node r_qtour.mjs pixel7-portrait > $L/tour_p7.log 2>&1
for d in desktop pixel7-portrait iphone14-portrait pixel7-landscape iphone14-landscape; do node r_prompt.mjs $d > $L/prompt_$d.log 2>&1; done
node r_collide.mjs desktop > $L/collide_desktop.log 2>&1; node r_collide.mjs pixel7-portrait > $L/collide_p7.log 2>&1; node r_collide.mjs iphone14-landscape > $L/collide_ip14l.log 2>&1
node r_stones_spine.mjs pixel7-portrait > $L/stones_spine_p7.log 2>&1
echo b > $L/chainB.done ) &
wait
bash run_live_replay.sh
