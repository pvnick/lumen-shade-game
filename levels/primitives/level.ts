// Primitive Sandbox — 15 Light & Darkness Puzzle Primitives on Level 1's shared template.
import { defineLevel, type LevelOrbitsInput, type LevelPhysicsBlock } from '../../src/levels/define.js';
import type { HeightsFile, LevelFile } from '../../src/levels/schema.js';
import data from './level.json';
import heights from './heights.json';

/** Calm binary sun + Anti-Sun orbit (60 s period) so both Sun and Eclipse primitives have wide test windows. */
export const PRIMITIVES_ORBITS: LevelOrbitsInput = {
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
    period: 30,
    elevationDeg: 22,
    swingDeg: 32,
    unlitLeg: 0.25,
  },
};

/** Shared Level 1 light physics (no movement/jump overrides). */
export const PRIMITIVES_PHYSICS: LevelPhysicsBlock = {
  light: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40, drainMul: 1.5 },
};

export default defineLevel({
  data: data as unknown as LevelFile,
  heights: heights as HeightsFile,
  orbits: PRIMITIVES_ORBITS,
  physics: PRIMITIVES_PHYSICS,
  behaviours: {},
  hooks: {},
});
