# Fast animation iteration: re-bake actions into work/foto.blend and render chosen poses. args: -- act:frame:view ...
import bpy, sys, os, math
HERE = '/workspace/foto-model'; sys.path.insert(0, HERE)
import importlib, foto_anim, render_util as R; importlib.reload(foto_anim)
rig = bpy.data.objects['FotoRig']
for tr in list(rig.animation_data.nla_tracks): rig.animation_data.nla_tracks.remove(tr)
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
foto_anim.bake_actions(rig)
R.setup_scene(res=400, samples=10, bloom=False); R.add_rim_glow()
# trunk for climb context: surface 0.36 m in front of origin
bpy.ops.mesh.primitive_cylinder_add(radius=0.6, depth=4, location=(0, -0.96, 2)); tr = bpy.context.active_object; tr.name = 'Trunk'
tm = bpy.data.materials.new('Bark'); tm.use_nodes = True; tm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.08, 0.06, 0.05, 1); tr.data.materials.append(tm)
views = {'side': ((2.6, -0.2, 0.7), (0, -0.15, 0.45)), 'top': ((0.01, -0.1, 2.6), (0, -0.1, 0)), '34': ((1.5, -1.9, 1.1), (0, -0.1, 0.4)),
         'back': ((1.2, 2.0, 1.2), (0, 0, 0.5))}
outs = []
for spec in sys.argv[sys.argv.index('--') + 1:]:
    act, f, v = spec.split(':')
    tr.hide_render = act != 'climb'
    rig.animation_data.action = bpy.data.actions[act]; bpy.context.scene.frame_set(int(f))
    R.camera(*views[v], lens=45); p = f'{HERE}/work/t/{act}_{f}_{v}.png'; R.render(p); outs.append(p)
bpy.ops.wm.save_as_mainfile(filepath=f'{HERE}/work/foto_tuned.blend')
open(f'{HERE}/work/t/list.txt', 'w').write(' '.join(outs))
