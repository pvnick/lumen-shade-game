# Foto mesh modeling (metaball sculpt -> voxel remesh -> smooth -> quadriflow/decimate)
# Coordinates: helper P(x, fwd, z) maps "forward" (+fwd = toward the head) to Blender -Y,
# so after glTF export (+Y up, Blender -Y -> glTF +Z) Foto faces +Z like the game's player group.
import bpy, math
from mathutils import Vector, Matrix, Quaternion

K = 0.575  # metaball visible radius / field radius (measured)

def P(x, f, z): return Vector((x, -f, z))

class Sculpt:
    def __init__(self, name, res=0.006):
        self.mb = bpy.data.metaballs.new(name)
        self.mb.resolution = res; self.mb.render_resolution = res; self.mb.threshold = 0.6
        self.obj = bpy.data.objects.new(name, self.mb)
        bpy.context.scene.collection.objects.link(self.obj)
    def ball(self, c, R, stiff=2.0, neg=False):
        e = self.mb.elements.new(type='BALL'); e.co = c; e.radius = R / K; e.stiffness = stiff; e.use_negative = neg
        return e
    def ellip(self, c, semi, axis=None, up=None, stiff=2.0, neg=False):
        """semi=(a along axis, b along side, c along normal); axis/up are world vectors"""
        a, b, cc = semi; m = max(semi)
        e = self.mb.elements.new(type='ELLIPSOID'); e.co = c; e.radius = m / K; e.stiffness = stiff; e.use_negative = neg
        e.size_x, e.size_y, e.size_z = a / m, b / m, cc / m
        if axis is not None:
            X = Vector(axis).normalized(); U = Vector(up if up is not None else (0, 0, 1))
            Y = U.cross(X); 
            if Y.length < 1e-4: Y = Vector((0, 1, 0)).cross(X)
            Y.normalize(); Z = X.cross(Y).normalized()
            e.rotation = Matrix((X, Y, Z)).transposed().to_quaternion()
        return e
    def capsule(self, p0, p1, R, stiff=2.0):
        d = (p1 - p0); L = d.length
        e = self.mb.elements.new(type='CAPSULE'); e.co = (p0 + p1) / 2; e.radius = R / K; e.size_x = L / 2; e.stiffness = stiff
        X = d.normalized(); U = Vector((0, 0, 1)) if abs(X.z) < 0.95 else Vector((0, 1, 0))
        Y = U.cross(X).normalized(); Z = X.cross(Y)
        e.rotation = Matrix((X, Y, Z)).transposed().to_quaternion()
        return e
    def chain(self, pts, radii, stiff=2.0):
        for i in range(len(pts) - 1):
            self.capsule(pts[i], pts[i + 1], (radii[i] + radii[i + 1]) / 2, stiff)

def tail_curve(t):
    # flowing S-curve plume behind and above the rump
    f = 0.24 * 0 - 0.255 - 0.70 * t - 0.06 * math.sin(math.pi * t)
    z = 0.48 + 0.30 * math.sin(math.pi * t * 0.85) + 0.06 * t
    return f, z

def tail_radius(t):
    return (0.036 + 0.082 * math.sin(math.pi * t ** 0.72)) * (1 - 0.8 * t ** 5)

EAR = dict(root=(0.064, 0.29, 0.80), dir=(0.42, -0.06, 0.90), length=0.46)

def ear_point(s, t):
    r = Vector(EAR['root']); r.x *= s
    d = Vector(EAR['dir']); d.x *= s; d.normalize()
    p = P(r.x, r.y, r.z) + P(d.x, d.y, d.z) * (EAR['length'] * t)
    p += P(s * 0.13, -0.06, -0.13) * (t ** 2)   # sweep back and droop toward the tip
    return p

def build_body():
    S = Sculpt('FotoSculpt')
    # torso: deep chest, slim waist, rounded rump
    S.ellip(P(0, 0.135, 0.475), (0.105, 0.135, 0.12), axis=P(0, 1, 0.12))
    S.ellip(P(0, 0.0, 0.472), (0.06, 0.11, 0.07), axis=P(0, 1, 0))
    S.ellip(P(0, -0.15, 0.465), (0.09, 0.12, 0.098), axis=P(0, 1, -0.05))
    # neck
    S.capsule(P(0, 0.16, 0.52), P(0, 0.28, 0.63), 0.064)
    # chest ruff tufts
    # NOTE: these tufts leave a forward tip + shadow notch. It is smoothed AFTER the build by apply_chest_patches.sh
    # (chest_patches.json via patch_chest_bump.py; run_build.sh calls it). Changing the tufts here means re-tuning that JSON.
    for x, f, z, dx in [(0, 0.235, 0.43, 0), (0.04, 0.22, 0.425, 0.5), (-0.04, 0.22, 0.425, -0.5), (0.02, 0.24, 0.40, 0.2), (-0.02, 0.24, 0.40, -0.2)]:
        S.ellip(P(x, f, z), (0.07, 0.03, 0.022), axis=P(dx * 0.3, 0.6, -1), up=P(0, 1, 0), stiff=1.5)
    # head
    S.ellip(P(0, 0.33, 0.715), (0.146, 0.14, 0.13), axis=P(1, 0, 0))
    S.ellip(P(0, 0.435, 0.658), (0.054, 0.062, 0.042), axis=P(0, 1, -0.1))   # short muzzle
    S.ball(P(0, 0.493, 0.67), 0.016)                                       # nose
    for s in (-1, 1):
        S.ball(P(s * 0.085, 0.36, 0.652), 0.064)                              # cheek fluff
        S.ellip(P(s * 0.135, 0.31, 0.655), (0.07, 0.03, 0.02), axis=P(s * 1, -0.6, -0.25), up=P(0, 0, 1), stiff=1.5)  # cheek tuft
        S.ellip(P(s * 0.115, 0.29, 0.62), (0.05, 0.025, 0.018), axis=P(s * 1, -0.5, -0.6), up=P(0, 0, 1), stiff=1.5)
    # forehead tuft swept back
    S.ellip(P(0, 0.30, 0.835), (0.07, 0.035, 0.02), axis=P(0, -1, 0.45), up=P(0, 0, 1), stiff=1.5)
    # front legs
    for s in (-1, 1):
        x = s * 0.068
        S.ellip(P(s * 0.068, 0.15, 0.41), (0.08, 0.042, 0.04), axis=P(0, -0.15, 1), up=P(0, 1, 0))  # shoulder
        S.chain([P(x, 0.15, 0.40), P(x, 0.125, 0.23), P(x, 0.14, 0.075), P(x, 0.155, 0.04)], [0.041, 0.033, 0.024, 0.025])
        S.ellip(P(x, 0.165, 0.028), (0.046, 0.032, 0.026), axis=P(0, 1, 0))     # paw
        for dx in (-0.019, 0, 0.019): S.ball(P(x + dx, 0.2, 0.019), 0.016, stiff=2.5)   # toes
    # hind legs (digitigrade)
    for s in (-1, 1):
        x = s * 0.07
        S.ellip(P(s * 0.068, -0.135, 0.37), (0.105, 0.05, 0.06), axis=P(0, 0.45, -1), up=P(0, 1, 0))  # thigh
        S.chain([P(x, -0.15, 0.42), P(x, -0.075, 0.27), P(x, -0.20, 0.11), P(x, -0.17, 0.04)], [0.045, 0.034, 0.025, 0.024])
        S.ellip(P(x, -0.155, 0.028), (0.048, 0.032, 0.026), axis=P(0, 1, 0))
        for dx in (-0.019, 0, 0.019): S.ball(P(x + dx, -0.118, 0.019), 0.016, stiff=2.5)
    # tail plume
    n = 30
    for i in range(n):
        t = i / (n - 1)
        f, z = tail_curve(t); f2, z2 = tail_curve(min(1, t + 0.02)); f1, z1 = tail_curve(max(0, t - 0.02))
        S.ellip(P(0, f, z), (0.05, tail_radius(t), tail_radius(t) * 0.92), axis=P(0, f2 - f1, z2 - z1))
    # tail tip wisp
    f, z = tail_curve(1.0)
    S.ellip(P(0, f + 0.01, z - 0.005), (0.045, 0.02, 0.018), axis=P(0, -1, -0.4), stiff=1.6)
    return S.obj

def eyes():
    objs = []
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1)
        e = bpy.context.active_object; e.name = 'Eye.' + ('L' if s > 0 else 'R')
        e.scale = (0.05, 0.026, 0.062)
        e.rotation_euler = (math.radians(-8), 0, math.radians(-s * 28))
        e.location = P(s * 0.072, 0.432, 0.722)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        bpy.ops.object.shade_smooth()
        objs.append(e)
    return objs

def loft(name, center_fn, frame_fn, prof_fn, stations=28, ring=18):
    """Generic loft: center_fn(t)->Vector, frame_fn(t)->(width_axis, normal_axis), prof_fn(t,u)->(w,n) offsets"""
    import bmesh
    bm = bmesh.new(); rings = []
    for i in range(stations):
        t = i / (stations - 1); c = center_fn(t); W, N = frame_fn(t)
        r = []
        for j in range(ring):
            u = 2 * math.pi * j / ring
            w, n = prof_fn(t, u)
            r.append(bm.verts.new(c + W * w + N * n))
        rings.append(r)
    for i in range(stations - 1):
        for j in range(ring):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % ring], rings[i + 1][(j + 1) % ring], rings[i + 1][j]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    a = me.attributes.new('part', 'INT', 'POINT')
    for d in a.data: d.value = 1
    return o

def ear_mesh(s):
    def tang(t):
        # review #12: the ear is always lofted as the left ear and mirrored, so its frame must use the left centreline too
        return (ear_point(1, min(1, t + 0.02)) - ear_point(1, max(0, t - 0.02))).normalized()
    def frame(t):
        T = tang(t)
        W = Vector((0, 1, 0)).cross(T)          # broad axis across the ear so the cupped face looks forward
        if W.length < 1e-3: W = Vector((1, 0, 0))
        W.normalize(); W = Quaternion(T, math.radians(0)).to_matrix() @ W  # tilt broadside outward
        N = T.cross(W).normalized()
        return W, N
    def prof(t, u):
        width = 0.066 * math.sin(math.pi * (0.18 + 0.82 * t) ** 0.85) ** 0.9 * (1 - t ** 3) + 0.004
        if t < 0.08: width = max(width, 0.045)
        thick = 0.022 * (1 - 0.7 * t) + 0.004
        cw, sn = math.cos(u), math.sin(u)
        w = width * cw
        n = thick * sn - 0.018 * (1 - cw * cw) * (1 - t)   # cupped toward the front
        return w, n
    o = loft('Ear', lambda t: ear_point(1, t), frame, prof, stations=16, ring=12)
    if s < 0:   # build the left ear once and mirror it so the pair is exactly symmetric
        for v in o.data.vertices: v.co.x = -v.co.x
        o.data.flip_normals()
    return o

def make_mesh(target_faces=5200):
    sc = build_body()
    bpy.context.view_layer.objects.active = sc; sc.select_set(True)
    bpy.ops.object.convert(target='MESH')
    body = bpy.context.active_object; body.name = 'Foto'
    m = body.modifiers.new('remesh', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.0045; m.adaptivity = 0
    bpy.ops.object.modifier_apply(modifier='remesh')
    m = body.modifiers.new('smooth', 'SMOOTH'); m.factor = 0.6; m.iterations = 6
    bpy.ops.object.modifier_apply(modifier='smooth')
    print('remeshed verts', len(body.data.vertices))
    try:
        bpy.ops.object.quadriflow_remesh(target_faces=target_faces, use_preserve_sharp=False, use_mesh_symmetry=False, use_preserve_boundary=False, smooth_normals=False, mode='FACES', seed=3)
        print('quadriflow faces', len(body.data.polygons))
    except Exception as ex:
        print('quadriflow failed', ex)
        m = body.modifiers.new('dec', 'DECIMATE'); m.ratio = target_faces * 2 / max(1, len(body.data.polygons))
        bpy.ops.object.modifier_apply(modifier='dec')
    # ears are clean lofted quad strips (quadriflow drops thin features), joined un-welded; root buried in the skull
    ears = [ear_mesh(s) for s in (-1, 1)]
    for e in ears:
        sm = e.modifiers.new('sub', 'SUBSURF'); sm.levels = 1
        bpy.ops.object.select_all(action='DESELECT'); e.select_set(True); bpy.context.view_layer.objects.active = e
        bpy.ops.object.modifier_apply(modifier='sub')
    bpy.ops.object.select_all(action='DESELECT')
    for o in ears + [body]: o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    bpy.ops.object.shade_smooth()
    return body
