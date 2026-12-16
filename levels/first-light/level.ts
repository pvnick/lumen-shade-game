// Level 1 "First Light". The folder is the level: level.json (layout, trials, navigation, gates), heights.json,
// variants.json, and this file (orbits, physics, named behaviours, flavour hooks). Format: docs/LEVEL_FORMAT.md.
import { defineLevel } from '../../src/levels/define.js';
import type { HeightsFile, LevelFile, VariantsFile } from '../../src/levels/schema.js';
import { buildSluiceBell } from '../../src/worlds/L1/l1-bell.js';
import data from './level.json';
import heights from './heights.json';
import variants from './variants.json';

export default defineLevel({
  data: data as unknown as LevelFile,
  heights: heights as HeightsFile,
  // preview-only: compiled out of release builds (check-assets fails if a variant id reaches the release bundle)
  variants: __LUMEN_PREVIEW__ ? (variants as unknown as VariantsFile) : undefined,

  // Where the two suns move. The Sun and Anti-Sun dance as a binary pair whose pattern escalates down the valley
  // (binary -> figure-8 -> eclipse); the Anti-Sun's own pendulum low over the western horizon is westernGaze.
  orbits: {
    sun: { preset: 'binaryAuto', period: 26 },
    antiSun: { preset: 'westernGaze', period: 20, elevationDeg: 20, swingDeg: 34, unlitLeg: 0.25 },
  },

  // Level 1's light rules; movement, thresholds and Anti-Sun burn inherit PHYSICS_BASE (src/levels/physics.ts).
  physics: {
    light: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40, drainMul: 1.5 },
  },

  // Named behaviours level.json refers to by id (interactables[].behaviour).
  behaviours: { sluiceBell: buildSluiceBell },

  // Flavour only. Level 1 has none yet; gate-open chimes and bell swings stay in the trial / bell behaviours.
  hooks: {},
});
