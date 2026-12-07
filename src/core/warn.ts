// Lumen v7: time-based low-light warning helper.
// Warns when time-to-dark (meter / totalDrainPerSec) <= 4 s, or immediately on entering an umbral wall.

export interface LowLightWarnParams {
  meter: number;
  drainPerSec: number;
  enteredWall?: boolean;
  latched?: boolean;
}

export function lowLightWarnDue({
  meter,
  drainPerSec,
  enteredWall = false,
  latched = false,
}: LowLightWarnParams): boolean {
  if (latched || !(meter > 0)) return false;
  if (enteredWall) return true;
  if (!(drainPerSec > 0)) return false;
  return meter / drainPerSec <= 4;
}
