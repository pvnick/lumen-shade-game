#!/usr/bin/env python3
# Heat map of A-B-A flicker (sum of osc over triplets) over the first frame, plus a strip of consecutive frames.
# Usage: python3 scripts/flicker-heat.py <dir> <out-prefix> [strip_n=8] [scale=0.5]
import sys, os
import numpy as np
from PIL import Image
d, pre = sys.argv[1], sys.argv[2]
n = int(sys.argv[3]) if len(sys.argv) > 3 else 8
sc = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
fs = sorted(f for f in os.listdir(d) if f.endswith('.png'))
ims = [Image.open(os.path.join(d, f)).convert('RGB') for f in fs]
L = [np.asarray(i.convert('L'), dtype=np.float32) for i in ims]
acc = np.zeros_like(L[0])
for i in range(len(L) - 2):
    d1 = L[i + 1] - L[i]; d2 = L[i + 2] - L[i + 1]
    acc += np.where(d1 * d2 < 0, np.minimum(np.abs(d1), np.abs(d2)), 0)
h = np.clip(acc / max(1, len(L) - 2) * 6, 0, 255).astype(np.uint8)
base = np.asarray(ims[0], dtype=np.float32) * 0.45
base[..., 0] = np.clip(base[..., 0] + h, 0, 255)
Image.fromarray(base.astype(np.uint8)).save(pre + '-heat.jpg', quality=85)
w, hh = ims[0].size
tw, th = int(w * sc), int(hh * sc)
cols = 4
rows = (min(n, len(ims)) + cols - 1) // cols
strip = Image.new('RGB', (tw * cols, th * rows))
for k, im in enumerate(ims[:n]):
    strip.paste(im.resize((tw, th)), ((k % cols) * tw, (k // cols) * th))
strip.save(pre + '-strip.jpg', quality=82)
