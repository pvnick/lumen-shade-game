import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of ['lumen-trees', 'lumen-trees-elder']) { const d = await io.read(`../web/packs/${f}.glb`);
  for (const n of d.getRoot().listScenes()[0].listChildren()) { if (n.getName().includes('LOD')) continue;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; let trunk = [1e9, -1e9, 1e9, -1e9];
    n.traverse(c => { const m = c.getMesh(); if (!m) return; const W = c.getWorldMatrix();
      for (const p of m.listPrimitives()) { const leaf = /Leaves/.test(p.getMaterial().getName()); const P = p.getAttribute('POSITION'), v = [];
        for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); const x = W[0]*v[0]+W[4]*v[1]+W[8]*v[2]+W[12], y = W[1]*v[0]+W[5]*v[1]+W[9]*v[2]+W[13], z = W[2]*v[0]+W[6]*v[1]+W[10]*v[2]+W[14];
          if (leaf) { mn[0]=Math.min(mn[0],x);mn[1]=Math.min(mn[1],y);mn[2]=Math.min(mn[2],z);mx[0]=Math.max(mx[0],x);mx[1]=Math.max(mx[1],y);mx[2]=Math.max(mx[2],z); }
          else if (y < 1.0) { trunk[0]=Math.min(trunk[0],x);trunk[1]=Math.max(trunk[1],x);trunk[2]=Math.min(trunk[2],z);trunk[3]=Math.max(trunk[3],z); } } } });
    const c = mn.map((v, i) => ((v + mx[i]) / 2).toFixed(1)), r = mn.map((v, i) => ((mx[i] - v) / 2).toFixed(1));
    console.log(n.getName(), 'canopy centre', c.join(','), 'half-extent', r.join(','), 'trunk@y<1 x', trunk[0].toFixed(1), trunk[1].toFixed(1), 'z', trunk[2].toFixed(1), trunk[3].toFixed(1)); } }
