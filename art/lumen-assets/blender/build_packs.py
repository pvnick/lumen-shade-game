# Lumen asset packs: import CC0 sources, restyle to the dreamy palette, model the missing mystical pieces, export one GLB per pack.
# Run: blender -b --python build_packs.py -- <pack|all>
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, noise
S = '/workspace/lumen-assets/src'; OUT = '/workspace/lumen-assets/blender/out'
QN = S + '/q_nature/glTF'; QV = S + '/q_village/Medieval Village MegaKit[Standard]/glTF'; QP = S + '/q_props/Exports/glTF'
RS = '/workspace/lumen-assets/src/restyled'; DT = '/workspace/dream-tex'; VT = '/workspace/lumen-assets/vine-tex'
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['all']
random.seed(11)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.images): pass

def imp(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]

def join(objs, name):
    objs = [o for o in objs if o.type == 'MESH']
    for o in bpy.data.objects: o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    # unparent keeping transforms
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o

def cleanup_empties():
    for o in list(bpy.data.objects):
        if o.type == 'EMPTY' and not o.children: bpy.data.objects.remove(o)

def ground_origin(o, center=True):
    mn = Vector((min(v.co.x for v in o.data.vertices), min(v.co.y for v in o.data.vertices), min(v.co.z for v in o.data.vertices)))
    mx = Vector((max(v.co.x for v in o.data.vertices), max(v.co.y for v in o.data.vertices), max(v.co.z for v in o.data.vertices)))
    off = Vector(((mn.x + mx.x) / 2 if center else 0, (mn.y + mx.y) / 2 if center else 0, mn.z))
    o.data.transform(Matrix.Translation(-off)); o.location = (0, 0, 0)

def import_asset(path, name, center=True, origin=True):
    objs = imp(path); o = join(objs, name); cleanup_empties()
    if origin: ground_origin(o, center)
    return o

def lift_vcol(o, k=0.5):
    """Quaternius bakes AO/darkening into COLOR_0; lift it so pastel textures stay pastel."""
    for ca in o.data.color_attributes:
        for d in ca.data: c = d.color; d.color = (c[0] + (1 - c[0]) * k, c[1] + (1 - c[1]) * k, c[2] + (1 - c[2]) * k, c[3])

def lod(o, ratio, suffix='_LOD1'):
    c = o.copy(); c.data = o.data.copy(); c.name = o.name + suffix; c.data.name = c.name
    bpy.context.scene.collection.objects.link(c)
    m = c.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = c
    for x in bpy.data.objects: x.select_set(False)
    c.select_set(True); bpy.ops.object.modifier_apply(modifier='dec')
    return c

def lod_tree(o, bark_ratio, leaf_ratio, suffix='_LOD1'):
    """Decimate bark and leaves separately. A single collapse ratio over-crushes the thin
    trunk (Tree_Oak_A at 0.32 left the LOD1 trunk as disconnected shards) while barely
    reducing the already-large leaf cards."""
    c = o.copy(); c.data = o.data.copy(); c.name = o.name + suffix; c.data.name = c.name
    bpy.context.scene.collection.objects.link(c)
    for x in bpy.data.objects: x.select_set(False)
    c.select_set(True); bpy.context.view_layer.objects.active = c
    # separate by material -> bark and leaves as loose objects, then decimate each
    bpy.ops.mesh.separate(type='MATERIAL') if False else None
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts = [x for x in bpy.context.selected_objects]
    for p in parts:
        mat = p.data.materials[0].name if p.data.materials else ''
        ratio = leaf_ratio if 'Leaves' in mat else bark_ratio
        m = p.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = p
        for x in bpy.data.objects: x.select_set(False)
        p.select_set(True); bpy.ops.object.modifier_apply(modifier='dec')
        if 'Leaves' in mat: geometric_normals(p)
    for x in bpy.data.objects: x.select_set(False)
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    out = bpy.context.view_layer.objects.active
    out.name = o.name + suffix; out.data.name = out.name
    return out

def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def load_img(path):
    for im in bpy.data.images:
        if im.filepath and os.path.abspath(bpy.path.abspath(im.filepath)) == os.path.abspath(path): return im
    return bpy.data.images.load(path)

def swap_basecolor(mat, path):
    """Replace the image feeding Base Color (keeps UVs/normal map)."""
    b = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    def walk(sock, depth=0):
        for l in sock.links:
            n = l.from_node
            if n.type == 'TEX_IMAGE': n.image = load_img(path); return True
            if depth < 4:
                for i in n.inputs:
                    if walk(i, depth + 1): return True
        return False
    ok = walk(b.inputs['Base Color'])
    print('SWAP', mat.name, os.path.basename(path), ok)
    return ok

def mat_new(name, color=(1, 1, 1), rough=0.8, img=None, emis=None, emis_str=0.0, normal=None, metal=0.0, vcol=False):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = load_img(img)
        if color != (1, 1, 1):
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
            nt.links.new(t.outputs['Color'], mix.inputs[6]); mix.inputs[7].default_value = (*color, 1); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        else: nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
        src = b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
        if src: nt.links.new(src, mix.inputs[6])
        else: mix.inputs[6].default_value = (*color, 1)
        nt.links.new(a.outputs['Color'], mix.inputs[7]); nt.links.new(mix.outputs[2], b.inputs['Base Color'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = load_img(normal); t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    if emis:
        b.inputs['Emission Color'].default_value = (*emis, 1); b.inputs['Emission Strength'].default_value = emis_str
    return m

def set_tint(o_or_mat, rgb):
    """Store a palette tint in material custom prop; applied as baseColorFactor in post (gltf-transform)."""
    mats = [o_or_mat] if isinstance(o_or_mat, bpy.types.Material) else [s.material for s in o_or_mat.material_slots if s.material]
    for m in mats: m['lumen_tint'] = list(rgb)

def bm_to_obj(bm, name, mat=None, smooth=False):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = smooth
    return o

def uv_project(o, kind='cube', scale=1.0):
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    if kind == 'cube': bpy.ops.uv.cube_project(cube_size=1.0, correct_aspect=False, scale_to_bounds=False)
    elif kind == 'cyl': bpy.ops.uv.cylinder_project(scale_to_bounds=False)
    else: bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    if kind == 'cube' and o.data.uv_layers:
        uv = o.data.uv_layers.active.data; xs = [0.0] * (len(uv) * 2); uv.foreach_get('uv', xs)
        uv.foreach_set('uv', [v * scale for v in xs])

def mod_apply(o, typ, **kw):
    m = o.modifiers.new(typ.lower(), typ)
    for k, v in kw.items(): setattr(m, k, v)
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=m.name)

def vcol_gradient(o, f):
    me = o.data
    if 'Col' not in me.color_attributes: me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    ca = me.color_attributes['Col']
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; ca.data[li].color = (*f(v), 1)

def parent_keep(child, parent):
    child.parent = parent; child.matrix_parent_inverse = parent.matrix_world.inverted()

def wrap(o):
    """Put every mesh under a clean Empty pivot (same name) so meshopt quantization (which rewrites mesh-node transforms)
    never disturbs the asset origin or the rotation pivot of moving parts (Prism_Head, Lever_Arm, Lamp_Shrine_Crystal...)."""
    kids = list(o.children)
    name = o.name; o.name = name + '_geo'; o.data.name = name + '_geo'
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.matrix_world = o.matrix_world.copy(); e.parent = o.parent
    if o.parent: e.matrix_parent_inverse = o.matrix_parent_inverse.copy()
    o.parent = e; o.matrix_parent_inverse.identity(); o.matrix_basis.identity()
    for k in kids:
        mw = k.matrix_world.copy(); k.parent = e; k.matrix_world = mw
        if k.type == 'MESH': wrap(k)
    return e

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
    print('EXPORT', name, [(r.name, sum(tris(c) for c in r.children_recursive if c.type == 'MESH')) for r in roots], os.path.getsize(path))

def spread(roots, gap=1.5):
    pass  # assets stay at origin in the GLB; preview renderer lays them out

# ======================================================================= TREES
def pack_trees():
    reset(); roots = []
    spec = [('CommonTree_1', 'Tree_Oak_A', 0.32), ('CommonTree_3', 'Tree_Oak_B', 0.35), ('TwistedTree_1', 'Tree_Elder_A', 0.28),
            ('TwistedTree_3', 'Tree_Elder_B', 0.28), ('TwistedTree_5', 'Tree_Elder_C', 0.28), ('DeadTree_2', 'Tree_Gloom', 0.3)]
    for src, name, r in spec:
        o = import_asset(f'{QN}/{src}.gltf', name, center=False); lift_vcol(o, 0.45)
        # origin at trunk base: keep source pivot x/y (trunk), only drop to ground
        # geometric leaf normals (same fix as foliage pack): source custom normals
        # point up/out, so a raised camera lights every card as a pale sun-facing slab
        geometric_normals_leaves(o)
        # split-decimate: keep ~58% of the bark (solid trunk) and ~60% of the leaves
        roots.append(o); roots.append(lod_tree(o, min(0.62, r + 0.28), 0.60));
    # restyle: dreamy painterly bark (Neon), teal-sage leaves, the gloom tree goes violet-ash
    for m in bpy.data.materials:
        if m.name.startswith('Bark_NormalTree') or m.name.startswith('Bark_TwistedTree'): swap_basecolor(m, f'{DT}/bark.png'); set_tint(m, (1.0, 0.96, 1.0))
        if m.name.startswith('Bark_DeadTree'): set_tint(m, (0.62, 0.55, 0.72))
        if m.name.startswith('Leaves_NormalTree'): swap_basecolor(m, RS + '/Leaves_Oak_Dream.png'); m['lumen_emissive'] = [0.035, 0.05, 0.035]
        if m.name.startswith('Leaves_TwistedTree'): swap_basecolor(m, RS + '/Leaves_Elder_Dream.png'); m['lumen_emissive'] = [0.06, 0.12, 0.12]
    # two files so each stays well under the 3 MB Worker upload limit after base64 (see INTEGRATION.md)
    elder = [r for r in roots if r.name.startswith('Tree_Elder')]
    rest = [r for r in roots if not r.name.startswith('Tree_Elder')]
    export('lumen-trees-elder', elder)
    export('lumen-trees', rest)

def geometric_normals_leaves(o):
    """Recompute geometric normals on leaf-material faces only (bark keeps its source normals).
    Oak canopies shipped with upward-biased custom normals (mean nrm.y +0.59 vs face -0.19),
    so a raised camera lit the whole crown as a pale grey-white slab."""
    # separate, fix leaves, join back
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='MATERIAL')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts = [x for x in bpy.context.selected_objects]
    for p in parts:
        mat = p.data.materials[0].name if p.data.materials else ''
        if 'Leaves' in mat: geometric_normals(p)
    for x in bpy.data.objects: x.select_set(False)
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    out = bpy.context.view_layer.objects.active
    out.name = o.name; out.data.name = o.name
    return out

def geometric_normals(o):
    """2026-11-30 polish: drop the source's custom split normals (they point 'up'/'out of the bush'). With
    three.js DoubleSide those get negated on every back-facing card, which is what made bushes and grass read
    near-black. Geometric (smoothed per card) normals flip correctly, so both faces of a card are lit."""
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    if o.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    for p in o.data.polygons: p.use_smooth = True

# ===================================================================== FOLIAGE
def pack_foliage():
    reset(); roots = []
    spec = [('Bush_Common', 'Bush'), ('Bush_Common_Flowers', 'Bush_Flowers'), ('Fern_1', 'Fern'), ('Plant_1_Big', 'Plant_Broad'),
            ('Plant_7_Big', 'Plant_Low'), ('Grass_Wispy_Tall', 'Grass_Tall'), ('Grass_Common_Short', 'Grass_Short'),
            ('Flower_3_Group', 'Flowers_A'), ('Flower_4_Group', 'Flowers_B'), ('Clover_1', 'Clover'), ('Mushroom_Common', 'Mushroom'),
            ('Mushroom_Laetiporus', 'Mushroom_Shelf'), ('Rock_Medium_1', 'Rock_A'), ('Rock_Medium_2', 'Rock_B'), ('Rock_Medium_3', 'Rock_C'),
            ('Pebble_Round_1', 'Pebble_A'), ('Pebble_Round_3', 'Pebble_B'), ('RockPath_Round_Wide', 'Stepping_Stones')]
    LEAFY = {'Bush', 'Bush_Flowers', 'Fern', 'Plant_Broad', 'Plant_Low', 'Grass_Tall', 'Grass_Short', 'Flowers_A', 'Flowers_B', 'Clover'}
    for src, name in spec:
        o = import_asset(f'{QN}/{src}.gltf', name); lift_vcol(o, 0.62 if name in LEAFY else 0.5)
        if name in LEAFY: geometric_normals(o)
        if name == 'Mushroom_Shelf': o = lod(o, 0.3, ''); bpy.data.objects.remove(bpy.data.objects[name]); o.name = name
        if name == 'Stepping_Stones': mod_apply(o, 'DECIMATE', ratio=0.2)
        roots.append(o)
    roots = [bpy.data.objects[n] for _, n in spec]
    for m in bpy.data.materials:
        if m.name.startswith('Rocks'): swap_basecolor(m, DT + '/cloud_rock.png'); set_tint(m, (0.8, 0.76, 0.88))
        if m.name.startswith('PathRocks'): swap_basecolor(m, DT + '/stone.png'); set_tint(m, (0.85, 0.82, 0.9))
        if m.name.startswith('Flowers'): swap_basecolor(m, RS + '/Flowers_Dream.png'); m['lumen_emissive'] = [0.25, 0.2, 0.3]
        if m.name.startswith('Leaves_TwistedTree'): swap_basecolor(m, RS + '/Leaves_Elder_Dream.png')
        elif m.name.startswith('Leaves_NormalTree'): swap_basecolor(m, RS + '/Leaves_Oak_Dream.png')
        elif m.name.startswith('Leaves'): swap_basecolor(m, RS + '/Leaves_Dream.png')
        elif m.name.startswith('Grass'): swap_basecolor(m, RS + '/Grass_Dream.png')
        if m.name.startswith('Mushrooms'): set_tint(m, (1.0, 0.92, 1.0)); m['lumen_emissive'] = [0.35, 0.25, 0.45]
    # 2026-11-30 polish 2: Fern and Plant_Broad use the darkest leaves of the atlas; give them a lighter leaf texture
    for n in ('Fern', 'Plant_Broad'):
        for sl in bpy.data.objects[n].material_slots:
            if sl.material and sl.material.name.startswith('Leaves'):
                sl.material = sl.material.copy(); sl.material.name = 'Leaves_Bright'; swap_basecolor(sl.material, RS + '/Leaves_Bright_Dream.png')
                sl.material['lumen_emissive'] = [0.16, 0.18, 0.15]   # soft self-light so the shaded side of the tall leaves stays pastel
    export('lumen-foliage', roots)

# ===================================================================== VILLAGE
def place(src, loc=(0, 0, 0), rot=0, d=QV):
    objs = imp(f'{d}/{src}.gltf')
    top = [o for o in objs if o.parent is None]
    # 2026-11-30 polish: the glTF importer creates objects in QUATERNION rotation mode, so the old
    # `rotation_euler.z += rot` was a no-op and every back/side wall, side gable and vine faced the wrong way.
    # Compose the yaw into the world matrix instead (rotate about the piece's own origin, then move it).
    R = Matrix.Translation(Vector(loc)) @ Matrix.Rotation(math.radians(rot), 4, 'Z')
    for t in top:
        t.matrix_world = R @ t.matrix_world
    bpy.context.view_layer.update()
    return objs

def merge_material_slots(o):
    """2026-12-01 mobile pass: every kit piece imports its own copy of each material (MI_Plaster.003, ...), so a joined
    cottage had 42-66 slots -> 42-66 glTF primitives / draw calls even though post.mjs dedups them to 8 materials.
    Remap every face to one slot per base material name and drop the duplicate slots."""
    me = o.data; mats = list(me.materials); base = {}; order = []
    for m in mats:
        k = m.name.split('.')[0] if m else ''
        if k not in base: base[k] = m; order.append(k)
    idx = [order.index(m.name.split('.')[0] if m else '') for m in mats]
    mi = [0] * len(me.polygons); me.polygons.foreach_get('material_index', mi)
    me.materials.clear()
    for k in order: me.materials.append(base[k])
    me.polygons.foreach_set('material_index', [idx[i] for i in mi])   # after clear(): clearing slots resets the indices
    me.update()

def cottage(name, W, D, ys=1.0):
    """W x D metres (multiples of 2), single storey, round-tile roof, gables, door, windows, chimney, vines."""
    parts = []; H = 3.12
    hw, hd = W / 2, D / 2
    # walls: exterior faces -y in source; south (y=-hd) rot 0, north rot 180, east rot 90, west rot -90
    def wall(kind, loc, rot):
        out = place(kind, loc, rot)
        if 'Window_Wide_Round' in kind: out += place('Window_Wide_Round1', loc, rot)     # glass + frame fill the opening
        if 'Window_Thin_Round' in kind: out += place('Window_Thin_Round1', loc, rot)
        return out
    for i in range(W // 2):
        x = -hw + 1 + 2 * i
        parts += wall('Wall_Plaster_Door_Round' if i == (W // 2) // 2 else 'Wall_Plaster_Window_Wide_Round', (x, -hd, 0), 0)
        parts += wall('Wall_Plaster_WoodGrid' if i % 2 else 'Wall_Plaster_Window_Wide_Round', (-x, hd, 0), 180)
    for i in range(D // 2):
        y = -hd + 1 + 2 * i
        parts += wall('Wall_Plaster_Window_Thin_Round' if i % 2 == 0 else 'Wall_Plaster_Straight', (hw, y, 0), 90)
        parts += wall('Wall_Plaster_Straight' if i % 2 == 0 else 'Wall_Plaster_WoodGrid', (-hw, -y, 0), -90)
    for cx, cy in [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]: parts += place('Corner_Exterior_Wood', (cx, cy, 0))
    parts += place('Floor_WoodDark', (0, 0, 0.02)) if W == 2 else []
    roof = f'Roof_RoundTiles_{W}x{D}' if os.path.exists(f'{QV}/Roof_RoundTiles_{W}x{D}.gltf') else f'Roof_RoundTiles_{D}x{W}'
    rot = 0 if roof.endswith(f'{W}x{D}') else 90
    r = place(roof, (0, 0, H), rot); parts += r
    # centre the roof on the footprint (Roof_RoundTiles_6x4 is authored ~2.35 m off-centre along its ridge)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in r if o.type == 'MESH' for v in o.data.vertices]
    cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2; cy = (max(p.y for p in pts) + min(p.y for p in pts)) / 2
    for t in [o for o in r if o.parent is None]: t.matrix_world = Matrix.Translation((-cx, -cy, 0)) @ t.matrix_world
    # find ridge axis from the roof's highest vertices
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ v.co for o in r if o.type == 'MESH' for v in o.data.vertices]
    zmax = max(p.z for p in pts); top = [p for p in pts if p.z > zmax - 0.15]
    ex = max(p.x for p in top) - min(p.x for p in top); ey = max(p.y for p in top) - min(p.y for p in top)
    ridge_x = ex > ey
    gw = D if ridge_x else W   # gable spans the dimension perpendicular to the ridge
    g = f'Roof_Front_Brick{gw}'
    if ridge_x:
        parts += place(g, (hw, 0, H), 90); parts += place(g, (-hw, 0, H), -90)
    else:
        parts += place(g, (0, -hd, H), 0); parts += place(g, (0, hd, H), 180)
    # door, windows (glass picks up a warm emissive in post), chimney, vines
    # the door leaf's origin is its hinge edge, 0.53 m left of the opening centre; the opening is wall segment (W//2)//2
    parts += place('Door_1_Round', (-0.53 + (-hw + 1 + 2 * ((W // 2) // 2)), -hd - 0.02, 0), 0)
    chim = place('Prop_Chimney', (hw * 0.45, hd * 0.35, H + 0.6)); parts += chim
    parts += place('Prop_Vine1', (-hw + 0.6, -hd - 0.12, 2.6), 0)
    parts += place('Prop_Vine2', (hw + 0.12, 0.4, 2.7), 90)
    if ys != 1.0:   # squash the depth but keep the chimney at true scale (just move it with the roof)
        for t in [p_ for p_ in parts if p_.parent is None]:
            if t in chim: t.matrix_world = Matrix.Translation((0, t.matrix_world.translation.y * (ys - 1), 0)) @ t.matrix_world
            else: t.matrix_world = Matrix.Diagonal((1.0, ys, 1.0, 1.0)) @ t.matrix_world
        bpy.context.view_layer.update()
    o = join(parts, name); cleanup_empties(); merge_material_slots(o)
    xs = [v.co for v in o.data.vertices]
    print('COTTAGE', name, 'walls', W, D, 'aabb_centre_offset', [round((max(v[i] for v in xs) + min(v[i] for v in xs)) / 2, 3) for i in range(2)])
    ground_origin(o)
    return o

def slim_apple_crate(o):
    """FarmCrate_Apple is 4,028 tris for a 0.7 m prop: drop the apples buried under the top layer, then decimate the
    apples, the two turned handles and the tiny metal brackets. Planks stay as they are (2 tris each)."""
    me = o.data; mats = [m.name.split('.')[0] for m in me.materials]   # names get .001 suffixes when other props share them
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    seen = set(); kill = []; apple_faces = None
    for f in list(bm.faces):
        if f.index in seen: continue
        st = [f]; isl = []
        while st:
            g = st.pop()
            if g.index in seen: continue
            seen.add(g.index); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: st.append(h)
        if mats[isl[0].material_index] == 'MI_Trim_Props_Vertex':
            zmax = max(v.co.z for g in isl for v in g.verts); nt = sum(len(g.verts) - 2 for g in isl)
            # each apple is a 60-tri top + a 32-tri underside; undersides and apples buried under the top layer never show
            if nt < 40 or zmax < 0.14: kill += isl
            else: apple_faces = isl
    bmesh.ops.delete(bm, geom=list({f for f in kill}), context='FACES')
    # one hidden 'apple bed' quad under the top layer so the gaps between apples read red, not as an empty crate
    col = bm.loops.layers.color.active or (bm.loops.layers.float_color.active if hasattr(bm.loops.layers, 'float_color') else None)
    uvl = bm.loops.layers.uv.active
    ref = apple_faces[0].loops[0]
    vs = [bm.verts.new(c) for c in ((-0.27, -0.15, 0.125), (0.27, -0.15, 0.125), (0.27, 0.15, 0.125), (-0.27, 0.15, 0.125))]
    f = bm.faces.new(vs); f.material_index = apple_faces[0].material_index; f.normal_update()
    if f.normal.z < 0: f.normal_flip()
    for l in f.loops:
        if uvl: l[uvl].uv = ref[uvl].uv
        if col: l[col] = ref[col]
    bm.to_mesh(me); bm.free()
    keep = {'MI_Trim_Props_Vertex': 0.2, 'MI_Trim_Metal': 0.12}
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    # decimate per material: separate, decimate, join back
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    parts = [x for x in bpy.context.selected_objects]
    for p_ in parts:
        mn = p_.data.materials[p_.data.polygons[0].material_index].name.split('.')[0] if p_.data.polygons else ''
        if mn in keep: mod_apply(p_, 'DECIMATE', ratio=keep[mn], use_collapse_triangulate=True)
        elif mn == 'MI_Trim_Furniture':
            # only the two lathe-turned handles are dense (180 tris each); collapse just those faces via a vertex group
            vg = p_.vertex_groups.new(name='dense')
            bm2 = bmesh.new(); bm2.from_mesh(p_.data); bm2.verts.ensure_lookup_table(); seen2 = set(); dense = []
            for v in bm2.verts:
                if v.index in seen2: continue
                st = [v]; isl = []
                while st:
                    w = st.pop()
                    if w.index in seen2: continue
                    seen2.add(w.index); isl.append(w.index); st += [e.other_vert(w) for e in w.link_edges]
                if len(isl) > 60: dense += isl     # the handles; planks are 4-8 verts each
            bm2.free(); vg.add(dense, 1.0, 'REPLACE')
            mod_apply(p_, 'DECIMATE', ratio=0.5, vertex_group='dense', use_collapse_triangulate=True)
            if 'dense' in p_.vertex_groups: p_.vertex_groups.remove(p_.vertex_groups['dense'])
    print('CRATE_PARTS', [(p_.data.materials[0].name if p_.data.materials else '', tris(p_)) for p_ in parts])
    name = o.name
    o = join(parts, name)
    print('CRATE_APPLES tris', tris(o))
    return o

def pack_village():
    reset(); roots = []
    roots.append(cottage('Cottage_Small', 4, 4))
    roots.append(cottage('Cottage_Long', 6, 4))
    roots.append(cottage('Cottage_Wide', 6, 6))
    roots.append(cottage('Cottage_Large', 8, 6))
    # 6 x 5 m walls: the 6x6 build with its depth scaled 5/6 (kit walls come in 2 m modules; side windows and the roof
    # tiles along the ridge get ~17% narrower; front/back walls, door, gables, chimney and height stay at true scale)
    roots.append(cottage('Cottage_Medium', 6, 6, ys=5 / 6))   # chimney kept at true scale   # 8 m eave front (door side) x 6 m deep; Roof_RoundTiles_6x8 turned 90 deg, gables east/west
    for src, name, d in [('Prop_Wagon', 'Wagon', QV), ('Prop_Crate', 'Crate', QV), ('Prop_WoodenFence_Single', 'Fence', QV),
                         ('Prop_Vine1', 'Vine_Hang_A', QV), ('Prop_Vine4', 'Vine_Hang_B', QV), ('Barrel', 'Barrel', QP), ('Stall_Empty', 'Stall', QP),
                         ('Bench', 'Bench', QP), ('Lantern_Wall', 'Lantern_Wall', QP), ('Banner_1', 'Banner', QP), ('FarmCrate_Apple', 'Crate_Apples', QP),
                         ('Bucket_Wooden_1', 'Bucket', QP)]:
        o = import_asset(f'{d}/{src}.gltf', name, center=name not in ('Lantern_Wall', 'Banner', 'Vine_Hang_A', 'Vine_Hang_B'),
                         origin=name not in ('Lantern_Wall', 'Banner', 'Vine_Hang_A', 'Vine_Hang_B'))
        if name == 'Crate_Apples': o = slim_apple_crate(o)
        roots.append(o)
    for m in bpy.data.materials:
        if m.name.startswith('MI_RoundTiles'): swap_basecolor(m, RS + '/Roof_Dream.png')
        if m.name.startswith('MI_Plaster'): swap_basecolor(m, RS + '/Plaster_Dream.png')
        if m.name == 'MI_WoodTrim' or m.name.startswith('MI_WoodTrim.'): swap_basecolor(m, RS + '/WoodTrim_Dream.png')
    pal = {'MI_Plaster': (1.0, 0.97, 0.98), 'MI_RoundTiles': (1.0, 1.0, 1.0), 'MI_WoodTrim': (1.0, 0.96, 0.98), 'MI_WoodTrim_Wear': (0.92, 0.84, 0.9),
           'MI_Brick': (0.95, 0.88, 0.95), 'MI_UnevenBrick': (0.95, 0.88, 0.95), 'MI_RockTrim': (0.92, 0.9, 1.0), 'MI_Vine': (0.85, 1.0, 0.92),
           'MI_Banner': (0.85, 0.8, 1.0)}
    for m in bpy.data.materials:
        for k, v in pal.items():
            if m.name == k or m.name.startswith(k + '.'): set_tint(m, v)
        if m.name.startswith('MI_WindowGlass'): m['lumen_emissive'] = [1.0, 0.72, 0.38]
    export('lumen-village', roots)

# ====================================================================== MYSTIC (modelled here)
def shard(bm, base, axis, r, h, sides=6, tip=0.25, jit=0.15):
    axis = axis.normalized(); q = axis.to_track_quat('Z', 'Y'); rot = q.to_matrix()
    ring0, ring1 = [], []
    for i in range(sides):
        a = i / sides * math.tau; rr = r * (1 + random.uniform(-jit, jit))
        ring0.append(bm.verts.new(base + rot @ Vector((math.cos(a) * rr * 0.85, math.sin(a) * rr * 0.85, 0))))
        ring1.append(bm.verts.new(base + rot @ Vector((math.cos(a) * rr, math.sin(a) * rr, h * (1 - tip)))))
    apex = bm.verts.new(base + rot @ Vector((random.uniform(-0.1, 0.1) * r, random.uniform(-0.1, 0.1) * r, h)))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((ring0[i], ring0[j], ring1[j], ring1[i])); bm.faces.new((ring1[i], ring1[j], apex))
    bm.faces.new(list(reversed(ring0)))

def rock(name, r=1.0, sq=0.6, det=3, seed=0, mat=None, flat_bottom=True):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=det, radius=r)
    for v in bm.verts:
        n = noise.noise(v.co * 1.3 + Vector((seed, seed * 2, 0)))
        v.co *= 1 + 0.25 * n; v.co.z *= sq
        if flat_bottom and v.co.z < -0.05 * r: v.co.z = -0.05 * r + (v.co.z + 0.05 * r) * 0.15
    o = bm_to_obj(bm, name, mat, smooth=True); return o

def crystal_cluster(name, n, R, H, col, mat_c, mat_rock, seed):
    random.seed(seed); bm = bmesh.new()
    shard(bm, Vector((0, 0, 0)), Vector((0, 0, 1)), R * 0.32, H, 6)
    for i in range(n):
        a = random.uniform(0, math.tau); d = random.uniform(0.15, 0.6) * R
        tilt = Vector((math.cos(a) * random.uniform(0.3, 0.8), math.sin(a) * random.uniform(0.3, 0.8), 1))
        shard(bm, Vector((math.cos(a) * d, math.sin(a) * d, 0)), tilt, R * random.uniform(0.1, 0.22), H * random.uniform(0.3, 0.75), random.choice((5, 6)))
    o = bm_to_obj(bm, name, mat_c, smooth=False)
    vcol_gradient(o, lambda v: (0.3 + 0.7 * min(1, max(0, v.z / H)),) * 3)
    base = rock(name + '_rock', R * 0.75, 0.35, 2, seed, mat_rock); base.location.z = -0.05
    o2 = join([o, base], name); return o2

def island(name, mat_top, mat_rock, seed, segs=40):
    """unit island: top radius ~1 (scale by half-size), meadow top at z=0, rock underside tapering to z~-2.6, hanging roots"""
    random.seed(seed); bm = bmesh.new(); rings = []
    prof = [(0.0, 1.0), (-0.12, 1.04), (-0.35, 0.96), (-0.8, 0.78), (-1.4, 0.5), (-2.0, 0.24), (-2.6, 0.05)]
    for zi, (z, rr) in enumerate(prof):
        ring = []
        for i in range(segs):
            a = i / segs * math.tau; p = Vector((math.cos(a), math.sin(a), 0))
            wob = 1 + 0.08 * noise.noise(p * 2.2 + Vector((seed, 0, z))) + (0.12 * noise.noise(p * 5 + Vector((0, seed, z * 3))) if zi > 1 else 0)
            ring.append(bm.verts.new((p.x * rr * wob, p.y * rr * wob, z + (0.1 * noise.noise(p * 4 + Vector((z, seed, 1))) if zi > 1 else 0))))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(segs):
            j = (i + 1) % segs; f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    top = bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
    top.material_index = 0
    for f in bm.faces:
        f.material_index = 0 if f is top or (f.calc_center_median().z > -0.13) else 1
    bmesh.ops.triangulate(bm, faces=[top])
    o = bm_to_obj(bm, name, None, smooth=True); o.data.materials.append(mat_top); o.data.materials.append(mat_rock)
    mod_apply(o, 'SUBSURF', levels=1)
    uv_project(o, 'cube', 0.5)
    # hanging roots (thin tubes) under the lip
    roots = []
    for i in range(7):
        a = random.uniform(0, math.tau); r0 = random.uniform(0.5, 0.85); L = random.uniform(0.6, 1.6)
        cu = bpy.data.curves.new('root', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.025; cu.bevel_resolution = 1
        sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
        for k, bp in enumerate(sp.bezier_points):
            t = k / 2; bp.co = (math.cos(a) * r0 * (1 - 0.3 * t), math.sin(a) * r0 * (1 - 0.3 * t), -0.5 - t * L); bp.handle_left_type = bp.handle_right_type = 'AUTO'
        sp.bezier_points[2].radius = 0.2
        ob = bpy.data.objects.new('root', cu); bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        for x in bpy.data.objects: x.select_set(False)
        ob.select_set(True); bpy.ops.object.convert(target='MESH'); ob.data.materials.clear(); ob.data.materials.append(bpy.data.materials['Isl_Root'])
        roots.append(ob)
    return join([o] + roots, name)

def pack_mystic():
    reset(); roots = []
    M_cry = {k: mat_new(f'Crystal_{k}', c, 0.12, emis=c, emis_str=0.45, vcol=True) for k, c in
             [('Lilac', (0.5, 0.36, 1.0)), ('Aqua', (0.2, 0.8, 1.0)), ('Gold', (1.0, 0.72, 0.25)), ('Rose', (1.0, 0.4, 0.72))]}
    M_rock = mat_new('Isl_Rock', (0.9, 0.86, 1.0), 0.95, img=f'{DT}/cloud_rock.png')
    M_grass = mat_new('Isl_Grass', (1, 1, 1), 1.0, img=f'{DT}/grass.png')
    M_stone = mat_new('Temple_Stone', (1, 1, 1), 0.9, img=f'{DT}/stone.png')
    M_root = mat_new('Isl_Root', (0.42, 0.33, 0.38), 0.9)
    M_wood = mat_new('Wood_Dark', (1, 1, 1), 0.85, img=f'{DT}/bark.png')
    M_iron = mat_new('Iron_Dusk', (0.18, 0.16, 0.24), 0.45, metal=0.7)
    M_glow = mat_new('Lamp_Glow', (1.0, 0.85, 0.55), 0.3, emis=(1.0, 0.7, 0.35), emis_str=4.0)
    M_brass = mat_new('Brass', (0.95, 0.78, 0.45), 0.35, metal=0.8)
    M_rope = mat_new('Rope', (1, 1, 1), 0.9, img=f'{VT}/vine_bark.png')
    # crystal clusters
    roots.append(crystal_cluster('Crystal_Cluster_A', 7, 1.0, 2.2, None, M_cry['Lilac'], M_rock, 3))
    roots.append(crystal_cluster('Crystal_Cluster_B', 5, 0.7, 1.5, None, M_cry['Aqua'], M_rock, 5))
    roots.append(crystal_cluster('Crystal_Cluster_C', 9, 1.4, 3.6, None, M_cry['Rose'], M_rock, 9))
    for o in roots: uv_project(o, 'cube', 0.6)
    # prism (Prism Hollow): base + turnable head, pivot at head centre (z=1.45 in game units)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.78, radius2=0.58, depth=0.8); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.4))
    b = bm_to_obj(bm, 'Prism_Base', M_stone); mod_apply(b, 'BEVEL', width=0.06, segments=2); uv_project(b, 'cube', 0.8)
    ring = bmesh.new(); bmesh.ops.create_cone(ring, cap_ends=False, segments=24, radius1=0.62, radius2=0.62, depth=0.08); bmesh.ops.translate(ring, verts=ring.verts, vec=(0, 0, 0.84))
    rr_ = bm_to_obj(ring, 'ring', M_brass, smooth=True); mod_apply(rr_, 'SOLIDIFY', thickness=0.05)
    b = join([b, rr_], 'Prism_Base'); roots.append(b)
    bm = bmesh.new(); top = bm.verts.new((0, 0, 0.55)); bot = bm.verts.new((0, 0, -0.55)); mid = [bm.verts.new((math.cos(i / 6 * math.tau) * 0.42, math.sin(i / 6 * math.tau) * 0.42, 0)) for i in range(6)]
    for i in range(6): j = (i + 1) % 6; bm.faces.new((mid[i], mid[j], top)); bm.faces.new((mid[j], mid[i], bot))
    h = bm_to_obj(bm, 'Prism_Head', M_cry['Gold']); vcol_gradient(h, lambda v: (0.8 + 0.2 * v.z, 0.8 + 0.2 * v.z, 0.85))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.08, radius2=0.0, depth=0.35)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-90), 3, 'X')); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, -0.62, 0))
    arrow = bm_to_obj(bm, 'arrow', M_glow); h = join([h, arrow], 'Prism_Head'); h.location.z = 1.45; uv_project(h, 'cube'); roots.append(h)
    # anchor crystal (Drifting Isles)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=0.62, radius2=0.42, depth=0.9); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.45))
    ab = bm_to_obj(bm, 'Anchor_Base', M_rock); mod_apply(ab, 'BEVEL', width=0.05, segments=2); uv_project(ab, 'cube', 0.8)
    for i in range(3):
        rk = rock(f'ar{i}', 0.25, 0.6, 1, i * 3, M_rock); a = i * 2.1; rk.location = (math.cos(a) * 0.62, math.sin(a) * 0.62, 0.05); uv_project(rk, 'cube')
        ab = join([ab, rk], 'Anchor_Base')
    roots.append(ab)
    random.seed(21); bm = bmesh.new(); shard(bm, Vector((0, 0, -0.75)), Vector((0, 0, 1)), 0.26, 1.5, 6, 0.3, 0.05)
    for k in range(3):
        a = k * 2.1 + 0.4; shard(bm, Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, -0.65)), Vector((math.cos(a) * 0.5, math.sin(a) * 0.5, 1)), 0.1, 0.7, 5)
    ac = bm_to_obj(bm, 'Anchor_Crystal', M_cry['Gold']); vcol_gradient(ac, lambda v: (0.55 + 0.45 * (v.z + 0.75) / 1.5,) * 3); ac.location.z = 1.4; uv_project(ac, 'cube'); roots.append(ac)
    # floating islands (unit size; scale x/y by half-size, z by ~half-size*0.8)
    roots.append(island('Island_A', M_grass, M_rock, 4)); roots.append(lod(roots[-1], 0.3))
    roots.append(island('Island_B', M_grass, M_rock, 8)); roots.append(lod(roots[-1], 0.3))
    # lamp post (kind 'post'): post 2.6 m, curled iron arm, lantern hanging at (0.7, 2.25) game units (x right, y up)
    parts = []
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.11, radius2=0.08, depth=2.7); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 1.35))
    p = bm_to_obj(bm, 'post', M_wood, smooth=True); uv_project(p, 'cyl'); parts.append(p)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.24, radius2=0.14, depth=0.3); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.15))
    parts.append(bm_to_obj(bm, 'foot', M_stone, smooth=False))
    cu = bpy.data.curves.new('arm', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.03; cu.bevel_resolution = 2
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(3)
    for bp, co in zip(sp.bezier_points, [(0, 0, 2.45), (0.35, 0, 2.62), (0.7, 0, 2.55), (0.7, 0, 2.42)]): bp.co = co; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new('arm', cu); bpy.context.scene.collection.objects.link(ob)
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH'); ob.data.materials.append(M_iron); parts.append(ob)
    # lantern cage: 4 iron bars + caps around a glowing glass core
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.2, radius2=0.04, depth=0.14); bmesh.ops.translate(bm, verts=bm.verts, vec=(0.7, 0, 2.38))
    parts.append(bm_to_obj(bm, 'cap', M_iron))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.12, radius2=0.18, depth=0.06); bmesh.ops.translate(bm, verts=bm.verts, vec=(0.7, 0, 2.0))
    parts.append(bm_to_obj(bm, 'cap2', M_iron))
    for i in range(4):
        a = i / 4 * math.tau + math.pi / 4
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(0.025, 0.025, 0.34)); bmesh.ops.translate(bm, verts=bm.verts, vec=(0.7 + math.cos(a) * 0.15, math.sin(a) * 0.15, 2.17))
        parts.append(bm_to_obj(bm, 'bar', M_iron))
    lamp = join(parts, 'Lamp_Post')
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.12); bmesh.ops.scale(bm, verts=bm.verts, vec=(1, 1, 1.3))
    g = bm_to_obj(bm, 'Lamp_Post_Glow', M_glow, smooth=True); g.location = (0.7, 0, 2.18); parent_keep(g, lamp)
    roots.append(lamp)
    # shrine lamp (kind 'shrine'): carved stone basin r 0.7-0.9, floating crystal at 1.4 ("spin"), glowing mushroom ring
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.9, radius2=0.72, depth=0.5); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.25))
    sh = bm_to_obj(bm, 'Lamp_Shrine', M_stone); mod_apply(sh, 'BEVEL', width=0.05, segments=2)
    for i in range(4):
        a = i / 4 * math.tau
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.09, radius2=0.06, depth=0.75); bmesh.ops.translate(bm, verts=bm.verts, vec=(math.cos(a) * 0.6, math.sin(a) * 0.6, 0.85))
        pil = bm_to_obj(bm, 'pil', M_stone); sh = join([sh, pil], 'Lamp_Shrine')
    uv_project(sh, 'cube', 0.8)
    random.seed(31); bm = bmesh.new(); shard(bm, Vector((0, 0, -0.38)), Vector((0, 0, 1)), 0.2, 0.76, 6, 0.35, 0.05)
    bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.faces[:], axis='Z', merge_dist=0.0) if False else None
    cr = bm_to_obj(bm, 'Lamp_Shrine_Crystal', M_glow); cr.location.z = 1.4; parent_keep(cr, sh)
    roots.append(sh)
    # rope bridge kit (instancing): plank 1.7 x 0.32 (along walk axis 0.32), post, and a 1 m rope segment along +Y to scale
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(1.7, 0.3, 0.07))
    for v in bm.verts: v.co.z += 0.015 * noise.noise(v.co * 7); v.co.x *= 1 + 0.03 * noise.noise(v.co * 3 + Vector((5, 0, 0)))
    pl = bm_to_obj(bm, 'Bridge_Plank', M_wood); mod_apply(pl, 'BEVEL', width=0.012, segments=1); uv_project(pl, 'cube', 1.5); roots.append(pl)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=7, radius1=0.07, radius2=0.055, depth=1.0); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.5))
    po = bm_to_obj(bm, 'Bridge_Post', M_wood, smooth=True); uv_project(po, 'cyl')
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=10, radius1=0.085, radius2=0.085, depth=0.07); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.85))
    wrap = bm_to_obj(bm, 'wrap', M_rope, smooth=True); uv_project(wrap, 'cyl'); po = join([po, wrap], 'Bridge_Post'); roots.append(po)
    cu = bpy.data.curves.new('rope', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.028; cu.bevel_resolution = 1; cu.resolution_u = 6
    sp = cu.splines.new('POLY'); sp.points.add(1); sp.points[0].co = (0, -0.5, 0, 1); sp.points[1].co = (0, 0.5, 0, 1)   # centred: z -0.5..0.5 in glTF (was 0..-1)
    ob = bpy.data.objects.new('Bridge_Rope', cu); bpy.context.scene.collection.objects.link(ob)
    for x in bpy.data.objects: x.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.convert(target='MESH'); ob.data.materials.append(M_rope); uv_project(ob, 'cyl'); roots.append(ob)
    # lever: base, arm pivot (named Lever_Arm, rotate about X), knob glow
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.45, radius2=0.35, depth=0.4); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.2))
    lb = bm_to_obj(bm, 'Lever_Base', M_stone); mod_apply(lb, 'BEVEL', width=0.04, segments=2); uv_project(lb, 'cube')
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=0.3, radius2=0.3, depth=0.06); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.4))
    bnd = bm_to_obj(bm, 'band', M_brass, smooth=True); mod_apply(bnd, 'SOLIDIFY', thickness=0.04); lb = join([lb, bnd], 'Lever_Base'); roots.append(lb)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.05, radius2=0.04, depth=1.1); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.55))
    arm = bm_to_obj(bm, 'Lever_Arm', M_iron, smooth=True)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.12); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 1.12))
    kn = bm_to_obj(bm, 'knob', M_glow, smooth=True); arm = join([arm, kn], 'Lever_Arm'); arm.location.z = 0.4; parent_keep(arm, lb)
    export('lumen-mystic', roots)

# ====================================================================== TEMPLE (modelled here)
def fluted_column(name, r, h, flutes=16, mat=None, broken=False):
    bm = bmesh.new(); segs = flutes * 2; rings = []
    zs = [0, 0.14, 0.2, h - 0.3, h - 0.22, h - 0.12, h]
    rad = [r * 1.32, r * 1.32, r * 1.12, r * 0.98, r * 1.12, r * 1.38, r * 1.38]
    for k, z in enumerate(zs):
        ring = []
        for i in range(segs):
            a = i / segs * math.tau; f = (0.93 if (i % 2 and 2 <= k <= 3) else 1.0)
            sq = k in (0, 1, 5, 6)
            if sq:  # square plinth / abacus
                c, s = math.cos(a), math.sin(a); m = max(abs(c), abs(s)); x, y = c / m * rad[k] * 0.9, s / m * rad[k] * 0.9
            else: x, y = math.cos(a) * rad[k] * f, math.sin(a) * rad[k] * f
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(segs):
            j = (i + 1) % segs; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    if broken:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, h * 0.55), plane_no=(0.35, 0.2, 1), clear_outer=True)
        edges = [e for e in bm.edges if e.is_boundary]; bmesh.ops.holes_fill(bm, edges=edges)
        for v in bm.verts:
            if v.co.z > h * 0.4: v.co.z += 0.12 * noise.noise(v.co * 6)
    o = bm_to_obj(bm, name, mat, smooth=False); uv_column(o); return o

def uv_column(o, around=0.5, per_m=0.125, cap=0.25):
    """Cylindrical UVs for the columns: 0.5 texture repeat around (4 tile columns, ~0.6 m at r 0.4) and 0.125 per metre
    upwards (1 tile = 1 m), so a 4 m column reads as four stacked drums instead of a fine checkerboard. Flat caps
    (plinth/abacus tops, break face) get a planar map."""
    me = o.data
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for p in me.polygons:
        li = list(p.loop_indices)
        if abs(p.normal.z) > 0.7:
            for l in li:
                c = me.vertices[me.loops[l].vertex_index].co; uv[l].uv = (c.x * cap + 0.5, c.y * cap + 0.5)
            continue
        cen = p.center; a0 = math.atan2(cen.y, cen.x)
        for l in li:
            c = me.vertices[me.loops[l].vertex_index].co; a = math.atan2(c.y, c.x)
            while a - a0 > math.pi: a -= math.tau        # keep each face on one side of the seam
            while a - a0 < -math.pi: a += math.tau
            uv[l].uv = (a / math.tau * around + 0.5, c.z * per_m)

def pack_temple():
    reset(); roots = []
    M_sand = mat_new('Temple_Sand', (1, 1, 1), 0.9, img=f'{DT}/temple_tile.png')
    M_stone = mat_new('Temple_Stone', (1, 1, 1), 0.9, img=f'{DT}/stone.png')
    M_gold = mat_new('Sun_Gold', (1.0, 0.82, 0.42), 0.3, metal=0.7, emis=(0.6, 0.35, 0.05), emis_str=0.4)
    M_moss = mat_new('Moss_Overlay', (1, 1, 1), 1.0, img=f'{VT}/vine_moss.png')
    roots.append(fluted_column('Column', 0.4, 4.0, mat=M_sand))
    roots.append(fluted_column('Column_Broken', 0.4, 4.0, mat=M_sand, broken=True))
    # arch: two columns + segmented arc lintel (span 3 m)
    a1 = fluted_column('a1', 0.32, 3.2, mat=M_sand); a1.location.x = -1.6
    a2 = fluted_column('a2', 0.32, 3.2, mat=M_sand); a2.location.x = 1.6
    bm = bmesh.new(); n = 9; prev = None
    for i in range(n + 1):
        t = i / n * math.pi; R1, R2 = 1.6 + 0.42, 1.6 - 0.42 + 0.1
        o_ = Vector((-math.cos(t), 0, math.sin(t)))
        ring = [bm.verts.new((o_.x * R, y, 3.2 + o_.z * R * 0.75)) for R in (R1, R2) for y in (-0.35, 0.35)]
        if prev:
            a, b = prev, ring
            for f in ((a[0], a[1], b[1], b[0]), (a[2], b[2], b[3], a[3]), (a[0], b[0], b[2], a[2]), (a[1], a[3], b[3], b[1])): bm.faces.new(f)
        else: bm.faces.new((ring[0], ring[2], ring[3], ring[1]))
        prev = ring
    bm.faces.new((prev[0], prev[1], prev[3], prev[2]))
    arc = bm_to_obj(bm, 'arc', M_stone); mod_apply(arc, 'BEVEL', width=0.03, segments=1); uv_project(arc, 'cube', 0.7)
    roots.append(join([a1, a2, arc], 'Arch'))
    # obelisk
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.55, radius2=0.36, depth=5.0); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 2.5 + 0.4))
    top = bm.verts.new((0, 0, 5.9 + 0.4))
    up = [v for v in bm.verts if abs(v.co.z - 5.4) < 0.01]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(abs(v.co.z - 5.4) < 0.01 for v in f.verts)], context='FACES_ONLY')
    up.sort(key=lambda v: math.atan2(v.co.y, v.co.x))
    for i in range(4): bm.faces.new((up[i], up[(i + 1) % 4], top))
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, 0.2)) @ Matrix.Diagonal((1.4, 1.4, 0.4, 1)))
    ob = bm_to_obj(bm, 'Obelisk', M_stone); bmesh.ops.rotate if False else None; uv_project(ob, 'cube', 0.7)
    ob.data.polygons.foreach_set('material_index', [0] * len(ob.data.polygons)); roots.append(ob)
    # sundial disc with hour stones + gnomon (game: gnomon 1x8x1 box at the dial centre, dial plane r~6)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=6.2, radius2=6.0, depth=0.06); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.03))   # was 0.25 m thick
    d = bm_to_obj(bm, 'Sundial', M_sand); uv_project(d, 'cube', 0.2)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=5.2, radius2=5.2, depth=0.06); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.08))
    rg = bm_to_obj(bm, 'ring', M_gold, smooth=True); mod_apply(rg, 'SOLIDIFY', thickness=0.12)
    parts = [d, rg]
    for i in range(12):
        a = i / 12 * math.tau
        th = 0.285 if i % 3 else 0.41   # same visible height above the (now 0.06 m) disc as before, bottoms resting on the ground
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(0.5, 0.28, th))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, th / 2)); bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, 'Z'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(math.sin(a) * 5.7, math.cos(a) * 5.7, 0))
        hs = bm_to_obj(bm, 'hs', M_stone); mod_apply(hs, 'BEVEL', width=0.04, segments=1); uv_project(hs, 'cube'); parts.append(hs)
    roots.append(join(parts, 'Sundial'))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(1.0, 1.0, 8.0)); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 4.0))
    gn = bm_to_obj(bm, 'Gnomon', M_sand); mod_apply(gn, 'BEVEL', width=0.06, segments=2); uv_project(gn, 'cube', 0.3)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.75, radius2=0.0, depth=0.9); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 8.45))
    cap = bm_to_obj(bm, 'cap', M_gold); roots.append(join([gn, cap], 'Gnomon'))
    # altar / shrine block, broken rubble, wall block with moss band
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=1.8, radius2=1.4, depth=1.2); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.6))
    al = bm_to_obj(bm, 'Altar', M_sand); mod_apply(al, 'BEVEL', width=0.06, segments=2); uv_project(al, 'cube', 0.35); roots.append(al)
    rub = []
    for i in range(6):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); s = random.uniform(0.35, 0.8); bmesh.ops.scale(bm, verts=bm.verts, vec=(s * 1.3, s, s * 0.7))
        for v in bm.verts: v.co += Vector((noise.noise(v.co * 3 + Vector((i, 0, 0))), noise.noise(v.co * 3 + Vector((0, i, 0))), 0)) * 0.06
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(random.uniform(-0.4, 0.4), 3, 'Y') @ Matrix.Rotation(random.uniform(0, 6), 3, 'Z'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(random.uniform(-1.2, 1.2), random.uniform(-1.2, 1.2), s * 0.3))
        b_ = bm_to_obj(bm, 'rb', M_stone if i % 2 else M_sand); mod_apply(b_, 'BEVEL', width=0.03, segments=1); uv_project(b_, 'cube', 0.7); rub.append(b_)
    roots.append(join(rub, 'Rubble'))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(4, 1.2, 4)); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 2))
    w = bm_to_obj(bm, 'Wall_Block', M_sand); mod_apply(w, 'BEVEL', width=0.08, segments=2); uv_project(w, 'cube', 0.3)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, verts=bm.verts, vec=(4.1, 1.3, 0.5)); bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 3.95))
    cor = bm_to_obj(bm, 'cor', M_stone); mod_apply(cor, 'BEVEL', width=0.05, segments=1); uv_project(cor, 'cube', 0.5)
    roots.append(join([w, cor], 'Wall_Block'))
    export('lumen-temple', roots)

packs = {'trees': pack_trees, 'foliage': pack_foliage, 'village': pack_village, 'mystic': pack_mystic, 'temple': pack_temple}
for k in (packs if args[0] == 'all' else args):
    print('=== PACK', k); packs[k]()
