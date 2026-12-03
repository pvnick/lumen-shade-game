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
