// Temple of Light as painted sky art on Level 1 (Paul, Dec 11 2026: "part of the art, not a rendered model",
// "the background, like the intro video"; target frame paul-ref-intro-sky.jpg: a small temple on a golden cloud,
// far away, visible from the level start). Dec 12 2026, Paul: "needs to be closer to the middle": now centred
// horizontally over the main walk (camera faces north); on portrait screens it also sits a little lower, just under
// the stacked phone goal banner, while landscape/desktop keep it high enough to clear the centre hint toasts.
// One flat card with the supplied TEMPLE_CLOUD_CARD art (512 px; 256 px on mobile/low), embedded as WebP.
// Skybox-style: the card sits at a fixed WORLD offset from the camera position and ignores camera rotation, so it
// stays put in the sky as Foto walks and slides naturally when the player turns the camera. It is billboarded.
// Visual only: unlit, alpha-blended, no depth write, not pickable, no shadows, no colliders, not in w.occ / w.shadeCasters.
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';

import { TEMPLE_CLOUD_CARD_512_WEBP, TEMPLE_CLOUD_CARD_256_WEBP } from './l1-ends-art.js';

// Placement. OFFSET is the card centre relative to the camera, in world metres (+X = east = screen-left when facing
// north, +Z = north, +Y = up). SIZE is the card's world width (= height, the art is square).
export const TEMPLE_CARD_OFFSET = new Vector3(0, 64, 440);
// Portrait screens stack the goal banner lower, so the centred card sits lower there to stay just under it.
export const TEMPLE_CARD_Y_PORTRAIT = 34;
export const TEMPLE_CARD_Y_PHONE_PORTRAIT = 44;
export const TEMPLE_CARD_SIZE = 72;
// Phones at spawn (Sentinel 8ed7527 T3): in landscape the goal banner sits on the card, in portrait the
// "Walk north with Stick" hint covers its lower part. Neither gap can hold the full-size card, so phones use
// their own offsets/sizes: landscape drops the card below the hint, portrait shrinks it into the gap between
// the goal banner and the hint. Desktop keeps OFFSET.y = 64 and SIZE = 72.
export const TEMPLE_CARD_Y_PHONE_LANDSCAPE = -2.1;
export const TEMPLE_CARD_Z_PHONE_LANDSCAPE = 24;
export const TEMPLE_CARD_SIZE_PHONE_LANDSCAPE = 2.4;
export const TEMPLE_CARD_SIZE_PHONE_PORTRAIT = 28;
const isPhone = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 600;
/** Light aerial haze toward the horizon colour (0..1). Kept low so the magenta veins stay readable. */
export const TEMPLE_CARD_HAZE = 0.14;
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
void main(void) {
  vec4 t = texture2D(uTex, vUv);
  vec3 c = t.rgb;
  // magenta/violet veins: blue and red well above green. Protect them from the haze so the glow stays readable.
  float vein = smoothstep(0.06, 0.22, min(c.b, c.r) - c.g) * smoothstep(0.25, 0.5, c.b);
  c = mix(c, uTintCol * dot(c, vec3(0.3, 0.59, 0.11)) * 1.15, uTintMix * 0.5);
  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 hazed = mix(c, uHazeCol * (0.75 + 0.3 * lum), uHaze);
  c = mix(hazed, c, vein);
  gl_FragColor = vec4(c, t.a * uAlpha);
}
`;

export interface TempleHorizonHandle {
  mesh: Mesh;
  update: () => void;
  setTint: (c: Color3 | number, mix?: number) => void;
  stats: { calls: number; tris: number; texSize: number };
}

export function buildTempleHorizon(scene: Scene, parent: any, quality = 'high'): TempleHorizonHandle {
  const small = quality === 'mobile' || quality === 'low';
  const tex = new Texture(small ? TEMPLE_CLOUD_CARD_256_WEBP : TEMPLE_CLOUD_CARD_512_WEBP, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  const mat = new ShaderMaterial('L1TempleHorizonMat', scene, { vertex: 'lumenTempleCard', fragment: 'lumenTempleCard' }, {
    attributes: ['position', 'uv'],
    uniforms: ['worldViewProjection', 'uHazeCol', 'uTintCol', 'uHaze', 'uTintMix', 'uAlpha'],
    samplers: ['uTex'],
    needAlphaBlending: true,
  });
  mat.setTexture('uTex', tex);
  mat.setColor3('uHazeCol', HAZE_COLOR);
  mat.setColor3('uTintCol', Color3.White());
  mat.setFloat('uHaze', TEMPLE_CARD_HAZE);
  mat.setFloat('uTintMix', 0);
  mat.setFloat('uAlpha', TEMPLE_CARD_ALPHA);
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
  mesh.alphaIndex = 0;

  const update = (): void => {
    const cam = scene.activeCamera;
    if (!cam) return;
    const p = cam.globalPosition ?? cam.position;
    const parentPos = mesh.parent ? (mesh.parent as any).getAbsolutePosition?.() : null;
    const px = parentPos ? parentPos.x : 0, py = parentPos ? parentPos.y : 0, pz = parentPos ? parentPos.z : 0;
    const eng = scene.getEngine();
    const portrait = eng.getRenderHeight() > eng.getRenderWidth();
    const phone = isPhone();
    const oy = portrait ? (phone ? TEMPLE_CARD_Y_PHONE_PORTRAIT : TEMPLE_CARD_Y_PORTRAIT) : phone ? TEMPLE_CARD_Y_PHONE_LANDSCAPE : TEMPLE_CARD_OFFSET.y;
    const size = phone ? (portrait ? TEMPLE_CARD_SIZE_PHONE_PORTRAIT : TEMPLE_CARD_SIZE_PHONE_LANDSCAPE) : TEMPLE_CARD_SIZE;
    const oz = phone && !portrait ? TEMPLE_CARD_Z_PHONE_LANDSCAPE : TEMPLE_CARD_OFFSET.z;
    if (mesh.scaling.x !== size) mesh.scaling.set(size, size, 1);
    mesh.position.set(p.x + TEMPLE_CARD_OFFSET.x - px, p.y + oy - py, p.z + oz - pz);
  };
  const setTint = (c: Color3 | number, mix = 0): void => {
    mat.setColor3('uTintCol', c instanceof Color3 ? c : Color3.FromHexString('#' + c.toString(16).padStart(6, '0')));
    mat.setFloat('uTintMix', Math.max(0, Math.min(1, mix)));
  };
  return { mesh, update, setTint, stats: { calls: 1, tris: 2, texSize: small ? 256 : 512 } };
}
