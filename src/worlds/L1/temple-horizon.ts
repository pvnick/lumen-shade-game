// Temple of Light as painted background art on Level 1 (Paul, Dec 11 2026: the temple should be "part of the art,
// not a rendered model", "the background, like the intro video").
// One flat card carrying the temple cut out of the intro's own painted meadow frame. It hangs in the sky like a
// backdrop: placed along a fixed view direction from the camera (so it holds the same spot on screen all level, far
// on the horizon), inside the far plane. It is drawn in the
// transparent pass after the sky and skyline; the card sits in open sky above the hills.
// Visual only: unlit, not pickable, no shadows, no colliders, not in w.occ / w.shadeCasters.
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import type { Camera } from '@babylonjs/core/Cameras/camera';

import { TEMPLE_HORIZON_WEBP } from './l1-ends-art.js';

// Placement, as fractions of the viewport measured on the 1280x720 normal gameplay camera (0,0 = top-left).
// Left of the First Bloom beam (screen centre), below the goal banner, above the horizon hills.
export const TEMPLE_CARD_SCREEN_X = 0.455;
export const TEMPLE_CARD_SCREEN_Y = 0.145;
/** Card height as a fraction of the viewport height. */
export const TEMPLE_CARD_SCREEN_H = 0.105;
export const TEMPLE_CARD_ALPHA = 1.0;
const DIST = 420;
const FWD = new Vector3(0, 0, -1); // the camera looks down its local -Z
const RIGHT = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0); // metres in front of the camera (< camera.maxZ 700, beyond all Level 1 scenery)

export interface TempleHorizonHandle {
  mesh: Mesh;
  update: () => void;
  stats: { calls: number; tris: number };
}

export function buildTempleHorizon(scene: Scene, parent: any): TempleHorizonHandle {
  const tex = new Texture(TEMPLE_HORIZON_WEBP, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  tex.hasAlpha = true;
  const aspect = 167 / 169;
  const mat = new StandardMaterial('L1TempleHorizonMat', scene);
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  mat.emissiveColor = Color3.Black();
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.transparencyMode = 2;
  mat.fogEnabled = false;
  mat.alpha = TEMPLE_CARD_ALPHA;
  const mesh = MeshBuilder.CreatePlane('L1TempleHorizonCard', { width: aspect, height: 1 }, scene);
  mesh.material = mat;
  if (parent) mesh.parent = parent;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.checkCollisions = false;
  mesh.applyFog = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.alphaIndex = 0;
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;

  const update = (): void => {
    const cam = scene.activeCamera as Camera | null;
    if (!cam) return;
    const engine = scene.getEngine();
    const rw = engine.getRenderWidth(), rh = engine.getRenderHeight();
    const viewAspect = rw / Math.max(1, rh);
    const tanV = Math.tan(cam.fov / 2); // fov is vertical
    const camPos = cam.globalPosition ?? cam.position;
    const fwd = cam.getDirection(FWD);
    const right = cam.getDirection(RIGHT);
    const up = cam.getDirection(UP);
    const ndcX = TEMPLE_CARD_SCREEN_X * 2 - 1;
    const ndcY = 1 - TEMPLE_CARD_SCREEN_Y * 2;
    const hWorld = TEMPLE_CARD_SCREEN_H * 2 * DIST * tanV;
    mesh.scaling.set(hWorld, hWorld, 1);
    const ox = ndcX * DIST * tanV * viewAspect;
    const oy = ndcY * DIST * tanV;
    mesh.position.set(
      camPos.x + fwd.x * DIST + right.x * ox + up.x * oy,
      camPos.y + fwd.y * DIST + right.y * ox + up.y * oy,
      camPos.z + fwd.z * DIST + right.z * ox + up.z * oy
    );
  };
  return { mesh, update, stats: { calls: 1, tris: 2 } };
}
