// Phase B (village): world-space triplanar albedo + derivative bump for StandardMaterials.
// Greybox boxes, merged art meshes and the height-grid ground have no usable UVs, so the texture is projected from
// vPositionW on the three axes and blended by the surface normal. The albedo luminance also drives a screen-space
// bump (Mikkelsen's surface-gradient trick) so cobbles, mortar, timber grain and grass read with real relief under
// the sun and keep the Phase A cast shadows. Attached per material (never registered globally), so Level 1 is untouched.
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { Material } from '@babylonjs/core/Materials/material';
import type { UniformBuffer } from '@babylonjs/core/Materials/uniformBuffer';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

export interface TriplanarOpts { scale: number; bump?: number; mix?: number; contrast?: number; fill?: number }

export class TriplanarPlugin extends MaterialPluginBase {
  private readonly tex: BaseTexture;
  private readonly o: Required<TriplanarOpts>;
  constructor(material: Material, tex: BaseTexture, opts: TriplanarOpts) {
    super(material, 'LumenTriplanar', 200, { LUMEN_TRIPLANAR: false });
    this.tex = tex;
    this.o = { bump: 0.6, mix: 1, contrast: 1, fill: 0, ...opts };
    this._enable(true);
  }
  override prepareDefines(defines: any): void { defines.LUMEN_TRIPLANAR = true; }
  override getClassName(): string { return 'TriplanarPlugin'; }
  override getSamplers(samplers: string[]): void { samplers.push('triTex'); }
  override getActiveTextures(active: BaseTexture[]): void { active.push(this.tex); }
  override getUniforms() {
    return { ubo: [{ name: 'triParams', size: 4, type: 'vec4' }, { name: 'triFill', size: 1, type: 'float' }], fragment: 'uniform vec4 triParams;\nuniform float triFill;' };
  }
  override bindForSubMesh(ubo: UniformBuffer): void {
    ubo.updateFloat4('triParams', this.o.scale, this.o.bump, this.o.mix, this.o.contrast);
    ubo.updateFloat('triFill', this.o.fill);
    ubo.setTexture('triTex', this.tex);
  }
  override getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'uniform sampler2D triTex;',
      // vertical faces only: soft sky/bounce fill scaled by the textured albedo
      CUSTOM_FRAGMENT_BEFORE_FOG: 'color.rgb += baseColor.rgb * triFill * vec3(0.95, 0.97, 1.05) * (1.0 - abs(normalW.y));',
      CUSTOM_FRAGMENT_UPDATE_DIFFUSE: /* glsl */ `
        {
          vec3 tp = vPositionW * triParams.x;
          vec3 tw = pow(abs(normalW), vec3(4.0)); tw /= (tw.x + tw.y + tw.z + 1e-4);
          vec3 tc = texture2D(triTex, tp.zy).rgb * tw.x + texture2D(triTex, tp.xz).rgb * tw.y + texture2D(triTex, tp.xy).rgb * tw.z;
          tc = clamp((tc - 0.5) * triParams.w + 0.5, 0.0, 1.0);
          tc = mix(vec3(dot(tc, vec3(0.3333))) * 0.15 + tc * 0.85, tc, 1.0 - smoothstep(0.03, 0.12, length(fwidth(tp))));
          baseColor.rgb *= mix(vec3(1.0), tc * 1.6, triParams.z);
          // relief from a blurrier mip (bias 2) so the screen-space derivative doesn't sparkle on fine albedo
          vec3 hc = texture2D(triTex, tp.zy, 2.0).rgb * tw.x + texture2D(triTex, tp.xz, 2.0).rgb * tw.y + texture2D(triTex, tp.xy, 2.0).rgb * tw.z;
          float th = dot(hc, vec3(0.3333));
          vec3 dpx = dFdx(vPositionW), dpy = dFdy(vPositionW);
          float dhx = dFdx(th), dhy = dFdy(th);
          vec3 r1 = cross(dpy, normalW), r2 = cross(normalW, dpx);
          float det = dot(dpx, r1);
          // surface gradient in world units: height = luminance * (bump * 3% of the tile size), clamped so no pixel flips
          vec3 sg = sign(det) * (dhx * r1 + dhy * r2) / max(abs(det), 1e-10);
          sg *= triParams.y * 0.03 / triParams.x;
          // fade the relief out with distance so far tiles don't sparkle
          sg *= 1.0 - smoothstep(0.02, 0.09, length(fwidth(tp)));
          float sl = length(sg); if (sl > 0.8) sg *= 0.8 / sl;
          if (sl == sl) normalW = normalize(normalW - sg);
        }
      `,
    };
  }
}
