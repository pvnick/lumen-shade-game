import sys, glob
from PIL import Image
files = sys.argv[2:]; out = sys.argv[1]
ims = [Image.open(f).convert('RGB') for f in files]
cols = min(len(ims), int(__import__('os').environ.get('COLS', 4))); rows = (len(ims) + cols - 1) // cols
w, h = ims[0].size; S = Image.new('RGB', (w * cols, h * rows))
for i, im in enumerate(ims): S.paste(im.resize((w, h)), ((i % cols) * w, (i // cols) * h))
S.save(out)
