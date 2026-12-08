// Level 1 atmosphere layer (overnight polish, Slice 1): dawn presets, aerial fog depth, sky depth,
// dual-sun shade drama, and evil-sun stage readability. Purely visual: nothing here feeds the
// luminescence / shade-exposure simulation, so the solver and gameplay are unaffected.
// Everything is driven live by TUNE (preview Feel Tuner) with shipped defaults.
import { Color3 } from '@babylonjs/core/Maths/math';
import { clamp, lerp, hexToColor3 } from '../../core/math.js';
import { TUNE } from '../../core/tune.js';

export interface AtmoPreset {
  id: string;
  name: string;
  /** 0 = canon palette (no tint); presets blend toward their palette by this amount in Act 1 */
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
}

export const ATMO_PRESETS: readonly AtmoPreset[] = Object.freeze([
  { id: 'canon', name: 'Canon Dawn', mix: 0, skyTop: 0x6f8fa8, skyHor: 0xf4e8d2, fog: 0xdcd8cc, sun: 0xfff2d8, hemi: 0x92a8bc, hemiGround: 0x3b4046, mote: 0xffd9a0, fogNearMul: 1, fogFarMul: 1, sunMul: 1 },
  { id: 'peach', name: 'Soft Peach Dawn', mix: 0.72, skyTop: 0x8c8cb8, skyHor: 0xffd8c0, fog: 0xf0d4c6, sun: 0xffdcbc, hemi: 0xb4a4c2, hemiGround: 0x4a3c44, mote: 0xffc4a4, fogNearMul: 0.9, fogFarMul: 1, sunMul: 1.02 },
  { id: 'lavender', name: 'Misty Lavender', mix: 0.78, skyTop: 0x7a78a8, skyHor: 0xe6d6ee, fog: 0xd6cce2, sun: 0xfff0ea, hemi: 0xa89ac6, hemiGround: 0x3c3850, mote: 0xe6d6ff, fogNearMul: 0.6, fogFarMul: 0.86, sunMul: 0.96 },
  { id: 'dew', name: 'Golden Dew', mix: 0.72, skyTop: 0x76a0bc, skyHor: 0xfbe6b2, fog: 0xeee0be, sun: 0xffe4a4, hemi: 0xb2ba96, hemiGround: 0x44462e, mote: 0xfff0a0, fogNearMul: 1.05, fogFarMul: 1.06, sunMul: 1.07 },
]);

export function activeAtmoPreset(): AtmoPreset {
  const i = Math.round(clamp(TUNE.atmoPreset, 0, ATMO_PRESETS.length - 1));
  return ATMO_PRESETS[i];
}

const _c = new Color3();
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
 * Reshape an evaluated act state in place before it is applied: preset palette (fading out as the
 * evil sun escalates so stage 2/3 stay legible), aerial fog depth, and sky gradient depth.
 */
export function shapeActState(st: any): any {
  if (!st) return st;
  const p = activeAtmoPreset();
  // presets own Act 1 and fade to 25% by the Gaze stage; pushback (relit resolve) brings them back
  const pb = clamp(st.pushback || 0, 0, 1);
  const pk = clamp(p.mix * lerp(lerp(1, 0.25, clamp(st.progress / 0.9, 0, 1)), 1, pb), 0, 1);
  if (pk > 0) {
    tintTo(st.skyTop, p.skyTop, pk);
    tintTo(st.skyHor, p.skyHor, pk);
    tintTo(st.fogColor, p.fog, pk);
    tintTo(st.sunColor, p.sun, pk * 0.8);
    tintTo(st.hemiColor, p.hemi, pk * 0.7);
    tintTo(st.hemiGround, p.hemiGround, pk * 0.6);
    st.fogNear *= lerp(1, p.fogNearMul, pk);
    st.fogFar *= lerp(1, p.fogFarMul, pk);
    st.sunMul *= lerp(1, p.sunMul, pk);
  }
  // Aerial fog depth: haze starts nearer and leans toward the horizon colour so distance reads in layers
  const fd = clamp(TUNE.fogDepth, 0, 2);
  if (fd > 0) {
    st.fogNear *= Math.max(0.25, 1 - 0.42 * fd);
    st.fogFar *= Math.max(0.6, 1 - 0.1 * fd);
    Color3.LerpToRef(st.fogColor, st.skyHor, clamp(0.3 * fd, 0, 0.6), st.fogColor);
  }
  // Sky depth: deepen the zenith and lift the horizon band for a taller, layered dawn sky
  const sd = clamp(TUNE.skyDepth, 0, 2);
  if (sd > 0) {
    st.skyTop.scaleToRef(Math.max(0.5, 1 - 0.18 * sd), _c);
    Color3.LerpToRef(_c, hexToColor3(0x4c5a8c), clamp(0.22 * sd, 0, 0.5), st.skyTop);
    Color3.LerpToRef(st.skyHor, Color3.White(), clamp(0.16 * sd, 0, 0.35), st.skyHor);
    st.skyMix = clamp(st.skyMix + 0.08 * sd, 0, 1);
  }
  return st;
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
    hemi.intensity *= Math.max(0.45, 1 - 0.24 * d);
    Color3.LerpToRef(hemi.diffuse, hexToColor3(0x9c9ed0), clamp(0.35 * d, 0, 0.7), hemi.diffuse);
    Color3.LerpToRef(hemi.groundColor, hexToColor3(0x3a3456), clamp(0.45 * d, 0, 0.8), hemi.groundColor);
  }
  if (sun) sun.intensity *= 1 + 0.14 * d;
}

/** Visual stage cue strengths (vignette opacity) per evil-sun stage 0..3. */
export const EVIL_STAGE_CUE = Object.freeze([0, 0.22, 0.38, 0.58]);
