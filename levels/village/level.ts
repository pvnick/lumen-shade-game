// Level 2 "The Hushed Village" — cohesive 4-act 248 m light-escort level on Level 1's shared template.
// Declarative data lives in levels/village/level.json + heights.json; escort & puzzle domain logic in src/mechanics/escort.ts.
import { defineLevel, type LevelOrbitsInput, type LevelPhysicsBlock } from '../../src/levels/define.js';
import type { HeightsFile, LevelFile } from '../../src/levels/schema.js';
import data from './level.json';
import heights from './heights.json';

/** Calm binary sun (60 s period) + gentle Anti-Sun (36 s period) across the 4-act village. */
export const VILLAGE_ORBITS: LevelOrbitsInput = {
  sun: {
    kind: 'binary',
    pattern: 'binary',
    period: 60,
    phase: 0.4,
    azimuthDeg: [66, 20],
    elevationDeg: 62,
    swingDeg: 6,
  },
  antiSun: {
    preset: 'westernGaze',
    period: 36,
    elevationDeg: 22,
    swingDeg: 32,
    unlitLeg: 0.25,
  },
};

/** Shared Level 1 light physics (no movement/jump overrides — preserves Level 1's exact movement feel). */
export const VILLAGE_PHYSICS: LevelPhysicsBlock = {
  light: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40, drainMul: 1.5 },
};

export default defineLevel({
  data: data as unknown as LevelFile,
  heights: heights as HeightsFile,
  orbits: VILLAGE_ORBITS,
  physics: VILLAGE_PHYSICS,
  behaviours: {},
  hooks: {},
});
