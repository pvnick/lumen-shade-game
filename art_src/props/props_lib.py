
# Lumen props diverge -- headless Blender 4.2 generator for ?props=a|b|c skins.
#   blender -b --python art_src/props/props_lib.py -- <repo_root> <render_dir> [variants] [props]
# Writes game/assets/props/<v>/Mirror.glb and Arch.glb, plus <render_dir>/<v>_<prop>_{34,sil,check}.png.
# Axis contract (see src/v7/prop-skins.ts): Blender Z up = Babylon Y; the part FRONT faces Blender -Y = Babylon +Z.
# Every part has its origin at bottom-centre, except Mirror_Head, whose origin is the gimbal centre (Babylon y 1.52 above the base).
# Mirror: Mirror_Base (static) + Mirror_Head (rotates with aim; the aim cue points -Y) + Mirror_Face (dropped in game; the primitive emissive face stays).
# Arch: Arch_Pillar (4.09 tall incl. capital, shaft front face |y| <= 0.44 so the lock pips stay visible), Arch_Lintel (6.34 wide, 0.46 tall, top flat
#       where cradles sit), Arch_Cradle (orb cup, <= 0.3 tall). Budget: <= 1000 tris per glb.
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ROOT = argv[0] if len(argv) > 0 else '/workspace/lumen-props-wt'
REN = argv[1] if len(argv) > 1 else '/workspace/lumen-props-out/blender'
VARS = (argv[2] if len(argv) > 2 else 'abc')
PROPS = (argv[3] if len(argv) > 3 else 'mirror,arch').split(',')
os.makedirs(REN, exist_ok=True)
R = Matrix.Rotation; T = Matrix.Translation
def S(x, y, z): return Matrix.Diagonal((x, y, z, 1))

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(name, hexc, rough=0.85, metal=0.0):
    key = name
    if key in MATS and MATS[key].name in bpy.data.materials: return MATS[key]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    c = tuple(int(hexc[i:i+2], 16) / 255 for i in (0, 2, 4))
    lin = tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)
    b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*lin, 1); m.metallic = metal; m.roughness = rough
    MATS[key] = m; return m

def ob(name, bm, m):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(m)
    return o
def cone(r0, r1, z0, z1, seg, m, M=Matrix.Identity(4), rot=None, name='p'):
    bm = bmesh.new()
    rz = (math.pi / seg) if rot is None else rot
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r0, radius2=r1, depth=z1 - z0, matrix=M @ T((0, 0, (z0 + z1) / 2)) @ R(rz, 4, 'Z'))
    return ob(name, bm, m)
def box(sx, sy, sz, m, M=Matrix.Identity(4), name='b'):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, matrix=M @ S(sx, sy, sz)); return ob(name, bm, m)
def cbox(sx, sy, sz, m, M=Matrix.Identity(4), ch=0.06, name='cb'):
    # chamfered box (soft low-poly bevel)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, matrix=S(sx, sy, sz))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=ch, segments=1, affect='EDGES', profile=0.5)
    bm.transform(M); return ob(name, bm, m)
def torus(R0, r, seg, mseg, m, M=Matrix.Identity(4), sy=1.0, name='t'):
    # ring in the XZ plane (faces -Y), minor section squashed by sy along Y
    bm = bmesh.new(); rings = []
    for i in range(seg):
        a = 2 * math.pi * i / seg; ring = []
        for j in range(mseg):
            b = 2 * math.pi * j / mseg + math.pi / mseg
            rr = R0 + math.cos(b) * r; y = math.sin(b) * r * sy
            ring.append(bm.verts.new((math.cos(a) * rr, y, math.sin(a) * rr)))
        rings.append(ring)
    for i in range(seg):
        a0, a1 = rings[i], rings[(i + 1) % seg]
        for j in range(mseg):
            bm.faces.new((a0[j], a1[j], a1[(j + 1) % mseg], a0[(j + 1) % mseg]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.transform(M); return ob(name, bm, m)
def octa(r, h, m, M=Matrix.Identity(4), seg=4, name='o'):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=0, depth=h / 2, matrix=T((0, 0, h / 4)))
    b2 = bmesh.new(); bmesh.ops.create_cone(b2, cap_ends=True, segments=seg, radius1=r, radius2=0, depth=h / 2, matrix=T((0, 0, -h / 4)) @ R(math.pi, 4, 'X'))
    me = bpy.data.meshes.new('tmp'); b2.to_mesh(me); b2.free(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    bm.transform(M); return ob(name, bm, m)
def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join()
    o = objs[0]; o.name = name; o.data.name = name
    for p in o.data.polygons: p.use_smooth = False
    return o
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def face_disc(head, m):
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=16, radius=0.46)
    bm.transform(T((0, -0.04, 0)) @ R(math.pi / 2, 4, 'X'))
    f = ob('Mirror_Face', bm, m); f.parent = head; return f

H = 1.52  # gimbal height above the mirror base origin
# ------------------------------------------------------------------ MIRRORS
def mirror_a():
    IV = mat('A_Ivory', 'F0E6D2', 0.78); SH = mat('A_Cream', 'CBBFA9', 0.8); GD = mat('A_Gold', 'DFB962', 0.36, 0.8); FC = mat('MirrorFace', 'FFE27A', 0.2)
    p = [cbox(1.16, 1.16, 0.12, SH, T((0, 0, 0.06)), 0.03), cbox(1.0, 1.0, 0.10, IV, T((0, 0, 0.17)), 0.025),
         cone(0.42, 0.33, 0.22, 0.80, 8, IV), cone(0.36, 0.45, 0.80, 0.90, 8, IV), cone(0.46, 0.44, 0.90, 0.96, 8, SH),
         cone(0.165, 0.15, 0.96, 1.02, 8, GD)]  # gold yaw collar
    for i in range(4):  # recessed gold panels on the 4 cardinal shaft faces
        a = i * math.pi / 2
        p.append(box(0.012, 0.16, 0.34, GD, R(a, 4, 'Z') @ T((0.384, 0, 0.51)) @ R(math.radians(8.2), 4, 'Y')))
    base = join(p, 'Mirror_Base')
    hp = [cone(0.075, 0.06, 1.02 - H, -0.50, 6, GD), torus(0.545, 0.085, 16, 5, IV, sy=1.3),
          torus(0.47, 0.025, 16, 4, GD, T((0, -0.06, 0)))]  # inner gold bevel
    back = cone(0.50, 0.30, 0.0, 0.09, 12, SH); back.data.transform(R(-math.pi / 2, 4, 'X') @ T((0, 0, 0.02))); hp.append(back)
    for k, deg in enumerate((50, 70, 110, 130)):  # 4 slim upward rays on the upper rim (the 5th is the aim crest)
        a = math.radians(deg); L = 0.2 if k in (1, 2) else 0.15
        hp.append(cone(0.05, 0.008, 0, L, 4, GD, T((math.cos(a) * 0.62, 0, math.sin(a) * 0.62)) @ R(-(a - math.pi / 2), 4, 'Y') @ S(1, 0.5, 1)))
    # aim crest (5th ray): a gold arrow on top, tipped toward the beam (-Y)
    hp.append(cone(0.06, 0.05, 0.60, 0.84, 6, GD))  # boss on the ring top
    hp.append(cone(0.11, 0.0, 0, 0.26, 4, GD, T((0, -0.06, 0.88)) @ R(math.pi / 2, 4, 'X') @ S(1, 1, 1), rot=math.pi / 4))  # symmetric arrowhead -> beam
    hp.append(cone(0.035, 0.035, 0, 0.26, 4, GD, T((0, 0.20, 0.88)) @ R(math.pi / 2, 4, 'X'), rot=math.pi / 4))  # shaft
    head = join(hp, 'Mirror_Head'); face_disc(head, FC); head.location = (0, 0, H)
    return [base, head]

def mirror_b():
    WD = mat('B_Birch', 'E2D7C5', 0.88); WS = mat('B_BirchShade', 'C9BBA5', 0.9); RD = mat('B_Reed', 'C6985C', 0.8); PC = mat('B_Peach', 'F3B8A2', 0.35); FC = mat('MirrorFace', 'FFE27A', 0.2)
    p = []
    for i in range(3):  # splayed driftwood root feet
        a = i * 2 * math.pi / 3 + 0.3
        p.append(cone(0.11, 0.07, 0, 0.55, 5, WS, T((math.cos(a) * 0.36, math.sin(a) * 0.36, 0.0)) @ R(math.cos(a) * -0.55, 4, 'Y') @ R(math.sin(a) * 0.55, 4, 'X')))
    # twisted post: stacked 6-sided frustums with a rotating twist
    z = 0.0; segs = [(0.26, 0.22), (0.22, 0.19), (0.19, 0.17), (0.17, 0.16)]
    for k, (r0, r1) in enumerate(segs):
        p.append(cone(r0, r1, z, z + 0.25, 6, WD, rot=k * 0.35)); z += 0.25
    p.append(torus(0.215, 0.06, 8, 4, RD, T((0, 0, 0.30)) @ R(math.pi / 2, 4, 'X')))  # chunky reed collars
    p.append(torus(0.18, 0.06, 8, 4, RD, T((0, 0, 0.92)) @ R(math.pi / 2, 4, 'X')))
    p.append(octa(0.09, 0.34, PC, T((0.30, -0.18, 0.18)) @ R(0.5, 4, 'Y')))
    p.append(octa(0.07, 0.26, PC, T((-0.28, -0.12, 0.14)) @ R(-0.6, 4, 'Y')))
    base = join(p, 'Mirror_Base')
    hp = [cone(0.12, 0.10, 1.0 - H, -0.50, 6, WD), torus(0.56, 0.10, 14, 5, RD, sy=1.2)]
    for i in range(4):  # chunky lashing bands around the hoop
        a = math.radians(45 + 90 * i)
        hp.append(cbox(0.16, 0.30, 0.26, WS, T((math.cos(a) * 0.56, 0, math.sin(a) * 0.56)) @ R(-a, 4, 'Y'), 0.03))
    back = cone(0.50, 0.40, 0.0, 0.07, 10, WD); back.data.transform(R(-math.pi / 2, 4, 'X') @ T((0, 0, 0.03))); hp.append(back)
    hp.append(octa(0.08, 0.36, PC, T((0, -0.12, 0.74)) @ R(math.pi / 2 - 0.25, 4, 'X')))  # aim cue: peach crystal point tipped forward
    head = join(hp, 'Mirror_Head'); face_disc(head, FC); head.location = (0, 0, H)
    return [base, head]

def mirror_c():
    BR = mat('C_Brass', 'D6B26A', 0.35, 0.85); MN = mat('C_PearlMint', 'CFEAE3', 0.25); BL = mat('C_Blush', 'F2CBD6', 0.25); MS = mat('C_MintShade', 'A9D3CA', 0.3); FC = mat('MirrorFace', 'FFE27A', 0.2)
    p = [cone(0.60, 0.56, 0, 0.12, 8, BR), cone(0.52, 0.50, 0.12, 0.18, 8, BR), cone(0.12, 0.10, 0.18, 1.0, 6, BR)]
    shards = [(0.0, 0.20, 0.95, MN, 0.0), (2.1, 0.17, 0.75, BL, 0.18), (4.2, 0.18, 0.82, MS, -0.15), (1.0, 0.13, 0.55, BL, 0.25)]
    for a, r, h, m, tilt in shards:  # 4 bold hex crystal shards around the brass socket
        to = 0.28 + abs(tilt)  # outward lean
        Mx = T((math.cos(a) * 0.33, math.sin(a) * 0.33, 0)) @ R(-math.sin(a) * to, 4, 'X') @ R(math.cos(a) * to, 4, 'Y')
        bm_o = cone(r, r * 0.9, 0.18, 0.18 + h * 0.8, 6, m, Mx)
        tip = cone(r * 0.9, 0.0, 0.18 + h * 0.8, 0.18 + h, 6, m, Mx)
        p += [bm_o, tip]
    p.append(cone(0.17, 0.15, 0.96, 1.02, 8, BR))
    base = join(p, 'Mirror_Base')
    hp = [cone(0.06, 0.05, 1.02 - H, -0.52, 6, BR)]
    # wide brass bezel: flat ring (frustum shell) framing the face
    hp.append(torus(0.52, 0.07, 18, 4, BR, sy=1.6))
    for sx in (-1, 1):  # side trunnions
        hp.append(cone(0.07, 0.07, 0, 0.12, 6, BR, T((sx * 0.60, 0, 0)) @ R(sx * math.pi / 2, 4, 'Y')))
    back = cone(0.49, 0.25, 0.0, 0.10, 6, MN); back.data.transform(R(-math.pi / 2, 4, 'X') @ T((0, 0, 0.02))); hp.append(back)  # faceted crystal back
    hp.append(cone(0.07, 0.0, 0, 0.30, 4, BR, T((0, -0.10, 0.64)) @ R(math.pi / 2, 4, 'X') @ S(0.75, 1, 1)))  # brass aim arrow
    hp.append(octa(0.05, 0.16, BL, T((0, -0.40, 0.64))))  # blush crystal tip
    hp.append(cone(0.035, 0.03, 0.58, 0.66, 4, BR))
    head = join(hp, 'Mirror_Head'); face_disc(head, FC); head.location = (0, 0, H)
    return [base, head]

# ------------------------------------------------------------------ ARCHES
PH = 4.09; LW = 6.34
def arch_a():
    IV = mat('A_Ivory', 'F0E6D2', 0.78); SH = mat('A_Cream', 'CBBFA9', 0.8); GD = mat('A_Gold', 'DFB962', 0.36, 0.8)
    p = [cbox(0.96, 1.08, 0.30, SH, T((0, 0, 0.15)), 0.04), cbox(0.84, 0.98, 0.14, IV, T((0, 0, 0.37)), 0.03),
         cbox(0.70, 0.84, 3.10, IV, T((0, 0, 0.44 + 1.55)), 0.05),
         box(0.76, 0.90, 0.06, GD, T((0, 0, 1.25))), box(0.76, 0.90, 0.06, GD, T((0, 0, 3.0))),  # gold inlay bands, 2 cm proud of the shaft (1 cm shimmered at range)
         cone(0.40, 0.56, 3.54, 3.80, 4, GD, rot=math.pi / 4), cbox(1.02, 1.12, 0.29, IV, T((0, 0, 3.80 + 0.145)), 0.04)]  # flared gold capital + abacus
    pil = join(p, 'Arch_Pillar')
    l = [cbox(LW, 0.96, 0.30, IV, T((0, 0, 0.15)), 0.05), cbox(LW - 0.3, 0.90, 0.16, SH, T((0, 0, 0.38)), 0.03),
         box(LW - 0.9, 0.02, 0.08, GD, T((0, -0.485, 0.17))), box(LW - 0.9, 0.02, 0.08, GD, T((0, 0.485, 0.17)))]  # gold trim stripes
    for sx in (-1, 1):
        l.append(cbox(0.36, 1.0, 0.36, IV, T((sx * (LW / 2 - 0.18), 0, 0.18)), 0.06))
        l.append(cone(0.11, 0.0, 0, 0.12, 4, GD, T((sx * (LW / 2 - 0.18), -0.52, 0.18)) @ R(math.pi / 2, 4, 'X')))
    lin = join(l, 'Arch_Lintel')
    c = [cone(0.30, 0.40, 0, 0.12, 8, GD)]
    for i in range(6):  # lotus petals
        a = i * math.pi / 3 + math.pi / 6
        c.append(cone(0.11, 0.0, 0, 0.30, 3, IV, T((math.cos(a) * 0.36, math.sin(a) * 0.36, 0.08)) @ R(math.cos(a) * 0.45, 4, 'Y') @ R(-math.sin(a) * 0.45, 4, 'X') @ S(1, 0.5, 1)))
    cr = join(c, 'Arch_Cradle')
    return [pil, lin, cr]

def arch_b():
    WD = mat('B_Birch', 'E2D7C5', 0.88); WS = mat('B_BirchShade', 'C9BBA5', 0.9); RD = mat('B_Reed', 'C6985C', 0.8); PC = mat('B_Peach', 'F3B8A2', 0.35)
    p = []
    z = 0.0; k = 0
    for (r0, r1, hh) in [(0.44, 0.40, 0.5), (0.40, 0.38, 1.2), (0.38, 0.36, 1.2), (0.36, 0.40, 1.19)]:
        p.append(cone(r0, r1, z, z + hh, 6, WD, rot=k * 0.3)); z += hh; k += 1
    for zz in (0.55, 1.9, 3.55):  # broad chunky reed lashings
        p.append(cone(0.45, 0.45, zz - 0.09, zz + 0.09, 6, RD, rot=0.1))
    p.append(cone(0.44, 0.30, z, z + 0.06, 6, WS))  # was zero-height: its caps sat coplanar on the shaft top
    p.append(octa(0.10, 0.36, PC, T((0.30, -0.30, 3.75)) @ R(0.5, 4, 'Y')))
    pil = join(p, 'Arch_Pillar')
    l = []
    lg = cone(0.24, 0.24, -LW / 2, LW / 2, 6, WD); lg.data.transform(T((0, 0, 0.23)) @ R(math.pi / 2, 4, 'Y')); l.append(lg)
    flat = box(LW - 0.2, 0.62, 0.06, WS, T((0, 0, 0.43))); l.append(flat)  # flat top deck where the nests sit
    for sx in (-1, 1):
        b = cone(0.30, 0.30, -0.13, 0.13, 6, RD); b.data.transform(T((sx * 2.62, 0, 0.23)) @ R(math.pi / 2, 4, 'Y')); l.append(b)
    lin = join(l, 'Arch_Lintel')
    c = [cone(0.28, 0.44, 0, 0.18, 8, RD), torus(0.42, 0.07, 8, 4, WS, T((0, 0, 0.18)) @ R(math.pi / 2, 4, 'X'))]
    cr = join(c, 'Arch_Cradle')
    return [pil, lin, cr]

def arch_c():
    BR = mat('C_Brass', 'D6B26A', 0.35, 0.85); MN = mat('C_PearlMint', 'CFEAE3', 0.25); BL = mat('C_Blush', 'F2CBD6', 0.25); MS = mat('C_MintShade', 'A9D3CA', 0.3)
    p = [cone(0.56, 0.52, 0, 0.30, 6, BR, rot=0), cone(0.40, 0.40, 0.30, 3.55, 6, MN, rot=0),
         cone(0.43, 0.43, 1.70, 1.86, 6, BR, rot=0), cone(0.42, 0.58, 3.55, 3.80, 6, BR, rot=0), cone(0.58, 0.56, 3.80, PH, 6, BL, rot=0)]
    pil = join(p, 'Arch_Pillar')
    l = []
    lg = cone(0.27, 0.27, -LW / 2 + 0.25, LW / 2 - 0.25, 6, BL, rot=0); lg.data.transform(T((0, 0, 0.23)) @ R(math.pi / 2, 4, 'Y')); l.append(lg)
    l.append(box(LW - 0.6, 0.5, 0.04, MS, T((0, 0, 0.44))))
    for sx in (-1, 1):
        b = cone(0.30, 0.30, -0.125, 0.125, 6, BR, rot=0); b.data.transform(T((sx * (LW / 2 - 0.125), 0, 0.23)) @ R(math.pi / 2, 4, 'Y')); l.append(b)
        b2 = cone(0.29, 0.29, -0.05, 0.05, 6, BR, rot=0); b2.data.transform(T((sx * 1.6, 0, 0.23)) @ R(math.pi / 2, 4, 'Y')); l.append(b2)
    lin = join(l, 'Arch_Lintel')
    c = [cone(0.22, 0.30, 0, 0.12, 6, BR)]
    for i in range(3):  # brass claw prongs
        a = i * 2 * math.pi / 3 + math.pi / 2
        c.append(cone(0.05, 0.02, 0, 0.36, 4, BR, T((math.cos(a) * 0.30, math.sin(a) * 0.30, 0.08)) @ R(math.cos(a) * 0.35, 4, 'Y') @ R(-math.sin(a) * 0.35, 4, 'X')))
    cr = join(c, 'Arch_Cradle')
    return [pil, lin, cr]


# ------------------------------------------------------------------ RECEPTORS (ped+rim, roof, back wall; the hood boxes are real sun occluders/colliders -> same volumes)
# Receptor_Ped: replaces RecPed (r<=0.62, h 1.05) + RecRim (vertical ring r 0.56 at 1.52, faces -Y); origin bottom-centre.
# Receptor_Roof: 1.75 x 1.75 x 0.28 slab, origin bottom-centre (game places it at 2.24); a low crest may rise above it.
# Receptor_Back: wall 1.75 wide (X) x 0.26 deep (Y) x 2.35 tall, origin bottom-centre; the game yaws it to the hood side.
RW = 1.75
def receptor_a():
    IV = mat('A_Ivory', 'F0E6D2', 0.78); SH = mat('A_Cream', 'CBBFA9', 0.8); GD = mat('A_Gold', 'DFB962', 0.36, 0.8)
    p = [cbox(1.16, 1.16, 0.14, SH, T((0, 0, 0.07)), 0.03), cone(0.46, 0.36, 0.14, 0.86, 8, IV), cone(0.36, 0.5, 0.86, 1.05, 8, IV)]
    for i in range(6):
        a = i * math.pi / 3
        p.append(cone(0.12, 0.0, 0, 0.34, 3, IV, T((math.cos(a) * 0.40, math.sin(a) * 0.40, 0.98)) @ R(math.cos(a) * 0.5, 4, 'Y') @ R(-math.sin(a) * 0.5, 4, 'X') @ S(1, 0.5, 1)))
    p.append(torus(0.56, 0.05, 16, 4, GD, T((0, 0, 1.52))))
    ped = join(p, 'Receptor_Ped')
    r = [cbox(RW, RW, 0.28, IV, T((0, 0, 0.14)), 0.05), box(RW + 0.02, RW + 0.02, 0.05, GD, T((0, 0, 0.06))), cone(0.62, 0.0, 0.28, 0.55, 4, SH, rot=math.pi / 4)]
    roof = join(r, 'Receptor_Roof')
    b = [cbox(RW, 0.26, 2.35, IV, T((0, 0, 1.175)), 0.04)]
    for sy in (-1, 1): b.append(box(0.9, 0.02, 1.3, GD, T((0, sy * 0.135, 1.25))))
    for sy in (-1, 1): b.append(box(0.8, 0.03, 1.2, SH, T((0, sy * 0.14, 1.25))))
    back = join(b, 'Receptor_Back')
    return [ped, roof, back]
def receptor_b():
    WD = mat('B_Birch', 'E2D7C5', 0.88); WS = mat('B_BirchShade', 'C9BBA5', 0.9); RD = mat('B_Reed', 'C6985C', 0.8); PC = mat('B_Peach', 'F3B8A2', 0.35)
    p = []
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.4
        p.append(cone(0.09, 0.07, 0, 0.95, 5, WS, T((math.cos(a) * 0.32, math.sin(a) * 0.32, 0)) @ R(math.cos(a) * -0.25, 4, 'Y') @ R(math.sin(a) * 0.25, 4, 'X')))
    p += [cone(0.30, 0.55, 0.80, 1.12, 8, RD), torus(0.56, 0.09, 12, 4, RD, T((0, 0, 1.52))), octa(0.08, 0.26, PC, T((0.45, -0.2, 1.15)))]
    ped = join(p, 'Receptor_Ped')
    r = [cbox(RW, RW, 0.12, WD, T((0, 0, 0.06)), 0.03), cone(1.30, 0.20, 0.12, 0.55, 4, RD, rot=math.pi / 4)]  # thatch pyramid
    roof = join(r, 'Receptor_Roof')
    b = [cbox(RW, 0.26, 0.2, WS, T((0, 0, 0.1)), 0.03)]
    for i in range(4): b.append(cbox(0.40, 0.26, 2.15, WD, T((-RW / 2 + 0.22 + i * 0.437, 0, 0.2 + 1.075)), 0.04))  # chunky planks
    for zz in (0.8, 1.9): b.append(box(RW + 0.04, 0.30, 0.14, RD, T((0, 0, zz))))
    back = join(b, 'Receptor_Back')
    return [ped, roof, back]
def receptor_c():
    BR = mat('C_Brass', 'D6B26A', 0.35, 0.85); MN = mat('C_PearlMint', 'CFEAE3', 0.25); BL = mat('C_Blush', 'F2CBD6', 0.25); MS = mat('C_MintShade', 'A9D3CA', 0.3)
    p = [cone(0.60, 0.55, 0, 0.14, 6, BR, rot=0), cone(0.42, 0.34, 0.14, 0.90, 6, MN, rot=0), cone(0.30, 0.46, 0.90, 1.05, 6, BR, rot=0)]
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 2
        p.append(cone(0.05, 0.02, 0, 0.42, 4, BR, T((math.cos(a) * 0.36, math.sin(a) * 0.36, 1.0)) @ R(math.cos(a) * 0.3, 4, 'Y') @ R(-math.sin(a) * 0.3, 4, 'X')))
    p.append(torus(0.56, 0.05, 18, 4, BR, T((0, 0, 1.52)), sy=1.6))
    ped = join(p, 'Receptor_Ped')
    r = [cbox(RW, RW, 0.28, MN, T((0, 0, 0.14)), 0.06), box(RW + 0.04, RW + 0.04, 0.06, BR, T((0, 0, 0.03))), octa(0.16, 0.40, BL, T((0, 0, 0.48)), seg=6)]
    roof = join(r, 'Receptor_Roof')
    b = [cbox(RW, 0.26, 2.35, MS, T((0, 0, 1.175)), 0.06)]
    for sx in (-1, 1): b.append(box(0.10, 0.30, 2.35, BR, T((sx * (RW / 2 - 0.05), 0, 1.175))))
    b.append(box(RW, 0.30, 0.10, BR, T((0, 0, 2.30))))
    back = join(b, 'Receptor_Back')
    return [ped, roof, back]

# ------------------------------------------------------------------ SHUTTER + LEVER
# Shutter_Slab: authored as a UNIT box body (1 x 1 x 1, origin bottom-centre); the game scales it to the spec w x h x d,
# so the body equals the moving collider/occluder exactly (trims stand out <= 4%, like the old bronze bars).
# Lever_Base: replaces ShutterLeverBase + Collar (r <= 0.30, 1.11 tall, origin bottom-centre); the animated handle stays.
def shutter_a():
    IV = mat('A_Ivory', 'F0E6D2', 0.78); SH = mat('A_Cream', 'CBBFA9', 0.8); GD = mat('A_Gold', 'DFB962', 0.36, 0.8)
    s = [cbox(1, 1, 1, IV, T((0, 0, 0.5)), 0.03), box(0.62, 1.04, 0.5, SH, T((0, 0, 0.52))), box(1.03, 1.10, 0.05, GD, T((0, 0, 0.94))),
         box(1.03, 1.10, 0.04, GD, T((0, 0, 0.5))), box(0.10, 1.14, 0.10, GD, T((0, 0, 0.72)) @ R(math.pi / 4, 4, 'Y'))]  # layers stepped body 1.0 < panel 1.04 < bands 1.10 < diagonal 1.14 (v8.0.15 had panel/band both at 1.03 -> z-fight)
    slab = join(s, 'Shutter_Slab')
    l = [cbox(0.6, 0.6, 0.12, SH, T((0, 0, 0.06)), 0.02), cone(0.24, 0.20, 0.12, 0.98, 8, IV), cone(0.28, 0.26, 0.98, 1.11, 8, GD)]
    return [slab, join(l, 'Lever_Base')]
def shutter_b():
    WD = mat('B_Birch', 'E2D7C5', 0.88); WS = mat('B_BirchShade', 'C9BBA5', 0.9); RD = mat('B_Reed', 'C6985C', 0.8); PC = mat('B_Peach', 'F3B8A2', 0.35)
    s = []
    for i in range(4): s.append(cbox(0.25, 1.0, 1.0, WD if i % 2 == 0 else WS, T((-0.375 + i * 0.25, 0, 0.5)), 0.02))  # chunky planks
    for zz in (0.22, 0.78): s.append(box(1.03, 1.08, 0.07, RD, T((0, 0, zz))))
    s.append(octa(0.05, 0.12, PC, T((0, -0.53, 0.78))))
    slab = join(s, 'Shutter_Slab')
    l = [cone(0.30, 0.22, 0, 0.98, 6, WD, rot=0.2), cone(0.29, 0.29, 0.30, 0.42, 6, RD), cone(0.27, 0.27, 0.96, 1.11, 6, RD)]
    return [slab, join(l, 'Lever_Base')]
def shutter_c():
    BR = mat('C_Brass', 'D6B26A', 0.35, 0.85); MN = mat('C_PearlMint', 'CFEAE3', 0.25); BL = mat('C_Blush', 'F2CBD6', 0.25); MS = mat('C_MintShade', 'A9D3CA', 0.3)
    s = [cbox(1, 1, 1, MN, T((0, 0, 0.5)), 0.04), box(0.70, 1.05, 0.6, MS, T((0, 0, 0.5))), box(1.03, 1.09, 0.05, BR, T((0, 0, 0.96))),
         box(1.03, 1.09, 0.05, BR, T((0, 0, 0.04)))]
    for sx in (-1, 1): s.append(box(0.05, 1.13, 1.0, BR, T((sx * 0.49, 0, 0.5))))  # side bars proud of the end bands (were coplanar at the corners)
    slab = join(s, 'Shutter_Slab')
    l = [cone(0.30, 0.28, 0, 0.12, 6, BR, rot=0), cone(0.20, 0.16, 0.12, 0.98, 6, MN, rot=0), cone(0.27, 0.27, 0.98, 1.11, 6, BR, rot=0)]
    return [slab, join(l, 'Lever_Base')]

BUILD = {('a', 'shutter'): shutter_a, ('b', 'shutter'): shutter_b, ('c', 'shutter'): shutter_c, ('a', 'receptor'): receptor_a, ('b', 'receptor'): receptor_b, ('c', 'receptor'): receptor_c, ('a', 'mirror'): mirror_a, ('b', 'mirror'): mirror_b, ('c', 'mirror'): mirror_c, ('a', 'arch'): arch_a, ('b', 'arch'): arch_b, ('c', 'arch'): arch_c}
GLB = {'mirror': 'Mirror', 'arch': 'Arch', 'receptor': 'Receptor', 'shutter': 'Shutter'}

def render(v, prop, objs):
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = 640; sc.render.resolution_y = 800
    sh = sc.display.shading; sc.display_settings.display_device = 'sRGB'; sc.view_settings.view_transform = 'Standard'
    sc.world = bpy.data.worlds.new('w'); sc.world.color = (0.80, 0.78, 0.84)
    if prop == 'arch':
        # lay the arch out like the game: pillars at +-2.62, lintel bottom at 3.74 above pillar bottom offset
        pil, lin, cr = objs
        p2 = pil.copy(); p2.data = pil.data; sc.collection.objects.link(p2)
        pil.location = (-2.62, 0, 0); p2.location = (2.62, 0, 0); p2.scale = (-1, 1, 1)
        lin.location = (0, 0, 3.89); cr.location = (0, 0, 4.35)
        tgt = Vector((0, 0, 2.3)); dist = 11.0; lens = 40
    elif prop == 'shutter':
        slab, lev = objs
        slab.scale = (2.2, 0.5, 2.6); lev.location = (2.0, 0, 0)
        tgt = Vector((0.6, 0, 1.2)); dist = 7.0; lens = 40
    elif prop == 'receptor':
        ped, roof, back = objs
        roof.location = (0, 0, 2.24); back.location = (0, 0.76, 0.005)
        tgt = Vector((0, 0, 1.3)); dist = 6.0; lens = 45
    else:
        tgt = Vector((0, 0, 1.05)); dist = 4.3; lens = 50
    cam.data.lens = lens
    cam.location = tgt + Vector((0.55, -0.80, 0.28)).normalized() * dist
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = False; sh.show_cavity = True; sh.cavity_type = 'WORLD'
    sh.background_type = 'WORLD'
    sc.render.filepath = os.path.join(REN, '%s_%s_34.png' % (v, prop)); bpy.ops.render.render(write_still=True)
    sh.light = 'FLAT'; sh.color_type = 'SINGLE'; sh.single_color = (0.02, 0.02, 0.03); sh.show_cavity = False
    cam.location = tgt + Vector((0, -1, 0)) * dist; cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.filepath = os.path.join(REN, '%s_%s_sil.png' % (v, prop)); bpy.ops.render.render(write_still=True)

for v in VARS:
    for prop in PROPS:
        reset(); MATS.clear()
        objs = BUILD[(v, prop)]()
        allo = [o for o in bpy.context.scene.objects if o.type == 'MESH']
        t = sum(tris(o) for o in allo)
        print('TRIS', v, prop, t, {o.name: tris(o) for o in allo})
        d = os.path.join(ROOT, 'game/assets/props', v); os.makedirs(d, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(d, GLB[prop] + '.glb'), export_format='GLB', export_apply=True, export_yup=True, use_selection=False)
        render(v, prop, objs)
print('ALLDONE')
