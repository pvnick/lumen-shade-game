for d in iphone14-portrait pixel7-landscape iphone14-landscape; do node r_cine.mjs $d > ../preview56698f6/logs/cine_$d.log 2>&1; done
for d in desktop pixel7-portrait iphone14-portrait iphone14-landscape; do node r_cine.mjs $d skip > ../preview56698f6/logs/cineskip_$d.log 2>&1; done
echo ALLDONE > ../preview56698f6/logs/cine_all.done
