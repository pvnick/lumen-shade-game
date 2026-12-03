for d in iphone14-portrait pixel7-landscape iphone14-landscape; do node r_cine.mjs $d > ../preview078f108/logs/cine_$d.log 2>&1; done
for d in desktop pixel7-portrait iphone14-portrait iphone14-landscape; do node r_cine.mjs $d skip > ../preview078f108/logs/cineskip_$d.log 2>&1; done
echo ALLDONE > ../preview078f108/logs/cine_all.done
