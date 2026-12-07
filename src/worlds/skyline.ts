// Lumen per-biome skyline backdrop (Babylon.js 9.x): 3 concentric low-poly pastel hill/treeline/village rings.
// Single merged VertexData = 1 draw call, < 3.5k tris, fogEnabled:false, no shadows.
// Supports dynamic act-based horizon tinting via setTint(color, mix) and setFog / setFogColor(color).
import { Color3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, hexToColor3 } from '../core/math.js';

Effect.ShadersStore['lumenSkylineVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 color;
attribute float aFogW;
uniform mat4 worldViewProjection;
varying vec3 vCol;
varying float vFogW;
void main(void) {
  vCol = color.rgb;
  vFogW = aFogW;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenSkylineFragmentShader'] = /* glsl */ `
precision highp float;
uniform vec3 uFogCol;
uniform vec3 uTintCol;
uniform float uTintMix;
varying vec3 vCol;
varying float vFogW;
void main(void) {
  vec3 base = mix(vCol, uTintCol, uTintMix * (0.45 + 0.55 * vFogW));
  vec3 c = mix(base, uFogCol, clamp(vFogW, 0.0, 0.92));
  gl_FragColor = vec4(c, 1.0);
}
`;

export interface SkylineRing {
  radius: number;
  segments: number;
  baseY: number;
  minH: number;
  maxH: number;
  freqA: number;
  freqB: number;
  treeBumps: number;
  villageCount: number;
  botColor: number;
  topColor: number;
  fogBlend: number;
}

export interface SkylinePreset {
  fogColor: number;
  rings: SkylineRing[];
}

export interface SkylineOptions {
  biome?: string | SkylinePreset;
  center?: [number, number];
  seed?: number;
  fogColor?: number | Color3;
  quality?: string;
}

export interface SkylineUniforms {
  uFogCol: { value: Color3 };
  uTintCol: { value: Color3 };
  uTintMix: { value: number };
}

export interface SkylineHandle {
  group: Mesh;
  mesh: Mesh;
  material: ShaderMaterial;
  uniforms: SkylineUniforms;
  setFog: (c: Color3 | number) => void;
  setFogColor: (c: Color3 | number) => void;
  setTint: (hexOrColor: Color3 | number, mix?: number) => void;
  stats: {
    calls: number;
    tris: number;
    rings: number;
  };
}

export const SKYLINE_PRESETS: Record<string, SkylinePreset> = {
  'dawn-meadow': {
    fogColor: 0xdcd8cc,
    rings: [
      {
        // Mid windswept mesas & rolling steppe hills fading into ivory mist
        radius: 295,
        segments: 96,
        baseY: -12,
        minH: 15,
        maxH: 38,
        freqA: 4,
        freqB: 11,
        treeBumps: 2.2,
        villageCount: 3,
        botColor: 0x9ea59c,
        topColor: 0x8e9896,
        fogBlend: 0.44,
      },
      {
        // Far misty Forbidden Lands ridge
        radius: 405,
        segments: 84,
        baseY: -16,
        minH: 26,
        maxH: 56,
        freqA: 3,
        freqB: 7,
        treeBumps: 1.0,
        villageCount: 0,
        botColor: 0xb6bcb8,
        topColor: 0xa8b2b6,
        fogBlend: 0.68,
      },
      {
        // Distant pale-ivory mountain silhouette dissolving into luminous horizon haze
        // Kept <= 80 m at R=525 m (~8.6 deg) so low-west Counter-Sun (11-20 deg) always sits clearly above horizon
        radius: 525,
        segments: 72,
        baseY: -22,
        minH: 36,
        maxH: 78,
        freqA: 2,
        freqB: 5,
        treeBumps: 0.0,
        villageCount: 0,
        botColor: 0xd0d0ca,
        topColor: 0xc6c8c6,
        fogBlend: 0.84,
      },
    ],
  },
  'elder-canopy': {
    fogColor: 0x9ab89e,
    rings: [
      {
        radius: 270,
        segments: 84,
        baseY: -14,
        minH: 28,
        maxH: 64,
        freqA: 5,
        freqB: 13,
        treeBumps: 5.5,
        villageCount: 0,
        botColor: 0x628072,
        topColor: 0x4f6d64,
        fogBlend: 0.42,
      },
      {
        radius: 395,
        segments: 72,
        baseY: -18,
        minH: 48,
        maxH: 96,
        freqA: 3,
        freqB: 8,
        treeBumps: 2.0,
        villageCount: 0,
        botColor: 0x7c969a,
        topColor: 0x6c8692,
        fogBlend: 0.68,
      },
    ],
  },
};

function ridgeHeight(angle: number, r: SkylineRing, seed: number): number {
  const a = angle + seed * 0.73;
  const w1 = 0.5 + 0.5 * Math.sin(a * r.freqA + 0.8);
  const w2 = 0.5 + 0.5 * Math.sin(a * r.freqB + 2.1 + seed);
  const w3 = 0.5 + 0.5 * Math.cos(a * (r.freqB + 4) - 1.3);
  let h = r.minH + (r.maxH - r.minH) * (0.52 * w1 + 0.33 * w2 + 0.15 * w3);
  if (r.treeBumps > 0) {
    // Soft scalloped treeline crown silhouettes on mid hills
    const crown = Math.abs(Math.sin(a * 42 + seed * 3.1)) * 0.65 + Math.abs(Math.cos(a * 67)) * 0.35;
    h += crown * r.treeBumps;
  }
  return h;
}

function toColor3(hexOrColor: Color3 | number): Color3 {
  return hexOrColor instanceof Color3 ? hexOrColor.clone() : hexToColor3(hexOrColor);
}

export function buildSkyline(scene: Scene, opts: SkylineOptions = {}): SkylineHandle {
  const biome = opts.biome || 'dawn-meadow';
  const preset: SkylinePreset =
    typeof biome === 'string'
      ? SKYLINE_PRESETS[biome] || SKYLINE_PRESETS['dawn-meadow']
      : biome;
  const center = opts.center || [0, 0];
  const seed = opts.seed ?? 17;

  const pos: number[] = [];
  const col: number[] = []; // 4-float RGBA per vertex for Babylon VertexBuffer.ColorKind
  const fogW: number[] = []; // per-vertex atmospheric fog weight (0..1)
  const idx: number[] = [];

  preset.rings.forEach((ring, ri) => {
    const seg = ring.segments;
    const cBot = hexToColor3(ring.botColor);
    const cTop = hexToColor3(ring.topColor);
    const baseVert = pos.length / 3;

    // 2 vertical tiers: bottom skirt -> ridge crest (inward-facing cylinder strip)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = ca * ring.radius;
      const rz = sa * ring.radius;
      const h = ridgeHeight(a, ring, seed + ri * 11);

      // Bottom vertex (blends heavily into horizon mist)
      pos.push(rx, ring.baseY, rz);
      col.push(cBot.r, cBot.g, cBot.b, 1.0);
      fogW.push(Math.min(1, ring.fogBlend + 0.28));

      // Crest vertex (keeps clean pastel hill silhouette against sky)
      pos.push(rx, h, rz);
      col.push(cTop.r, cTop.g, cTop.b, 1.0);
      fogW.push(ring.fogBlend);
    }

    for (let i = 0; i < seg; i++) {
      const b0 = baseVert + i * 2;
      const t0 = b0 + 1;
      const b1 = b0 + 2;
      const t1 = b0 + 3;
      // Inward-facing triangles (visible from inside the valley)
      idx.push(b0, t0, t1, b0, t1, b1);
    }

    // Optional tiny distant village gable/spire silhouettes on the mid ridge (cheap 6-tri cottages)
    if (ring.villageCount > 0) {
      const vCol = Color3.Lerp(cTop, hexToColor3(0xeedcc8), 0.35);
      const roofCol = Color3.Lerp(cTop, hexToColor3(0xc88a82), 0.42);
      const placedAngles = [-0.62, 0.45, 2.38]; // scenic bearings: west ridge, east ridge, far north-west
      for (let v = 0; v < Math.min(ring.villageCount, placedAngles.length); v++) {
        const ang0 = placedAngles[v];
        for (let k = -1; k <= 1; k++) {
          const a = ang0 + k * 0.032;
          const h = ridgeHeight(a, ring, seed + ri * 11) - 1.2;
          const rIn = ring.radius - 4;
          const cx = Math.cos(a) * rIn;
          const cz = Math.sin(a) * rIn;
          // Tangent along ring
          const tx = -Math.sin(a);
          const tz = Math.cos(a);
          const hw = k === 0 ? 4.2 : 3.0;
          const bh = k === 0 ? 7.5 : 5.0;
          const rh = k === 0 ? 5.2 : 3.4;
          const bv = pos.length / 3;
          // Wall quad (facing center) + roof gable peak
          pos.push(
            cx - tx * hw, h, cz - tz * hw,
            cx + tx * hw, h, cz + tz * hw,
            cx + tx * hw, h + bh, cz + tz * hw,
            cx - tx * hw, h + bh, cz - tz * hw,
            cx, h + bh + rh, cz
          );
          for (let j = 0; j < 4; j++) {
            col.push(vCol.r, vCol.g, vCol.b, 1.0);
            fogW.push(ring.fogBlend + 0.08);
          }
          col.push(roofCol.r, roofCol.g, roofCol.b, 1.0);
          fogW.push(ring.fogBlend + 0.05);
          idx.push(bv, bv + 2, bv + 1, bv, bv + 3, bv + 2, bv + 3, bv + 4, bv + 2);
        }
      }
    }
  });

  const vd = new VertexData();
  vd.positions = new Float32Array(pos);
  vd.colors = new Float32Array(col);
  vd.indices = new Uint32Array(idx);

  const initFog = toColor3(opts.fogColor ?? preset.fogColor);
  const uniforms: SkylineUniforms = {
    uFogCol: { value: initFog },
    uTintCol: { value: Color3.White() },
    uTintMix: { value: 0.0 },
  };

  const biomeName = typeof biome === 'string' ? biome : 'custom';
  const mat = new ShaderMaterial(
    `SkylineMat_${biomeName}`,
    scene,
    { vertex: 'lumenSkyline', fragment: 'lumenSkyline' },
    {
      attributes: ['position', 'color', 'aFogW'],
      uniforms: ['worldViewProjection', 'uFogCol', 'uTintCol', 'uTintMix'],
      needAlphaBlending: false,
    }
  );
  mat.backFaceCulling = false;
  mat.disableDepthWrite = false;
  mat.fogEnabled = false;
  mat.setColor3('uFogCol', uniforms.uFogCol.value);
  mat.setColor3('uTintCol', uniforms.uTintCol.value);
  mat.setFloat('uTintMix', uniforms.uTintMix.value);

  const mesh = new Mesh(`Skyline_${biomeName}`, scene);
  vd.applyToMesh(mesh, false);
  mesh.setVerticesData('aFogW', new Float32Array(fogW), false, 1);
  mesh.material = mat;
  mesh.position.set(center[0], 0, center[1]);
  mesh.receiveShadows = false;
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = 0;

  Object.defineProperty(mesh, 'visible', {
    get() {
      return mesh.isVisible;
    },
    set(v: boolean) {
      mesh.isVisible = !!v;
      mesh.setEnabled(!!v);
    },
    configurable: true,
  });

  const setFogColor = (c: Color3 | number): void => {
    if (c instanceof Color3) uniforms.uFogCol.value.copyFrom(c);
    else uniforms.uFogCol.value.copyFrom(hexToColor3(c));
    mat.setColor3('uFogCol', uniforms.uFogCol.value);
  };

  const setTint = (hexOrColor: Color3 | number, mix = 0): void => {
    if (hexOrColor instanceof Color3) uniforms.uTintCol.value.copyFrom(hexOrColor);
    else uniforms.uTintCol.value.copyFrom(hexToColor3(hexOrColor));
    uniforms.uTintMix.value = clamp(mix, 0, 1);
    mat.setColor3('uTintCol', uniforms.uTintCol.value);
    mat.setFloat('uTintMix', uniforms.uTintMix.value);
  };

  return {
    group: mesh,
    mesh,
    material: mat,
    uniforms,
    setFog: setFogColor,
    setFogColor,
    setTint,
    stats: {
      calls: 1,
      tris: idx.length / 3,
      rings: preset.rings.length,
    },
  };
}
