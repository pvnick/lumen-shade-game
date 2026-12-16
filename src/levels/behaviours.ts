// Named behaviours that level files reference by id. Orbit behaviours are presets of the declarative orbit data
// (src/levels/orbits-data.ts expandOrbit); interactable behaviours with art (sluiceBell) are registered by the level's
// level.ts behaviours object.
import { compileOrbit } from './orbits-data.js';

/** "westernGaze" preset params (level.ts orbits.antiSun) */
export interface WesternGazeParams {
  period: number;
  elevationDeg: number;
  swingDeg: number;
  /** fraction of each leg at the start where the counter-sun gives no light (intensity 0) */
  unlitLeg: number;
}

/**
 * L1 Western Gaze (LD ORBIT-L1.md, design/levels de6e298): the counter-sun's pendulum, elevationDeg above the
 * western horizon, azimuth 180 +/- swingDeg on a period-second ping-pong; intensity 0 for the first unlitLeg of
 * each leg. Now a preset: expands to a swing orbit, compiled to the same engine 'keys' motion bit for bit.
 */
export function westernGaze(o: WesternGazeParams) {
  return compileOrbit({ preset: 'westernGaze', ...o }).motion!;
}
