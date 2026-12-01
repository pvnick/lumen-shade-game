# Reproducible build of Foto: blender -b --python build_foto.py
# Outputs: foto.glb, work/foto.blend, textures/*.png
import bpy, sys, os, math, bmesh
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import importlib, foto_model, foto_tex, foto_rig, foto_anim
for m in (foto_model, foto_tex, foto_rig, foto_anim): importlib.reload(m)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = 30

# ---- mesh
body = foto_model.make_mesh(4800)
eye_objs = foto_model.eyes()
mb = bpy.data.materials.new('FotoBody'); me_ = bpy.data.materials.new('FotoEyes')
body.data.materials.append(mb); body.data.materials.append(me_)
for e in eye_objs:
    e.data.materials.append(mb); e.data.materials.append(me_)
    for p in e.data.polygons: p.material_index = 1
bpy.ops.object.select_all(action='DESELECT')
for o in eye_objs + [body]: o.select_set(True)
bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
body.name = 'Foto'; body.data.name = 'FotoMesh'

# ---- UVs: smart project for the body, eyes get dedicated azimuthal disks (crisp irises)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0)
bm = bmesh.from_edit_mesh(body.data); uvl = bm.loops.layers.uv.active
# shrink the body layout into [0,0.86]^2 and give each eye its own azimuthal-projected disk in the free strip
import numpy as np
from mathutils import Vector
SH = 0.86
for f in bm.faces:
    for l in f.loops: l[uvl].uv *= SH
fr = foto_tex.eye_frames()
for s, (cu, cv) in ((1, (0.935, 0.065)), (-1, (0.935, 0.195))):
    c, d = Vector(fr[s][0]), Vector(fr[s][1]); up = (Vector((0, 0, 1)) - d * d.z).normalized(); right = d.cross(up)
    for f in bm.faces:
        if f.material_index != 1 or f.calc_center_median().x * s <= 0: continue
        for l in f.loops:
            v = (l.vert.co - c).normalized(); th = math.acos(max(-1, min(1, v.dot(d))))
            ph = math.atan2(v.dot(up), v.dot(right)); r = th / math.pi * 0.06
            l[uvl].uv = (cu + r * math.cos(ph), cv + r * math.sin(ph))
bmesh.update_edit_mesh(body.data)
bpy.ops.object.mode_set(mode='OBJECT')

# ---- textures (procedural, painted from 3D rest-pose fields)
os.makedirs(f'{HERE}/textures', exist_ok=True)
imgs = foto_tex.paint(body, 1024, f'{HERE}/textures')

def make_mat(mat, rough, sheen, eye=False):
    mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']
    tb = nt.nodes.new('ShaderNodeTexImage'); tb.image = imgs['Foto_BaseColor']
    te = nt.nodes.new('ShaderNodeTexImage'); te.image = imgs['Foto_Emissive']
    nt.links.new(tb.outputs['Color'], b.inputs['Base Color']); nt.links.new(te.outputs['Color'], b.inputs['Emission Color'])
    b.inputs['Emission Strength'].default_value = 2.0
    if not eye:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = imgs['Foto_Normal']
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
        nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = rough
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = 0.45
        b.inputs['Sheen Tint'].default_value = (0.7, 0.95, 1.0, 1)
    if eye:
        b.inputs['Coat Weight'].default_value = 0.5; b.inputs['Coat Roughness'].default_value = 0.03
make_mat(mb, 0.55, 0.6); make_mat(me_, 0.15, 0.0, eye=True)

# ---- rig + skin + actions
rig = foto_rig.build_armature()
unweighted = foto_rig.skin(body, rig)
made = foto_anim.bake_actions(rig)

bpy.context.view_layer.update()
body.data.calc_loop_triangles(); tris = len(body.data.loop_triangles)
os.makedirs(f'{HERE}/work', exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=f'{HERE}/work/foto.blend')

# ---- export
bpy.ops.object.select_all(action='DESELECT')
out = f'{HERE}/foto.glb'
# review #24: colour maps as JPEG; the tangent-space normal map lossless (WebP quality 100 = lossless, EXT_texture_webp,
# ~0.9 MB vs 1.2 MB PNG so the Foto asset Worker stays under the 3 MB upload limit). AUTO keeps each image's own format.
for im in bpy.data.images:
    if im.name in ('Foto_BaseColor', 'Foto_Emissive'):
        im.filepath_raw = f'{HERE}/textures/{im.name}.jpg'; im.file_format = 'JPEG'; im.save()
    elif im.name == 'Foto_Normal':
        st = bpy.context.scene.render.image_settings; st.file_format = 'WEBP'; st.quality = 100; st.color_mode = 'RGB'
        im.save_render(f'{HERE}/textures/{im.name}.webp', scene=bpy.context.scene)
        im.filepath_raw = f'{HERE}/textures/{im.name}.webp'; im.file_format = 'WEBP'; im.reload()
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS',
                          export_image_format='AUTO', export_jpeg_quality=88, export_yup=True, export_skins=True,
                          export_force_sampling=True, export_anim_single_armature=True, export_optimize_animation_size=True,
                          export_cameras=False, export_tangents=True, export_lights=False, export_apply=False)
print('STATS tris=%d verts=%d bones=%d unweighted=%d size=%.0fKB' % (tris, len(body.data.vertices), len(rig.data.bones), unweighted, os.path.getsize(out) / 1024))
for n, d, loop in made: print('ACTION %s %.2fs %s' % (n, d, 'loop' if loop else 'once'))
