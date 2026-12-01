import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
let md = '';
for (const f of fs.readdirSync('../web/packs').sort()) {
  const d = await io.read('../web/packs/' + f); md += `\n### ${f} (${(fs.statSync('../web/packs/' + f).size / 1024).toFixed(0)} KB)\n| node | size W x H x D (m) | tris | draw calls (primitives) |\n|---|---|---|---|\n`;
  for (const n of d.getRoot().listScenes()[0].listChildren()) {
    const b = getBounds(n); let t = 0, dc = 0; n.traverse(c => { const m = c.getMesh(); if (m) for (const p of m.listPrimitives()) { t += p.getIndices().getCount() / 3; dc++; } });
    md += `| ${n.getName()} | ${(b.max[0] - b.min[0]).toFixed(1)} x ${(b.max[1] - b.min[1]).toFixed(1)} x ${(b.max[2] - b.min[2]).toFixed(1)} | ${t} | ${dc} |\n`;
  }
}
// cottages: logical wall footprint (= what a game collider should match) vs the full mesh AABB (roof overhang, gables)
const WALLS = { Cottage_Small: [4, 4], Cottage_Medium: [6, 5], Cottage_Long: [6, 4], Cottage_Wide: [6, 6], Cottage_Large: [8, 6] };
{ const d = await io.read('../web/packs/lumen-village.glb');
  md += `\n### Cottages: collider (wall footprint) vs mesh AABB\nOrigins sit at the centre of the wall footprint, at floor level. Walls are 3.12 m tall; the ridge is at the AABB height. **Fit the wall footprint to the collider** (sx = w / wallW, sz = d / wallD, sy = 1) and let the roof overhang past it, the way a real eave does.\n| node | walls W x D (m) | wall height (m) | mesh AABB W x H x D (m) | overhang per side x / z (m) | ridge axis |\n|---|---|---|---|---|---|\n`;
  for (const n of d.getRoot().listScenes()[0].listChildren()) { const w = WALLS[n.getName()]; if (!w) continue; const b = getBounds(n);
    const W = b.max[0] - b.min[0], H = b.max[1] - b.min[1], D = b.max[2] - b.min[2];
    md += `| ${n.getName()} | ${w[0]} x ${w[1]} | 3.12 | ${W.toFixed(1)} x ${H.toFixed(1)} x ${D.toFixed(1)} | ${((W - w[0]) / 2).toFixed(2)} / ${((D - w[1]) / 2).toFixed(2)} | ${n.getName() === 'Cottage_Large' ? 'x (door on the long +z side)' : 'z (door under the +z gable)'} |\n`; } }
fs.writeFileSync('../ASSET_TABLE.md', '# Lumen asset table (generated from the shipped GLBs)\nY is up; origins sit at the base centre (trees: trunk base). Moving parts are child nodes.\n' + md); console.log(md);
