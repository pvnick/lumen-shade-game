# Chest-profile check for Foto (run_build.sh runs it after every export):
#   blender -b --python check_chest_profile.py -- foto.glb [report.json] [step=2] [limit_m=0.01]
# Exits non-zero if any sampled frame of any action (or the bind pose) pushes chest-region mesh forward of the neck->foreleg line
# by more than limit_m. Reference results: pre-fbe5af0 ruff tufts +0.072 m, e7b21a7 patched tips +0.025 m, afae19a (no tufts) +0.003 m.
# Forward protrusion of chest-region vertices against the neck->foreleg line, over every action, sampled every `step` frames.
# Vertices are expressed in the chest bone's REST frame (so body lean/turn cancels), side projection: forward = -Y, up = Z.
import bpy, sys, json
import numpy as np
from mathutils import Matrix
a = sys.argv[sys.argv.index('--') + 1:]
glb = a[0]; out = a[1] if len(a) > 1 and a[1] != '-' else None; step = int(a[2]) if len(a) > 2 else 2; LIMIT = float(a[3]) if len(a) > 3 else 0.01
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
mesh = [o for o in bpy.data.objects if o.type == 'MESH'][0]
if not arm.animation_data: arm.animation_data_create()
for t in arm.animation_data.nla_tracks: t.mute = True
sc = bpy.context.scene
CH = 'chest' if 'chest' in arm.pose.bones else [b.name for b in arm.pose.bones if 'chest' in b.name.lower()][0]
groups = {g.index: g.name for g in mesh.vertex_groups}
me0 = mesh.data
dom = []
for v in me0.vertices:
    best = max(v.groups, key=lambda g: g.weight, default=None)
    dom.append(groups[best.group] if best else '-')
dom = np.array(dom)
rest = np.array([mesh.matrix_world @ v.co for v in me0.vertices])
# reference line from the REST mesh: neck front at z=0.54 and chest/foreleg front at z=0.30 (|x|<0.15, front half)
def front_at(co, z0, h=0.012):
    s = (np.abs(co[:, 2] - z0) < h) & (np.abs(co[:, 0]) < 0.15) & (co[:, 1] < 0)
    return float(-co[s, 1].min())
Z0, Z1 = 0.30, 0.54
F0, F1 = front_at(rest, Z0), front_at(rest, Z1)
CHEST_BONES = {'body', 'spine', 'chest', 'scapula_L', 'scapula_R', 'fx_core'}
NECK = dom == 'neck'
# chest-region vertices: dominant bone is a trunk/neck/scapula bone, or the top of an upper arm (within 7 cm of its head)
uprm = np.zeros(len(rest), bool)
for side in ('L', 'R'):
    b = arm.data.bones.get('upperarm_' + side)
    if b:
        hd = np.array(arm.matrix_world @ b.head_local)
        uprm |= (dom == 'upperarm_' + side) & (np.linalg.norm(rest - hd, axis=1) < 0.07)
REGION = np.isin(dom, list(CHEST_BONES)) | uprm
def protr(co):
    # neck -> foreleg line: upper anchor = front-most posed NECK vertex (moves with the neck), lower anchor = rest chest/foreleg
    # front at z=0.30. Protrusion = how far any chest-region vertex between the two heights sits in front of that line.
    n = NECK & (co[:, 1] < 0.05)
    j = np.where(n)[0][np.argmin(co[n, 1])]
    zN, fN = float(co[j, 2]), float(-co[j, 1])
    if zN < Z0 + 0.05: zN, fN = Z1, F1
    s = REGION & (co[:, 2] > Z0) & (co[:, 2] < zN) & (np.abs(co[:, 0]) < 0.15) & (co[:, 1] < 0.05)
    lf = F0 + (fN - F0) * (co[:, 2] - Z0) / (zN - Z0)
    d = np.where(s, -co[:, 1] - lf, -9)
    i = int(np.argmax(d)); return float(d[i]), i
res = {'line': [Z0, F0, Z1, F1], 'actions': {}}
def bone_rest_frame(co):
    pb = arm.pose.bones[CH]
    Mp = arm.matrix_world @ pb.matrix          # posed bone (world)
    Mr = arm.matrix_world @ pb.bone.matrix_local  # rest bone (world)
    T = np.array(Mr @ Mp.inverted())
    h = np.c_[co, np.ones(len(co))] @ T.T
    return h[:, :3]
d, i = protr(rest); res['bind'] = {'max': d, 'part': dom[i]}
for ac in bpy.data.actions:
    arm.animation_data.action = ac
    f0, f1 = int(ac.frame_range[0]), int(ac.frame_range[1])
    rows = []
    for fr in range(f0, f1 + 1, step):
        sc.frame_set(fr)
        dg = bpy.context.evaluated_depsgraph_get(); ev = mesh.evaluated_get(dg); m = ev.to_mesh()
        co = np.array([mesh.matrix_world @ v.co for v in m.vertices]); ev.to_mesh_clear()
        co = bone_rest_frame(co)
        d, i = protr(co); rows.append([fr, round(d, 4), dom[i]])
    w = max(rows, key=lambda r: r[1])
    res['actions'][ac.name] = {'max': w[1], 'frame': w[0], 'part': w[2], 'frames': rows}
if out: json.dump(res, open(out, 'w'))
print('PROTRUDE ALL max %+.4f' % max(v['max'] for v in res['actions'].values()))
print('PROTRUDE bind %.4f %s' % (res['bind']['max'], res['bind']['part']))
for k, v in res['actions'].items(): print('PROTRUDE %-8s max %+.4f m @f%d (%s)' % (k, v['max'], v['frame'], v['part']))
worst = max([res['bind']['max']] + [v['max'] for v in res['actions'].values()])
print('CHEST_PROFILE %s max protrusion %+.4f m (limit %.3f)' % ('PASS' if worst <= LIMIT else 'FAIL', worst, LIMIT))
sys.exit(0 if worst <= LIMIT else 1)
