# Process the Neon (Gemini via Antigravity) vine regenerations in vine-tex/neon2/ with the same
# key / seamless / normal steps as vine_tex.py. Output: neon2/proc/*.png and neon2/web/*.webp (512 px).
import numpy as np
from PIL import Image
exec(open(__file__.replace('vine_tex_neon.py', 'vine_tex.py')).read().split("key('vine_leaves_raw")[0])
D = '/workspace/lumen-assets/vine-tex/neon2/'; W = D + 'web/'
import os; os.makedirs(D + 'proc', exist_ok=True); os.makedirs(W + 'proc', exist_ok=True)
key('vine_leaves.png', 'proc/vine_leaves.png'); key('vine_flowers.png', 'proc/vine_flowers.png')
for n in ['vine_leaves', 'vine_flowers']: os.replace(W + 'proc/' + n + '.webp', W + n + '.webp')
raw = np.asarray(Image.open(D + 'vine_moss.png').convert('RGB')).astype(np.float32)
seam = (np.abs(raw[0] - raw[-1]).mean(), np.abs(raw[:, 0] - raw[:, -1]).mean(), np.abs(raw[0] - raw[1]).mean())
print('moss raw seam err top/bottom %.1f left/right %.1f (neighbour-row baseline %.1f)' % seam)
# Neon's moss already wraps (edge error ~= neighbour-row error), so no cross-fade, which would only ghost it
m = raw; Image.fromarray(m.astype(np.uint8)).save(D + 'proc/vine_moss.png')
Image.fromarray(m.astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(W + 'vine_moss.webp', quality=86, method=6)
normal(m, 'vine_moss_n.webp')
Image.fromarray(np.tile(m.astype(np.uint8), (2, 2, 1))).resize((1024, 1024)).save(D + 'proc/vine_moss_tile2x2_check.jpg', quality=80)
os.rmdir(W + 'proc')
