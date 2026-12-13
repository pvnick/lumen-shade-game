#!/usr/bin/env python3
# Flicker metric over a folder of consecutive PNG frames (from capture-flicker.mjs).
#   osc  = mean over pixels and frame triplets of min(|b-a|, |c-b|) where the two changes have opposite sign
#          (A-B-A flicker; smooth motion changes one way and scores ~0). Luma 0-255, lower 70% of the frame (ground).
#   diff = mean |frame(i+1) - frame(i)| luma in the same region (only meaningful when nothing moves).
#   hot  = % of pixels whose osc > 12 in at least one triplet.
# Usage: python3 scripts/flicker-metric.py <dir> [<dir> ...]   -> prints one JSON line per dir
import sys, os, json
import numpy as np
from PIL import Image
def load(d):
    fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
    out = []
    for f in fs:
        a = np.asarray(Image.open(os.path.join(d, f)).convert('L'), dtype=np.float32)
        h = a.shape[0]
        out.append(a[int(h * 0.3):, :])
    return out
for d in sys.argv[1:]:
    fr = load(d)
    if len(fr) < 3:
        continue
    osc = []; diff = []; hot = np.zeros_like(fr[0], dtype=bool)
    for i in range(len(fr) - 1):
        diff.append(float(np.abs(fr[i + 1] - fr[i]).mean()))
    for i in range(len(fr) - 2):
        d1 = fr[i + 1] - fr[i]; d2 = fr[i + 2] - fr[i + 1]
        o = np.where(d1 * d2 < 0, np.minimum(np.abs(d1), np.abs(d2)), 0)
        osc.append(float(o.mean())); hot |= o > 12
    print(json.dumps({'dir': d, 'osc': round(float(np.mean(osc)), 3), 'oscMax': round(float(np.max(osc)), 3), 'diff': round(float(np.mean(diff)), 3), 'hotPct': round(float(hot.mean() * 100), 3), 'frames': len(fr)}))
