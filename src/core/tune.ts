// Live game-feel tunables. Every default is the shipped value, so release builds (where the
// Feel Tuner UI is compiled out) behave exactly like an untouched preview. The preview-only Feel Tuner
// (src/ui/feel-tuner.ts) mutates TUNE in place; gameplay code reads it every frame (zero reload).
// The offline solver (src/core/solver.ts) keeps its own fixed constants and is NOT affected.

export interface TuneValues {
  // Foto movement
  walkSpeed: number; // m/s (sprint scales with it: 9.0 / 5.8)
  accel: number; // ground acceleration rate (1/s)
  decel: number; // ground braking rate (1/s)
  jumpImpulse: number; // m/s first-jump launch (double jump scales with it: 7.8 / 8.6)
  gravityMul: number; // multiplier on the asymmetric jump/fall gravity
  coyoteMs: number;
  jumpBufferMs: number;
  airControl: number; // air steering rate with input (1/s)
  airDrag: number; // air velocity settle rate without input (1/s)
  // Sun & shade
  sunCycleSpeed: number; // multiplier on the sun/orbit clock
  movingShadeSpeed: number; // multiplier on creeping object-shade (tendril) growth speed
  shadeDrainMul: number; // multiplier on every luminescence drain source
  evilStage1Mul: number; // Anti-Sun drain multiplier, stage 1 (quiet rise, z 84..135)
  evilStage2Mul: number; // stage 2 (creeping dark, z 135..206)
  evilStage3Mul: number; // stage 3 (gaze opens, z >= 206)
  lampSafeRadiusMul: number; // multiplier on Golden Lamp sanctuary radius
  // Atmosphere & audio
  dawnTintWarmth: number; // 0..1 hue shift of the extra dawn grade (0 = rose, 1 = amber)
  dawnTintIntensity: number; // 0 = off (baseline) .. 1 = strong warm midtone grade
  shadeMuffleHz: number; // low-pass cutoff when Foto is fully in shade
  masterVolume: number;
  musicVolume: number;
  ambienceVolume: number;
  sfxVolume: number;
  // Level 1 atmosphere (visual only; never read by the shade/luminescence simulation)
  atmoPreset: number; // 0 Canon Dawn · 1 Soft Peach Dawn · 2 Misty Lavender · 3 Golden Dew (default since Paul's pick, 2026-12-08)
  fogDepth: number; // 0 = flat baseline fog .. 2 = deep layered aerial haze
  skyDepth: number; // 0 = baseline sky gradient .. 2 = deep zenith / bright horizon band
  dawnMotes: number; // extra drifting dawn motes (0 = baseline ambient only)
  shadeDrama: number; // 0 = baseline .. 2 = cool deep dual-sun shade vs warm key light
  evilStageRead: number; // strength of the evil-sun stage 1-3 cues (badge + violet edge)
  lampGlow: number; // lamp halo breathing
  crystalShimmer: number; // receptor crystal / gate orb shimmer
  sightlines: number; // fog-piercing landmark light pillars over the gates and First Bloom
  // Feel (visual only; overnight polish Slice 2)
  squashStretch: number; // jump stretch + landing squash amount
  landPuff: number; // landing dust puff amount
  camSmooth: number; // camera follow rate (1/s); higher = tighter
  camLookAhead: number; // camera leads Foto's movement (0 = off)
  feedbackFx: number; // micro-feedback: lamp/crystal/solve sparkles, safe vs draining shade pops
  tensionFx: number; // evil-sun tension: camera tremor + halo flicker in stages 2-3 while the Anti-Sun dominates
}

export const TUNE_DEFAULTS: Readonly<TuneValues> = Object.freeze({
  walkSpeed: 5.8,
  accel: 18,
  decel: 24,
  jumpImpulse: 8.6,
  gravityMul: 1,
  coyoteMs: 140,
  jumpBufferMs: 140,
  airControl: 10.5,
  airDrag: 3.5,
  sunCycleSpeed: 1,
  movingShadeSpeed: 1,
  shadeDrainMul: 1,
  evilStage1Mul: 1,
  evilStage2Mul: 1,
  evilStage3Mul: 1,
  lampSafeRadiusMul: 1,
  dawnTintWarmth: 0.5,
  dawnTintIntensity: 0,
  shadeMuffleHz: 650,
  masterVolume: 1,
  musicVolume: 1,
  ambienceVolume: 1,
  sfxVolume: 1,
  atmoPreset: 3, // Golden Dew: Paul's pick as the default Level 1 dawn look (Canon Dawn stays selectable)
  fogDepth: 1,
  skyDepth: 1,
  dawnMotes: 1,
  shadeDrama: 1,
  evilStageRead: 1,
  lampGlow: 1,
  crystalShimmer: 1,
  sightlines: 1,
  squashStretch: 1,
  landPuff: 1,
  camSmooth: 10,
  camLookAhead: 1,
  feedbackFx: 1,
  tensionFx: 1,
});

export const TUNE: TuneValues = { ...TUNE_DEFAULTS };

/** Level 1 evil-sun stage boundaries (local z), matching L1_ACT_TRIGGERS b3/b4/b5. */
export const EVIL_STAGE_Z = Object.freeze([84, 135, 206]);

/** 0 before the Anti-Sun is introduced, then 1 | 2 | 3. */
export function evilStageAt(localZ: number): number {
  if (localZ >= EVIL_STAGE_Z[2]) return 3;
  if (localZ >= EVIL_STAGE_Z[1]) return 2;
  if (localZ >= EVIL_STAGE_Z[0]) return 1;
  return 0;
}

export function evilStageMul(localZ: number): number {
  const s = evilStageAt(localZ);
  return s === 3 ? TUNE.evilStage3Mul : s === 2 ? TUNE.evilStage2Mul : s === 1 ? TUNE.evilStage1Mul : 1;
}

/** Only the tunables that differ from the repo baseline. */
export function tuneDiff(): Partial<TuneValues> {
  const out: Partial<TuneValues> = {};
  for (const k of Object.keys(TUNE_DEFAULTS) as (keyof TuneValues)[]) {
    if (Math.abs(TUNE[k] - TUNE_DEFAULTS[k]) > 1e-9) out[k] = TUNE[k];
  }
  return out;
}

export function resetTune(): void {
  Object.assign(TUNE, TUNE_DEFAULTS);
}

type TuneListener = (t: TuneValues) => void;
const listeners: TuneListener[] = [];
export function onTuneChange(f: TuneListener): void {
  listeners.push(f);
}
export function notifyTune(): void {
  for (const f of listeners) f(TUNE);
}
