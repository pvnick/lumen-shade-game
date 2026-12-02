#!/bin/bash
# apply every patch IN ORDER to pristine origin/release-v7, origin/main and origin/v7-terrain; report failures
cd /workspace/lumen-audio-repo
for base in origin/release-v7 origin/main origin/v7-terrain; do
  PD=audio/v7/patches; [ $base = origin/v7-terrain ] && PD=audio/v7/patches/v7-terrain
  T=$(mktemp -d); git archive $base game | tar -x -C $T; (cd $T && git init -q .)
  for p in $PD/*.patch; do
    (cd $T && git apply "/workspace/lumen-audio-repo/$p" 2>&1 | head -3 | sed "s|^|[$base] $p: |")
  done
  rm -rf $T
done
# 0007 and 0008 (L1 bell + orbit hooks) are for the grounded-L1 builds that already carry 0001-0006
for base in origin/main origin/v7-terrain; do
  T=$(mktemp -d); git archive $base game | tar -x -C $T
  (cd $T && git apply --check /workspace/lumen-audio-repo/audio/v7/patches/v7-terrain/0007-*.patch 2>&1 | head -3 | sed "s|^|[$base] 0007+0008: |")
  rm -rf $T
done; echo checked
