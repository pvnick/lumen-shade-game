#!/usr/bin/env python3
"""Convert Neon-generated terrain PNGs into tileable 512x512 WebP textures in art/terrain/web/tex/."""
import os
import sys
from PIL import Image

ROOT = "/workspace/lumen-worlds-wt"
SRC_DIR = os.path.join(ROOT, "art/terrain/tex-src")
OUT_DIR = os.path.join(ROOT, "art/terrain/web/tex")
NAMES = [
    "meadow_grass",
    "meadow_path",
    "path_flagstone",
    "bank_earth",
    "moss_clover",
]
SIZE = 512
QUALITY = 82


def edge_seam_delta(im):
    px = im.convert("RGB").load()
    w, h = im.size
    dh = sum(
        abs(px[0, y][c] - px[w - 1, y][c]) for y in range(h) for c in range(3)
    ) / (h * 3)
    dv = sum(
        abs(px[x, 0][c] - px[x, h - 1][c]) for x in range(w) for c in range(3)
    ) / (w * 3)
    return round(dh, 2), round(dv, 2)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total_bytes = 0
    for name in NAMES:
        src = os.path.join(SRC_DIR, f"{name}.png")
        dst = os.path.join(OUT_DIR, f"{name}.webp")
        if not os.path.exists(src):
            print(f"MISSING: {src}", file=sys.stderr)
            sys.exit(1)
        im = Image.open(src).convert("RGB")
        im_res = im.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
        im_res.save(dst, "WEBP", quality=QUALITY, method=6)
        sz = os.path.getsize(dst)
        total_bytes += sz
        g = im_res.convert("L")
        mean_l = sum(g.getdata()) / (SIZE * SIZE)
        dh, dv = edge_seam_delta(im_res)
        print(
            f"{name}.webp: {SIZE}x{SIZE} | {sz/1024:.1f} KB | meanL={mean_l:.1f}/255 ({mean_l/255*100:.1f}%) | seamH={dh}, seamV={dv}"
        )
    print(f"TOTAL: {total_bytes/1024:.1f} KB ({total_bytes/(1024*1024):.3f} MB)")


if __name__ == "__main__":
    main()
