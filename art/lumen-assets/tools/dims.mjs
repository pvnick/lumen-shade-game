import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer'; import fs from 'fs';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
let md = '';
for (const f of fs.readdirSync('../web/packs').sort()) {
  const d = await io.read('../web/packs/' + f); md += `\n### ${f} (${(fs.statSync('../web/packs/' + f).size / 1024).toFixed(0)} KB)\n| node | size W x H x D (m) | tris |\n|---|---|---|\n`;
  for (const n of d.getRoot().listScenes()[0].listChildren()) {
    const b = getBounds(n); let t = 0; n.traverse(c => { const m = c.getMesh(); if (m) for (const p of m.listPrimitives()) t += p.getIndices().getCount() / 3; });
    md += `| ${n.getName()} | ${(b.max[0] - b.min[0]).toFixed(1)} x ${(b.max[1] - b.min[1]).toFixed(1)} x ${(b.max[2] - b.min[2]).toFixed(1)} | ${t} |\n`;
  }
}
fs.writeFileSync('../ASSET_TABLE.md', '# Lumen asset table (generated from the shipped GLBs)\nY is up; origins sit at the base centre (trees: trunk base). Moving parts are child nodes.\n' + md); console.log(md);
