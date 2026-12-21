// Lumen art FX kit — pure Babylon.js 9.x + TypeScript implementation.
// Visual-only layer built from the same authored numbers the gameplay rules read (rects, sectors, wedges, radii),
// preserving 100% parity with all FX contracts, shader uniforms, plugins, and test hooks.
import { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Vector2, Vector3, Vector4, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { activeAtmoPreset } from '../worlds/L1/atmosphere.js';
import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Node } from '@babylonjs/core/node';

import { clamp, smooth, hexToColor3, hexToLinearColor3 } from '../core/math.js';
import {
  discVD,
  planeVD,
  icoVD,
  scaleVD,
  translateVD,
  mergeGeos,
  vdToMesh,
} from '../engine/geometry.js';
import { RimMaterialPlugin } from '../engine/materials.js';

const TAU = Math.PI * 2;
const sat = (x: number): number => clamp(x, 0, 1);

// ========================================================================= Shared Types
export type VisibleNode<T extends TransformNode = TransformNode> = T & { visible: boolean };

export interface FxKitOptions {
  quality?: string;
  base?: string;
}

export interface UmbralUniforms {
  uTime: { value: number };
  uInkCol: { value: Color3 };
  uRimCol: { value: Color3 };
  uInk: { value: BaseTexture | null };
  uHasInk: { value: number };
  uPulse: { value: number };
  uSwell: { value: number };
  uLamps: { value: Vector4[] };
}

export type LampInput = { pos: { x: number; z: number }; r?: number } | [number, number, number];

export type UmbralBandRect = [
  number,
  number,
  number,
  number,
  number?,
  number?,
  number?,
  (number | null)?,
  (number | null)?,
];

export interface UmbralBandOptions {
  y?: number;
  h?: number;
  veil?: number;
  motes?: boolean;
  swell?: boolean;
  groundAt?: ((x: number, z: number) => number) | null;
}

export interface UmbralBandHandle {
  object: VisibleNode<TransformNode>;
  uniforms: Record<string, { value: any }>;
  setOn: (k: number) => void;
  setF: (f: number | null | undefined) => void;
  setDim: (d: number) => void;
}

export interface EvilTintUniforms {
  uEvilTex: { value: RawTexture };
  uEvilRect: { value: Vector4 };
  uEvilTime: { value: number };
  uEvilSoft: { value: number };
  uWaveMeta: { value: Vector4 };   // (OX, OZ + 130, waveK, antiGain)
  uWaveParams: { value: Vector4 }; // (phase, sweepX, sweepZ, wFig8)
  uWaveExtra: { value: Vector4 };  // (wEcl, 1/cells (field texel uv), dewFlag, 0)
  uShadeLamps: { value: Vector4[] };
  uLanternPool: { value: Vector4 };      // (wx, wz, radius, yCenter) — radius <= 0 disables
  uLanternPoolColor: { value: Vector4 }; // (linR, linG, linB, ringAlpha)
  uLanternPoolMeta: { value: Vector4 };  // (discAlpha, 0, 0, 0)
}

export interface EvilTintHandle {
  uniforms: EvilTintUniforms;
  patch: <T extends Material>(mat: T) => T;
  patchLanternPool: <T extends Material>(mat: T) => T;
  setLanternPool: (
    wx: number,
    wy: number,
    wz: number,
    r: number,
    hex?: number,
    ringAlpha?: number,
    discAlpha?: number
  ) => void;
  update: (
    cx: number,
    cz: number,
    evilAt: (x: number, z: number, dt: number) => number,
    uo?: number | { rows?: number; threshold?: number; lead?: number }
  ) => void;
  /** Direct 60 FPS full-field upload for continuous shadow + future-shade ground field (R=liveShade, G=soonShade). */
  updateField: (
    cx: number,
    cz: number,
    sampleCell: (x: number, z: number, out: [number, number]) => void
  ) => void;
  setWave: (
    ox: number,
    ozRef: number,
    waveK: number,
    antiGain: number,
    phase: number,
    sweepX: number,
    sweepZ: number,
    wFig8: number,
    wEcl: number
  ) => void;
  setLamps: (lamps: { pos: { x: number; z: number }; r?: number }[], px: number, pz: number) => void;
}

export interface EclipseVisuals {
  approach: number;
  dim: number;
  inhale: number;
  swell: number;
}

// ========================================================================= Helpers
function attachVisibleProxy<T extends TransformNode>(node: T): VisibleNode<T> {
  if (!Object.prototype.hasOwnProperty.call(node, 'visible')) {
    Object.defineProperty(node, 'visible', {
      get(this: TransformNode) {
        return this.isEnabled(false);
      },
      set(this: TransformNode, v: boolean) {
        this.setEnabled(!!v);
      },
      configurable: true,
    });
  }
  return node as VisibleNode<T>;
}

function findNodeByName(root: Node | null | undefined, name: string): TransformNode | null {
  if (!root) return null;
  if (root.name === name && root instanceof TransformNode) return root;
  const desc = root.getDescendants(false);
  for (let i = 0; i < desc.length; i++) {
    const n = desc[i];
    if (n.name === name && n instanceof TransformNode) return n;
  }
  return null;
}

function collectMeshes(root: Node | null | undefined): Mesh[] {
  const out: Mesh[] = [];
  if (!root) return out;
  if (root instanceof Mesh && root.getTotalVertices() > 0) out.push(root);
  const desc = root.getDescendants(false);
  for (let i = 0; i < desc.length; i++) {
    const n = desc[i];
    if (n instanceof Mesh && n.getTotalVertices() > 0) out.push(n);
  }
  return out;
}

/** Unit direction for a level-data bearing (engine convention atan2(dz, dx)), for cs.setRoom(). */
export function bearingDir(deg: number, elev = 28): Vector3 {
  const b = (deg * Math.PI) / 180;
  const e = (elev * Math.PI) / 180;
  return new Vector3(Math.cos(b) * Math.cos(e), Math.sin(e), Math.sin(b) * Math.cos(e));
}

// ========================================================================= Shared GLSL
const GLSL_HASH = /* glsl */ `
float fxHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxNoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fxHash(i), fxHash(i + vec2(1.0, 0.0)), f.x),
    mix(fxHash(i + vec2(0.0, 1.0)), fxHash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
`;

const GLSL_UMBRAL = /* glsl */ `
uniform float uTime;
uniform vec3 uInkCol;
uniform vec3 uRimCol;
uniform sampler2D uInk;
uniform float uHasInk;
uniform float uPulse;
uniform vec4 uLamps[8];
${GLSL_HASH}
float lampGap(vec2 p){
  float g = 1e3;
  for (int i = 0; i < 8; i++) {
    vec4 L = uLamps[i];
    if (L.z <= 0.0) continue;
    g = min(g, length(p - L.xy) - L.z);
  }
  return g;
}
vec3 umbralSurface(vec2 wxz, float edge){
  float ink = uHasInk > 0.5
    ? texture2D(uInk, wxz * 0.085 + vec2(uTime * 0.006, -uTime * 0.004)).r * 3.2
    : fxNoise(wxz * 0.7 + uTime * 0.05) * 0.6 + 0.2;
  vec3 c = uInkCol * (0.7 + 0.55 * ink);
  float rim = 1.0 - smoothstep(0.0, 0.38, edge);
  float line = 1.0 - smoothstep(0.03, 0.11, edge);
  return c + uRimCol * (rim * 0.3 + line * 1.45) * (1.0 + 0.8 * uPulse);
}
`;

const GLSL_FOG_FRAG_DECL = /* glsl */ `
uniform vec3 uFogColor;
uniform vec2 uFogRange;
varying float vFogDepth;
`;

const GLSL_FOG_FRAG_APPLY = /* glsl */ `
float fogF = clamp((vFogDepth - uFogRange.x) / max(0.001, uFogRange.y - uFogRange.x), 0.0, 1.0);
gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogF);
`;

// Register static shaders once in Babylon Effect.ShadersStore
let _shadersRegistered = false;
function registerCoreShaders(): void {
  if (_shadersRegistered) return;
  _shadersRegistered = true;

  // --- UmbralBand Slab
  Effect.ShadersStore['UmbralSlabVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec2 aOut;
    attribute vec4 aLoc;
    attribute float aUp;
    attribute vec2 aWin;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uSwell;
    uniform float uOn;
    uniform float uH;
    uniform float uF;
    varying vec2 vLoc;
    varying vec2 vHalf;
    varying float vUp;
    varying vec3 vW;
    varying float vOn;
    varying float vFogDepth;
    void main(void){
      float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y);
      vOn = uOn * win;
      vec3 transformed = position;
      transformed.xz += aOut * uSwell;
      transformed.y -= (1.0 - vOn) * aUp * uH;
      vLoc = aLoc.xy + sign(aLoc.xy) * uSwell;
      vHalf = aLoc.zw + uSwell;
      vUp = aUp;
      vec4 wp = world * vec4(transformed, 1.0);
      vW = wp.xyz;
      vec4 mvPosition = view * wp;
      vFogDepth = -mvPosition.z;
      gl_Position = projection * mvPosition;
    }
  `;

  Effect.ShadersStore['UmbralSlabFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uDim;
    varying vec2 vLoc;
    varying vec2 vHalf;
    varying float vUp;
    varying vec3 vW;
    varying float vOn;
    ${GLSL_UMBRAL}
    ${GLSL_FOG_FRAG_DECL}
    void main(void){
      if (vOn < 0.001) discard;
      float edge = min(vHalf.x - abs(vLoc.x), vHalf.y - abs(vLoc.y));
      float lg = lampGap(vW.xz);
      if (lg < 0.0) discard;
      edge = min(edge, lg);
      vec3 c = umbralSurface(vW.xz, edge);
      c = mix(c * 0.8, c + uRimCol * 0.25 * uDim, smoothstep(0.75, 1.0, vUp) * (1.0 - step(0.999, vUp)));
      c *= mix(0.65, 1.0, uDim);
      gl_FragColor = vec4(c, vOn);
      ${GLSL_FOG_FRAG_APPLY}
    }
  `;

  // --- UmbralBand Veil
  Effect.ShadersStore['UmbralVeilVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec2 aOut;
    attribute float aUp;
    attribute vec2 aWin;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uSwell;
    uniform float uOn;
    uniform float uTime;
    uniform float uF;
    varying float vUp;
    varying vec3 vW;
    varying float vOn;
    varying float vFogDepth;
    void main(void){
      float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y);
      vOn = uOn * win;
      vec3 transformed = position;
      transformed.xz += aOut * uSwell;
      transformed.y -= aUp * (1.0 - vOn) * 1.4;
      vUp = aUp;
      vec4 wp = world * vec4(transformed, 1.0);
      vW = wp.xyz;
      vec4 mvPosition = view * wp;
      vFogDepth = -mvPosition.z;
      gl_Position = projection * mvPosition;
    }
  `;

  Effect.ShadersStore['UmbralVeilFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uDim;
    varying float vUp;
    varying vec3 vW;
    varying float vOn;
    ${GLSL_UMBRAL}
    ${GLSL_FOG_FRAG_DECL}
    void main(void){
      if (vOn < 0.001) discard;
      if (lampGap(vW.xz) < 0.0) discard;
      float n = fxNoise(vec2(vW.x + vW.z, vW.y * 2.0 - uTime * 0.6) * 1.3);
      float a = pow(1.0 - vUp, 2.0) * (0.75 + 0.25 * n) * vOn * uDim;
      vec3 c = uInkCol * 0.9;
      gl_FragColor = vec4(c, a);
      ${GLSL_FOG_FRAG_APPLY}
    }
  `;

  // --- UmbralBand Motes (GL_POINTS)
  Effect.ShadersStore['UmbralMotesVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec4 aRect;
    attribute vec3 aYS;
    attribute vec2 aWin;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uTime;
    uniform float uSwell;
    uniform float uPx;
    uniform float uOn;
    uniform float uDim;
    uniform float uPulse;
    uniform float uF;
    uniform vec4 uLamps[8];
    varying float vA;
    float hh(float x){ return fract(sin(x * 91.7) * 43758.5); }
    void main(void){
      float s = aYS.y;
      float sp = 0.09 + 0.05 * hh(s * 7.0) + 0.12 * uPulse;
      float t = fract(s + uTime * sp);
      vec2 half_ = aRect.zw + uSwell;
      float side = floor(hh(s * 3.1) * 4.0);
      float u = hh(s * 5.3) * 2.0 - 1.0;
      vec2 e = side < 1.0 ? vec2(u, -1.0) : side < 2.0 ? vec2(1.0, u) : side < 3.0 ? vec2(u, 1.0) : vec2(-1.0, u);
      vec2 inward = -vec2(e.x * step(0.999, abs(e.x)), e.y * step(0.999, abs(e.y)));
      vec2 lp = e * half_ + inward * min(1.6, min(half_.x, half_.y)) * t;
      float c = cos(aYS.x), sn = sin(aYS.x);
      vec3 wpos = vec3(aRect.x + lp.x * c + lp.y * sn, aYS.z + 0.05 + t * 0.9, aRect.y - lp.x * sn + lp.y * c);
      vec4 mv = view * world * vec4(wpos, 1.0);
      gl_Position = projection * mv;
      gl_PointSize = clamp(uPx * (0.5 + hh(s)) / max(1.0, -mv.z) * 6.0, 0.0, 128.0);
      float win = (aWin.x < -0.5) ? 1.0 : step(aWin.x, uF) * step(uF, aWin.y);
      vA = sin(t * 3.14159) * uOn * uDim * win;
      for (int i = 0; i < 8; i++) {
        vec4 L = uLamps[i];
        if (L.z > 0.0 && length(wpos.xz - L.xy) < L.z) vA = 0.0;
      }
    }
  `;

  Effect.ShadersStore['UmbralMotesFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform vec3 uRimCol;
    varying float vA;
    void main(void){
      vec2 q = gl_PointCoord - 0.5;
      float d = dot(q, q);
      if (d > 0.25 || vA < 0.001) discard;
      gl_FragColor = vec4(uRimCol * 0.9 * vA * (1.0 - d * 4.0), 1.0);
    }
  `;

  // --- UmbralWrap (standard & instanced)
  Effect.ShadersStore['UmbralWrapVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec2 uv;
    #ifdef INSTANCES
      attribute vec4 world0;
      attribute vec4 world1;
      attribute vec4 world2;
      attribute vec4 world3;
    #endif
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uInflate;
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vW;
    varying vec2 vUv;
    varying float vFogDepth;
    void main(void){
      vec3 transformed = position + normal * uInflate;
      #ifdef INSTANCES
        mat4 finalWorld = world * mat4(world0, world1, world2, world3);
      #else
        mat4 finalWorld = world;
      #endif
      vec4 wp = finalWorld * vec4(transformed, 1.0);
      vec4 mvPosition = view * wp;
      gl_Position = projection * mvPosition;
      vN = normalize(mat3(view) * (mat3(finalWorld) * normal));
      vV = -mvPosition.xyz;
      vUv = uv;
      vW = wp.xyz;
      vFogDepth = -mvPosition.z;
    }
  `;

  Effect.ShadersStore['UmbralWrapFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform sampler2D uMap;
    uniform float uAT;
    varying vec3 vN;
    varying vec3 vV;
    varying vec3 vW;
    varying vec2 vUv;
    ${GLSL_UMBRAL}
    ${GLSL_FOG_FRAG_DECL}
    void main(void){
      #ifdef FXMAP
        if (texture2D(uMap, vUv).a < uAT) discard;
      #endif
      vec3 n = normalize(vN);
      if (!gl_FrontFacing) n = -n;
      float fr = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
      vec3 c = umbralSurface(vW.xz + vW.y * 0.3, 9.0) * 0.8 + uRimCol * fr * fr * (0.45 + 0.6 * uPulse);
      gl_FragColor = vec4(c, 1.0);
      ${GLSL_FOG_FRAG_APPLY}
    }
  `;

  // --- Shared flat decal vertex shader
  Effect.ShadersStore['FlatVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    varying vec3 vW;
    varying vec2 vL;
    varying vec2 vCenterXZ;
    varying float vFogDepth;
    void main(void){
      vL = position.xy;
      vec4 wp = world * vec4(position, 1.0);
      vW = wp.xyz;
      vCenterXZ = (world * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      vec4 mvPosition = view * wp;
      vFogDepth = -mvPosition.z;
      gl_Position = projection * mvPosition;
    }
  `;

  // --- Front curtain
  Effect.ShadersStore['FrontCurtainVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec2 uv;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uTime;
    uniform float uLean;
    uniform float uSurge;
    uniform float uHt;
    varying vec2 vUv;
    varying vec3 vW;
    varying float vFogDepth;
    ${GLSL_HASH}
    void main(void){
      vUv = uv;
      vec3 p = position;
      float n = fxNoise(vec2(p.z * 0.5, uTime * (0.8 + 2.0 * uLean)));
      p.y = uv.y * uHt * (0.75 + 0.5 * n + 0.3 * uSurge);
      p.x += uv.y * uHt * (0.15 + 0.55 * uLean + 0.35 * uSurge) + (n - 0.5) * 0.4 * uv.y;
      vec4 wp = world * vec4(p, 1.0);
      vW = wp.xyz;
      vec4 mvPosition = view * wp;
      vFogDepth = -mvPosition.z;
      gl_Position = projection * mvPosition;
    }
  `;

  Effect.ShadersStore['FrontCurtainFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uLean;
    uniform float uSurge;
    varying vec2 vUv;
    varying vec3 vW;
    ${GLSL_UMBRAL}
    ${GLSL_FOG_FRAG_DECL}
    void main(void){
      float boil = fxNoise(vec2(vW.z * 1.2, vUv.y * 3.0 - uTime * (1.2 + 3.0 * uLean)));
      float top = 1.0 - smoothstep(0.55 + 0.3 * boil, 1.0, vUv.y);
      vec3 c = uInkCol * 1.1 + uRimCol * (0.25 + 0.6 * uLean) * smoothstep(0.4, 0.9, boil) * (1.0 - vUv.y);
      gl_FragColor = vec4(c, top * (0.82 + 0.15 * uLean));
      ${GLSL_FOG_FRAG_APPLY}
    }
  `;

  // --- LampWards (merged)
  Effect.ShadersStore['LampWardsVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec3 aLocR;
    uniform mat4 world;
    uniform mat4 view;
    uniform mat4 projection;
    varying vec2 vL;
    varying float vR;
    varying float vFogDepth;
    void main(void){
      vL = aLocR.xy;
      vR = aLocR.z;
      vec4 wp = world * vec4(position, 1.0);
      vec4 mvPosition = view * wp;
      vFogDepth = -mvPosition.z;
      gl_Position = projection * mvPosition;
    }
  `;

  Effect.ShadersStore['LampWardsFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uOn;
    uniform vec3 uWard;
    varying vec2 vL;
    varying float vR;
    ${GLSL_UMBRAL}
    ${GLSL_FOG_FRAG_DECL}
    void main(void){
      float d = length(vL);
      float x = d - vR;
      float band = exp(-x * x / 0.02) * 0.8;
      float stroke = exp(-pow(x - 0.24, 2.0) / 0.006) * 0.55;
      float fill = (1.0 - smoothstep(vR - 0.6, vR, d)) * 0.10;
      float a = atan(vL.y, vL.x);
      float tick = step(0.78, fract(a / 6.2831853 * 16.0 + uTime * 0.03)) * exp(-pow(x + 0.35, 2.0) / 0.01) * 0.45;
      vec3 wc = uWard * (0.75 + 0.35 * band);
      wc = mix(wc, vec3(0.12, 0.08, 0.05), stroke / max(0.001, band + stroke));
      gl_FragColor = vec4(wc, clamp(band + fill + tick + stroke, 0.0, 0.9) * uOn);
      ${GLSL_FOG_FRAG_APPLY}
    }
  `;

  // --- LeafFall (GL_POINTS)
  Effect.ShadersStore['LeafFallVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute float aS;
    uniform mat4 view;
    uniform mat4 projection;
    uniform float uTime;
    uniform vec4 uC;
    uniform float uOn;
    uniform float uPx;
    varying float vA;
    varying float vS;
    float hh(float x){ return fract(sin(x * 78.233) * 43758.5); }
    void main(void){
      float t = fract(aS * 7.0 + uTime / 2.6);
      float a = hh(aS) * 6.2831;
      float rr = sqrt(hh(aS + 1.3)) * uC.z;
      vec3 p = vec3(
        uC.x + cos(a) * rr + sin(uTime * 2.0 + aS * 30.0) * 0.4 * (1.0 - t),
        uC.w + 7.0 * (1.0 - t),
        uC.y + sin(a) * rr
      );
      vec4 mv = view * vec4(p, 1.0);
      gl_Position = projection * mv;
      gl_PointSize = clamp(uPx / max(1.0, -mv.z) * 6.0, 0.0, 128.0);
      vA = uOn * smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.85, 1.0, t));
      vS = aS;
    }
  `;

  Effect.ShadersStore['LeafFallFragmentShader'] = /* glsl */ `
    precision highp float;
    varying float vA;
    varying float vS;
    void main(void){
      if (vA < 0.001) discard;
      vec2 q = gl_PointCoord - 0.5;
      float c = cos(vS * 40.0), s = sin(vS * 40.0);
      q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
      if (q.x * q.x * 9.0 + q.y * q.y * 2.6 > 0.25 * 2.6 * 0.5 * 2.0) discard;
      vec3 col = mix(vec3(0.72, 0.86, 0.5), vec3(1.0, 0.78, 0.55), step(0.6, fract(vS * 13.0)));
      gl_FragColor = vec4(col, vA);
    }
  `;

  // --- BlackTwin trailing smoke (GL_POINTS)
  Effect.ShadersStore['BlackTwinSmokeVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute float aS;
    uniform mat4 worldView;
    uniform mat4 projection;
    uniform float uTime;
    uniform vec2 uV;
    uniform float uR;
    uniform float uPx;
    varying float vA;
    float hh(float x){ return fract(sin(x * 57.31) * 43758.5); }
    void main(void){
      float t = fract(aS * 5.0 + uTime / 3.0);
      vec2 back = -normalize(uV + vec2(1e-4));
      vec3 p = vec3(back.x, 0.0, back.y) * (uR * 0.6 + t * uR * 2.2)
        + vec3((hh(aS) - 0.5) * uR, (hh(aS + 2.0) - 0.4) * uR * 0.5 + t * 1.5, (hh(aS + 4.0) - 0.5) * uR);
      vec4 mv = worldView * vec4(p, 1.0);
      gl_Position = projection * mv;
      gl_PointSize = clamp(uPx * (0.6 + t) / max(1.0, -mv.z) * 6.0, 0.0, 128.0);
      vA = (1.0 - t) * 0.55;
    }
  `;

  Effect.ShadersStore['BlackTwinSmokeFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform vec3 uInkCol;
    varying float vA;
    void main(void){
      vec2 q = gl_PointCoord - 0.5;
      float d = dot(q, q);
      if (d > 0.25) discard;
      gl_FragColor = vec4(uInkCol * 1.6, vA * (1.0 - d * 4.0));
    }
  `;
}

// ========================================================================= MaterialPluginBase Plugins

/** Red evil-sun rim on Foto's ground light ring (StandardMaterial or PBRMaterial). */
export class FotoRingEvilPlugin extends MaterialPluginBase {
  evil = 0;
  private _timeRef: { value: number };
  private readonly _isPBR: boolean;

  constructor(material: Material, timeRef: { value: number } = { value: 0 }) {
    super(material, 'LumenFotoRingEvil', 220, { LUMEN_FOTO_RING: true });
    this._timeRef = timeRef;
    this._isPBR = material instanceof PBRMaterial;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    const t = target as FotoRingEvilPlugin;
    t.evil = this.evil;
    t._timeRef = this._timeRef;
  }

  override getClassName(): string {
    return 'FotoRingEvilPlugin';
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uFotoEvil', size: 1, type: 'float' },
        { name: 'uFotoTime', size: 1, type: 'float' },
      ],
      fragment: /* glsl */ `
        #ifdef LUMEN_FOTO_RING
          uniform float uFotoEvil;
          uniform float uFotoTime;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uFotoEvil', this.evil);
    uniformBuffer.updateFloat('uFotoTime', this._timeRef.value);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    if (this._isPBR) {
      return {
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: /* glsl */ `
          #ifdef LUMEN_FOTO_RING
            #ifdef ALBEDO
              vec2 _fxUv = vAlbedoUV;
            #elif defined(EMISSIVE)
              vec2 _fxUv = vEmissiveUV;
            #else
              vec2 _fxUv = vec2(0.5);
            #endif
            float _fxD = length(_fxUv - 0.5) * 2.0;
            float _fxR = smoothstep(0.84, 0.9, _fxD) * (1.0 - smoothstep(0.95, 1.0, _fxD)) * uFotoEvil * (0.8 + 0.2 * sin(uFotoTime * 9.0));
            finalEmissive = mix(finalEmissive, vec3(1.0, 0.1, 0.18), _fxR);
            alpha = max(alpha, _fxR * 0.95);
          #endif
        `,
      };
    }
    return {
      CUSTOM_FRAGMENT_BEFORE_FOG: /* glsl */ `
        #ifdef LUMEN_FOTO_RING
          #ifdef EMISSIVE
            vec2 _fxUv = vEmissiveUV;
          #elif defined(DIFFUSE)
            vec2 _fxUv = vDiffuseUV;
          #elif defined(OPACITY)
            vec2 _fxUv = vOpacityUV;
          #else
            vec2 _fxUv = vec2(0.5);
          #endif
          float _fxD = length(_fxUv - 0.5) * 2.0;
          float _fxR = smoothstep(0.84, 0.9, _fxD) * (1.0 - smoothstep(0.95, 1.0, _fxD)) * uFotoEvil * (0.8 + 0.2 * sin(uFotoTime * 9.0));
          color.rgb = mix(color.rgb, vec3(1.0, 0.1, 0.18), _fxR);
          color.a = max(color.a, _fxR * 0.95);
        #endif
      `,
    };
  }
}

/** World-space evil-sun ground tint plugin (24x24 RGBA RawTexture + organic warp + diagonal incoming hatch). */
export class EvilTintMaterialPlugin extends MaterialPluginBase {
  uni: EvilTintUniforms;
  private readonly _poolOnly: boolean;

  constructor(material: Material, uni?: EvilTintUniforms, poolOnly = false) {
    super(
      material,
      'LumenEvilTint',
      230,
      poolOnly ? { LUMEN_EVIL_TINT: true, LUMEN_LANTERN_POOL_ONLY: true } : { LUMEN_EVIL_TINT: true }
    );
    this.uni = uni as EvilTintUniforms;
    this._poolOnly = poolOnly;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    (target as EvilTintMaterialPlugin).uni = this.uni;
  }

  override getClassName(): string {
    return 'EvilTintMaterialPlugin';
  }

  override getSamplers(samplers: string[]): void {
    if (!this._poolOnly) samplers.push('uEvilTex');
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uEvilRect', size: 4, type: 'vec4' },
        { name: 'uEvilTime', size: 1, type: 'float' },
        { name: 'uEvilSoft', size: 1, type: 'float' },
        { name: 'uWaveMeta', size: 4, type: 'vec4' },
        { name: 'uWaveParams', size: 4, type: 'vec4' },
        { name: 'uWaveExtra', size: 4, type: 'vec4' },
        { name: 'uShadeLamp0', size: 4, type: 'vec4' },
        { name: 'uShadeLamp1', size: 4, type: 'vec4' },
        { name: 'uShadeLamp2', size: 4, type: 'vec4' },
        { name: 'uShadeLamp3', size: 4, type: 'vec4' },
        { name: 'uShadeLamp4', size: 4, type: 'vec4' },
        { name: 'uShadeLamp5', size: 4, type: 'vec4' },
        { name: 'uShadeLamp6', size: 4, type: 'vec4' },
        { name: 'uShadeLamp7', size: 4, type: 'vec4' },
        { name: 'uLanternPool', size: 4, type: 'vec4' },
        { name: 'uLanternPoolColor', size: 4, type: 'vec4' },
        { name: 'uLanternPoolMeta', size: 4, type: 'vec4' },
      ],
      fragment: /* glsl */ `
        #ifdef LUMEN_EVIL_TINT
          uniform vec4 uEvilRect;
          uniform float uEvilTime;
          uniform float uEvilSoft;
          uniform vec4 uWaveMeta;
          uniform vec4 uWaveParams;
          uniform vec4 uWaveExtra;
          uniform vec4 uShadeLamp0;
          uniform vec4 uShadeLamp1;
          uniform vec4 uShadeLamp2;
          uniform vec4 uShadeLamp3;
          uniform vec4 uShadeLamp4;
          uniform vec4 uShadeLamp5;
          uniform vec4 uShadeLamp6;
          uniform vec4 uShadeLamp7;
          uniform vec4 uLanternPool;
          uniform vec4 uLanternPoolColor;
          uniform vec4 uLanternPoolMeta;
        #endif
      `,
    };
  }

  override bindForSubMesh(
    uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh
  ): void {
    uniformBuffer.updateVector4('uEvilRect', this.uni.uEvilRect.value);
    uniformBuffer.updateFloat('uEvilTime', this.uni.uEvilTime.value);
    uniformBuffer.updateFloat('uEvilSoft', this.uni.uEvilSoft.value);
    uniformBuffer.updateVector4('uWaveMeta', this.uni.uWaveMeta.value);
    uniformBuffer.updateVector4('uWaveParams', this.uni.uWaveParams.value);
    uniformBuffer.updateVector4('uWaveExtra', this.uni.uWaveExtra.value);
    const lps = this.uni.uShadeLamps.value;
    uniformBuffer.updateVector4('uShadeLamp0', lps[0]);
    uniformBuffer.updateVector4('uShadeLamp1', lps[1]);
    uniformBuffer.updateVector4('uShadeLamp2', lps[2]);
    uniformBuffer.updateVector4('uShadeLamp3', lps[3]);
    uniformBuffer.updateVector4('uShadeLamp4', lps[4]);
    uniformBuffer.updateVector4('uShadeLamp5', lps[5]);
    uniformBuffer.updateVector4('uShadeLamp6', lps[6]);
    uniformBuffer.updateVector4('uShadeLamp7', lps[7]);
    uniformBuffer.updateVector4('uLanternPool', this.uni.uLanternPool.value);
    uniformBuffer.updateVector4('uLanternPoolColor', this.uni.uLanternPoolColor.value);
    uniformBuffer.updateVector4('uLanternPoolMeta', this.uni.uLanternPoolMeta.value);
    if (!this._poolOnly) {
      const effect = subMesh.effect;
      if (effect) {
        effect.setTexture('uEvilTex', this.uni.uEvilTex.value);
      }
    }
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    const isPBR =
      this._material instanceof PBRMaterial || this._material?.getClassName?.() === 'PBRMaterial';
    const colorVar = isPBR ? 'surfaceAlbedo' : 'baseColor.rgb';
    const hook = isPBR ? 'CUSTOM_FRAGMENT_BEFORE_LIGHTS' : 'CUSTOM_FRAGMENT_UPDATE_DIFFUSE';
    const poolHook = isPBR ? 'CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION' : 'CUSTOM_FRAGMENT_BEFORE_FOG';
    const poolBlock = isPBR
      ? /* glsl */ `
        #ifdef LUMEN_EVIL_TINT
          if (uLanternPool.z > 0.001) {
            float lpUp = smoothstep(0.45, 0.62, geometricNormalW.y);
            float lpVert = 1.0 - smoothstep(2.0, 3.2, abs(vPositionW.y - uLanternPool.w));
            float lpMask = lpUp * lpVert;
            if (lpMask > 0.001) {
              float lpD = length(vPositionW.xz - uLanternPool.xy);
              float lpR = uLanternPool.z;
              float lpRing = smoothstep(lpR - 0.30, lpR - 0.16, lpD) * (1.0 - smoothstep(lpR - 0.06, lpR + 0.06, lpD));
              float lpDisc = 1.0 - smoothstep(lpR - 0.30, lpR - 0.10, lpD);
              float lpAlpha = clamp(max(lpRing * uLanternPoolColor.a, lpDisc * uLanternPoolMeta.x), 0.0, 0.85) * lpMask;
              if (lpAlpha > 0.001) {
                finalDiffuse *= (1.0 - lpAlpha);
                finalAmbient *= (1.0 - lpAlpha);
                finalEmissive += uLanternPoolColor.rgb * lpAlpha;
              }
            }
          }
        #endif
      `
      : /* glsl */ `
        #ifdef LUMEN_EVIL_TINT
          if (uLanternPool.z > 0.001) {
            #ifdef NORMAL
              float lpUp = smoothstep(0.45, 0.62, normalize(vNormalW).y);
            #else
              float lpUp = 1.0;
            #endif
            float lpVert = 1.0 - smoothstep(2.0, 3.2, abs(vPositionW.y - uLanternPool.w));
            float lpMask = lpUp * lpVert;
            if (lpMask > 0.001) {
              float lpD = length(vPositionW.xz - uLanternPool.xy);
              float lpR = uLanternPool.z;
              float lpRing = smoothstep(lpR - 0.30, lpR - 0.16, lpD) * (1.0 - smoothstep(lpR - 0.06, lpR + 0.06, lpD));
              float lpDisc = 1.0 - smoothstep(lpR - 0.30, lpR - 0.10, lpD);
              float lpAlpha = clamp(max(lpRing * uLanternPoolColor.a, lpDisc * uLanternPoolMeta.x), 0.0, 0.85) * lpMask;
              if (lpAlpha > 0.001) {
                vec3 lpSrgb = pow(max(uLanternPoolColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));
                color.rgb = mix(color.rgb, lpSrgb, lpAlpha);
              }
            }
          }
        #endif
      `;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: /* glsl */ `
        #if defined(LUMEN_EVIL_TINT) && !defined(LUMEN_LANTERN_POOL_ONLY)
          uniform sampler2D uEvilTex;
          float fxHash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }
          float fxNoise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(fxHash21(i), fxHash21(i + vec2(1.0, 0.0)), u.x),
              mix(fxHash21(i + vec2(0.0, 1.0)), fxHash21(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          float lampGapOne(vec2 p, vec4 L) {
            return L.z > 0.0 ? length(p - L.xy) - L.z : 100.0;
          }
        #endif
      `,
      [hook]: /* glsl */ `
        #if defined(LUMEN_EVIL_TINT) && !defined(LUMEN_LANTERN_POOL_ONLY)
          {
            vec3 vFxW = vPositionW;
            // Golden Lamp sanctuary cutout (keeps all shade & burn cleanly outside every Lamp ring)
            float lg = 100.0;
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp0));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp1));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp2));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp3));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp4));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp5));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp6));
            lg = min(lg, lampGapOne(vFxW.xz, uShadeLamp7));
            float lampClear = smoothstep(-0.12, 0.72, lg);

            if (uWaveMeta.w > 0.001) {
              // === UNIFIED 60 FPS DUAL-SUN GROUND SHADE & CREEPING ANTI-SUN WAVE ===
              vec2 rel = vFxW.xz - uWaveMeta.xy;
              vec2 sw = uWaveParams.yz;
              float sDot = dot(rel, sw);
              // Subtle organic creeping ripple along the advancing Anti-Sun wavefront
              float n1 = fxNoise2(vFxW.xz * 0.16 - sw * (uEvilTime * 0.55));
              float n2 = fxNoise2(vFxW.xz * 0.42 - sw * (uEvilTime * 1.15) + vec2(n1 * 1.6));
              float ripple = (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.05;
              float lp = uWaveParams.x - sDot * uWaveMeta.z + ripple;

              float domBin = -sin(lp);
              float domF8 = clamp((-8.2 * sin(lp * 2.0 + 1.570796) - 5.5 * sin(lp)) / 10.5, -1.0, 1.0);
              float dAz = -13.0 * cos(lp + 0.35) - 13.0 * cos(lp);
              float dEl = -7.8 * sin(lp - 0.15) - 4.2 * sin(lp);
              float prox = clamp(1.15 - length(vec2(dAz, dEl)) / 15.0, 0.0, 1.0);
              float domEcl = max(-sin(lp), prox * 0.92);
              float dom = mix(mix(domBin, domF8, uWaveParams.w), domEcl, uWaveExtra.x);
              float anti = smoothstep(0.20, 0.60, dom) * uWaveMeta.w * lampClear;

              // Live 60 FPS analytical shadow field (R = live cloud+object shade, G = +2.0s future shade)
              vec2 fuv = (vFxW.xz - uEvilRect.xy) / max(0.001, uEvilRect.z);
              float inBox = smoothstep(0.0, 0.09, fuv.x) * (1.0 - smoothstep(0.91, 1.0, fuv.x))
                * smoothstep(0.0, 0.09, fuv.y) * (1.0 - smoothstep(0.91, 1.0, fuv.y))
                * uEvilRect.w;
              // Phone pass: tent-filtered 5-tap read of the 1.5 m field so shade reads as one smooth
              // soft-edged shape instead of a bilinear grid of cells (visual only; drain logic is CPU-side).
              float tx = max(uWaveExtra.y, 0.0001) * 0.85;
              vec2 fc = clamp(fuv, 0.0, 1.0);
              vec4 fieldSample = (texture2D(uEvilTex, fc) * 0.32
                + texture2D(uEvilTex, clamp(fc + vec2(-tx, -tx), 0.0, 1.0)) * 0.17
                + texture2D(uEvilTex, clamp(fc + vec2(tx, -tx), 0.0, 1.0)) * 0.17
                + texture2D(uEvilTex, clamp(fc + vec2(-tx, tx), 0.0, 1.0)) * 0.17
                + texture2D(uEvilTex, clamp(fc + vec2(tx, tx), 0.0, 1.0)) * 0.17) * inBox;
              float objShade = fieldSample.r * lampClear;
              float dew = clamp(uWaveExtra.z, 0.0, 1.0);
              float soonShade = fieldSample.g * lampClear;
              float cloudOnly = fieldSample.b * lampClear;

              // 1) Smooth gliding cloud shadows across the valley floor (frustum-free, 100% locked to moving clouds & physics!)
              if (cloudOnly > 0.015) {
                vec3 cloudTint = ${colorVar} * vec3(0.24, 0.27, 0.40);
                ${colorVar} = mix(${colorVar}, cloudTint, clamp(cloudOnly * 0.82, 0.0, 0.82));
              }

              // 1b) Subtle cool ambient-shade reinforcement inside analytical object shadows (grounds non-mesh occluders
              //     like westEscarpment and adds cool sky-bounce depth without softening crisp PCF shadow edges)
              float objOnly = max(0.0, objShade - cloudOnly);
              if (objOnly > 0.12) {
                float coreK = smoothstep(0.18, 0.72, objOnly) * (1.0 - anti * 0.5);
                vec3 coolShade = ${colorVar} * vec3(0.48, 0.54, 0.68);
                ${colorVar} = mix(${colorVar}, coolShade, clamp(coreK * 0.24, 0.0, 0.24));
              }

              // 1c) Golden Dew only: the warm grade washes shade toward gold, so draining shade gets one gentle tell:
              //     a soft cool blue-grey (slightly desaturated, slightly darker) that fades in over a wide range so it
              //     reads as natural cool shadow, never a coloured patch. Visual only.
              if (dew > 0.001) {
                float drainK = smoothstep(0.02, 0.22, objShade); // was (0.15, 0.80): in the meadow the field reads only ~0.1-0.3, so the tell barely showed
                float lum = dot(${colorVar}, vec3(0.30, 0.59, 0.11));
                // Sentinel D3 (cycle 2): measured on the FINAL pixels the previous tint (b well above g, 0.50/0.80/1.34) went mauve once the violet
                // vignette sat on top. Now a desaturating steel-grey (r < g, b about g): the contrast comes from luminance and desaturation, not hue.
                // Pink flowers (b and r both above g) are guarded so they stay pink.
                vec3 cool = mix(${colorVar}, vec3(lum) * vec3(0.66, 0.93, 1.00), 0.85) * 0.86
                  + vec3(0.006, 0.020, 0.032);
                float pink = smoothstep(0.12, 0.35, min(${colorVar}.r - ${colorVar}.g, ${colorVar}.b - ${colorVar}.g) / (lum + 0.03));
                ${colorVar} = mix(${colorVar}, cool, clamp(drainK * 0.95 * dew, 0.0, 0.88) * (1.0 - pink));
              }

              // 2) Delicate gliding motion-telegraph ribbon showing where moving cloud/object shadows arrive in 2s!
              float incoming = clamp((soonShade - objShade) * 1.45, 0.0, 1.0);
              if (incoming > 0.05) {
                float glide = 0.55 + 0.45 * sin(dot(vFxW.xz, sw) * 1.4 - uEvilTime * 4.5 + n2 * 3.0);
                vec3 teleCol = mix(vec3(0.32, 0.34, 0.58), vec3(0.62, 0.44, 0.88), anti);
                ${colorVar} = mix(${colorVar}, teleCol, clamp(incoming * 0.28 * glide, 0.0, 0.32));
              }

              // 3) Creeping purple Anti-Sun twilight wave + luminous amethyst leading edge so you watch it roll across the valley!
              if (anti > 0.01) {
                float front = smoothstep(0.02, 0.32, anti) * (1.0 - smoothstep(0.34, 0.82, anti));
                float wisp = 0.68 + 0.32 * sin(sDot * 0.85 - uEvilTime * 3.6 + n2 * 4.5);
                vec3 twilight = ${colorVar} * vec3(0.56, 0.38, 0.80) + vec3(0.055, 0.014, 0.105);
                ${colorVar} = mix(${colorVar}, twilight, clamp(anti * 0.56, 0.0, 0.58));
                vec3 frontCol = vec3(0.76, 0.36, 1.08);
                ${colorVar} = mix(${colorVar}, frontCol, clamp(front * wisp * 0.42, 0.0, 0.42));
              }

              // 4) SEARING SHADE BURN (3x): ignites STRICTLY inside real object/cloud shadows when the creeping purple wave hits them!
              float burn = smoothstep(0.16, 0.54, objShade) * smoothstep(0.18, 0.52, anti);
              if (burn > 0.02) {
                float cA = fxNoise2(vFxW.xz * 1.15 + vec2(uEvilTime * 0.48, -uEvilTime * 0.42));
                float cB = fxNoise2(vFxW.xz * 2.45 - vec2(uEvilTime * 0.68, uEvilTime * 0.36) + vec2(cA * 1.7));
                float crack = smoothstep(0.38, 0.68, cB) * (0.76 + 0.24 * sin(uEvilTime * 5.8 + cA * 9.0));
                float bRim = smoothstep(0.06, 0.36, burn) * (1.0 - smoothstep(0.45, 0.90, burn));
                vec3 darkCore = vec3(0.06, 0.02, 0.11);
                vec3 sear = mix(vec3(0.95, 0.14, 0.48), vec3(1.55, 0.28, 0.22), crack);
                ${colorVar} = mix(${colorVar}, darkCore, clamp(burn * 0.65, 0.0, 0.68));
                ${colorVar} = mix(${colorVar}, sear, clamp((crack * 0.72 + bRim * 0.62) * burn, 0.0, 0.86));
              }
            } else if (uEvilRect.w > 0.001) {
              // Legacy non-binary evil-sun ground tint fallback
              vec2 jit = vec2(
                sin(vFxW.x * 1.7 + vFxW.z * 0.9) + sin(vFxW.z * 2.3 - vFxW.x * 0.6),
                sin(vFxW.z * 1.9 + vFxW.x * 1.1) + sin(vFxW.x * 2.9 - vFxW.z * 0.7)
              ) * 0.28 * uEvilSoft;
              vec2 euv = (vFxW.xz + jit - uEvilRect.xy) / uEvilRect.z;
              vec4 texel = texture2D(uEvilTex, euv)
                * step(0.0, euv.x) * step(euv.x, 1.0)
                * step(0.0, euv.y) * step(euv.y, 1.0)
                * uEvilRect.w;
              float evilAmt = smoothstep(0.25, 0.4, texel.r) * (0.55 + 0.45 * texel.r);
              float soonAmt = texel.g * (1.0 - smoothstep(0.1, 0.3, texel.r));
              float soonEdge = smoothstep(0.08, 0.45, soonAmt) * (1.0 - smoothstep(0.55, 0.92, soonAmt));
              float flicker = 0.6 + 0.4 * sin(uEvilTime * 7.0 + vFxW.x * 0.9 + vFxW.z * 0.7);
              float hatch = step(0.62, fract((vFxW.x + vFxW.z) * 0.9 - uEvilTime * 0.6));
              float luma = dot(${colorVar}, vec3(0.3, 0.59, 0.11));
              vec3 tintCol = vec3(0.95, 0.26, 0.55) * (0.45 + 0.7 * luma);
              tintCol = mix(tintCol, ${colorVar} * vec3(0.55, 0.34, 0.82) + vec3(0.09, 0.015, 0.13), uEvilSoft);
              float pulse = 1.0 - uEvilSoft * 0.18 * (0.5 + 0.5 * sin(vFxW.x * 0.45 + 1.3 * sin(vFxW.z * 0.37)));
              ${colorVar} = mix(
                ${colorVar},
                tintCol,
                clamp((evilAmt * 0.62 + (soonEdge * 0.5 + soonAmt * (0.16 + 0.24 * hatch)) * flicker) * pulse, 0.0, 0.75)
              );
            }
          }
        #endif
      `,
      [poolHook]: poolBlock,
    };
  }
}

/** Vertex slat-pivot plugin for Louvre_Span_Slats (8 slats at 0.5 m pitch, open + pre-open rattle). */
export class LouvreSlatPlugin extends MaterialPluginBase {
  open = 0;
  rattle = 0;
  private _timeRef: { value: number };

  constructor(material: Material, timeRef: { value: number } = { value: 0 }) {
    super(material, 'LumenLouvreSlat', 215, { LUMEN_LOUVRE: true });
    this._timeRef = timeRef;
    this._enable(true);
  }

  override copyTo(target: MaterialPluginBase): void {
    const t = target as LouvreSlatPlugin;
    t.open = this.open;
    t.rattle = this.rattle;
    t._timeRef = this._timeRef;
  }

  override getClassName(): string {
    return 'LouvreSlatPlugin';
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uLouvreOpen', size: 1, type: 'float' },
        { name: 'uLouvreRat', size: 1, type: 'float' },
        { name: 'uLouvreTime', size: 1, type: 'float' },
      ],
      vertex: /* glsl */ `
        #ifdef LUMEN_LOUVRE
          uniform float uLouvreOpen;
          uniform float uLouvreRat;
          uniform float uLouvreTime;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uLouvreOpen', this.open);
    uniformBuffer.updateFloat('uLouvreRat', this.rattle);
    uniformBuffer.updateFloat('uLouvreTime', this._timeRef.value);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'vertex') return null;
    return {
      CUSTOM_VERTEX_UPDATE_POSITION: /* glsl */ `
        #ifdef LUMEN_LOUVRE
          {
            float _lk = floor((positionUpdated.z + 2.0) / 0.5);
            float _lpz = -1.75 + 0.5 * _lk;
            float _lang = uLouvreOpen * 1.35 + uLouvreRat * (0.07 + 0.05 * sin(uLouvreTime * 38.0 + _lk * 1.7));
            float _lc = cos(_lang), _ls = sin(_lang);
            vec2 _lq = vec2(positionUpdated.z - _lpz, positionUpdated.y);
            positionUpdated.z = _lpz + _lc * _lq.x - _ls * _lq.y;
            positionUpdated.y = _ls * _lq.x + _lc * _lq.y;
          }
        #endif
      `,
      CUSTOM_VERTEX_UPDATE_NORMAL: /* glsl */ `
        #ifdef LUMEN_LOUVRE
          {
            float _lnk = floor((position.z + 2.0) / 0.5);
            float _lnang = uLouvreOpen * 1.35 + uLouvreRat * 0.07;
            float _lnc = cos(_lnang), _lns = sin(_lnang);
            vec2 _ln = vec2(_lnc * normalUpdated.z - _lns * normalUpdated.y, _lns * normalUpdated.z + _lnc * normalUpdated.y);
            normalUpdated.z = _ln.x;
            normalUpdated.y = _ln.y;
          }
        #endif
      `,
    };
  }
}

RegisterClass('BABYLON.FotoRingEvilPlugin', FotoRingEvilPlugin);
RegisterClass('BABYLON.EvilTintMaterialPlugin', EvilTintMaterialPlugin);
RegisterClass('BABYLON.LouvreSlatPlugin', LouvreSlatPlugin);

// ========================================================================= FxKit Class

interface ManagedShaderEntry {
  mat: ShaderMaterial;
  sync: () => void;
  disposed: boolean;
}

export class FxKit {
  readonly scene: Scene;
  readonly quality: string;
  readonly base: string;
  readonly low: boolean;
  readonly time: { value: number };
  readonly tex: Record<string, BaseTexture>;
  readonly umbral: UmbralUniforms;

  private readonly _tick: Array<(dt: number, camera?: any) => void> = [];
  private readonly _managedShaders: ManagedShaderEntry[] = [];
  private readonly _lampsFlat: number[] = new Array(32).fill(0);
  private readonly _blankTex: RawTexture;
  private readonly _fogCol = new Color3();
  private readonly _fogRange = new Vector2(1e9, 2e9);
  private _cool: Color3 | null = null;
  private _flatSeq = 0;

  constructor(scene: Scene, o: FxKitOptions = {}) {
    registerCoreShaders();
    this.scene = scene;
    this.quality = o.quality ?? 'high';
    this.base = o.base ?? 'assets/v7/';
    this.low = this.quality !== 'high';
    this.time = { value: 0 };
    this.tex = {};

    // 1x1 blank RGBA texture so uInk sampler is always bound even before umbral_ink.webp loads
    this._blankTex = RawTexture.CreateRGBATexture(
      new Uint8Array([0, 0, 0, 255]),
      1,
      1,
      scene,
      false,
      false,
      Texture.NEAREST_SAMPLINGMODE
    );

    this.umbral = {
      uTime: this.time,
      uInkCol: { value: hexToLinearColor3(0x0e0a1c) },
      uRimCol: { value: hexToLinearColor3(0xbeb5e0) },
      uInk: { value: null },
      uHasInk: { value: 0 },
      uPulse: { value: 0 },
      uSwell: { value: 0 },
      uLamps: { value: Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0)) },
    };

    // Sync all managed ShaderMaterials right before each frame renders
    scene.onBeforeRenderObservable.add(() => {
      this._syncAllShaders();
    });
  }

  private _updateFogUniforms(): void {
    const s = this.scene;
    if (s.fogMode === Scene.FOGMODE_LINEAR) {
      s.fogColor.toLinearSpaceToRef(this._fogCol);
      this._fogRange.set(s.fogStart, s.fogEnd);
    } else {
      this._fogCol.set(0, 0, 0);
      this._fogRange.set(1e9, 2e9);
    }
  }

  private _syncAllShaders(): void {
    this._updateFogUniforms();
    for (let i = this._managedShaders.length - 1; i >= 0; i--) {
      const entry = this._managedShaders[i];
      if (entry.disposed) {
        this._managedShaders.splice(i, 1);
      } else {
        entry.sync();
      }
    }
  }

  private _registerShader(mat: ShaderMaterial, sync: () => void): void {
    sync();
    const entry: ManagedShaderEntry = { mat, sync, disposed: false };
    mat.onDisposeObservable.add(() => {
      entry.disposed = true;
    });
    this._managedShaders.push(entry);
  }

  private _syncUmbralOn(mat: ShaderMaterial, swellRef: { value: number } = this.umbral.uSwell, withFog = true): void {
    const U = this.umbral;
    mat.setFloat('uTime', U.uTime.value);
    mat.setColor3('uInkCol', U.uInkCol.value);
    mat.setColor3('uRimCol', U.uRimCol.value);
    mat.setTexture('uInk', U.uInk.value || this._blankTex);
    mat.setFloat('uHasInk', U.uHasInk.value);
    mat.setFloat('uPulse', U.uPulse.value);
    mat.setFloat('uSwell', swellRef.value);
    mat.setArray4('uLamps', this._lampsFlat);
    if (withFog) {
      mat.setColor3('uFogColor', this._fogCol);
      mat.setVector2('uFogRange', this._fogRange);
    }
  }

  /** Optional: load Neon textures (umbral_ink, counter_sun_corona, sun_flame). Procedural fallback if missing. */
  async load(names: string[] = ['umbral_ink', 'counter_sun_corona', 'sun_flame']): Promise<this> {
    await Promise.all(
      names.map(
        (n) =>
          new Promise<void>((resolve) => {
            const url = `${this.base}${n}.webp`;
            const t = new Texture(
              url,
              this.scene,
              false,
              true,
              Texture.TRILINEAR_SAMPLINGMODE,
              () => {
                t.gammaSpace = n !== 'umbral_ink';
                if (n === 'umbral_ink') {
                  t.wrapU = Texture.WRAP_ADDRESSMODE;
                  t.wrapV = Texture.WRAP_ADDRESSMODE;
                  this.umbral.uInk.value = t;
                  this.umbral.uHasInk.value = 1;
                }
                this.tex[n] = t;
                resolve();
              },
              () => {
                t.dispose();
                resolve();
              }
            );
          })
      )
    );
    return this;
  }

  /** Set up to 8 nearest lamp wards cut out of every umbral surface. */
  setLamps(lamps: LampInput[] | null | undefined, cx = 0, cz = 0): void {
    const L: [number, number, number][] = (lamps || []).map((l) =>
      Array.isArray(l) ? l : [l.pos.x, l.pos.z, l.r ?? 4.5]
    );
    if (L.length > 8) {
      L.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz));
    }
    const arr = this.umbral.uLamps.value;
    for (let i = 0; i < 8; i++) {
      const l = L[i];
      if (l) {
        arr[i].set(l[0], l[1], l[2], 0);
        this._lampsFlat[i * 4] = l[0];
        this._lampsFlat[i * 4 + 1] = l[1];
        this._lampsFlat[i * 4 + 2] = l[2];
        this._lampsFlat[i * 4 + 3] = 0;
      } else {
        arr[i].set(0, 0, 0, 0);
        this._lampsFlat[i * 4] = 0;
        this._lampsFlat[i * 4 + 1] = 0;
        this._lampsFlat[i * 4 + 2] = 0;
        this._lampsFlat[i * 4 + 3] = 0;
      }
    }
  }

  /** Set shader clock directly (deterministic testing / time jumps). */
  setTime(t: number): void {
    this.time.value = t;
  }

  /** Three-tier grey ladder: cool hemi fill x1.45, sun x0.91. */
  liftShade(hemi: { intensity: number } | null | undefined, sun: { intensity: number } | null | undefined, k = 1): void {
    if (hemi) hemi.intensity *= 1 + 0.45 * k;
    if (sun) sun.intensity *= 1 - 0.09 * k;
  }

  update(dt: number, camera?: any): void {
    this.time.value += dt;
    for (let i = 0; i < this._tick.length; i++) {
      this._tick[i](dt, camera);
    }
  }

  private _canvasTex(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, name = 'dyn'): DynamicTexture {
    const dt = new DynamicTexture(name, { width: size, height: size }, this.scene, true);
    const ctx = dt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, size, size);
    draw(ctx, size);
    dt.update();
    dt.hasAlpha = true;
    return dt;
  }

  private _glow(): BaseTexture {
    if (this.tex._glow) return this.tex._glow;
    const t = this._canvasTex(
      64,
      (g, s) => {
        const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, s, s);
      },
      'fx_glow'
    );
    this.tex._glow = t;
    return t;
  }

  // =============================================================== A1 umbral walls
  umbralBand(rects: UmbralBandRect[], o: UmbralBandOptions = {}): UmbralBandHandle {
    const y0 = o.y ?? 0;
    const h = o.h ?? 0.12;
    const vh = o.veil ?? 1.5;
    const gAt = o.groundAt || null;

    const P: number[] = [];
    const OUT: number[] = [];
    const LOC: number[] = [];
    const UP: number[] = [];
    const IDX: number[] = [];
    const VP: number[] = [];
    const VOUT: number[] = [];
    const VUP: number[] = [];
    const VIDX: number[] = [];
    const MOTE: number[] = [];
    const WIN: number[] = [];
    const VWIN: number[] = [];
    const MWIN: number[] = [];

    const pushV = (
      arrP: number[],
      arrO: number[],
      arrU: number[],
      x: number,
      y: number,
      z: number,
      ox: number,
      oz: number,
      up: number
    ) => {
      arrP.push(x, y, z);
      arrO.push(ox, oz);
      arrU.push(up);
    };

    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (const r of rects) {
      const cx = r[0];
      const cz = r[1];
      const w = r[2];
      const d = r[3];
      const yaw = r[4] ?? 0;
      const ry = r[5] ?? y0;
      const rh = r[6] ?? h;
      const w0 = r[7] == null ? -1 : r[7];
      const w1 = r[8] == null ? -1 : r[8];
      const hx = w / 2;
      const hz = d / 2;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);

      // Right-handed Y-up yaw convention: x = cx + lx*c + lz*s ; z = cz - lx*s + lz*c
      const W = (lx: number, lz: number): [number, number] => [cx + lx * c + lz * s, cz - lx * s + lz * c];
      const O = (sx: number, sz: number): [number, number] => [sx * c + sz * s, -sx * s + sz * c];
      const baseAt = (x: number, z: number): number => (gAt ? gAt(x, z) : ry);
      const skirt = gAt ? 0.08 : 0;

      // Terrain drape tessellation at <= 1 m when groundAt is supplied
      const nU = gAt ? Math.max(1, Math.ceil(w / 1.0)) : 1;
      const nV = gAt ? Math.max(1, Math.ceil(d / 1.0)) : 1;

      let b = P.length / 3;
      for (let jv = 0; jv <= nV; jv++) {
        for (let iu = 0; iu <= nU; iu++) {
          const sx = -1 + (2 * iu) / nU;
          const sz = -1 + (2 * jv) / nV;
          const [x, z] = W(sx * hx, sz * hz);
          const [ox, oz] = O(Math.abs(sx) > 0.999 ? Math.sign(sx) : 0, Math.abs(sz) > 0.999 ? Math.sign(sz) : 0);
          pushV(P, OUT, UP, x, baseAt(x, z) + rh, z, ox, oz, 1);
          LOC.push(sx * hx, sz * hz, hx, hz);
          WIN.push(w0, w1);
        }
      }
      for (let jv = 0; jv < nV; jv++) {
        for (let iu = 0; iu < nU; iu++) {
          const a0 = b + jv * (nU + 1) + iu;
          const a1 = a0 + 1;
          const a3 = a0 + (nU + 1);
          const a2 = a3 + 1;
          IDX.push(a0, a2, a1, a0, a3, a2);
        }
      }

      // 4 side edges + optional veil curtain
      for (let k = 0; k < 4; k++) {
        const [ax, az] = corners[k];
        const [bx, bz] = corners[(k + 1) % 4];
        const segs = ax !== bx ? nU : nV;
        for (let q = 0; q < segs; q++) {
          const t0 = q / segs;
          const t1 = (q + 1) / segs;
          const p0: [number, number] = [ax + (bx - ax) * t0, az + (bz - az) * t0];
          const p1: [number, number] = [ax + (bx - ax) * t1, az + (bz - az) * t1];
          const eo = O(ax === bx ? ax : 0, az === bz ? az : 0);
          b = P.length / 3;
          const quad: [number, number, number][] = [
            [p0[0], p0[1], 0],
            [p1[0], p1[1], 0],
            [p1[0], p1[1], 1],
            [p0[0], p0[1], 1],
          ];
          for (const [sx, sz, up] of quad) {
            const [x, z] = W(sx * hx, sz * hz);
            const isC = Math.abs(sx) > 0.999 && Math.abs(sz) > 0.999;
            const [ox, oz] = isC ? O(sx, sz) : eo;
            const gy = baseAt(x, z);
            pushV(P, OUT, UP, x, up ? gy + rh : gy - skirt, z, ox, oz, up);
            LOC.push(sx * hx, sz * hz, hx, hz);
            WIN.push(w0, w1);
          }
          IDX.push(b, b + 1, b + 2, b, b + 2, b + 3);

          if (vh > 0) {
            const vb = VP.length / 3;
            for (const [sx, sz, up] of quad) {
              const isC = Math.abs(sx) > 0.999 && Math.abs(sz) > 0.999;
              const [ox, oz] = isC ? O(sx, sz) : eo;
              const ins = up * 0.18;
              const [x, z] = W(sx * (hx - ins), sz * (hz - ins));
              pushV(VP, VOUT, VUP, x, baseAt(x, z) + rh + up * vh, z, ox, oz, up);
              VWIN.push(w0, w1);
            }
            VIDX.push(vb, vb + 1, vb + 2, vb, vb + 2, vb + 3);
          }
        }
      }

      if (o.motes !== false) {
        const n = Math.min(this.low ? 24 : 80, Math.ceil((w * d) / (this.low ? 7 : 2.5)));
        const cy = baseAt(cx, cz) + rh;
        for (let i = 0; i < n; i++) {
          MOTE.push(cx, cz, hx, hz, yaw, Math.random(), cy);
          MWIN.push(w0, w1);
        }
      }
    }

    const on = { value: 1 };
    const uF = { value: 0 };
    const uDim = { value: 1 };
    const uH = { value: h };
    const swellRef = o.swell === false ? { value: 0 } : this.umbral.uSwell;
    const uni: Record<string, { value: any }> = {
      ...this.umbral,
      uSwell: swellRef,
      uOn: on,
      uH,
      uF,
      uDim,
    };

    const grp = attachVisibleProxy(new TransformNode('UmbralBand', this.scene));
    const engine = this.scene.getEngine();
    const syncFns: Array<() => void> = [];

    if (P.length > 0) {
      const slabMat = new ShaderMaterial(
        'umbral_slab_mat',
        this.scene,
        { vertex: 'UmbralSlab', fragment: 'UmbralSlab' },
        {
          attributes: ['position', 'aOut', 'aLoc', 'aUp', 'aWin'],
          uniforms: [
            'world',
            'view',
            'projection',
            'uTime',
            'uInkCol',
            'uRimCol',
            'uHasInk',
            'uPulse',
            'uSwell',
            'uLamps',
            'uOn',
            'uH',
            'uF',
            'uDim',
            'uFogColor',
            'uFogRange',
          ],
          samplers: ['uInk'],
          needAlphaBlending: false,
        }
      );
      slabMat.backFaceCulling = false;
      slabMat.zOffset = -2;
      slabMat.zOffsetUnits = -2;
      (slabMat as any).uniforms = uni;
      slabMat.metadata = { uniforms: uni };

      const syncSlab = () => {
        this._syncUmbralOn(slabMat, swellRef, true);
        slabMat.setFloat('uOn', on.value);
        slabMat.setFloat('uH', uH.value);
        slabMat.setFloat('uF', uF.value);
        slabMat.setFloat('uDim', uDim.value);
      };
      this._registerShader(slabMat, syncSlab);
      syncFns.push(syncSlab);

      const posArr = new Float32Array(P);
      const winArr = new Float32Array(WIN);
      const slab = new Mesh('UmbralBand_Slab', this.scene);
      slab.setVerticesData(VertexBuffer.PositionKind, posArr, false);
      slab.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(OUT), 'aOut', false, false, 2));
      slab.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(LOC), 'aLoc', false, false, 4));
      slab.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(UP), 'aUp', false, false, 1));
      slab.setVerticesBuffer(new VertexBuffer(engine, winArr, 'aWin', false, false, 2));
      slab.setIndices(IDX);
      slab.material = slabMat;
      slab.receiveShadows = false;
      slab.isPickable = false;
      slab.alwaysSelectAsActiveMesh = true;
      slab.metadata = { aWin: winArr, positions: posArr, uniforms: uni };
      slab.parent = grp;
    }

    if (vh > 0 && VP.length > 0) {
      const veilMat = new ShaderMaterial(
        'umbral_veil_mat',
        this.scene,
        { vertex: 'UmbralVeil', fragment: 'UmbralVeil' },
        {
          attributes: ['position', 'aOut', 'aUp', 'aWin'],
          uniforms: [
            'world',
            'view',
            'projection',
            'uTime',
            'uInkCol',
            'uRimCol',
            'uHasInk',
            'uPulse',
            'uSwell',
            'uLamps',
            'uOn',
            'uF',
            'uDim',
            'uFogColor',
            'uFogRange',
          ],
          samplers: ['uInk'],
          needAlphaBlending: true,
        }
      );
      veilMat.backFaceCulling = false;
      veilMat.disableDepthWrite = true;
      veilMat.alphaMode = Constants.ALPHA_COMBINE;
      (veilMat as any).uniforms = uni;
      veilMat.metadata = { uniforms: uni };

      const syncVeil = () => {
        this._syncUmbralOn(veilMat, swellRef, true);
        veilMat.setFloat('uOn', on.value);
        veilMat.setFloat('uF', uF.value);
        veilMat.setFloat('uDim', uDim.value);
      };
      this._registerShader(veilMat, syncVeil);
      syncFns.push(syncVeil);

      const vposArr = new Float32Array(VP);
      const vwinArr = new Float32Array(VWIN);
      const veil = new Mesh('UmbralBand_Veil', this.scene);
      veil.setVerticesData(VertexBuffer.PositionKind, vposArr, false);
      veil.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(VOUT), 'aOut', false, false, 2));
      veil.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(VUP), 'aUp', false, false, 1));
      veil.setVerticesBuffer(new VertexBuffer(engine, vwinArr, 'aWin', false, false, 2));
      veil.setIndices(VIDX);
      veil.material = veilMat;
      veil.alphaIndex = 2;
      veil.isPickable = false;
      veil.alwaysSelectAsActiveMesh = true;
      veil.metadata = { aWin: vwinArr, positions: vposArr, uniforms: uni };
      veil.parent = grp;
    }

    if (MOTE.length > 0) {
      const n = MOTE.length / 7;
      const rectArr = new Float32Array(n * 4);
      const ysArr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        rectArr[i * 4] = MOTE[i * 7];
        rectArr[i * 4 + 1] = MOTE[i * 7 + 1];
        rectArr[i * 4 + 2] = MOTE[i * 7 + 2];
        rectArr[i * 4 + 3] = MOTE[i * 7 + 3];
        ysArr[i * 3] = MOTE[i * 7 + 4];
        ysArr[i * 3 + 1] = MOTE[i * 7 + 5];
        ysArr[i * 3 + 2] = MOTE[i * 7 + 6];
      }
      const uPx = { value: this.low ? 26 : 34 };
      const mUni = { ...uni, uPx };
      const mm = new ShaderMaterial(
        'umbral_motes_mat',
        this.scene,
        { vertex: 'UmbralMotes', fragment: 'UmbralMotes' },
        {
          attributes: ['position', 'aRect', 'aYS', 'aWin'],
          uniforms: [
            'world',
            'view',
            'projection',
            'uTime',
            'uSwell',
            'uPx',
            'uOn',
            'uDim',
            'uPulse',
            'uF',
            'uLamps',
            'uRimCol',
          ],
          needAlphaBlending: true,
        }
      );
      mm.pointsCloud = true;
      mm.disableDepthWrite = true;
      mm.backFaceCulling = false;
      mm.alphaMode = Constants.ALPHA_ADD;
      (mm as any).uniforms = mUni;
      mm.metadata = { uniforms: mUni };

      const syncMotes = () => {
        mm.setFloat('uTime', this.time.value);
        mm.setFloat('uSwell', swellRef.value);
        mm.setFloat('uPx', uPx.value);
        mm.setFloat('uOn', on.value);
        mm.setFloat('uDim', uDim.value);
        mm.setFloat('uPulse', this.umbral.uPulse.value);
        mm.setFloat('uF', uF.value);
        mm.setArray4('uLamps', this._lampsFlat);
        mm.setColor3('uRimCol', this.umbral.uRimCol.value);
      };
      this._registerShader(mm, syncMotes);
      syncFns.push(syncMotes);

      const mwinArr = new Float32Array(MWIN);
      const motes = new Mesh('UmbralBand_Motes', this.scene);
      motes.setVerticesData(VertexBuffer.PositionKind, new Float32Array(n * 3), false);
      motes.setVerticesBuffer(new VertexBuffer(engine, rectArr, 'aRect', false, false, 4));
      motes.setVerticesBuffer(new VertexBuffer(engine, ysArr, 'aYS', false, false, 3));
      motes.setVerticesBuffer(new VertexBuffer(engine, mwinArr, 'aWin', false, false, 2));
      motes.material = mm;
      motes.alphaIndex = 3;
      motes.isPickable = false;
      motes.alwaysSelectAsActiveMesh = true;
      motes.metadata = { aWin: mwinArr, uniforms: mUni };
      motes.parent = grp;
    }

    const syncAll = () => {
      for (let i = 0; i < syncFns.length; i++) syncFns[i]();
    };

    return {
      object: grp,
      uniforms: uni,
      setOn: (k: number) => {
        on.value = sat(k);
        grp.setEnabled(on.value > 0.001);
        syncAll();
      },
      setF: (f: number | null | undefined) => {
        uF.value = f == null || Number.isNaN(f) ? -1 : f;
        syncAll();
      },
      setDim: (d: number) => {
        uDim.value = sat(d);
        syncAll();
      },
    };
  }

  /** Re-skin real geometry (hedges, Wall_Block, black-twin puffs) in the umbral wall look. */
  umbralWrap<T extends TransformNode>(root: T, o: { inflate?: number } = {}): T {
    const cache = new Map<string, ShaderMaterial>();
    const inflate = o.inflate ?? 0;

    const make = (src: Material | null, instanced: boolean): ShaderMaterial => {
      let map: BaseTexture | null = null;
      let alphaTest = 0;
      if (src instanceof PBRMaterial) {
        if (
          src.albedoTexture &&
          (src.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATEST || (src.alphaCutOff && src.alphaCutOff > 0))
        ) {
          map = src.albedoTexture;
          alphaTest = src.alphaCutOff ?? 0.5;
        }
      } else if (src instanceof StandardMaterial) {
        if (src.diffuseTexture && src.diffuseTexture.hasAlpha) {
          map = src.diffuseTexture;
          alphaTest = 0.5;
        }
      }

      const key = `${src ? src.uniqueId : 'none'}_${instanced ? 1 : 0}_${map ? map.uniqueId : 0}`;
      const existing = cache.get(key);
      if (existing) return existing;

      const defines: string[] = [];
      if (map) defines.push('#define FXMAP');
      if (instanced) defines.push('#define INSTANCES');

      const attrs = ['position', 'normal', 'uv'];
      if (instanced) attrs.push('world0', 'world1', 'world2', 'world3');

      const mat = new ShaderMaterial(
        'umbral_wrap_mat',
        this.scene,
        { vertex: 'UmbralWrap', fragment: 'UmbralWrap' },
        {
          attributes: attrs,
          uniforms: [
            'world',
            'view',
            'projection',
            'uInflate',
            'uAT',
            'uTime',
            'uInkCol',
            'uRimCol',
            'uHasInk',
            'uPulse',
            'uSwell',
            'uLamps',
            'uFogColor',
            'uFogRange',
          ],
          samplers: ['uInk', 'uMap'],
          defines,
          needAlphaBlending: false,
        }
      );
      mat.backFaceCulling = !map;

      const sync = () => {
        this._syncUmbralOn(mat, this.umbral.uSwell, true);
        mat.setFloat('uInflate', inflate);
        mat.setFloat('uAT', alphaTest);
        mat.setTexture('uMap', map || this._blankTex);
      };
      this._registerShader(mat, sync);
      cache.set(key, mat);
      return mat;
    };

    const meshes = collectMeshes(root);
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      const instanced = m.hasThinInstances;
      m.material = make(m.material, instanced);
    }
    return root;
  }

  /** Nudge/shrink thin-instanced hedge bushes inside drain rects and clear lamp wards. */
  fitHedge(
    mesh: Mesh,
    rects: UmbralBandRect[],
    margin = 0.05,
    lamps: LampInput[] = []
  ): { before: number; after: number } {
    const count = mesh.thinInstanceCount || 0;
    if (count === 0) return { before: -1e9, after: -1e9 };

    const bi = mesh.getBoundingInfo();
    const bbMin = bi.boundingBox.minimum;
    const bbMax = bi.boundingBox.maximum;
    const corners: Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      corners.push(
        new Vector3(i & 1 ? bbMax.x : bbMin.x, i & 2 ? bbMax.y : bbMin.y, i & 4 ? bbMax.z : bbMin.z)
      );
    }

    const meshWorld = mesh.computeWorldMatrix(true);
    const matrices = mesh.thinInstanceGetWorldMatrices();
    const M = new Matrix();
    const P = new Vector3();
    const Q = new Quaternion();
    const S = new Vector3();
    const C = new Vector3();
    const tmp = new Vector3();
    const wPos = new Vector3();

    const local = (r: UmbralBandRect, x: number, z: number): [number, number] => {
      const cx = r[0];
      const cz = r[1];
      const yaw = r[4] || 0;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const dx = x - cx;
      const dz = z - cz;
      return [dx * c - dz * s, dx * s + dz * c];
    };

    const over = (r: UmbralBandRect, mat: Matrix): number => {
      let o = -1e9;
      for (let i = 0; i < 8; i++) {
        Vector3.TransformCoordinatesToRef(corners[i], mat, tmp);
        Vector3.TransformCoordinatesToRef(tmp, meshWorld, wPos);
        const [lx, lz] = local(r, wPos.x, wPos.z);
        o = Math.max(o, Math.abs(lx) - r[2] / 2, Math.abs(lz) - r[3] / 2);
      }
      return o;
    };

    let before = -1e9;
    let after = -1e9;

    for (let i = 0; i < count; i++) {
      const srcM = matrices[i];
      if (!srcM) continue;
      M.copyFrom(srcM);
      // Babylon Matrix.decompose(scale, rotationQuaternion, translation)
      M.decompose(S, Q, P);
      Vector3.TransformCoordinatesToRef(P, meshWorld, C);

      let best: UmbralBandRect | null = null;
      let bo = 1e9;
      for (const r of rects) {
        const [lx, lz] = local(r, C.x, C.z);
        const d = Math.max(Math.abs(lx) - r[2] / 2, Math.abs(lz) - r[3] / 2);
        if (d < bo) {
          bo = d;
          best = r;
        }
      }
      if (!best) continue;

      let o = over(best, M);
      before = Math.max(before, o);

      for (let it = 0; it < 24 && o > -margin; it++) {
        const [lx, lz] = local(best, C.x, C.z);
        const yaw = best[4] || 0;
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const ix = -Math.sign(lx) * Math.min(0.08, Math.max(0, Math.abs(lx)));
        const iz = -Math.sign(lz) * Math.min(0.08, Math.max(0, Math.abs(lz)));
        if (it % 2 === 0 && (Math.abs(lx) > 0.05 || Math.abs(lz) > 0.05)) {
          const wx = ix * c + iz * s;
          const wz = -ix * s + iz * c;
          P.x += wx;
          P.z += wz;
          C.x += wx;
          C.z += wz;
        } else {
          S.scaleInPlace(0.95);
        }
        Matrix.ComposeToRef(S, Q, P, M);
        o = over(best, M);
      }

      for (const l of lamps) {
        const [lx, lz, lr] = Array.isArray(l) ? l : [l.pos.x, l.pos.z, l.r ?? 4.5];
        let hit = false;
        for (let ci = 0; ci < 8; ci++) {
          Vector3.TransformCoordinatesToRef(corners[ci], M, tmp);
          Vector3.TransformCoordinatesToRef(tmp, meshWorld, wPos);
          if (Math.hypot(wPos.x - lx, wPos.z - lz) < lr) {
            hit = true;
            break;
          }
        }
        if (Math.hypot(C.x - lx, C.z - lz) < lr + 0.9) hit = true;
        if (hit) {
          S.setAll(0);
          Matrix.ComposeToRef(S, Q, P, M);
          o = -1e9;
          break;
        }
      }

      mesh.thinInstanceSetMatrixAt(i, M, false);
      after = Math.max(after, o);
    }

    mesh.thinInstanceBufferUpdated('matrix');
    mesh.thinInstanceRefreshBoundingInfo(true);
    return { before, after };
  }

  // ------------------------------------------------ flat umbral decals
  private _flatMat(
    key: string,
    fragBody: string,
    extraUni: Record<string, { value: any }> = {},
    extraDecl = '',
    extraSync?: (mat: ShaderMaterial, uni: Record<string, { value: any }>) => void
  ): { mat: ShaderMaterial; uniforms: Record<string, { value: any }>; sync: () => void } {
    const shaderName = `Flat_${key}`;
    if (!Effect.ShadersStore[`${shaderName}FragmentShader`]) {
      Effect.ShadersStore[`${shaderName}FragmentShader`] = /* glsl */ `
        precision highp float;
        uniform float uOn;
        varying vec3 vW;
        varying vec2 vL;
        varying vec2 vCenterXZ;
        ${GLSL_UMBRAL}
        ${extraDecl}
        ${GLSL_FOG_FRAG_DECL}
        void main(void){
          vec4 outc = vec4(0.0);
          ${fragBody}
          gl_FragColor = vec4(outc.rgb, outc.a * uOn);
          ${GLSL_FOG_FRAG_APPLY}
        }
      `;
    }

    const uni: Record<string, { value: any }> = {
      ...this.umbral,
      uOn: { value: 1 },
      ...extraUni,
    };

    const extraNames = Object.keys(extraUni);
    const mat = new ShaderMaterial(
      `flat_${key}_${++this._flatSeq}`,
      this.scene,
      { vertex: 'Flat', fragment: shaderName },
      {
        attributes: ['position'],
        uniforms: [
          'world',
          'view',
          'projection',
          'uTime',
          'uInkCol',
          'uRimCol',
          'uHasInk',
          'uPulse',
          'uSwell',
          'uLamps',
          'uOn',
          'uFogColor',
          'uFogRange',
          ...extraNames,
        ],
        samplers: ['uInk'],
        needAlphaBlending: true,
      }
    );
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    mat.alphaMode = Constants.ALPHA_COMBINE;
    mat.zOffset = -3;
    mat.zOffsetUnits = -3;
    (mat as any).uniforms = uni;
    mat.metadata = { uniforms: uni };

    const sync = () => {
      this._syncUmbralOn(mat, uni.uSwell || this.umbral.uSwell, true);
      mat.setFloat('uOn', uni.uOn.value);
      if (extraSync) extraSync(mat, uni);
    };
    this._registerShader(mat, sync);
    return { mat, uniforms: uni, sync };
  }

  private _flat(vd: ReturnType<typeof discVD>, mat: ShaderMaterial, y: number, name = 'Flat'): VisibleNode<Mesh> {
    const m = vdToMesh(name, vd, mat, this.scene);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.alphaIndex = 2;
    m.isPickable = false;
    return attachVisibleProxy(m);
  }

  /** Ground footprint of a round moving wall (black-twin shadow). */
  umbralDisc(r: number, o: { swellMax?: number; y?: number } = {}) {
    const pad = (o.swellMax ?? 4) + 0.1;
    const { mat, uniforms, sync } = this._flatMat(
      'umbralDisc',
      /* glsl */ `
        float d = length(vL);
        float edge = uR + uSwell - d;
        float lg = lampGap(vW.xz);
        if (edge < 0.0 || lg < 0.0) discard;
        outc = vec4(umbralSurface(vW.xz, min(edge, lg)), 1.0);
      `,
      { uR: { value: r } },
      'uniform float uR; uniform float uSwell;',
      (m, u) => {
        m.setFloat('uR', u.uR.value);
      }
    );
    const m = this._flat(discVD(r + pad, 48), mat, o.y ?? 0.03, 'UmbralDisc');
    m.metadata = { gr: r + pad };
    return {
      object: m,
      uniforms,
      setOn: (k: number) => {
        uniforms.uOn.value = sat(k);
        sync();
      },
      setR: (v: number) => {
        uniforms.uR.value = v;
        if (v + pad > m.metadata.gr) {
          discVD(v + pad, 48).applyToMesh(m, false);
          m.metadata.gr = v + pad;
        }
        sync();
      },
    };
  }

  // =============================================================== A3 L4 orrery sector decal
  sectorDecal(o: { r0?: number; r1?: number; arms?: number; width?: number; lead?: number; dir?: number; swellMax?: number; y?: number } = {}) {
    const r0 = o.r0 ?? 0;
    const r1 = o.r1 ?? 22.4;
    const { mat, uniforms, sync } = this._flatMat(
      'sectorDecal',
      /* glsl */ `
        float r = length(vL);
        if (r < max(0.0, uR.x - uSwell) || r > uR.y + uSwell) discard;
        float lg = lampGap(vW.xz);
        if (lg < 0.0) discard;
        float swA = uSwell > 0.0 ? atan(uSwell, max(r, 0.5)) : 0.0;
        float a = atan(vL.y, vL.x);
        float best = 1e3, lead = 0.0;
        for (int k = 0; k < 4; k++) {
          if (float(k) >= uArms) break;
          float c = uAng + float(k) * 6.2831853 / uArms;
          float da = mod(a - c + 3.14159265, 6.2831853) - 3.14159265;
          float inside = uHalf + swA - abs(da);
          best = min(best, -inside * r);
          float ahead = da * uDir - uHalf - swA;
          if (ahead > 0.0 && ahead < uLead) lead = max(lead, 1.0 - ahead / uLead);
        }
        float edge = min(min(-best, lg), min(r - uR.x + uSwell, uR.y + uSwell - r));
        if (best < 0.0) outc = vec4(umbralSurface(vW.xz, edge), 1.0);
        else {
          float l = lead;
          float ln = smoothstep(0.93, 1.0, lead);
          outc = vec4(mix(uInkCol * 1.6 + uRimCol * 0.25 * l, uRimCol * 1.3, ln), max(0.5 * l * l, 0.85 * ln));
        }
      `,
      {
        uR: { value: new Vector2(r0, r1) },
        uAng: { value: 0 },
        uArms: { value: o.arms ?? 2 },
        uHalf: { value: ((o.width ?? 80) * Math.PI) / 360 },
        uLead: { value: ((o.lead ?? 33) * Math.PI) / 180 },
        uDir: { value: o.dir ?? 1 },
      },
      'uniform vec2 uR; uniform float uAng; uniform float uArms; uniform float uHalf; uniform float uLead; uniform float uDir; uniform float uSwell;',
      (m, u) => {
        const rv = u.uR.value;
        if (Array.isArray(rv)) m.setVector2('uR', new Vector2(rv[0], rv[1]));
        else m.setVector2('uR', rv);
        m.setFloat('uAng', u.uAng.value);
        m.setFloat('uArms', u.uArms.value);
        m.setFloat('uHalf', u.uHalf.value);
        m.setFloat('uLead', u.uLead.value);
        m.setFloat('uDir', u.uDir.value);
      }
    );
    const m = this._flat(discVD(r1 + (o.swellMax ?? 4) + 0.5, 72), mat, o.y ?? 0.03, 'Orrery_Sectors');
    return {
      object: m,
      set: (yaw: number) => {
        uniforms.uAng.value = yaw;
        sync();
      },
      uniforms,
    };
  }

  // =============================================================== A3 L8 gaze wedge + pillar lee + glare line
  gaze(o: {
    mech?: {
      cx?: number;
      cz?: number;
      r0?: number;
      r1?: number;
      arms?: number;
      armW?: number;
      center?: number;
      amp?: number;
      period?: number;
      phase?: number;
      pillars?: [number, number, number][];
    };
    origin?: [number, number];
    rect?: [number, number, number, number];
    from?: number;
    lead?: number;
    y?: number;
  } = {}) {
    const m = o.mech || {};
    const [OX, OZ] = o.origin ?? [0, 0];
    const rect = o.rect || [-20, -20, 20, 20];
    const cx = m.cx ?? 0;
    const cz = m.cz ?? 0;
    const pil = (m.pillars ?? []).slice(0, 8);
    const pv: Vector3[] = [];
    const pilFlat: number[] = new Array(24).fill(0);
    for (let i = 0; i < 8; i++) {
      const p = pil[i];
      if (p) {
        pv.push(new Vector3(p[0] + OX, p[1] + OZ, p[2]));
        pilFlat[i * 3] = p[0] + OX;
        pilFlat[i * 3 + 1] = p[1] + OZ;
        pilFlat[i * 3 + 2] = p[2];
      } else {
        pv.push(new Vector3(0, 0, 0));
      }
    }

    const D2R = Math.PI / 180;
    const posMod = (a: number, n: number) => ((a % n) + n) % n;
    const rcx = (rect[0] + rect[2]) / 2;
    const rcz = (rect[1] + rect[3]) / 2;
    const toPivot = Math.atan2(cz - rcz, cx - rcx) / D2R;
    const from = o.from ?? toPivot;
    if (Math.abs(posMod(from - toPivot + 180, 360) - 180) > 30) {
      console.warn(
        '[fx] gaze.from',
        from,
        'is',
        Math.round(posMod(from - toPivot + 180, 360) - 180),
        'deg off the pivot side; pillar lees fall away from the pivot'
      );
    }

    const base = (tw: number): number => {
      const per = m.period || 16;
      const u = posMod((tw + (m.phase || 0)) / per, 1);
      const tri = 4 * Math.abs(u - 0.5) - 1;
      return posMod((m.center ?? 0) + (m.amp ?? 0) * tri, 360);
    };

    const { mat, uniforms, sync } = this._flatMat(
      'gaze',
      /* glsl */ `
        vec2 p = vW.xz - uPivot;
        float r = length(p);
        float a = atan(p.y, p.x);
        if (r < max(0.0, uR.x - uSwell) || r > uR.y + uSwell) discard;
        float lg = lampGap(vW.xz);
        if (lg < 0.0) discard;
        float swA = uSwell > 0.0 ? atan(uSwell, max(r, 0.5)) : 0.0;
        float best = -1e3, bestDa = 0.0;
        for (int k = 0; k < 4; k++) {
          if (float(k) >= uArms) break;
          float da = mod(a - (uAng + float(k) * 6.2831853 / uArms) + 3.14159265, 6.2831853) - 3.14159265;
          float ins = uHalf + swA - abs(da);
          if (ins > best) { best = ins; bestDa = da; }
        }
        float lee = 0.0, leeEdge = 1e3;
        for (int k = 0; k < 8; k++) {
          vec3 q = uPil[k];
          if (q.z <= 0.0) continue;
          vec2 c = q.xy - uPivot;
          float proj = dot(c, p) / max(r, 1e-3);
          if (proj > 0.0 && proj < r) {
            float perp = abs(c.x * p.y - c.y * p.x) / max(r, 1e-3);
            leeEdge = min(leeEdge, abs(perp - q.z));
            if (perp <= q.z) lee = 1.0;
          }
        }
        if (best > 0.0 && lee < 0.5) {
          float edge = min(min(best * r, leeEdge), min(lg, min(r - uR.x + uSwell, uR.y + uSwell - r)));
          outc = vec4(umbralSurface(vW.xz, edge), 1.0);
        } else {
          float ahead = bestDa * uDir - uHalf - swA;
          float g = (ahead > 0.0 && uLead > 0.01) ? exp(-pow((ahead - uLead) * r / 0.8, 2.0)) : 0.0;
          float fan = (ahead > 0.0 && ahead < uLead) ? (1.0 - ahead / uLead) * 0.3 : 0.0;
          g *= (1.0 - lee * 0.85);
          fan *= (1.0 - lee);
          float core = smoothstep(0.55, 0.95, g);
          outc = vec4(mix(uGlare * 1.5, vec3(0.96, 0.93, 1.0), core) * g + uInkCol * fan, max(g * 0.95, fan * 1.6));
        }
      `,
      {
        uPivot: { value: new Vector2(cx + OX, cz + OZ) },
        uR: { value: new Vector2(m.r0 ?? 0, m.r1 ?? 10) },
        uArms: { value: m.arms || 1 },
        uAng: { value: 0 },
        uDir: { value: 1 },
        uHalf: { value: ((m.armW ?? 30) * D2R) / 2 },
        uLead: { value: 0 },
        uPil: { value: pv },
        uGlare: { value: hexToLinearColor3(0xb46cff) },
      },
      'uniform vec2 uPivot; uniform vec2 uR; uniform float uArms; uniform float uAng; uniform float uDir; uniform float uHalf; uniform float uLead; uniform vec3 uPil[8]; uniform vec3 uGlare; uniform float uSwell;',
      (mm, u) => {
        mm.setVector2('uPivot', u.uPivot.value);
        mm.setVector2('uR', u.uR.value);
        mm.setFloat('uArms', u.uArms.value);
        mm.setFloat('uAng', u.uAng.value);
        mm.setFloat('uDir', u.uDir.value);
        mm.setFloat('uHalf', u.uHalf.value);
        mm.setFloat('uLead', u.uLead.value);
        mm.setArray3('uPil', pilFlat);
        mm.setColor3('uGlare', u.uGlare.value);
      }
    );

    const mesh = this._flat(planeVD(rect[2] - rect[0], rect[3] - rect[1], true), mat, o.y ?? 0.03, 'Gaze');
    mesh.position.x = OX + rcx;
    mesh.position.z = OZ + rcz;
    const lead = o.lead ?? 2.75;
    const set = (angDeg: number, futDeg = angDeg) => {
      const d = posMod(futDeg - angDeg + 180, 360) - 180;
      uniforms.uAng.value = angDeg * D2R;
      uniforms.uDir.value = d >= 0 ? 1 : -1;
      uniforms.uLead.value = Math.abs(d) * D2R;
      sync();
    };
    return {
      object: mesh,
      uniforms,
      from,
      base,
      set,
      update: (tw: number) => set(base(tw), base(tw + lead)),
    };
  }

  bearingDir(deg: number, elev = 28): Vector3 {
    return bearingDir(deg, elev);
  }

  // =============================================================== A3 L3 tide of dark
  tide(size: [number, number], o: { y?: number } = {}) {
    const [w, d] = size;
    const { mat, uniforms, sync } = this._flatMat(
      'tide',
      /* glsl */ `
        vec2 q = vW.xz;
        float rip = 0.0;
        for (int k = 0; k < 4; k++) {
          vec2 c = vec2(fxHash(vec2(float(k), 3.0)), fxHash(vec2(float(k), 7.0))) * uSize - uSize * 0.5;
          float dd = length(vL - c);
          rip += sin(dd * 2.4 - uTime * (2.0 + 4.0 * uWarn)) * exp(-dd * 0.08);
        }
        rip = rip * 0.25 * (0.25 + uWarn);
        float edge = min(uSize.x * 0.5 - abs(vL.x), uSize.y * 0.5 - abs(vL.y));
        float lg = lampGap(vW.xz);
        if (lg < 0.0) discard;
        edge = min(edge, lg);
        vec3 c = umbralSurface(q, edge) * (1.0 + rip * 0.6) + uRimCol * max(rip, 0.0) * 0.5;
        float gl = step(0.985 - 0.05 * uWarn, fxNoise(q * 3.0 + uTime * 0.7)) * uWarn;
        outc = vec4(c + vec3(0.8, 0.85, 1.0) * gl, 0.92);
      `,
      { uSize: { value: new Vector2(w, d) }, uWarn: { value: 0 } },
      'uniform vec2 uSize; uniform float uWarn;',
      (mm, u) => {
        mm.setVector2('uSize', u.uSize.value);
        mm.setFloat('uWarn', u.uWarn.value);
      }
    );
    const m = this._flat(planeVD(w, d, true), mat, o.y ?? 0, 'Tide');
    return {
      object: m,
      uniforms,
      set: (y: number, warn = 0) => {
        m.position.y = y;
        uniforms.uWarn.value = sat(warn);
        sync();
      },
    };
  }

  // =============================================================== A3 L6/L8 tug-of-war front
  front(o: { width?: number; depth?: number; y?: number; height?: number; lead?: number } = {}) {
    const w = o.width ?? 24;
    const dep = o.depth ?? 30;
    const band = this.umbralBand([[-dep / 2, 0, dep, w, 0]], {
      y: o.y ?? 0,
      h: 0.12,
      veil: 0,
      motes: true,
      swell: false,
    });

    const seg = this.low ? 24 : 48;
    const P: number[] = [];
    const UV: number[] = [];
    const I: number[] = [];
    for (let i = 0; i <= seg; i++) {
      for (let j = 0; j <= 1; j++) {
        P.push(0, j, -w / 2 + (w * i) / seg);
        UV.push(i / seg, j);
      }
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2;
      I.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }

    const uLean = { value: 0 };
    const uSurge = { value: 0 };
    const uHt = { value: o.height ?? 3.2 };

    const curtainMat = new ShaderMaterial(
      'front_curtain_mat',
      this.scene,
      { vertex: 'FrontCurtain', fragment: 'FrontCurtain' },
      {
        attributes: ['position', 'uv'],
        uniforms: [
          'world',
          'view',
          'projection',
          'uTime',
          'uLean',
          'uSurge',
          'uHt',
          'uInkCol',
          'uRimCol',
          'uHasInk',
          'uPulse',
          'uSwell',
          'uLamps',
          'uFogColor',
          'uFogRange',
        ],
        samplers: ['uInk'],
        needAlphaBlending: true,
      }
    );
    curtainMat.disableDepthWrite = true;
    curtainMat.backFaceCulling = false;
    curtainMat.alphaMode = Constants.ALPHA_COMBINE;

    const syncCurtain = () => {
      this._syncUmbralOn(curtainMat, this.umbral.uSwell, true);
      curtainMat.setFloat('uLean', uLean.value);
      curtainMat.setFloat('uSurge', uSurge.value);
      curtainMat.setFloat('uHt', uHt.value);
    };
    this._registerShader(curtainMat, syncCurtain);

    const curtain = new Mesh('Front_Edge', this.scene);
    curtain.setVerticesData(VertexBuffer.PositionKind, new Float32Array(P), false);
    curtain.setVerticesData(VertexBuffer.UVKind, new Float32Array(UV), false);
    curtain.setIndices(I);
    curtain.material = curtainMat;
    curtain.alphaIndex = 2;
    curtain.isPickable = false;
    curtain.alwaysSelectAsActiveMesh = true;

    const lead = o.lead ?? 8;
    const { mat: leadMat, sync: syncLead } = this._flatMat(
      'frontLead',
      /* glsl */ `
        float u = (vL.x + uLeadW * 0.5) / uLeadW;
        float ln = exp(-pow((1.0 - u) * uLeadW / 0.25, 2.0));
        outc = vec4(mix(uInkCol * 1.8 + uRimCol * 0.2, vec3(0.91, 0.88, 1.0), ln), (0.55 * (1.0 - u) + 0.9 * ln) * uLeanL);
      `,
      { uLeadW: { value: lead }, uLeanL: uLean },
      'uniform float uLeadW; uniform float uLeanL;',
      (mm, u) => {
        mm.setFloat('uLeadW', u.uLeadW.value);
        mm.setFloat('uLeanL', u.uLeanL.value);
      }
    );
    const leadM = this._flat(planeVD(lead, w, true), leadMat, (o.y ?? 0) + 0.025, 'Front_Lead');
    leadM.position.x = lead / 2;

    const grp = attachVisibleProxy(new TransformNode('Front', this.scene));
    band.object.parent = grp;
    curtain.parent = grp;
    leadM.parent = grp;

    return {
      object: grp,
      set: (lean: number, surge = 0) => {
        uLean.value = sat(lean);
        uSurge.value = sat(surge);
        leadM.setEnabled(lean > 0.01);
        syncCurtain();
        syncLead();
      },
    };
  }

  // =============================================================== A3 braziers
  brazier(model: TransformNode) {
    const coals = findNodeByName(model, 'Sun_Brazier_Coals');
    const flameTex = this.tex.sun_flame || this._glow();

    const flMat = new StandardMaterial('brazier_flame_mat', this.scene);
    flMat.disableLighting = true;
    flMat.emissiveColor = hexToColor3(0xffe0b0);
    flMat.emissiveTexture = flameTex;
    flMat.opacityTexture = flameTex;
    flameTex.hasAlpha = true;
    flMat.alpha = 0;
    flMat.disableDepthWrite = true;
    flMat.backFaceCulling = false;
    flMat.alphaMode = Constants.ALPHA_ADD;

    const fl = vdToMesh('Brazier_Flame', planeVD(1, 1, true), flMat, this.scene);
    fl.position.set(0, 2.45, 0);
    fl.scaling.set(1.9, 2.4, 1);
    fl.billboardMode = Mesh.BILLBOARDMODE_ALL;
    fl.alphaIndex = 4;
    fl.parent = model;

    const { mat: ringMat, uniforms: ringU, sync: syncRing } = this._flatMat(
      'brazierBlast',
      /* glsl */ `
        float r = length(vW.xz - vCenterXZ);
        float x = r - uR;
        float a = exp(-x * x / 0.6) * uA;
        outc = vec4(vec3(1.0, 0.82, 0.5) * 1.4, a);
      `,
      { uR: { value: 0 }, uA: { value: 0 } },
      'uniform float uR; uniform float uA;',
      (mm, u) => {
        mm.setFloat('uR', u.uR.value);
        mm.setFloat('uA', u.uA.value);
      }
    );
    ringMat.alphaMode = Constants.ALPHA_ADD;
    const ring = this._flat(discVD(1, 48), ringMat, 0.05, 'Brazier_Blast');
    ring.setEnabled(false);
    ring.parent = model;

    const st = { lit: false, t: 9 };
    const coalMeshes = collectMeshes(coals);
    for (const m of coalMeshes) {
      if (m.material) {
        m.material = m.material.clone(m.material.name + '_coal');
        if (m.material instanceof PBRMaterial) {
          m.material.emissiveIntensity = 0.15;
        }
      }
    }

    const uid = model.uniqueId;
    this._tick.push((dt) => {
      st.t += dt;
      if (st.lit) {
        const k = 0.85 + 0.15 * Math.sin(this.time.value * 9 + uid) * Math.sin(this.time.value * 5.3);
        flMat.alpha = Math.min(1, st.t * 3) * k;
        fl.scaling.set(1.9 * (0.95 + 0.1 * k), 2.4 * k, 1);
      }
      const u = st.t / 1.2;
      ring.setEnabled(u < 1);
      if (u < 1) {
        const R = 1 + 13 * (1 - (1 - u) * (1 - u));
        ring.scaling.setAll(R + 1.5);
        ringU.uR.value = R;
        ringU.uA.value = (1 - u) * 0.9;
        syncRing();
      }
    });

    attachVisibleProxy(model);
    return {
      object: model as VisibleNode<TransformNode>,
      get lit() {
        return st.lit;
      },
      light: () => {
        if (st.lit) return;
        st.lit = true;
        st.t = 0;
        for (const m of coalMeshes) {
          if (m.material instanceof PBRMaterial) {
            m.material.emissiveIntensity = 2.2;
          }
        }
      },
    };
  }

  // =============================================================== A3 L2 bough leafFall telegraph
  leafFall(o: { n?: number } = {}) {
    const n = o.n ?? (this.low ? 40 : 90);
    const engine = this.scene.getEngine();
    const seeds = new Float32Array(n);
    for (let i = 0; i < n; i++) seeds[i] = Math.random();

    const uC = { value: new Vector4(0, 0, 3, 0) };
    const uOn = { value: 0 };
    const uPx = { value: this.low ? 22 : 30 };

    const mat = new ShaderMaterial(
      'leaffall_mat',
      this.scene,
      { vertex: 'LeafFall', fragment: 'LeafFall' },
      {
        attributes: ['position', 'aS'],
        uniforms: ['view', 'projection', 'uTime', 'uC', 'uOn', 'uPx'],
        needAlphaBlending: true,
      }
    );
    mat.pointsCloud = true;
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    mat.alphaMode = Constants.ALPHA_COMBINE;

    const sync = () => {
      mat.setFloat('uTime', this.time.value);
      mat.setVector4('uC', uC.value);
      mat.setFloat('uOn', uOn.value);
      mat.setFloat('uPx', uPx.value);
    };
    this._registerShader(mat, sync);

    const pts = attachVisibleProxy(new Mesh('LeafFall', this.scene));
    pts.setVerticesData(VertexBuffer.PositionKind, new Float32Array(n * 3), false);
    pts.setVerticesBuffer(new VertexBuffer(engine, seeds, 'aS', false, false, 1));
    pts.material = mat;
    pts.alwaysSelectAsActiveMesh = true;
    pts.isPickable = false;
    pts.alphaIndex = 3;
    pts.setEnabled(false);

    return {
      object: pts,
      setTarget: (x: number, z: number, r = 3, y = 0) => {
        uC.value.set(x, z, r, y);
        sync();
      },
      setOn: (k: number) => {
        uOn.value = sat(k);
        pts.setEnabled(k > 0.001);
        sync();
      },
    };
  }

  // =============================================================== A2 Counter-Sun
  counterSun(o: { dist?: number; size?: number; beside?: number; stage?: number } = {}) {
    const dist = o.dist ?? 380;
    const size = o.size ?? 26;
    const grp = attachVisibleProxy(new TransformNode('CounterSun', this.scene));

    const discMat = new StandardMaterial('cs_disc_mat', this.scene);
    discMat.disableLighting = true;
    discMat.emissiveColor = hexToColor3(0x06050c);
    discMat.fogEnabled = false;
    discMat.disableDepthWrite = false;
    discMat.backFaceCulling = false;
    discMat.alpha = 1;
    const disc = vdToMesh('CounterSun_Disc', discVD(size / 2, 40), discMat, this.scene);
    disc.alphaIndex = 10;
    disc.parent = grp;

    const corTex =
      this.tex.counter_sun_corona ||
      this._canvasTex(
        256,
        (g, s) => {
          g.fillStyle = '#000';
          g.fillRect(0, 0, s, s);
          const c = s / 2;
          for (let i = 0; i < 90; i++) {
            const a = (i / 90) * TAU;
            const l = c * (0.42 + 0.12 * Math.random());
            g.strokeStyle = `rgba(255,236,200,${0.05 + 0.08 * Math.random()})`;
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(c + Math.cos(a) * c * 0.4, c + Math.sin(a) * c * 0.4);
            g.lineTo(c + Math.cos(a) * l, c + Math.sin(a) * l);
            g.stroke();
          }
          const r = g.createRadialGradient(c, c, c * 0.37, c, c, c * 0.47);
          r.addColorStop(0, 'rgba(255,250,235,0)');
          r.addColorStop(0.3, 'rgba(255,250,235,1)');
          r.addColorStop(1, 'rgba(255,220,170,0)');
          g.fillStyle = r;
          g.beginPath();
          g.arc(c, c, c * 0.5, 0, TAU);
          g.fill();
        },
        'cs_corona'
      );

    const corMat = new StandardMaterial('cs_cor_mat', this.scene);
    corMat.disableLighting = true;
    corMat.emissiveTexture = corTex;
    corMat.emissiveColor = Color3.White();
    corMat.fogEnabled = false;
    corMat.disableDepthWrite = true;
    corMat.backFaceCulling = false;
    corMat.alphaMode = Constants.ALPHA_ADD;
    const cor = vdToMesh('CounterSun_Corona', planeVD(size * 1.45, size * 1.45, true), corMat, this.scene);
    cor.alphaIndex = 11;
    cor.parent = grp;

    const glowTex = this._glow();
    const haloMat = new StandardMaterial('cs_halo_mat', this.scene);
    haloMat.disableLighting = true;
    haloMat.emissiveTexture = glowTex;
    haloMat.opacityTexture = glowTex;
    haloMat.emissiveColor = hexToColor3(0x2a1f44);
    haloMat.alpha = 0.5;
    haloMat.fogEnabled = false;
    haloMat.disableDepthWrite = true;
    haloMat.backFaceCulling = false;
    const halo = vdToMesh('CounterSun_Halo', planeVD(1, 1, true), haloMat, this.scene);
    halo.scaling.setAll(size * 2.0);
    halo.alphaIndex = 9;
    halo.parent = grp;

    grp.setEnabled(false);

    const D = new Vector3();
    const H = new Vector3();
    const S = new Vector3();
    const N = new Vector3();
    const AX = new Vector3();
    const UP = new Vector3(0, 1, 0);
    const side = new Vector3();
    const hz = new Vector3();
    const H0 = new Vector3();
    const stageQ = new Quaternion();
    const stageM = new Matrix();

    const besideSun = (out: Vector3, sun: Vector3, travel?: Vector3 | null): Vector3 => {
      hz.set(sun.x, 0, sun.z);
      if (hz.lengthSquared() < 1e-6) hz.set(1, 0, 0);
      hz.normalize();
      Vector3.CrossToRef(UP, hz, side);
      side.normalize();
      if (travel && side.x * travel.x + side.z * travel.z > 0) side.negateInPlace();
      const b = ((o.beside ?? 35) * Math.PI) / 180;
      const el = Math.max(Math.asin(clamp(sun.y, -1, 1)), (10 * Math.PI) / 180);
      hz.scaleInPlace(Math.cos(b)).addInPlace(side.scale(Math.sin(b))).normalize();
      return out.set(hz.x * Math.cos(el), Math.sin(el), hz.z * Math.cos(el));
    };

    let room: string | number | null = null;
    let ann: { from: Vector3; to: Vector3; t: number; dur: number } | null = null;
    const lastT = { v: this.time.value };

    const update = (
      camera: { position: Vector3; globalPosition?: Vector3 },
      sunDir: Vector3,
      s: { mode?: string; dir?: Vector3; eclipse?: number; travel?: Vector3 } = {}
    ) => {
      const mode = s.mode ?? 'full';
      const show = mode !== 'hidden';
      grp.setEnabled(show);
      if (!show) return;

      S.copyFrom(sunDir).normalize();
      const dt = Math.max(0, this.time.value - lastT.v);
      lastT.v = this.time.value;

      if (ann) {
        ann.t += dt;
        const u = smooth(0, 1, ann.t / ann.dur);
        Vector3.LerpToRef(ann.from, ann.to, u, H0).normalize();
        if (ann.t >= ann.dur) ann = null;
      }

      if (room !== null) H.copyFrom(H0);
      else if (s.dir) H.copyFrom(s.dir).normalize();
      else besideSun(H, S, s.travel);

      const e = sat(s.eclipse ?? 0);
      Vector3.CrossToRef(S, H, AX);
      if (AX.lengthSquared() < 1e-6) AX.set(0, 1, 0);
      AX.normalize();
      Quaternion.RotationAxisToRef(AX, -(o.stage ?? 0.2), stageQ);
      stageQ.toRotationMatrix(stageM);
      Vector3.TransformNormalToRef(S, stageM, N);

      if (e < 0.3) Vector3.LerpToRef(H, N, smooth(0, 0.3, e), D).normalize();
      else Vector3.LerpToRef(N, S, smooth(0.3, 1, e), D).normalize();

      const camPos = camera.position || camera.globalPosition || Vector3.Zero();
      grp.position.set(camPos.x + D.x * dist, camPos.y + D.y * dist, camPos.z + D.z * dist);
      grp.lookAt(camPos);

      const smudge = mode === 'smudge';
      grp.scaling.setAll(smudge ? 0.7 : 1);
      discMat.alpha = smudge ? 0.28 : 1;
      haloMat.alpha = (smudge ? 0.3 : 0.35) + (ann ? 0.3 * (0.5 + 0.5 * Math.sin(this.time.value * 6)) : 0);
      cor.setEnabled(!smudge);
      const flare = 0.9 + 1.6 * smooth(0.6, 1, e);
      corMat.emissiveColor.set(flare, flare, flare);
      cor.rotation.z += 0.0008;
    };

    return {
      object: grp,
      update,
      setRoom: (id: string | number, r: { dir?: Vector3; travel?: Vector3; sunDir?: Vector3 } = {}) => {
        if (room === id) return;
        room = id;
        ann = null;
        if (r.dir) H0.copyFrom(r.dir).normalize();
        else besideSun(H0, S.copyFrom(r.sunDir ?? new Vector3(0.3, 0.8, 0.2)).normalize(), r.travel);
      },
      announce: (dir: Vector3, secs = 3) => {
        ann = { from: H0.clone(), to: dir.clone().normalize(), t: 0, dur: Math.max(2.5, secs) };
      },
      clearRoom: () => {
        room = null;
        ann = null;
      },
      get announcing() {
        return !!ann;
      },
    };
  }

  /** Eclipse visual envelope from rule window [t0, t1]. */
  eclipse(t: number, t0: number, t1: number, swellMax = 4, o: { lead?: number; release?: number } = {}): EclipseVisuals {
    const lead = o.lead ?? 5;
    const rel = o.release ?? 1.5;
    const approach = smooth(t0 - lead, t0, t) * (1 - smooth(t1, t1 + rel, t));
    const dim = smooth(t0 - 1.2, t0, t) * (1 - smooth(t1, t1 + rel, t));
    const inhale = smooth(t0 - 1.4, t0 - 0.5, t) * (1 - smooth(t0 - 0.5, t0 + 0.4, t));
    const swell = swellMax * (smooth(t0 - 1.0, t0 - 0.4, t) * (1 - smooth(t1 + 0.05, t1 + 0.8, t)));
    return { approach, dim, inhale, swell };
  }

  /** Apply cheap world eclipse grade to lights, fog, and shared umbral uniforms. */
  applyEclipse(
    e: EclipseVisuals,
    r: {
      sun?: { intensity: number } | null;
      hemi?: { intensity: number } | null;
      ambient?: { intensity: number } | null;
      fog?: { color?: Color3; fogColor?: Color3 } | null;
      scene?: Scene | null;
      base: { sun: number; hemi: number; amb?: number; fogColor?: Color3 };
    }
  ): void {
    const k = e.dim;
    if (r.sun) r.sun.intensity = r.base.sun * (1 - 0.72 * k);
    if (r.hemi) r.hemi.intensity = r.base.hemi * (1 - 0.35 * k);
    if (r.ambient && r.base.amb != null) r.ambient.intensity = r.base.amb * (1 - 0.3 * k);
    const fogTarget = r.fog?.color || r.fog?.fogColor || r.scene?.fogColor || null;
    if (fogTarget && r.base.fogColor) {
      if (!this._cool) this._cool = hexToColor3(0x5a5f8c);
      Color3.LerpToRef(r.base.fogColor, this._cool, 0.55 * k, fogTarget);
    }
    this.umbral.uSwell.value = e.swell;
    this.umbral.uPulse.value = e.inhale;
  }

  // =============================================================== A4 lamp ward rings
  lampWard(r = 4.5, o: { color?: number | Color3; y?: number } = {}) {
    const col = o.color instanceof Color3 ? o.color.clone() : hexToLinearColor3(o.color ?? 0xffc46a);
    const { mat, uniforms } = this._flatMat(
      'lampWard',
      /* glsl */ `
        float d = length(vL);
        float x = d - uR;
        float band = exp(-x * x / 0.02) * 0.8;
        float stroke = exp(-pow(x - 0.24, 2.0) / 0.006) * 0.55;
        float fill = (1.0 - smoothstep(uR - 0.6, uR, d)) * 0.10;
        float a = atan(vL.y, vL.x);
        float tick = step(0.78, fract(a / 6.2831853 * 16.0 + uTime * 0.03)) * exp(-pow(x + 0.35, 2.0) / 0.01) * 0.45;
        vec3 wc = uWard * (0.75 + 0.35 * band);
        wc = mix(wc, vec3(0.12, 0.08, 0.05), stroke / max(0.001, band + stroke));
        outc = vec4(wc, clamp(band + fill + tick + stroke, 0.0, 0.9));
      `,
      { uR: { value: r }, uWard: { value: col } },
      'uniform float uR; uniform vec3 uWard;',
      (mm, u) => {
        mm.setFloat('uR', u.uR.value);
        mm.setColor3('uWard', u.uWard.value);
      }
    );
    const m = this._flat(discVD(r + 0.35, 64), mat, o.y ?? 0.06, 'LampWard');
    m.alphaIndex = 4;
    return { object: m, uniforms };
  }

  /** Merge N lamp ward rings [{ x, y, z, r }] into ONE draw call per level. */
  lampWards(list: { x: number; y?: number; z: number; r?: number }[], o: { color?: number | Color3; y?: number } = {}) {
    const segs = this.low ? 40 : 64;
    const yOff = o.y ?? 0.06;
    const pos: number[] = [];
    const locR: number[] = [];
    const idx: number[] = [];

    for (const it of list) {
      const r = it.r ?? 4.5;
      const rad = r + 0.35;
      const base = pos.length / 3;
      const cx = it.x;
      const cy = (it.y ?? 0) + yOff;
      const cz = it.z;
      pos.push(cx, cy, cz);
      locR.push(0, 0, r);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU;
        const lx = Math.cos(a) * rad;
        const ly = Math.sin(a) * rad;
        pos.push(cx + lx, cy, cz - ly);
        locR.push(lx, ly, r);
      }
      for (let i = 0; i < segs; i++) {
        idx.push(base, base + 1 + i, base + 1 + ((i + 1) % segs));
      }
    }

    const col = o.color instanceof Color3 ? o.color.clone() : hexToLinearColor3(o.color ?? 0xffc46a);
    const uni: Record<string, { value: any }> = {
      ...this.umbral,
      uOn: { value: 1 },
      uWard: { value: col },
    };

    const mat = new ShaderMaterial(
      'lamp_wards_mat',
      this.scene,
      { vertex: 'LampWards', fragment: 'LampWards' },
      {
        attributes: ['position', 'aLocR'],
        uniforms: [
          'world',
          'view',
          'projection',
          'uTime',
          'uInkCol',
          'uRimCol',
          'uHasInk',
          'uPulse',
          'uSwell',
          'uLamps',
          'uOn',
          'uWard',
          'uFogColor',
          'uFogRange',
        ],
        samplers: ['uInk'],
        needAlphaBlending: true,
      }
    );
    mat.disableDepthWrite = true;
    mat.backFaceCulling = false;
    mat.alphaMode = Constants.ALPHA_COMBINE;
    mat.zOffset = -3;
    mat.zOffsetUnits = -3;
    (mat as any).uniforms = uni;
    mat.metadata = { uniforms: uni };

    this._registerShader(mat, () => {
      this._syncUmbralOn(mat, this.umbral.uSwell, true);
      mat.setFloat('uOn', uni.uOn.value);
      mat.setColor3('uWard', uni.uWard.value);
    });

    const m = attachVisibleProxy(new Mesh('LampWards', this.scene));
    if (pos.length > 0) {
      const engine = this.scene.getEngine();
      m.setVerticesData(VertexBuffer.PositionKind, new Float32Array(pos), false);
      m.setVerticesBuffer(new VertexBuffer(engine, new Float32Array(locR), 'aLocR', false, false, 3));
      m.setIndices(idx);
    }
    m.material = mat;
    m.alphaIndex = 4;
    m.isPickable = false;
    m.alwaysSelectAsActiveMesh = true;
    return { object: m, uniforms: uni };
  }

  // =============================================================== Foto light ring evil rim
  patchFotoRing<T extends Material>(mat: T): T {
    let plugin: FotoRingEvilPlugin = (mat as any)._fotoRingPlugin;
    if (!plugin) {
      plugin = new FotoRingEvilPlugin(mat, this.time);
      (mat as any)._fotoRingPlugin = plugin;
    }
    const setEvil = (v: number) => {
      plugin.evil = sat(v);
    };
    mat.metadata = Object.assign(mat.metadata || {}, { setEvil });
    (mat as any).userData = Object.assign((mat as any).userData || {}, { setEvil });
    return mat;
  }

  // =============================================================== Evil-sun ground tint
  evilTint(o: { cells?: number; cell?: number; threshold?: number; lead?: number } = {}): EvilTintHandle {
    const N = o.cells ?? 24;
    const cell = o.cell ?? 2;
    const data = new Uint8Array(N * N * 4);
    const thr0 = o.threshold ?? 0.5;
    const lead0 = o.lead ?? 2.75;

    const tex = RawTexture.CreateRGBATexture(
      data,
      N,
      N,
      this.scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE
    );
    tex.wrapU = Texture.CLAMP_ADDRESSMODE;
    tex.wrapV = Texture.CLAMP_ADDRESSMODE;

    const uni: EvilTintUniforms = {
      uEvilTex: { value: tex },
      uEvilRect: { value: new Vector4(0, 0, N * cell, 0) },
      uEvilTime: this.time,
      uEvilSoft: { value: 0 },
      uWaveMeta: { value: new Vector4(0, 0, 0, 0) },
      uWaveParams: { value: new Vector4(0, -1, 0, 0) },
      uWaveExtra: { value: new Vector4(0, 1 / N, 0, 0) },
      uShadeLamps: {
        value: Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0)),
      },
      uLanternPool: { value: new Vector4(0, 0, 0, 0) },
      uLanternPoolColor: { value: new Vector4(1, 0.61, 0.12, 0.38) },
      uLanternPoolMeta: { value: new Vector4(0.18, 0, 0, 0) },
    };

    let row = 0;
    let ox = 0;
    let oz = 0;
    const cellOut: [number, number, number?] = [0, 0, 0];

    return {
      uniforms: uni,
      patch: <T extends Material>(mat: T): T => {
        if ((mat as any)._evilTintPlugin || mat.metadata?.evilTint) return mat;
        const plugin = new EvilTintMaterialPlugin(mat, uni, false);
        (mat as any)._evilTintPlugin = plugin;
        mat.metadata = Object.assign(mat.metadata || {}, { evilTint: true });
        (mat as any).userData = Object.assign((mat as any).userData || {}, { evilTint: true });
        return mat;
      },
      patchLanternPool: <T extends Material>(mat: T): T => {
        if ((mat as any)._evilTintPlugin || mat.metadata?.evilTint) return mat;
        const plugin = new EvilTintMaterialPlugin(mat, uni, true);
        (mat as any)._evilTintPlugin = plugin;
        mat.metadata = Object.assign(mat.metadata || {}, { evilTint: true });
        (mat as any).userData = Object.assign((mat as any).userData || {}, { evilTint: true });
        return mat;
      },
      setLanternPool: (wx, wy, wz, r, hex = 0xffcc60, ringAlpha = 0.38, discAlpha = 0.18) => {
        uni.uLanternPool.value.set(wx, wz, r, wy);
        if (r > 0) {
          const lin = hexToLinearColor3(hex);
          uni.uLanternPoolColor.value.set(lin.r, lin.g, lin.b, ringAlpha);
          uni.uLanternPoolMeta.value.set(discAlpha, 0, 0, 0);
        }
      },
      setWave: (oxW, ozRef, waveK, antiGain, phase, sweepX, sweepZ, wFig8, wEcl) => {
        uni.uWaveMeta.value.set(oxW, ozRef, waveK, antiGain);
        uni.uWaveParams.value.set(phase, sweepX, sweepZ, wFig8);
        uni.uWaveExtra.value.set(wEcl, 1 / N, activeAtmoPreset().id === 'dew' ? 1 : 0, 0);
      },
      setLamps: (lamps, px, pz) => {
        const sorted = (lamps || [])
          .map((l) => ({ x: l.pos.x, z: l.pos.z, r: l.r ?? 4.6, d: Math.hypot(l.pos.x - px, l.pos.z - pz) }))
          .sort((a, b) => a.d - b.d);
        for (let i = 0; i < 8; i++) {
          if (i < sorted.length) {
            uni.uShadeLamps.value[i].set(sorted[i].x, sorted[i].z, sorted[i].r, 1);
          } else {
            uni.uShadeLamps.value[i].set(0, 0, 0, 0);
          }
        }
      },
      updateField: (cx, cz, sampleCell: any) => {
        // Full 60 FPS continuous world-aligned update (no 0.88s multi-frame tearing!)
        const span = N * cell;
        const fx = Math.floor(cx / cell) * cell - span * 0.5;
        const fz = Math.floor(cz / cell) * cell - span * 0.5;
        for (let r = 0; r < N; r++) {
          const wz = fz + (r + 0.5) * cell;
          for (let c = 0; c < N; c++) {
            const wx = fx + (c + 0.5) * cell;
            cellOut[0] = 0;
            cellOut[1] = 0;
            cellOut[2] = 0;
            sampleCell(wx, wz, cellOut);
            const j = (r * N + c) * 4;
            data[j] = Math.round(sat(cellOut[0]) * 255);
            data[j + 1] = Math.round(sat(cellOut[1]) * 255);
            data[j + 2] = Math.round(sat(cellOut[2] || 0) * 255);
            data[j + 3] = 255;
          }
        }
        uni.uEvilRect.value.set(fx, fz, span, 1);
        tex.update(data);
      },
      update: (cx, cz, evilAt, uo = {}) => {
        const opts = typeof uo === 'number' ? { rows: uo } : uo;
        const rows = opts.rows ?? N;
        const thr = opts.threshold ?? thr0;
        const lead = opts.lead ?? lead0;
        if (row === 0) {
          ox = Math.round(cx / cell) * cell - (N * cell) / 2;
          oz = Math.round(cz / cell) * cell - (N * cell) / 2;
        }
        for (let k = 0; k < rows && row < N; k++, row++) {
          for (let i = 0; i < N; i++) {
            const x = ox + (i + 0.5) * cell;
            const z = oz + (row + 0.5) * cell;
            const e0 = evilAt(x, z, 0);
            const over = e0 >= thr ? 0.4 + 0.6 * sat((e0 - thr) / Math.max(1e-3, thr)) : 0;
            const soon = over > 0 ? 0 : evilAt(x, z, lead * 0.5) >= thr || evilAt(x, z, lead) >= thr ? 1 : 0;
            const j = (row * N + i) * 4;
            data[j] = Math.round(over * 255);
            data[j + 1] = Math.round(soon * 255);
            data[j + 2] = 0;
            data[j + 3] = 255;
          }
        }
        if (row >= N) {
          row = 0;
          uni.uEvilRect.value.set(ox, oz, N * cell, 1);
          tex.update(data);
        }
      },
    };
  }

  // =============================================================== Small helpers
  rim<T extends Material>(mat: T, color: number | Color3 = 0xe8f0ff, power = 2.0, strength = 0.9): T {
    const col = color instanceof Color3 ? color.clone() : hexToColor3(color);
    let plugin: RimMaterialPlugin = (mat as any)._rimPlugin;
    if (!plugin) {
      plugin = new RimMaterialPlugin(mat, { color: col, power, strength });
      (mat as any)._rimPlugin = plugin;
    } else {
      plugin.rimColor.copyFrom(col);
      plugin.rimPower = power;
      plugin.rimStrength = strength;
    }
    const setRim = (k: number) => {
      plugin.rimStrength = k;
    };
    mat.metadata = Object.assign(mat.metadata || {}, { setRim });
    (mat as any).userData = Object.assign((mat as any).userData || {}, { setRim });
    return mat;
  }

  glow(obj: Node, k: number, color?: number | Color3): void {
    const meshes = collectMeshes(obj);
    for (let i = 0; i < meshes.length; i++) {
      const m = meshes[i];
      const mat = m.material;
      if (!mat) continue;
      if (mat instanceof PBRMaterial) {
        if (!m.metadata?.baseGlow) {
          const cloned = mat.clone(mat.name + '_fxGlow');
          m.material = cloned;
          m.metadata = Object.assign(m.metadata || {}, { baseGlow: cloned.emissiveIntensity || 1 });
        }
        const pm = m.material as PBRMaterial;
        if (color !== undefined) {
          pm.emissiveColor = color instanceof Color3 ? color.clone() : hexToColor3(color);
        }
        pm.emissiveIntensity = (m.metadata.baseGlow as number) * k;
      } else if (mat instanceof StandardMaterial) {
        if (!m.metadata?.baseCol) {
          const cloned = mat.clone(mat.name + '_fxGlow');
          m.material = cloned;
          m.metadata = Object.assign(m.metadata || {}, {
            baseGlow: 1,
            baseCol: cloned.emissiveColor.clone(),
          });
        }
        const sm = m.material as StandardMaterial;
        const baseCol: Color3 =
          color !== undefined
            ? color instanceof Color3
              ? color.clone()
              : hexToColor3(color)
            : (m.metadata.baseCol as Color3);
        if (color !== undefined) m.metadata.baseCol = baseCol.clone();
        baseCol.scaleToRef(k, sm.emissiveColor);
      }
    }
  }

  creak(u: number, dir = 1): number {
    if (u <= 0) return 0;
    const t = this.time.value;
    return u * (0.025 * Math.sin(t * 11.0) + 0.015 * Math.sin(t * 17.3)) + dir * u * u * 0.07;
  }

  moonpetal(model: Node, open: number): void {
    const b = findNodeByName(model, 'Moonpetal_Bloom');
    if (!b) return;
    const s = 0.35 + 0.65 * smooth(0, 1, open);
    b.scaling.set(s, 0.5 + 0.5 * s, s);
    this.glow(b, 0.05 + 0.95 * open);
  }

  moonpetalPool(o: { r?: number; y?: number; lightRange?: number } = {}) {
    const r = o.r ?? 3.0;
    const { mat, uniforms, sync } = this._flatMat(
      'moonpetalPool',
      /* glsl */ `
        float d = length(vL);
        if (d > uR + 0.25) discard;
        float x = d - uR;
        float ring = exp(-pow((x + 0.07) / 0.06, 2.0));
        float fill = (1.0 - smoothstep(uR - 0.12, uR - 0.02, d)) * (0.42 + 0.18 * (1.0 - d / uR));
        float core = exp(-d * d / (uR * uR * 0.06));
        float shim = 0.92 + 0.08 * sin(uTime * 1.3 + d * 2.0);
        vec3 c = mix(vec3(0.78, 0.84, 0.95), vec3(1.0, 0.85, 0.5), core * 0.7);
        outc = vec4(c * (1.0 + 0.6 * ring + 0.4 * core), clamp((fill + core * 0.3 + ring * 0.9) * shim, 0.0, 0.95) * uOpen);
      `,
      { uR: { value: r }, uOpen: { value: 0 } },
      'uniform float uR; uniform float uOpen;',
      (mm, u) => {
        mm.setFloat('uR', u.uR.value);
        mm.setFloat('uOpen', u.uOpen.value);
      }
    );
    const m = this._flat(discVD(r + 0.3, 48), mat, o.y ?? 0.07, 'Moonpetal_Pool');
    m.alphaIndex = 4;
    m.setEnabled(false);
    const lightRange = o.lightRange ?? r * 1.3;
    return {
      object: m,
      r,
      lightRange,
      set: (k: number) => {
        uniforms.uOpen.value = sat(k);
        m.setEnabled(k > 0.001);
        sync();
      },
      light: (color: number | Color3 = 0x9fd8ff, intensity = 6): PointLight => {
        const L = new PointLight('Moonpetal_Light', new Vector3(0, 1.2, 0), this.scene);
        const c = color instanceof Color3 ? color.clone() : hexToColor3(color);
        L.diffuse = c;
        L.specular = c.clone();
        L.intensity = intensity;
        L.range = lightRange;
        return L;
      },
    };
  }

  flicker(u: number): number {
    if (u <= 0) return 1;
    const t = this.time.value;
    const h = Math.sin(t * 61.7) * Math.sin(t * 23.3 + 1.7);
    return 1 - u * (0.35 + 0.65 * (h > 0.2 - u * 0.6 ? 1 : 0));
  }

  louvre(model: Node): { set: (open: number, rattle?: number) => void } {
    const sl = findNodeByName(model, 'Louvre_Span_Slats');
    if (!sl) return { set() {} };
    const meshes = collectMeshes(sl);
    const mesh = meshes[0];
    if (!mesh || !mesh.material) return { set() {} };

    const cloned = mesh.material.clone(mesh.material.name + '_louvre');
    mesh.material = cloned;
    const plugin = new LouvreSlatPlugin(cloned, this.time);
    mesh.alwaysSelectAsActiveMesh = true;

    return {
      set: (open: number, rattle = 0) => {
        plugin.open = sat(open);
        plugin.rattle = sat(rattle);
      },
    };
  }

  louvreRow(
    o: {
      mech?: { period?: number; open?: number; step?: number; phase?: number };
      spans?: TransformNode[];
      leakDrop?: number;
      onRattle?: (k: number, span: TransformNode) => void;
      onOpen?: (k: number, span: TransformNode) => void;
      onClose?: (k: number, span: TransformNode) => void;
      bands?: Array<{ setOn: (k: number) => void } | null>;
    } = {}
  ) {
    const m = o.mech || {};
    const spans = o.spans || [];
    const drop = o.leakDrop ?? 4.2;
    const posMod = (a: number, n: number) => ((a % n) + n) % n;
    const per = m.period || 16;
    const openAt = m.open ?? 7;
    const step = m.step ?? 2.86;
    const ph0 = m.phase || 0;
    const CLOSE = 0.6;
    const OPEN = 0.5;

    const state = spans.map((sp, k) => {
      const drv = this.louvre(sp);
      const { mat: leakMat, uniforms: leakU, sync: syncLeak } = this._flatMat(
        'louvreLeak',
        /* glsl */ `
          float zz = vL.y;
          float g = fract((zz + 2.0) / 0.5);
          float gap = exp(-pow(min(g, 1.0 - g) * 0.5 / 0.05, 2.0)) * step(abs(zz), 2.02) * step(abs(vL.x), 2.05);
          float fl = 0.75 + 0.25 * sin(uTime * 31.0 + zz * 5.0);
          outc = vec4(vec3(1.0, 0.86, 0.6) * (1.2 + gap), gap * uLeak * fl * 0.9);
        `,
        { uLeak: { value: 0 } },
        'uniform float uLeak;',
        (mm, u) => {
          mm.setFloat('uLeak', u.uLeak.value);
        }
      );
      leakMat.alphaMode = Constants.ALPHA_ADD;
      const leak = this._flat(planeVD(4.3, 4.2, true), leakMat, -drop + 0.26, 'Louvre_Leak');
      leak.alphaIndex = 5;
      leak.setEnabled(false);
      leak.parent = sp;
      return {
        k,
        drv,
        leak,
        leakMat,
        leakU,
        syncLeak,
        closed: true,
        closing: false,
        rattled: false,
        open: 0,
        rattle: 0,
        toOpen: 0,
      };
    });

    const _v = new Vector3();
    const _v2 = new Vector3();
    const _pw = new Vector3();
    const _top = new Vector3();
    const _inv = new Matrix();

    const update = (tw: number, sunDir?: Vector3 | null) => {
      for (const st of state) {
        const ph = posMod(tw + ph0 - st.k * step, per);
        const wall = ph >= openAt;
        const toOpen = wall ? per - ph : 0;
        const op = wall ? 0 : Math.min(smooth(0, OPEN, ph), 1 - smooth(openAt - CLOSE - 0.1, openAt - 0.1, ph));
        const rat = wall && toOpen <= 1 ? 1 - toOpen : 0;
        if (wall && toOpen <= 1 && !st.rattled) {
          st.rattled = true;
          o.onRattle?.(st.k, spans[st.k]);
        }
        if (!wall && st.closed) {
          st.closed = false;
          st.rattled = false;
          o.onOpen?.(st.k, spans[st.k]);
        }
        if (!wall && !st.closed && ph >= openAt - CLOSE - 0.1 && !st.closing) {
          st.closing = true;
          o.onClose?.(st.k, spans[st.k]);
        }
        if (wall) {
          st.closed = true;
          st.closing = false;
        }
        st.drv.set(op, rat);
        st.open = op;
        st.rattle = rat;
        st.toOpen = toOpen;

        const lk = Math.max(rat, wall ? 0 : 1 - smooth(0, OPEN * 1.6, ph));
        st.leakU.uLeak.value = lk;
        st.leak.setEnabled(lk > 0.01);
        st.syncLeak();

        if (sunDir && sunDir.y > 0.05 && st.leak.isEnabled(false)) {
          const sp = spans[st.k];
          const wm = sp.computeWorldMatrix(true);
          wm.invertToRef(_inv);
          Vector3.TransformCoordinatesToRef(_v.set(0, -drop + 0.26, 0), wm, _pw);
          Vector3.TransformCoordinatesToRef(_v2.set(0, 0, 0), wm, _top);
          const hgt = _top.y - _pw.y;
          _pw.x -= (sunDir.x / sunDir.y) * hgt;
          _pw.z -= (sunDir.z / sunDir.y) * hgt;
          Vector3.TransformCoordinatesToRef(_pw, _inv, st.leak.position);
        }
        o.bands?.[st.k]?.setOn(1 - op);
      }
    };

    return { update, state };
  }

  blackTwin(o: { r?: number; puffs?: number; seed?: number } = {}) {
    const r = o.r ?? 4;
    const n = o.puffs ?? 5;
    const grp = attachVisibleProxy(new TransformNode('BlackTwin', this.scene));

    const geos = [];
    let s = o.seed ?? 3;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const g = icoVD(r * (0.45 + 0.3 * rnd()), 1);
      scaleVD(g, 1, 0.55, 1);
      translateVD(g, (rnd() - 0.5) * r * 1.3, (rnd() - 0.5) * r * 0.2, (rnd() - 0.5) * r * 1.3);
      geos.push(g);
    }
    const merged = mergeGeos(geos);
    const puff = vdToMesh('BlackTwin_Puff', merged, null, this.scene);
    this.umbralWrap(puff);
    puff.parent = grp;

    const m = this.low ? 30 : 70;
    const engine = this.scene.getEngine();
    const seeds = new Float32Array(m);
    for (let i = 0; i < m; i++) seeds[i] = Math.random();

    const uV = { value: new Vector2(1, 0) };
    const uR = { value: r };
    const uPx = { value: this.low ? 70 : 90 };

    const smMat = new ShaderMaterial(
      'blacktwin_smoke_mat',
      this.scene,
      { vertex: 'BlackTwinSmoke', fragment: 'BlackTwinSmoke' },
      {
        attributes: ['position', 'aS'],
        uniforms: ['worldView', 'projection', 'uTime', 'uV', 'uR', 'uPx', 'uInkCol'],
        needAlphaBlending: true,
      }
    );
    smMat.pointsCloud = true;
    smMat.disableDepthWrite = true;
    smMat.backFaceCulling = false;
    smMat.alphaMode = Constants.ALPHA_COMBINE;

    const syncSmoke = () => {
      smMat.setFloat('uTime', this.time.value);
      smMat.setVector2('uV', uV.value);
      smMat.setFloat('uR', uR.value);
      smMat.setFloat('uPx', uPx.value);
      smMat.setColor3('uInkCol', this.umbral.uInkCol.value);
    };
    this._registerShader(smMat, syncSmoke);

    const sm = new Mesh('BlackTwin_Smoke', this.scene);
    sm.setVerticesData(VertexBuffer.PositionKind, new Float32Array(m * 3), false);
    sm.setVerticesBuffer(new VertexBuffer(engine, seeds, 'aS', false, false, 1));
    sm.material = smMat;
    sm.alwaysSelectAsActiveMesh = true;
    sm.isPickable = false;
    sm.alphaIndex = 3;
    sm.parent = grp;

    return {
      object: grp,
      setVel: (vx: number, vz: number) => {
        uV.value.set(vx, vz);
        syncSmoke();
      },
    };
  }

  sunMote() {
    const grp = attachVisibleProxy(new TransformNode('SunMote', this.scene));
    const glowTex = this._glow();

    const makeBillboard = (name: string, hex: number, scale: number) => {
      const mat = new StandardMaterial(name + '_mat', this.scene);
      mat.disableLighting = true;
      mat.emissiveColor = hexToColor3(hex);
      mat.emissiveTexture = glowTex;
      mat.opacityTexture = glowTex;
      mat.alpha = 1;
      mat.disableDepthWrite = true;
      mat.backFaceCulling = false;
      mat.alphaMode = Constants.ALPHA_ADD;
      const mesh = vdToMesh(name, planeVD(1, 1, true), mat, this.scene);
      mesh.scaling.setAll(scale);
      mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
      mesh.alphaIndex = 4;
      mesh.parent = grp;
      return { mesh, mat };
    };

    const sp = makeBillboard('SunMote_Glow', 0xffd27a, 0.9);
    const core = makeBillboard('SunMote_Core', 0xfff4d6, 0.35);

    const st = { got: false, t: 0 };
    this._tick.push((dt) => {
      st.t += dt;
      const b = 0.6 + 0.12 * Math.sin(this.time.value * 2.2);
      if (!st.got) {
        if (!grp.metadata) grp.metadata = {};
        if (grp.metadata.y0 === undefined) grp.metadata.y0 = grp.position.y;
        grp.position.y = grp.metadata.y0 + 0.15 * Math.sin(this.time.value * 1.6);
        sp.mesh.scaling.setAll(0.9 * (1 + 0.15 * b));
      } else {
        const k = Math.max(0, 1 - st.t / 0.6);
        sp.mesh.scaling.setAll(0.9 + 3 * (1 - k));
        sp.mat.alpha = k;
        core.mat.alpha = k;
        grp.setEnabled(k > 0);
      }
    });

    return {
      object: grp,
      collect: () => {
        if (!st.got) {
          st.got = true;
          st.t = 0;
        }
      },
    };
  }
}
