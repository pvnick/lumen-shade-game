// Shared rule for sun-charged acts (one place for the solver and the game).
// A sun-charged act (a navigation anchor act with needsSun, or a trial's sun seal) only progresses while its spot is
// sunlit: sun exposure above SUN_ACT.exposureAbove, sampled SUN_ACT.probeUp metres above the ground. The charge is
// continuous: any unlit moment resets it to zero. The solver steps the same rule in SUN_ACT.solverStep slices.

export const SUN_ACT = {
  /** sun exposure (0..1) a sun-charged spot needs */
  exposureAbove: 0.35,
  /** Anti-Sun shade (0..1) an eclipse-charged spot needs (matches puzzles.ts antiShade > 0.30) */
  eclipseAbove: 0.30,
  /** sample height above the ground (m) */
  probeUp: 1.0,
  /** solver time slice (s) */
  solverStep: 0.6,
} as const;

/** true while a sun-charged spot counts as sunlit */
export function sunActLit(exposure: number): boolean {
  return exposure > SUN_ACT.exposureAbove;
}

/** true while an eclipse-charged spot counts as Anti-Sun active */
export function eclipseActLit(antiShade: number): boolean {
  return antiShade > SUN_ACT.eclipseAbove;
}

/** advance a continuous sun charge (seconds of unbroken sun); an unlit moment resets it */
export function sunCharge(charge: number, dt: number, exposure: number): number {
  return sunActLit(exposure) ? charge + Math.max(0, dt) : 0;
}
