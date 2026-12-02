#!/usr/bin/env python3
"""Build art/worlds/preview/L1_before_after.jpg contact sheet comparing BEFORE vs AFTER grounded L1."""
import os
from PIL import Image, ImageDraw

BEFORE_DIR = "/workspace/lumen-worlds-wt/art/worlds/preview/before"
SHOT_DIR = "/workspace/lumen-worlds-wt/art/worlds/preview/shots"
OUT_PATH = "/workspace/lumen-worlds-wt/art/worlds/preview/L1_before_after.jpg"

TILES = [
    ("BEFORE · Start (Mobile)", os.path.join(BEFORE_DIR, "L1-start-mobile.png")),
    ("AFTER · Start Dawn Shrine (Mobile)", os.path.join(SHOT_DIR, "L1-start-mobile.png")),
    ("AFTER · Start Dawn Shrine (High)", os.path.join(SHOT_DIR, "L1-start-high.png")),
    ("AFTER · Wide Valley Establishing (High)", os.path.join(SHOT_DIR, "L1-wide-high.png")),
    ("AFTER · Act 1 Sightline z=10 -> First Bloom", os.path.join(SHOT_DIR, "L1-sightline-z10-mobile.png")),
    ("AFTER · Act 2 Quiet Rise z=82 (Smudge)", os.path.join(SHOT_DIR, "L1-sightline-z82-mobile.png")),
    ("AFTER · Act 2 Umbral & Clouds (Mobile)", os.path.join(SHOT_DIR, "L1-mid-mobile.png")),
    ("AFTER · Act 3 Two-Sun Basin + EvilTint", os.path.join(SHOT_DIR, "L1-act3-probe-mobile.png")),
    ("AFTER · Act 3 Relight Resolve (First Bloom)", os.path.join(SHOT_DIR, "L1-act3-resolve-mobile.png")),
]

TW, TH = 422, 195
COLS, ROWS = 3, 3
PAD = 8
LABEL_H = 22
W = COLS * TW + (COLS + 1) * PAD
H = ROWS * (TH + LABEL_H) + (ROWS + 1) * PAD

sheet = Image.new("RGB", (W, H), (22, 24, 30))
draw = ImageDraw.Draw(sheet)

for idx, (label, fpath) in enumerate(TILES):
    r, c = divmod(idx, COLS)
    x0 = PAD + c * (TW + PAD)
    y0 = PAD + r * (TH + LABEL_H + PAD)
    draw.rectangle([x0, y0, x0 + TW, y0 + LABEL_H], fill=(34, 38, 48))
    draw.text((x0 + 8, y0 + 5), label, fill=(242, 236, 220))
    if os.path.exists(fpath):
        im = Image.open(fpath).convert("RGB").resize((TW, TH), Image.Resampling.LANCZOS)
        sheet.paste(im, (x0, y0 + LABEL_H))
    else:
        draw.rectangle([x0, y0 + LABEL_H, x0 + TW, y0 + LABEL_H + TH], fill=(60, 30, 30))
        draw.text((x0 + 12, y0 + LABEL_H + 80), f"MISSING: {os.path.basename(fpath)}", fill=(255, 180, 180))

sheet.save(OUT_PATH, quality=88)
print("Saved contact sheet ->", OUT_PATH, f"({os.path.getsize(OUT_PATH)//1024} KB)")
