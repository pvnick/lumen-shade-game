# Post-build fix (applied to foto.glb after build_foto.py): softens the forward-protruding chest-ruff tip (rest-pose coords, Blender axes: -Y = front).
# Usage: python3 patch_chest_bump.py in.glb out.glb '{"spheres":[{"c":[0,-0.27,0.375],"r":[0.11,0.08,0.075]}],"lift":0.03,"back":0.03,"normals":true}'
# Patch POSITION (and optionally NORMAL) of the Foto body in foto.glb in place, preserving everything else byte-for-byte.
import json, struct, sys
import numpy as np
src, dst = sys.argv[1], sys.argv[2]
P = json.loads(sys.argv[3])
d = bytearray(open(src, 'rb').read())
jl = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20+jl])
bin_start = 20 + jl + 8
CT = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: '<u1'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc_info(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    assert 'byteStride' not in bv or bv['byteStride'] == np.dtype(CT[a['componentType']]).itemsize * NC[a['type']]
    off = bin_start + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return off, a['count'], NC[a['type']], CT[a['componentType']]
def read_acc(i):
    off, n, c, dt = acc_info(i)
    return np.frombuffer(bytes(d[off:off + n * c * np.dtype(dt).itemsize]), dtype=dt).reshape(n, c)
def write_acc(i, arr):
    off, n, c, dt = acc_info(i)
    b = np.asarray(arr, dtype=dt).tobytes()
    d[off:off + len(b)] = b
def smooth(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
moved_total = 0
for mi, m in enumerate(j['meshes']):
    for pi, p in enumerate(m['primitives']):
        pos = read_acc(p['attributes']['POSITION']).astype(np.float64)
        # glTF coords: y up, +z front. Blender: (x, -z_gltf, y_gltf)
        bx = pos[:, 0]; by = -pos[:, 2]; bz = pos[:, 1]
        w = np.zeros(len(pos))
        for s in P['spheres']:
            c = s['c']; r = s['r']
            dd = np.sqrt(((bx - c[0]) / r[0]) ** 2 + ((by - c[1]) / r[1]) ** 2 + ((bz - c[2]) / r[2]) ** 2)
            w = np.maximum(w, smooth(1 - dd))
        bz2 = bz + P.get('lift', 0) * w
        by2 = by + P.get('back', 0) * w
        new = np.stack([bx, bz2, -by2], axis=1)
        moved = np.linalg.norm(new - pos, axis=1) > 1e-7
        moved_total += int(moved.sum())
        if P.get('normals', False) and moved.any() and 'indices' in p:
            # recompute smooth vertex normals (welded by position) for moved positions and their 1-ring
            idx = read_acc(p['indices']).reshape(-1).astype(np.int64)
            key = [tuple(np.round(v, 5)) for v in pos]
            kidx = {}; kid = []
            for k in key:
                if k not in kidx: kidx[k] = len(kidx)
                kid.append(kidx[k])
            kid = np.array(kid)
            nw = np.zeros((len(kidx), 3))
            tris = idx.reshape(-1, 3)
            for t in tris:
                a_, b_, c_ = new[t[0]], new[t[1]], new[t[2]]
                fn = np.cross(b_ - a_, c_ - a_)
                for vi in t: nw[kid[vi]] += fn
            ln = np.linalg.norm(nw, axis=1, keepdims=True); nw = nw / np.maximum(ln, 1e-12)
            moved_keys = set(kid[moved].tolist())
            ring = set(moved_keys)
            for t in tris:
                ks = [kid[t[0]], kid[t[1]], kid[t[2]]]
                if any(k in moved_keys for k in ks): ring.update(ks)
            nrm = read_acc(p['attributes']['NORMAL']).astype(np.float64)
            sel = np.array([kid[i] in ring for i in range(len(pos))])
            for i in np.where(sel)[0]:
                nrm[i] = nw[kid[i]]
            write_acc(p['attributes']['NORMAL'], nrm)
            if 'TANGENT' in p['attributes']:
                print('note: tangent present; left unchanged')
        write_acc(p['attributes']['POSITION'], new)
        # update accessor min/max if present
        a = j['accessors'][p['attributes']['POSITION']]
        if 'min' in a:
            a['min'] = [float(x) for x in new.min(axis=0)]; a['max'] = [float(x) for x in new.max(axis=0)]
print('moved corners', moved_total)
# rewrite JSON chunk if min/max changed (size may change) -> keep JSON identical length by padding
nj = json.dumps(j, separators=(',', ':')).encode()
old_json = bytes(d[20:20+jl])
if nj != old_json:
    pad = (4 - len(nj) % 4) % 4
    nj = nj + b' ' * pad
    rest = bytes(d[20 + jl:])
    out = bytearray(d[:12]) + struct.pack('<I', len(nj)) + d[16:20] + nj + rest
    struct.pack_into('<I', out, 8, len(out))
    d = out
open(dst, 'wb').write(d)
import os; print('size', os.path.getsize(dst))
