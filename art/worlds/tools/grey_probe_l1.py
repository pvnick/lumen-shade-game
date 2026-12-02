#!/usr/bin/env python3
"""Measure greyscale luminance & evil-tint red-violet delta on L1 Act 1-3 probe shots."""
import json
import os
from PIL import Image, ImageDraw

SHOT_DIR = "/workspace/lumen-worlds-wt/art/worlds/preview/shots"
REPORT = os.path.join(SHOT_DIR, "report.json")


def sample_box(im_rgb, im_l, x, y, r=4):
    w, h = im_rgb.size
    if x < 0 or x >= w or y < 0 or y >= h:
        return None
    ls, rs, gs, bs = [], [], [], []
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            px = min(w - 1, max(0, x + dx))
            py = min(h - 1, max(0, y + dy))
            rgb = im_rgb.getpixel((px, py))
            ls.append(im_l.getpixel((px, py)))
            rs.append(rgb[0])
            gs.append(rgb[1])
            bs.append(rgb[2])
    n = len(ls)
    return {
        "grey": round(sum(ls) / n, 1),
        "rgb": [round(sum(rs) / n), round(sum(gs) / n), round(sum(bs) / n)],
    }


def main():
    meta = json.load(open(REPORT))
    out = {}
    for fname, probes in meta.get("probes", {}).items():
        fpath = os.path.join(SHOT_DIR, fname)
        if not os.path.exists(fpath):
            continue
        im = Image.open(fpath).convert("RGB")
        gl = im.convert("L")
        res = {}
        # Also save annotated greyscale check for mobile act probes
        ann = gl.convert("RGB")
        draw = ImageDraw.Draw(ann)
        for name, pt in probes.items():
            x, y = pt["x"], pt["y"]
            s = sample_box(im, gl, x, y, r=4)
            res[name] = s
            if s:
                draw.rectangle([x - 5, y - 5, x + 5, y + 5], outline=(255, 60, 60))
                draw.text((x + 7, y - 6), f"{name}:{s['grey']}", fill=(255, 90, 90))
        out[fname] = res
        if "mobile" in fname:
            ann.save(os.path.join(SHOT_DIR, "grey-" + fname))
        print(f"\n{fname}:")
        for name, s in res.items():
            if not s:
                print(f"  {name}: OFF-SCREEN")
            else:
                r, g, b = s["rgb"]
                # Red-violet signature: R + B strongly exceeds G
                rv = round((r + b) * 0.5 - g, 1)
                print(f"  {name:12s}: grey={s['grey']:5.1f}/255  rgb=({r:3d},{g:3d},{b:3d})  rv_idx={rv:+.1f}")

    with open(os.path.join(SHOT_DIR, "grey_report.json"), "w") as f:
        json.dump(out, f, indent=2)


if __name__ == "__main__":
    main()
