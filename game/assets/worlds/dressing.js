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
    // Ridge oak silhouettes (Act 1 & Act 2 crests)
    id: 'oak-ridge-pair',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.12, sink: 0.34 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: 3.6, dz: 4.2, s: 1.08, sJit: 0.12, sink: 0.34 },
      { node: 'Rock_A', dx: -1.8, dz: 2.0, s: 0.52, sJit: 0.12, sink: 0.26 },
    ],
  },
  'oak-silhouette-b': {
    // Sparse Act 2 Tree_Oak_B silhouetted against rising Counter-Sun on west/east ridge crests
    id: 'oak-silhouette-b',
    items: [
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: 0.0, dz: 0.0, s: 1.24, sJit: 0.10, sink: 0.36 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 2.0, dz: -1.2, s: 0.56, sJit: 0.12, sink: 0.28 },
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
    // Low 0.5 m bevelled rock accents tucked along steep rim turns & Bloom Knoll lip
    id: 'cliff-lip-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: -1.8, sx: 0.42, sy: 0.24, sz: 0.44, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 0.2, dz: 0.5, sx: 0.38, sy: 0.22, sz: 0.40, sJit: 0.08, sink: 0.18 },
      { node: 'Rock_A', dx: -0.1, dz: 2.4, sx: 0.35, sy: 0.20, sz: 0.38, sJit: 0.08, sink: 0.18 },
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
