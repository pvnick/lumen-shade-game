// Named behaviours that level files reference by id. A level.json names the behaviour and its parameters;
// the code that turns them into engine data lives here (or, for interactables with art, in the level module).

/** "westernGaze" params, as written in level.json suns.evil.motion */
export interface WesternGazeParams {
  behaviour: 'westernGaze';
  period: number;
  elevationDeg: number;
  swingDeg: number;
  /** fraction of each leg at the start where the counter-sun gives no light (intensity 0) */
  unlitLeg: number;
}

/**
 * L1 Western Gaze (LD ORBIT-L1.md, design/levels de6e298): the counter-sun's pendulum, elevationDeg above the
 * western horizon, azimuth 180 +/- swingDeg on a period-second ping-pong; intensity 0 for the first unlitLeg of
 * each leg. Produces the engine's 'keys' motion (same numbers, bit for bit, as the old inline L1_EVIL_MOTION).
 */
export function westernGaze(o: WesternGazeParams) {
  const el = (o.elevationDeg * Math.PI) / 180;
  const A = (o.swingDeg * Math.PI) / 180;
  const uo = o.unlitLeg;
  const dir = (a: number): [number, number, number] => [-Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)];
  return {
    type: 'keys',
    period: o.period,
    unit: 'f',
    mode: 'pingpong',
    keys: [
      { at: 0, p: dir(-A), i: 0 },
      { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 },
      { at: uo, p: dir(-A + 2 * A * uo), i: 1 },
      { at: 1, p: dir(A), i: 1 },
    ],
  };
}
