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
            s4 = sample_box(im, gl, x, y, r=4)
            s2 = sample_box(im, gl, x, y, r=2)
            is_wall = name.lower().startswith("w") or "wall" in name.lower() or "umbral" in name.lower()
            face = None
            if is_wall and s2:
                # Opaque umbral slab is only ~0.20 m tall and often ~8-12 px on screen when
                # viewed from the default downward camera, so a 9x9 (r=4) box eats the
                # designed bright rim and the ground. Report the tight 5x5 and the darkest
                # 5x5 in a +/-16 px neighbourhood as the face reading.
                best, bp = s2["grey"], (x, y)
                for yy in range(y - 16, y + 17):
                    for xx in range(x - 16, x + 17):
                        ss = sample_box(im, gl, xx, yy, r=2)
                        if ss and ss["grey"] < best:
                            best, bp = ss["grey"], (xx, yy)
                face = sample_box(im, gl, bp[0], bp[1], r=2)
                face["at"] = [bp[0], bp[1]]
            res[name] = {"r4": s4, "r2": s2, "face": face, **(s2 if (is_wall and s2) else (s4 or {}))}
            if s4:
                draw.rectangle([x - 5, y - 5, x + 5, y + 5], outline=(255, 60, 60))
                label = f"{name}:{s2['grey'] if is_wall and s2 else s4['grey']}"
                if face:
                    label += f" face:{face['grey']}"
                draw.text((x + 7, y - 6), label, fill=(255, 90, 90))
        out[fname] = res
        if "mobile" in fname:
            ann.save(os.path.join(SHOT_DIR, "grey-" + fname))
        print(f"\n{fname}:")
        for name, s in res.items():
            if not s or not s.get("rgb"):
                print(f"  {name}: OFF-SCREEN")
            else:
                def fmt(ss):
                    if not ss: return "—"
                    r, g, b = ss["rgb"]
                    rv = round((r + b) * 0.5 - g, 1)
                    return f"grey={ss['grey']:5.1f}/255  rgb=({r:3d},{g:3d},{b:3d})  rv_idx={rv:+.1f}"
                extra = ""
                if s.get("face"):
                    extra = f"  |  r4={s['r4']['grey']:.1f} (rim-bleed)  face={fmt(s['face'])}"
                print(f"  {name:12s}: {fmt(s)}{extra}")

    with open(os.path.join(SHOT_DIR, "grey_report.json"), "w") as f:
        json.dump(out, f, indent=2)


if __name__ == "__main__":
    main()
