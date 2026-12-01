# Foto armature: bones laid out against the sculpt, every sagittal bone rolled so local X = world +X (lateral).
# Rotation convention (all sagittal bones): +X rotation swings the bone tip toward (X cross dir):
#   forward-pointing bone -> tip down, up-pointing -> tip forward, down-pointing (legs) -> tip backward, backward (tail) -> tip up.
import bpy, math
from mathutils import Vector
import foto_model as F
P = F.P

def bone_specs():
    B = []  # (name, head, tail, parent, deform)
    B += [('root', P(0, 0, 0), P(0, 0.25, 0), None, False),
          ('body', P(0, 0, 0.45), P(0, 0, 0.60), 'root', False),
          ('spine', P(0, -0.02, 0.46), P(0, 0.10, 0.475), 'body', True),
          ('chest', P(0, 0.10, 0.475), P(0, 0.19, 0.50), 'spine', True),
          ('neck', P(0, 0.19, 0.52), P(0, 0.28, 0.63), 'chest', True),
          ('head', P(0, 0.28, 0.63), P(0, 0.31, 0.84), 'neck', True),
          ('pelvis', P(0, -0.02, 0.46), P(0, -0.20, 0.47), 'body', True),
          ('fx_core', P(0, 0.04, 0.47), P(0, 0.04, 0.57), 'spine', False),   # ash/ember emitter + glow light anchor
          ('fx_head', P(0, 0.34, 0.72), P(0, 0.34, 0.80), 'head', False)]
    for s, sx in ((1, 'L'), (-1, 'R')):
        B.append((f'eye_{sx}', P(s * 0.072, 0.432, 0.722), P(s * 0.072, 0.48, 0.722), 'head', True))
        pts = [F.ear_point(s, t) for t in (0.0, 0.33, 0.66, 1.0)]
        par = 'head'
        for i in range(3):
            B.append((f'ear_{i+1}_{sx}', pts[i], pts[i + 1], par, True)); par = f'ear_{i+1}_{sx}'
        x = s * 0.068
        B += [(f'scapula_{sx}', P(s * 0.05, 0.17, 0.50), P(x, 0.15, 0.40), 'chest', True),
              (f'upperarm_{sx}', P(x, 0.15, 0.40), P(x, 0.125, 0.23), f'scapula_{sx}', True),
              (f'forearm_{sx}', P(x, 0.125, 0.23), P(x, 0.14, 0.075), f'upperarm_{sx}', True),
              (f'hand_{sx}', P(x, 0.14, 0.075), P(x, 0.20, 0.025), f'forearm_{sx}', True)]
        x = s * 0.07
        B += [(f'thigh_{sx}', P(x, -0.15, 0.42), P(x, -0.075, 0.27), 'pelvis', True),
              (f'shin_{sx}', P(x, -0.075, 0.27), P(x, -0.20, 0.11), f'thigh_{sx}', True),
              (f'foot_{sx}', P(x, -0.20, 0.11), P(x, -0.17, 0.04), f'shin_{sx}', True),
              (f'toe_{sx}', P(x, -0.17, 0.04), P(x, -0.105, 0.022), f'foot_{sx}', True)]
    n = 8; par = 'pelvis'
    for i in range(n):
        f0, z0 = F.tail_curve(i / n); f1, z1 = F.tail_curve((i + 1) / n)
        if i == 0: f0, z0 = -0.20, 0.47
        B.append((f'tail_{i+1:02d}', P(0, f0, z0), P(0, f1, z1), par, True)); par = f'tail_{i+1:02d}'
    return B

def build_armature():
    arm = bpy.data.armatures.new('FotoRig'); ob = bpy.data.objects.new('FotoRig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    X = Vector((1, 0, 0))
    for name, h, t, par, deform in bone_specs():
        eb = arm.edit_bones.new(name); eb.head = h; eb.tail = t; eb.use_deform = deform
        y = (t - h).normalized(); z = X.cross(y)
        if z.length < 1e-3: z = Vector((0, 0, 1))
        eb.align_roll(z.normalized())
        if par: eb.parent = arm.edit_bones[par]; eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones: pb.rotation_mode = 'XYZ'
    return ob

def skin(body, rig):
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True); rig.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    # eyes: rigid to their eye bones
    me = body.data
    eye_faces = [p for p in me.polygons if p.material_index == 1]
    eye_verts = set(v for p in eye_faces for v in p.vertices)
    groups = {g.name: g for g in body.vertex_groups}
    for g in body.vertex_groups: g.remove(list(eye_verts))
    L = [v for v in eye_verts if me.vertices[v].co.x > 0]; R = [v for v in eye_verts if me.vertices[v].co.x <= 0]
    for nm, vs in (('eye_L', L), ('eye_R', R)):
        g = groups.get(nm) or body.vertex_groups.new(name=nm); g.add(vs, 1.0, 'REPLACE')
    # never let eye bones grab skin; limit to 4 influences and normalise (glTF-friendly)
    for nm in ('eye_L', 'eye_R'):
        g = groups.get(nm) or body.vertex_groups[nm]
        g.remove([v.index for v in me.vertices if v.index not in eye_verts])
    # ears: explicit smooth chain weights along the ear axis (heat weighting is unreliable on the un-welded ear shells)
    import numpy as np, foto_tex
    if 'part' in me.attributes:
        ear_v = [i for i, a in enumerate(me.attributes['part'].data) if a.value == 1]
        co = np.array([me.vertices[i].co for i in ear_v]); tt = foto_tex.ear_param(co)
        for g in body.vertex_groups: g.remove(ear_v)
        knots = [-0.06, 0.165, 0.5, 0.83]
        for i, t in zip(ear_v, tt):
            sx = 'L' if me.vertices[i].co.x > 0 else 'R'
            names = ['head', f'ear_1_{sx}', f'ear_2_{sx}', f'ear_3_{sx}']
            w = [0.0] * 4
            if t <= knots[0]: w[0] = 1
            elif t >= knots[-1]: w[3] = 1
            else:
                for k in range(3):
                    if knots[k] <= t <= knots[k + 1]:
                        u = (t - knots[k]) / (knots[k + 1] - knots[k]); u = u * u * (3 - 2 * u); w[k] = 1 - u; w[k + 1] = u
            for nm, wi in zip(names, w):
                if wi > 0.001: (groups.get(nm) or body.vertex_groups[nm]).add([i], wi, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    # any vertex left without weights (e.g. skin that only the eye bones had claimed) copies its nearest weighted neighbour
    from mathutils import kdtree
    # review #13: never copy weights from the eyeballs, or the eyelid skin would be re-bound to the eye bones
    wv = [v for v in me.vertices if v.groups and v.index not in eye_verts]; kd = kdtree.KDTree(len(wv))
    for i, v in enumerate(wv): kd.insert(v.co, i)
    kd.balance()
    for v in [v for v in me.vertices if not v.groups]:
        co, i, d = kd.find(v.co); src = wv[i]
        for g in src.groups: body.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    unweighted = sum(1 for v in me.vertices if not v.groups)
    print('unweighted verts', unweighted)
    return unweighted
