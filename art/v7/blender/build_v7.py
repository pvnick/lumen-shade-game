# Lumen v7 props pack (lumen-v7.glb): the NEW models the v7 art work list asks for.
# Reuses the helper functions from art/lumen-assets/blender/build_packs.py (loaded with ast, so none of its packs run).
# Run: /workspace/tools-blender/blender-4.2.23-linux-x64/blender -b --python build_v7.py
#  then: node ../tools/post_v7.mjs  (meshopt + webp, writes ../web/lumen-v7.glb)
import ast, os, sys, math, random
import bpy, bmesh
from mathutils import Vector, Matrix, noise
HERE = os.path.dirname(os.path.abspath(__file__))
BP = os.path.join(HERE, '..', '..', 'lumen-assets', 'blender', 'build_packs.py')
WANT = {'reset', 'imp', 'join', 'cleanup_empties', 'tris', 'load_img', 'mat_new', 'set_tint', 'bm_to_obj', 'uv_project',
        'mod_apply', 'vcol_gradient', 'parent_keep', 'wrap', 'shard', 'rock'}
src = ast.parse(open(BP).read())
mod = ast.Module(body=[n for n in src.body if (isinstance(n, ast.FunctionDef) and n.name in WANT)], type_ignores=[])
exec(compile(mod, BP, 'exec'), globals())
DT = '/workspace/dream-tex'
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
random.seed(7)

def export(name, roots):
    bpy.context.view_layer.update()
    roots = [wrap(r) if r.type == 'MESH' else r for r in roots]
    bpy.context.view_layer.update()
    for o in bpy.data.objects: o.select_set(False)
    def sel(o):
        o.select_set(True)
        for c in o.children: sel(c)
    for r in roots: sel(r)
    path = f'{OUT}/{name}.glb'
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_extras=True,
                              export_yup=True, export_image_format='AUTO', export_materials='EXPORT', export_animations=False)
    for r in roots:
        ms = [c for c in r.children_recursive if c.type == 'MESH']
        pts = [c.matrix_world @ v.co for c in ms for v in c.data.vertices]
        mn = [min(p[i] for p in pts) for i in range(3)]; mx = [max(p[i] for p in pts) for i in range(3)]
        # Blender Z-up -> game Y-up: game x = X, y = Z, z = -Y
        print('TRIS', r.name, sum(tris(c) for c in ms), 'game_xyz_size %.2f x %.2f x %.2f' % (mx[0] - mn[0], mx[2] - mn[2], mx[1] - mn[1]),
              'y %.2f..%.2f' % (mn[2], mx[2]), 'parts', [c.name for c in r.children_recursive if not c.name.endswith('_geo')])
    print('EXPORT', path, os.path.getsize(path))

def cyl(r1, r2, h, z0=0.0, seg=10, cap=True, x=0.0, y=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=cap, segments=seg, radius1=r1, radius2=r2, depth=h)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(x, y, z0 + h / 2)); return bm

def box(sx, sy, sz, c=(0, 0, 0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(sx, sy, sz))
    bmesh.ops.translate(bm, verts=bm.verts, vec=c); return bm

def lathe(profile, seg=12, name='lathe', mat=None, smooth=True):
    """profile: [(r, z)] bottom->top; open surface of revolution (solidify afterwards if needed)."""
    bm = bmesh.new(); rings = []
    for (r, z) in profile:
        rings.append([bm.verts.new((math.cos(i / seg * math.tau) * r, math.sin(i / seg * math.tau) * r, z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((a[i], a[j], b[j], b[i]))
    return bm_to_obj(bm, name, mat, smooth)

reset(); roots = []
M_stone = mat_new('Temple_Stone', (1, 1, 1), 0.9, img=f'{DT}/stone.png')
M_sand = mat_new('Temple_Sand', (1, 1, 1), 0.9, img=f'{DT}/temple_tile.png')
M_wood = mat_new('Wood_Dark', (1, 1, 1), 0.85, img=f'{DT}/bark.png')
M_root = mat_new('Isl_Root', (0.42, 0.33, 0.38), 0.9)
M_brass = mat_new('Brass', (0.95, 0.78, 0.45), 0.35, metal=0.8)
M_bronze = mat_new('Bell_Bronze', (0.86, 0.66, 0.42), 0.4, metal=0.75)
M_iron = mat_new('Iron_Dusk', (0.18, 0.16, 0.24), 0.45, metal=0.7)
M_glow = mat_new('Lamp_Glow', (1.0, 0.85, 0.55), 0.3, emis=(1.0, 0.7, 0.35), emis_str=4.0)
M_sunglow = mat_new('Sun_Glow', (1.0, 0.82, 0.5), 0.3, emis=(1.0, 0.62, 0.25), emis_str=3.0)
M_coal = mat_new('Brazier_Coal', (0.35, 0.22, 0.2), 0.8, emis=(1.0, 0.45, 0.2), emis_str=0.6)
M_moon = mat_new('Moonpetal', (0.86, 0.9, 1.0), 0.35, emis=(0.62, 0.74, 1.0), emis_str=1.6)
M_moonc = mat_new('Moonpetal_Core', (0.9, 0.95, 1.0), 0.3, emis=(0.75, 0.85, 1.0), emis_str=3.0)
M_stem = mat_new('Moon_Stem', (0.42, 0.55, 0.58), 0.8)
M_ice = mat_new('Rime_Ice', (0.78, 0.9, 1.0), 0.1, emis=(0.55, 0.78, 1.0), emis_str=0.5)
M_rimec = mat_new('Rime_Crystal', (0.92, 0.97, 1.0), 0.15, emis=(0.75, 0.9, 1.0), emis_str=3.5)
M_crown = mat_new('Orrery_Crystal', (0.6, 0.5, 1.0), 0.15, emis=(0.5, 0.36, 1.0), emis_str=0.8)
M_rib = mat_new('Orrery_Rib', (0.1, 0.09, 0.14), 0.6, metal=0.3)

# ------------------------------------------------------------------ L2 root-bell dressing (sits on Lever_Base: top at 0.42 m)
parts = []
for s in (-1, 1):   # two gnarled root posts arching over the lever
    cu = bpy.data.curves.new('root', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.07; cu.bevel_resolution = 1; cu.resolution_u = 5
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
    for bp, co in zip(sp.bezier_points, [(s * 0.55, 0.05, 0.0), (s * 0.62, 0.0, 1.2), (0.0, 0.0, 1.95)]):
        bp.co = co; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new('root', cu); bpy.context.scene.collection.objects.link(ob)
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH'); ob.data.materials.append(M_root); parts.append(ob)
parts.append(bm_to_obj(cyl(0.06, 0.04, 0.12, 1.86, 6), 'hook', M_iron))
for i in range(5):   # a few tiny glow leaves on the arch
    a = i / 4 * math.pi; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.05)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(math.cos(a) * 0.55, 0, 0.9 + math.sin(a) * 1.0)); parts.append(bm_to_obj(bm, 'bud', M_glow))
arch = join(parts, 'Bell_Root')
bell = lathe([(0.34, -0.5), (0.36, -0.46), (0.3, -0.36), (0.23, -0.18), (0.2, -0.06), (0.12, 0.0), (0.0, 0.02)], 14, 'Bell_Root_Bell', M_bronze)
mod_apply(bell, 'SOLIDIFY', thickness=0.025)
cl = bm_to_obj(cyl(0.05, 0.05, 0.12, -0.52, 6), 'clapper', M_glow); bell = join([bell, cl], 'Bell_Root_Bell')
bell.location.z = 1.85; parent_keep(bell, arch); uv_project(arch, 'cube'); roots.append(arch)

# ------------------------------------------------------------------ L3 moonpetal (emissive Flowers_B variant): stem + bloom node
parts = []
for k in range(3):
    a = k * 2.1; cu = bpy.data.curves.new('stem', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.015; cu.resolution_u = 4
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(1)
    top = (math.cos(a) * 0.12, math.sin(a) * 0.12, 0.45 + 0.08 * k)
    for bp, co in zip(sp.bezier_points, [(0, 0, 0), top]): bp.co = co; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new('stem', cu); bpy.context.scene.collection.objects.link(ob)
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH'); ob.data.materials.append(M_stem); parts.append(ob)
for k in range(4):   # leaves
    a = k * 1.6; bm = bmesh.new()
    v = [bm.verts.new(p) for p in [(0, 0, 0.02), (math.cos(a + 0.3) * 0.12, math.sin(a + 0.3) * 0.12, 0.08), (math.cos(a) * 0.26, math.sin(a) * 0.26, 0.05), (math.cos(a - 0.3) * 0.12, math.sin(a - 0.3) * 0.12, 0.08)]]
    bm.faces.new(v); parts.append(bm_to_obj(bm, 'leaf', M_stem))
stem = join(parts, 'Moonpetal')
blooms = []
for k in range(3):
    a = k * 2.1; c = Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.45 + 0.08 * k)); bm = bmesh.new()
    for p in range(5):   # 5 cupped petals
        pa = p / 5 * math.tau; d = Vector((math.cos(pa), math.sin(pa), 0))
        side = Vector((-d.y, d.x, 0))
        base = c; mid = c + d * 0.09 + Vector((0, 0, 0.06)); tip = c + d * 0.15 + Vector((0, 0, 0.13))
        vs = [bm.verts.new(base), bm.verts.new(mid + side * 0.05), bm.verts.new(tip), bm.verts.new(mid - side * 0.05)]
        bm.faces.new(vs)
    bl = bm_to_obj(bm, 'bloom', M_moon, smooth=True); blooms.append(bl)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.035); bmesh.ops.translate(bm, verts=bm.verts, vec=c + Vector((0, 0, 0.04)))
    blooms.append(bm_to_obj(bm, 'core', M_moonc, smooth=True))
bloom = join(blooms, 'Moonpetal_Bloom'); parent_keep(bloom, stem); uv_project(stem, 'cube'); roots.append(stem)

# ------------------------------------------------------------------ L4 orrery crown: static rim + Orrery_Crown_Rotor (hub + 2 ribs)
# Authored at a 10 m outer radius, hanging origin at the crown plane (place it at y ~ 9-11 above the hall floor, scale to the hall).
R0, R1 = 1.2, 10.0
bm = bmesh.new()
rim = bmesh.ops.create_circle(bm, cap_ends=False, segments=48, radius=R1)
bm2 = bm_to_obj(bm, 'rimc', None)
bpy.data.objects.remove(bm2)
# rim: torus-ish band made from a lathe of a small rectangle profile
rimo = lathe([(R1 - 0.25, -0.18), (R1 + 0.25, -0.18), (R1 + 0.25, 0.18), (R1 - 0.25, 0.18), (R1 - 0.25, -0.18)], 48, 'Orrery_Crown', M_brass, smooth=False)
for i in range(12):   # crystal studs on the rim: the turning is easy to read against them
    a = i / 12 * math.tau; bm = bmesh.new(); random.seed(100 + i)
    shard(bm, Vector((math.cos(a) * R1, math.sin(a) * R1, 0.1)), Vector((0, 0, -1)) if i % 2 else Vector((0, 0, 1)), 0.18, 0.9, 5, 0.3, 0.05)
    rimo = join([rimo, bm_to_obj(bm, 'stud', M_crown)], 'Orrery_Crown')
rot = []
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=R0); bmesh.ops.scale(bm, verts=bm.verts, vec=(1, 1, 0.55))
rot.append(bm_to_obj(bm, 'hub', M_crown, smooth=True))
random.seed(5); bm = bmesh.new(); shard(bm, Vector((0, 0, -0.4)), Vector((0, 0, -1)), 0.35, 1.8, 6, 0.35, 0.05); rot.append(bm_to_obj(bm, 'drop', M_crown))
for arm in range(2):   # two 80-degree ribs, opposite each other: dark iron vanes with a lattice of spokes
    c0 = arm * math.pi - math.radians(40); n = 10; bm = bmesh.new()
    inner = [bm.verts.new((math.cos(c0 + k / n * math.radians(80)) * R0, math.sin(c0 + k / n * math.radians(80)) * R0, 0)) for k in range(n + 1)]
    outer = [bm.verts.new((math.cos(c0 + k / n * math.radians(80)) * (R1 - 0.2), math.sin(c0 + k / n * math.radians(80)) * (R1 - 0.2), 0)) for k in range(n + 1)]
    for k in range(n): bm.faces.new((inner[k], inner[k + 1], outer[k + 1], outer[k]))
    vane = bm_to_obj(bm, f'vane{arm}', M_rib); mod_apply(vane, 'SOLIDIFY', thickness=0.12, offset=0); rot.append(vane)
    for k in (0, n // 2, n):   # raised spokes along the edges and centre of each rib
        a = c0 + k / n * math.radians(80); bm = box(R1 - R0, 0.22, 0.3, ((R0 + R1) / 2, 0, 0.05))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, 'Z')); rot.append(bm_to_obj(bm, 'spoke', M_brass))
rotor = join(rot, 'Orrery_Crown_Rotor'); parent_keep(rotor, rimo); uv_project(rimo, 'cube'); roots.append(rimo)

# ------------------------------------------------------------------ L5-L6 louvre span: frame + slats (slats pivot in the shader)
# 4 m (x, across the gallery) x 4 m (z, along it); origin at slat height. 8 slats, 0.5 m pitch along z; slat k's pivot is at
# z = -1.75 + 0.5 k. Closed = flat & overlapping; v7fx.louvre() rotates each slat about its own long (x) axis.
fr = []
for sx in (-2.05, 2.05):
    fr.append(bm_to_obj(box(0.22, 4.3, 0.3, (sx, 0, 0)), 'beam', M_sand))
for sz in (-2.1, 2.1):
    fr.append(bm_to_obj(box(4.32, 0.2, 0.26, (0, sz, 0.02)), 'tie', M_sand))
frame = join(fr, 'Louvre_Span'); uv_project(frame, 'cube', 0.5)
sl = []
for k in range(8):
    zc = -1.75 + 0.5 * k
    bm = box(3.9, 0.49, 0.07, (0, zc, 0))   # 0.49 deep on a 0.5 pitch (1 cm gap keeps slat index = floor((z+2)/0.5) exact for the shader pivot)
    for v in bm.verts: v.co.z += 0.012 * noise.noise(v.co * 3)
    sl.append(bm_to_obj(bm, 'slat', M_stone))
slats = join(sl, 'Louvre_Span_Slats'); uv_project(slats, 'cube', 0.6); slats['lumen_louvre'] = [0.5, 8]
parent_keep(slats, frame); roots.append(frame)

# ------------------------------------------------------------------ L6 sun-pipe mouth: wall-mounted bronze elbow (mouth faces +x)
pp = []
bm = cyl(0.42, 0.42, 0.6, 0, 12); bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, 'Y'))
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 3.0)); pp.append(bm_to_obj(bm, 'flange', M_sand))
cu = bpy.data.curves.new('pipe', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.3; cu.bevel_resolution = 2; cu.resolution_u = 6
sp = cu.splines.new('BEZIER'); sp.bezier_points.add(1)
for bp, co, h in zip(sp.bezier_points, [(0.0, 0, 3.0), (1.1, 0, 2.2)], [(0.6, 0, 3.0), (1.1, 0, 2.7)]):
    bp.co = co; bp.handle_left_type = bp.handle_right_type = 'ALIGNED'
sp.bezier_points[0].handle_right = (0.7, 0, 3.0); sp.bezier_points[1].handle_left = (1.1, 0, 2.7)
ob = bpy.data.objects.new('pipe', cu); bpy.context.scene.collection.objects.link(ob)
for x in bpy.data.objects: x.select_set(False)
ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH'); ob.data.materials.append(M_brass); pp.append(ob)
lip = lathe([(0.3, 0), (0.45, -0.18), (0.48, -0.3), (0.36, -0.3)], 12, 'lip', M_brass); lip.location = (1.1, 0, 2.2); pp.append(lip)
for k in range(3):   # sun glyph rivets
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.06)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0.05, math.cos(k * 2.1) * 0.3, 3.0 + math.sin(k * 2.1) * 0.3)); pp.append(bm_to_obj(bm, 'rivet', M_brass))
pipe = join(pp, 'Sun_Pipe_Mouth'); uv_project(pipe, 'cube')
g = lathe([(0.0, -0.31), (0.33, -0.31), (0.26, -0.05)], 12, 'Sun_Pipe_Mouth_Glow', M_sunglow); g.location = (1.1, 0, 2.2); parent_keep(g, pipe)
roots.append(pipe)

# ------------------------------------------------------------------ L6/L8 sun-brazier (Altar dressed as a brazier)
bz = []
bz.append(bm_to_obj(box(1.5, 1.0, 0.9, (0, 0, 0.45)), 'plinth', M_sand))
bz.append(bm_to_obj(box(1.7, 1.2, 0.12, (0, 0, 0.96)), 'slab', M_sand))
bz.append(bm_to_obj(cyl(0.3, 0.22, 0.25, 1.02, 10), 'neck', M_brass))
bowl = lathe([(0.2, 1.25), (0.5, 1.3), (0.72, 1.48), (0.78, 1.62), (0.74, 1.64)], 14, 'bowl', M_brass); mod_apply(bowl, 'SOLIDIFY', thickness=0.05); bz.append(bowl)
for k in range(4):   # sun-ray fins
    a = k / 4 * math.tau + math.pi / 4; bm = box(0.08, 0.36, 0.5, (0, 0, 0)); bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, 'Z'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(math.cos(a + math.pi / 2) * 0.8, math.sin(a + math.pi / 2) * 0.8, 1.55)); bz.append(bm_to_obj(bm, 'fin', M_brass))
braz = join(bz, 'Sun_Brazier'); mod_apply(braz, 'BEVEL', width=0.02, segments=1); uv_project(braz, 'cube', 0.5)
coal = []
for k in range(6):
    a = k * 2.4; r = 0.12 + 0.42 * (k / 6)
    rk = rock(f'c{k}', 0.13, 0.6, 1, k * 7, M_coal); rk.location = (math.cos(a) * r, math.sin(a) * r, 1.5); coal.append(rk)
coals = join(coal, 'Sun_Brazier_Coals'); parent_keep(coals, braz)
fl = bpy.data.objects.new('Sun_Brazier_Flame', None); fl.location = (0, 0, 1.6); bpy.context.scene.collection.objects.link(fl); parent_keep(fl, braz)
roots.append(braz)

# ------------------------------------------------------------------ L8 Rime Lantern: larger Lamp_Shrine variant (~1.8x), frosted
rl = []
rl.append(bm_to_obj(cyl(1.6, 1.3, 0.8, 0, 12), 'basin', M_stone))
rl.append(bm_to_obj(cyl(1.75, 1.75, 0.18, 0, 12), 'foot', M_stone))
for i in range(6):
    a = i / 6 * math.tau
    rl.append(bm_to_obj(cyl(0.15, 0.1, 1.6, 0.8, 6, x=math.cos(a) * 1.1, y=math.sin(a) * 1.1), 'pil', M_stone))
    random.seed(40 + i); bm = bmesh.new(); shard(bm, Vector((math.cos(a) * 1.1, math.sin(a) * 1.1, 2.3)), Vector((math.cos(a) * 0.3, math.sin(a) * 0.3, 1)), 0.16, 0.6, 5, 0.35, 0.1)
    rl.append(bm_to_obj(bm, 'icecap', M_ice))
    random.seed(60 + i); bm = bmesh.new(); shard(bm, Vector((math.cos(a + 0.5) * 1.5, math.sin(a + 0.5) * 1.5, 0.5)), Vector((math.cos(a + 0.5) * 0.6, math.sin(a + 0.5) * 0.6, 1)), 0.18, 0.9, 5, 0.3, 0.1)
    rl.append(bm_to_obj(bm, 'frost', M_ice))
ring = lathe([(1.15, 2.42), (1.25, 2.42), (1.25, 2.52), (1.15, 2.52), (1.15, 2.42)], 24, 'halo', M_brass, smooth=False); rl.append(ring)
lan = join(rl, 'Rime_Lantern'); mod_apply(lan, 'BEVEL', width=0.03, segments=1); uv_project(lan, 'cube', 0.6)
random.seed(77); bm = bmesh.new(); shard(bm, Vector((0, 0, -0.7)), Vector((0, 0, 1)), 0.36, 1.4, 6, 0.35, 0.05)
for k in range(4):
    a = k * 1.57 + 0.3; shard(bm, Vector((math.cos(a) * 0.2, math.sin(a) * 0.2, -0.55)), Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 1)), 0.13, 0.7, 5)
cr = bm_to_obj(bm, 'Rime_Lantern_Crystal', M_rimec); vcol_gradient(cr, lambda v: (0.7 + 0.3 * (v.z + 0.7) / 1.4,) * 3)
cr.location.z = 2.6; parent_keep(cr, lan); roots.append(lan)

# ------------------------------------------------------------------ L5 hour-gate mark: bronze sun-glyph plaque inlaid in the floor
hm = []
disk = bm_to_obj(cyl(0.7, 0.66, 0.05, 0, 20), 'disk', M_bronze); hm.append(disk)
for k in range(8):
    a = k / 8 * math.tau; bm = box(0.42 if k % 2 == 0 else 0.25, 0.06, 0.03, (0, 0, 0))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0.42 + (0.21 if k % 2 == 0 else 0.125), 0, 0.06)); bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, 'Z'))
    hm.append(bm_to_obj(bm, 'ray', M_bronze))
mark = join(hm, 'Hour_Mark'); uv_project(mark, 'cube')
gl = bm_to_obj(cyl(0.3, 0.3, 0.02, 0.05, 16), 'Hour_Mark_Glow', M_sunglow); parent_keep(gl, mark); roots.append(mark)

export('lumen-v7', roots)
