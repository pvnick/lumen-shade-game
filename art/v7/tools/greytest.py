# Greyscale test (A1): mean luminance (0-255) in a 9x9 box at each probe, before vs after, plus a 2x2 colour/grey sheet.
import json, sys
from PIL import Image, ImageDraw
meta = json.load(open(sys.argv[1])); before, after, out = sys.argv[2], sys.argv[3], sys.argv[4]
rows = []
ims = {}
for k in (before, after):
    im = Image.open(k).convert('RGB'); g = im.convert('L'); ims[k] = (im, g)
    pr = meta[k]['probes']; row = {}
    for name, (x, y) in pr.items():
        box = [g.getpixel((min(g.width - 1, max(0, x + dx)), min(g.height - 1, max(0, y + dy)))) for dx in range(-4, 5) for dy in range(-4, 5)]
        row[name] = round(sum(box) / len(box))
    rows.append((k, row))
W, H = ims[before][0].size; sheet = Image.new('RGB', (W * 2, H * 2), 'black')
sheet.paste(ims[before][0], (0, 0)); sheet.paste(ims[after][0], (W, 0)); sheet.paste(ims[before][1].convert('RGB'), (0, H)); sheet.paste(ims[after][1].convert('RGB'), (W, H))
d = ImageDraw.Draw(sheet)
for i, (k, _) in enumerate(rows):
    for name, (x, y) in meta[k]['probes'].items():
        for oy in (0, H): d.rectangle([x + i * W - 5, y + oy - 5, x + i * W + 5, y + oy + 5], outline=(255, 60, 60))
d.text((8, 8), 'BEFORE (v6 look)', fill='white'); d.text((W + 8, 8), 'AFTER (v7 umbral walls)', fill='white')
d.text((8, H + 8), 'greyscale', fill='white'); d.text((W + 8, H + 8), 'greyscale', fill='white')
sheet.save(out)
for k, r in rows: print(k.split('/')[-1], r)
