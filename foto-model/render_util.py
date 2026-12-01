# Shared render setup: mystical dusk studio, Cycles CPU, glare bloom
import bpy, math
from mathutils import Vector

def setup_scene(res=640, samples=24, bloom=True, bg=(0.012, 0.018, 0.035)):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    sc.render.resolution_x = res; sc.render.resolution_y = res; sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Filmic'
    try: sc.view_settings.look = 'Filmic - Medium High Contrast'
    except Exception: pass
    w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bgn = w.node_tree.nodes['Background']
    # vertical gradient sky: deep indigo -> teal haze
    nt = w.node_tree
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], ramp.inputs[0])
    ramp.color_ramp.elements[0].position = 0.45; ramp.color_ramp.elements[0].color = (0.02, 0.05, 0.06, 1)
    ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (bg[0], bg[1], bg[2] * 1.6, 1)
    nt.links.new(ramp.outputs[0], bgn.inputs[0]); bgn.inputs[1].default_value = 1.0
    # ground disc with mossy dark tone
    if 'Ground' not in bpy.data.objects:
        bpy.ops.mesh.primitive_circle_add(vertices=64, radius=4, fill_type='NGON'); g = bpy.context.active_object; g.name = 'Ground'
        gm = bpy.data.materials.new('GroundMat'); gm.use_nodes = True
        b = gm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.03, 0.05, 0.045, 1); b.inputs['Roughness'].default_value = 0.9
        g.data.materials.append(gm)
    # lights: warm key (shaft of sun), cool rim, soft fill
    def light(name, typ, loc, energy, color, size=1.0, rot=None):
        if name in bpy.data.objects: return bpy.data.objects[name]
        ld = bpy.data.lights.new(name, typ); ld.energy = energy; ld.color = color
        if typ == 'AREA': ld.size = size
        if typ == 'SPOT': ld.spot_size = math.radians(40); ld.spot_blend = 0.6
        o = bpy.data.objects.new(name, ld); sc.collection.objects.link(o); o.location = loc
        d = Vector((0, 0, 0.5)) - Vector(loc); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        return o
    light('Key', 'SPOT', (1.6, -2.0, 3.2), 150, (1.0, 0.85, 0.6))
    light('Rim', 'AREA', (-1.2, 2.2, 1.6), 120, (0.45, 0.8, 1.0), size=1.5)
    light('Fill', 'AREA', (-2.2, -1.6, 0.9), 25, (0.6, 0.5, 1.0), size=2.5)
    if bloom:
        sc.use_nodes = True; nt = sc.node_tree
        rl = nt.nodes.get('Render Layers'); comp = nt.nodes.get('Composite')
        if rl and comp and not nt.nodes.get('Glare'):
            gl = nt.nodes.new('CompositorNodeGlare'); gl.name = 'Glare'; gl.glare_type = 'FOG_GLOW'; gl.quality = 'HIGH'; gl.threshold = 0.7; gl.size = 8; gl.mix = -0.55
            nt.links.new(rl.outputs['Image'], gl.inputs['Image']); nt.links.new(gl.outputs['Image'], comp.inputs['Image'])

def camera(loc, target=(0, 0, 0.55), lens=55):
    sc = bpy.context.scene
    cam = bpy.data.objects.get('Cam')
    if not cam:
        cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam)
    cam.data.lens = lens; cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    return cam

def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

def add_rim_glow(mat_name='FotoBody', strength=1.6, color=(0.55, 0.92, 1.0)):
    """Preview-only fresnel rim emission (mirrors the three.js onBeforeCompile rim patch in test/index.html)."""
    m = bpy.data.materials.get(mat_name)
    if not m: return
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    lw = nt.nodes.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.6
    em = nt.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*color, 1)
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = strength
    add = nt.nodes.new('ShaderNodeAddShader'); out = nt.nodes['Material Output']
    nt.links.new(lw.outputs['Facing'], pw.inputs[0]); nt.links.new(pw.outputs[0], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs['Strength'])
    nt.links.new(b.outputs[0], add.inputs[0]); nt.links.new(em.outputs[0], add.inputs[1]); nt.links.new(add.outputs[0], out.inputs['Surface'])
