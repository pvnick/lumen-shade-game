// Lumen v7: time-based low-light warning helper (used on v7 levels; easy to merge with legacy).
// Warns when time-to-dark (meter / totalDrainPerSec) <= 4 s, or immediately on entering an umbral wall.

export function lowLightWarnDue({ meter, drainPerSec, enteredWall = false, latched = false }) {
  if (latched || !(meter > 0)) return false;
  if (enteredWall) return true;
  if (!(drainPerSec > 0)) return false;
  return (meter / drainPerSec) <= 4;
}
