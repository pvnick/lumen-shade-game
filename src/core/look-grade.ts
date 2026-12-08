// Shared colour-grade contribution of the active level "Look" layer (Level 1 dawn presets).
// The level writes it once per frame after its act lighting; the renderer composes it on top of
// the base ColorCurves in syncGrading(). It goes stale (and stops applying) when no level refreshes it.
export interface LookGrade {
  t: number; // performance.now() of the last refresh
  k: number; // 0..1 overall strength (already faded for evil-sun stages)
  midHue: number;
  midDensity: number;
  midSat: number;
  hiHue: number;
  hiDensity: number;
  globalSat: number;
  exposure: number;
}

export const LOOK_GRADE: LookGrade = { t: -1e9, k: 0, midHue: 44, midDensity: 0, midSat: 0, hiHue: 40, hiDensity: 0, globalSat: 0, exposure: 0 };

export function lookGradeLive(now: number): number {
  return now - LOOK_GRADE.t < 600 ? Math.max(0, Math.min(1, LOOK_GRADE.k)) : 0;
}
