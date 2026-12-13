// Temple of Light as painted sky art on Level 1 (Paul, Dec 11 2026: "part of the art, not a rendered model",
// "the background, like the intro video"; target frame paul-ref-intro-sky.jpg: a small temple on a golden cloud,
// far away, visible from the level start). Dec 12 2026, Paul: "needs to be closer to the middle": now centred
// horizontally over the main walk (camera faces north); on portrait screens it also sits a little lower, just under
// the stacked phone goal banner, while landscape/desktop keep it high enough to clear the centre hint toasts.
// One flat card with the supplied TEMPLE_CLOUD_CARD art (512 px; 256 px on mobile/low), embedded as WebP.
// Skybox-style: the card sits at a fixed WORLD offset from the camera position and ignores camera rotation, so it
// stays put in the sky as Foto walks and slides naturally when the player turns the camera. It is billboarded.
// Visual only: unlit, alpha-blended, no depth write, not pickable, no shadows, no colliders, not in w.occ / w.shadeCasters.
import { Color3, Vector3, Vector4 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

import { TEMPLE_ISLAND_256_WEBP } from './temple-island-art.js';
import { skyCloudLift } from '../../engine/cloud-lift.js';

// Placement. OFFSET is the card centre relative to the camera, in world metres (+X = east = screen-left when facing
// north, +Z = north, +Y = up). SIZE is the card's world width (= height, the art is square).
// Dec 13 2026 (Paul: "a little higher and further away"; then "you can barely make out its features"): desktop moved from
// (0, 64, 440) size 72 to (0, 104, 560) size 116. That lifts the card from 8.3 deg to 10.5 deg above the camera, clear of the
// gameplay drift clouds (y 32-34 at z 169-237, ~7 deg +- 3) that used to sit across its lower half, and 27% farther back.
// The art is cropped to the painted island (like phones) and drawn a third larger on screen, so its columns and dome read.
// Dec 13 (Paul, v8.0.6 on phone: "painted into the background image"; target = the intro's closing meadow frame): the card is now the
// intro's own small floating rotunda island (cream haze baked in), far away (560 m, beyond sky clouds / skyline / trees, which draw over it),
// low near the treeline above the gate, no halo, feathered edges.
export const TEMPLE_CARD_OFFSET = new Vector3(0, 129, 560);
// Portrait screens stack the goal banner lower, so the centred card sits lower there to stay just under it.
export const TEMPLE_CARD_Y_PORTRAIT = 58;
export const TEMPLE_CARD_SIZE = 72;
/** Portrait only: extra visual elevation (tan, about 3.7 deg) of the low drift clouds near the temple's line of sight, so they clear the raised dome. */
export const TEMPLE_PORTRAIT_CLOUD_LIFT = 0.065;
/** Desktop only: the same visual-only knob, negative = the low drift clouds near the temple's line of sight sit a hair lower (tan, about 0.4 deg), so the band keeps clear of the dome keel while it drifts. The temple card itself does not move. */
export const TEMPLE_DESKTOP_CLOUD_DROP = -0.007;
/** Desktop look: cropped art, lifted contrast (offsets the ACES + contrast + vignette pass), screen-space unsharp. */
export const TEMPLE_CARD_DESKTOP = { pop: 0, halo: 0, sharp: 0.2 };
// Phones (Sentinel 8ed7527 + 2ff5435 T3): the HUD owns the top of a phone screen at spawn, so phones get their own
// SKY SLOT instead of the desktop card. The card is cropped to the painted art (no empty margins, so the box
// Sentinel measures is the temple itself), sized to ~90-95 px tall, centred, and lifted in contrast (no haze, more
// saturation and punch, plus a soft deep-cerulean sky halo inside the quad). It never leaves the sky: same 440 m distance as
// desktop, only Y and size change. The slot is kept free of HUD by CSS (landscape goal banner moved to the top-right
// slot) and by TEMPLE_PHONE_HINT_TOP (the pinned walk hint stays below the slot). Desktop keeps OFFSET.y = 64, SIZE = 72.
export const TEMPLE_CARD_PHONE = {
  /** Y offset above the camera and card width in metres AT 440 m (scaled by dist/440, same screen footprint). */
  landscape: { y: 124, size: 165 },
  portrait: { y: 61, size: 74 },
  /**
   * Phones put the card at 125 m (was 100; Paul Dec 13: "higher and further away") on the same sight line (identical screen
   * footprint, offset scaled about the camera) and about 2 deg higher in landscape (portrait is boxed in by the stacked HUD: it keeps its slot, a little larger).
   * At 440 m the painted skyline (~130 m) and the sky clouds (~195 m) sit in front of the card and hid its lower half
   * and dome (Sentinel: "a faint cloud wisp"). At 125 m only HUD-level foreground is nearer; it still has no depth write.
   */
  dist: 560,
  /** The distance the landscape/portrait y and size above are written for (they scale by dist / refZ). */
  refZ: 560,
  /** UV crop of the 1:1 art: x 0.03..0.97, y 0.10..0.883 (the island is x .05-.94, y .16-.84). */
  crop: { u0: 0, du: 1, v0: 0, dv: 1 },
  /** Contrast lift strength (0 = desktop look) and the sky halo opacity behind the island. */
  pop: 0,
  halo: 0,
  sharp: 0.25,
};
/** Minimum top (css px) of the pinned walk hint on phones in Level 1, so it never covers the temple's sky slot. */
export const TEMPLE_PHONE_HINT_TOP = { landscape: 146, portrait: 268 };
export const isTemplePhone = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 600;
/** Light aerial haze toward the horizon colour (0..1). Kept low so the magenta veins stay readable. */
export const TEMPLE_CARD_HAZE = 0.05;
export const TEMPLE_CARD_ALPHA = 0.96;
const HAZE_COLOR = new Color3(0.93, 0.89, 0.8);

Effect.ShadersStore['lumenTempleCardVertexShader'] = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUv;
void main(void) {
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenTempleCardFragmentShader'] = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uHazeCol;
uniform vec3 uTintCol;
uniform float uHaze;
uniform float uTintMix;
uniform float uAlpha;
uniform vec4 uCrop;
uniform float uPop;
uniform float uHalo;
uniform float uSharp;
void main(void) {
  vec2 cuv = uCrop.xy + vUv * uCrop.zw;
  vec4 t = texture2D(uTex, cuv, -0.5);
  vec3 c = t.rgb;
  // screen-space unsharp: the 512 px art is minified 3-4x on screen, so trilinear mips soften its columns and cornice.
  // Add back the difference to a 4-tap blur one screen pixel wide (weighted by alpha so the island edge stays clean).
  vec2 sx = dFdx(cuv) * 0.9, sy = dFdy(cuv) * 0.9;
  vec3 bl = 0.25 * (texture2D(uTex, cuv + sx, -0.5).rgb + texture2D(uTex, cuv - sx, -0.5).rgb + texture2D(uTex, cuv + sy, -0.5).rgb + texture2D(uTex, cuv - sy, -0.5).rgb);
  c = clamp(c + (c - bl) * uSharp * 2.2 * t.a, 0.0, 1.0);
  // phones: punchier colour so the island separates from the pale sky (uPop = 0 on desktop: unchanged)
  float g0 = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, clamp(mix(vec3(g0), c, 1.45), 0.0, 1.0), uPop);
  c = mix(c, clamp((c * 1.22 - 0.42) * 1.3 + 0.5, 0.0, 1.0), uPop);
  // phones: let the lit cream of the temple and cloud island glow brighter than the dawn sky behind it
  c = mix(c, min(c * vec3(1.5, 1.45, 1.3), vec3(1.0)), uPop);
  // magenta/violet veins: blue and red well above green. Protect them from the haze so the glow stays readable.
  float vein = smoothstep(0.06, 0.22, min(c.b, c.r) - c.g) * smoothstep(0.25, 0.5, c.b);
  c = mix(c, uTintCol * dot(c, vec3(0.3, 0.59, 0.11)) * 1.15, uTintMix * 0.5);
  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 hazed = mix(c, uHazeCol * (0.8 + 0.3 * lum), uHaze * (1.0 - 0.5 * uPop));
  c = mix(hazed, c, vein);
  // feathered quad edges: the card melts into the sky, no rectangle
  vec2 fe = smoothstep(0.0, 0.1, vUv) * smoothstep(0.0, 0.1, 1.0 - vUv);
  float a = t.a * uAlpha * fe.x * fe.y;
  // soft deep-cerulean halo behind the island (phones only), contained in the cropped quad
  gl_FragColor = vec4(c, a);
}
`;

export interface TempleHorizonHandle {
  mesh: Mesh;
  update: () => void;
  setTint: (c: Color3 | number, mix?: number) => void;
  stats: { calls: number; tris: number; texSize: number };
}

export function buildTempleHorizon(scene: Scene, parent: any, quality = 'high'): TempleHorizonHandle {
  void quality;
  const tex = new Texture(TEMPLE_ISLAND_256_WEBP, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  const mat = new ShaderMaterial('L1TempleHorizonMat', scene, { vertex: 'lumenTempleCard', fragment: 'lumenTempleCard' }, {
    attributes: ['position', 'uv'],
    uniforms: ['worldViewProjection', 'uHazeCol', 'uTintCol', 'uHaze', 'uTintMix', 'uAlpha', 'uCrop', 'uPop', 'uHalo', 'uSharp'],
    samplers: ['uTex'],
    needAlphaBlending: true,
  });
  mat.setTexture('uTex', tex);
  mat.setColor3('uHazeCol', HAZE_COLOR);
  mat.setColor3('uTintCol', Color3.White());
  mat.setFloat('uHaze', TEMPLE_CARD_HAZE);
  mat.setFloat('uTintMix', 0);
  mat.setFloat('uAlpha', TEMPLE_CARD_ALPHA);
  mat.setVector4('uCrop', new Vector4(0, 0, 1, 1));
  mat.setFloat('uPop', 0);
  mat.setFloat('uHalo', 0);
  mat.setFloat('uSharp', 0);
  tex.anisotropicFilteringLevel = 8;
  let appliedPhone = false;
  let applied = false;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.fogEnabled = false;

  const mesh = MeshBuilder.CreatePlane('L1TempleHorizonCard', { width: 1, height: 1 }, scene);
  mesh.material = mat;
  if (parent) mesh.parent = parent;
  mesh.scaling.set(TEMPLE_CARD_SIZE, TEMPLE_CARD_SIZE, 1);
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.checkCollisions = false;
  mesh.applyFog = false;
  mesh.alwaysSelectAsActiveMesh = true;
  // Paul Dec 13: the temple is painted INTO the backdrop. Draw it first among the sky-group transparents (before clouds, skyline
  // veils, drift clouds); opaque hills/gate/fence already win the depth test. Placed far (560 m, camera.maxZ 700) so it is beyond them all.
  mesh.alphaIndex = -1000;
  mesh.renderingGroupId = 0;

  const update = (): void => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const p = cam.globalPosition ?? cam.position;
    const parentPos = mesh.parent ? (mesh.parent as any).getAbsolutePosition?.() : null;
    const px = parentPos ? parentPos.x : 0, py = parentPos ? parentPos.y : 0, pz = parentPos ? parentPos.z : 0;
    const eng = scene.getEngine();
    const portrait = eng.getRenderHeight() > eng.getRenderWidth();
    const phone = isTemplePhone();
    if (!applied || phone !== appliedPhone) {
      const C = TEMPLE_CARD_PHONE.crop;
      const L = phone ? TEMPLE_CARD_PHONE : TEMPLE_CARD_DESKTOP;
      mat.setVector4('uCrop', new Vector4(C.u0, C.v0, C.du, C.dv));
      mat.setFloat('uPop', L.pop);
      mat.setFloat('uHalo', L.halo);
      mat.setFloat('uSharp', L.sharp);
      appliedPhone = phone;
      applied = true;
    }
    let oy: number, oz = TEMPLE_CARD_OFFSET.z, sx: number, sy: number;
    if (phone) {
      const slot = portrait ? TEMPLE_CARD_PHONE.portrait : TEMPLE_CARD_PHONE.landscape;
      const k = TEMPLE_CARD_PHONE.dist / TEMPLE_CARD_PHONE.refZ;
      oy = slot.y * k; oz = TEMPLE_CARD_PHONE.dist; sx = slot.size * k; sy = sx * (TEMPLE_CARD_PHONE.crop.dv / TEMPLE_CARD_PHONE.crop.du);
    } else {
      oy = portrait ? TEMPLE_CARD_Y_PORTRAIT : TEMPLE_CARD_OFFSET.y; sx = TEMPLE_CARD_SIZE; sy = sx * (TEMPLE_CARD_PHONE.crop.dv / TEMPLE_CARD_PHONE.crop.du);
    }
    // Portrait: the sky drift clouds sit right where the raised dome now is, so they are drawn a few degrees higher (visual only, see cloud-lift.ts).
    skyCloudLift.k += ((portrait ? TEMPLE_PORTRAIT_CLOUD_LIFT : phone ? 0 : TEMPLE_DESKTOP_CLOUD_DROP) - skyCloudLift.k) * 0.25;
    skyCloudLift.camX = p.x - px; skyCloudLift.camZ = p.z - pz;
    const fc = scene.fogColor; if (fc) mat.setColor3('uHazeCol', fc);
    if (mesh.scaling.x !== sx || mesh.scaling.y !== sy) mesh.scaling.set(sx, sy, 1);
    mesh.position.set(p.x + TEMPLE_CARD_OFFSET.x - px, p.y + oy - py, p.z + oz - pz);
  };
  const setTint = (c: Color3 | number, mix = 0): void => {
    mat.setColor3('uTintCol', c instanceof Color3 ? c : Color3.FromHexString('#' + c.toString(16).padStart(6, '0')));
    mat.setFloat('uTintMix', Math.max(0, Math.min(1, mix)));
  };
  return { mesh, update, setTint, stats: { calls: 1, tris: 2, texSize: 256 } };
}
