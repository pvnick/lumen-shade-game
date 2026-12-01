# Procedural texture painting for Foto: rasterize UV triangles, evaluate colour fields from 3D rest-pose
# position/normal (so UV seams are invisible), write base colour + emissive maps.
import bpy, math, numpy as np
from mathutils import Vector, Euler
import foto_model as F

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def _hash(ix, iy, iz):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791)
    h = (h ^ (h >> 13)) * 1274126177
    return ((h ^ (h >> 16)) & 0xffff) / 65535.0

def vnoise(p):
    i = np.floor(p).astype(np.int64); fr = p - i; u = fr * fr * (3 - 2 * fr)
    r = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                r = r + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz)
    return r

def fbm(p, oct=4):
    s, a, tot = 0, 0.5, 0
    for o in range(oct):
        s = s + a * vnoise(p * (2 ** o) + o * 17.3); tot += a; a *= 0.5
    return s / tot

def mix(a, b, t): return a + (b - a) * t[:, None]

IVORY = np.array([0.88, 0.96, 1.00]); LILAC = np.array([0.70, 0.76, 0.98])
TEAL = np.array([0.22, 0.78, 0.92]); GOLD = np.array([1.00, 0.78, 0.38]); MARK = np.array([1.0, 0.80, 0.42])

def ear_param(p):
    t = np.zeros(len(p))
    for s in (-1, 1):
        r = F.ear_point(s, 0.0); tip = F.ear_point(s, 1.0); d = tip - r; L = d.length; d = d / L
        tt = ((p - np.array(r)) @ np.array(d)) / L
        sel = np.sign(p[:, 0]) == s
        t[sel] = tt[sel]
    return np.clip(t, 0, 1)

def body_fields(p, n, part):
    x, f, z = p[:, 0], -p[:, 1], p[:, 2]; ax = np.abs(x)
    under = smooth(-0.2, -0.9, n[:, 2]) * smooth(0.75, 0.55, z)
    col = mix(np.tile(IVORY, (len(p), 1)), LILAC, under * 0.35)
    # soft fur streaks: anisotropic fbm stretched along the body axis
    q = np.stack([x * 90, f * 26, z * 90], 1)
    fur = fbm(q, 3); fine = vnoise(np.stack([x * 260, f * 70, z * 260], 1))
    col = col * (0.92 + 0.10 * fur + 0.04 * fine)[:, None]
    tail_t = np.clip((-f - 0.26) / 0.74, 0, 1) * (f < -0.24) * (z > 0.36)
    tailtip = smooth(0.3, 0.95, tail_t)
    ear_t = ear_param(p) * (part == 1)
    eartip = smooth(0.2, 0.85, ear_t)
    paw = smooth(0.15, 0.035, z)
    ext = np.maximum.reduce([paw * 0.85, tailtip, eartip])
    col = mix(col, TEAL * (0.95 + 0.1 * fur[:, None]), ext)
    col = mix(col, GOLD, smooth(0.86, 1.0, tail_t) * 0.75)
    col = mix(col, GOLD, smooth(0.86, 1.0, ear_t) * 0.55)
    # inner ear: warm gold blush on the cupped front face
    inner = (part == 1) * smooth(0.0, 0.5, -n[:, 1]) * smooth(0.05, 0.25, ear_t) * (1 - smooth(0.7, 0.95, ear_t))
    col = mix(col, np.array([1.0, 0.86, 0.72]), inner * 0.55)
    # muzzle/cheek: brighter white
    face = smooth(0.40, 0.47, f) * (z < 0.72) * (part == 0)
    col = mix(col, np.array([1, 1, 1.0]), face * 0.5)
    nose = smooth(0.03, 0.012, np.sqrt(x ** 2 + (f - 0.49) ** 2 * 0.6 + (z - 0.672) ** 2)) * (part == 0)
    col = mix(col, np.array([0.42, 0.55, 0.72]), nose * 0.8)
    emi = 0.48 - 0.12 * under + 0.45 * ext + 0.25 * inner + 0.12 * face
    # ---- glowing spirit markings ----
    # forehead teardrop (gold)
    fh = np.sqrt((x / (0.004 + 0.3 * np.clip(z - 0.755, 0, 0.06))) ** 2 + ((z - 0.785) / 0.032) ** 2)
    m_fore = smooth(1.0, 0.6, fh) * (f > 0.36) * (part == 0)
    # dorsal chevrons on the back
    v = f + 1.5 * ax
    band = np.abs(((v - 0.03) * 9.0) % 1.0 - 0.5)
    m_chev = smooth(0.11, 0.05, band) * smooth(0.12, 0.45, n[:, 2]) * smooth(0.22, 0.05, np.abs(f + 0.02)) * smooth(0.075, 0.03, ax) * (part == 0)
    # tail rings
    tb = np.abs((tail_t * 4.0) % 1.0 - 0.5)
    m_ring = smooth(0.07, 0.03, tb) * (tail_t > 0.2) * (tail_t < 0.82) * smooth(-0.3, 0.4, n[:, 2]) * (part == 0)
    # shoulder / haunch swirl crescents on the flanks
    m_sw = np.zeros(len(p))
    for fc, zc, r in [(0.14, 0.43, 0.055), (-0.15, 0.42, 0.06)]:
        d = np.sqrt((f - fc) ** 2 + (z - zc) ** 2)
        ring = smooth(0.012, 0.004, np.abs(d - r)) * smooth(0.03, 0.06, ax) * smooth(-0.2, 0.5, f * 0 + (z - zc) / r + 0.4)
        m_sw = np.maximum(m_sw, ring * (part == 0))
    # flowing flank streak: a thin wave from shoulder to haunch
    zc = 0.475 + 0.022 * np.sin((f + 0.2) * 13.0)
    m_fl = smooth(0.007, 0.002, np.abs(z - zc)) * smooth(0.045, 0.07, ax) * smooth(0.17, 0.10, np.abs(f + 0.01)) * (part == 0)
    # glowing spots along the top of the tail
    sp = np.abs((tail_t * 6.0) % 1.0 - 0.5)
    m_sp = smooth(0.12, 0.04, sp) * smooth(0.02, 0.0, ax - 0.012) * smooth(0.3, 0.8, n[:, 2]) * (tail_t > 0.12) * (tail_t < 0.75) * (part == 0)
    # ear vein along the centre of the inner ear
    m_ev = (part == 1) * smooth(0.5, 0.85, -n[:, 1]) * smooth(0.1, 0.3, ear_t) * (1 - smooth(0.75, 0.9, ear_t)) * 0.0
    mark = np.clip(np.maximum.reduce([m_fore, m_chev * 0.8, m_fl * 0.75, m_sp * 0.7]), 0, 1)
    col = mix(col, MARK, mark * 0.85)
    emi = np.clip(emi + mark * 0.8 - nose * 0.3, 0, 1)
    glow = mix(col, np.array([0.45, 0.90, 1.0]), np.full(len(p), 0.7))
    ecol = mix(glow, MARK, mark) * emi[:, None]
    return np.clip(col, 0, 1), np.clip(ecol, 0, 1)

def eye_frames():
    out = {}
    for s in (-1, 1):
        d = Vector((0, -1, 0)); d.rotate(Euler((math.radians(-8), 0, math.radians(-s * 28))))
        c = F.P(s * 0.072, 0.432, 0.722)
        out[s] = (np.array(c), np.array(d))
    return out

def eye_fields(p, n):
    fr = eye_frames(); col = np.zeros((len(p), 3)); ecol = np.zeros((len(p), 3))
    for s in (-1, 1):
        c, d = fr[s]; sel = np.sign(p[:, 0]) == s
        v = p[sel] - c; v = v / np.linalg.norm(v, axis=1, keepdims=True)
        cosA = v @ d
        h = np.array([-s * 0.35, -0.75, 0.55]); h /= np.linalg.norm(h)
        ch = v @ h
        outer = np.array([0.03, 0.12, 0.30]); iris_o = np.array([0.10, 0.55, 0.95]); iris_i = np.array([0.45, 0.95, 1.0]); pupil = np.array([0.01, 0.03, 0.10])
        t_iris = smooth(0.05, 0.3, cosA); t_in = smooth(0.5, 0.8, cosA); t_pup = smooth(0.905, 0.93, cosA)
        cc = mix(mix(mix(np.tile(outer, (sel.sum(), 1)), iris_o, t_iris), iris_i, t_in), pupil, t_pup)
        e = 0.35 + 0.65 * t_iris - 0.85 * t_pup
        glint = smooth(0.975, 0.985, ch)
        cc = mix(cc, np.array([1, 1, 1.0]), glint); e = np.maximum(e, glint)
        col[sel] = cc; ecol[sel] = cc * e[:, None]
    return np.clip(col, 0, 1), np.clip(ecol, 0, 1)

def fur_height(p, part):
    x, f, z = p[:, 0], -p[:, 1], p[:, 2]
    d = np.tile(np.array([0.0, 1.0, -0.35]), (len(p), 1))                 # body fur flows back & down
    legs = smooth(0.32, 0.22, z)[:, None] * (f[:, None] > -0.3); d = d * (1 - legs) + np.array([0.0, 0.15, -1.0]) * legs
    head = smooth(0.25, 0.32, f)[:, None]; d = d * (1 - head) + np.array([0.0, 1.0, 0.25]) * head
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    q = p * 300.0; q = q - 0.96 * (q * d).sum(1, keepdims=True) * d   # stretch noise along the flow -> strands
    h = 0.65 * vnoise(q) + 0.35 * vnoise(q * 2.3 + 5.1)
    return h * np.where(part == 1, 0.35, 1.0) * (1 - smooth(0.06, 0.02, z))

def fur_normals(p, n, t, bs, part, strength=0.00035):
    eps = 0.0008; h0 = fur_height(p, part); g = np.zeros_like(p)
    for k in range(3):
        dp = np.zeros(3); dp[k] = eps; g[:, k] = (fur_height(p + dp, part) - h0) / eps
    g = g - (g * n).sum(1, keepdims=True) * n
    nn = n - strength * g * 6.0; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    t = t - (t * n).sum(1, keepdims=True) * n; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    b = np.cross(n, t) * bs[:, None]
    ts = np.stack([(nn * t).sum(1), (nn * b).sum(1), (nn * n).sum(1)], 1)
    return ts * 0.5 + 0.5

def paint(obj, size=1024, out_dir=None):
    me = obj.data; me.calc_loop_triangles(); me.calc_tangents()
    uv = me.uv_layers.active.data
    LT = np.array([l.tangent for l in me.loops]); LB = np.array([l.bitangent_sign for l in me.loops])
    V = np.array([v.co for v in me.vertices]); N = np.array([v.normal for v in me.vertices])
    part_v = np.zeros(len(V), int)
    if 'part' in me.attributes:
        part_v = np.array([a.value for a in me.attributes['part'].data])
    acc_p, acc_n, acc_part, acc_mat, acc_idx, acc_t, acc_b = [], [], [], [], [], [], []
    EF = eye_frames()
    for tri in me.loop_triangles:
        if tri.material_index == 1:   # skip buried back-of-eye faces (they wrap the whole azimuthal disk)
            cen = V[list(tri.vertices)].mean(0); s = 1 if cen[0] > 0 else -1; c, d = EF[s]
            vv = cen - c; vv /= np.linalg.norm(vv)
            if vv @ d < -0.35: continue
        uvs = np.array([uv[l].uv for l in tri.loops]) * size - 0.5
        vi = list(tri.vertices)
        x0, y0 = np.floor(uvs.min(0)).astype(int); x1, y1 = np.ceil(uvs.max(0)).astype(int)
        x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, size - 1); y1 = min(y1, size - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); gx = gx.ravel(); gy = gy.ravel()
        a, b, c = uvs
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / den
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not m.any(): continue
        W = np.stack([w0[m], w1[m], w2[m]], 1)
        acc_p.append(W @ V[vi]); nn = W @ N[vi]; acc_n.append(nn / np.linalg.norm(nn, axis=1, keepdims=True))
        acc_part.append(np.full(m.sum(), part_v[vi[0]])); acc_mat.append(np.full(m.sum(), tri.material_index))
        acc_idx.append(gy[m] * size + gx[m])
        li = list(tri.loops); acc_t.append(W @ LT[li]); acc_b.append(np.sign(W @ LB[li] + 1e-6))
    p = np.concatenate(acc_p); n = np.concatenate(acc_n); part = np.concatenate(acc_part); mat = np.concatenate(acc_mat); idx = np.concatenate(acc_idx)
    col = np.zeros((len(p), 3)); ecol = np.zeros((len(p), 3))
    b = mat == 0
    col[b], ecol[b] = body_fields(p[b], n[b], part[b])
    e = mat == 1
    if e.any(): col[e], ecol[e] = eye_fields(p[e], n[e])
    tg = np.concatenate(acc_t); bsg = np.concatenate(acc_b)
    nrm = np.tile(np.array([0.5, 0.5, 1.0]), (len(p), 1))
    nrm[b] = fur_normals(p[b], n[b], tg[b], bsg[b], part[b])
    imgs = {}
    for name, data in (('Foto_BaseColor', col), ('Foto_Emissive', ecol), ('Foto_Normal', nrm)):
        buf = np.zeros((size * size, 3)); filled = np.zeros(size * size, bool)
        buf[idx] = data; filled[idx] = True
        # dilate islands outward so mip/bilinear sampling never reads background
        buf = buf.reshape(size, size, 3); filled = filled.reshape(size, size)
        for it in range(16):
            acc = np.zeros_like(buf); cnt = np.zeros((size, size))
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                sh = np.roll(np.roll(buf * filled[..., None], dy, 0), dx, 1); fs = np.roll(np.roll(filled, dy, 0), dx, 1)
                acc += sh; cnt += fs
            new = (~filled) & (cnt > 0)
            buf[new] = acc[new] / cnt[new][:, None]; filled = filled | new
        img = bpy.data.images.get(name) or bpy.data.images.new(name, size, size, alpha=False)
        img.colorspace_settings.name = 'Non-Color' if name == 'Foto_Normal' else 'sRGB'
        rgba = np.concatenate([buf, np.ones((size, size, 1))], 2).astype(np.float32)
        img.pixels.foreach_set(rgba.ravel())
        if out_dir:
            img.filepath_raw = f'{out_dir}/{name}.png'; img.file_format = 'PNG'; img.save()
        img.pack()
        imgs[name] = img
    return imgs
