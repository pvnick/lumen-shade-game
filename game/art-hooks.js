// Art hook points (v7.2): let Art drop new 3D models (clouds, trees, the gate, props) into a level as DATA, without
// touching gameplay. Every hook falls back to today's visual when the named node is not in the loaded AssetLib (K.lib),
// so a level can reference a model before Art ships it. Colliders, occluders and shade rules never change: a model is
// only a skin over the existing box / cloud puffs. See docs/ORBITS.md (Art hooks) for the data format.
//
// def.art = {
//   models: { <mover id or target kind ('cloud' | 'wall' | 'platform')>: '<AssetLib node>' | { node, fit, yaw, scale } },
//   swap:   { '<existing dressing node>': '<new node>' },   // trees / props in the merged set-dressing
// }
// A mover can also name its own model: movers[i].target.model = '<node>' (wins over def.art.models).

export function moverModelSpec(def, spec) {
  const tg = spec.target || {};
  if (tg.model) return typeof tg.model === 'string' ? { node: tg.model } : tg.model;
  const models = def && def.art && def.art.models;
  if (!models) return null;
  const m = models[spec.id] ?? models[tg.kind || 'mesh'];
  if (!m) return null;
  return typeof m === 'string' ? { node: m } : m;
}

// artModel(K, ms, size, { base }) -> THREE.Group | null
//   ms.fit: 'box' (default; scale the model's bounds to size [w, h, d] = [x, y, z] of the slot), 'height' (uniform, match h), 'none'
//   ms.yaw (rad), ms.scale (fit 'none'), ms.cast (default false: models are dress only)
//   base: 'center' -> the returned group's origin is the box centre (movers place walls by their centre)
export function artModel(K, ms, size, o = {}) {
  if (!ms || !ms.node || !K.lib || !K.lib.has(ms.node)) return null;
  const THREE = K.THREE;
  // ms.yaw turns the model inside its slot first (e.g. a fence authored along X in a wall slot that runs along Z)
  const src = K.lib.clone(ms.node);
  if (ms.yaw) src.rotation.y = ms.yaw;
  const inner = new THREE.Group(); inner.add(src);
  const box = new THREE.Box3().setFromObject(inner);
  const dim = box.getSize(new THREE.Vector3());
  const fit = ms.fit || 'box';
  if (size && fit !== 'none' && dim.x > 1e-4 && dim.y > 1e-4 && dim.z > 1e-4) {
    if (fit === 'height') inner.scale.setScalar(size[1] / dim.y);
    else inner.scale.set(size[0] / dim.x, size[1] / dim.y, size[2] / dim.z);
  } else if (ms.scale) inner.scale.setScalar(ms.scale);
  // put the model's footprint centre on the origin and its base at y = 0 (or the box centre for walls)
  inner.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(inner), c = b2.getCenter(new THREE.Vector3());
  inner.position.x -= c.x; inner.position.z -= c.z;
  inner.position.y -= o.base === 'center' ? c.y : b2.min.y;
  const g = new THREE.Group(); g.name = 'Art_' + ms.node; g.add(inner);
  g.traverse(n => { if (n.isMesh) { n.castShadow = !!(ms.cast ?? o.cast); n.receiveShadow = true; } });   // dress only: no shadow unless asked
  return g;
}

export function artSwapName(K, art, node) {
  const to = art && art.swap && art.swap[node];
  return to && K.lib && K.lib.has(to) ? to : node;
}

// artBatchPart(K, node) -> { geo, mat, box } | null: the model as ONE geometry + ONE material in node space (AssetLib
// _parts already merges same-material sub-meshes), for InstancedMesh batching (walls tiled per section, clouds).
// Returns null for multi-material models (callers fall back to per-piece clones).
export function artBatchPart(K, node, lodTiers = ['low']) {
  if (!node || !K.lib || !K.lib.has(node) || !K.lib._parts) return null;
  // listed tiers use the model's <node>_LOD1 when the pack ships one (walls: Low + Mobile; clouds: Low only, they read
  // faceted overhead on Mobile)
  if (lodTiers.includes(K.rawQuality || K.quality) && K.lib.has(node + '_LOD1')) node = node + '_LOD1';
  const parts = K.lib._parts(node);
  if (parts.length !== 1 || Array.isArray(parts[0].mat)) return null;
  const geo = parts[0].geo.clone().applyMatrix4(parts[0].local);
  geo.computeBoundingBox();
  return { geo, mat: parts[0].mat, box: geo.boundingBox.clone() };
}

// softCloudMat(K, mat, o) -> a CLONE of a model's standard material that fades out softly (same draw call, same geometry):
//   * silhouette: alpha follows |N.V| (smoothstep 0..edge), so a puff's rim dissolves into the sky instead of ending in a
//     hard polygon edge (the old Cloud_Puff read as a flat, hard-edged octagon when seen from below);
//   * camera: alpha follows the view distance (near0..near1, floor minA), so a cloud the follow-camera is under or inside
//     thins to a haze instead of filling the top of the frame as a flat slab.
// Transparent + depthWrite off; castShadow is unaffected (the shadow pass uses the depth material, not this one), so the
// visible cloud shadow still matches the occluding puffs. Clouds only (callers: movers.js art cloud batches).
export function softCloudMat(K, mat, o = {}) {
  if (!mat || !mat.isMeshStandardMaterial) return mat;
  const f = v => (+v).toFixed(3);
  const edge = f(o.edge ?? 0.55), n0 = f(o.near0 ?? 3.5), n1 = f(o.near1 ?? 11), minA = f(o.minA ?? 0.1);
  const m = mat.clone();
  m.transparent = true; m.depthWrite = false; m.userData.softCloud = true;
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
        float cNV = abs(dot(normalize(normal), normalize(vViewPosition)));
        diffuseColor.a *= smoothstep(0.0, ${edge}, cNV) * mix(${minA}, 1.0, smoothstep(${n0}, ${n1}, length(vViewPosition)));
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `softCloud|${edge}|${n0}|${n1}|${minA}`;
  return m;
}

// liftL1LeafUndersides(THREE, root) -> clones Leaves_* materials under root and raises their emissive so L1 oak
// undersides read green from below (playtest 56a7053). The shared lumen-trees pack is left alone, so L2-L8 are
// unchanged; one clone per source material keeps the merged dressing / instanced oaks at the same draw-call count.
export function liftL1LeafUndersides(THREE, root, rgb = [0.06, 0.09, 0.055]) {
  if (!root) return 0;
  const clones = new Map();
  let n = 0;
  root.traverse(o => {
    const mats = o.material == null ? [] : (Array.isArray(o.material) ? o.material : [o.material]);
    let changed = false;
    const next = mats.map(m => {
      if (!m || !/Leaves/i.test(m.name || '')) return m;
      if (m.userData && m.userData.l1LeafLift) return m;
      let c = clones.get(m.uuid);
      if (!c) {
        c = m.clone();
        c.emissive.setRGB(rgb[0], rgb[1], rgb[2]);
        c.userData.l1LeafLift = 1;
        c.needsUpdate = true;
        clones.set(m.uuid, c);
      }
      changed = true;
      return c;
    });
    if (changed) { o.material = next.length === 1 ? next[0] : next; n++; }
  });
  return n;
}

// floatGeo(THREE, geo) -> copy with every attribute as plain Float32 (kit meshes can be quantised / normalised, and
// BufferAttribute.applyMatrix4 would then clamp transformed positions to the quantised range).
export function floatGeo(THREE, geo) {
  const out = new THREE.BufferGeometry(), get = ['getX', 'getY', 'getZ', 'getW'];
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], arr = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) arr[i * a.itemSize + c] = a[get[c]](i);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  if (geo.index) { const n = geo.index.count, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = geo.index.getX(i); out.setIndex(new THREE.BufferAttribute(ix, 1)); }
  return out;
}

// thinLeafCards(THREE, geo, keep, grow) -> a copy of a leaf-card model (every card = 4 verts + 2 tris, e.g. kit Bush: 450 cards)
// that keeps a fraction `keep` of the cards (evenly spread by index) and grows the kept cards by `grow` about their own
// centres, so the silhouette stays full with fewer triangles. Used for the Mobile / Low LOD of scattered hedge bushes.
export function thinLeafCards(THREE, geo, keep = 0.5, grow = 1.25) {
  const P = geo.attributes.position, I = geo.index, n = Math.floor(P.count / 4);
  if (!I || I.count !== n * 6 || keep >= 0.999) return geo;
  const kept = []; let acc = 0;
  for (let k = 0; k < n; k++) { acc += keep; if (acc >= 1 - 1e-6) { acc -= 1; kept.push(k); } }
  const attrs = Object.keys(geo.attributes), out = new THREE.BufferGeometry(), m = kept.length;
  for (const name of attrs) {
    const a = geo.attributes[name], arr = new Float32Array(m * 4 * a.itemSize);
    const get = ['getX', 'getY', 'getZ', 'getW'];   // accessors, not raw arrays: kit meshes may be quantised / normalised
    for (let j = 0; j < m; j++) for (let v = 0; v < 4; v++) for (let c = 0; c < a.itemSize; c++) arr[((j * 4 + v) * a.itemSize) + c] = a[get[c]](kept[j] * 4 + v);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  const op = out.attributes.position.array;
  for (let j = 0; j < m; j++) {
    let cx = 0, cy = 0, cz = 0;
    for (let v = 0; v < 4; v++) { cx += op[(j * 4 + v) * 3]; cy += op[(j * 4 + v) * 3 + 1]; cz += op[(j * 4 + v) * 3 + 2]; }
    cx /= 4; cy /= 4; cz /= 4;
    for (let v = 0; v < 4; v++) { const o = (j * 4 + v) * 3; op[o] = cx + (op[o] - cx) * grow; op[o + 1] = cy + (op[o + 1] - cy) * grow; op[o + 2] = cz + (op[o + 2] - cz) * grow; }
  }
  const idx = new Uint32Array(m * 6);
  for (let j = 0; j < m; j++) { const b = j * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], j * 6); }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

// pinkAzaleaFlowers(THREE, geo, keep) -> geometry whose bloom cards, authored against the lavender
// 3-lobe in Flowers_Dream (top-right), are remapped onto the 5-petal peach / mid-pink / coral-rose
// flowers in the same atlas, so a kit Bush_Flowers reads as a pink azalea. `keep` (0..1) drops a
// spread of whole blooms (not triangles) for Mobile/Low. The source geometry is not mutated.
export function pinkAzaleaFlowers(THREE, geo, keep = 1) {
  const I = geo.index, U = geo.attributes.uv, P = geo.attributes.position;
  if (!I || !U || !P) return geo;
  const nV = P.count, parent = new Uint32Array(nV);
  for (let i = 0; i < nV; i++) parent[i] = i;
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[a] = b; };
  let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
  for (let t = 0; t < I.count; t += 3) {
    const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2);
    uni(a, b); uni(b, c);
    for (const i of [a, b, c]) { const u = U.getX(i), v = U.getY(i); if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  }
  const groups = new Map();
  for (let t = 0; t < I.count; t += 3) {
    const a = I.getX(t), r = find(a);
    let g = groups.get(r); if (!g) groups.set(r, g = []);
    g.push(t);
  }
  // drop 1-tri debris; keep a spread of the real blooms (typically 13-tri cards)
  const blooms = [...groups.values()].filter(g => g.length >= 3);
  const kept = []; let acc = 0;
  const k = Math.max(0, Math.min(1, keep));
  for (let i = 0; i < blooms.length; i++) { acc += k; if (acc >= 1 - 1e-6) { acc -= 1; kept.push(blooms[i]); } }
  // Flowers_Dream atlas (flipY false, v = 0 at the top of the PNG): peach, mid-pink, coral-rose.
  // Inset slightly so remapped UVs stay on the petal and off the neighbouring flower.
  // peach, mid-pink, mid-pink, coral-rose — pink dominates, a few warmer roses
  const dests = [
    { u0: 0.030, v0: 0.025, u1: 0.440, v1: 0.425 },
    { u0: 0.365, v0: 0.365, u1: 0.670, v1: 0.665 },
    { u0: 0.365, v0: 0.365, u1: 0.670, v1: 0.665 },
    { u0: 0.025, v0: 0.590, u1: 0.415, v1: 0.970 },
  ];
  const su = u1 - u0 || 1, sv = v1 - v0 || 1, grow = 1.22;
  const out = floatGeo(THREE, geo);
  const U2 = out.attributes.uv, P2 = out.attributes.position;
  const I2 = new Uint32Array(kept.reduce((n, g) => n + g.length, 0) * 3);
  let io = 0;
  for (let bi = 0; bi < kept.length; bi++) {
    const d = dests[bi % dests.length], du = d.u1 - d.u0, dv = d.v1 - d.v0;
    const vis = [], used = new Uint8Array(nV);
    for (const t of kept[bi]) for (let k = 0; k < 3; k++) {
      const i = I.getX(t + k); I2[io++] = i;
      if (!used[i]) { used[i] = 1; vis.push(i); U2.setXY(i, d.u0 + (U.getX(i) - u0) / su * du, d.v0 + (U.getY(i) - v0) / sv * dv); }
    }
    let cx = 0, cy = 0, cz = 0;
    for (const i of vis) { cx += P2.getX(i); cy += P2.getY(i); cz += P2.getZ(i); }
    const n = vis.length || 1; cx /= n; cy /= n; cz /= n;
    for (const i of vis) P2.setXYZ(i, cx + (P2.getX(i) - cx) * grow, cy + (P2.getY(i) - cy) * grow, cz + (P2.getZ(i) - cz) * grow);
  }
  out.setIndex(new THREE.BufferAttribute(I2, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

// artFitGeo(K, part, size, base) -> geometry fitted to size [x, y, z] (fit 'box'), footprint centred, base at y = 0
// (base 'center': the box centre at the origin). Same placement rule as artModel, baked into the vertices.
export function artFitGeo(K, part, size, base) {
  const b = part.box, d = b.getSize(new K.THREE.Vector3()), c = b.getCenter(new K.THREE.Vector3());
  const g = part.geo.clone();
  g.translate(-c.x, base === 'center' ? -c.y : -b.min.y, -c.z);
  g.scale(size[0] / Math.max(d.x, 1e-4), size[1] / Math.max(d.y, 1e-4), size[2] / Math.max(d.z, 1e-4));
  g.computeBoundingSphere();
  return g;
}

// Place n = round(len / section) (or 1) copies along a segment. Returns the meshes, or [] if the node is missing
// so the caller can keep today's visual. size is the slot [width, height, pieceLength].
export function tileArtAlong(K, ms, len, size, place) {
  if (!ms) return [];
  const spec = typeof ms === 'string' ? { node: ms } : ms;
  const n = spec.section ? Math.max(1, Math.round(len / spec.section)) : 1;
  const pieces = [];
  for (let k = 0; k < n; k++) {
    const mdl = artModel(K, spec, size && size.length ? [size[0], size[1], size[2] != null ? size[2] : len / n] : null);
    if (!mdl) return [];
    place(mdl, k, n);
    pieces.push(mdl);
  }
  return pieces;
}
