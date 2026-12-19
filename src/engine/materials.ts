// Shared PBRMaterial factory and composable Babylon MaterialPluginBase plugins
// (replacing Three.js onBeforeCompile string-patching with first-class Babylon shader plugins).
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { Material } from '@babylonjs/core/Materials/material';
import { RegisterClass } from '@babylonjs/core/Misc/typeStore';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

import { hexToColor3 } from '../core/math.js';

export const windTimeRef = { value: 0 };

// ---------------------------------------------------------------- WindMaterialPlugin
export class WindMaterialPlugin extends MaterialPluginBase {
  amp: number;
  timeRef: { value: number };

  constructor(material: Material, amp = 0.05, timeRef = windTimeRef) {
    super(material, 'LumenWind', 200, { LUMEN_WIND: true });
    this.amp = amp;
    this.timeRef = timeRef;
    this._enable(true);
  }

  override copyTo(target: WindMaterialPlugin): void {
    target.amp = this.amp;
    target.timeRef = this.timeRef;
  }

  override getClassName(): string {
    return 'LumenWindPlugin';
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uWindTime', size: 1, type: 'float' },
        { name: 'uWindAmp', size: 1, type: 'float' },
      ],
      vertex: /* glsl */ `
        #ifdef LUMEN_WIND
          uniform float uWindTime;
          uniform float uWindAmp;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat('uWindTime', this.timeRef.value);
    uniformBuffer.updateFloat('uWindAmp', this.amp);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_UPDATE_WORLDPOS: /* glsl */ `
          #ifdef LUMEN_WIND
            float _lhh = max(positionUpdated.y - 0.6, 0.0);
            vec3 _lip = vec3(finalWorld[3].x, finalWorld[3].y, finalWorld[3].z);
            float _lsw = sin(uWindTime * 1.3 + _lip.x * 0.37 + _lip.z * 0.23)
              + 0.45 * sin(uWindTime * 3.4 + positionUpdated.x * 1.3 + positionUpdated.z * 0.9);
            worldPos.x += _lsw * uWindAmp * _lhh;
            worldPos.z += cos(uWindTime * 1.05 + _lip.z * 0.31 + positionUpdated.y) * uWindAmp * 0.6 * _lhh;
          #endif
        `,
      };
    }
    return null;
  }
}

// ---------------------------------------------------------------- RimMaterialPlugin (Foto & fxKit.rim)
export class RimMaterialPlugin extends MaterialPluginBase {
  rimColor: Color3;
  rimStrength: number;
  rimPower: number;
  selfLightScale: number;

  constructor(
    material: Material,
    opts: { color?: Color3; strength?: number; power?: number; selfLight?: number } = {}
  ) {
    super(material, 'LumenRim', 210, { LUMEN_RIM: true });
    this.rimColor = opts.color ? opts.color.clone() : hexToColor3(0x8ff4ff);
    this.rimStrength = opts.strength ?? 0.9;
    this.rimPower = opts.power ?? 2.2;
    this.selfLightScale = opts.selfLight ?? 1.0;
    this._enable(true);
  }

  override getClassName(): string {
    return 'LumenRimPlugin';
  }

  override copyTo(target: RimMaterialPlugin): void {
    target.rimColor.copyFrom(this.rimColor);
    target.rimStrength = this.rimStrength;
    target.rimPower = this.rimPower;
    target.selfLightScale = this.selfLightScale;
  }

  override getUniforms() {
    return {
      ubo: [
        { name: 'uRimColor', size: 3, type: 'vec3' },
        { name: 'uRimStrength', size: 1, type: 'float' },
        { name: 'uRimPower', size: 1, type: 'float' },
      ],
      fragment: /* glsl */ `
        #ifdef LUMEN_RIM
          uniform vec3 uRimColor;
          uniform float uRimStrength;
          uniform float uRimPower;
        #endif
      `,
    };
  }

  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uRimColor', this.rimColor);
    uniformBuffer.updateFloat('uRimStrength', this.rimStrength);
    uniformBuffer.updateFloat('uRimPower', this.rimPower);
  }

  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'fragment') {
      return {
        CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: /* glsl */ `
          #ifdef LUMEN_RIM
            float _lFres = pow(1.0 - clamp(abs(dot(normalW, viewDirectionW)), 0.0, 1.0), uRimPower);
            finalEmissive += uRimColor * _lFres * uRimStrength;
          #endif
        `,
      };
    }
    return null;
  }
}

export function addWind(mat: Material, amp: number, _key?: string): Material {
  if ((mat as any)._lumenWindPlugin) return mat;
  (mat as any)._lumenWindPlugin = new WindMaterialPlugin(mat, amp, windTimeRef);
  return mat;
}

RegisterClass('BABYLON.LumenWindPlugin', WindMaterialPlugin);
RegisterClass('BABYLON.LumenRimPlugin', RimMaterialPlugin);

export function createMaterialKit(scene: Scene, tex: Record<string, BaseTexture>) {
  function M(color: number | Color3, o: Record<string, any> = {}): PBRMaterial {
    const mat = new PBRMaterial('m_' + Math.random().toString(36).slice(2, 7), scene);
    mat.albedoColor = color instanceof Color3 ? color.clone() : hexToColor3(color);
    mat.metallic = o.metalness ?? 0.0;
    mat.roughness = o.roughness ?? 0.88;
    // Match Three.js MeshStandardMaterial default specular dielectric feel without harsh wet plastic sheen
    mat.metallicF0Factor = 0.25;
    if (o.map) mat.albedoTexture = o.map;
    if (o.normalMap) {
      mat.bumpTexture = o.normalMap;
      if (o.normalScale != null) {
        mat.bumpTexture.level = typeof o.normalScale === 'number' ? o.normalScale : (o.normalScale.x ?? 1);
      }
    }
    if (o.emissive != null) {
      mat.emissiveColor = o.emissive instanceof Color3 ? o.emissive.clone() : hexToColor3(o.emissive);
      mat.emissiveIntensity = o.emissiveIntensity ?? 1.0;
    } else if (o.emissiveIntensity != null) {
      mat.emissiveIntensity = o.emissiveIntensity;
    }
    if (o.transparent) {
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      mat.alpha = o.opacity ?? 1.0;
    } else if (o.alphaTest && o.alphaTest > 0) {
      mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
      mat.alphaCutOff = o.alphaTest;
      if (mat.albedoTexture) mat.albedoTexture.hasAlpha = true;
    }
    if (o.opacity != null && !o.transparent) mat.alpha = o.opacity;
    if (o.depthWrite === false) mat.disableDepthWrite = true;
    if (o.side === 'double' || o.doubleSide === true) {
      mat.backFaceCulling = false;
      mat.twoSidedLighting = true;
    }
    if (o.polygonOffset) {
      mat.zOffset = o.polygonOffsetFactor ?? -2;
      mat.zOffsetUnits = o.polygonOffsetUnits ?? -2;
    }
    if (o.fog === false) mat.fogEnabled = false;
    if (o.flatShading) (mat as any)._flatShading = true;
    return mat;
  }

  function makeUnlit(color: number | Color3, o: Record<string, any> = {}): StandardMaterial {
    const mat = new StandardMaterial('u_' + Math.random().toString(36).slice(2, 7), scene);
    mat.disableLighting = true;
    mat.emissiveColor = color instanceof Color3 ? color.clone() : hexToColor3(color);
    if (o.map) {
      mat.emissiveTexture = o.map;
      if (o.transparent || o.alphaTest) {
        mat.opacityTexture = o.map;
        o.map.hasAlpha = true;
      }
    }
    if (o.opacity != null) mat.alpha = o.opacity;
    if (o.depthWrite === false) mat.disableDepthWrite = true;
    if (o.side === 'double' || o.doubleSide === true) mat.backFaceCulling = false;
    if (o.additive) mat.alphaMode = Constants.ALPHA_ADD;
    if (o.fog === false) mat.fogEnabled = false;
    return mat;
  }

  function leafMat(map: BaseTexture, amp: number, key: string) {
    map.hasAlpha = true;
    const m = M(0xffffff, {
      map,
      alphaTest: 0.5,
      doubleSide: true,
      roughness: 0.75,
      emissive: 0x0a1a10,
      emissiveIntensity: 1,
    });
    addWind(m, amp, key);
    return { m };
  }

  const mat: Record<string, PBRMaterial> = {
    wall: M(0xffffff, { map: tex.plaster }),
    wall2: M(0xf0e0c8, { map: tex.plaster }),
    wall3: M(0xd8cbb8, { map: tex.plaster }),
    roof: M(0xa0503a, { map: tex.roof, flatShading: true }),
    roof2: M(0x5d6a86, { map: tex.roof, flatShading: true }),
    roof3: M(0x7a5a3a, { map: tex.roof, flatShading: true }),
    wood: M(0xffffff, { map: tex.wood }),
    darkwood: M(0x5a4030, { map: tex.wood }),
    stone: M(0xffffff, { map: tex.stone, normalMap: tex.stoneN, roughness: 0.95 }),
    door: M(0x5a3a22, { map: tex.wood }),
    window: M(0xffe9a8, { emissive: 0xffb050, emissiveIntensity: 0.6 }),
    hedge: M(0x2f5a3a, { flatShading: true }),
    bark: M(0xffffff, { map: tex.bark, normalMap: tex.barkN, roughness: 0.95 }),
    path: M(0xb59c72, { roughness: 1, map: tex.groundNoise }),
    awningA: M(0xc94f5f, { doubleSide: true }),
    awningB: M(0x4f7fc9, { doubleSide: true }),
    vine: M(0x7ffff0, { emissive: 0x3fe0c8, emissiveIntensity: 1.4 }),
    lampGlow: M(0xffd28a, { emissive: 0xffa040, emissiveIntensity: 4 }),
  };

  const leafD = leafMat(tex.leafDense, 0.012, 'ld');
  const leafL = leafMat(tex.leafLight, 0.016, 'll');
  tex.grass.hasAlpha = true;
  const grassM = M(0xffffff, { map: tex.grass, alphaTest: 0.45, doubleSide: true, roughness: 1 });
  addWind(grassM, 0.18, 'g');

  return { M, makeUnlit, addWind, mat, leafD, leafL, grassM };
}
