// Lumen set-dressing cluster presets & ground-snapped placement helper.
// Reuses existing pack nodes (trees, bushes, rocks, fences, cottages, temple/foliage props).
// Island_A/B are retired and never referenced.
//
// Safety rules:
//   - Never placed inside walkable corridors, never inside W hazard zones, never inside lamp wards (4.5 m)
//   - Always cast: false for dressing so dressing NEVER casts deceptive shade onto puzzles
//   - Every prop snapped to heightfield via sampleHeight(x, z) with gentle slope sink so zero props float
//   - Uses _LOD1 trees and consolidated rock/bush nodes on mobile/low to stay well under draw-call budgets

export const CLUSTER_PRESETS = {
  'oak-grove': {
    id: 'oak-grove',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.18, sJit: 0.14, sink: 0.25 },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: 4.8, dz: 2.6, s: 1.10, sJit: 0.14, sink: 0.25 },
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: -4.2, dz: 3.4, s: 0.96, sJit: 0.12, sink: 0.25, highOnly: false },
      { node: 'Bush', dx: 2.3, dz: -1.8, s: 0.95, sJit: 0.2, sink: 0.14 },
      { node: 'Bush', dx: -2.2, dz: 1.4, s: 0.85, sJit: 0.2, sink: 0.14 },
      { node: 'Rock_A', dx: 1.4, dz: 2.4, s: 0.55, sJit: 0.15, sink: 0.22 },
    ],
  },
  'lone-oak-landmark': {
    // Iconic guiding oak on a ridge or turn — unmistakable landmark silhouette
    id: 'lone-oak-landmark',
    items: [
      { node: 'Tree_Oak_A', lod1: 'Tree_Oak_A_LOD1', dx: 0.0, dz: 0.0, s: 1.38, sJit: 0.06, sink: 0.28 },
      { node: 'Rock_A', dx: 2.2, dz: -1.1, s: 0.62, sJit: 0.1, sink: 0.24 },
      { node: 'Bush', dx: -2.0, dz: 1.2, s: 0.92, sJit: 0.12, sink: 0.15 },
    ],
  },
  'hedgerow-bank': {
    // Low meadow hedgerow lining valley bank lips (keeps sightlines open over top)
    id: 'hedgerow-bank',
    items: [
      { node: 'Bush', dx: 0.0, dz: -2.2, s: 0.82, sJit: 0.14, sink: 0.18 },
      { node: 'Bush', dx: 0.35, dz: 0.0, s: 0.90, sJit: 0.14, sink: 0.18 },
      { node: 'Bush', dx: -0.25, dz: 2.3, s: 0.78, sJit: 0.14, sink: 0.18 },
      { node: 'Rock_A', dx: 0.7, dz: 1.1, s: 0.42, sJit: 0.1, sink: 0.22 },
    ],
  },
  'meadow-rocks': {
    // Natural weathered meadow boulder outcrop
    id: 'meadow-rocks',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.75, sJit: 0.15, sink: 0.28 },
      { node: 'Rock_B', lowNode: 'Rock_A', dx: 2.1, dz: 0.9, s: 0.52, sJit: 0.15, sink: 0.24 },
      { node: 'Bush', dx: -1.4, dz: 1.2, s: 0.78, sJit: 0.15, sink: 0.16 },
    ],
  },
  'cottage-yard': {
    // Cozy dawn valley cottage with fenced garden and oak shade tree
    id: 'cottage-yard',
    items: [
      { node: 'Cottage_Small', dx: 0.0, dz: 0.0, yaw: 0.0, s: 1.05, sJit: 0.0, sink: 0.28, exactYaw: true },
      { node: 'Fence', dx: 3.4, dz: -2.2, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
      { node: 'Fence', dx: 3.4, dz: 0.0, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
      { node: 'Fence', dx: 3.4, dz: 2.2, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
      { node: 'Tree_Oak_B', lod1: 'Tree_Oak_B_LOD1', dx: -4.4, dz: 3.2, s: 1.15, sJit: 0.08, sink: 0.28 },
      { node: 'Bush', dx: 2.8, dz: -3.2, s: 0.85, sJit: 0.1, sink: 0.16 },
      { node: 'Rock_A', dx: -3.2, dz: -2.8, s: 0.50, sJit: 0.1, sink: 0.22 },
      { node: 'Bench', dx: 2.4, dz: 1.5, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.10, highOnly: true, exactYaw: true },
      { node: 'Barrel', dx: -2.5, dz: 1.8, s: 1.0, sJit: 0.05, sink: 0.08, highOnly: true },
    ],
  },
  'shrine-stones': {
    // Subtle ancient standing stones marking tutorial transitions & sanctuaries
    id: 'shrine-stones',
    items: [
      { node: 'Column_Broken', lowNode: 'Rock_A', dx: 0.0, dz: 0.0, s: 0.85, sJit: 0.08, sink: 0.22 },
      { node: 'Rock_A', dx: 1.7, dz: 1.2, s: 0.52, sJit: 0.1, sink: 0.22 },
      { node: 'Rock_A', dx: -1.6, dz: 0.9, s: 0.42, sJit: 0.1, sink: 0.20 },
      { node: 'Bush', dx: 1.2, dz: -1.4, s: 0.72, sJit: 0.12, sink: 0.15 },
    ],
  },
  'path-edge-stones': {
    // Low edging rocks tucked along bank toe to soften path-to-bank transition
    id: 'path-edge-stones',
    items: [
      { node: 'Rock_A', dx: 0.0, dz: -2.4, sx: 0.34, sy: 0.22, sz: 0.38, sJit: 0.08, sink: 0.14 },
      { node: 'Rock_A', dx: 0.15, dz: 0.2, sx: 0.28, sy: 0.19, sz: 0.34, sJit: 0.08, sink: 0.14 },
      { node: 'Rock_A', dx: -0.1, dz: 2.7, sx: 0.32, sy: 0.21, sz: 0.36, sJit: 0.08, sink: 0.14 },
    ],
  },
  'fence-run': {
    // Charming wooden meadow fence flanking start lane or cottage ridge
    id: 'fence-run',
    items: [
      { node: 'Fence', dx: 0.0, dz: -2.1, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
      { node: 'Fence', dx: 0.0, dz: 0.0, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
      { node: 'Fence', dx: 0.0, dz: 2.1, yaw: Math.PI * 0.5, s: 1.0, sJit: 0.0, sink: 0.12, exactYaw: true },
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

  const quality = opts.quality || (target && target.quality) || 'high';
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

    // Rotate local offset by cluster yaw
    const ox = (it.dx || 0) * scaleMul;
    const oz = (it.dz || 0) * scaleMul;
    const px = x + ox * cosY + oz * sinY;
    const pz = z - ox * sinY + oz * cosY;

    // Safety guard: never inside walkable corridor, W walls, or lamp rings
    if (opts.isBlocked && opts.isBlocked(px, pz, it.radius ?? 0.8)) continue;

    const py = sampleHeight(px, pz) - (it.sink ?? 0.14);
    const jitter = it.sJit ? (1 + (rng() - 0.5) * 2 * it.sJit) : 1;
    const s = (it.s ?? 1) * scaleMul * jitter;
    const yaw = it.exactYaw
      ? yawBase + (it.yaw ?? 0)
      : yawBase + (it.yaw ?? 0) + (rng() - 0.5) * 2.4;

    // Use LOD1 trees & consolidated nodes on mobile/low to minimize draw calls & tris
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

    // cast: false ALWAYS for set dressing so it never injects unauthored shade into puzzles
    const ok = emit(useNode, tr, { ...lodOpts, cast: false });
    if (ok) placed.push({ node: useNode, ...tr });
  }

  return placed;
}
