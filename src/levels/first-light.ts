// Level 1 "First Light" data, loaded from its level folder (levels/first-light/). The folder is the only
// source of truth for Level 1 data; the design repo's L1.json is no longer authoritative (docs/LEVEL_FORMAT.md).
// npm run verify validates the folder against src/levels/schema.ts (scripts/validate-levels.mjs), so here the
// JSON is only typed, not re-checked, and Zod stays out of the game bundle.
import levelJson from '../../levels/first-light/level.json';
import heightsJson from '../../levels/first-light/heights.json';
import variantsJson from '../../levels/first-light/variants.json';
import type { HeightsFile, LevelFile, VariantsFile } from './schema.js';

export const L1_LEVEL = levelJson as unknown as LevelFile;
export const L1_VARIANTS = variantsJson as unknown as VariantsFile;

/**
 * Exact terrain heights in metres, row-major (z rows of nX). Stored as integer millimetres; n / 1000 is the
 * correctly rounded double for each value, so these equal the old L1.json decimals bit for bit.
 */
export const L1_HEIGHTS: number[] = (heightsJson as HeightsFile).rows.flat().map((n) => n / 1000);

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
