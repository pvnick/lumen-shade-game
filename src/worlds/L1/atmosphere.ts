// Level 1 atmosphere layer (overnight polish, Slice 1): dawn presets, aerial fog depth, sky depth,
// dual-sun shade drama, and evil-sun stage readability. Purely visual: nothing here feeds the
// luminescence / shade-exposure simulation, so the solver and gameplay are unaffected.
// Everything is driven live by TUNE (preview Feel Tuner) with shipped defaults.
import { Color3 } from '@babylonjs/core/Maths/math';
import { clamp, lerp, hexToColor3 } from '../../core/math.js';
import { TUNE } from '../../core/tune.js';
import { LOOK_GRADE } from '../../core/look-grade.js';

export interface AtmoPreset {
  id: string;
  name: string;
  /** strength of the sky / fog / light palette tint, composed after the act blend (0 = canon palette) */
  mix: number;
  skyTop: number;
  skyHor: number;
  fog: number;
  sun: number;
  hemi: number;
  hemiGround: number;
  mote: number;
  fogNearMul: number;
  fogFarMul: number;
  sunMul: number;
  /** colour-grade contribution (ColorCurves), composed on top of the base grade */
  grade: { midHue: number; midDensity: number; midSat: number; hiHue: number; hiDensity: number; globalSat: number; exposure: number };
}

export const ATMO_PRESETS: readonly AtmoPreset[] = Object.freeze([
  {
    id: 'canon', name: 'Canon Dawn', mix: 0,
    skyTop: 0x6f8fa8, skyHor: 0xf4e8d2, fog: 0xdcd8cc, sun: 0xfff2d8, hemi: 0x92a8bc, hemiGround: 0x3b4046, mote: 0xffd9a0,
    fogNearMul: 1, fogFarMul: 1, sunMul: 1,
    // canon keeps its palette; the polish only eases the bleach a little so dawn colour reads
    grade: { midHue: 38, midDensity: 10, midSat: 12, hiHue: 42, hiDensity: 6, globalSat: 10, exposure: 0.02 },
  },
  {
    id: 'peach', name: 'Soft Peach Dawn', mix: 0.7,
    skyTop: 0x9c8cc6, skyHor: 0xffbeae, fog: 0xf6c6ba, sun: 0xffc8b2, hemi: 0xc8a4c4, hemiGround: 0x503c46, mote: 0xffbca0,
    fogNearMul: 0.9, fogFarMul: 1, sunMul: 1.03,
    grade: { midHue: 6, midDensity: 36, midSat: 30, hiHue: 14, hiDensity: 22, globalSat: 14, exposure: 0.03 },
  },
  {
    id: 'lavender', name: 'Misty Lavender', mix: 0.74,
    skyTop: 0x7c70b6, skyHor: 0xe2cef2, fog: 0xd6c6ec, sun: 0xfbe6f4, hemi: 0xae9cdc, hemiGround: 0x3e3858, mote: 0xe4d0ff,
    fogNearMul: 0.55, fogFarMul: 0.86, sunMul: 0.96,
    grade: { midHue: 270, midDensity: 38, midSat: 26, hiHue: 286, hiDensity: 18, globalSat: 8, exposure: 0.02 },
  },
  {
    id: 'dew', name: 'Golden Dew', mix: 0.7,
    skyTop: 0x78a4c8, skyHor: 0xffe09a, fog: 0xf2dcaa, sun: 0xffdc90, hemi: 0xc8c290, hemiGround: 0x4a4630, mote: 0xfff09a,
    fogNearMul: 1.05, fogFarMul: 1.06, sunMul: 1.08,
    grade: { midHue: 46, midDensity: 22, midSat: 20, hiHue: 50, hiDensity: 16, globalSat: 10, exposure: 0.05 }, // v8.0.15 eased (Paul: aesthetic pass #1)
  },
]);

export function activeAtmoPreset(): AtmoPreset {
  const i = Math.round(clamp(TUNE.atmoPreset, 0, ATMO_PRESETS.length - 1));
  return ATMO_PRESETS[i];
}

const _c = new Color3();
const _deep = hexToColor3(0x4c5a8c);
const _white = new Color3(1, 1, 1);
const tintTo = (c: Color3, hex: number, k: number) => {
  if (k <= 0) return;
  Color3.LerpToRef(c, hexToColor3(hex), clamp(k, 0, 1), c);
};

/** Dawn mote colour of the active preset (linear-ish multipliers for the ambient point shader). */
export function atmoMoteColor(out?: { r: number; g: number; b: number }) {
  const c = hexToColor3(activeAtmoPreset().mote);
  const o = out || { r: 0, g: 0, b: 0 };
  o.r = c.r * 1.7; o.g = c.g * 1.7; o.b = c.b * 1.7;
  return o;
}

/**
 * Level 1 Look layer. Runs AFTER applyL1Acts has blended the act palette into the final sky
 * uniforms, fog and lights, and composes on top of those final values (it never feeds the act
 * state, so the act blend cannot dilute or overwrite it). updateSky() rebuilds every value from
 * scratch each frame, so nothing accumulates.
 *  - preset palette: sky zenith/horizon, fog, sun and hemi tint (fades as the evil sun escalates
 *    so stage 2/3 stay legible; the relit pushback brings it back)
 *  - aerial fog depth and sky gradient depth (TUNE.fogDepth / TUNE.skyDepth)
 *  - preset colour grade, published to LOOK_GRADE for the renderer's syncGrading()
 */
export function applyLookLayer(ctx: { skyU?: any; scene?: any; hemi?: any; sun?: any }, st: any): void {
  const p = activeAtmoPreset();
  const progress = st ? clamp(st.progress || 0, 0, 1) : 0;
  const pb = st ? clamp(st.pushback || 0, 0, 1) : 0;
  const stageK = lerp(lerp(1, 0.3, clamp(progress / 0.9, 0, 1)), 1, pb);
  const pk = clamp(p.mix * stageK, 0, 1);
  const skyU = ctx.skyU;
  const scene = ctx.scene;
  const top: Color3 | null = skyU && skyU.uTop ? skyU.uTop.value : null;
  const hor: Color3 | null = skyU && skyU.uHor ? skyU.uHor.value : null;

  if (pk > 0) {
    if (top) tintTo(top, p.skyTop, pk);
    if (hor) tintTo(hor, p.skyHor, pk);
    if (scene && scene.fogColor) tintTo(scene.fogColor, p.fog, pk);
    if (ctx.sun) {
      tintTo(ctx.sun.diffuse, p.sun, pk * 0.8);
      if (ctx.sun.specular) ctx.sun.specular.copyFrom(ctx.sun.diffuse);
      ctx.sun.intensity *= lerp(1, p.sunMul, pk);
    }
    if (ctx.hemi) {
      tintTo(ctx.hemi.diffuse, p.hemi, pk * 0.7);
      tintTo(ctx.hemi.groundColor, p.hemiGround, pk * 0.6);
    }
    if (scene) {
      scene.fogStart *= lerp(1, p.fogNearMul, pk);
      scene.fogEnd *= lerp(1, p.fogFarMul, pk);
    }
  }

  // Aerial fog depth: haze begins nearer and leans to the horizon colour so distance reads in layers
  const fd = clamp(TUNE.fogDepth, 0, 2);
  if (fd > 0 && scene) {
    scene.fogStart *= Math.max(0.25, 1 - 0.25 * fd);
    scene.fogEnd *= Math.max(0.6, 1 - 0.1 * fd);
    if (hor && scene.fogColor) Color3.LerpToRef(scene.fogColor, hor, clamp(0.22 * fd, 0, 0.6), scene.fogColor);
  }
  // Sky depth: deeper zenith and a brighter horizon band for a taller, layered dawn sky
  const sd = clamp(TUNE.skyDepth, 0, 2);
  if (sd > 0) {
    if (top) {
      top.scaleToRef(Math.max(0.5, 1 - 0.16 * sd), _c);
      Color3.LerpToRef(_c, _deep, clamp(0.2 * sd, 0, 0.45), top);
    }
    if (hor) Color3.LerpToRef(hor, _white, clamp(0.14 * sd, 0, 0.3), hor);
  }

  // Colour grade (canon gets only its gentle de-bleach; presets carry their full dawn grade)
  const g = p.grade;
  LOOK_GRADE.t = typeof performance !== 'undefined' ? performance.now() : Date.now();
  LOOK_GRADE.k = p.mix > 0 ? clamp(stageK, 0, 1) : clamp(lerp(1, 0.5, clamp(progress / 0.9, 0, 1)), 0, 1);
  LOOK_GRADE.midHue = g.midHue;
  LOOK_GRADE.midDensity = g.midDensity;
  LOOK_GRADE.midSat = g.midSat;
  LOOK_GRADE.hiHue = g.hiHue;
  LOOK_GRADE.hiDensity = g.hiDensity;
  LOOK_GRADE.globalSat = g.globalSat;
  LOOK_GRADE.exposure = g.exposure;
}

/**
 * Dual-sun shade drama, applied after the act lighting: a little less ambient fill with a cool
 * lavender cast in the shadows, and a slightly stronger warm key, so shade from both suns reads
 * as clear cool shapes against warm light. Visual only.
 */
export function applyShadeDrama(hemi: any, sun: any): void {
  const d = clamp(TUNE.shadeDrama, 0, 2);
  if (d <= 0) return;
  if (hemi) {
    hemi.intensity *= Math.max(0.45, 1 - 0.12 * d);
    Color3.LerpToRef(hemi.diffuse, hexToColor3(0x9c9ed0), clamp(0.35 * d, 0, 0.7), hemi.diffuse);
    Color3.LerpToRef(hemi.groundColor, hexToColor3(0x3a3456), clamp(0.45 * d, 0, 0.8), hemi.groundColor);
  }
  if (sun) sun.intensity *= 1 + 0.14 * d;
}

/** Visual stage cue strengths (vignette opacity) per evil-sun stage 0..3. */
export const EVIL_STAGE_CUE = Object.freeze([0, 0.22, 0.38, 0.58]);
