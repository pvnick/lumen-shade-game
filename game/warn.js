// src/core/warn.ts
function lowLightWarnDue({
  meter,
  drainPerSec,
  enteredWall = false,
  latched = false
}) {
  if (latched || !(meter > 0)) return false;
  if (enteredWall) return true;
  if (!(drainPerSec > 0)) return false;
  return meter / drainPerSec <= 4;
}
export {
  lowLightWarnDue
};
