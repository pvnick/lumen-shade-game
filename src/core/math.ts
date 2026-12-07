import { Color3, Color4, Vector3 } from '@babylonjs/core/Maths/math';

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Deterministic Park-Miller LCG (exact parity with legacy seed = 20261130)
let _seed = 20261130;
export function resetSeed(s = 20261130): void {
  _seed = s;
}
export function rand(): number {
  _seed = (_seed * 16807) % 2147483647;
  return (_seed - 1) / 2147483646;
}
export const rr = (a: number, b: number): number => a + rand() * (b - a);

// Helper constructors matching concise ergonomic style
export const V3 = (x = 0, y = 0, z = 0): Vector3 => new Vector3(x, y, z);

/** Convert 0xRRGGBB hex integer or (r, g, b) floats in [0..1] to Babylon Color3 (sRGB space for albedo/emissive). */
export function hexToColor3(hex: number): Color3 {
  return new Color3(
    ((hex >> 16) & 255) / 255,
    ((hex >> 8) & 255) / 255,
    (hex & 255) / 255
  );
}

/** Convert sRGB Color3 to linear Color3 (matches Three.js Color.setHex internal linear conversion for shaders/vertex colors). */
export function srgbToLinearChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function hexToLinearColor3(hex: number): Color3 {
  return new Color3(
    srgbToLinearChannel(((hex >> 16) & 255) / 255),
    srgbToLinearChannel(((hex >> 8) & 255) / 255),
    srgbToLinearChannel((hex & 255) / 255)
  );
}

export function C(r: number | Color3, g?: number, b?: number): Color3 {
  if (r instanceof Color3) return r.clone();
  if (g === undefined && b === undefined) return hexToColor3(r);
  return new Color3(r, g ?? 0, b ?? 0);
}

export function C4(r: number, g?: number, b?: number, a = 1): Color4 {
  if (g === undefined && b === undefined) {
    const c = hexToColor3(r);
    return new Color4(c.r, c.g, c.b, a);
  }
  return new Color4(r, g ?? 0, b ?? 0, a);
}
