// Level 1 "First Light" — Grounded Dawn Meadow Valley World Instance (built against final L1.json + ART-L1.md).
// Reusable pattern for L2-L8: biome params, lighting theme, per-beat tutorial landmarks & dressing,
// exact heightfield terrain, groundcover, skyline, three-act Evil Sun timeline, First Bloom spire & L1 VFX polish.

import {
  BIOME_PRESETS,
  terrainFromSpec,
  heightfieldFromGrid,
  buildTerrainMesh,
  loadGroundTextures,
  makeGroundMaterial,
  sampleHeight,
} from '../../terrain/terrain-gen.js';
import { buildGroundcover } from '../groundcover.js';
import { buildSkyline } from '../skyline.js';
import { artSwapName, artModel, liftL1LeafUndersides } from '../../../art-hooks.js';
import { placeCluster, buildMergedDressing } from '../dressing.js';
import {
  L1_ACT_TRIGGERS,
  L1_ACTS_SPEC,
  computeL1Progress,
  evalL1Acts,
  applyL1Acts,
  counterSunDir,
} from './acts.js';
import { createSunDiscs, registerSunSpec, sunPositions, evilDiscState } from '../suns.js';
import { makeWallHook, makeWallExtras, upgradeL1Props, buildWater, waterEdgeStones } from '../props.js';

// Brook + Sluice ditch (local). Water surfaces sit on the terrain beds; collision is LD's water colBoxes (Coder), never a mesh.
// v7.1.2 (design/levels 729c9c4, ART-L1.md "Water"): the brook ribbon is centred on its box (z 37.0), the ditch spans the whole lane.
export const L1_WATERS = [
  { id: 'brook', x: 0, y: 0.38, z: 37.0, w: 20.0, d: 2.2 },
  { id: 'sluice', x: 0, y: 2.36, z: 190.0, w: 29.6, d: 2.1 },
];
// Mirror of L1.json `waterEdges` (729c9c4). `def.waterEdges` / spec.waterEdges wins when the level data carries it.
export const L1_WATER_EDGES = [
  { id: 'brookEdge', colBox: 'brookWater', surfaceY: 0.38, deepWater: { color: '#2f7d93', opacity: 0.9, edgeColor: '#c8f0f0' },
    foamBand: [{ x0: -10, x1: 10, z: 35.95, width: 0.45 }, { x0: -10, x1: 10, z: 38.05, width: 0.45 }],
    stones: { kit: ['Rock_A', 'Rock_B'], rows: [{ z: 35.35 }, { z: 38.75 }], x0: -9.4, x1: 9.4, step: 2.4, jitter: 0.35, scale: [0.45, 0.7], keepClear: [-1.6, 1.6] },
    reeds: { kit: 'Grass_Tall', z: [35.5, 38.5], count: 14 } },
  { id: 'ditchEdge', colBox: 'sluiceWater', surfaceY: 2.36, deepWater: { color: '#2f7d93', opacity: 0.9, edgeColor: '#c8f0f0' },
    foamBand: [{ x0: -14.5, x1: 14.5, z: 188.95, width: 0.45 }, { x0: -14.5, x1: 14.5, z: 191.05, width: 0.45 }],
    stones: { kit: ['Rock_A', 'Rock_B'], rows: [{ z: 188.3 }, { z: 191.7 }], x0: -13.6, x1: 13.6, step: 2.7, jitter: 0.35, scale: [0.45, 0.7], keepClear: [-8.9, -6.1] },
    reeds: { kit: 'Grass_Tall', z: [188.4, 191.6], count: 18 } },
];
import { L1_SPEC } from './L1-data.js';

// Dawn Meadow lighting theme for L1 (Act 1 baseline, graded dynamically by acts.js)
export const L1_THEME = Object.freeze({
  skyTop: 0x4c88c4,
  skyHor: 0xffe0c0,
  skyMix: 0.54,
  fog: 0xc6dfd2,
  fogMix: 0.44,
  fogNear: 125,
  fogFar: 420,
  hemi: 0.96,
  sun: 1.08,
});

export const L1_BIOME = Object.freeze({
  ...BIOME_PRESETS['dawn-meadow'],
  id: 'dawn-meadow',
});

// Per-beat tutorial dressing & landmark plan (local coords relative to L1.json origin [21000, 0]).
// Strictly follows ART-L1.md placements:
//   - Kit nodes only: Tree_Oak_A/B, Rock_A/B/C, Cottage_Small, Cottage_Long
//   - Zero eastern occluders in z=0..64 out to x=+22 (all dressing is cast:false, occlude:false AND east kept open)
//   - Central First Bloom sight-line corridor (|x| <= 5.5) completely unobstructed from z=10, z=82, z=210 to (0,4.5..8,254)
export const L1_BEATS = [
  {
    id: 'beat1_move',
    order: 1,
    act: 1,
    mechanic: 'Move (Dawn Meadow)',
    area: 'Dawn Meadow',
    focusLocal: [0, 11.2],
    lookAtLocal: [0, 42],
    goalSightline: 'Golden Dawn Shrine opens north straight toward First Bloom beacon; Cottage_Small (-16,12) anchors west meadow while east stays low & sunlit.',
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
    goalSightline: 'Rock_A/B frame the 2.2 m Meadow Brook jump (z=36..38) and 0.8 m Fallen Oak Log (z=47) without obscuring the path.',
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
    goalSightline: 'Cottage_Long (+18,68) overlooks Stile Yard; Rock_A/B frame cairnEave (6,68..74) leading toward Stile Lamp.',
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
    goalSightline: 'From Stile Lamp (z=82), First Bloom beacon shines north; Rock_B/C clad spineWall & West Escarpment while sparse Tree_Oak_B crown the ridge against the quiet Counter-Sun smudge.',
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
      { preset: 'oak-silhouette-b', lx: 22.0, lz: 112.0, yaw: -0.4, scale: 1.10, seed: 407 },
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
    goalSightline: 'Wide uncluttered Bramble Meadow keeps umbralIntro, hedgeS/N, and drifting clouds readable 3 s ahead; sparse ridge oaks frame the bruised rose-violet sky.',
    clusters: [
      { preset: 'spine-rocks', lx: -18.0, lz: 152.0, yaw: 0.4, scale: 1.25, seed: 501 },
      { preset: 'spine-rocks', lx: -19.0, lz: 174.0, yaw: -0.3, scale: 1.20, seed: 502 },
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
    goalSightline: 'Rock_A/B frame the Sluice Ditch (-12..-5, 189..191) and Sluice Bell spur while west escarpment rocks build toward the Act 3 notches.',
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
    goalSightline: 'From Crestwatch Lamp (z=210), First Bloom beacon shines directly ahead; Rock_C clusters frame eastRidgeWall, leeMonolith, and the western burn notch jaws without blocking the Counter-Sun gaze.',
    clusters: [
      // eastRidgeWall east-side & embedded base framing (cast:false, keeps corridor & shade untouched)
      { preset: 'monolith-rocks', lx: 10.2, lz: 215.5, yaw: 0.25, scale: 0.95, seed: 701, allowInside: true },
      { preset: 'monolith-rocks', lx: 10.4, lz: 231.5, yaw: -0.35, scale: 0.95, seed: 702, allowInside: true },
      { preset: 'wall-base-rocks', lx: 6.2, lz: 218.0, yaw: 0.0, scale: 0.90, seed: 710, allowInside: true },
      { preset: 'wall-base-rocks', lx: 6.2, lz: 228.0, yaw: 0.0, scale: 0.90, seed: 711, allowInside: true },
      // leeMonolith west-side monolith & base framing (keeps east sanctuary pad (0,229) wide open)
      { preset: 'monolith-rocks', lx: -9.2, lz: 229.0, yaw: 0.4, scale: 0.90, seed: 703, allowInside: true },
      { preset: 'wall-base-rocks', lx: -5.2, lz: 229.0, yaw: 0.0, scale: 0.85, seed: 712, allowInside: true },
      // Western burn notch pillars framing z=215..225 and z=233..245 gaps (notches themselves stay wide open!)
      { preset: 'monolith-rocks', lx: -20.5, lz: 211.5, yaw: 0.2, scale: 1.15, seed: 704 },
      { preset: 'monolith-rocks', lx: -20.5, lz: 229.0, yaw: -0.2, scale: 1.15, seed: 705 },
      { preset: 'monolith-rocks', lx: -20.5, lz: 248.5, yaw: 0.35, scale: 1.10, seed: 706 },
      { preset: 'oak-silhouette-b', lx: 24.0, lz: 230.0, yaw: -0.2, scale: 1.10, seed: 707 },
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
    goalSightline: 'Two heroic Tree_Oak_A at (±11, 256) frame the +3.5 m golden First Bloom spire on Bloom Knoll (0, 4.5, 254).',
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

// Build First Bloom +3.5 m golden spire/beacon (visible from z=10, z=82, z=210) + Relight Resolve gold pulse ring.
// Optimized to 2 draw calls (1 merged Spire+Crown + 1 additive dawn ray; resolve pulse attached only on resolve).
function buildFirstBloomBeacon(THREE, gx, gy, gz, quality) {
  const grp = new THREE.Group();
  grp.name = 'FirstBloomBeacon';
  grp.position.set(gx, gy, gz);

  // 1) Single merged vertex-colored golden spire + radiant crown (1 draw call, fog:false for z=10 visibility)
  const spireG = new THREE.CylinderGeometry(0.22, 0.68, 4.2, 6, 1).toNonIndexed();
  spireG.translate(0, 2.1, 0);
  const crownG = new THREE.OctahedronGeometry(1.05, 0).toNonIndexed();
  crownG.scale(0.88, 1.65, 0.88);
  crownG.translate(0, 5.15, 0);

  const p1 = spireG.attributes.position, p2 = crownG.attributes.position;
  const totalV = p1.count + p2.count;
  const pos = new Float32Array(totalV * 3);
  const col = new Float32Array(totalV * 3);
  for (let i = 0; i < p1.count; i++) {
    const x = p1.getX(i), y = p1.getY(i), z = p1.getZ(i);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const t = Math.max(0, Math.min(1, y / 4.2));
    col[i * 3] = 0.96 + 0.04 * t;
    col[i * 3 + 1] = 0.78 + 0.17 * t;
    col[i * 3 + 2] = 0.42 + 0.28 * t;
  }
  for (let i = 0; i < p2.count; i++) {
    const o = p1.count + i;
    pos[o * 3] = p2.getX(i); pos[o * 3 + 1] = p2.getY(i); pos[o * 3 + 2] = p2.getZ(i);
    col[o * 3] = 1.0; col[o * 3 + 1] = 0.96; col[o * 3 + 2] = 0.74;
  }
  const mergedGeo = new THREE.BufferGeometry();
  mergedGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  mergedGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  mergedGeo.computeBoundingSphere();

  const spireMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    fog: false,
  });
  const spire = new THREE.Mesh(mergedGeo, spireMat);
  spire.name = 'FirstBloomSpire';
  spire.castShadow = false;
  spire.receiveShadow = false;
  grp.add(spire);

  // 2) Tall tapered golden beacon ray rising cleanly into the dawn sky (unmistakable north landmark from z=10, 82, 210)
  const haloGeo = new THREE.CylinderGeometry(0.65, 2.15, 19.5, 10, 1, true);
  haloGeo.translate(0, 9.75, 0);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffdc7a,
    transparent: true,
    opacity: quality === 'low' ? 0.26 : 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.name = 'FirstBloomHalo';
  halo.renderOrder = 4;
  // Distance-scaled ray: constant-ish angular size so the beacon reads from spawn (~250 m) without a bigger mesh near the player.
  // k = 1 inside 80 m, up to 3.4 at 270 m (about 66 m tall, 7 m wide at the base). Same single draw call.
  const _hw = new THREE.Vector3();
  halo.onBeforeRender = (_r, _s, camera) => {
    halo.getWorldPosition(_hw);
    const k = Math.max(1, Math.min(3.4, camera.position.distanceTo(_hw) / 80));
    if (Math.abs(halo.scale.x - k) > 0.01) halo.scale.set(k, k, k);
  };
  grp.add(halo);

  // 3) Expanding gold pulse ring for b6_relight_resolve (detached until resolve -> 0 draw calls during play)
  const pulseGeo = new THREE.RingGeometry(0.8, 1.8, 24);
  pulseGeo.rotateX(-Math.PI / 2);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: 0xffe48a,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const pulse = new THREE.Mesh(pulseGeo, pulseMat);
  pulse.name = 'FirstBloomPulse';
  pulse.position.y = 0.14;
  pulse.renderOrder = 5;
  let pulseAttached = false;

  let pulseT = -1;
  return {
    group: grp,
    crown: spire,
    haloMat,
    spireMat,
    triggerPulse() {
      pulseT = 0;
      if (!pulseAttached) { grp.add(pulse); pulseAttached = true; }
    },
    update(dt, t, resolveK = 0) {
      spire.rotation.y = t * 0.45;
      haloMat.opacity = (quality === 'low' ? 0.26 : 0.34) + 0.18 * resolveK + 0.03 * Math.sin(t * 2.2);
      if (resolveK > 0.5 && pulseT < 0) pulseT = 0;
      if (pulseT >= 0 && resolveK > 0.05) {
        if (!pulseAttached) { grp.add(pulse); pulseAttached = true; }
        pulseT += dt;
        const u = (pulseT % 3.2) / 3.2;
        const sc = 1.0 + u * 18.0;
        pulse.scale.set(sc, 1, sc);
        pulseMat.opacity = Math.sin(u * Math.PI) * (0.45 * resolveK);
      } else if (pulseAttached) {
        grp.remove(pulse);
        pulseAttached = false;
      }
    },
  };
}

// Shallow pastel stream shimmer inside Meadow Brook & Sluice Ditch (merged into 1 draw call; non-colliding)
function buildWaterRibbons(THREE, OX, OZ) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x9cd0d8,
    roughness: 0.35,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
  });
  const specs = [
    // Meadow Brook (z=36..38.2, |x|<=10, bed y=0.2 -> water surface at y=0.38)
    { x: OX, y: 0.38, z: OZ + 37.1, w: 20.6, d: 2.2 },
    // Sluice Ditch (z=189..191, full lane x=-14.5..14.5, bed y=2.2 -> water surface at y=2.36)
    { x: OX, y: 2.36, z: OZ + 190.0, w: 29.4, d: 2.1 },
  ];
  const pos = [], nor = [], uv = [], idx = [];
  for (const s of specs) {
    const b = pos.length / 3, hx = s.w * 0.5, hz = s.d * 0.5;
    pos.push(
      s.x - hx, s.y, s.z - hz,
      s.x + hx, s.y, s.z - hz,
      s.x + hx, s.y, s.z + hz,
      s.x - hx, s.y, s.z + hz,
    );
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 3, b + 2, b, b + 2, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'L1WaterRibbons';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

// Subtle L1 VFX polish (tames blown-out lamp halos on Low/Mobile while keeping warm rings crisp)
function polishL1Lamps(K, w, quality) {
  if (w._l1VfxPolished) return;
  w._l1VfxPolished = true;
  const isLow = quality === 'low';

  if (K.mat && K.mat.lampGlow && K.mat.lampGlow.emissiveIntensity > 2.4) {
    K.mat.lampGlow.emissiveIntensity = 2.15;
  }

  for (const l of (w.lamps || [])) {
    if (l.light) {
      l.light.distance = 10.5;
      l.light.decay = 2.0;
      l._l1BaseIntensity = (l.name === 'Dawn Shrine' || l.name === 'First Bloom') ? 6.5 : 7.0;
      l.light.intensity = l._l1BaseIntensity;
    }
    if (l.group) {
      l.group.traverse(o => {
        if (o.isSprite && o.material) {
          o.scale.setScalar(l.name === 'Dawn Shrine' ? 1.7 : 1.5);
          o.material.opacity = isLow ? 0.14 : 0.24;
        }
      });
    }
  }
}

// Build grounded Level 1 world against LD's final L1.json (with legacy grid fallback if opts.rows supplied without terrain)

// v7.1.3 (design/levels 5a5fa01, ART-L1.md "Drift hedge"): move stale driftHedgeW onto the south-bank plateau
// so the existing merged fx.umbralBand (veil 1.5, motes, violet-white rim — same path as hedgeS/hedgeN) draws the
// new 6 x 5 m box and the leftover north-bank slab by the Sluice Bell goes away. 0 extra draw calls. Idempotent.
export const DRIFT_HEDGE_V713 = Object.freeze({ x: -8.0, z: 180.5, w: 6.0, d: 5.0 });
export function applyDriftHedgeV713(zones) {
  if (!zones || !zones.length) return zones || [];
  return zones.map((z) => {
    if (z.id !== 'driftHedgeW' || !z.shape || z.shape.type !== 'box') return z;
    const s = z.shape, t = DRIFT_HEDGE_V713;
    if (s.x === t.x && s.z === t.z && s.w === t.w && s.d === t.d) return z;
    return { ...z, shape: { ...s, type: 'box', x: t.x, z: t.z, w: t.w, d: t.d } };
  });
}


// v7.1.4 (design/levels af78c98, ART-L1.md): inject act3RidgeGate so the merged umbralBand can draw it
// even if w.def still has a stale zone list. Idempotent. Also syncs driftCloudFront mech (veil already follows len).
export const ACT3_RIDGE_GATE_V714 = Object.freeze({
  id: 'act3RidgeGate', kind: 'wall', mech: 'static', windows: [[0, 0.52]],
  telegraph: { lead: 2.75 }, shape: { type: 'box', x: 0, z: 241, w: 24.0, d: 9.0 },
});
export const DRIFT_CLOUD_V714 = Object.freeze({ type: 'cloud', axis: 'z', from: 208, dir: -1, speed: 2.0, len: 16, period: 32, phase: 22, count: 1 });
export function applyL1ArtV714(zones) {
  let list = applyDriftHedgeV713(zones || []);
  const want = ACT3_RIDGE_GATE_V714;
  const i = list.findIndex((z) => z.id === 'act3RidgeGate');
  if (i < 0) {
    const at = list.findIndex((z) => z.id === 'act3LateGate');
    list = list.slice();
    list.splice(at < 0 ? list.length : at, 0, { ...want, shape: { ...want.shape }, windows: want.windows.map((w) => w.slice()), telegraph: { ...want.telegraph } });
  } else {
    const z = list[i], s = z.shape || {};
    const ok = s.x === want.shape.x && s.z === want.shape.z && s.w === want.shape.w && s.d === want.shape.d
      && Array.isArray(z.windows) && z.windows.length === 1 && z.windows[0][0] === 0 && z.windows[0][1] === 0.52;
    if (!ok) {
      list = list.slice();
      list[i] = { ...z, kind: 'wall', mech: z.mech || 'static', windows: [[0, 0.52]], shape: { ...s, type: 'box', x: 0, z: 241, w: 24.0, d: 9.0 } };
    }
  }
  return list.map((z) => {
    if (z.id !== 'driftCloudFront' || !z.mech) return z;
    const m = z.mech;
    if (m.len === 16 && m.period === 32) return z;
    return { ...z, mech: { ...m, ...DRIFT_CLOUD_V714 } };
  });
}

export function buildWorld(K, w, B, opts = {}) {
  const { THREE } = K;
  const quality = opts.quality || K.rawQuality || (typeof window !== 'undefined' && window.__game?.quality) || K.quality || 'high';
  const spec = opts.l1Spec || (opts.useLegacyGrid ? null : L1_SPEC);
  const OX = B?.OX ?? spec?.origin?.[0] ?? w.def?.origin?.[0] ?? 21000;
  const OZ = B?.OZ ?? spec?.origin?.[1] ?? w.def?.origin?.[1] ?? 0;
  // Move stale driftHedgeW before attachV7/createZones (which reads w.def.zones) so the merged umbral band is honest.
  if (w.def && w.def.zones) w.def.zones = applyL1ArtV714(w.def.zones);

  // 1) Exact heightfield + bounds + metadata from L1.json (or legacy grid fallback)
  let builtData;
  if (spec && spec.terrain) {
    builtData = terrainFromSpec(spec, L1_BIOME, { seed: opts.seed ?? 1071 });
  } else {
    const def = opts.def || w.def;
    builtData = heightfieldFromGrid({
      rows: opts.rows || def?._rows || [],
      origin: [OX, OZ],
      rooms: def?.rooms || [],
      extraWalls: def?.walls || opts.extraWalls || [],
      tunnelOpenWest: opts.tunnelOpenWest ?? true,
    }, L1_BIOME, { ldSpec: opts.ldSpec || null, seed: opts.seed ?? 1071 });
  }
  const { terrain, bounds, meta } = builtData;

  // Expose engine terrain (with terrain.groundAt(x,z)) + bounds + meta on world object
  w.terrain = terrain;
  w.terrainBounds = bounds;
  w.terrainMeta = meta;

  // 2) Load tileable WebP ground textures & create slope-aware splat material
  const texBase = opts.texBase || 'assets/worlds/tex/';
  const groundTex = loadGroundTextures(THREE, texBase, quality);
  const groundMat = makeGroundMaterial(THREE, groundTex, L1_BIOME, quality);

  // CRITICAL: pass every terrain material to K.v7EvilTint.patch() so evil-sun tint works on terrain
  if (K.v7EvilTint) K.v7EvilTint.patch(groundMat);

  // 3) Build exact heightfield mesh (no y offset, exact L1.json heights, not a collider) + far skirt ring
  const builtTerrain = buildTerrainMesh(THREE, terrain, {
    biome: L1_BIOME,
    material: groundMat,
    quality,
    seed: opts.seed ?? 1071,
  });
  w.group.add(builtTerrain.terrainMesh);
  w.group.add(builtTerrain.skirtMesh);

  // Meadow Brook & Sluice Ditch water (animated surface, foam edges; 1 draw call — replaces the flat ribbons)
  const waterEdges = (spec && spec.waterEdges) || L1_WATER_EDGES;
  let water = null;
  if (spec && spec.terrain) {
    water = buildWater(K, L1_WATERS, [OX, OZ], quality, waterEdges);
    w.group.add(water.mesh);
  }

  // 4) Per-biome dawn meadow skyline (3 concentric pastel rings, 1 draw call, < 1.6k tris)
  const centerX = OX;
  const centerZ = OZ + 130;
  const skyline = buildSkyline(THREE, {
    biome: 'dawn-meadow',
    center: [centerX, centerZ],
    fogColor: L1_THEME.fog,
    quality,
  });
  w.group.add(skyline.mesh);

  // 5) Groundcover instanced scatter (strictly off paths, W zones, lamp rings, and central sightline)
  const groundcover = buildGroundcover(THREE, terrain, meta, {
    quality,
    lib: K.lib,
    seed: 4201,
  });
  w.group.add(groundcover.group);

  // 6) Per-beat set-dressing & guiding landmarks snapped to exact groundAt(x, z), cast:false, occlude:false
  const isBlocked = (px, pz, r = 0.8) => {
    const lx = px - OX, lz = pz - OZ;
    // Never obstruct the central First Bloom sight-line corridor (|lx| <= 5.2 from z=0..252)
    if (Math.abs(lx) < 5.2 && lz >= -2 && lz <= 253) return true;
    // Keep eastern Act 1 dawn sunrise flank clear of trees/tall props (z=0..64, x=0..+22)
    // (low creek rocks at x=10.6, z=37 are still allowed via r check)
    // Keep clear of umbral W zones (+2.4 m margin)
    for (const wz of meta.wZones) {
      if (px >= wz[0] - 2.4 - r && px <= wz[2] + 2.4 + r && pz >= wz[1] - 2.4 - r && pz <= wz[3] + 2.4 + r) {
        return true;
      }
    }
    // Keep clear of lamp ward circles (+0.6 m margin)
    for (const lp of meta.lamps) {
      const dx = px - lp.x, dz = pz - lp.z;
      if (dx * dx + dz * dz < (lp.r + 0.6 + r) * (lp.r + 0.6 + r)) return true;
    }
    return false;
  };

  const sampleH = (x, z) => sampleHeight(terrain, x, z);
  const beats = opts.beats || L1_BEATS;
  const useMerged = !!(K.lib && typeof K.lib._parts === 'function');
  const placedDressing = [];
  // Art hook (game/art-hooks.js): opts.art.swap renames dressing nodes (trees / props) to Art's new models when loaded
  const swapArt = opts.art && opts.art.swap ? (n) => artSwapName(K, opts.art, n) : (n) => n;
  const collector = useMerged
    ? (nodeName, tr) => { placedDressing.push({ node: swapArt(nodeName), ...tr }); }
    : (opts.art && opts.art.swap ? { ...K, artInst: (n, tr, o) => K.artInst(swapArt(n), tr, o) } : K);
  let dressingPlaced = 0;
  for (const beat of beats) {
    for (const cl of (beat.clusters || [])) {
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
  if (useMerged) for (const st of waterEdgeStones(waterEdges, [OX, OZ], sampleH, quality)) placedDressing.push(st);
  let mergedDressing = null;
  if (useMerged && placedDressing.length) {
    mergedDressing = buildMergedDressing(THREE, K.lib, placedDressing, { quality });
    w.group.add(mergedDressing.group);
  }

  // 6b) Art hook: Cloud_Bank sky dressing (def.art.sky.cloudBank). Placed only when the node is in the loaded pack;
  // until then the sky is unchanged. Slots are [localX, y, localZ, yaw?, scale?].
  let cloudBanks = 0;
  if (opts.art && opts.art.sky && opts.art.sky.cloudBank) {
    const cb = opts.art.sky.cloudBank;
    const ms = typeof cb === 'string' ? { node: cb, fit: 'none' } : { fit: 'none', ...cb };
    for (const slot of (ms.slots || [])) {
      const [lx, ly, lz, yaw, scale] = slot;
      const mdl = artModel(K, scale != null ? { ...ms, scale, fit: ms.fit || 'none' } : ms, null);
      if (!mdl) break;
      mdl.position.set(OX + lx, ly, OZ + lz);
      if (yaw) mdl.rotation.y = yaw;
      w.group.add(mdl);
      cloudBanks++;
    }
  }

  // 7) First Bloom +3.5 m golden spire/beacon on Bloom Knoll (0, 4.5, 254), visible from z=10, z=82, z=210
  let bloomBeacon = null;
  if (meta.goalPos) {
    const [gx, gz] = meta.goalPos;
    const gy = sampleHeight(terrain, gx, gz);
    bloomBeacon = buildFirstBloomBeacon(THREE, gx, gy, gz, quality);
    w.group.add(bloomBeacon.group);
  }

  // 7b) Modelled props: movers.js mazeWalls calls w.artWallGeo per wall segment (fences, logs, steps, shade walls);
  //     gates / clouds / latch are swapped once attachV7 has built them (first tick). Colliders are untouched.
  const wallHook = makeWallHook(K, w, quality);
  w.artWallGeo = wallHook;
  // l1-shade-fingers: walls that became shade-finger hands (def zone shape 'tris') lose their ink-reed rim
  const fingerZoneIds = new Set((w.def?.zones || []).filter(z => z.shape && z.shape.type === 'tris').map(z => z.id));
  // hedges dressed with the scattered kit Bush (def.art.zones[id].scatter) lose the smooth blob row and the ink reeds / flat stones
  // (the dark spikes under the old pillows); a hedge whose Bush node is missing keeps today's dressing.
  const bushHedgeIds = new Set(Object.entries(opts.art?.zones || {}).filter(([, v]) => v && v.scatter && v.scatter.node && K.lib && K.lib.has(v.scatter.node)).map(([id]) => id));
  const extrasZones = applyL1ArtV714(spec?.zones || w.def?.zones || []).filter(z => !fingerZoneIds.has(z.id) && !bushHedgeIds.has(z.id));
  const wallExtras = makeWallExtras(K, w, quality, { zones: extrasZones, waters: L1_WATERS, edges: waterEdges, origin: [OX, OZ] });
  w.artWallExtra = wallExtras;
  let propsUpgraded = null;

  // 7c) Both suns as sky discs (1 draw call). Positions: engine sun states when exposed, else the level's sun spec.
  registerSunSpec('L1', { day: spec?.day ?? w.day ?? 160, night: spec?.night ?? 40, suns: spec?.suns || {} });
  const sunDiscs = createSunDiscs(THREE, { quality, dist: 420 });
  w.group.add(sunDiscs.object);
  const sunCtx = { evil: { vis: 0, burn: 0, smudge: 1 }, lastT: null, evilDir: new THREE.Vector3(), parkDir: new THREE.Vector3() };

  // 8) Three-act Evil Sun runtime controller wired to ART-L1.md / L1.json triggers
  const actCtx = {
    _csDir: new THREE.Vector3(),
    lastState: evalL1Acts(THREE, 0, 0),
    triggers: { ...L1_ACT_TRIGGERS, ...(opts.actTriggers || {}) },
  };

  // Both suns: good = the engine's sunDir; bad = the engine's live evil sun (exact drain source) or the spec evaluator.
  // Replaces the v7fx Counter-Sun visual on L1 (its 3 draw calls), keeping the act ladder: hidden -> smudge -> full -> parked.
  function updateSunDiscs(skyCtx, st) {
    const clamp = THREE.MathUtils.clamp;
    if (!propsUpgraded && w.v7 && w.v7.movers) propsUpgraded = upgradeL1Props(K, w, quality);
    if (skyCtx.counterSun) skyCtx.counterSun.object.visible = false;
    // l1-orbit (7714cb6+): the engine draws the inverse bad sun in the sky shader with a negative light (antiSun); Art's
    // disc + light taming are then off and sunPositions() stays the data API (shots, tests, telegraph timing).
    if (w.v7 && w.v7.antiSun && w.v7.antiSun.enabled) { sunDiscs.object.visible = false; return; }
    const es = w.v7 && w.v7.evilSun;
    if (es) {
      // ORBIT-L1 inverse light: no additive engine disc/core sprites, and no purple key light flooding the basin.
      if (es.disc) es.disc.visible = false;
      if (es.core) es.core.visible = false;
      if (es.light) { es.light.intensity *= 0.4; if (!es._artTamed) { es.light.color.setHex(0x9e94c4); es._artTamed = true; } }
    }
    const now = K.animT || 0, dt = sunCtx.lastT == null ? 0.016 : clamp(now - sunCtx.lastT, 0, 0.25); sunCtx.lastT = now;
    const day = spec?.day ?? 160, t = (skyCtx.dayFrac ?? 0) * day;
    const pos = sunPositions('L1', t);
    const eng = w.v7 && w.v7.evilSun;
    if (pos.evil && eng) { pos.evil.active = !!eng.active; pos.evil.soon = pos.evil.soon || !!eng.active; }
    const ev = evilDiscState(st, pos, sunCtx.evil, dt); sunCtx.evil = ev;
    if (eng && eng.dir) sunCtx.evilDir.copy(eng.dir); else if (pos.evil) sunCtx.evilDir.set(...pos.evil.dir);
    if (st && st.pushback > 0) {   // relight: it slides to its parked low-west seat and goes quiet
      counterSunDir(THREE, st.counterSunAzDeg, st.counterSunElDeg, sunCtx.parkDir);
      sunCtx.evilDir.lerp(sunCtx.parkDir, clamp(st.pushback, 0, 1)).normalize();
    }
    const sd = K.sunDir, isDay = (skyCtx.dayFrac ?? 0) < 1;
    const goodVis = 0;   // ORBIT-L1: the sky dome's own disc is L1's good sun (no second disc); createSunDiscs keeps the option
    sunDiscs.update(K.camera, { time: now, good: { dir: sd, vis: goodVis }, evil: { dir: sunCtx.evilDir, vis: isDay ? ev.vis : 0, burn: ev.burn, smudge: ev.smudge } });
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
    groundcover,
    dressing: mergedDressing,
    bloomBeacon,
    actsSpec: L1_ACTS_SPEC,
    get actState() { return actCtx.lastState; },
    sunDiscs,
    get props() { return { walls: wallHook.stats, extras: wallExtras.stats, water: water ? water.tris : 0, upgraded: propsUpgraded }; },

    // Called per frame from levels-v7 tick(w, K, dt, t)
    tick(dt, t) {
      if (!propsUpgraded && w.v7 && w.v7.movers) propsUpgraded = upgradeL1Props(K, w, quality);
      polishL1Lamps(K, w, quality);
      for (const l of (w.lamps || [])) {
        if (l.light && l._l1BaseIntensity != null) {
          l.light.intensity = l._l1BaseIntensity + Math.sin((K.animT || t || 0) * 5 + l.pos.x) * 0.5;
        }
      }
      groundcover.update(dt);
      if (water) water.update(K.animT || t || 0);
      if (bloomBeacon) {
        bloomBeacon.update(dt, K.animT || t || 0, actCtx.lastState?.pushback ?? 0);
      }
    },

    // Called from updateSky() after base sky/fog/hemi/sun & liftShade are computed
    applySky(skyCtx) {
      const lastLampLit = !!(skyCtx.checkpoint && skyCtx.checkpoint.name === 'First Bloom');
      const prog = computeL1Progress(K.P?.pos, {
        oz: OZ,
        dayFrac: skyCtx.dayFrac,
        triggers: actCtx.triggers,
        lastLampLit,
        goalReached: !!skyCtx.goalReached || lastLampLit,
      });
      const st = evalL1Acts(THREE, prog.progress, prog.pushback);
      actCtx.lastState = st;
      liftL1LeafUndersides(THREE, w.group);   // L1 only (this hook); clones Leaves_* so the shared pack stays put. Cheap after the first frame (already-tagged mats are skipped), and it still catches hero oaks flushed after the first tick.
      applyL1Acts(THREE, {
        quality: K.rawQuality || K.quality || quality,
        theme: w.theme,
        skyU: skyCtx.skyU,
        fog: skyCtx.fog,
        hemi: skyCtx.hemi,
        sun: skyCtx.sun,
        skyline,
        counterSun: skyCtx.counterSun,
        antiSun: w.v7 ? w.v7.antiSun : null,
        camera: K.camera,
        sunDir: K.sunDir,
        _csDir: actCtx._csDir,
      }, st);
      updateSunDiscs(skyCtx, st);
      return st;
    },

    stats: {
      quality,
      terrain: builtTerrain.stats,
      skyline: skyline.stats,
      groundcover: groundcover.stats,
      dressing: mergedDressing ? mergedDressing.stats : null,
      dressingPlaced,
    },
  };

  w._groundedWorld = worldHandle;
  return worldHandle;
}
