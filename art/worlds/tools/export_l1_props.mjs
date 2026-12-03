// Export Art's L1 procedural props as GLBs for Coder's art hooks (game/art-hooks.js on l1-orbit 7714cb6).
//   node art/worlds/tools/export_l1_props.mjs <path-to-three.module.js> <outDir>
// One file per model, file name == top node name (Gate_Pasture.glb -> node "Gate_Pasture"), plus a _LOD1 node in the same
// file where LD's ORBIT-L1 table asks for one. Conventions: +Y up, metres, origin = footprint centre at ground contact
// (base y = 0), length / forward along +Z, yaw 0 = as placed by the hooks (gates span X, walls run along Z).
// One material per node (vertex colours, no textures) -> one draw call per placed piece.
import fs from 'fs'; import path from 'path';
const [threePath, outDir = 'art/worlds/packs/L1'] = process.argv.slice(2);
const THREE = await import(path.resolve(threePath));
const P = await import(new URL('../props.js', import.meta.url));
fs.mkdirSync(outDir, { recursive: true });

function boxGeo(w, h, d, s = 2.5) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / s, uv.getY(i) * dims[f][1] / s); }
  return g;
}
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
    if (g.attributes.color) col.set(g.attributes.color.array, vo * 3); else col.fill(1, vo * 3, (vo + n) * 3);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; }
    else { for (let i = 0; i < n; i++) idx[io + i] = vo + i; io += n; }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
}
const K = { THREE, boxGeo, mergeGeos };

// ---- minimal GLB writer (POSITION / NORMAL / TEXCOORD_0 / COLOR_0 float, uint32 indices, 1 PBR material per node)
function writeGLB(file, nodes) {
  const json = { asset: { version: '2.0', generator: 'Lumen Art export_l1_props' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = []; let off = 0;
  const push = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); const pad = (4 - (b.length % 4)) % 4;
    json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) }); chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; return json.bufferViews.length - 1; };
  const acc = (arr, type, comp, count, extra = {}) => { json.accessors.push({ bufferView: push(arr, comp === 5125 ? 34963 : 34962), componentType: comp, count, type, ...extra }); return json.accessors.length - 1; };
  for (const nd of nodes) {
    const g = nd.geo; const pA = g.attributes.position; g.computeBoundingBox(); const bb = g.boundingBox;
    const attrs = { POSITION: acc(new Float32Array(pA.array), 'VEC3', 5126, pA.count, { min: bb.min.toArray(), max: bb.max.toArray() }),
      NORMAL: acc(new Float32Array(g.attributes.normal.array), 'VEC3', 5126, pA.count) };
    if (g.attributes.uv) attrs.TEXCOORD_0 = acc(new Float32Array(g.attributes.uv.array), 'VEC2', 5126, pA.count);
    if (g.attributes.color) attrs.COLOR_0 = acc(new Float32Array(g.attributes.color.array), 'VEC3', 5126, pA.count);
    const index = acc(new Uint32Array(g.index.array), 'SCALAR', 5125, g.index.count);
    json.materials.push({ name: nd.name + '_mat', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: nd.rough ?? 0.88 },
      ...(nd.emissive ? { emissiveFactor: nd.emissive } : {}), doubleSided: false });
    json.meshes.push({ name: nd.name + '_geo', primitives: [{ attributes: attrs, indices: index, material: json.materials.length - 1 }] });
    json.nodes.push({ name: nd.name, mesh: json.meshes.length - 1 });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  const bin = Buffer.concat(chunks); json.buffers.push({ byteLength: bin.length });
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const total = 12 + 8 + js.length + 8 + bin.length; const h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004E4942, 4);
  fs.writeFileSync(file, Buffer.concat([h, jh, js, bh, bin]));
  return fs.statSync(file).size;
}
const tris = g => g.index.count / 3;
const dims = g => { g.computeBoundingBox(); const s = g.boundingBox.getSize(new THREE.Vector3()); return [s.x, s.y, s.z].map(v => +v.toFixed(3)); };
const cloudE = [0.10, 0.12, 0.16];
const puffE = [0.07, 0.08, 0.075];   // shade-recolour: neutral, a lower fill so the dome shading shows (was blue-grey 0.10/0.12/0.16 = flat)
const models = [
  { file: 'Gate_Pasture', nodes: [{ name: 'Gate_Pasture', geo: P.gatePackGeo(K, 'farm') }] },
  { file: 'Gate_Sluice', nodes: [{ name: 'Gate_Sluice', geo: P.gatePackGeo(K, 'sluice') }] },
  { file: 'Cloud_Puff', nodes: [{ name: 'Cloud_Puff', geo: P.cloudPuffGeo(K, 'high'), rough: 1, emissive: puffE }, { name: 'Cloud_Puff_LOD1', geo: P.cloudPuffGeo(K, 'low'), rough: 1, emissive: puffE }] },
  { file: 'Fence_Meadow', nodes: [{ name: 'Fence_Meadow', geo: P.fenceSectionGeo(K, 'high') }, { name: 'Fence_Meadow_LOD1', geo: P.fenceSectionGeo(K, 'low') }] },
  { file: 'Log_Oak', nodes: [{ name: 'Log_Oak', geo: P.logGeo(K, 'high') }, { name: 'Log_Oak_LOD1', geo: P.logGeo(K, 'low') }] },
  { file: 'Hedge_Row', nodes: [{ name: 'Hedge_Row', geo: P.hedgeRowGeo(K, 'high') }, { name: 'Hedge_Row_LOD1', geo: P.hedgeRowGeo(K, 'low') }] },
  { file: 'Cloud_Bank', nodes: [{ name: 'Cloud_Bank', geo: P.cloudBankGeo(K, 'high'), rough: 1, emissive: cloudE }, { name: 'Cloud_Bank_LOD1', geo: P.cloudBankGeo(K, 'low'), rough: 1, emissive: cloudE }] },
];
const report = {};
for (const m of models) {
  const bytes = writeGLB(path.join(outDir, m.file + '.glb'), m.nodes);
  report[m.file] = { bytes, nodes: m.nodes.map(n => ({ name: n.name, tris: tris(n.geo), size_xyz_m: dims(n.geo) })) };
}
fs.writeFileSync(path.join(outDir, 'models.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
