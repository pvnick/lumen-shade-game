#!/bin/bash
# apply every patch IN ORDER to pristine origin/release-v7, origin/main and origin/v7-terrain; report failures
cd /workspace/lumen-audio-repo
for base in origin/release-v7 origin/main origin/v7-terrain; do
  PD=audio/v7/patches; [ $base = origin/v7-terrain ] && PD=audio/v7/patches/v7-terrain
  T=$(mktemp -d); git archive $base game | tar -x -C $T; (cd $T && git init -q .)
  for p in $PD/*.patch; do
    case "$p" in *0009-*|*0010-*|*0011-*|*0012-*|*0013-*|*0014-*|*0015-*) continue;; esac   # 0009 is l1-orbit; 0010-0012 are origin/main; 0013-0015 are l1-shade-fingers (see below)
    (cd $T && git apply "/workspace/lumen-audio-repo/$p" 2>&1 | head -3 | sed "s|^|[$base] $p: |")
  done
  rm -rf $T
done
# 0007 and 0008 (L1 bell + orbit hooks) are for the grounded-L1 builds that already carry 0001-0006
for base in origin/main origin/v7-terrain; do
  T=$(mktemp -d); git archive $base game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0007-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0007+0008: |")
  rm -rf $T
done
# 0009 (rest duck + music.ambience duck) is against origin/l1-orbit 7714cb6, which already has 0007+0008.
# It patches audio/v7/v7audio.js (the game copy is a symlink into audio/) and game/audio.js.
for base in 7714cb6 origin/l1-orbit; do
  T=$(mktemp -d); git archive $base audio game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0009-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0009: |")
  rm -rf $T
done

# 0010 (Pasture Latch click), 0011 (Clear/Go ticks) and 0012 (orbit beds follow mute) are against current Coder origin/main.
for base in origin/main; do
  T=$(mktemp -d); git archive $base audio game tests/audio-batch1.mjs tests/audio-batch2.mjs | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0010-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0010: |")
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0011-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0011: |")
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0012-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0012: |")
  rm -rf $T
done
# 0013 (L1 shade-finger stir/close/release cues) is against the pre-0013 preview (923870b / c2efc99).
# Current origin/l1-shade-fingers already has 0013 (56698f6 / 078f108).
for base in 923870b c2efc99; do
  T=$(mktemp -d); git archive $base audio game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0013-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0013: |")
  rm -rf $T
done
# 0014 (shade-finger mix pass) is against the pre-0014 preview (078f108). Current tip already has 0014 (ae537b4).
for base in 078f108; do
  T=$(mktemp -d); git archive $base audio game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0014-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0014: |")
  rm -rf $T
done
# 0015 (close-bed duck + shimmer lift) is against current origin/l1-shade-fingers (ae537b4 / tip).
for base in origin/l1-shade-fingers ae537b4; do
  T=$(mktemp -d); git archive $base audio game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0015-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0015: |")
  rm -rf $T
done; echo checked
