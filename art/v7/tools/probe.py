# Print mean greyscale luminance (9x9 box) at every probe of every shot in a shoot_v7 meta json.
import json, sys
from PIL import Image
meta = json.load(open(sys.argv[1]))
for path, r in meta.items():
    g = Image.open(path).convert('L'); row = {}
    for name, (x, y) in (r.get('probes') or {}).items():
        box = [g.getpixel((min(g.width - 1, max(0, x + dx)), min(g.height - 1, max(0, y + dy)))) for dx in range(-4, 5) for dy in range(-4, 5)]
        row[name] = round(sum(box) / len(box))
    print(path.split('/')[-1], row)
