// Level 1 "First Light" — Three-Act Evil Sun Atmospheric Timeline (wired to ART-L1.md & L1.json).
//
// Beats & Triggers (exact match to L1.json def.events + L1-NARRATIVE.md + ART-L1.md):
//   b1_dawn            (f = 0.08, Dawn Shrine):         warm dawn meadow, Counter-Sun faint (visual only, no drain)
//   b2_first_shade     (z >= 68, cairnEave):            soft cool ordinary shade; Stile Lamp visible ahead
//   b3_quiet_rise      (f >= 0.24 OR z >= 84, Stile):   quiet unannounced rise, counterSunMode='smudge',
//                                                       sky cools to bruised rose-slate (0xd6b0c4 / fog 0xaab0be)
//   b4_creeping_dark   (z >= 135, Spinegate Lamp):      sky deepens violet-slate (0xc298b8), shadows creep
//   b5_gaze_opens      (z >= 206, Crestwatch Lamp):     counterSunMode='full' low-west (el 20 deg), skyHor 0xb682b0,
//                                                       red-violet burn tint on grass via v7fx.evilTint
//   b6_relight_resolve (First Bloom reached / z >= 250): golden pulse wave, umbral veils recede, fog clears ~30%,
//                                                       sky warms halfway (0xf0cfa8), disc parks low-west (el 20 deg), faint and non-draining.
//
// Greyscale contract (Mobile & Low, every beat/act):
//   Sunlit ground ~180 · Ordinary shade 50-60 · Umbral W walls very dark (~3-10) · Evil-tint ground distinct red-violet.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

export const L1_ACT_TRIGGERS = Object.freeze({
  // Exact local-Z and day-fraction triggers from L1.json def.events
  b1DawnF: 0.08,
  b2FirstShadeZ: 68,
  b3QuietRiseF: 0.24,
  b3QuietRiseZ: 84,
  b4CreepingDarkZ: 135,
  b5GazeOpensZ: 206,
  b6RelightResolveZ: 250,
  firstBloomZ: 254,
});

// Keyframed atmospheric states per narrative beat (calibrated to work WITH main.js updateSky + v7fx.liftShade)
export const L1_ACTS_SPEC = Object.freeze({
  b1_dawn: {
    id: 'b1_dawn',
    act: 1,
    name: 'Act 1 · Dawn Meadow',
    skyTop: 0x4c88c4,
    skyHor: 0xffe0c0,      // exact L1.json b1_dawn skyHor
    skyMix: 0.54,
    fogColor: 0xc6dfd2,
    fogNear: 125,          // clear valley depth (no High wide-shot washout, zero haze on near walls)
    fogFar: 420,
    hemiColor: 0x8eaad6,
    hemiGround: 0x4a4252,
    hemiMul: 0.84,         // Low: ~55; Mobile compensated -> ~54
    sunColor: 0xffe8c2,
    sunMul: 1.24,          // keeps low-angle dawn sunlit meadow/path ~175-184
    skylineTint: 0x9cb8a6,
    skylineMix: 0.0,
    counterSunMode: 'faint',
    counterSunAzDeg: 176,  // West = 180 deg (-X)
    counterSunElDeg: 10,
    gradeTint: 0xffffff,
    gradeStrength: 0.0,
    umbralDim: 1.0,
  },
  b3_quiet_rise: {
    id: 'b3_quiet_rise',
    act: 2,
    name: 'Act 2 · Quiet Rise',
    skyTop: 0x4d4e7c,
    skyHor: 0xd6b0c4,      // exact L1.json b3_quiet_rise skyHor (bruised rose-slate)
    skyMix: 0.62,
    fogColor: 0xaab0be,    // exact L1.json b3_quiet_rise fog
    fogNear: 110,
    fogFar: 380,
    hemiColor: 0x8d8ab8,
    hemiGround: 0x463a50,
    hemiMul: 0.96,         // Low: ~53; Mobile compensated -> ~55
    sunColor: 0xffd8be,
    sunMul: 1.21,
    skylineTint: 0x9a7e98,
    skylineMix: 0.34,
    counterSunMode: 'smudge',
    counterSunAzDeg: 178,  // low west peeking over West Escarpment
    counterSunElDeg: 15,
    gradeTint: 0xe2b8cc,
    gradeStrength: 0.10,
    umbralDim: 1.0,
  },
  b4_creeping_dark: {
    id: 'b4_creeping_dark',
    act: 2,
    name: 'Act 2 · Creeping Dark',
    skyTop: 0x433f70,
    skyHor: 0xc298b8,      // exact L1.json b4_creeping_dark skyHor
    skyMix: 0.65,
    fogColor: 0xa69eb4,
    fogNear: 105,
    fogFar: 365,
    hemiColor: 0x8a82b6,
    hemiGround: 0x44344e,
    hemiMul: 1.00,
    sunColor: 0xffd2b2,
    sunMul: 1.12,
    skylineTint: 0x906e90,
    skylineMix: 0.46,
    counterSunMode: 'smudge',
    counterSunAzDeg: 180,
    counterSunElDeg: 18,
    gradeTint: 0xdcaac4,
    gradeStrength: 0.15,
    umbralDim: 1.0,
  },
  b5_gaze_opens: {
    id: 'b5_gaze_opens',
    act: 3,
    name: 'Act 3 · Gaze Opens',
    skyTop: 0x3b3564,
    skyHor: 0xb682b0,      // exact L1.json b5_gaze_opens skyHor
    skyMix: 0.68,
    fogColor: 0xa48ea8,
    fogNear: 98,
    fogFar: 350,
    hemiColor: 0x887db4,
    hemiGround: 0x42304c,
    hemiMul: 1.17,         // preserves ordinary shade 51-57 in Act 3 on both Low & Mobile
    sunColor: 0xffcfa8,
    sunMul: 1.15,          // preserves sunlit ground ~176-186
    skylineTint: 0x885c84,
    skylineMix: 0.56,
    counterSunMode: 'full',
    counterSunAzDeg: 180,  // West horizon matching L1.json EVIL_MOTION el = 20 deg
    counterSunElDeg: 20,
    gradeTint: 0xd89ebc,
    gradeStrength: 0.22,
    umbralDim: 1.0,
  },
  b6_relight_resolve: {
    id: 'b6_relight_resolve',
    act: 3,
    name: 'Act 3 · Relight Resolve',
    skyTop: 0x4c5488,
    skyHor: 0xf0cfa8,      // exact L1.json b6_relight_resolve skyHor (warms halfway)
    skyMix: 0.58,
    fogColor: 0xc8b8be,
    fogNear: 135,          // fog clears ~30% (98->135 near, 350->460 far)
    fogFar: 460,
    hemiColor: 0x9698c4,
    hemiGround: 0x4c4054,
    hemiMul: 0.92,
    sunColor: 0xffe2ba,
    sunMul: 1.13,
    skylineTint: 0xa68a9c,
    skylineMix: 0.26,
    counterSunMode: 'full',
    counterSunAzDeg: 180,  // Counter-Sun stays parked silently on the low west horizon
    counterSunElDeg: 20,
    gradeTint: 0xf0d2cc,
    gradeStrength: 0.06,
    umbralDim: 0.45,       // umbral veils recede / dim
  },
});

// Aliases for legacy callers expecting act1/act2/act3/act3Relieved
export const L1_ACTS_ALIAS = Object.freeze({
  act1: L1_ACTS_SPEC.b1_dawn,
  act2: L1_ACTS_SPEC.b3_quiet_rise,
  act3: L1_ACTS_SPEC.b5_gaze_opens,
  act3Relieved: L1_ACTS_SPEC.b6_relight_resolve,
});

function lerpHex(THREE, a, b, t, out) {
  const c = out || new THREE.Color();
  const c2 = new THREE.Color(b);
  return c.set(a).lerp(c2, clamp(t, 0, 1));
}

// Compute smooth 0..1 narrative progress & relight resolve pushback from player local Z, dayFrac f, and goal state.
// progress mapping:
//   0.00 = b1_dawn (Act 1)
//   0.35 = b3_quiet_rise (Act 2 smudge, triggered by f >= 0.24 OR z >= 84)
//   0.65 = b4_creeping_dark (Act 2 Spinegate z >= 135)
//   1.00 = b5_gaze_opens (Act 3 full, z >= 206)
//   pushback 0..1 = b6_relight_resolve (First Bloom reached / z >= 250)
export function computeL1Progress(playerPos, opts = {}) {
  // Deterministic capture/test override: window.__l1ActOverride = { progress, pushback, beat? }
  if (typeof window !== 'undefined' && window.__l1ActOverride != null) {
    const ov = window.__l1ActOverride;
    let progress = 0, pushback = 0;
    if (typeof ov === 'string') {
      if (ov === 'b1_dawn' || ov === 'act1') progress = 0.0;
      else if (ov === 'b3_quiet_rise' || ov === 'act2') progress = 0.38;
      else if (ov === 'b4_creeping_dark') progress = 0.68;
      else if (ov === 'b5_gaze_opens' || ov === 'act3') progress = 1.0;
      else if (ov === 'b6_relight_resolve' || ov === 'resolve') { progress = 1.0; pushback = 1.0; }
    } else if (typeof ov === 'number') {
      progress = clamp(ov, 0, 1);
    } else {
      progress = clamp(ov.progress ?? 0, 0, 1);
      pushback = clamp(ov.pushback ?? 0, 0, 1);
    }
    const act = progress < 0.25 ? 1 : progress < 0.85 ? 2 : 3;
    return { progress, act, pushback };
  }

  const trig = { ...L1_ACT_TRIGGERS, ...(opts.triggers || {}) };
  const oz = opts.oz ?? 0;
  const lz = (playerPos ? playerPos.z : oz) - oz;
  const dayF = opts.dayFrac ?? 0.08;

  // b3_quiet_rise triggers quietly on EITHER f >= 0.24 OR z >= 84 (Stile Lamp)
  const riseByZ = smoothstep(trig.b3QuietRiseZ - 8, trig.b3QuietRiseZ + 2, lz);
  const riseByF = smoothstep(trig.b3QuietRiseF - 0.025, trig.b3QuietRiseF + 0.005, dayF);
  const pRise = Math.max(riseByZ, riseByF) * 0.38;

  const pCreep = smoothstep(trig.b4CreepingDarkZ - 10, trig.b4CreepingDarkZ + 4, lz) * 0.30;
  const pGaze = smoothstep(trig.b5GazeOpensZ - 10, trig.b5GazeOpensZ + 2, lz) * 0.32;
  const progress = clamp(pRise + pCreep + pGaze, 0, 1);

  let pushback = 0;
  if (opts.goalReached || opts.lastLampLit) {
    pushback = 1.0;
  } else if (lz >= trig.b6RelightResolveZ) {
    pushback = smoothstep(trig.b6RelightResolveZ, trig.firstBloomZ, lz);
  }

  const act = progress < 0.25 ? 1 : progress < 0.85 ? 2 : 3;
  return { progress, act, pushback };
}

// Evaluate blended act lighting/atmosphere state at progress in [0, 1] and pushback in [0, 1]
export function evalL1Acts(THREE, progress = 0, pushback = 0) {
  const p = clamp(progress, 0, 1);
  const pb = clamp(pushback, 0, 1);

  let a, b, u, beatId;
  if (p <= 0.38) {
    a = L1_ACTS_SPEC.b1_dawn;
    b = L1_ACTS_SPEC.b3_quiet_rise;
    u = p / 0.38;
    beatId = p < 0.18 ? 'b1_dawn' : 'b3_quiet_rise';
  } else if (p <= 0.68) {
    a = L1_ACTS_SPEC.b3_quiet_rise;
    b = L1_ACTS_SPEC.b4_creeping_dark;
    u = (p - 0.38) / 0.30;
    beatId = u < 0.45 ? 'b3_quiet_rise' : 'b4_creeping_dark';
  } else {
    a = L1_ACTS_SPEC.b4_creeping_dark;
    b = L1_ACTS_SPEC.b5_gaze_opens;
    u = (p - 0.68) / 0.32;
    beatId = u < 0.55 ? 'b4_creeping_dark' : 'b5_gaze_opens';
  }

  const blend = k => lerp(a[k], b[k], u);
  const skyTop = lerpHex(THREE, a.skyTop, b.skyTop, u);
  const skyHor = lerpHex(THREE, a.skyHor, b.skyHor, u);
  const fogColor = lerpHex(THREE, a.fogColor, b.fogColor, u);
  const hemiColor = lerpHex(THREE, a.hemiColor, b.hemiColor, u);
  const hemiGround = lerpHex(THREE, a.hemiGround, b.hemiGround, u);
  const sunColor = lerpHex(THREE, a.sunColor, b.sunColor, u);
  const skylineTint = lerpHex(THREE, a.skylineTint, b.skylineTint, u);
  const gradeTint = lerpHex(THREE, a.gradeTint, b.gradeTint, u);

  // ORBIT-L1.md ladder: faint (Act 1, visual only) -> smudge (Act 2) -> full (Act 3)
  const counterSunMode = p < 0.20 ? 'faint' : p < 0.85 ? 'smudge' : 'full';

  const state = {
    beatId: pb > 0.45 ? 'b6_relight_resolve' : beatId,
    progress: p,
    pushback: pb,
    act: p < 0.25 ? 1 : p < 0.85 ? 2 : 3,
    skyTop,
    skyHor,
    skyMix: blend('skyMix'),
    fogColor,
    fogNear: blend('fogNear'),
    fogFar: blend('fogFar'),
    hemiColor,
    hemiGround,
    hemiMul: blend('hemiMul'),
    sunColor,
    sunMul: blend('sunMul'),
    skylineTint,
    skylineMix: blend('skylineMix'),
    counterSunMode,
    counterSunAzDeg: blend('counterSunAzDeg'),
    counterSunElDeg: blend('counterSunElDeg'),
    gradeTint,
    gradeStrength: blend('gradeStrength'),
    umbralDim: blend('umbralDim'),
  };

  // Blend in b6_relight_resolve when First Bloom is kindled (sky warms halfway, fog clears ~30%, disc parked low-west)
  if (pb > 0.001 && p > 0.65) {
    const r = L1_ACTS_SPEC.b6_relight_resolve;
    const k = pb * smoothstep(0.65, 0.90, p);
    state.skyTop.lerp(new THREE.Color(r.skyTop), k);
    state.skyHor.lerp(new THREE.Color(r.skyHor), k);
    state.fogColor.lerp(new THREE.Color(r.fogColor), k);
    state.hemiColor.lerp(new THREE.Color(r.hemiColor), k);
    state.hemiGround.lerp(new THREE.Color(r.hemiGround), k);
    state.sunColor.lerp(new THREE.Color(r.sunColor), k);
    state.skylineTint.lerp(new THREE.Color(r.skylineTint), k);
    state.gradeTint.lerp(new THREE.Color(r.gradeTint), k);
    state.skyMix = lerp(state.skyMix, r.skyMix, k);
    state.fogNear = lerp(state.fogNear, r.fogNear, k);
    state.fogFar = lerp(state.fogFar, r.fogFar, k);
    state.hemiMul = lerp(state.hemiMul, r.hemiMul, k);
    state.sunMul = lerp(state.sunMul, r.sunMul, k);
    state.skylineMix = lerp(state.skylineMix, r.skylineMix, k);
    state.counterSunAzDeg = lerp(state.counterSunAzDeg, r.counterSunAzDeg, k);
    state.counterSunElDeg = lerp(state.counterSunElDeg, r.counterSunElDeg, k);
    state.gradeStrength = lerp(state.gradeStrength, r.gradeStrength, k);
    state.umbralDim = lerp(state.umbralDim, r.umbralDim, k);
    state.counterSunMode = 'faint'; // parks low-west, faint and non-draining
  }

  return state;
}

// Compute unit Vector3 direction for the Counter-Sun from azimuth (0=+X east, 180=-X west) & elevation degrees
export function counterSunDir(THREE, azDeg, elDeg, out) {
  const az = azDeg * Math.PI / 180;
  const el = elDeg * Math.PI / 180;
  const ce = Math.cos(el);
  const v = out || new THREE.Vector3();
  return v.set(Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce).normalize();
}

// Grey-green shade fill (linear RGB), warm enough that shadowed grass lands on the fingers' / oak-shadow olive (about 0.8 : 1 : 0.6
// in R : G : B), with a lift (x1.7) so every cast shadow is the LIGHTER L1 shade (Mobile hedge shadow ~(60,85,48), was (23,27,37)).
const L1_SHADE_SKY_RGB = [0.84, 0.80, 0.70], L1_SHADE_GROUND_RGB = [0.36, 0.35, 0.29], L1_SHADE_LIFT = 1.7, L1_SHADE_SUN = 0.8, L1_SHADE_SUN_LOW = 0.7;   // sun x0.8 pays back the fill lift so SUNLIT ground stays where it was (hedge-corridor grass 149 -> 152)
let L1_SHADE_SKY = null, L1_SHADE_GROUND = null;

// Apply evaluated act state cleanly onto the live game scene/lights/skyline/counterSun
export function applyL1Acts(THREE, ctx, actState) {
  if (!actState) return;
  L1_SHADE_SKY ||= new THREE.Color(); L1_SHADE_GROUND ||= new THREE.Color();
  const blend = clamp(actState.progress * 1.15, 0, 1);

  if (ctx.theme) {
    ctx.theme.skyTop.copy(actState.skyTop);
    ctx.theme.skyHor.copy(actState.skyHor);
    ctx.theme.skyMix = actState.skyMix;
    ctx.theme.fog.copy(actState.fogColor);
    ctx.theme.fogNear = actState.fogNear;
    ctx.theme.fogFar = actState.fogFar;
  }
  if (ctx.skyU) {
    ctx.skyU.uTop.value.lerp(actState.skyTop, 0.38 + 0.34 * blend);
    ctx.skyU.uHor.value.lerp(actState.skyHor, 0.38 + 0.34 * blend);
  }
  if (ctx.fog) {
    ctx.fog.color.lerp(actState.fogColor, 0.48);
    ctx.fog.near = actState.fogNear;
    ctx.fog.far = actState.fogFar;
  }

  // Lights (preserve exact Mobile/Low greyscale ladder: sun ~180, shade 50-60).
  // Mobile & High run GradeShader post-processing which lifts mid-shadows by ~+10 greyscale;
  // gently compensate hemiMul so ordinary shade lands in 50-60 on BOTH Low and Mobile/High.
  const hasGrade = ctx.quality !== 'low';
  const gradeHemiComp = hasGrade ? 0.74 : 1.0;
  const gradeSunComp = hasGrade ? 1.03 : 1.0;
  if (ctx.hemi) {
    ctx.hemi.color.lerp(actState.hemiColor, 0.45 * blend);
    ctx.hemi.groundColor.lerp(actState.hemiGround, 0.45 * blend);
    // shade-recolour (Paul, Dec 3: "keep the lighter shade in the first level"): every real cast shadow (hedges, walls, clouds,
    // lee, trunks) is lit only by this fill, so tint the fill grey-green (same luma as the old lilac-blue) instead of violet.
    ctx.hemi.color.lerp(L1_SHADE_SKY.set(...L1_SHADE_SKY_RGB), 0.86);
    ctx.hemi.groundColor.lerp(L1_SHADE_GROUND.set(...L1_SHADE_GROUND_RGB), 0.86);
    ctx.hemi.intensity *= actState.hemiMul * gradeHemiComp * L1_SHADE_LIFT;
  }
  if (ctx.sun) {
    ctx.sun.color.lerp(actState.sunColor, 0.42 * blend);
    ctx.sun.intensity *= actState.sunMul * gradeSunComp * (hasGrade ? L1_SHADE_SUN : L1_SHADE_SUN_LOW);
  }

  // Skyline ring tint + fog sync
  if (ctx.skyline) {
    if (ctx.fog) ctx.skyline.setFogColor(ctx.fog.color);
    ctx.skyline.setTint(actState.skylineTint, actState.skylineMix);
  }

  // v7.2: with an inverse bad sun (suns.evil.look.kind 'inverse') the sky shader draws it at its live direction, so the
  // fixed Counter-Sun prop is retired here (main.js applies the room/event visibility ladder).
  if (ctx.antiSun && ctx.antiSun.enabled) {
    if (ctx.counterSun) ctx.counterSun.object.visible = false;
  } else if (ctx.counterSun && ctx.camera && ctx.sunDir) {
    // Reuse v7fx Counter-Sun (never invents a new sun system)
    const csDir = counterSunDir(THREE, actState.counterSunAzDeg, actState.counterSunElDeg, ctx._csDir);
    ctx.counterSun.clearRoom();
    ctx.counterSun.update(ctx.camera, ctx.sunDir, {
      mode: actState.counterSunMode,
      dir: csDir,
      eclipse: 0,
    });
  }
}
