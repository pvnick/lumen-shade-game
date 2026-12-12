// Starter level: copy this folder to levels/<your-level>/, rename the id, and edit. See docs/LEVEL_FORMAT.md
// "Add a new level". Not loaded by the game; npm run verify validates it like every other level folder.
import { defineLevel } from '../../src/levels/define.js';
import type { HeightsFile, LevelFile } from '../../src/levels/schema.js';
import data from './level.json';
import heights from './heights.json';

export default defineLevel({
  data: data as unknown as LevelFile,
  heights: heights as HeightsFile,

  orbits: {
    // A sun that swings across the eastern sky, easing at the ends of each leg.
    sun: { kind: 'swing', period: 60, azimuthDeg: 90, elevationDeg: 45, swingDeg: 60, easing: 'smooth' },
    // An Anti-Sun on a tilted ellipse low in the south-west, lit for half of each lap.
    antiSun: {
      kind: 'path',
      period: 40,
      path: { shape: 'ellipse', azimuthDeg: 200, elevationDeg: 15, radiusDeg: [20, 8], tiltDeg: 10 },
      litLegs: [[0.3, 0.8]],
    },
    // Presets also work: sun: { preset: 'binaryAuto', period: 26 },
    //                    antiSun: { preset: 'westernGaze', period: 20, elevationDeg: 20, swingDeg: 34, unlitLeg: 0.25 }
    // Escape hatch: { kind: 'custom', period: 30, fn: 'myOrbit' } with hooks.orbits.myOrbit = (u) => ({ azDeg, elDeg, i })
  },

  // Anything left out inherits PHYSICS_BASE (Level 1's values).
  physics: {
    light: { shade: 10, dapple: 2 },
    movement: { jumpImpulse: 8.6, gravity: { fall: 30.5 } },
    thresholds: { sunAbove: 0.62, dappleAbove: 0.26 },
  },

  behaviours: {},
  hooks: {
    // Flavour only: never set switches or open gates here.
    onTrialSolved: (trialId, ctx) => ctx.sfx?.('open'),
  },
});
