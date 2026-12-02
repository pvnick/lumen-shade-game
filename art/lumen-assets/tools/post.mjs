// Post-process Blender exports: palette tints, emissive tags, dedupe/prune/weld, webp textures, meshopt compression.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, textureCompress, meshopt, quantize, reorder, flatten, join } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const [,, inp, out, maxBase = '1024', maxOther = '512', level = 'medium'] = process.argv;   // level 'high' adds meshopt's lossy attribute filters (used for the village pack to stay inside the world Worker budget)
const doc = await io.read(inp);
const R = doc.getRoot();
for (const m of R.listMaterials()) {
  const ex = m.getExtras() || {};
  if (ex.lumen_tint) { const f = m.getBaseColorFactor(); const t = ex.lumen_tint; m.setBaseColorFactor([f[0] * t[0], f[1] * t[1], f[2] * t[2], f[3]]); }
  if (ex.lumen_emissive) { m.setEmissiveFactor(ex.lumen_emissive); if (m.getBaseColorTexture()) m.setEmissiveTexture(m.getBaseColorTexture()); }
  m.setExtras({});
  // the Quaternius village kit uses a 2nd UV set for wear masks we don't use; drop occlusion (game has no AO map pass)
  if (m.getOcclusionTexture()) m.setOcclusionTexture(null);
}
const big = new Set();
for (const m of R.listMaterials()) { const t = m.getBaseColorTexture(); if (t) big.add(t); }
await doc.transform(dedup(), prune(), weld({ tolerance: 0.0001 }), resample());
// strip unused TEXCOORD_1 (wear masks) to save bytes
for (const mesh of R.listMeshes()) for (const p of mesh.listPrimitives()) {
  const used = p.getMaterial() && [p.getMaterial().getBaseColorTextureInfo(), p.getMaterial().getNormalTextureInfo(), p.getMaterial().getEmissiveTextureInfo(), p.getMaterial().getMetallicRoughnessTextureInfo()].some(i => i && i.getTexCoord() === 1);
  if (!used && p.getAttribute('TEXCOORD_1')) { const a = p.getAttribute('TEXCOORD_1'); p.setAttribute('TEXCOORD_1', null); if (!a.listParents().some(x => x !== R)) a.dispose(); }
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+maxBase, +maxBase], quality: 82, slots: /^baseColor|emissive/ }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+maxOther, +maxOther], quality: 80, slots: /^(normal|metallicRoughness|occlusion)/ }),
  prune(),
  reorder({ encoder: MeshoptEncoder }),
  meshopt({ encoder: MeshoptEncoder, level }),
);
await io.write(out, doc);
const sz = fs.statSync(out).size;
let tris = 0; for (const mesh of R.listMeshes()) for (const p of mesh.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
console.log(`${out}\t${(sz / 1024).toFixed(0)} KB\ttris ${tris}\ttextures ${R.listTextures().length}\tnodes ${R.listScenes()[0].listChildren().map(n => n.getName()).join(',')}`);
