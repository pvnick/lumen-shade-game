# A1 edge contract test (pass 2): compare the VISIBLE wall footprint (pixels that change when the walls are added, straight
# top-down ortho, shadows off) with the RULE footprint (rects + swell on every face, minus lamp-ward circles).
# usage: python3 edgetest.py meta.json walls.png nowalls.png overlay.png
import json, sys, math
from PIL import Image
meta = json.load(open(sys.argv[1])); A, N, out = sys.argv[2], sys.argv[3], sys.argv[4]
o = next(v for k, v in meta.items() if k.endswith(A.split('/')[-1]))['stats']['ortho']
a = Image.open(A).convert('RGB'); n = Image.open(N).convert('RGB'); W, H = a.size; pa, pn = a.load(), n.load()
cx, cz, mpp, sw = o['cx'], o['cz'], o['mpp'], o['swell']
def rule_d(x, z):   # signed distance (m) to the rule boundary: > 0 inside the drain
    best = -1e9
    for (rx, rz, w, d, *yy) in o['rects']:
        yaw = yy[0] if yy else 0; c, s = math.cos(yaw), math.sin(yaw); dx, dz = x - rx, z - rz
        lx, lz = dx * c - dz * s, dx * s + dz * c
        best = max(best, min(w / 2 + sw - abs(lx), d / 2 + sw - abs(lz)))
    for (lx, lz, lr) in o['lamps']: best = min(best, math.hypot(x - lx, z - lz) - lr)
    return best
img = Image.new('RGB', (W, H)); po = img.load(); outside = []; missing = []; inside_n = 0
for py in range(H):
    for px in range(W):
        x = cx + (px + 0.5 - W / 2) * mpp; z = cz + (py + 0.5 - H / 2) * mpp
        vis = max(abs(pa[px, py][i] - pn[px, py][i]) for i in range(3)) > 14
        d = rule_d(x, z)
        if d > 0: inside_n += 1
        if vis and d <= 0: outside.append(-d); po[px, py] = (255, 40, 40)
        elif (not vis) and d > 0: missing.append(d); po[px, py] = (40, 120, 255)
        elif vis: po[px, py] = tuple(int(v * 0.5) for v in pa[px, py])
        else: po[px, py] = tuple(int(v * 0.35 + 140) for v in pn[px, py])
img.save(out)
def stat(L): return {'px': len(L), 'max_cm': round(max(L) * 100, 1) if L else 0, 'p99_cm': round(sorted(L)[int(len(L) * 0.99)] * 100, 1) if L else 0}
print(json.dumps({'swell': sw, 'mpp_cm': mpp * 100, 'rule_px': inside_n, 'visible_outside_rule': stat(outside), 'rule_not_visible': stat(missing)}))
