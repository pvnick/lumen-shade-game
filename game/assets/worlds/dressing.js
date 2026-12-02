// Lumen set-dressing cluster presets & ground-snapped placement helper.
// Strictly uses kit nodes from ASSET_TABLE.md (and for L1, strictly ART-L1.md's kit list:
// Tree_Oak_A/B, Tree_Oak_A/B_LOD1, Rock_A/B/C, Cottage_Small, Cottage_Long).
// Island_A/B are retired and never referenced.
//
// Safety rules (ART-L1.md + CODER-L1.md):
//   - Never placed inside walkable corridors, never inside W hazard zones, never inside lamp wards (4.5 m)
//   - Always cast: false, occlude: false so dressing NEVER casts deceptive shade onto puzzles
//   - Every prop snapped to exact heightfield via sampleHeight(x, z) with slope sink so zero props float
//   - Uses _LOD1 trees and consolidated rock nodes on mobile/low to stay well under draw-call budgets

export const CLUSTER_PRESETS = {
  // Single hero / landmark nodes for exact ART-L1.md placements
  'cottage-small': {
    id: 'cottage-small',
    items: [
      { node: 'Cottage_Small', dx: 0, dz: 0, yaw: 0, s: 1.05, sJit: 0, sink: 0.35, exactYaw: true },
      { node: 'Rock_A', dx: 3.4, dz: -2.4, s: 0.45, sJit: 0.1, sink: 0.25 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: -4.6, dz: 3.0, s: 1.12, sJit: 0.08, sink: 0.32 },
    ],
  },
  'cottage-long': {
    id: 'cottage-long',
    items: [
      { node: 'Cottage_Long', dx: 0, dz: 0, yaw: 0, s: 1.02, sJit: 0, sink: 0.38, exactYaw: true },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -4.2, dz: -2.8, s: 0.48, sJit: 0.1, sink: 0.26 },
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 4.8, dz: 3.2, s: 1.10, sJit: 0.08, sink: 0.32 },
    ],
  },
  'oak-ridge-pair': {
    // Ridge oak silhouettes (Act 1 & Act 2 crests — far from corridor, always LOD1 to save ~50k tris on High)
    id: 'oak-ridge-pair',
    items: [
      { node: 'Tree_Oak_A_LOD1', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.12, sink: 0.34 },
      { node: 'Tree_Oak_B_LOD1', lod1: 'Tree_Oak_B_LOD1', dx: 3.6, dz: 4.2, s: 1.08, sJit: 0.12, sink: 0.34 },
      { node: 'Rock_B', dx: -1.8, dz: 2.0, s: 0.52, sJit: 0.12, sink: 0.26 },
    ],
  },
  'oak-silhouette-b': {
    // Sparse Act 2 Tree_Oak_B silhouetted against rising Counter-Sun on west/east ridge crests
    id: 'oak-silhouette-b',
    items: [
      { node: 'Tree_Oak_B_LOD1', lod1: 'Tree_Oak_B_LOD1', dx: 0.0, dz: 0.0, s: 1.24, sJit: 0.10, sink: 0.36 },
      { node: 'Rock_B', dx: 2.0, dz: -1.2, s: 0.56, sJit: 0.12, sink: 0.28 },
    ],
  },
  'bloom-flank-oak': {
    // Heroic Tree_Oak_A framing First Bloom at (±11, 256)
    id: 'bloom-flank-oak',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.26, sJit: 0.04, sink: 0.28 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 1.8, dz: -1.4, s: 0.48, sJit: 0.08, sink: 0.24 },
    ],
  },
  'creek-rocks': {
    // Rock_A/B framing Meadow Brook banks and cairnEave (ART-L1.md Act 1)
    id: 'creek-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.55, sJit: 0.12, sink: 0.24 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 1.8, dz: 0.7, s: 0.42, sJit: 0.12, sink: 0.22 },
      { node: 'Rock_A', dx: -1.6, dz: -0.5, s: 0.36, sJit: 0.10, sink: 0.20 },
    ],
  },
  'spine-rocks': {
    // Rock_B/C clad along spineWall and West Escarpment (ART-L1.md Act 2)
    id: 'spine-rocks',
    items: [
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 0.0, dz: -2.2, s: 0.68, sJit: 0.12, sink: 0.32 },
      { node: 'Rock_C', lowNode: 'Rock_B', dx: 0.4, dz: 1.4, s: 0.76, sJit: 0.12, sink: 0.35 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -0.3, dz: 4.5, s: 0.58, sJit: 0.12, sink: 0.30, highOnly: true },
    ],
  },
  'wall-base-rocks': {
    // Low embedded rock plinths tucked tightly along gameplay wall slab bases (cast:false, never alters silhouette/shade)
    // Uses Rock_B (244 tris) to keep triangle count lean while embedding bare wall slabs into terrain
    id: 'wall-base-rocks',
    items: [
      { node: 'Rock_B', dx: 0.0, dz: -2.2, sx: 0.56, sy: 0.30, sz: 0.68, sJit: 0.10, sink: 0.22 },
      { node: 'Rock_B', dx: 0.1, dz: 2.2, sx: 0.52, sy: 0.28, sz: 0.64, sJit: 0.10, sink: 0.22 },
    ],
  },
  'monolith-rocks': {
    // Rock_C clusters at eastRidgeWall, leeMonolith, and Act 3 western burn notches (ART-L1.md Act 3)
    id: 'monolith-rocks',
    items: [
      { node: 'Rock_C', dx: 0.0, dz: 0.0, s: 0.92, sJit: 0.12, sink: 0.38 },
      { node: 'Rock_C', lowNode: 'Rock_B', dx: 1.8, dz: 2.2, s: 0.68, sJit: 0.12, sink: 0.34 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: -1.6, dz: -1.8, s: 0.55, sJit: 0.12, sink: 0.30, highOnly: true },
    ],
  },
  'cliff-lip-rocks': {
    // Low 0.5 m bevelled rock accents tucked along steep rim turns & Bloom Knoll lip (Rock_B = 244 tris)
    id: 'cliff-lip-rocks',
    items: [
      { node: 'Rock_B', dx: 0.0, dz: -1.8, sx: 0.42, sy: 0.24, sz: 0.44, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_B', dx: 0.2, dz: 0.5, sx: 0.38, sy: 0.22, sz: 0.40, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_B', dx: -0.1, dz: 2.4, sx: 0.35, sy: 0.20, sz: 0.38, sJit: 0.08, sink: 0.18, highOnly: true },
    ],
  },
  // Reusable presets for L2-L8
  'oak-grove': {
    id: 'oak-grove',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.14, sink: 0.32 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: 4.8, dz: 2.6, s: 1.10, sJit: 0.14, sink: 0.32 },
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: -4.2, dz: 3.4, s: 0.96, sJit: 0.12, sink: 0.32 },
      { node: 'Rock_A', dx: 1.4, dz: 2.4, s: 0.55, sJit: 0.15, sink: 0.25 },
    ],
  },
  'meadow-rocks': {
    id: 'meadow-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.72, sJit: 0.15, sink: 0.30 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 2.1, dz: 0.9, s: 0.52, sJit: 0.15, sink: 0.26 },
    ],
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Place a cluster preset snapped to heightfield.
// `target` can be either the game's K context (uses K.artInst + K.lib) or a callback fn(nodeName, transform, options).
export function placeCluster(target, presetOrName, x, z, seed = 1, sampleHeight = () => 0, opts = {}) {
  const preset = typeof presetOrName === 'string' ? CLUSTER_PRESETS[presetOrName] : presetOrName;
  if (!preset || !Array.isArray(preset.items)) return [];

  const quality = opts.quality || (target && target.rawQuality) || (target && target.quality) || 'high';
  const isLow = quality !== 'high';
  const yawBase = opts.yaw ?? 0;
  const scaleMul = opts.scale ?? 1.0;
  const rng = mulberry32((seed | 0) * 7919 + Math.round(x * 3) * 31 + Math.round(z * 3));
  const cosY = Math.cos(yawBase), sinY = Math.sin(yawBase);
  const placed = [];

  const emit = (nodeName, tr, o) => {
    if (typeof target === 'function') {
      target(nodeName, tr, o);
    } else if (target && typeof target.artInst === 'function') {
      if (target.lib && !target.lib.has(nodeName)) return false;
      target.artInst(nodeName, tr, o);
    }
    return true;
  };

  for (const it of preset.items) {
    if (it.highOnly && isLow) continue;

    const ox = (it.dx || 0) * scaleMul;
    const oz = (it.dz || 0) * scaleMul;
    const px = x + ox * cosY + oz * sinY;
    const pz = z - ox * sinY + oz * cosY;

    if (opts.isBlocked && !opts.allowInside && opts.isBlocked(px, pz, it.radius ?? 0.8)) continue;

    // Sample minimum of footprint corners for cottages/large rocks so zero corners float on slopes
    let py = sampleHeight(px, pz);
    if (it.node.startsWith('Cottage_')) {
      const r = 2.4;
      const hMin = Math.min(
        py,
        sampleHeight(px - r, pz - r),
        sampleHeight(px + r, pz - r),
        sampleHeight(px - r, pz + r),
        sampleHeight(px + r, pz + r)
      );
      py = hMin + 0.12;
    }
    py -= (it.sink ?? 0.18);

    const jitter = it.sJit ? (1 + (rng() - 0.5) * 2 * it.sJit) : 1;
    const s = (it.s ?? 1) * scaleMul * jitter;
    const yaw = it.exactYaw
      ? yawBase + (it.yaw ?? 0)
      : yawBase + (it.yaw ?? 0) + (rng() - 0.5) * 2.4;

    let useNode = it.node;
    let lodOpts = {};
    if (isLow) {
      if (it.lod1) useNode = it.lod1;
      else if (it.lowNode) useNode = it.lowNode;
    } else if (it.lod1) {
      lodOpts = { lod1: it.lod1, lodDist: 65 };
    }

    const tr = { x: +px.toFixed(3), y: +py.toFixed(3), z: +pz.toFixed(3), yaw: +yaw.toFixed(3) };
    if (it.sx != null) {
      tr.sx = +(it.sx * scaleMul * jitter).toFixed(3);
      tr.sy = +(it.sy * scaleMul * jitter).toFixed(3);
      tr.sz = +(it.sz * scaleMul * jitter).toFixed(3);
    } else {
      tr.s = +s.toFixed(3);
    }

    // cast: false, occlude: false ALWAYS for set dressing (ART-L1.md)
    const ok = emit(useNode, tr, { ...lodOpts, cast: false, occlude: false });
    if (ok) placed.push({ node: useNode, ...tr });
  }

  return placed;
}

// Warm painterly dawn-meadow palette for merged Low/Mobile cottages (fixes GLB metalness=1 dark/purple bug)
const COTTAGE_PALETTE = {
  MI_Plaster:       [0.88, 0.82, 0.72], // warm sunlit cream plaster
  MI_WoodTrim:      [0.58, 0.42, 0.29], // warm honey-oak timber
  MI_WoodTrim_Wear: [0.52, 0.38, 0.27], // weathered oak beams
  MI_RoundTiles:    [0.64, 0.38, 0.31], // warm terracotta-clay roof tiles
  MI_RockTrim:      [0.72, 0.69, 0.63], // sunlit limestone plinth
  MI_Brick:         [0.68, 0.40, 0.33], // warm hearth brick
  MI_WindowGlass:   [0.96, 0.85, 0.58], // warm dawn-lit window pane
  MI_Vine:          [0.42, 0.60, 0.32], // meadow ivy
};

function mergeBucketsToGeo(THREE, items, wantUv, wantColor) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const it of items) {
    totalVerts += it.pos.count;
    totalIdx += it.idx ? it.idx.count : it.pos.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = wantUv ? new Float32Array(totalVerts * 2) : null;
  const colors = wantColor ? new Float32Array(totalVerts * 3) : null;
  const indices = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

  const vTmp = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const nMat = new THREE.Matrix3();
  let vOff = 0;
  let iOff = 0;

  for (const it of items) {
    const { pos, nor, uv, col, idx, mat4, tint } = it;
    const n = pos.count;
    nMat.getNormalMatrix(mat4);
    for (let k = 0; k < n; k++) {
      vTmp.fromBufferAttribute(pos, k).applyMatrix4(mat4);
      const o3 = (vOff + k) * 3;
      positions[o3] = vTmp.x;
      positions[o3 + 1] = vTmp.y;
      positions[o3 + 2] = vTmp.z;

      if (nor) {
        nTmp.fromBufferAttribute(nor, k).applyMatrix3(nMat).normalize();
      } else {
        nTmp.set(0, 1, 0);
      }
      normals[o3] = nTmp.x;
      normals[o3 + 1] = nTmp.y;
      normals[o3 + 2] = nTmp.z;

      if (uvs) {
        const o2 = (vOff + k) * 2;
        if (uv) { uvs[o2] = uv.getX(k); uvs[o2 + 1] = uv.getY(k); }
        else { uvs[o2] = 0; uvs[o2 + 1] = 0; }
      }
      if (colors) {
        if (tint) {
          colors[o3] = tint[0]; colors[o3 + 1] = tint[1]; colors[o3 + 2] = tint[2];
        } else if (col) {
          colors[o3] = col.getX(k); colors[o3 + 1] = col.getY(k); colors[o3 + 2] = col.getZ(k);
        } else {
          colors[o3] = 1; colors[o3 + 1] = 1; colors[o3 + 2] = 1;
        }
      }
    }
    if (idx) {
      for (let k = 0; k < idx.count; k++) indices[iOff + k] = idx.getX(k) + vOff;
      iOff += idx.count;
    } else {
      for (let k = 0; k < n; k++) indices[iOff + k] = vOff + k;
      iOff += n;
    }
    vOff += n;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Merge placed static kit dressing by shared material into minimal draw calls:
//   - All Rock_A/B/C share 1 material -> 1 draw call
//   - All Tree_Oak_A/B(_LOD1) share 2 materials (bark + leaves) -> 2 draw calls
//   - Cottage_Small + Cottage_Long -> 1 vertex-colored warm mesh on Low/Mobile (fixes metalness=1 dark/purple look,
//     cutting 14 calls -> 1 call), or shared-material merged meshes with metalness=0 on High (14 -> 8 calls).
// All meshes strictly castShadow=false (no misleading puzzle shadows).
export function buildMergedDressing(THREE, lib, placedList, opts = {}) {
  const quality = opts.quality || 'high';
  const isLowOrMob = quality !== 'high';
  const group = new THREE.Group();
  group.name = `DressingMerged_${quality}`;

  if (!lib || typeof lib._parts !== 'function' || !placedList?.length) {
    return { group, stats: { calls: 0, tris: 0, meshes: 0 } };
  }

  const dummy = new THREE.Object3D();
  const buckets = new Map(); // key -> { name, mat, wantUv, wantColor, items: [] }
  const fixedMatCache = new Map();

  const getCottageFixedMat = srcMat => {
    if (fixedMatCache.has(srcMat.uuid)) return fixedMatCache.get(srcMat.uuid);
    const m = srcMat.clone();
    // Fix GLB metalness=1 on MI_Plaster / MI_RockTrim which caused black/purple cottages with no envMap
    m.metalness = 0.0;
    m.roughness = Math.max(0.78, m.roughness ?? 0.9);
    if (m.name === 'MI_Plaster' || m.name === 'MI_RockTrim') {
      m.color.setHex(0xfff6ea);
    } else if (m.name === 'MI_RoundTiles') {
      m.color.setHex(0xe8c4b4);
    } else if (m.name === 'MI_WoodTrim' || m.name === 'MI_WoodTrim_Wear') {
      m.color.setHex(0xecd4bc);
    }
    m.needsUpdate = true;
    fixedMatCache.set(srcMat.uuid, m);
    return m;
  };

  let cottageFlatMat = null;

  for (const pl of placedList) {
    if (!lib.has(pl.node)) continue;
    const parts = lib._parts(pl.node);
    if (!parts || !parts.length) continue;

    dummy.position.set(pl.x, pl.y, pl.z);
    dummy.rotation.set(0, pl.yaw || 0, 0);
    if (pl.sx != null) dummy.scale.set(pl.sx, pl.sy ?? pl.sx, pl.sz ?? pl.sx);
    else dummy.scale.setScalar(pl.s ?? 1);
    dummy.updateMatrix();
    const instMat = dummy.matrix.clone();

    const isCottage = pl.node.startsWith('Cottage_');

    for (const part of parts) {
      const g = part.geo;
      const pos = g.attributes.position;
      if (!pos) continue;
      const worldMat = part.local ? instMat.clone().multiply(part.local) : instMat.clone();

      if (isCottage && isLowOrMob) {
        if (!cottageFlatMat) {
          cottageFlatMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            roughness: 0.90,
            metalness: 0.0,
            side: THREE.DoubleSide,
          });
        }
        const bKey = '__cottage_merged__';
        let b = buckets.get(bKey);
        if (!b) {
          b = { name: 'Dressing_Cottages', mat: cottageFlatMat, wantUv: false, wantColor: true, items: [] };
          buckets.set(bKey, b);
        }
        // palette values are authored as sRGB; vertex colours are linear, so convert (fixes washed-out peach roofs/walls)
        const tint = (COTTAGE_PALETTE[part.mat?.name] || [0.78, 0.72, 0.64]).map(v => Math.pow(v, 2.2));
        b.items.push({
          pos,
          nor: g.attributes.normal || null,
          uv: null,
          col: null,
          idx: g.index || null,
          mat4: worldMat,
          tint,
        });
      } else {
        const useMat = isCottage ? getCottageFixedMat(part.mat) : part.mat;
        const bKey = useMat.uuid;
        let b = buckets.get(bKey);
        if (!b) {
          const matLabel = (useMat.name || pl.node).replace(/[^a-zA-Z0-9_]/g, '');
          b = {
            name: `Dressing_${matLabel}`,
            mat: useMat,
            wantUv: !!g.attributes.uv,
            wantColor: !!g.attributes.color,
            items: [],
          };
          buckets.set(bKey, b);
        }
        if (g.attributes.uv) b.wantUv = true;
        if (g.attributes.color) b.wantColor = true;
        b.items.push({
          pos,
          nor: g.attributes.normal || null,
          uv: g.attributes.uv || null,
          col: g.attributes.color || null,
          idx: g.index || null,
          mat4: worldMat,
          tint: null,
        });
      }
    }
  }

  let totalCalls = 0;
  let totalTris = 0;
  for (const b of buckets.values()) {
    if (!b.items.length) continue;
    const geo = mergeBucketsToGeo(THREE, b.items, b.wantUv, b.wantColor);
    const mesh = new THREE.Mesh(geo, b.mat);
    mesh.name = b.name;
    mesh.castShadow = false;
    mesh.receiveShadow = quality === 'high';
    group.add(mesh);
    totalCalls += 1;
    totalTris += geo.index ? Math.round(geo.index.count / 3) : Math.round(geo.attributes.position.count / 3);
  }

  return {
    group,
    stats: {
      calls: totalCalls,
      tris: totalTris,
      meshes: totalCalls,
    },
  };
}
