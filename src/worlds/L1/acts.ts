// Level 1 "First Light" — Three-Act Evil Sun Atmospheric Timeline (Babylon.js + TypeScript).
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { clamp, lerp, smooth, hexToColor3 } from '../../core/math.js';

export const L1_ACT_TRIGGERS = Object.freeze({
  b1DawnF: 0.08,
  b2FirstShadeZ: 68,
  b3QuietRiseF: 0.24,
  b3QuietRiseZ: 84,
  b4CreepingDarkZ: 135,
  b5GazeOpensZ: 206,
  b6RelightResolveZ: 250,
  firstBloomZ: 254,
});

export interface ActBeatSpec {
  id: string;
  act: number;
  name: string;
  skyTop: number;
  skyHor: number;
  skyMix: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  hemiColor: number;
  hemiGround: number;
  hemiMul: number;
  sunColor: number;
  sunMul: number;
  skylineTint: number;
  skylineMix: number;
  counterSunMode: string;
  counterSunAzDeg: number;
  counterSunElDeg: number;
  gradeTint: number;
  gradeStrength: number;
  umbralDim: number;
}

export const L1_ACTS_SPEC: Readonly<Record<string, ActBeatSpec>> = Object.freeze({
  b1_dawn: {
    id: 'b1_dawn',
    act: 1,
    name: 'Act 1 · Dawn Meadow',
    // Dreamy Shadow-of-the-Colossus Forbidden Lands sunlit mist
    skyTop: 0x6f8fa8,
    skyHor: 0xf4e8d2,
    skyMix: 0.62,
    fogColor: 0xdcd8cc,
    fogNear: 58,
    fogFar: 260,
    hemiColor: 0x92a8bc,
    hemiGround: 0x3b4046,
    hemiMul: 0.86,
    sunColor: 0xfff2d8,
    sunMul: 1.28,
    skylineTint: 0xbec2ba,
    skylineMix: 0.08,
    counterSunMode: 'full',
    counterSunAzDeg: 176,
    counterSunElDeg: 10,
    gradeTint: 0xffffff,
    gradeStrength: 0.0,
    umbralDim: 1.0,
  },
  b3_quiet_rise: {
    id: 'b3_quiet_rise',
    act: 2,
    name: 'Act 2 · Quiet Rise',
    // Solemn overcast silver-slate mist with dusty ash undertone
    skyTop: 0x566074,
    skyHor: 0xd8cfc4,
    skyMix: 0.66,
    fogColor: 0xc2c0be,
    fogNear: 54,
    fogFar: 245,
    hemiColor: 0x8d97aa,
    hemiGround: 0x393c44,
    hemiMul: 0.94,
    sunColor: 0xf4e6cc,
    sunMul: 1.22,
    skylineTint: 0xa4a2a6,
    skylineMix: 0.34,
    counterSunMode: 'full',
    counterSunAzDeg: 178,
    counterSunElDeg: 15,
    gradeTint: 0xd8d0cc,
    gradeStrength: 0.08,
    umbralDim: 1.0,
  },
  b4_creeping_dark: {
    id: 'b4_creeping_dark',
    act: 2,
    name: 'Act 2 · Creeping Dark',
    skyTop: 0x464d62,
    skyHor: 0xc4b8be,
    skyMix: 0.68,
    fogColor: 0xb4b0b6,
    fogNear: 52,
    fogFar: 235,
    hemiColor: 0x868ca4,
    hemiGround: 0x363440,
    hemiMul: 0.98,
    sunColor: 0xeddcc0,
    sunMul: 1.14,
    skylineTint: 0x928c98,
    skylineMix: 0.46,
    counterSunMode: 'full',
    counterSunAzDeg: 180,
    counterSunElDeg: 18,
    gradeTint: 0xc8bcc4,
    gradeStrength: 0.14,
    umbralDim: 1.0,
  },
  b5_gaze_opens: {
    id: 'b5_gaze_opens',
    act: 3,
    name: 'Act 3 · Gaze Opens',
    // Haunting Dormin eclipse mist: deep slate zenith, pale ash-violet horizon
    skyTop: 0x3b4056,
    skyHor: 0xb8a6b4,
    skyMix: 0.72,
    fogColor: 0xa8a0ac,
    fogNear: 50,
    fogFar: 225,
    hemiColor: 0x8484a2,
    hemiGround: 0x34303e,
    hemiMul: 1.12,
    sunColor: 0xebd6bc,
    sunMul: 1.16,
    skylineTint: 0x887d92,
    skylineMix: 0.54,
    counterSunMode: 'full',
    counterSunAzDeg: 180,
    counterSunElDeg: 20,
    gradeTint: 0xc2b2c0,
    gradeStrength: 0.20,
    umbralDim: 1.0,
  },
  b6_relight_resolve: {
    id: 'b6_relight_resolve',
    act: 3,
    name: 'Act 3 · Relight Resolve',
    // Radiant bleached golden-ivory sunrise breaking through the Forbidden Lands mist
    skyTop: 0x7698b2,
    skyHor: 0xfaf0da,
    skyMix: 0.60,
    fogColor: 0xe6e0d2,
    fogNear: 72,
    fogFar: 320,
    hemiColor: 0x9eb2c4,
    hemiGround: 0x44464c,
    hemiMul: 0.94,
    sunColor: 0xfff5dc,
    sunMul: 1.24,
    skylineTint: 0xc6c4bc,
    skylineMix: 0.22,
    counterSunMode: 'full',
    counterSunAzDeg: 180,
    counterSunElDeg: 20,
    gradeTint: 0xf4ecdc,
    gradeStrength: 0.04,
    umbralDim: 0.45,
  },
});

export const L1_ACTS_ALIAS = Object.freeze({
  act1: L1_ACTS_SPEC.b1_dawn,
  act2: L1_ACTS_SPEC.b3_quiet_rise,
  act3: L1_ACTS_SPEC.b5_gaze_opens,
  act3Relieved: L1_ACTS_SPEC.b6_relight_resolve,
});

function lerpHex(a: number, b: number, t: number): Color3 {
  return Color3.Lerp(hexToColor3(a), hexToColor3(b), clamp(t, 0, 1));
}

export function computeL1Progress(playerPos: { z: number } | null | undefined, opts: any = {}) {
  if (typeof window !== 'undefined' && (window as any).__l1ActOverride != null) {
    const ov = (window as any).__l1ActOverride;
    let progress = 0;
    let pushback = 0;
    if (typeof ov === 'string') {
      if (ov === 'b1_dawn' || ov === 'act1') progress = 0.0;
      else if (ov === 'b3_quiet_rise' || ov === 'act2') progress = 0.38;
      else if (ov === 'b4_creeping_dark') progress = 0.68;
      else if (ov === 'b5_gaze_opens' || ov === 'act3') progress = 1.0;
      else if (ov === 'b6_relight_resolve' || ov === 'resolve') {
        progress = 1.0;
        pushback = 1.0;
      }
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

  const riseByZ = smooth(trig.b3QuietRiseZ - 8, trig.b3QuietRiseZ + 2, lz);
  const riseByF = smooth(trig.b3QuietRiseF - 0.025, trig.b3QuietRiseF + 0.005, dayF);
  const pRise = Math.max(riseByZ, riseByF) * 0.38;

  const pCreep = smooth(trig.b4CreepingDarkZ - 10, trig.b4CreepingDarkZ + 4, lz) * 0.3;
  const pGaze = smooth(trig.b5GazeOpensZ - 10, trig.b5GazeOpensZ + 2, lz) * 0.32;
  const progress = clamp(pRise + pCreep + pGaze, 0, 1);

  let pushback = 0;
  if (opts.goalReached || opts.lastLampLit) {
    pushback = 1.0;
  } else if (lz >= trig.b6RelightResolveZ) {
    pushback = smooth(trig.b6RelightResolveZ, trig.firstBloomZ, lz);
  }

  const act = progress < 0.25 ? 1 : progress < 0.85 ? 2 : 3;
  return { progress, act, pushback };
}

export function evalL1Acts(progress = 0, pushback = 0) {
  const p = clamp(progress, 0, 1);
  const pb = clamp(pushback, 0, 1);

  let a: ActBeatSpec;
  let b: ActBeatSpec;
  let u: number;
  let beatId: string;
  if (p <= 0.38) {
    a = L1_ACTS_SPEC.b1_dawn;
    b = L1_ACTS_SPEC.b3_quiet_rise;
    u = p / 0.38;
    beatId = p < 0.18 ? 'b1_dawn' : 'b3_quiet_rise';
  } else if (p <= 0.68) {
    a = L1_ACTS_SPEC.b3_quiet_rise;
    b = L1_ACTS_SPEC.b4_creeping_dark;
    u = (p - 0.38) / 0.3;
    beatId = u < 0.45 ? 'b3_quiet_rise' : 'b4_creeping_dark';
  } else {
    a = L1_ACTS_SPEC.b4_creeping_dark;
    b = L1_ACTS_SPEC.b5_gaze_opens;
    u = (p - 0.68) / 0.32;
    beatId = u < 0.55 ? 'b4_creeping_dark' : 'b5_gaze_opens';
  }

  const blend = (k: keyof ActBeatSpec) => lerp(a[k] as number, b[k] as number, u);
  const skyTop = lerpHex(a.skyTop, b.skyTop, u);
  const skyHor = lerpHex(a.skyHor, b.skyHor, u);
  const fogColor = lerpHex(a.fogColor, b.fogColor, u);
  const hemiColor = lerpHex(a.hemiColor, b.hemiColor, u);
  const hemiGround = lerpHex(a.hemiGround, b.hemiGround, u);
  const sunColor = lerpHex(a.sunColor, b.sunColor, u);
  const skylineTint = lerpHex(a.skylineTint, b.skylineTint, u);
  const gradeTint = lerpHex(a.gradeTint, b.gradeTint, u);

  const counterSunMode = 'full';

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

  if (pb > 0.001 && p > 0.65) {
    const r = L1_ACTS_SPEC.b6_relight_resolve;
    const k = pb * smooth(0.65, 0.9, p);
    Color3.LerpToRef(state.skyTop, hexToColor3(r.skyTop), k, state.skyTop);
    Color3.LerpToRef(state.skyHor, hexToColor3(r.skyHor), k, state.skyHor);
    Color3.LerpToRef(state.fogColor, hexToColor3(r.fogColor), k, state.fogColor);
    Color3.LerpToRef(state.hemiColor, hexToColor3(r.hemiColor), k, state.hemiColor);
    Color3.LerpToRef(state.hemiGround, hexToColor3(r.hemiGround), k, state.hemiGround);
    Color3.LerpToRef(state.sunColor, hexToColor3(r.sunColor), k, state.sunColor);
    Color3.LerpToRef(state.skylineTint, hexToColor3(r.skylineTint), k, state.skylineTint);
    Color3.LerpToRef(state.gradeTint, hexToColor3(r.gradeTint), k, state.gradeTint);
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
    state.counterSunMode = 'full';
  }

  return state;
}

export function counterSunDir(azDeg: number, elDeg: number, out?: Vector3): Vector3 {
  const az = (azDeg * Math.PI) / 180;
  const el = (elDeg * Math.PI) / 180;
  const ce = Math.cos(el);
  const v = out || new Vector3();
  return v.set(Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce).normalize();
}

export function applyL1Acts(ctx: any, actState: ReturnType<typeof evalL1Acts> | null): void {
  if (!actState) return;
  const blend = clamp(actState.progress * 1.15, 0, 1);

  if (ctx.theme) {
    ctx.theme.skyTop.copyFrom(actState.skyTop);
    ctx.theme.skyHor.copyFrom(actState.skyHor);
    ctx.theme.skyMix = actState.skyMix;
    ctx.theme.fog.copyFrom(actState.fogColor);
    ctx.theme.fogNear = actState.fogNear;
    ctx.theme.fogFar = actState.fogFar;
  }
  if (ctx.skyU) {
    Color3.LerpToRef(ctx.skyU.uTop.value, actState.skyTop, 0.38 + 0.34 * blend, ctx.skyU.uTop.value);
    Color3.LerpToRef(ctx.skyU.uHor.value, actState.skyHor, 0.38 + 0.34 * blend, ctx.skyU.uHor.value);
  }
  if (ctx.scene) {
    Color3.LerpToRef(ctx.scene.fogColor, actState.fogColor, 0.48, ctx.scene.fogColor);
    ctx.scene.fogStart = actState.fogNear;
    ctx.scene.fogEnd = actState.fogFar;
  }

  const hasGrade = ctx.quality !== 'low';
  const gradeHemiComp = hasGrade ? 0.74 : 1.0;
  const gradeSunComp = hasGrade ? 1.03 : 1.0;
  if (ctx.hemi) {
    Color3.LerpToRef(ctx.hemi.diffuse, actState.hemiColor, 0.45 * blend, ctx.hemi.diffuse);
    Color3.LerpToRef(ctx.hemi.groundColor, actState.hemiGround, 0.45 * blend, ctx.hemi.groundColor);
    ctx.hemi.intensity *= actState.hemiMul * gradeHemiComp;
  }
  if (ctx.sun) {
    Color3.LerpToRef(ctx.sun.diffuse, actState.sunColor, 0.42 * blend, ctx.sun.diffuse);
    ctx.sun.specular.copyFrom(ctx.sun.diffuse);
    ctx.sun.intensity *= actState.sunMul * gradeSunComp;
  }

  if (ctx.skyline) {
    if (ctx.scene) ctx.skyline.setFogColor(ctx.scene.fogColor);
    ctx.skyline.setTint(actState.skylineTint, actState.skylineMix);
  }

  if (ctx.antiSun && ctx.antiSun.enabled) {
    if (ctx.counterSun) ctx.counterSun.object.visible = false;
  } else if (ctx.counterSun && ctx.camera && ctx.sunDir) {
    const csDir = counterSunDir(actState.counterSunAzDeg, actState.counterSunElDeg, ctx._csDir);
    ctx.counterSun.clearRoom();
    ctx.counterSun.update(ctx.camera, ctx.sunDir, {
      mode: actState.counterSunMode,
      dir: csDir,
      eclipse: 0,
    });
  }
}
