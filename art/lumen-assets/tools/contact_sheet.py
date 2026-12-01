# Rebuild preview/contact_sheet.png from the per-pack shots (2 columns x 4 rows, 800x450 tiles).
from PIL import Image, ImageDraw, ImageFont
P = '/workspace/lumen-assets/preview/'
order = ['scene_vignette', 'vines', 'trees_elder', 'trees', 'foliage', 'village_cottages', 'temple', 'mystic']
W, H, top = 800, 450, 60
S = Image.new('RGB', (W * 2, top + H * 4 + 10), (24, 18, 36)); d = ImageDraw.Draw(S)
try: F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 26); f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except Exception: F = f = ImageFont.load_default()
d.text((14, 16), 'Lumen asset packs: preview (three.js r170, the meshopt GLBs as shipped; polish pass 2026-11-30)', fill=(255, 246, 234), font=F)
for i, n in enumerate(order):
    im = Image.open(P + n + '.png').convert('RGB').resize((W, H)); x, y = (i % 2) * W, top + (i // 2) * H
    S.paste(im, (x, y)); tw = d.textlength(n, font=f); d.rectangle((x + 6, y + 6, x + 18 + tw, y + 34), fill=(30, 20, 50)); d.text((x + 12, y + 8), n, fill=(255, 246, 234), font=f)
S.save(P + 'contact_sheet.png', optimize=True); print('contact_sheet', S.size)
