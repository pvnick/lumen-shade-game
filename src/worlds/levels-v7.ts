// Lumen v7 Level 1 ("First Light") definition — Babylon.js + TypeScript.
// Focused on Level 1 (V7_LEVELS = [L1_FIRST_LIGHT]); preserves 100% of L1 gameplay, spec, nav graph, and art hooks.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';

import { boxGeo, cylVD, coneVD, vdToMesh } from '../engine/geometry.js';
import type { EngineKit, LevelDef, NavEdge, NavNode, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../v7/puzzles.js';
import { buildWorld as buildFirstLightWorld, L1_THEME } from './L1/first-light.world.js';
import { L1_SPEC } from './L1/L1-data.js';
import { buildL1Fence } from './L1/l1-fence.js';
import { buildL1EndDressing } from './L1/l1-ends.js';

function findDescendantByName(root: TransformNode | null | undefined, name: string): TransformNode | null {
  if (!root) return null;
  if (root.name === name) return root;
  const found = root.getDescendants(false, (n) => n.name === name);
  return (found[0] as TransformNode) || null;
}

// Optional prop placement via AssetLib, with optional fallback
function placeArt(
  K: EngineKit,
  w: WorldInstance,
  name: string,
  x: number,
  y: number,
  z: number,
  o: Record<string, any> = {}
): TransformNode | boolean {
  if (K.lib && K.lib.has(name)) {
    if (o.clone) return K.placeClone(name, x, y, z, o) || false;
    K.artInst(
      name,
      { x, y, z, yaw: o.yaw || 0, s: o.s ?? 1, sx: o.sx, sy: o.sy, sz: o.sz },
      { cast: o.cast !== false }
    );
    return true;
  }
  if (o.fallback) o.fallback(K, w, x, y, z, o);
  return false;
}

// ================================================================ L1 First Light (grounded dawn-meadow tutorial + 3-act Counter-Sun)
function buildL1Terrain() {
  const src = L1_SPEC.terrain;
  return {
    origin: src.origin,
    size: src.size,
    res: src.res,
    nX: src.nX,
    nZ: src.nZ,
    heights: Float32Array.from(src.heights),
    surface: src.surface || 'grass',
    maxSlopeDeg: 20,
    stepHeight: 0.5,
    triangulation: 'v00-v11',
    mesh: false, // rendered by Art's 5-surface WebP splat terrain in first-light.world.ts
    surfaces: [
      { rect: [-2.2, 7, 2.2, 13], surface: 'stone' },
      { rect: [-4, 246, 4, 260], surface: 'stone' },
      { rect: [-10, 35.5, 10, 38.5], surface: 'stone' },
      { rect: [-14.5, 188.5, 14.5, 191.5], surface: 'stone' },
    ],
  };
}

// L1 Western Gaze (LD ORBIT-L1.md, design/levels de6e298): the counter-sun's pendulum, 20 deg above the western
// horizon, azimuth 180 +/- 34 on a 20 s ping-pong; intensity 0 for the first quarter of each leg.
const L1_EVIL_MOTION = (() => {
  const el = (20 * Math.PI) / 180;
  const A = (34 * Math.PI) / 180;
  const uo = 0.25;
  const dir = (a: number): [number, number, number] => [
    -Math.cos(a) * Math.cos(el),
    Math.sin(el),
    Math.sin(a) * Math.cos(el),
  ];
  return {
    type: 'keys',
    period: 20,
    unit: 'f',
    mode: 'pingpong',
    keys: [
      { at: 0, p: dir(-A), i: 0 },
      { at: uo - 0.01, p: dir(-A + 2 * A * (uo - 0.01)), i: 0 },
      { at: uo, p: dir(-A + 2 * A * uo), i: 1 },
      { at: 1, p: dir(A), i: 1 },
    ],
  };
})();

const L1_WALKABLE_POLY: [number, number][] = [
  [-12, 0],
  [12, 0],
  [12, 34],
  [10, 34],
  [10, 56],
  [12, 56],
  [12, 86],
  [8, 86],
  [8, 138],
  [14, 138],
  [14, 154],
  [8, 158],
  [8, 174],
  [14, 178],
  [14, 246],
  [10, 246],
  [10, 264],
  [-10, 264],
  [-10, 246],
  [-14, 246],
  [-14, 178],
  [-8, 174],
  [-8, 158],
  [-14, 154],
  [-14, 138],
  [-8, 138],
  [-8, 86],
  [-12, 86],
  [-12, 56],
  [-10, 56],
  [-10, 34],
  [-12, 34],
];

export const L1_FIRST_LIGHT: LevelDef = {
  id: 'v7-first-light',
  name: 'First Light',
  sub: 'Three Optical Trials · Two-Sun Dawn Valley',
  goalName: 'First Bloom',
  intro: 'Solve three systematic Light & Shade Trials beneath the orbiting Sun and Anti-Sun: redirect Sunbeams, slide Shadow-Shutters, and harness the Anti-Sun to unlock First Bloom!',
  outro: 'Foto completed all three Optical Trials and kindled the First Bloom — mastering Light, Shade, and the Twin Suns.',
  origin: [21000, 0],
  day: 160,
  night: 40,
  startF: 0.08,
  floorY: -12,
  killY: -10,
  drainMul: 1.5,
  rules: { shade: 14, night: 14, dapple: 3, sun: 30, wall: 50, evil: 40 },
  theme: { ...L1_THEME },
  // 7 systematic trial switches:
  //   0: Trial I Sun Receptor (Gate 1)
  //   1: Trial II West Sluice Bell, 2: Trial II East Shutter, 3: Trial II East Sun Receptor (Gate 2 = [1, 3])
  //   4: Trial III West Sun Receptor, 5: Trial III East Basin Shutter, 6: Trial III East Eclipse Receptor (Gate 3 = [4, 6])
  swInit: () => [0, 0, 0, 0, 0, 0, 0],
  terrain: buildL1Terrain(),
  bounds: { walkable: L1_WALKABLE_POLY, lips: 0.5 },
  startLamp: { x: 0, z: 10, kind: 'shrine', name: 'Dawn Shrine', face: 0, offset: [1.4, 0.4] }, // v7.1.1: east of the shrine (LD de6e298); off the default camera axis
  colBoxes: L1_SPEC.colBoxes,
  walls: [
    { id: 'cairnEave', height: 2.4, thick: 1.6, color: 9143156, segments: [[6, 68, 6, 74]] },
    { id: 'spineWall', height: 4, thick: 1.6, color: 8024680, segments: [[3.6, 88, 3.6, 130]] },
    { id: 'eastRidgeWall', height: 8.5, thick: 1.6, color: 7104095, segments: [[7.5, 212, 7.5, 244]] },
    { id: 'westEscarpment', height: 12, thick: 4, color: 6056018, segments: [[-20, 0, -20, 196]], y: 1.0 },
    { id: 'spineStepA', height: 0.2, thick: 1.0, occlude: false, color: 10130052, segments: [[-8.4, 88.5, 8.4, 88.5]] },
    { id: 'spineStepB', height: 0.4, thick: 1.0, occlude: false, color: 10130052, segments: [[-8.4, 89.5, 8.4, 89.5]] },
    { id: 'spineStepC', height: 0.2, thick: 1.0, occlude: false, color: 10130052, segments: [[-8.4, 90.5, 8.4, 90.5]] },
    {
      id: 'jumpLogs',
      height: 0.8,
      thick: 1.2,
      occlude: false,
      castShadow: true,
      color: 7163703,
      segments: [
        [-10.6, 47, 10.6, 47],
        [-2.5, 167, 2.5, 167],
      ],
    },
    {
      id: 'fences',
      height: 2.4,
      thick: 0.7,
      occlude: false,
      castShadow: true,
      color: 8086347,
      segments: [
        [-13, 62, -2.1, 62],
        [2.1, 62, 13, 62],
        [-14, 198, -2.2, 198],
        [2.2, 198, 14, 198],
      ],
    },
    {
      id: 'sanctumWall',
      height: 2.6,
      thick: 0.85,
      occlude: false,
      castShadow: true,
      color: 7565428,
      segments: [
        [-14, 244, -2.3, 244],
        [2.3, 244, 14, 244],
      ],
    },
  ],
  // Umbral walls removed: hazards are pure light vs shade (walls, high clouds, orbiting Anti-Sun + creeping shade tendrils)
  zones: [],
  movers: [
    {
      id: 'pastureGate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { sw: 0, on: 1, rest: 0 },
        keys: [
          { at: 0, p: [0, 1, 62] },
          { at: 1, p: [0, -6, 62] },
        ],
      },
      target: { kind: 'wall', size: [4.2, 2.2, 0.6], occlude: false, color: 9268818 },
    },
    {
      id: 'sluiceGate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { allSw: [1, 3], on: 1, rest: 0 },
        keys: [
          { at: 0, p: [0, 3, 198] },
          { at: 1, p: [0, -6, 198] },
        ],
      },
      target: { kind: 'wall', size: [4.4, 2.8, 0.8], occlude: false, color: 7297652 },
    },
    {
      id: 'sanctumGate',
      motion: {
        type: 'keys',
        period: 1,
        unit: 'f',
        mode: 'clamp',
        trigger: { allSw: [4, 6], on: 1, rest: 0 },
        keys: [
          { at: 0, p: [0, 4.1, 244] },
          { at: 1, p: [0, -6, 244] },
        ],
      },
      target: { kind: 'wall', size: [4.6, 3.0, 0.85], occlude: false, color: 6644088 },
    },
    {
      id: 'meadowCloudIntro',
      audioKind: 'cloud',
      telegraph: { lead: 2.75 },
      motion: {
        type: 'path',
        points: [
          [-14, 27.0, 154],
          [14, 27.0, 154],
        ],
        period: 22,
        phase: 0,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'cloud', r: 8.5, sy: 0.32, t: 0.08, puffs: 5 },
    },
    {
      id: 'hedgeCloud',
      audioKind: 'cloud',
      telegraph: { lead: 2.75 },
      motion: {
        type: 'path',
        points: [
          [14, 29.0, 167],
          [-14, 29.0, 167],
        ],
        period: 24,
        phase: 0,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'cloud', r: 9.0, sy: 0.32, t: 0.08, puffs: 5 },
    },
    {
      id: 'driftCloud1',
      audioKind: 'cloud',
      telegraph: { lead: 2.75 },
      motion: {
        type: 'path',
        points: [
          [-8.0, 31.0, 221],
          [-8.0, 31.0, 169],
        ],
        period: 36,
        phase: 0.385,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'cloud', r: 9.0, sy: 0.32, t: 0.08, puffs: 5 },
    },
    {
      id: 'driftCloud2',
      audioKind: 'cloud',
      telegraph: { lead: 2.75 },
      motion: {
        type: 'path',
        points: [
          [4.0, 32.0, 221],
          [4.0, 32.0, 169],
        ],
        period: 36,
        phase: 0.385,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'cloud', r: 9.0, sy: 0.32, t: 0.08, puffs: 5 },
    },
    {
      id: 'act3Cloud',
      audioKind: 'cloud',
      telegraph: { lead: 2.75 },
      motion: {
        type: 'path',
        points: [
          [14, 34.0, 237],
          [-14, 34.0, 237],
        ],
        period: 22,
        phase: 0.25,
        mode: 'pingpong',
        ease: 'smooth',
      },
      target: { kind: 'cloud', r: 9.2, sy: 0.32, t: 0.08, puffs: 5 },
    },
  ],
  art: {
    models: { pastureGate: 'Gate_Pasture', sluiceGate: 'Gate_Sluice', cloud: { node: 'Cloud_Puff', cast: false } },
    walls: {
      fences: { node: 'Fence_Meadow', section: 2.1, cast: true },
      jumpLogs: { node: 'Log_Oak', cast: true },
    },
    zones: {},
    sky: {
      cloudBank: {
        node: 'Cloud_Bank',
        fit: 'none',
        slots: [
          [-46, 54, 70],
          [-54, 62, 170],
          [42, 58, 130],
        ],
      },
    },
    swap: {},
    organicTint: true,
  },
  // Binary orbiting suns: Regular Sun puts out light; Anti-Sun orbits around it and puts out shade.
  // No wall-occlusion "lee": ONLY Lamps are safe in the dark!
  suns: {
    binary: true,
    binaryPeriod: 26,
    binaryPattern: 'auto',
    good: { intensity: 1, effect: 'charge' },
    evil: {
      color: 0xb828ff,
      intensity: 1,
      effect: 'drain',
      rate: 27,
      threshold: 0.26,
      window: [0.0, 1.0],
      motion: L1_EVIL_MOTION,
      telegraph: { lead: 2.75 },
    },
  },
  marks: [
    { f: 0.25, label: 'Morning', color: '#ffe082', go: true },
    { f: 0.50, label: 'Noon', color: '#a8f0c0', go: true },
    { f: 0.75, label: 'Dusk', color: '#c4a8f0', go: false },
  ],
  rooms: [
    { id: 'act1_meadow', rect: [-16, 0, 16, 84], role: 'default', counterSunMode: 'full' },
    { id: 'act2_spine', rect: [-16, 84, 16, 138], role: 'default', counterSunMode: 'full' },
    { id: 'act2_hedges', rect: [-16, 138, 16, 206], role: 'default', counterSunMode: 'full' },
    { id: 'act3_basin', rect: [-16, 206, 16, 266], role: 'combine', counterSunMode: 'full' },
  ],
  events: [
    {
      id: 'b1_dawn',
      once: true,
      when: { f: 0.08 },
      fx: { birds: 1.0, dread: 0.0, counterSunMode: 'full' },
    },
    { id: 'b2_first_shade', once: true, when: { zMin: 68 }, fx: { lampHint: 'Stile Lamp' } },
    {
      id: 'b3_quiet_rise',
      once: true,
      when: { or: [{ f: 0.24 }, { zMin: 84 }] },
      fx: { birds: 0.0, birdsFade: 1.5, dread: 0.35, dreadFade: 3.0, counterSunMode: 'full', announce: false },
    },
    {
      id: 'b4_creeping_dark',
      once: true,
      when: { zMin: 135 },
      fx: { dread: 0.65, dreadFade: 2.0, counterSunMode: 'full' },
    },
    {
      id: 'b5_gaze_opens',
      once: true,
      when: { zMin: 206 },
      fx: { dread: 0.9, dreadFade: 1.5, counterSunMode: 'full' },
    },
    {
      id: 'b6_relight_resolve',
      once: true,
      when: { goal: 'First Bloom' },
      fx: {
        bloomPulse: true,
        birds: 0.35,
        dread: 0.2,
        keepCounterSunHorizon: true,
        counterSunMode: 'faint',
        audio: 'onRelightResolve',
      },
    },
  ],
  triggers: [
    {
      id: 'tut_walk',
      once: true,
      when: { zMin: 8, zMax: 22 },
      prompt: {
        title: 'WELCOME TO FIRST LIGHT · THREE OPTICAL TRIALS',
        body: 'Move with `W A S D` and look with **Mouse**. Ahead stand **three Optical Trials** guarding the glowing **First Bloom**. Stay in golden **Sunlight** or **Lamps**, and grab golden **Sun-Motes** along the way!',
        short: 'Walk north with `W A S D` and stay in golden **light**',
        at: [0, 24],
        demo: { kind: 'walk', from: [0, 13] },
        tone: 'info',
        dur: 13,
      },
    },
    {
      id: 'tut_jump',
      once: true,
      when: { zMin: 24, zMax: 42 },
      prompt: {
        title: 'MOVEMENT · JUMP, DOUBLE-JUMP & SPRINT',
        body: 'Press `Space` to leap **Meadow Brook** (hold for higher jumps, tap again mid-air to **double-jump**). Hold `Shift` to **Sprint** — speed shakes off creeping shade!',
        short: 'Jump **Meadow Brook** with `Space` · tap again mid-air to **double-jump**',
        at: [0, 37],
        demo: { kind: 'jump', from: [0, 34.2] },
        tone: 'info',
        dur: 12,
      },
    },
    {
      id: 'tut_trial1',
      once: true,
      when: { zMin: 49, zMax: 61 },
      prompt: {
        title: 'TRIAL I / 3 · THE SUN-PRISM MIRROR',
        body: 'Gate I has **1 Sun Lock Orb (☀)**. Trace its glowing ground **Conduit** to the shaded **Solar Receptor** on the **right**. Walk to the **Sun-Prism Mirror** on the **left** and press `F` to aim its live **Golden Sunbeam** straight into the Receptor!',
        short: 'Turn the left **Sun-Prism Mirror** (`F`) until its beam hits the **Receptor**',
        at: [3.6, 57.5],
        demo: { kind: 'use', from: [0, 53] },
        tone: 'info',
        dur: 14,
      },
    },
    {
      id: 'tut_lamp',
      once: true,
      when: { zMin: 66, zMax: 87 },
      prompt: {
        title: 'GOLDEN LAMPS & THE ORBITING ANTI-SUN',
        body: 'Rest inside **Stile Lamp** ahead! **Golden Lamps are your only safe sanctuary** when the violet **Anti-Sun** rises. Tap `E` at a lamp to wait, or **hold `E`** to fast-forward the orbiting suns.',
        short: '**Golden Lamps** keep Foto safe · `E` to wait, hold `E` to skip ahead',
        at: [0, 82],
        demo: { kind: 'walk', from: [0, 74] },
        tone: 'good',
        dur: 13,
      },
    },
    {
      id: 'tut_spine',
      once: true,
      when: { zMin: 89, zMax: 130 },
      prompt: {
        title: 'SHADE CREEP & SEARING BURN (3×)',
        body: 'Stay clear of object shadows along the canyon! Under the Sun, shadows **creep toward Foto** if you linger. Under the **Anti-Sun**, open ground is manageable shade — while **object shadows BURN 3× faster**! Sprint (hold `Shift`) to **Spinegate Lamp**.',
        short: 'Object shadows creep and burn · **Sprint** (hold `Shift`) to **Spinegate Lamp**',
        at: [-2.5, 100],
        demo: { kind: 'walk', from: [-2.5, 92] },
        tone: 'warn',
        dur: 13,
      },
    },
    {
      id: 'tut_shade',
      once: true,
      when: { zMin: 133, zMax: 162 },
      prompt: {
        title: 'FIGURE-8 ORBIT & CLOUD SHADOWS',
        body: 'The twin suns now weave a **Figure-8 orbit**. Pass between the **pink-flowering hedgerows**, dodge drifting cloud shadows, and reach **Hedgewatch Lamp** for Trial II.',
        short: 'Weave the **pink hedgerows** and dodge cloud shadows to **Hedgewatch Lamp**',
        at: [0, 150],
        demo: { kind: 'beacon' },
        tone: 'info',
        dur: 12,
      },
    },
    {
      id: 'tut_trial2',
      once: true,
      when: { zMin: 175, zMax: 196 },
      prompt: {
        title: 'TRIAL II / 3 · SHADOW-SHUTTER & SLUICE BELL',
        body: 'Gate II needs **2 Lock Orbs (0/2)**! **Left**: pull the **Shutter Lever** (`F`) to slide the stone Shadow-Shutter out of the beam lane, then aim the **Sun-Prism Mirror** (`F`) across the ditch. **Right**: jump Sluice Ditch (`Space`) and ring the **Sluice Bell** (`F`)!',
        short: 'Gate II: open the left **Shutter** and aim its **Mirror** (`F`) · ring the right **Sluice Bell** (`F`)',
        at: [2.4, 184.8],
        demo: { kind: 'use', from: [0, 180] },
        tone: 'warn',
        dur: 14,
      },
    },
    {
      id: 'tut_trial3',
      once: true,
      when: { zMin: 204, zMax: 242 },
      prompt: {
        title: 'TRIAL III / 3 · TWIN-SUN CONJUNCTION',
        body: 'The final Gate requires **BOTH orbiting suns**! **Right (☀)**: aim the **Sun-Prism** (`F`) in golden sunlight. **Left (☾)**: lower the **Basin Shutter** (`F` beside **Waystone Lamp**), aim the **Eclipse Prism** (`F`), and wait at the Lamp (`E`) until the **Anti-Sun** fires its **Violet Eclipse Beam**!',
        short: 'Gate III needs **both suns**: aim the right **Sun-Prism** (`F`) · catch the **Anti-Sun** with the left **Eclipse Prism**',
        at: [-5.4, 221.5],
        demo: { kind: 'use', from: [0, 214] },
        tone: 'warn',
        dur: 15,
      },
    },
  ],
  build(K: EngineKit, w: WorldInstance) {
    const scene = K.scene;
    const [OX, OZ] = L1_FIRST_LIGHT.origin!;
    const physTerrain = w.terrain;
    const gAt = (lx: number, lz: number): number => (physTerrain ? physTerrain.groundAt(OX + lx, OZ + lz) : 0);

    // Integrate Art's grounded Dawn Meadow world (5-surface Neon WebP splat terrain, far skirt,
    // skyline, groundcover, kit set-dressing cast:false, stream water, First Bloom beacon, 3-act lighting)
    buildFirstLightWorld(K, w, { OX, OZ }, { quality: K.rawQuality || K.quality, art: L1_FIRST_LIGHT.art });
    // Restore engine physics/solver terrain instance (with resolvePlayer, inBounds, raycastSun, v00->v11 groundAt)
    w.terrain = physTerrain;

    // 7 non-start lamps: every Trial Courtyard now has a Golden Entrance Lamp!
    //   Trial I: Courtyard Lamp (0, 51.5)
    //   Act 2: Stile Lamp (0, 82), Spinegate Lamp (0, 135)
    //   Trial II: Hedgewatch Lamp (0, 178)
    //   Trial III: Crestwatch Lamp (0, 210), Waystone Lamp (0, 232)
    //   Goal: First Bloom (0, 254)
    const lampDefs = [
      { x: 2.2, z: 51.2, kind: 'post', name: 'Courtyard Lamp' },
      { x: 0, z: 82, kind: 'post', name: 'Stile Lamp' },
      { x: 0, z: 135, kind: 'post', name: 'Spinegate Lamp' },
      { x: 0, z: 178, kind: 'post', name: 'Hedgewatch Lamp' },
      { x: 0, z: 210, kind: 'post', name: 'Crestwatch Lamp' },
      { x: 0, z: 232, kind: 'post', name: 'Waystone Lamp' },
      { x: 0, z: 254, kind: 'shrine', name: 'First Bloom', goal: true },
    ];
    for (const ld of lampDefs) {
      K.lamp(OX + ld.x, gAt(ld.x, ld.z), OZ + ld.z, ld.kind, ld.name);
    }
    w.goal = { x: OX, y: gAt(0, 254), z: OZ + 254, r: 3.4 };

    // Solid colliders for the 3 natural pink-flowering bush hedgerows (replaces umbral hedge zones)
    K.colBox(OX - 7.5, gAt(-7.5, 167), OZ + 167, 8.6, 2.2, 11.4, 0, { occlude: false, surface: 'grass' });
    K.colBox(OX + 7.5, gAt(7.5, 167), OZ + 167, 8.6, 2.2, 11.4, 0, { occlude: false, surface: 'grass' });
    K.colBox(OX - 8.0, gAt(-8.0, 180.5), OZ + 180.5, 5.6, 2.0, 4.4, 0, { occlude: false, surface: 'grass' });

    // Phone pass item 7: brown fence along both long sides of the play space (solid, no shade)
    buildL1Fence(K, w, L1_WALKABLE_POLY, { OX, OZ }, gAt);
    // Set dressing for the open south (start) and north (exit) ends of the fence: visual only, no collision
    buildL1EndDressing(K, w, { OX, OZ }, gAt);

    // Interactables & Systematic Optical Trials (3 escalating puzzles!)
    w.inter = w.inter || [];
    w._bells = [];
    w._gateCues = []; // seconds until each gate-open cue (sfx 'open' = open.mp3); counted down in wall time, cleared by reset()

    // Sluice Bell (Trial II West Orb: sw[1])
    {
      const lx2 = -7.5;
      const lz2 = 192;
      const ly2 = gAt(lx2, lz2);
      let bellNode: TransformNode | null = null;
      const bm = placeArt(K, w, 'Bell_Root', OX + lx2, ly2, OZ + lz2, { s: 1.0, clone: true, cast: true });
      bellNode = bm && typeof bm !== 'boolean' ? findDescendantByName(bm, 'Bell_Root_Bell') : null;
      if (bellNode && bellNode.rotationQuaternion) {
        bellNode.rotation.copyFrom(bellNode.rotationQuaternion.toEulerAngles());
        bellNode.rotationQuaternion = null;
      }
      if (!bm) {
        const bg = new TransformNode('SluiceBell', scene);
        bg.position.set(OX + lx2, ly2, OZ + lz2);
        const frame = vdToMesh('SluiceBellFrame', cylVD(0.12, 0.15, 1.6, 8), K.mat.darkwood, scene);
        frame.position.y = 0.8;
        frame.receiveShadows = true;
        frame.parent = bg;
        K.addShadowCaster(frame, false);
        const bellMat = K.M(0xe6c870, { emissive: 0x705418, roughness: 0.35, metalness: 0.65 });
        const bell = vdToMesh('SluiceBellMesh', coneVD(0.32, 0.52, 10), bellMat, scene);
        bell.position.y = 1.35;
        bell.receiveShadows = true;
        bell.parent = bg;
        K.addShadowCaster(bell, false);
        bg.parent = w.group;
        bellNode = bell;
      }
      const bellRec = bellNode ? { node: bellNode, t: -1 } : null;
      if (bellRec) w._bells.push(bellRec);
      w.inter.push({
        pos: K.V3(OX + lx2, ly2, OZ + lz2),
        r: 2.6,
        sfx: 'bell',
        label: () => (w.sw[1] ? 'Sluice Bell (Orb locked ✓)' : 'Ring Sluice Bell (Trial II Orb)'),
        use: () => {
          w.sw[1] = 1;
          if (bellRec) bellRec.t = 0;
        },
        say: () =>
          w.sw[3]
            ? 'The Sluice Bell chimes — both Trial II Orbs ignite and Gate II opens!'
            : 'The Sluice Bell locks Gate II\'s right Orb (1/2)! Power the left Solar Receptor to open Gate II.',
      });
    }

    // Build all 3 Optical Trials with glowing ground conduits, Gate Lock Orbs, Prism Mirrors & Shadow-Shutters!
    const L1_TRIALS: PuzzleTrialSpec[] = [
      {
        id: 'trial1_sun_prism',
        trialNum: 1,
        name: 'The Sun-Prism',
        gate: {
          id: 'pastureGate',
          trialNum: 1,
          name: 'Gate I (Pasture Gate)',
          lx: 0,
          lz: 62,
          width: 4.2,
          height: 3.1,
          orbs: [{ id: 't1_sun', polarity: 'sun', swIdx: 0 }],
        },
        receptors: [
          {
            id: 't1_rec',
            name: 'Trial I Solar Receptor',
            polarity: 'sun',
            lx: -4.8,
            lz: 57.5,
            swIdx: 0,
            hoodOpenDir: '+x',
            conduitPoints: [
              [-4.8, 57.5],
              [-4.8, 61.1],
              [-1.3, 61.1],
              [0.0, 61.7],
            ],
          },
        ],
        mirrors: [
          {
            id: 't1_mirror',
            name: 'Sun-Prism Mirror',
            polarity: 'sun',
            lx: 3.6,
            lz: 57.5,
            yawAngles: [0.85, -0.55, -Math.PI * 0.5],
            initialIdx: 0,
            solutionIdx: 2,
            targetReceptorId: 't1_rec',
            maxRange: 11.5,
            swIdx: 0,
          },
        ],
      },
      {
        id: 'trial2_shadow_chime',
        trialNum: 2,
        name: 'Shadow & Chime',
        gate: {
          id: 'sluiceGate',
          trialNum: 2,
          name: 'Gate II (Sluice Gate)',
          lx: 0,
          lz: 198,
          width: 4.4,
          height: 3.3,
          orbs: [
            { id: 't2_bell', polarity: 'sun', swIdx: 1 },
            { id: 't2_sun', polarity: 'sun', swIdx: 3 },
          ],
        },
        shutters: [
          {
            id: 't2_shutter',
            name: 'East Shadow-Shutter',
            swIdx: 2,
            lx: 5.6,
            lz: 186.6,
            w: 4.2,
            h: 3.4,
            d: 0.85,
            slideOffset: [4.8, 0, 0],
            leverLx: 2.4,
            leverLz: 184.8,
            conduitPoints: [
              [2.4, 184.8],
              [3.8, 184.8],
              [5.6, 186.1],
            ],
          },
        ],
        receptors: [
          {
            id: 't2_rec',
            name: 'Trial II Solar Receptor',
            polarity: 'sun',
            lx: 5.6,
            lz: 194.0,
            swIdx: 3,
            hoodOpenDir: '-z',
            conduitPoints: [
              [5.6, 194.0],
              [5.6, 196.6],
              [1.4, 196.6],
              [1.15, 197.6],
            ],
          },
        ],
        mirrors: [
          {
            id: 't2_mirror',
            name: 'East Sun-Prism Mirror',
            polarity: 'sun',
            lx: 5.6,
            lz: 182.2,
            yawAngles: [-0.85, 0.72, 0],
            initialIdx: 0,
            solutionIdx: 2,
            targetReceptorId: 't2_rec',
            maxRange: 14.5,
            swIdx: 3,
          },
        ],
        bellConduits: [
          {
            id: 't2_bell_c',
            swIdx: 1,
            polarity: 'sun',
            points: [
              [-7.5, 192.0],
              [-7.5, 196.6],
              [-1.4, 196.6],
              [-1.15, 197.6],
            ],
          },
        ],
      },
      {
        id: 'trial3_twin_sun',
        trialNum: 3,
        name: 'Twin-Sun Conjunction',
        gate: {
          id: 'sanctumGate',
          trialNum: 3,
          name: 'Gate III (Twin-Sun Gate)',
          lx: 0,
          lz: 244,
          width: 4.6,
          height: 3.55,
          orbs: [
            { id: 't3_sun', polarity: 'sun', swIdx: 4 },
            { id: 't3_eclipse', polarity: 'eclipse', swIdx: 6 },
          ],
        },
        shutters: [
          {
            id: 't3_shutter',
            name: 'Basin Shadow-Shutter',
            swIdx: 5,
            lx: 4.0,
            lz: 230.0,
            w: 3.6,
            h: 3.6,
            d: 0.85,
            slideOffset: [0, -4.1, 0],
            leverLx: 2.1,
            leverLz: 231.5,
            conduitPoints: [
              [2.1, 231.5],
              [4.0, 231.5],
              [4.0, 230.5],
            ],
          },
        ],
        receptors: [
          {
            id: 't3_sun_rec',
            name: 'Basin Solar Receptor',
            polarity: 'sun',
            lx: -5.4,
            lz: 238.5,
            swIdx: 4,
            hoodOpenDir: '-z',
            conduitPoints: [
              [-5.4, 238.5],
              [-5.4, 242.4],
              [-1.4, 242.4],
              [-1.15, 243.6],
            ],
          },
          {
            id: 't3_ecl_rec',
            name: 'Basin Eclipse Receptor',
            polarity: 'eclipse',
            lx: 4.0,
            lz: 238.5,
            swIdx: 6,
            hoodOpenDir: '-z',
            conduitPoints: [
              [4.0, 238.5],
              [4.0, 242.4],
              [1.4, 242.4],
              [1.15, 243.6],
            ],
          },
        ],
        mirrors: [
          {
            id: 't3_sun_mirror',
            name: 'West Sun-Prism Mirror',
            polarity: 'sun',
            lx: -5.4,
            lz: 221.5,
            yawAngles: [0.85, -0.75, 0],
            initialIdx: 0,
            solutionIdx: 2,
            targetReceptorId: 't3_sun_rec',
            maxRange: 19.0,
            swIdx: 4,
          },
          {
            id: 't3_ecl_mirror',
            name: 'East Eclipse Prism',
            polarity: 'eclipse',
            lx: 4.0,
            lz: 221.5,
            yawAngles: [-0.85, 0.65, 0],
            initialIdx: 0,
            solutionIdx: 2,
            targetReceptorId: 't3_ecl_rec',
            maxRange: 19.0,
            swIdx: 6,
          },
        ],
      },
    ];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, L1_TRIALS);

    // Trial gate lines are sealed to full jump + double-jump + sprint-jump height (Sentinel v8.0.0 #1: Foto could hop onto
    // the 2.4 m fence top beside Gate I and drop past an unsolved trial). Invisible, camera-transparent, non-occluding
    // colliders cover each fence line edge to edge; the slice over the gate opening drops away once that gate's
    // trial switches are solved (same rule as the gate movers and the solver's gate edges).
    const GATE_LINES: { lz: number; halfOpen: number; open: (sw: number[]) => boolean }[] = [
      { lz: 62, halfOpen: 2.1, open: (sw) => !!sw[0] },
      { lz: 198, halfOpen: 2.2, open: (sw) => !!(sw[1] && sw[3]) },
      { lz: 244, halfOpen: 2.3, open: (sw) => !!(sw[4] && sw[6]) },
    ];
    const BARRIER_X = 17;
    const BARRIER_H = 14;
    const barrier = (x1: number, x2: number, lz: number, idTag: string) => {
      let lo = Infinity;
      let hi = -Infinity;
      for (let k = 0; k <= 8; k++) {
        const g = gAt(x1 + ((x2 - x1) * k) / 8, lz);
        lo = Math.min(lo, g);
        hi = Math.max(hi, g);
      }
      const y0 = lo - 0.5;
      return K.colBox(OX + (x1 + x2) * 0.5, y0, OZ + lz, x2 - x1, hi + BARRIER_H - y0, 0.7, 0, { occlude: false, noCam: true, id: idTag });
    };
    w._gateBarriers = GATE_LINES.map((g, i) => {
      barrier(-BARRIER_X, -g.halfOpen, g.lz, `gateLine${i + 1}_w`);
      barrier(g.halfOpen, BARRIER_X, g.lz, `gateLine${i + 1}_e`);
      const gap = barrier(-g.halfOpen, g.halfOpen, g.lz, `gateLine${i + 1}_gap`);
      return { box: gap, y0: gap.y0, y1: gap.y1, open: g.open };
    });

    // Navigation graph: walkable valley lattice + exact anchor nodes + 5 jump edges + 2 gate edges
    const ter = physTerrain;
    const nodes: (NavNode & { lx: number; lz: number })[] = [];
    const edges: NavEdge[] = [];
    const id: Record<string, number> = {};
    const addNode = (name: string, lx: number, lz: number, extra: Record<string, any> = {}): number => {
      if (id[name] !== undefined) return id[name];
      id[name] = nodes.length;
      nodes.push({ name, p: [OX + lx, gAt(lx, lz), OZ + lz], lx, lz, ...extra });
      return id[name];
    };
    const edgeSet = new Set<string>();
    const addEdge = (
      aIdx: number | undefined,
      bIdx: number | undefined,
      kind: NavEdge['kind'] = 'walk',
      extra: Partial<NavEdge> = {}
    ) => {
      if (aIdx === undefined || bIdx === undefined || aIdx === bIdx) return;
      const k = aIdx < bIdx ? `${aIdx}_${bIdx}` : `${bIdx}_${aIdx}`;
      if (edgeSet.has(k)) return;
      edgeSet.add(k);
      edges.push({ a: aIdx, b: bIdx, kind, ...extra });
    };

    // Static blocker segments (local XZ) that walk edges must not cross directly
    const segBlocker: [number, number, number, number, number][] = [
      // Cairn eave, spine wall, east ridge wall (lee monolith removed)
      [6.0, 67.2, 6.0, 74.8, 1.3],
      [3.6, 87.2, 3.6, 130.8, 1.3],
      [7.5, 213.2, 7.5, 232.8, 1.3],
      // Flowering bush hedgerows
      [-7.5, 161.2, -7.5, 172.8, 4.5],
      [7.5, 161.2, 7.5, 172.8, 4.5],
      // Jump logs (must use jump edge over logs)
      [-8.5, 47.0, 8.5, 47.0, 1.05],
      [-2.8, 167.0, 2.8, 167.0, 1.05],
      // Fences + closed gates (must use explicit gate edge)
      [-14, 62.0, 14, 62.0, 0.9],
      [-15, 198.0, 15, 198.0, 0.9],
      [-15, 244.0, 15, 244.0, 0.9],
      // Meadow brook (z=36..38), Sluice ditch (z=189..191, full lane x=-15..15), Bloom knoll step (z=246, x=-10..5)
      [-11, 37.0, 11, 37.0, 1.1],
      [-15, 190.0, 15, 190.0, 1.1],
      [-10.5, 246.0, 5.0, 246.0, 0.85],
      // v7.1.3 LD 5a5fa01: driftHedgeW on the south-bank plateau (solver must loop it)
      [-11, 180.5, -5, 180.5, 2.5],
    ];
    const segDist2 = (px: number, pz: number, ax: number, az: number, bx: number, bz: number): number => {
      const dx = bx - ax;
      const dz = bz - az;
      const l2 = dx * dx + dz * dz;
      const t = l2 > 1e-8 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
      return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
    };
    const hitsBlocker = (ax: number, az: number, bx: number, bz: number): boolean => {
      const steps = Math.max(4, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = ax + (bx - ax) * u;
        const z = az + (bz - az) * u;
        for (let bi = 0; bi < segBlocker.length; bi++) {
          const [x1, z1, x2, z2, rad] = segBlocker[bi];
          if (segDist2(x, z, x1, z1, x2, z2) < rad) return true;
        }
      }
      return false;
    };

    // Named key waypoints along the valley (start, lamps, acts, jumps, gates, puzzle waits, goal)
    const startIdx = addNode('start', 0, 11.2);
    const goalIdx = addNode('goal', 0, 254);

    // Explicit jump & gate endpoint nodes + key puzzle & lamp anchors
    const anchors: [string, number, number, Record<string, any>?][] = [
      ['brook_s', 0, 35],
      ['brook_n', 0, 39],
      ['log1_s', 0, 45],
      ['log1_n', 0, 49],
      ['courtyard_lamp', 2.2, 51.2],
      ['latch', 3.6, 57.5, { act: { sw: 0, kind: 'set', v: 1, label: 'Aim Trial I Sun-Prism Mirror' } }],
      ['pgate_s', 0, 60],
      ['pgate_n', 0, 64],
      ['cairn', 0, 71],
      ['stile_lamp', 0, 82],
      ['spine_w1', -2.5, 96],
      ['spine_w2', -2.5, 108],
      ['spine_w3', -2.5, 122],
      ['spinegate_lamp', 0, 135],
      ['umbral_e', 5.0, 144],
      ['meadow_wait', 0, 150],
      ['p1_wait', 0, 160],
      ['p1_e', 5.5, 163],
      ['log2_s', 0, 165],
      ['log2_n', 0, 169],
      ['p1_w', -5.5, 171],
      ['hedgewatch_lamp', 0, 178],
      ['t2_shutter', 2.4, 184.8, { act: { sw: 2, kind: 'set', v: 1, label: 'Open Trial II Shadow-Shutter' } }],
      ['t2_mirror', 5.6, 182.2, { act: { sw: 3, kind: 'set', v: 1, label: 'Aim Trial II Sun-Prism Mirror' } }],
      ['p2_wait', -2.0, 184],
      ['ditch_s', -7.5, 188],
      ['ditch_n', -7.5, 192, { act: { sw: 1, kind: 'set', v: 1, label: 'Ring Sluice Bell' } }],
      ['sgate_s', 0, 196],
      ['sgate_n', 0, 200],
      ['crestwatch_lamp', 0, 210],
      ['t3_sun_mirror', -5.4, 221.5, { act: { sw: 4, kind: 'set', v: 1, label: 'Aim Trial III Sun-Prism Mirror' } }],
      ['t3_ecl_mirror', 4.0, 221.5, { act: { sw: 6, kind: 'set', v: 1, label: 'Aim Trial III Eclipse Prism' } }],
      ['t3_shutter', 2.1, 231.5, { act: { sw: 5, kind: 'set', v: 1, label: 'Lower Trial III Basin Shutter' } }],
      ['waystone_lamp', 0, 232],
      ['t3gate_s', 0, 242.2],
      ['knoll_s', 0, 245.5],
      ['knoll_n', 0, 248],
    ];
    for (const [nm, lx, lz, ex] of anchors) addNode(nm, lx, lz, ex || {});

    // Add 4 m lattice nodes across the walkable valley interior (skipping points inside wall blockers or too close to anchors)
    for (let lz = 8; lz <= 258; lz += 4) {
      for (let lx = -12; lx <= 12; lx += 4) {
        if (ter && !ter.inBounds(OX + lx, OZ + lz, 0.8)) continue;
        if (hitsBlocker(lx, lz, lx, lz)) continue;
        if (nodes.some((nd) => Math.hypot(nd.lx - lx, nd.lz - lz) < 2.2)) continue;
        addNode(`g_${lx}_${lz}`, lx, lz);
      }
    }

    // Connect nearby walkable nodes (within 6.4 m) when clear of wall/brook/fence blockers
    for (let i = 0; i < nodes.length; i++) {
      const A = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const B = nodes[j];
        const d = Math.hypot(B.lx - A.lx, B.lz - A.lz);
        if (d > 6.4) continue;
        if (hitsBlocker(A.lx, A.lz, B.lx, B.lz)) continue;
        addEdge(i, j, 'walk');
      }
    }

    // Explicit jump edges (from CODER-L1.md)
    addEdge(id.brook_s, id.brook_n, 'jump');
    addEdge(id.log1_s, id.log1_n, 'jump');
    addEdge(id.log2_s, id.log2_n, 'jump');
    addEdge(id.ditch_s, id.ditch_n, 'jump');
    addEdge(id.knoll_s, id.knoll_n, 'jump');

    // Explicit gated edges (Trial I Gate 1, Trial II Gate 2, Trial III Gate 3)
    addEdge(id.pgate_s, id.pgate_n, 'walk', { gate: (_w2, sw) => !!sw[0], gateAll: true, gateName: 'pastureGate' });
    addEdge(id.sgate_s, id.sgate_n, 'walk', {
      gate: (_w2, sw) => !!(sw[1] && sw[2] && sw[3]),
      gateAll: true,
      gateName: 'sluiceGate',
    });
    addEdge(id.t3gate_s, id.knoll_s, 'walk', {
      gate: (_w2, sw) => !!(sw[4] && sw[5] && sw[6]),
      gateAll: true,
      gateName: 'sanctumGate',
    });

    // Key spine & puzzle corridor direct links (kept well within replay steering clarity)
    addEdge(id.stile_lamp, id.spine_w1, 'walk');
    addEdge(id.spine_w1, id.spine_w2, 'walk');
    addEdge(id.spine_w2, id.spine_w3, 'walk');
    addEdge(id.spine_w3, id.spinegate_lamp, 'walk');
    addEdge(id.p1_wait, id.p1_e, 'walk');
    addEdge(id.p1_e, id.log2_s, 'walk');
    addEdge(id.log2_n, id.p1_w, 'walk');
    addEdge(id.p1_w, id.hedgewatch_lamp, 'walk');
    addEdge(id.hedgewatch_lamp, id.t2_shutter, 'walk');
    addEdge(id.hedgewatch_lamp, id.t2_mirror, 'walk');
    addEdge(id.t2_shutter, id.t2_mirror, 'walk');
    addEdge(id.t2_shutter, id.p2_wait, 'walk');
    addEdge(id.p2_wait, id.ditch_s, 'walk');
    addEdge(id.ditch_n, id.sgate_s, 'walk');
    addEdge(id.crestwatch_lamp, id.t3_sun_mirror, 'walk');
    addEdge(id.crestwatch_lamp, id.t3_ecl_mirror, 'walk');
    addEdge(id.t3_sun_mirror, id.waystone_lamp, 'walk');
    addEdge(id.t3_ecl_mirror, id.waystone_lamp, 'walk');
    addEdge(id.waystone_lamp, id.t3_shutter, 'walk');
    addEdge(id.crestwatch_lamp, id.waystone_lamp, 'walk');
    addEdge(id.waystone_lamp, id.t3gate_s, 'walk');
    addEdge(id.knoll_n, id.goal, 'walk');

    w.nav = { nodes, edges, start: startIdx, goal: goalIdx, id: id as any };
    w.sw = L1_FIRST_LIGHT.swInit!(w);
  },
  reset(w: WorldInstance) {
    w.sw = L1_FIRST_LIGHT.swInit!(w);
    if (w._gateCues) w._gateCues.length = 0;
    if (w.puzzles) w.puzzles.reset();
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.puzzles ? w.puzzles.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number, wallDt?: number) {
    if (w._groundedWorld) w._groundedWorld.tick(dt, t);
    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.puzzles) {
      const antiShade = w.v7 && w.v7.antiSun ? w.v7.antiSun.shade : 0;
      const isDay = t < (w.day || 160);
      w.puzzles.tick(dt, K.animT || t || 0, K.sunExposure, antiShade, isDay);
    }
    // B12: count gate-open cues in wall time so interact hit-stop (simDt = 0.45 dt) does not land them late
    const cueDt = wallDt != null && wallDt > 0 ? wallDt : dt;
    if (w._gateCues && w._gateCues.length && cueDt > 0) {
      for (let i = w._gateCues.length - 1; i >= 0; i--) {
        w._gateCues[i] -= cueDt;
        if (w._gateCues[i] <= 0) {
          w._gateCues.splice(i, 1);
          if (K.sfx) K.sfx('open');
        }
      }
    }
    if (w.bloom) w.bloom.rotation.y += dt * 0.6;
    if (w._bells) {
      for (const b of w._bells) {
        if (b.t >= 0) {
          b.t += dt;
          b.node.rotation.x = Math.sin(b.t * 9) * Math.exp(-b.t * 1.6) * 0.45;
          if (b.t > 3.5) {
            b.node.rotation.x = 0;
            b.t = -1;
          }
        }
      }
    }
  },
};

export const V7_LEVELS: LevelDef[] = [L1_FIRST_LIGHT];
