import bpy, sys, os
from mathutils import Vector
D=sys.argv[sys.argv.index('--')+1]; names=sys.argv[sys.argv.index('--')+2:]
for n in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(D,n+'.gltf'))
    mn=Vector((1e9,)*3); mx=Vector((-1e9,)*3); tris=0; mats=set()
    for o in bpy.context.scene.objects:
        if o.type!='MESH': continue
        for c in o.bound_box:
            w=o.matrix_world@Vector(c); mn=Vector(map(min,mn,w)); mx=Vector(map(max,mx,w))
        tris+=sum(len(p.vertices)-2 for p in o.data.polygons); mats|={m.name for m in o.data.materials if m}
        uv=len(o.data.uv_layers)
    print('DIM',n,[round(v,2) for v in mn],[round(v,2) for v in mx],'tris',tris,'uv',uv,sorted(mats))
