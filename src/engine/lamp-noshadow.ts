// Canon (Paul, Dec 14 2026): "There should never be shadows in the lamp lights' radius."
// Every lit material (PBR + Standard, registered globally before the scene builds) fades its shadow term to 1 inside each
// Golden Lamp's sanctuary radius (the same radius nearLamp() uses for the safe zone), so no sun / Anti-Sun / mover shadow
// is ever visible on anything standing in a lamp ring. Only the shadow factor is touched, via a regex on Babylon's
// "shadow=computeShadow...;" lines, so materials that receive no shadows compile exactly as before. The global bias and
// the Fence_Meadow_Cast footing bias are untouched (this happens in the lit pass, not the shadow-map pass).
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import { RegisterMaterialPlugin } from '@babylonjs/core/Materials/materialPluginManager';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import { PBRBaseMaterial } from '@babylonjs/core/Materials/PBR/pbrBaseMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';

export const LAMP_ZONES_MAX = 16;
const zones = new Float32Array(LAMP_ZONES_MAX * 4);
let source: (() => { pos: Vector3; r: number }[]) | null = null;
let radiusMul: () => number = () => 1;
let lastFrame = -1;

/** main.ts hands over the live lamp list (positions + sanctuary radius) and the Feel Tuner radius multiplier. */
export function setLampZoneSource(fn: () => { pos: Vector3; r: number }[], mul: () => number): void {
  source = fn;
  radiusMul = mul;
  lastFrame = -1;
}

function refresh(frame: number): void {
  if (frame === lastFrame) return;
  lastFrame = frame;
  zones.fill(0);
  const ls = source ? source() : [];
  const k = radiusMul();
  for (let i = 0, n = Math.min(ls.length, LAMP_ZONES_MAX); i < n; i++) {
    zones[i * 4] = ls[i].pos.x;
    zones[i * 4 + 1] = ls[i].pos.y;
    zones[i * 4 + 2] = ls[i].pos.z;
    zones[i * 4 + 3] = ls[i].r * k;
  }
}

class LampNoShadowPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'LumenLampNoShadow', 210, { LUMEN_LAMP_NOSHADOW: false });
    this._enable(true);
  }
  override prepareDefines(defines: any): void {
    defines.LUMEN_LAMP_NOSHADOW = true;
  }
  override getClassName(): string {
    return 'LampNoShadowPlugin';
  }
  override getUniforms() {
    return {
      ubo: [{ name: 'uLampZones', size: 4, type: 'vec4', arraySize: LAMP_ZONES_MAX }],
      fragment: `uniform vec4 uLampZones[${LAMP_ZONES_MAX}];`,
    };
  }
  override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    const scene = this._material.getScene();
    refresh(scene.getFrameId());
    uniformBuffer.updateArray('uLampZones', zones as unknown as number[]);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: /* glsl */ `
        float lumenLampLit = 0.0;
        for (int li = 0; li < ${LAMP_ZONES_MAX}; li++) {
          vec4 lz = uLampZones[li];
          if (lz.w <= 0.0) break; // zones are packed from slot 0: stop at the first empty one (L1 has 8 lamps)
          {
            float ld = length(vPositionW.xz - lz.xz);
            float lin = 1.0 - smoothstep(lz.w * 0.92, lz.w, ld);
            lin *= 1.0 - step(lz.w, abs(vPositionW.y - lz.y));
            lumenLampLit = max(lumenLampLit, lin);
          }
        }
      `,
      '!(shadow\\s*=\\s*computeShadow[^;]*;)': '$1 shadow = mix(shadow, 1.0, lumenLampLit);',
    };
  }
}

let installed = false;
/** Call once before any material is created. */
export function installLampNoShadow(): void {
  if (installed) return;
  installed = true;
  RegisterMaterialPlugin('LumenLampNoShadow', (m) =>
    m instanceof PBRBaseMaterial || m instanceof StandardMaterial ? new LampNoShadowPlugin(m) : null
  );
}
