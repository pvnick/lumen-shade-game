
# Lumen props diverge -- variant A "Dawn Reliquary" Sun-Prism Mirror.
# blender -b --python mirror_a.py -- <out_dir>
# Two root objects: Mirror_Base (static, origin bottom-centre, sits in MirrorBase footprint r<=0.62)
# and Mirror_Head (origin = gimbal centre, Blender z 1.52 -> rotates with MirrorGimbal yaw).
# Head faces Blender -Y (= glTF/Babylon +Z, the gimbal's beam direction). Face disc = "Mirror_Face" (code reassigns the emissive faceMat).
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/workspace/lumen-props-out/blender'
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def mat(name, hexc, rough=0.85, metal=0.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = tuple(int(hexc[i:i+2], 16) / 255 for i in (0, 2, 4))
    lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*lin, 1); b.inputs['Emission Strength'].default_value = emit
    m.diffuse_color = (*lin, 1)
    return m
STONE = mat('A_Stone', 'EDE3D1', 0.9); STONE2 = mat('A_StoneShade', 'D8C8AE', 0.9)
GOLD = mat('A_Gold', 'E6BE6A', 0.38, 0.75); FACE = mat('MirrorFace', 'FFE7A8', 0.2, 0.0, 1.0)

def obj_from_bm(name, bm, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    me.materials.append(m)
    for p in me.polygons: p.use_smooth = False
    return o

def frustum(r0, r1, z0, z1, seg, name, m, rot=math.pi/8):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=z1 - z0, matrix=Matrix.Translation((0, 0, (z0 + z1) / 2)) @ Matrix.Rotation(rot, 4, 'Z'))
    return obj_from_bm(name, bm, m)

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); objs[0].name = name; objs[0].data.name = name
    return objs[0]

# ---- base (static): stepped octagonal plinth, tapered shaft with gold inlay band, carved capital + swivel socket
parts = [frustum(0.62, 0.60, 0.0, 0.12, 4, 'b0', STONE2, rot=math.pi/4), frustum(0.54, 0.52, 0.12, 0.22, 4, 'b1', STONE, rot=math.pi/4),
         frustum(0.42, 0.33, 0.22, 0.78, 8, 'b2', STONE), frustum(0.36, 0.355, 0.46, 0.52, 8, 'band', GOLD),
         frustum(0.36, 0.46, 0.78, 0.90, 8, 'cap', STONE), frustum(0.47, 0.44, 0.90, 0.96, 8, 'cap2', STONE2),
         frustum(0.13, 0.11, 0.96, 1.00, 8, 'socket', GOLD)]
# four flush gold diamond inlays on the shaft faces (paint-over: gold inlay lines, no spikes)
for i in range(4):
    a = i * math.pi / 2 + math.pi / 8
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.055, radius2=0.055, depth=0.02,
        matrix=Matrix.Translation((math.cos(a) * 0.372, math.sin(a) * 0.372, 0.64)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Scale(1.6, 4, (1, 0, 0)))
    parts.append(obj_from_bm('inlay%d' % i, bm, GOLD))
base = join(parts, 'Mirror_Base')

# ---- head (rotates with gimbal). Origin at gimbal centre; place at z 1.52 for preview, export keeps the node transform.
H = 1.52
hp = []
# swivel stem from socket (z 1.00) up to ring bottom
hp.append(frustum(0.08, 0.06, 1.00 - H, -0.50, 6, 'stem', GOLD))
# carved stone ring in the XZ plane (faces -Y): 16 seg major, 5 seg minor, flattened depth
bm = bmesh.new()
bmesh.ops.create_circle(bm, cap_ends=False, segments=5, radius=0.075)
ring_seg = 16
prof = [v.co.copy() for v in bm.verts]; bm.free()
bm = bmesh.new(); rings = []
for i in range(ring_seg):
    a = 2 * math.pi * i / ring_seg
    ring = []
    for p in prof:
        rr = 0.54 + p.x; y = p.y * 1.4
        ring.append(bm.verts.new((math.cos(a) * rr, y, math.sin(a) * rr)))
    rings.append(ring)
for i in range(ring_seg):
    r0, r1 = rings[i], rings[(i + 1) % ring_seg]
    for j in range(len(prof)):
        bm.faces.new((r0[j], r0[(j + 1) % len(prof)], r1[(j + 1) % len(prof)], r1[j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
hp.append(obj_from_bm('ring', bm, STONE))
# gold sunburst rays around the ring (12 flat pyramids pointing outward), skipping the bottom where the stem is
for i in range(8):
    a = 2 * math.pi * i / 8 + math.pi / 8
    if abs(a - 1.5 * math.pi) < 0.4: continue
    L = 0.12
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.075, radius2=0.012, depth=L,
        matrix=Matrix.Translation((math.cos(a) * (0.62 + L / 2), 0, math.sin(a) * (0.62 + L / 2))) @ Matrix.Rotation(-(a - math.pi / 2), 4, 'Y') @ Matrix.Scale(1, 4, (1, 0.45, 1)))
    hp.append(obj_from_bm('ray%d' % i, bm, GOLD))
# thin gold bezel just inside the ring on the face side
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=False, segments=16, radius1=0.475, radius2=0.475, depth=0.05, matrix=Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, 0.0)))
hp.append(obj_from_bm('bezel', bm, GOLD))
# back plate (stone) behind the face, slightly domed
hp.append(frustum(0.47, 0.30, 0.0, 0.10, 16, 'back', STONE2, rot=0))
hp[-1].data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0, 0.0)))  # dome points +Y (back)
# aim pointer: gold arrow fin on top, pointing -Y (beam direction)
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.09, radius2=0.0, depth=0.32,
    matrix=Matrix.Translation((0, -0.30, 0.66)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Scale(1, 4, (0.55, 1, 1)))
hp.append(obj_from_bm('ptrTip', bm, GOLD))
hp.append(frustum(0.035, 0.035, 0.0, 0.34, 4, 'ptrShaft', GOLD)); hp[-1].data.transform(Matrix.Translation((0, 0.03, 0.66)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
head = join(hp, 'Mirror_Head')
head.location = (0, 0, H)
# face disc (separate object, child of head, faces -Y)
bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=16, radius=0.46)
bm.transform(Matrix.Translation((0, -0.04, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
face = obj_from_bm('Mirror_Face', bm, FACE); face.parent = head; face.location = (0, 0, 0)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (base, head, face))
print('TRIS', tris, {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (base, head, face)})
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, 'mirror_a.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'Mirror_A.glb'), export_format='GLB', export_apply=True, export_yup=True)

# ---- previews: 3/4 colour (workbench, material colour) + silhouette
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (2.6, -3.6, 2.1); d = Vector((0, 0, 1.05)) - cam.location
cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 50
sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = 640; sc.render.resolution_y = 800
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True; sh.show_cavity = False
sc.world = bpy.data.worlds.new('w'); sh.background_type = 'VIEWPORT'; sh.background_color = (0.86, 0.84, 0.88); sc.render.film_transparent = False
sh.background_type = 'VIEWPORT' if hasattr(sh, 'background_type') else None
sc.display_settings.display_device = 'sRGB'; sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(out, 'mirror_a_34.png'); bpy.ops.render.render(write_still=True)
sh.light = 'FLAT'; sh.color_type = 'SINGLE'; sh.single_color = (0.02, 0.02, 0.03); sh.show_shadows = False
cam.location = (0, -4.2, 1.1); cam.rotation_euler = (math.pi / 2, 0, 0)
sc.render.filepath = os.path.join(out, 'mirror_a_silhouette.png'); bpy.ops.render.render(write_still=True)
print('DONE')
