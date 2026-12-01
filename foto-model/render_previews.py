# blender -b work/foto.blend --python render_previews.py -- [quick|final]
import bpy, sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import render_util as R
mode = sys.argv[-1] if sys.argv[-1] in ('quick', 'final', 'turntable', 'strip') else 'quick'
rig = bpy.data.objects['FotoRig']; body = bpy.data.objects['Foto']
OUT = f'{HERE}/renders' if mode != 'quick' else f'{HERE}/work/q'
os.makedirs(OUT, exist_ok=True)
res, samples = {'quick': (480, 16), 'final': (1100, 64), 'turntable': (420, 24), 'strip': (420, 24)}[mode]
R.setup_scene(res=res, samples=samples, bloom=True); R.add_rim_glow()
pivot = bpy.data.objects.new('Pivot', None); bpy.context.scene.collection.objects.link(pivot)
rig.parent = pivot

def pose(action, frame):
    rig.animation_data.action = bpy.data.actions[action]
    bpy.context.scene.frame_set(int(frame)); bpy.context.view_layer.update()

def shot(name, action, frame, cam, target=(0, 0, 0.5), lens=55, yaw=0):
    pose(action, frame); pivot.rotation_euler = (0, 0, math.radians(yaw))
    R.camera(cam, target, lens); R.render(f'{OUT}/{name}.png')

if mode in ('quick', 'final'):
    shot('foto_34_front', 'idle', 0, (1.55, -2.1, 1.0), (0, -0.1, 0.55))
    shot('foto_side', 'idle', 0, (2.9, -0.15, 0.62), (0, -0.15, 0.52), lens=50)
    shot('foto_front', 'idle', 0, (0.0, -2.7, 0.8), (0, 0, 0.55))
    shot('foto_portrait', 'idle', 0, (0.75, -1.15, 0.95), (0, -0.3, 0.74), lens=70)
    shot('foto_back34', 'idle', 0, (-1.6, 1.9, 1.2), (0, 0, 0.5))
    shot('action_run', 'run', 4, (2.4, -1.4, 0.8), (0, -0.1, 0.5))
    shot('action_sprint', 'sprint', 3, (2.6, -0.4, 0.7), (0, -0.1, 0.5))
    shot('action_jump', 'jump', 3, (2.3, -1.3, 1.0), (0, -0.1, 0.6))
    shot('action_jump_tuck', 'jump', 10, (2.3, -1.3, 1.0), (0, -0.1, 0.6))
    shot('action_climb', 'climb', 5, (2.6, 0.2, 0.9), (0, -0.1, 0.6))
    shot('action_rest', 'rest', 0, (1.4, -1.6, 1.3), (0, -0.05, 0.2))
    shot('action_death', 'death', 44, (1.5, -1.8, 1.2), (0, 0, 0.2))
    shot('action_fall', 'fall', 0, (2.3, -1.3, 1.0), (0, -0.1, 0.6))
    shot('action_walk', 'walk', 7, (2.4, -1.4, 0.8), (0, -0.1, 0.5))
elif mode == 'turntable':
    for i in range(12):
        shot(f'turntable_{i:02d}', 'idle', 0, (0, -2.6, 0.9), (0, 0, 0.5), lens=50, yaw=i * 30)
elif mode == 'strip':
    for act, frames in (('run', range(0, 16, 2)), ('sprint', range(0, 12, 2)), ('jump', range(0, 19, 3)), ('climb', range(0, 20, 3)), ('death', range(0, 45, 7)), ('idle', range(0, 120, 20)), ('walk', range(0, 30, 4))):
        for f in frames:
            cam = (2.6, -0.3, 0.75) if act != 'climb' else (2.6, 0.3, 0.9)
            shot(f'strip_{act}_{f:03d}', act, f, cam, (0, -0.1, 0.5 if act != 'death' else 0.3), lens=45)
