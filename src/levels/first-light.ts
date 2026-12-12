// Level 1 "First Light", resolved from its level folder (levels/first-light/level.ts + level.json, heights.json,
// variants.json). The folder is the only source of truth for Level 1 (docs/LEVEL_FORMAT.md). npm run verify validates
// it against src/levels/schema.ts (scripts/validate-levels.mjs), so here the data is only typed and resolved, and Zod
// stays out of the game bundle.
import L1_SPEC from '../../levels/first-light/level.js';
import { resolveLevel } from './define.js';

export { L1_SPEC };
/** Level 1 resolved: engine rules, drainMul, suns (from orbits), physics (registered by level id), heights. */
export const L1 = resolveLevel(L1_SPEC);
export const L1_LEVEL = L1_SPEC.data;
export const L1_VARIANTS = L1_SPEC.variants;

/**
 * Exact terrain heights in metres, row-major (z rows of nX). Stored as integer millimetres; n / 1000 is the
 * correctly rounded double for each value, so these equal the old L1.json decimals bit for bit.
 */
export const L1_HEIGHTS: number[] = L1.heights;

/** The spec the art layer (buildWorld / terrainFromSpec) reads: shared layout plus the verbatim dressing-plan inputs. */
export const L1_ART_SPEC = (() => {
  const L = L1_LEVEL;
  const t = L.terrain;
  return {
    id: L.id,
    origin: L.origin,
    terrain: { origin: t.origin, size: t.size, res: t.res, nX: t.nX, nZ: t.nZ, heights: L1_HEIGHTS, surface: t.surface },
    bounds: L.bounds,
    startLamp: L.startLamp,
    ...L.dressing,
  };
})();
