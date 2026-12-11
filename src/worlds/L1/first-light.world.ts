// Level 1 "First Light" — Grounded Dawn Meadow Valley World Instance (Babylon.js + TypeScript).
// Reusable pattern: biome params, lighting theme, per-beat tutorial landmarks & dressing,
// exact heightfield terrain, groundcover, skyline, three-act Evil Sun timeline, First Bloom spire & L1 VFX polish.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, hexToColor3 } from '../../core/math.js';
import {
  cylVD,
  octaVD,
  ringVD,
  translateVD,
  scaleVD,
  rotateXVD,
  mergeGeos,
  vdToMesh,
} from '../../engine/geometry.js';
import { artSwapName, artModel } from '../../engine/art-hooks.js';
import type { EngineKit, QualityTier, WorldInstance } from '../../types/index.js';

import {
  BIOME_PRESETS,
  terrainFromSpec,
  heightfieldFromGrid,
  buildTerrainMesh,
  loadGroundTextures,
  makeGroundMaterial,
  sampleHeight,
} from '../terrain-gen.js';
import { buildGroundcover } from '../groundcover.js';
import { applyLookLayer, applyShadeDrama } from './atmosphere.js';
import { TUNE } from '../../core/tune.js';
import { buildSkyline } from '../skyline.js';
import { buildSkyTemple } from '../sky-temple.js';
import { placeCluster, buildMergedDressing } from '../dressing.js';
import { buildPinkBushInstances, type FloraPlacement } from '../flora.js';
import {
  L1_ACT_TRIGGERS,
  L1_ACTS_SPEC,
  computeL1Progress,
  evalL1Acts,
  applyL1Acts,
} from './acts.js';
import { makeWallHook, makeWallExtras, upgradeL1Props, buildWater, waterEdgeStones } from '../props.js';
import { L1_SPEC } from './L1-data.js';
import { createL1GlowFx, GLOW_PARAMS } from './glowfx.js';

export { GLOW_PARAMS };

// Brook + Sluice ditch (local). Water surfaces sit on the terrain beds; collision is LD's water colBoxes, never a mesh.
// v7.1.2 (design/levels 729c9c4, ART-L1.md "Water"): the brook ribbon is centred on its box (z 37.0), the ditch spans the whole lane.
export const L1_WATERS = [
  { id: 'brook', x: 0, y: 0.38, z: 37.0, w: 20.0, d: 2.2 },
  { id: 'sluice', x: 0, y: 2.36, z: 190.0, w: 29.6, d: 2.1 },
];

// Mirror of L1.json `waterEdges` (729c9c4). `def.waterEdges` / spec.waterEdges wins when the level data carries it.
export const L1_WATER_EDGES = [
  {
    id: 'brookEdge',
    colBox: 'brookWater',
    surfaceY: 0.38,
    deepWater: { color: '#466e78', opacity: 0.88, edgeColor: '#dcebe8' },
    foamBand: [
      { x0: -10, x1: 10, z: 35.95, width: 0.45 },
      { x0: -10, x1: 10, z: 38.05, width: 0.45 },
    ],
    stones: {
      kit: ['Rock_A', 'Rock_B'],
      rows: [{ z: 35.35 }, { z: 38.75 }],
      x0: -9.4,
      x1: 9.4,
      step: 2.4,
      jitter: 0.35,
      scale: [0.45, 0.7],
      keepClear: [-1.6, 1.6],
    },
    reeds: { kit: 'Grass_Tall', z: [35.5, 38.5], count: 14 },
  },
  {
    id: 'ditchEdge',
    colBox: 'sluiceWater',
    surfaceY: 2.36,
    deepWater: { color: '#466e78', opacity: 0.88, edgeColor: '#dcebe8' },
    foamBand: [
      { x0: -14.5, x1: 14.5, z: 188.95, width: 0.45 },
      { x0: -14.5, x1: 14.5, z: 191.05, width: 0.45 },
    ],
    stones: {
      kit: ['Rock_A', 'Rock_B'],
      rows: [{ z: 188.3 }, { z: 191.7 }],
      x0: -13.6,
      x1: 13.6,
      step: 2.7,
      jitter: 0.35,
      scale: [0.45, 0.7],
      keepClear: [-8.9, -6.1],
    },
    reeds: { kit: 'Grass_Tall', z: [188.4, 191.6], count: 18 },
  },
];

// Dreamy lighting theme for L1 (Act 1 baseline, graded by acts.ts)
export const L1_THEME = Object.freeze({
  skyTop: 0x6f8fa8,
  skyHor: 0xf4e8d2,
  skyMix: 0.62,
  fog: 0xdcd8cc,
  fogMix: 0.56,
  fogNear: 58,
  fogFar: 260,
  hemi: 0.92,
  sun: 1.18,
});

export const L1_BIOME = Object.freeze({
  ...BIOME_PRESETS['dawn-meadow'],
  id: 'dawn-meadow',
});

export interface L1ClusterSpec {
  preset: string;
  lx: number;
  lz: number;
  yaw?: number;
  scale?: number;
  seed?: number;
  allowInside?: boolean;
}

export interface L1BeatSpec {
  id: string;
  order: number;
  act: number;
  mechanic: string;
  area: string;
  focusLocal: [number, number];
  lookAtLocal: [number, number];
  goalSightline: string;
  clusters: L1ClusterSpec[];
}

// Per-beat tutorial dressing & landmark plan (local coords relative to L1.json origin [21000, 0]).
// Strictly follows ART-L1.md placements:
//   - Kit nodes only: Tree_Oak_A/B, Rock_A/B/C, Cottage_Small, Cottage_Long
//   - Zero eastern occluders in z=0..64 out to x=+22 (all dressing is cast:false, occlude:false AND east kept open)
//   - Central First Bloom sight-line corridor (|x| <= 5.5) completely unobstructed from z=10, z=82, z=210 to (0,4.5..8,254)
export const L1_BEATS: L1BeatSpec[] = [
  {
    id: 'beat1_move',
    order: 1,
    act: 1,
    mechanic: 'Move (Dawn Meadow)',
    area: 'Dawn Meadow',
    focusLocal: [0, 11.2],
    lookAtLocal: [0, 42],
    goalSightline:
      'Golden Dawn Shrine opens north straight toward First Bloom beacon; Cottage_Small (-16,12) anchors west meadow while east stays low & sunlit.',
    clusters: [
      { preset: 'cottage-small', lx: -16.0, lz: 12.0, yaw: 0.45, scale: 1.0, seed: 101 },
      { preset: 'oak-ridge-pair', lx: -24.5, lz: 22.0, yaw: 0.4, scale: 1.08, seed: 102 },
      { preset: 'oak-ridge-pair', lx: -23.0, lz: 4.0, yaw: -0.3, scale: 1.02, seed: 103 },
      { preset: 'cliff-lip-rocks', lx: -12.6, lz: 18.0, yaw: 0.0, scale: 0.95, seed: 104 },
      { preset: 'meadow-rocks', lx: 15.5, lz: 16.0, yaw: 0.5, scale: 0.72, seed: 105 }, // low rocks only on east flank
    ],
  },
  {
    id: 'beat2_jump',
    order: 2,
    act: 1,
    mechanic: 'Jump (Brook Crossing & Fallen Oak Log)',
    area: 'Brook Crossing',
    focusLocal: [0, 32.0],
    lookAtLocal: [0, 52.0],
    goalSightline:
      'Rock_A/B frame the 2.2 m Meadow Brook jump (z=36..38) and 0.8 m Fallen Oak Log (z=47) without obscuring the path.',
    clusters: [
      { preset: 'creek-rocks', lx: -10.8, lz: 36.8, yaw: 0.25, scale: 1.0, seed: 201 },
      { preset: 'creek-rocks', lx: 10.6, lz: 37.2, yaw: -0.35, scale: 0.95, seed: 202 },
      { preset: 'cliff-lip-rocks', lx: -10.8, lz: 47.0, yaw: 0.1, scale: 0.9, seed: 203 },
      { preset: 'cliff-lip-rocks', lx: 10.8, lz: 47.0, yaw: -0.1, scale: 0.9, seed: 204 },
      { preset: 'oak-ridge-pair', lx: -25.0, lz: 46.0, yaw: 0.5, scale: 1.12, seed: 205 },
    ],
  },
  {
    id: 'beat3_interact',
    order: 3,
    act: 1,
    mechanic: 'Interact (Pasture Latch) & First Shade (cairnEave)',
    area: 'Stile Yard',
    focusLocal: [0, 56.0],
    lookAtLocal: [2.4, 72.0],
    goalSightline:
      'Cottage_Long (+18,68) overlooks Stile Yard; Rock_A/B frame cairnEave (6,68..74) leading toward Stile Lamp.',
    clusters: [
      { preset: 'cottage-long', lx: 18.0, lz: 68.0, yaw: -1.15, scale: 1.0, seed: 301 },
      { preset: 'creek-rocks', lx: 7.8, lz: 67.2, yaw: 0.4, scale: 0.88, seed: 302, allowInside: true },
      { preset: 'creek-rocks', lx: 7.8, lz: 74.6, yaw: -0.4, scale: 0.85, seed: 303, allowInside: true },
      { preset: 'oak-ridge-pair', lx: -24.0, lz: 70.0, yaw: 0.2, scale: 1.12, seed: 304 },
      { preset: 'oak-ridge-pair', lx: 26.0, lz: 82.0, yaw: -0.5, scale: 1.08, seed: 305 },
    ],
  },
  {
    id: 'beat4_lamps',
    order: 4,
    act: 2,
    mechanic: 'Lamps, Quiet Rise & Shade Drain (Spine Hollow)',
    area: 'Spine Hollow',
    focusLocal: [0, 82.0],
    lookAtLocal: [0, 124.0],
    goalSightline:
      'From Stile Lamp (z=82), First Bloom beacon shines north; Rock_B/C clad spineWall & West Escarpment while sparse Tree_Oak_B crown the ridge against the quiet Counter-Sun smudge.',
    clusters: [
      { preset: 'spine-rocks', lx: 5.5, lz: 92.0, yaw: 0.1, scale: 0.88, seed: 401, allowInside: true },
      { preset: 'spine-rocks', lx: 5.6, lz: 108.0, yaw: -0.15, scale: 0.92, seed: 402, allowInside: true },
      { preset: 'spine-rocks', lx: 5.5, lz: 124.0, yaw: 0.2, scale: 0.88, seed: 403, allowInside: true },
      // Embedded low rock plinths along spineWall base (both flanks + north/south ends, cast:false, 0 extra draw calls)
      { preset: 'wall-base-rocks', lx: 2.3, lz: 90.0, yaw: 0.0, scale: 0.95, seed: 410, allowInside: true },
      { preset: 'wall-base-rocks', lx: 2.3, lz: 101.0, yaw: 0.05, scale: 0.95, seed: 411, allowInside: true },
      { preset: 'wall-base-rocks', lx: 2.3, lz: 112.0, yaw: -0.05, scale: 0.95, seed: 412, allowInside: true },
      { preset: 'wall-base-rocks', lx: 2.3, lz: 123.0, yaw: 0.04, scale: 0.95, seed: 413, allowInside: true },
      { preset: 'wall-base-rocks', lx: 2.3, lz: 132.0, yaw: -0.04, scale: 0.92, seed: 414, allowInside: true },
      { preset: 'wall-base-rocks', lx: 4.8, lz: 98.0, yaw: 0.0, scale: 0.95, seed: 415, allowInside: true },
      { preset: 'wall-base-rocks', lx: 4.8, lz: 116.0, yaw: 0.0, scale: 0.95, seed: 416, allowInside: true },
      { preset: 'spine-rocks', lx: -14.0, lz: 102.0, yaw: 0.3, scale: 1.15, seed: 404 },
      { preset: 'spine-rocks', lx: -15.5, lz: 124.0, yaw: -0.25, scale: 1.2, seed: 405 },
      { preset: 'oak-silhouette-b', lx: -24.5, lz: 106.0, yaw: 0.3, scale: 1.15, seed: 406 },
      { preset: 'oak-silhouette-b', lx: 22.0, lz: 112.0, yaw: -0.4, scale: 1.1, seed: 407 },
      { preset: 'cliff-lip-rocks', lx: -9.5, lz: 86.0, yaw: 0.0, scale: 0.9, seed: 408 },
      { preset: 'cliff-lip-rocks', lx: 9.5, lz: 86.0, yaw: 0.0, scale: 0.9, seed: 409 },
    ],
  },
  {
    id: 'beat5_umbral_clouds',
    order: 5,
    act: 2,
    mechanic: 'Umbral Walls, Moving Clouds & Puzzle 1 (Inked Crossing)',
    area: 'Bramble Meadow',
    focusLocal: [0, 138.0],
    lookAtLocal: [0, 174.0],
    goalSightline:
      'Wide uncluttered Bramble Meadow keeps umbralIntro, hedgeS/N, and drifting clouds readable 3 s ahead; sparse ridge oaks frame the bruised rose-violet sky.',
    clusters: [
      { preset: 'spine-rocks', lx: -18.0, lz: 152.0, yaw: 0.4, scale: 1.25, seed: 501 },
      { preset: 'spine-rocks', lx: -19.0, lz: 174.0, yaw: -0.3, scale: 1.2, seed: 502 },
      { preset: 'oak-silhouette-b', lx: -26.0, lz: 148.0, yaw: 0.2, scale: 1.18, seed: 503 },
      { preset: 'oak-silhouette-b', lx: 24.5, lz: 156.0, yaw: -0.3, scale: 1.12, seed: 504 },
      { preset: 'cliff-lip-rocks', lx: -14.8, lz: 162.0, yaw: 0.0, scale: 0.95, seed: 505 },
      { preset: 'cliff-lip-rocks', lx: 14.8, lz: 166.0, yaw: 0.0, scale: 0.95, seed: 506 },
    ],
  },
  {
    id: 'beat6_sluice_drift',
    order: 6,
    act: 2,
    mechanic: 'Puzzle 2 (Bell in the Drift)',
    area: 'Sluice Drift',
    focusLocal: [-2.0, 182.0],
    lookAtLocal: [-4.0, 198.0],
    goalSightline:
      'Rock_A/B frame the Sluice Ditch (-12..-5, 189..191) and Sluice Bell spur while west escarpment rocks build toward the Act 3 notches.',
    clusters: [
      { preset: 'creek-rocks', lx: -13.2, lz: 190.0, yaw: 0.2, scale: 0.9, seed: 601 },
      { preset: 'spine-rocks', lx: -19.5, lz: 196.0, yaw: 0.15, scale: 1.25, seed: 602 },
      { preset: 'oak-silhouette-b', lx: -26.5, lz: 190.0, yaw: 0.5, scale: 1.15, seed: 603 },
      { preset: 'oak-silhouette-b', lx: 24.0, lz: 196.0, yaw: -0.4, scale: 1.12, seed: 604 },
    ],
  },
  {
    id: 'beat7_two_suns',
    order: 7,
    act: 3,
    mechanic: 'Puzzle 3 (Two Suns Basin)',
    area: 'Two-Sun Basin',
    focusLocal: [0, 210.0],
    lookAtLocal: [0, 254.0],
    goalSightline:
      'From Crestwatch Lamp (z=210), First Bloom beacon shines directly ahead; Rock_C clusters frame eastRidgeWall, leeMonolith, and the western burn notch jaws without blocking the Counter-Sun gaze.',
    clusters: [
      // eastRidgeWall east-side & embedded base framing (cast:false, keeps corridor & shade untouched)
      { preset: 'monolith-rocks', lx: 10.2, lz: 215.5, yaw: 0.25, scale: 0.95, seed: 701, allowInside: true },
      { preset: 'monolith-rocks', lx: 10.4, lz: 231.5, yaw: -0.35, scale: 0.95, seed: 702, allowInside: true },
      { preset: 'wall-base-rocks', lx: 6.2, lz: 218.0, yaw: 0.0, scale: 0.9, seed: 710, allowInside: true },
      { preset: 'wall-base-rocks', lx: 6.2, lz: 228.0, yaw: 0.0, scale: 0.9, seed: 711, allowInside: true },
      // Western escarpment monoliths flanking the basin (Waystone Lamp stands clear at (0, 232))
      { preset: 'monolith-rocks', lx: -12.5, lz: 229.0, yaw: 0.4, scale: 0.95, seed: 703, allowInside: true },
      // Western burn notch pillars framing z=215..225 and z=233..245 gaps (notches themselves stay wide open!)
      { preset: 'monolith-rocks', lx: -20.5, lz: 211.5, yaw: 0.2, scale: 1.15, seed: 704 },
      { preset: 'monolith-rocks', lx: -20.5, lz: 229.0, yaw: -0.2, scale: 1.15, seed: 705 },
      { preset: 'monolith-rocks', lx: -20.5, lz: 248.5, yaw: 0.35, scale: 1.1, seed: 706 },
      { preset: 'oak-silhouette-b', lx: 24.0, lz: 230.0, yaw: -0.2, scale: 1.1, seed: 707 },
    ],
  },
  {
    id: 'beat8_first_bloom',
    order: 8,
    act: 3,
    mechanic: 'Bloom Knoll & First Bloom Resolve',
    area: 'Bloom Knoll',
    focusLocal: [0, 244.0],
    lookAtLocal: [0, 254.0],
    goalSightline:
      'Two heroic Tree_Oak_A at (±11, 256) frame the +3.5 m golden First Bloom spire on Bloom Knoll (0, 4.5, 254).',
    clusters: [
      // Exact ART-L1.md framing oaks
      { preset: 'bloom-flank-oak', lx: -11.0, lz: 256.0, yaw: 0.3, scale: 1.05, seed: 801, allowInside: true },
      { preset: 'bloom-flank-oak', lx: 11.0, lz: 256.0, yaw: -0.3, scale: 1.05, seed: 802, allowInside: true },
      // Dressed 0.5 m Bloom Knoll step lip rocks at the corners (leaving central hop & east ramp wide open)
      { preset: 'cliff-lip-rocks', lx: -10.2, lz: 246.2, yaw: 0.5, scale: 0.92, seed: 803 },
      { preset: 'cliff-lip-rocks', lx: 10.2, lz: 246.2, yaw: -0.5, scale: 0.92, seed: 804 },
      { preset: 'monolith-rocks', lx: 0.0, lz: 263.5, yaw: 0.0, scale: 0.85, seed: 805 },
    ],
  },
];

function setNodeVisible(node: any, vis: boolean): void {
  if (!node) return;
  if (typeof node.setEnabled === 'function') node.setEnabled(vis);
  if ('isVisible' in node) node.isVisible = vis;
  if ('visible' in node && typeof node.visible === 'boolean') node.visible = vis;
}

// Build First Bloom +3.5 m golden spire/beacon (visible from z=10, z=82, z=210) + Relight Resolve gold pulse ring.
// Optimized to 2 draw calls (1 merged Spire+Crown + 1 additive dawn ray; resolve pulse enabled only on resolve).
function buildFirstBloomBeacon(scene: Scene, gx: number, gy: number, gz: number, quality: string) {
  const grp = new TransformNode('FirstBloomBeacon', scene);
  grp.position.set(gx, gy, gz);

  // 1) Single merged vertex-colored golden spire + radiant crown (1 draw call, fog disabled for z=10 visibility)
  const spireG = cylVD(0.22, 0.68, 4.2, 6, false);
  translateVD(spireG, 0, 2.1, 0);
  {
    const pos = spireG.positions!;
    const count = pos.length / 3;
    const cols = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const y = pos[i * 3 + 1];
      const t = clamp(y / 4.2, 0, 1);
      cols[i * 4] = 0.96 + 0.04 * t;
      cols[i * 4 + 1] = 0.78 + 0.17 * t;
      cols[i * 4 + 2] = 0.42 + 0.28 * t;
      cols[i * 4 + 3] = 1.0;
    }
    spireG.colors = cols;
  }

  const crownG = octaVD(1.05);
  scaleVD(crownG, 0.88, 1.65, 0.88);
  translateVD(crownG, 0, 5.15, 0);
  {
    const count = crownG.positions!.length / 3;
    const cols = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      cols[i * 4] = 1.0;
      cols[i * 4 + 1] = 0.96;
      cols[i * 4 + 2] = 0.74;
      cols[i * 4 + 3] = 1.0;
    }
    crownG.colors = cols;
  }

  const mergedVD = mergeGeos([spireG, crownG]);

  // StandardMaterial with disableLighting + white emissiveColor multiplies directly by vertex color (vColor.rgb)
  const spireMat = new StandardMaterial('FirstBloomSpireMat', scene);
  spireMat.disableLighting = true;
  spireMat.emissiveColor = Color3.White();
  spireMat.fogEnabled = false;

  const spire = vdToMesh('FirstBloomSpire', mergedVD, spireMat, scene);
  spire.receiveShadows = false;
  spire.applyFog = false;
  spire.parent = grp;

  // 2) Tall tapered golden beacon ray rising cleanly into the dawn sky (unmistakable north landmark from z=10, 82, 210)
  const haloVD = CreateCylinderVertexData({
    diameterTop: 0.65 * 2,
    diameterBottom: 2.15 * 2,
    height: 19.5,
    tessellation: 10,
    subdivisions: 1,
    cap: Mesh.NO_CAP,
    sideOrientation: Mesh.DOUBLESIDE,
  });
  translateVD(haloVD, 0, 9.75, 0);

  const haloMat = new StandardMaterial('FirstBloomHaloMat', scene);
  haloMat.disableLighting = true;
  // Soft ethereal shrine beam piercing the misty sky
  haloMat.emissiveColor = hexToColor3(0xffeec0);
  haloMat.alpha = quality === 'low' ? 0.10 : 0.14;
  haloMat.disableDepthWrite = true;
  haloMat.alphaMode = Constants.ALPHA_ADD;
  haloMat.backFaceCulling = false;
  haloMat.fogEnabled = false;

  const halo = vdToMesh('FirstBloomHalo', haloVD, haloMat, scene);
  halo.applyFog = false;
  halo.renderingGroupId = 1;
  halo.alphaIndex = 4;
  halo.parent = grp;

  // Distance-scaled ray: constant-ish angular size so the beacon reads from spawn (~250 m) without a bigger mesh near the player.
  // k = 1 inside 80 m, up to 3.4 at 270 m (about 66 m tall, 7 m wide at the base). Same single draw call.
  const haloScaleObs = scene.onBeforeRenderObservable.add(() => {
    if (halo.isDisposed() || !halo.isEnabled()) return;
    const cam = scene.activeCamera;
    if (!cam) return;
    const hw = halo.getAbsolutePosition();
    const camPos = cam.globalPosition || cam.position;
    const k = Math.max(1, Math.min(3.4, Vector3.Distance(camPos, hw) / 80));
    if (Math.abs(halo.scaling.x - k) > 0.01) {
      halo.scaling.set(k, k, k);
    }
  });
  halo.onDisposeObservable.add(() => {
    scene.onBeforeRenderObservable.remove(haloScaleObs);
  });

  // 3) Expanding gold pulse ring for b6_relight_resolve (disabled until resolve -> 0 draw calls during play)
  const pulseVD = ringVD(0.8, 1.8, 24);
  rotateXVD(pulseVD, -Math.PI / 2);
  const pulseMat = new StandardMaterial('FirstBloomPulseMat', scene);
  pulseMat.disableLighting = true;
  pulseMat.emissiveColor = hexToColor3(0xffe48a);
  pulseMat.alpha = 0.0;
  pulseMat.disableDepthWrite = true;
  pulseMat.alphaMode = Constants.ALPHA_ADD;
  pulseMat.backFaceCulling = false;

  const pulse = vdToMesh('FirstBloomPulse', pulseVD, pulseMat, scene);
  pulse.position.y = 0.14;
  pulse.renderingGroupId = 1;
  pulse.alphaIndex = 5;
  pulse.parent = grp;
  pulse.setEnabled(false);
  let pulseAttached = false;

  let pulseT = -1;
  return {
    group: grp,
    crown: spire,
    haloMat,
    spireMat,
    triggerPulse() {
      pulseT = 0;
      if (!pulseAttached) {
        pulse.setEnabled(true);
        pulseAttached = true;
      }
    },
    update(dt: number, t: number, resolveK = 0) {
      spire.rotation.y = t * 0.45;
      haloMat.alpha = (quality === 'low' ? 0.10 : 0.14) + 0.14 * resolveK + 0.02 * Math.sin(t * 2.2);
      if (resolveK > 0.5 && pulseT < 0) pulseT = 0;
      if (pulseT >= 0 && resolveK > 0.05) {
        if (!pulseAttached) {
          pulse.setEnabled(true);
          pulseAttached = true;
        }
        pulseT += dt;
        const u = (pulseT % 3.2) / 3.2;
        const sc = 1.0 + u * 18.0;
        pulse.scaling.set(sc, 1, sc);
        pulseMat.alpha = Math.sin(u * Math.PI) * (0.45 * resolveK);
      } else if (pulseAttached) {
        pulse.setEnabled(false);
        pulseAttached = false;
      }
    },
  };
}

// Subtle L1 VFX polish (tames blown-out lamp halos on Low/Mobile while keeping warm rings crisp)
function polishL1Lamps(K: EngineKit, w: WorldInstance, quality: string): void {
  if (w._l1VfxPolished) return;
  w._l1VfxPolished = true;
  const isLow = quality === 'low';

  if (K.mat && K.mat.lampGlow && K.mat.lampGlow.emissiveIntensity > 2.4) {
    K.mat.lampGlow.emissiveIntensity = 2.15;
  }

  for (const l of w.lamps || []) {
    if (l.light) {
      l.light.range = 10.5;
      l._l1BaseIntensity = l.name === 'Dawn Shrine' || l.name === 'First Bloom' ? 6.5 : 7.0;
      l.light.intensity = l._l1BaseIntensity;
    }
    const targetScale = l.name === 'Dawn Shrine' ? 1.7 : 1.5;
    const targetAlpha = isLow ? 0.14 : 0.24;
    if (l.sprite && l.sprite.mesh && l.sprite.mat) {
      l.sprite.mesh.scaling.set(targetScale, targetScale, targetScale);
      l.sprite.mat.alpha = targetAlpha;
    } else if (l.group) {
      for (const m of l.group.getChildMeshes(false)) {
        if (m.name === 'lampGlowSp' || m.billboardMode !== Mesh.BILLBOARDMODE_NONE) {
          m.scaling.set(targetScale, targetScale, targetScale);
          if (m.material) m.material.alpha = targetAlpha;
        }
      }
    }
  }
}

// v7.1.3 (design/levels 5a5fa01, ART-L1.md "Drift hedge"): move stale driftHedgeW onto the south-bank plateau
// so the existing merged fx.umbralBand (veil 1.5, motes, violet-white rim — same path as hedgeS/hedgeN) draws the
// new 6 x 5 m box and the leftover north-bank slab by the Sluice Bell goes away. 0 extra draw calls. Idempotent.
export const DRIFT_HEDGE_V713 = Object.freeze({ x: -8.0, z: 180.5, w: 6.0, d: 5.0 });
export function applyDriftHedgeV713(zones: any[]): any[] {
  if (!zones || !zones.length) return zones || [];
  return zones.map((z) => {
    if (z.id !== 'driftHedgeW' || !z.shape || z.shape.type !== 'box') return z;
    const s = z.shape;
    const t = DRIFT_HEDGE_V713;
    if (s.x === t.x && s.z === t.z && s.w === t.w && s.d === t.d) return z;
    return { ...z, shape: { ...s, type: 'box', x: t.x, z: t.z, w: t.w, d: t.d } };
  });
}

// v7.1.4 (design/levels af78c98, ART-L1.md): inject act3RidgeGate so the merged umbralBand can draw it
// even if w.def still has a stale zone list. Idempotent. Also syncs driftCloudFront mech (veil already follows len).
export const ACT3_RIDGE_GATE_V714 = Object.freeze({
  id: 'act3RidgeGate',
  kind: 'wall',
  mech: 'static',
  windows: [[0, 0.52]],
  telegraph: { lead: 2.75 },
  shape: { type: 'box', x: 0, z: 241, w: 24.0, d: 9.0 },
});
export const DRIFT_CLOUD_V714 = Object.freeze({
  type: 'cloud',
  axis: 'z',
  from: 208,
  dir: -1,
  speed: 2.0,
  len: 16,
  period: 32,
  phase: 22,
  count: 1,
});
export function applyL1ArtV714(zones: any[]): any[] {
  // Umbral walls removed from Level 1 — return empty list when no zones are defined
  return Array.isArray(zones) ? zones.slice() : [];
}

// Build grounded Level 1 world against LD's final L1.json (with legacy grid fallback if opts.rows supplied without terrain)
// Temple of Light placement (level-local metres; +X = east / screen-left: it hangs just left of the First Bloom beam, as in the intro's meadow shot).
// It drifts north with the camera (TEMPLE_PARALLAX of the camera's progress) like a far sky layer, so it holds the
// same spot in the upper-right sky for the whole level instead of climbing off the top of the screen near the goal.
export const TEMPLE_LX = 50;
export const TEMPLE_LZ = 440;
export const TEMPLE_LIFT = 22;
export const TEMPLE_SCALE = 2.3;
export const TEMPLE_YAW = 0.4;
export const TEMPLE_PARALLAX = 0.85;

export function buildWorld(K: EngineKit, w: WorldInstance, B?: { OX?: number; OZ?: number }, opts: any = {}) {
  const scene = K.scene;
  const quality: QualityTier =
    opts.quality || K.rawQuality || (typeof window !== 'undefined' && (window as any).__game?.quality) || K.quality || 'high';
  const spec = opts.l1Spec || (opts.useLegacyGrid ? null : L1_SPEC);
  const OX = B?.OX ?? spec?.origin?.[0] ?? w.def?.origin?.[0] ?? 21000;
  const OZ = B?.OZ ?? spec?.origin?.[1] ?? w.def?.origin?.[1] ?? 0;

  // Keep w.def.zones clean (umbral walls removed)
  if (w.def && w.def.zones) w.def.zones = applyL1ArtV714(w.def.zones);

  // 1) Exact heightfield + bounds + metadata from L1.json (or legacy grid fallback)
  let builtData: any;
  if (spec && spec.terrain) {
    builtData = terrainFromSpec(spec, L1_BIOME, { seed: opts.seed ?? 1071 });
  } else {
    const def = opts.def || w.def;
    builtData = heightfieldFromGrid(
      {
        rows: opts.rows || def?._rows || [],
        origin: [OX, OZ],
        rooms: def?.rooms || [],
        extraWalls: def?.walls || opts.extraWalls || [],
        tunnelOpenWest: opts.tunnelOpenWest ?? true,
      },
      L1_BIOME,
      { ldSpec: opts.ldSpec || null, seed: opts.seed ?? 1071 }
    );
  }
  const { terrain, bounds, meta } = builtData;

  // Expose engine terrain (with terrain.groundAt(x,z)) + bounds + meta on world object
  w.terrain = terrain;
  w.terrainBounds = bounds;
  w.terrainMeta = meta;

  // 2) Load tileable WebP ground textures & create slope-aware splat material
  const texBase = opts.texBase || 'assets/worlds/tex/';
  const groundTex = loadGroundTextures(scene, texBase, quality);
  const groundMat = makeGroundMaterial(scene, groundTex, L1_BIOME, quality);

  // CRITICAL: pass every terrain material to K.v7EvilTint.patch() so evil-sun tint works on terrain
  if (K.v7EvilTint) K.v7EvilTint.patch(groundMat);

  // 3) Build exact heightfield mesh (no y offset, exact L1.json heights, not a collider) + far skirt ring
  const builtTerrain = buildTerrainMesh(scene, terrain, {
    biome: L1_BIOME,
    material: groundMat,
    quality,
    seed: opts.seed ?? 1071,
  });
  builtTerrain.terrainMesh.parent = w.group;
  builtTerrain.skirtMesh.parent = w.group;

  // Meadow Brook & Sluice Ditch water (animated surface, foam edges; 1 draw call — replaces flat ribbons)
  const waterEdges = (spec && spec.waterEdges) || L1_WATER_EDGES;
  let water: any = null;
  if (spec && spec.terrain) {
    water = buildWater(K, L1_WATERS, [OX, OZ], quality, waterEdges);
    if (water && water.mesh) water.mesh.parent = w.group;
  }

  // 4) Per-biome dawn meadow skyline (3 concentric pastel rings, 1 draw call, < 1.6k tris)
  const centerX = OX;
  const centerZ = OZ + 130;
  const skyline = buildSkyline(scene, {
    biome: 'dawn-meadow',
    center: [centerX, centerZ],
    fogColor: L1_THEME.fog,
    quality,
  });
  skyline.mesh.parent = w.group;

  // 4b) Temple of Light (Paul, Dec 11 2026: "in the foreground ... just like in the intro cutscene").
  //     Floats far beyond the north end, east of the First Bloom sight-line (screen-left of the beam),
  //     high above the hills: never over Foto or the path, no shadows, no colliders, no occluders. 2 draw calls.
  const templeBaseY = Math.max(terrain.groundAt(OX, OZ + 4), terrain.groundAt(OX, OZ + 228)) + TEMPLE_LIFT;
  const skyTemple = buildSkyTemple(scene, {
    position: new Vector3(OX + TEMPLE_LX, templeBaseY, OZ + TEMPLE_LZ),
    scale: TEMPLE_SCALE,
    yaw: TEMPLE_YAW,
    fogColor: L1_THEME.fog,
    haze: 0.05,
    parent: w.group,
  });
  (w as any).skyTemple = skyTemple;

  // 5) Groundcover instanced scatter (strictly off paths, W zones, lamp rings, and central sightline)
  const groundcover = buildGroundcover(scene, terrain, meta, {
    quality,
    lib: K.lib,
    seed: 4201,
  });
  groundcover.group.parent = w.group;

  // 6) Per-beat set-dressing & guiding landmarks snapped to exact groundAt(x, z), cast:false, occlude:false
  const isBlocked = (px: number, pz: number, r = 0.8): boolean => {
    const lx = px - OX;
    const lz = pz - OZ;
    // Never obstruct the central First Bloom sight-line corridor (|lx| <= 5.2 from z=0..252)
    if (Math.abs(lx) < 5.2 && lz >= -2 && lz <= 253) return true;
    // Keep clear of umbral W zones (+2.4 m margin)
    for (const wz of meta.wZones) {
      if (px >= wz[0] - 2.4 - r && px <= wz[2] + 2.4 + r && pz >= wz[1] - 2.4 - r && pz <= wz[3] + 2.4 + r) {
        return true;
      }
    }
    // Keep clear of lamp ward circles (+0.6 m margin)
    for (const lp of meta.lamps) {
      const dx = px - lp.x;
      const dz = pz - lp.z;
      if (dx * dx + dz * dz < (lp.r + 0.6 + r) * (lp.r + 0.6 + r)) return true;
    }
    return false;
  };

  const sampleH = (x: number, z: number): number => sampleHeight(terrain, x, z);
  const beats: L1BeatSpec[] = opts.beats || L1_BEATS;
  const useMerged = !!(K.lib && typeof K.lib._parts === 'function');
  const placedDressing: any[] = [];
  // Art hook (src/engine/art-hooks.ts): opts.art.swap renames dressing nodes (trees / props) to Art's new models when loaded
  const swapArt = opts.art && opts.art.swap ? (n: string) => artSwapName(K, opts.art, n) : (n: string) => n;
  const collector: any = useMerged
    ? (nodeName: string, tr: any) => {
        placedDressing.push({ node: swapArt(nodeName), ...tr });
      }
    : opts.art && opts.art.swap
      ? { ...K, artInst: (n: string, tr: any, o?: any) => K.artInst(swapArt(n), tr, o) }
      : K;
  let dressingPlaced = 0;
  for (const beat of beats) {
    for (const cl of beat.clusters || []) {
      const wx = OX + cl.lx;
      const wz = OZ + cl.lz;
      const res = placeCluster(collector, cl.preset, wx, wz, cl.seed ?? 1, sampleH, {
        quality,
        yaw: cl.yaw ?? 0,
        scale: cl.scale ?? 1.0,
        allowInside: !!cl.allowInside,
        isBlocked,
      });
      dressingPlaced += res.length;
    }
  }
  // Water-edge Rock_A/B stones (L1.json waterEdges): same merged Rocks bucket as the rest of the dressing = 0 extra draw calls
  if (useMerged) {
    for (const st of waterEdgeStones(waterEdges, [OX, OZ], sampleH, quality)) placedDressing.push(st);
  }
  const shadeCasters: { x: number; z: number; r: number; h: number; kind?: string }[] = [];
  w.shadeCasters = shadeCasters;
  let mergedDressing: any = null;
  if (useMerged && placedDressing.length) {
    mergedDressing = buildMergedDressing(scene, K.lib, placedDressing, {
      quality,
      addShadowCaster: K.addShadowCaster,
      shadeCasters,
    });
    mergedDressing.group.parent = w.group;
  }

  // 6a) Dedicated 3D pink-flowering bushes: natural hedgerows + valley scatter (2 draw calls total)
  const bushPlacements: FloraPlacement[] = [];
  const pushBush = (lx: number, lz: number, scale: number, yaw: number) => {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = sampleH(wx, wz);
    bushPlacements.push({ x: wx, y: wy - 0.04, z: wz, yaw, s: scale });
    shadeCasters.push({ x: wx, z: wz, r: 0.95 * scale, h: 1.35 * scale, kind: 'bush' });
    // Analytical sun occluder for every pink bush outside the central lane (|lx| >= 3.2) so inner hedgerow
    // shadows match gameplay shade & Searing Burn 1:1 while keeping the central corridor clear!
    if (Math.abs(lx) >= 3.2) {
      w.occ.push({ type: 'sph', x: wx, y: wy + 0.65 * scale, z: wz, r: 0.85 * scale, sy: 0.85, t: 0.08 });
    }
  };
  // Deterministic PRNG for lush organic hedgerow clusters
  let bSeed = 0x51a7f3;
  const bRand = () => {
    bSeed = (Math.imul(bSeed, 1664525) + 1013904223) >>> 0;
    return bSeed / 4294967296;
  };
  const fillBushHedge = (cx: number, cz: number, hw: number, hd: number, step = 1.95) => {
    for (let lx = cx - hw + 0.65; lx <= cx + hw - 0.65; lx += step) {
      for (let lz = cz - hd + 0.65; lz <= cz + hd - 0.65; lz += step) {
        const jx = lx + (bRand() - 0.5) * 0.65;
        const jz = lz + (bRand() - 0.5) * 0.65;
        const sc = 0.92 + bRand() * 0.42;
        pushBush(jx, jz, sc, bRand() * Math.PI * 2);
      }
    }
  };
  // 3 sculpted pink-flowering hedgerows matching the solid bush colliders (hedgeS, hedgeN, driftHedgeW)
  fillBushHedge(-7.5, 167.0, 4.4, 5.8, 2.0);
  fillBushHedge(7.5, 167.0, 4.4, 5.8, 2.0);
  fillBushHedge(-8.0, 180.5, 2.9, 2.4, 1.85);

  // Scenic pink-flowering meadow & garden bushes from Dawn Meadow to Bloom Knoll
  const scenicBushes: [number, number, number][] = [
    // Dawn Meadow & Cottage_Small garden (immediately visible from spawn!)
    [-7.8, 12.2, 1.05], [-9.6, 15.0, 1.18], [-11.8, 10.6, 0.96], [-6.8, 20.5, 0.92],
    [7.2, 13.5, 1.08], [8.8, 19.5, 1.12], [6.6, 26.8, 0.95], [-7.4, 29.0, 1.04],
    // Brook Crossing & Fallen Log banks
    [-8.6, 34.4, 0.96], [8.4, 34.6, 0.92], [-8.8, 40.8, 1.08], [8.6, 41.2, 1.02],
    [-9.2, 51.0, 1.10], [9.0, 51.5, 1.04],
    // Stile Yard & Cottage_Long garden
    [-7.6, 61.5, 1.02], [11.8, 63.8, 1.15], [12.4, 70.5, 1.08], [11.2, 75.8, 0.98],
    [-8.4, 73.5, 1.12], [-8.0, 84.5, 1.00], [8.2, 84.0, 0.94],
    // Spine Hollow flanks
    [-8.8, 95.0, 1.14], [-10.2, 109.5, 1.18], [-9.0, 124.5, 1.06],
    [10.0, 101.0, 1.04], [10.8, 118.5, 1.12], [9.4, 132.5, 1.02],
    // Bramble Meadow & Sluice banks
    [-12.2, 147.0, 1.16], [11.6, 148.5, 1.12], [-11.5, 156.5, 1.05], [11.4, 156.0, 1.08],
    [10.8, 181.5, 1.14], [-11.8, 195.0, 1.06], [10.4, 196.5, 1.10],
    // Two-Sun Basin & Bloom Knoll
    [-9.4, 214.0, 1.08], [10.2, 222.0, 1.06], [-8.6, 236.5, 1.10], [8.8, 239.0, 1.04],
    [-8.2, 252.5, 1.14], [8.2, 252.5, 1.14], [-5.8, 258.5, 1.02], [5.8, 258.5, 1.02],
  ];
  for (const [lx, lz, sc] of scenicBushes) {
    pushBush(lx, lz, sc, bRand() * Math.PI * 2);
  }
  const pinkBushes = buildPinkBushInstances(scene, bushPlacements, {
    quality,
    addShadowCaster: K.addShadowCaster,
  });
  pinkBushes.group.parent = w.group;

  // Register analytical sun occluders for oak trees & cottages so their real shadows put Foto in Shade (and Searing Burn under Anti-Sun!)
  for (const sc of shadeCasters) {
    if (sc.kind === 'tree') {
      const gy = sampleH(sc.x, sc.z);
      w.occ.push({ type: 'sph', x: sc.x, y: gy + sc.h * 0.78, z: sc.z, r: sc.r * 1.15, sy: 0.72, t: 0.05 });
    } else if (sc.kind === 'cottage') {
      const gy = sampleH(sc.x, sc.z);
      w.occ.push({ type: 'box', x: sc.x, z: sc.z, hw: sc.r * 0.82, hd: sc.r * 0.82, y0: gy, y1: gy + sc.h, c: 1, s: 0, t: 0 });
    }
  }

  // 6b) Art hook: Cloud_Bank sky dressing (def.art.sky.cloudBank). Placed only when the node is in the loaded pack;
  // until then the sky is unchanged. Slots are [localX, y, localZ, yaw?, scale?].
  let cloudBanks = 0;
  if (opts.art && opts.art.sky && opts.art.sky.cloudBank) {
    const cb = opts.art.sky.cloudBank;
    const ms = typeof cb === 'string' ? { node: cb, fit: 'none' } : { fit: 'none', ...cb };
    for (const slot of ms.slots || []) {
      const [lx, ly, lz, yaw, scale] = slot;
      const mdl = artModel(K, scale != null ? { ...ms, scale, fit: ms.fit || 'none' } : ms, null);
      if (!mdl) break;
      mdl.position.set(OX + lx, ly, OZ + lz);
      if (yaw) mdl.rotation.y = yaw;
      mdl.parent = w.group;
      cloudBanks++;
    }
  }

  // 7) First Bloom +3.5 m golden spire/beacon on Bloom Knoll (0, 4.5, 254), visible from z=10, z=82, z=210
  let bloomBeacon: ReturnType<typeof buildFirstBloomBeacon> | null = null;
  if (meta.goalPos) {
    const [gx, gz] = meta.goalPos;
    const gy = sampleHeight(terrain, gx, gz);
    bloomBeacon = buildFirstBloomBeacon(scene, gx, gy, gz, quality);
    bloomBeacon.group.parent = w.group;
  }

  // 7a) Collectible Golden Sun-Motes along rewarding jump/sprint lines (1 draw call via ThinInstances)
  const moteCoords: [number, number, number][] = [
    [0.0, 24.0, 0.95],     // Dawn Meadow warmup
    [0.0, 37.0, 2.05],     // Mid-air over Meadow Brook jump!
    [0.0, 47.0, 2.15],     // Mid-air over Fallen Oak Log!
    [-4.8, 63.0, 0.95],    // Stile Yard west flank
    [2.4, 72.0, 0.95],     // Beside Cairn Eave
    [-2.5, 98.0, 1.05],    // Spine Hollow sprint line
    [-1.2, 118.0, 1.05],   // Spine Hollow north
    [0.0, 148.0, 1.00],    // Bramble Meadow entry
    [0.0, 167.0, 1.10],    // Between the pink-flowering hedgerows!
    [-3.5, 190.0, 2.05],   // Over Sluice Ditch crossing!
    [-1.8, 202.0, 1.05],   // Approach to Crestwatch
    [0.0, 222.0, 1.15],    // Two-Sun Basin mid-sprint
    [-2.8, 240.0, 1.15],   // Waystone -> Bloom Knoll sprint line
    [2.8, 240.0, 1.15],    // Alternate east line
  ];
  const sunMotes = moteCoords.map(([lx, lz, hOff], idx) => {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = sampleH(wx, wz) + hOff;
    return { x: wx, y: wy, z: wz, baseY: wy, collected: false, phase: idx * 0.9 };
  });
  const moteVD = octaVD(0.18);
  scaleVD(moteVD, 0.85, 1.45, 0.85);
  const moteMat = new StandardMaterial('SunMoteMat', scene);
  moteMat.disableLighting = true;
  // Bright HDR starlight-gold so Babylon's ACES Bloom gives every Sun-Mote a dreamy glowing halo!
  moteMat.emissiveColor = new Color3(2.2, 1.85, 0.78);
  const moteMesh = vdToMesh('L1SunMotes', moteVD, moteMat, scene);
  moteMesh.isPickable = false;
  moteMesh.alwaysSelectAsActiveMesh = true;
  moteMesh.parent = w.group;
  const moteBuf = new Float32Array(sunMotes.length * 16);
  const moteMat4 = new Matrix();
  const moteQ = new Quaternion();
  const moteS = new Vector3();
  const moteP = new Vector3();
  const syncSunMotes = (t: number) => {
    for (let i = 0; i < sunMotes.length; i++) {
      const m = sunMotes[i];
      if (m.collected) {
        moteS.set(0, 0, 0);
        moteP.set(m.x, m.baseY - 20, m.z);
      } else {
        const pulse = 0.92 + 0.14 * Math.sin(t * 3.8 + m.phase);
        moteS.set(pulse, pulse, pulse);
        m.y = m.baseY + Math.sin(t * 2.6 + m.phase) * 0.22;
        moteP.set(m.x, m.y, m.z);
      }
      Quaternion.RotationYawPitchRollToRef(t * 1.8 + m.phase, 0, 0, moteQ);
      Matrix.ComposeToRef(moteS, moteQ, moteP, moteMat4);
      moteMat4.copyToArray(moteBuf, i * 16);
    }
    moteMesh.thinInstanceSetBuffer('matrix', moteBuf, 16, false);
  };
  syncSunMotes(0);
  w.sunMotes = sunMotes;
  w.resetSunMotes = () => {
    for (const m of sunMotes) m.collected = false;
    syncSunMotes(0);
  };

  // 7b) Modelled props: movers.ts mazeWalls calls w.artWallGeo per wall segment (fences, logs, steps, shade walls);
  //     gates / clouds / latch are swapped once attachV7 has built them (first tick). Colliders are untouched.
  const wallHook = makeWallHook(K, w, quality);
  w.artWallGeo = wallHook;
  const wallExtras = makeWallExtras(K, w, quality, {
    zones: w.def?.zones || [],
    waters: L1_WATERS,
    edges: waterEdges,
    origin: [OX, OZ],
  });
  w.artWallExtra = wallExtras;
  let propsUpgraded: any = null;

  // 7c) Dawn look-dev glow FX (breathing lamp halos, crystal shimmer, fog-exempt landmark sightlines)
  const glowFx = createL1GlowFx(K, w, {
    origin: [OX, OZ],
    groundAt: sampleH,
    goalPos: meta.goalPos,
    quality,
  });

  // 8) Three-act Evil Sun runtime controller wired to ART-L1.md / L1.json triggers
  const actCtx = {
    _csDir: new Vector3(),
    lastState: evalL1Acts(0, 0),
    triggers: { ...L1_ACT_TRIGGERS, ...(opts.actTriggers || {}) },
  };

  function syncSkyExtras(skyCtx: any) {
    if (!propsUpgraded && w.v7 && w.v7.movers) propsUpgraded = upgradeL1Props(K, w, quality);
    if (skyCtx.counterSun) setNodeVisible(skyCtx.counterSun.object, false);
  }

  const worldHandle = {
    terrain,
    bounds,
    meta,
    beats,
    spec,
    terrainMesh: builtTerrain.terrainMesh,
    skirtMesh: builtTerrain.skirtMesh,
    groundMat,
    skyline,
    skyTemple,
    groundcover,
    dressing: mergedDressing,
    pinkBushes,
    bloomBeacon,
    glowFx,
    actsSpec: L1_ACTS_SPEC,
    get actState() {
      return actCtx.lastState;
    },
    get props() {
      return {
        walls: wallHook.stats,
        extras: wallExtras.stats,
        water: water ? water.tris : 0,
        upgraded: propsUpgraded,
      };
    },

    // Called per frame from levels-v7 tick(w, K, dt, t)
    tick(dt: number, t: number) {
      if (!propsUpgraded && w.v7 && w.v7.movers) propsUpgraded = upgradeL1Props(K, w, quality);
      polishL1Lamps(K, w, quality);
      for (const l of w.lamps || []) {
        if (l.light && l._l1BaseIntensity != null) {
          l.light.intensity = l._l1BaseIntensity + Math.sin((K.animT || t || 0) * 5 + l.pos.x) * 0.5;
        }
      }
      groundcover.update(dt);
      if (water) water.update(K.animT || t || 0);
      syncSunMotes(K.animT || t || 0);
      if (bloomBeacon) {
        bloomBeacon.update(dt, K.animT || t || 0, actCtx.lastState?.pushback ?? 0);
      }
      GLOW_PARAMS.lampGlow = TUNE.lampGlow;
      GLOW_PARAMS.crystalShimmer = TUNE.crystalShimmer;
      GLOW_PARAMS.sightlines = TUNE.sightlines;
      glowFx.update(dt, K.animT || t || 0);
      skyTemple.update(K.animT || t || 0);
      if (K.camera) {
        const camLz = clamp(K.camera.position.z - OZ, 0, 264);
        skyTemple.root.position.z = OZ + TEMPLE_LZ + TEMPLE_PARALLAX * camLz;
      }
    },

    // Called from updateSky() after base sky/fog/hemi/sun & liftShade are computed
    applySky(skyCtx: any) {
      const lastLampLit = !!(skyCtx.checkpoint && skyCtx.checkpoint.name === 'First Bloom');
      const prog = computeL1Progress(K.P?.pos, {
        oz: OZ,
        dayFrac: skyCtx.dayFrac,
        triggers: actCtx.triggers,
        lastLampLit,
        goalReached: !!skyCtx.goalReached || lastLampLit,
      });
      const st = evalL1Acts(prog.progress, prog.pushback);
      actCtx.lastState = st;
      applyL1Acts(
        {
          quality: K.rawQuality || K.quality || quality,
          theme: w.theme,
          skyU: skyCtx.skyU,
          scene: skyCtx.scene || K.scene,
          hemi: skyCtx.hemi || K.hemiLight,
          sun: skyCtx.sun || K.sunLight,
          skyline,
          counterSun: skyCtx.counterSun,
          antiSun: w.v7 ? w.v7.antiSun : null,
          camera: K.camera,
          sunDir: K.sunDir,
          _csDir: actCtx._csDir,
        },
        st
      );
      skyTemple.setFogColor((skyCtx.scene || K.scene).fogColor);
      skyTemple.setTint(st.skylineTint, st.skylineMix);
      skyTemple.setCorruption(clamp((st.skylineMix - 0.08) / 0.46, 0, 1));
      // Look layer composes on top of the act blend (never fed back into the act state)
      applyLookLayer(
        { skyU: skyCtx.skyU, scene: skyCtx.scene || K.scene, hemi: skyCtx.hemi || K.hemiLight, sun: skyCtx.sun || K.sunLight },
        st
      );
      applyShadeDrama(skyCtx.hemi || K.hemiLight, skyCtx.sun || K.sunLight);
      syncSkyExtras(skyCtx);
      return st;
    },

    stats: {
      quality,
      terrain: builtTerrain.stats,
      skyline: skyline.stats,
      skyTemple: skyTemple.stats,
      groundcover: groundcover.stats,
      dressing: mergedDressing ? mergedDressing.stats : null,
      pinkBushes: { calls: pinkBushes.calls, tris: pinkBushes.tris, count: bushPlacements.length },
      dressingPlaced,
      cloudBanks,
    },
  };

  w._groundedWorld = worldHandle;
  return worldHandle;
}
