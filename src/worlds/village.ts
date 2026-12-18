import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
// Level 2 "The Hushed Village": cohesive handcrafted storybook village with dual-sun & Anti-Sun atmospheric shade,
// rolling valley skyline, sparkling animated brook & footbridge, botanical greenhouse, spired stone bell tower,
// somber cold-ash Hush Lamp memorial, adorable huddled/darkened creatures, sunlit Sunpool oasis, and Great Tree climb.
// Story canon (NARRATIVE.md): village is a passage not a rescue; living creatures stay inside lit lamp rings;
// darkened creatures lie still where they fell short; Hush Lamp stays strictly dark/extinguished with zero glow.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { VILLAGE, VILLAGE_LEVEL as L, VILLAGE_SPEC } from '../levels/village.js';
import { buildGateBarriers, buildNav } from '../levels/nav.js';
import type { EngineKit, LevelDef, Vec2Tuple, WorldInstance } from '../types/index.js';
import { createPuzzleSystem, type PuzzleTrialSpec } from '../v7/puzzles.js';
import { buildL1Fence } from './L1/l1-fence.js';
import { L1_THEME } from './L1/first-light.world.js';
import { buildVillageArt, type ArtBox } from './village-art.js';
import { buildVillageNature, type NatureBox } from './village-nature.js';
import { createVillageTextures } from './village-textures.js';
import { TriplanarPlugin } from '../engine/triplanar.js';
import { buildOakTreeInstances, buildPinkBushInstances, type FloraPlacement } from './flora.js';
import { cloudGeo } from './props.js';
import { buildSkyline, type SkylineHandle } from './skyline.js';
import { buildVillageOverhaul, createVillageSkinMats, brightenVillageClouds, dressMarketAwnings, dressMovingClouds, dressVillageGates, footbridgeDeckY, GATE_FLANK_RUNS, prewarmVillage, reskinVillagePropKit, villageAntiCurve, villageShadowFloor, type OHBox } from './village-overhaul.js';

export {
  HUSH_LAMP,
  SUNPOOL_SANCTUARY_CENTER,
  VILLAGE_SANCTUARY_DISTRICTS,
  evalVillageSanctuary,
  sanctuarySlotViolations,
  villageCreatures,
  creatureRuleViolations,
  type CreaturePlacement,
  type SanctuarySlot,
  type VillageSanctuaryDistrict,
  type VillageSanctuaryState,
} from '../levels/village-creatures.js';
import {
  HUSH_LAMP,
  SUNPOOL_SANCTUARY_CENTER,
  VILLAGE_SANCTUARY_DISTRICTS,
  districtIndexForLamp,
  evalVillageSanctuary,
  villageCreatures,
} from '../levels/village-creatures.js';

// Deterministic smooth 2D hash/fbm for organic meadow terrain mottling
function h2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 1442695041;
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}
function fbm(x: number, z: number): number {
  return noise2(x, z) * 0.62 + noise2(x * 2.13, z * 2.13) * 0.28 + noise2(x * 4.3, z * 4.3) * 0.10;
}
function sstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Register Sunpool animated golden spring caustic shader once
let _sunpoolShaderReady = false;
function ensureSunpoolShader(): void {
  if (_sunpoolShaderReady) return;
  _sunpoolShaderReady = true;
  Effect.ShadersStore['villageSunpoolVertexShader'] = /* glsl */ `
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
  Effect.ShadersStore['villageSunpoolFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uTime;
    uniform float uSaved;
    varying vec2 vUv;
    void main(void) {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float wob = r + 0.055 * sin(ang * 3.0 + 1.1) + 0.03 * cos(ang * 5.0 - uTime * 0.6);
      float edge = clamp(1.0 - wob, 0.0, 1.0);
      // Shimmering golden-amber caustic rings radiating gently from the spring heart
      float ringA = 0.5 + 0.5 * sin(r * 16.0 - uTime * 2.1 + sin(ang * 3.0) * 0.9);
      float ringB = 0.5 + 0.5 * sin(r * 26.0 - uTime * 3.0 - cos(ang * 4.0) * 0.8);
      float caustic = smoothstep(0.55, 0.96, ringA * 0.62 + ringB * 0.38);
      vec3 rimCol   = vec3(0.28, 0.78, 0.78); // vivid turquoise-sage spring shallows
      vec3 midCol   = vec3(0.98, 0.84, 0.40); // warm molten liquid gold
      vec3 coreCol  = vec3(1.00, 0.97, 0.78); // bright radiant sun-heart
      vec3 col = mix(rimCol, midCol, smoothstep(0.06, 0.58, edge));
      col = mix(col, coreCol, smoothstep(0.46, 0.92, edge) * 0.82 + caustic * 0.38 * edge);
      col += vec3(0.18, 0.14, 0.06) * uSaved * edge;
      float a = smoothstep(0.0, 0.14, edge) * 0.94;
      gl_FragColor = vec4(col, a);
    }
  `;
}

// Helper: bake uniform RGBA vertex colors onto a Mesh before merging
function paintMesh(m: Mesh, r: number, g: number, b: number): Mesh {
  const nv = m.getTotalVertices(), cc = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) { cc[i * 4] = r; cc[i * 4 + 1] = g; cc[i * 4 + 2] = b; cc[i * 4 + 3] = 1; }
  m.setVerticesData('color', cc);
  return m;
}

// Handcrafted low-poly woodland lantern-critter prototype parts (adorable pastel living creatures & poignantly curled darkened creatures)
function buildCritterParts(scene: Scene, dark: boolean, coat: [number, number, number], belly: [number, number, number], earTip: [number, number, number]): { body: Mesh[]; head: Mesh[] } {
  const body: Mesh[] = [], head: Mesh[] = [];
  const mkS = (rx: number, ry: number, rz: number, x: number, y: number, z: number, col: [number, number, number], list: Mesh[], seg = 6, rotX = 0, rotZ = 0) => {
    const m = MeshBuilder.CreateSphere('cr', { diameter: 2, segments: seg }, scene);
    m.scaling.set(rx, ry, rz); m.position.set(x, y, z); m.rotation.set(rotX, 0, rotZ);
    m.bakeCurrentTransformIntoVertices();
    paintMesh(m, col[0], col[1], col[2]);
    list.push(m);
  };
  const eyeCol: [number, number, number] = dark ? [0.22, 0.21, 0.25] : [0.12, 0.10, 0.14];
  const noseCol: [number, number, number] = dark ? [0.36, 0.34, 0.40] : [0.58, 0.40, 0.36];

  if (dark) {
    // Curled peacefully nose-to-tail / slumped on side where they fell short of light (gentle, still, poignant)
    mkS(0.24, 0.14, 0.30, 0, 0.12, 0, coat, body, 6, 0, 0.35);
    mkS(0.15, 0.11, 0.22, 0.10, 0.10, -0.04, belly, body, 5);
    // Fluffy curled tail tucked around flank
    mkS(0.10, 0.08, 0.18, -0.15, 0.11, -0.18, earTip, body, 5, 0.15, 0.4);
    // Tucked sleeping head resting near paws
    mkS(0.14, 0.11, 0.15, 0.12, 0.11, 0.22, coat, body, 6, 0.25, 0.5);
    mkS(0.06, 0.05, 0.08, 0.18, 0.09, 0.32, belly, body, 4);
    // Drooped folded woodland ears
    mkS(0.045, 0.11, 0.035, 0.02, 0.16, 0.19, earTip, body, 4, -0.4, 0.85);
    mkS(0.045, 0.11, 0.035, 0.20, 0.14, 0.18, earTip, body, 4, -0.3, -0.75);
  } else {
    // Cozy huddled upright woodland spirit body (seated warmly on tucked paws)
    mkS(0.21, 0.22, 0.24, 0, 0.21, 0, coat, body, 7);
    mkS(0.15, 0.16, 0.15, 0, 0.18, 0.11, belly, body, 5); // soft cream belly chest
    // Tiny tucked front paws
    mkS(0.065, 0.045, 0.085, -0.09, 0.045, 0.16, earTip, body, 4);
    mkS(0.065, 0.045, 0.085, 0.09, 0.045, 0.16, earTip, body, 4);
    // Fluffy curled tail tucked neatly behind
    mkS(0.11, 0.10, 0.16, 0.06, 0.14, -0.22, earTip, body, 5, 0.45, -0.25);

    // Expressive articulated head (origin at neck pivot (0, 0, 0) so ThinInstance heads turn smoothly to watch Foto!)
    mkS(0.15, 0.14, 0.155, 0, 0.08, 0.02, coat, head, 7);
    mkS(0.075, 0.055, 0.085, 0, 0.04, 0.14, belly, head, 5); // soft snout
    mkS(0.028, 0.022, 0.024, 0, 0.055, 0.21, noseCol, head, 4); // tiny button nose
    // Dark glossy soulful eyes
    mkS(0.026, 0.030, 0.022, -0.078, 0.095, 0.135, eyeCol, head, 4);
    mkS(0.026, 0.030, 0.022, 0.078, 0.095, 0.135, eyeCol, head, 4);
    // Long expressive meadow-fox / woodland spirit ears
    mkS(0.042, 0.145, 0.032, -0.085, 0.24, -0.01, earTip, head, 4, -0.15, 0.34);
    mkS(0.042, 0.145, 0.032, 0.085, 0.24, -0.01, earTip, head, 4, -0.15, -0.34);
  }
  return { body, head };
}

function mergeStatic(ms: Mesh[], name: string, mat: StandardMaterial, vertexColors = false): Mesh | null {
  if (ms.length === 0) return null;
  if (ms.length === 1) {
    const m = ms[0]; m.name = name; m.material = mat; m.isPickable = false; if (vertexColors) m.useVertexColors = true; m.freezeWorldMatrix();
    return m;
  }
  const merged = Mesh.MergeMeshes(ms, false, true);
  if (!merged) return null;
  for (const m of ms) if (!m.isDisposed()) m.dispose(true);
  merged.name = name; merged.material = mat; merged.isPickable = false;
  if (vertexColors) merged.useVertexColors = true;
  merged.freezeWorldMatrix();
  return merged;
}

export const VILLAGE_LEVEL_DEF: LevelDef = {
  id: L.id,
  name: L.name,
  sub: L.sub,
  goalName: L.goalName,
  intro: L.intro,
  outro: L.outro,
  origin: L.origin as Vec2Tuple,
  day: L.day,
  night: L.night,
  startF: L.startF,
  floorY: L.floorY,
  killY: L.killY,
  drainMul: VILLAGE.drainMul,
  rules: { ...VILLAGE.rules },
  // Calibrated dreamy storybook village sky & balanced sun/hemi ratio so direct sunlight never blows out stone arches
  // while shadows & Anti-Sun violet-indigo twilight read with unmistakable contrast. Level 1 keeps L1_THEME untouched.
  theme: {
    ...L1_THEME,
    skyTop: 0x2260cc,
    skyHor: 0x8cc6f8,
    skyMix: 0.90,
    skyPano: 0.38,
    skyAct: {
      binary: [0x1c5bd2, 0x82c2f6],
      figure8: [0x125478, 0x4ca0b8],
      eclipse: [0x4c3c6c, 0xd9884c],
      amt: 0.92,
      pano: 0.24,
    },
    fog: 0xb2d6f4,
    fogMix: 0.40,
    fogNear: 88,
    fogFar: 350,
    hemi: (L1_THEME.hemi ?? 1) * 0.65,
    sun: (L1_THEME.sun ?? 1) * 1.24,
  },
  swInit: () => L.switches.map(() => 0),
  terrain: {
    origin: L.terrain.origin, size: L.terrain.size, res: L.terrain.res, nX: L.terrain.nX, nZ: L.terrain.nZ,
    heights: Float32Array.from(VILLAGE.heights), surface: L.terrain.surface || 'grass', maxSlopeDeg: L.terrain.maxSlopeDeg,
    stepHeight: L.terrain.stepHeight, triangulation: L.terrain.triangulation, mesh: L.terrain.mesh, surfaces: L.terrain.surfaces,
  },
  bounds: { walkable: L.bounds.walkable as [number, number][], lips: L.bounds.lips },
  startLamp: L.startLamp,
  colBoxes: L.colBoxes,
  walls: L.walls,
  zones: [],
  movers: L.movers,
  art: L.art,
  suns: VILLAGE.suns,
  marks: L.marks,
  rooms: L.rooms,
  events: L.events,
  triggers: L.triggers,
  build(K: EngineKit, w: WorldInstance) {
    const [OX, OZ] = VILLAGE_LEVEL_DEF.origin!;
    const ter = w.terrain;
    const gAt = (lx: number, lz: number): number => (ter ? ter.groundAt(OX + lx, OZ + lz) : 0);
    const scene = K.scene;
    const mk = (n: string, c: string, e = 0.30) => {
      const m = new StandardMaterial(n, scene); const k = Color3.FromHexString(c);
      m.diffuseColor = k.scale(0.76); m.specularColor = Color3.Black(); m.emissiveColor = k.scale(e); return m;
    };
    const mWall = mk('VillageGrey_Wall', '#e8d7bc', 0.28);
    const mTowerStone = mk('VillageGrey_TowerStone', '#a49884', 0.22);
    const mThatch = mk('VillageGrey_Thatch', '#b98d63', 0.24);
    const mTrunk = mk('VillageGrey_Trunk', '#4e3929', 0.16);
    const mTerraceCap = mk('VillageGrey_TerraceCap', '#3d5436', 0.20);
    const mTerrace = mk('VillageGrey_Terrace', '#6e5842', 0.14);
    const mPost = mk('HushLampPost', '#5c5860', 0.08);

    // ---------- 1. Lush Multi-Zone Storybook Terrain + Rolling Far Valley Skirt + 3-Ring Horizon Skyline ----------
    {
      const t = L.terrain, hs = VILLAGE.heights, pos: number[] = [], idx: number[] = [], col: number[] = [];
      for (let j = 0; j < t.nZ; j++) for (let i = 0; i < t.nX; i++) {
        const lx = t.origin[0] + i * t.res, lz = t.origin[1] + j * t.res;
        const y = hs[j * t.nX + i];
        pos.push(OX + lx, y, OZ + lz);
        // Smooth organic biome vertex tinting (zero abrupt color jump at z=66!)
        const nA = fbm(lx * 0.075, lz * 0.075);
        const nB = fbm(lx * 0.19 + 11, lz * 0.19 - 7);
        const villageK = sstep(48, 86, lz);
        const forestK = sstep(304, 336, lz);
        // Entry Meadow pastel emerald -> Sunlit Village sage-olive -> Great Tree lush forest moss
        let r = 0.44 + 0.11 * villageK - 0.12 * forestK + (nA - 0.5) * 0.12 + (nB - 0.5) * 0.06;
        let g = 0.64 - 0.04 * villageK - 0.06 * forestK + (nA - 0.5) * 0.10 + (nB - 0.5) * 0.05;
        let b = 0.34 + 0.06 * villageK - 0.08 * forestK + (nA - 0.5) * 0.06;
        // Soft moist mossy banks along the meadow brook (z = 34..40)
        const brookK = Math.max(0, 1 - Math.abs(lz - 37) / 3.4) * sstep(16, 10, Math.abs(lx));
        r = r * (1 - brookK * 0.25) + 0.28 * brookK * 0.25;
        g = g * (1 - brookK * 0.18) + 0.48 * brookK * 0.18;
        b = b * (1 - brookK * 0.15) + 0.32 * brookK * 0.15;
        // Soft warm worn-earth footpath feathering bordering the central lane (|lx| < 3.6)
        const laneK = (1 - sstep(1.2, 4.2, Math.abs(lx))) * sstep(8, 22, lz) * (1 - sstep(322, 338, lz)) * (1 - brookK);
        r = r * (1 - laneK * 0.32) + 0.64 * laneK * 0.32;
        g = g * (1 - laneK * 0.32) + 0.60 * laneK * 0.32;
        b = b * (1 - laneK * 0.32) + 0.43 * laneK * 0.32;
        // Subtle sunlit moss glow around Sunpool oasis (16, 332.5)
        const spD = Math.hypot(lx - 16, lz - 332.5);
        const spK = Math.max(0, 1 - spD / 6.5);
        r += spK * 0.08; g += spK * 0.07; b -= spK * 0.02;
        col.push(Math.max(0.18, Math.min(0.86, r)), Math.max(0.24, Math.min(0.88, g)), Math.max(0.16, Math.min(0.76, b)), 1);
      }
      for (let j = 0; j < t.nZ - 1; j++) for (let i = 0; i < t.nX - 1; i++) { const a = j * t.nX + i; idx.push(a, a + 1, a + t.nX, a + 1, a + t.nX + 1, a + t.nX); }
      const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
      for (let k = 0; k < nrm.length; k += 3) { const nx = nrm[k] * 0.16, ny = nrm[k + 1], nz = nrm[k + 2] * 0.16, l = Math.hypot(nx, ny, nz) || 1; nrm[k] = nx / l; nrm[k + 1] = ny / l; nrm[k + 2] = nz / l; }
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col;
      const gm = new Mesh('VillageGround', scene); vd.applyToMesh(gm); gm.receiveShadows = true; gm.isPickable = false;
      const mg = new StandardMaterial('VillageGround_mat', scene);
      mg.specularColor = Color3.Black(); mg.diffuseColor = new Color3(0.76, 0.79, 0.74); mg.emissiveColor = new Color3(0.068, 0.088, 0.052); mg.backFaceCulling = false;
      gm.material = mg;

      // Seamless Far Rolling Valley Skirt stitched to terrain perimeter (eliminates empty void edges!)
      {
        const ringPts: [number, number, number][] = [];
        const xMin = t.origin[0], xMax = t.origin[0] + (t.nX - 1) * t.res;
        const zMin = t.origin[1], zMax = t.origin[1] + (t.nZ - 1) * t.res;
        const stepX = 4, stepZ = 6;
        for (let i = 0; i < t.nX - 1; i += stepX) ringPts.push([xMin + i * t.res, hs[i], zMin]);
        for (let j = 0; j < t.nZ - 1; j += stepZ) ringPts.push([xMax, hs[j * t.nX + (t.nX - 1)], zMin + j * t.res]);
        for (let i = t.nX - 1; i > 0; i -= stepX) ringPts.push([xMin + i * t.res, hs[(t.nZ - 1) * t.nX + i], zMax]);
        for (let j = t.nZ - 1; j > 0; j -= stepZ) ringPts.push([xMin, hs[j * t.nX], zMin + j * t.res]);
        const cx = (xMin + xMax) * 0.5, cz = (zMin + zMax) * 0.5;
        const sp: number[] = [], sc: number[] = [], si: number[] = [];
        const bands = 4, N = ringPts.length;
        for (let b = 0; b <= bands; b++) {
          const u = b / bands;
          const outDist = u === 0 ? 0 : Math.pow(u, 1.35) * 195;
          for (let i = 0; i < N; i++) {
            const [bx, by, bz] = ringPts[i];
            const dx = bx - cx, dz = bz - cz, dl = Math.hypot(dx, dz) || 1;
            const wx = bx + (dx / dl) * outDist, wz = bz + (dz / dl) * outDist;
            // Rolling misty hillside outward from the valley rim (keeps north vista clear of Sky Temple, seals west/east edges cleanly!)
            const sideBoost = Math.abs(bx) > 30 ? 2.4 * u : 0;
            const hill = u === 0 ? 0.04 : (Math.sin(wx * 0.025 + 0.7) * 5.2 + Math.cos(wz * 0.018 - 0.4) * 4.8 + 8.0) * u * (wz > 345 ? 0.42 : 1.0) + sideBoost;
            sp.push(OX + wx, by + hill, OZ + wz);
            // Smooth pastel meadow-green -> misty blue-sage horizon fade
            const cr = 0.46 * (1 - u) + 0.56 * u;
            const cg = 0.64 * (1 - u) + 0.68 * u;
            const cb = 0.36 * (1 - u) + 0.66 * u;
            sc.push(cr, cg, cb, 1);
          }
        }
        for (let b = 0; b < bands; b++) for (let i = 0; i < N; i++) {
          const i1 = (i + 1) % N, a0 = b * N + i, a1 = b * N + i1, b0 = (b + 1) * N + i, b1 = (b + 1) * N + i1;
          si.push(a0, a1, b0, a1, b1, b0);
        }
        const sn: number[] = []; VertexData.ComputeNormals(sp, si, sn);
        for (let k = 0; k < sn.length; k += 3) { sn[k] *= 0.15; sn[k + 1] = Math.abs(sn[k + 1]) + 0.85; sn[k + 2] *= 0.15; const l = Math.hypot(sn[k], sn[k + 1], sn[k + 2]) || 1; sn[k] /= l; sn[k + 1] /= l; sn[k + 2] /= l; }
        const svd = new VertexData(); svd.positions = sp; svd.indices = si; svd.normals = sn; svd.colors = sc;
        const skirt = new Mesh('VillageTerrainSkirt', scene); svd.applyToMesh(skirt);
        const smat = new StandardMaterial('VillageTerrainSkirt_mat', scene);
        smat.diffuseColor = new Color3(0.84, 0.86, 0.82); smat.emissiveColor = new Color3(0.14, 0.18, 0.14); smat.specularColor = Color3.Black(); smat.backFaceCulling = false;
        skirt.useVertexColors = true; skirt.material = smat; skirt.isPickable = false; skirt.receiveShadows = false; skirt.freezeWorldMatrix();
      }

      // Pastel storybook mountain & treeline horizon rings encircling the village valley (1 draw call!)
      const skyline: SkylineHandle = buildSkyline(scene, {
        biome: {
          fogColor: 0xb2d6f4,
          rings: [
            { radius: 310, segments: 96, baseY: -16, minH: 14, maxH: 34, freqA: 4, freqB: 11, treeBumps: 2.6, villageCount: 2, botColor: 0x729886, topColor: 0x628a7c, fogBlend: 0.40 },
            { radius: 425, segments: 84, baseY: -20, minH: 26, maxH: 52, freqA: 3, freqB: 8, treeBumps: 1.1, villageCount: 0, botColor: 0x8aa8b6, topColor: 0x7c9cb0, fogBlend: 0.64 },
            { radius: 540, segments: 72, baseY: -24, minH: 38, maxH: 74, freqA: 2, freqB: 5, treeBumps: 0.0, villageCount: 0, botColor: 0xaec6d8, topColor: 0xa2bcd4, fogBlend: 0.82 },
          ],
        },
        center: [OX, OZ + 175],
        seed: 29,
        fogColor: 0xb2d6f4,
      });
      (w as any)._villageSkyline = skyline;
    }

    const vbox = (name: string, x: number, y: number, z: number, w0: number, h: number, d: number, m: StandardMaterial, yaw = 0, o?: { surface?: string; occlude?: boolean }) => {
      K.colBox(x, y, z, w0, h, d, yaw, { occlude: !!o?.occlude, surface: o?.surface });
      const b = MeshBuilder.CreateBox(name, { width: w0, height: h, depth: d }, scene);
      b.position.set(x, y + h / 2, z); b.rotation.y = yaw; b.material = m; b.receiveShadows = true; b.isPickable = false;
      K.addShadowCaster?.(b, false);
      return b;
    };

    for (const ld of L.lamps) K.lamp(OX + ld.x, gAt(ld.x, ld.z) + (ld.up ?? 0), OZ + ld.z, ld.kind, ld.name);

    // ---------- 2. Enchanting Sunpool of the Great Tree (animated golden caustic spring, 0 extra lights!) ----------
    ensureSunpoolShader();
    w.restPoints = (L.restPoints ?? []).map((rp) => {
      const y = gAt(rp.x, rp.z) + (rp.up ?? 0);
      const disc = MeshBuilder.CreateDisc('Sunpool_' + rp.name, { radius: rp.r, tessellation: 40 }, scene);
      disc.rotation.x = Math.PI / 2; disc.position.set(OX + rp.x, y + 0.04, OZ + rp.z); disc.isPickable = false;
      disc.isVisible = false;

      // Soft warm golden light glow across the 4.5 m safe-light ring
      {
        const NR = 10, NA = 48, RG = 4.6, pos: number[] = [], col: number[] = [], idx: number[] = [];
        pos.push(OX + rp.x, gAt(rp.x, rp.z) + 0.045, OZ + rp.z); col.push(1.0, 0.84, 0.44, 0.42);
        for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
          const rr = (RG * i) / NR, a = (j / NA) * Math.PI * 2, lx = rp.x + rr * Math.cos(a), lz = rp.z + rr * Math.sin(a);
          pos.push(OX + lx, gAt(lx, lz) + 0.045, OZ + lz);
          const f = 1 - i / NR; col.push(1.0, 0.80, 0.42, 0.36 * f * f);
        }
        for (let j = 0; j < NA; j++) idx.push(0, 1 + j, 1 + ((j + 1) % NA));
        for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
          const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
          idx.push(a0, b0, a1, a1, b0, b1);
        }
        const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
        const gm = new Mesh('SunpoolGlow_' + rp.name, scene); vd.applyToMesh(gm);
        const gmat = new StandardMaterial('SunpoolGlow_mat_' + rp.name, scene);
        gmat.disableLighting = true; gmat.emissiveColor = new Color3(1, 1, 1); gm.useVertexColors = true; gmat.alphaMode = 1;
        gmat.backFaceCulling = false; gmat.disableDepthWrite = true;
        gm.material = gmat; gm.hasVertexAlpha = true; gm.isPickable = false; gm.receiveShadows = false;
      }

      const drapedDisc = (name: string, radius: number, lift: number, NR = 6, NA = 40): Mesh => {
        const dp: number[] = [], di: number[] = [];
        dp.push(OX + rp.x, gAt(rp.x, rp.z) + lift, OZ + rp.z);
        for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
          const rr = (radius * i) / NR, an = (j / NA) * Math.PI * 2, lx = rp.x + rr * Math.cos(an), lz = rp.z + rr * Math.sin(an);
          dp.push(OX + lx, gAt(lx, lz) + lift, OZ + lz);
        }
        for (let j = 0; j < NA; j++) di.push(0, 1 + j, 1 + ((j + 1) % NA));
        for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
          const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
          di.push(a0, b0, a1, a1, b0, b1);
        }
        const dv = new VertexData(); dv.positions = dp; dv.indices = di; const nn: number[] = []; VertexData.ComputeNormals(dp, di, nn); dv.normals = nn;
        const dm2 = new Mesh(name, scene); dv.applyToMesh(dm2); dm2.isPickable = false; return dm2;
      };
      const ringPath = (rad: number, lift: number): Vector3[] => { const pts: Vector3[] = []; for (let j = 0; j <= 48; j++) { const an = (j / 48) * Math.PI * 2, lx = rp.x + rad * Math.cos(an), lz = rp.z + rad * Math.sin(an); pts.push(new Vector3(OX + lx, gAt(lx, lz) + lift, OZ + lz)); } return pts; };
      const refl = drapedDisc('SunpoolRefl_' + rp.name, rp.r * 0.38, 0.065);
      const rm = new StandardMaterial('SunpoolRefl_mat_' + rp.name, scene);
      rm.disableLighting = true; rm.emissiveColor = new Color3(1.0, 0.96, 0.80); rm.alpha = 0; rm.backFaceCulling = false; refl.material = rm;
      const ripple = MeshBuilder.CreateTube('SunpoolRipple_' + rp.name, { path: ringPath(1, 0.065), radius: 0.038, tessellation: 6, updatable: true }, scene);
      ripple.isPickable = false; ripple.setEnabled(false);
      const setRipple = (rad: number) => { MeshBuilder.CreateTube('SunpoolRipple_' + rp.name, { path: ringPath(rad, 0.065), radius: 0.038, instance: ripple }); };
      const pm = new StandardMaterial('SunpoolRipple_mat_' + rp.name, scene);
      pm.disableLighting = true; pm.emissiveColor = new Color3(1.0, 0.96, 0.84); pm.alpha = 0; ripple.material = pm;
      const km = new StandardMaterial('SunpoolRim_mat_' + rp.name, scene);
      km.disableLighting = true; km.emissiveColor = new Color3(1.0, 0.96, 0.84); km.alpha = 0;

      // Rich animated golden-caustic terrain-draped spring water (PR = 2.72 m, lifted cleanly above slope chords!)
      const NR = 16, NA = 56, pos: number[] = [], uv: number[] = [], idx: number[] = [], PR = 2.72;
      pos.push(OX + rp.x, gAt(rp.x, rp.z) + 0.145, OZ + rp.z); uv.push(0.5, 0.5);
      for (let i = 1; i <= NR; i++) for (let j = 0; j < NA; j++) {
        const t = i / NR, an = (j / NA) * Math.PI * 2;
        const wob = 1 + 0.055 * Math.sin(an * 3 + 1.3) + 0.03 * Math.sin(an * 7);
        const rr = PR * t * wob, lx = rp.x + rr * Math.cos(an), lz = rp.z + rr * Math.sin(an);
        pos.push(OX + lx, gAt(lx, lz) + 0.145 - 0.055 * t * t, OZ + lz);
        uv.push(0.5 + 0.5 * t * Math.cos(an), 0.5 + 0.5 * t * Math.sin(an));
      }
      for (let j = 0; j < NA; j++) idx.push(0, 1 + j, 1 + ((j + 1) % NA));
      for (let i = 1; i < NR; i++) for (let j = 0; j < NA; j++) {
        const a0 = 1 + (i - 1) * NA + j, a1 = 1 + (i - 1) * NA + ((j + 1) % NA), b0 = 1 + i * NA + j, b1 = 1 + i * NA + ((j + 1) % NA);
        idx.push(a0, b0, a1, a1, b0, b1);
      }
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.uvs = uv;
      const pool = new Mesh('SunpoolWater_' + rp.name, scene); vd.applyToMesh(pool);
      const spMat = new ShaderMaterial('SunpoolWater_mat_' + rp.name, scene, { vertex: 'villageSunpool', fragment: 'villageSunpool' }, {
        attributes: ['position', 'uv'],
        uniforms: ['worldViewProjection', 'uTime', 'uSaved'],
        needAlphaBlending: true,
      });
      spMat.backFaceCulling = false; spMat.disableDepthWrite = true; spMat.zOffset = -1;
      spMat.setFloat('uTime', 0); spMat.setFloat('uSaved', 0);
      pool.material = spMat; pool.isPickable = false; pool.receiveShadows = false;

      return { name: rp.name, pos: disc.position.clone(), r: rp.r, respawn: rp.respawn ?? ([0, 0] as Vec2Tuple), rest: true, refl, reflMat: rm, ripple, setRipple, rippleMat: pm, rimMat: km, poolMat: spMat, saved: false };
    });

    // ---------- 3. Sculpted Classical Floating Temple of Light Vista (canon pale ivory-white, NEVER violet, 0 lights!) ----------
    if ((L as any).skyTemple) {
      const st = (L as any).skyTemple;
      const grp = new TransformNode('SkyTemple', scene);
      const ivoryMat = new StandardMaterial('SkyTemple_mat', scene);
      ivoryMat.disableLighting = true; ivoryMat.fogEnabled = false;
      ivoryMat.emissiveColor = new Color3(st.color[0] * 0.96, st.color[1] * 0.95, st.color[2] * 0.94);
      ivoryMat.alpha = Math.min(0.92, st.alpha ?? 0.88);
      const goldMat = new StandardMaterial('SkyTemple_goldMat', scene);
      goldMat.disableLighting = true; goldMat.fogEnabled = false;
      goldMat.emissiveColor = new Color3(1.0, 0.92, 0.72);
      goldMat.alpha = 0.94;
      const mistMat = new StandardMaterial('SkyTemple_mistMat', scene);
      mistMat.disableLighting = true; mistMat.fogEnabled = false;
      mistMat.emissiveColor = new Color3(0.97, 0.97, 0.99);
      mistMat.alpha = 0.62;

      const sz = st.size * 0.88; // tasteful distant celestial scale
      const ivory: Mesh[] = [], gold: Mesh[] = [], mist: Mesh[] = [];
      const addP = (m: Mesh, list: Mesh[], shade: number) => {
        m.bakeCurrentTransformIntoVertices();
        paintMesh(m, shade, shade * 0.99, shade * 0.97);
        list.push(m);
      };
      // Tapered sculpted floating alabaster rock island keel + tiered terrace decks
      const keel = MeshBuilder.CreateCylinder('st_keel', { diameterTop: sz * 0.96, diameterBottom: sz * 0.08, height: sz * 0.42, tessellation: 12 }, scene);
      keel.position.y = -sz * 0.24; addP(keel, ivory, 0.82);
      const deck1 = MeshBuilder.CreateCylinder('st_d1', { diameterTop: sz * 1.06, diameterBottom: sz * 0.92, height: sz * 0.10, tessellation: 16 }, scene);
      deck1.position.y = 0; addP(deck1, ivory, 0.96);
      const deck2 = MeshBuilder.CreateCylinder('st_d2', { diameterTop: sz * 0.78, diameterBottom: sz * 0.84, height: sz * 0.08, tessellation: 16 }, scene);
      deck2.position.y = sz * 0.09; addP(deck2, ivory, 1.0);
      // Classical circular colonnade (12 slender fluted alabaster pillars + outer entablature ring)
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const col = MeshBuilder.CreateCylinder('st_c' + i, { diameterTop: sz * 0.042, diameterBottom: sz * 0.052, height: sz * 0.34, tessellation: 6 }, scene);
        col.position.set(Math.cos(a) * sz * 0.32, sz * 0.30, Math.sin(a) * sz * 0.32); addP(col, ivory, 0.98);
      }
      const ent = MeshBuilder.CreateTorus('st_ent', { diameter: sz * 0.65, thickness: sz * 0.065, tessellation: 20 }, scene);
      ent.position.y = sz * 0.48; addP(ent, ivory, 1.0);
      // Inner luminous golden-ivory sanctuary drum
      const drum = MeshBuilder.CreateCylinder('st_drum', { diameter: sz * 0.44, height: sz * 0.34, tessellation: 14 }, scene);
      drum.position.y = sz * 0.30; addP(drum, gold, 0.96);
      // Layered classical rotunda dome + slender celestial finial spire
      const dome = MeshBuilder.CreateSphere('st_dome', { diameter: sz * 0.56, segments: 12 }, scene);
      dome.scaling.set(1, 0.76, 1); dome.position.y = sz * 0.52; addP(dome, ivory, 1.0);
      const lantern = MeshBuilder.CreateCylinder('st_lan', { diameterTop: sz * 0.12, diameterBottom: sz * 0.16, height: sz * 0.16, tessellation: 10 }, scene);
      lantern.position.y = sz * 0.78; addP(lantern, gold, 1.0);
      const finial = MeshBuilder.CreateCylinder('st_fin', { diameterTop: 0, diameterBottom: sz * 0.10, height: sz * 0.36, tessellation: 8 }, scene);
      finial.position.y = sz * 1.02; addP(finial, ivory, 1.0);
      // Soft floating cloud-mist puffs cradling the underside of the island
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const cp = MeshBuilder.CreateSphere('st_cl' + i, { diameter: sz * (0.28 + (i % 3) * 0.06), segments: 8 }, scene);
        cp.scaling.set(1.3, 0.42, 1.1); cp.position.set(Math.cos(a) * sz * 0.46, -sz * 0.14 - (i % 2) * sz * 0.04, Math.sin(a) * sz * 0.46);
        addP(cp, mist, 1.0);
      }
      for (const [parts, mat, nm] of [[ivory, ivoryMat, 'SkyTemple_Ivory'], [gold, goldMat, 'SkyTemple_Sanctum'], [mist, mistMat, 'SkyTemple_Mist']] as [Mesh[], StandardMaterial, string][]) {
        const m = mergeStatic(parts, nm, mat, true);
        if (m) { m.parent = grp; m.receiveShadows = false; m.applyFog = false; }
      }
      grp.position.set(OX + st.x, st.y + 38, OZ + st.z);
      grp.rotation.y = Math.atan2(-st.x, -st.z);
    }

    w.goal = { x: OX + L.goal.x, y: gAt(L.goal.x, L.goal.z) + (L.goal.up ?? 0), z: OZ + L.goal.z, r: L.goal.r };
    for (const b of L.colBoxes) { if (b.gap || b.water) continue; K.colBox(OX + b.x, gAt(b.x, b.z) + (b.y || 0), OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: b.occlude, surface: b.surface }); }

    // ---------- 4. Buildings & Symmetrical Gabled Glass Conservatory ----------
    const mGlass = new StandardMaterial('VillageGlass_mat', scene);
    mGlass.diffuseColor = new Color3(0.76, 0.94, 0.90); mGlass.emissiveColor = new Color3(0.18, 0.28, 0.26); mGlass.specularColor = new Color3(0.9, 0.96, 0.95); mGlass.alpha = 0.28; mGlass.backFaceCulling = false;
    for (const b of L.groundBoxes) {
      const y = gAt(b.x, b.z);
      if (b.surface === 'glass') {
        K.colBox(OX + b.x, y, OZ + b.z, b.w, b.h, b.d, b.yaw, { occlude: false, surface: 'glass' });
        const gb = MeshBuilder.CreateBox('VillageGlass_' + b.id, { width: b.w, height: b.h, depth: b.d }, scene);
        gb.position.set(OX + b.x, y + b.h / 2, OZ + b.z); gb.material = mGlass; gb.isPickable = false;
        // Symmetrical pitched glass conservatory roof panes (replaces broken sideways cylinder!)
        const hw = b.w * 0.5, rise = b.w * 0.28, th = Math.atan2(rise, hw), paneW = Math.hypot(hw, rise);
        const roofParts: Mesh[] = [];
        for (const s of [-1, 1]) {
          const pane = MeshBuilder.CreateBox('vg_pane', { width: paneW, height: 0.06, depth: b.d }, scene);
          pane.position.set(OX + b.x + s * hw * 0.5, y + b.h + rise * 0.5, OZ + b.z);
          pane.rotation.z = -s * th;
          roofParts.push(pane);
        }
        // Symmetrical triangular glass gable end-walls at +z and -z
        for (const ez of [-1, 1]) {
          const pos = [-hw, 0, 0, hw, 0, 0, 0, rise, 0];
          const idx = ez > 0 ? [0, 1, 2] : [0, 2, 1];
          const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
          const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = [0, 0, 1, 0, 0.5, 1];
          const gm2 = new Mesh('vg_gab', scene); vd.applyToMesh(gm2);
          gm2.position.set(OX + b.x, y + b.h, OZ + b.z + ez * b.d * 0.5);
          roofParts.push(gm2);
        }
        mergeStatic(roofParts, 'VillageGlassRoof_' + b.id, mGlass);
        continue;
      }
      const boxMat = /Trunk/.test(b.id) ? mTrunk
        : /^rootTerrace/.test(b.id) ? mTerrace
        : b.id === 'bellTower' ? mTowerStone
        : mWall;
      vbox('VillageBox_' + b.id, OX + b.x, y, OZ + b.z, b.w, b.h, b.d, boxMat, b.yaw, { surface: b.surface, occlude: b.occlude !== false });
      if (!/Trunk|bellTower|rowHouses|orchardWall|^rootTerrace|^(mill|cottageA|cottageB|stallW|stallE)$/.test(b.id)) {
        const roof = MeshBuilder.CreateCylinder('VillageRoof_' + b.id, { diameterTop: 0, diameterBottom: Math.max(b.w, b.d) * 1.25, height: 2.2, tessellation: 4 }, scene);
        roof.position.set(OX + b.x, y + b.h + 1.1, OZ + b.z); roof.rotation.y = Math.PI / 4; roof.material = /^rootTerrace/.test(b.id) ? mTerraceCap : mThatch;
        K.addShadowCaster?.(roof, false);
      }
    }

    // ---------- 5. Lush Sunlit-Topped Great Tree Canopy (NEVER coal-black!) ----------
    {
      const gtb = (L.groundBoxes ?? []).find((b: any) => b.id === 'greatTreeTrunk') as any, gcx = gtb ? gtb.x : 0, gcz = gtb ? gtb.z : 343;
      const cy = gAt(gcx, gcz) + (gtb ? gtb.h : 9) + 13, puffs: Mesh[] = []; let cs = 7;
      const crownB = (L.groundBoxes ?? []).find((b: any) => b.id === 'rootTerrace8') as any, st = (L as any).skyTemple;
      const eye = crownB ? new Vector3(crownB.x, gAt(crownB.x, crownB.z) + crownB.h + 1.2, crownB.z) : null;
      const sDir = eye && st ? new Vector3(st.x - eye.x, st.y + 38 - eye.y, st.z - eye.z).normalize() : null;
      const blocks = (x: number, y: number, z: number, r: number) => {
        if (crownB && Math.hypot(x - crownB.x, z - crownB.z) < 4.2 + r) return true;
        if (eye && sDir) { const vx = x - eye.x, vy = y - eye.y, vz = z - eye.z, al = vx * sDir.x + vy * sDir.y + vz * sDir.z; if (al > 0) { const px = vx - sDir.x * al, py = vy - sDir.y * al, pz = vz - sDir.z * al; if (Math.hypot(px, py, pz) < r + 2 + al * 0.35) return true; } }
        return false;
      };
      const cr = () => { cs = (cs * 1664525 + 1013904223) >>> 0; return cs / 4294967296; };
      for (let i = 0; i < 104; i++) {
        const sk = i >= 64, a = i * 2.399 + cr() * 0.4, u = sk ? 0.75 + 0.25 * cr() : 0.2 + 0.8 * Math.sqrt(cr()), rx = (sk ? 20 : 16) * u, h = sk ? -5 - cr() * 2 : (cr() - 0.3) * 9 * (1.1 - u * 0.5), rr = sk ? 2.4 + cr() * 1.2 : 3.0 + cr() * 3.4;
        if (sk && rx < 15) continue;
        const px0 = gcx + Math.cos(a) * rx, pz0 = gcz + Math.sin(a) * rx;
        if (blocks(px0, cy + h, pz0, rr)) continue;
        const p = MeshBuilder.CreateIcoSphere('GTPuff' + i, { radius: rr, subdivisions: 3, flat: false, updatable: true }, scene);
        const pv = p.getVerticesData('position')!, ph = cr() * 9;
        for (let j = 0; j < pv.length; j += 3) { const f = 1 + 0.12 * Math.sin(pv[j] / rr * 3 + ph) * Math.sin(pv[j + 1] / rr * 2.6 + ph) * Math.sin(pv[j + 2] / rr * 3.2 + ph); pv[j] *= f; pv[j + 1] *= f; pv[j + 2] *= f; }
        const pn: number[] = []; for (let j = 0; j < pv.length; j += 3) { const l = Math.hypot(pv[j], pv[j + 1], pv[j + 2]) || 1; pn.push(pv[j] / l, pv[j + 1] / l, pv[j + 2] / l); }
        p.setVerticesData('position', pv); p.setVerticesData('normal', pn);
        // Lifted painterly emerald -> golden-chartreuse foliage tones with translucent backlit glow (NEVER black underside!)
        const pc: number[] = [], up = Math.min(1, Math.max(0, (h + 6) / 12));
        for (let j = 0; j < pv.length; j += 3) {
          const ny = pn[j + 1], tt = Math.min(1, Math.max(0, 0.56 + 0.38 * ny + 0.28 * (up - 0.5))), jit = 0.94 + 0.12 * cr();
          pc.push((0.36 + 0.36 * tt * tt) * jit, (0.56 + 0.28 * tt) * jit, (0.32 + 0.08 * tt) * jit, 1);
        }
        p.setVerticesData('color', pc);
        p.position.set(OX + px0, cy + h, OZ + pz0); p.scaling.y = 0.7; p.rotation.y = cr() * 6.28;
        puffs.push(p);
      }
      const canopy = Mesh.MergeMeshes(puffs, true, true);
      if (canopy) {
        canopy.name = 'GreatTree_Canopy';
        const cm = new StandardMaterial('GreatTree_CanopyMat', scene);
        cm.diffuseColor = new Color3(0.88, 0.92, 0.84); cm.specularColor = Color3.Black(); cm.emissiveColor = new Color3(0.24, 0.36, 0.21);
        canopy.material = cm; canopy.useVertexColors = true; canopy.isPickable = false; canopy.receiveShadows = false; canopy.freezeWorldMatrix();
      }
    }

    const trees: [number, number][] = [[18, 60], [22, 84], [-24, 140], [24, 160], [-22, 180], [-14, 268], [16, 270]];
    const oakList: FloraPlacement[] = [];
    for (const [x, z] of trees) {
      const y = gAt(x, z);
      vbox('VillageTrunk_' + x + '_' + z, OX + x, y, OZ + z, 0.8, 3, 0.8, mTrunk);
      oakList.push({ x: OX + x, y: y - 0.25, z: OZ + z, yaw: (x * 7 + z) % 6.28, s: 1.0 });
    }

    // ---------- 6. Handcrafted Windmill Lattice Sails (merged under MillSailHub, saves 3 draw calls!) ----------
    const mY = gAt(-20, 92);
    const hub = new TransformNode('MillSailHub', scene);
    hub.position.set(OX - 20, mY + 7.2, OZ + 92 - 3.3);
    const mSailWood = mk('MillSailWood', '#7a583c', 0.20);
    const mSailCloth = mk('MillSail', '#f0e5ce', 0.30);
    const sailWoods: Mesh[] = [], sailCloths: Mesh[] = [];
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const placeS = (m: Mesh, lx: number, ly: number, lz: number, list: Mesh[]) => {
        m.rotation.z = ang;
        m.position.set(lx * ca - ly * sa, lx * sa + ly * ca, lz);
        m.bakeCurrentTransformIntoVertices();
        list.push(m);
      };
      // Main wooden sail stock spar
      placeS(MeshBuilder.CreateBox('ms_sp', { width: 0.18, height: 6.5, depth: 0.16 }, scene), 0, 3.35, 0, sailWoods);
      // Outer lattice rail & 7 cross rungs
      placeS(MeshBuilder.CreateBox('ms_r1', { width: 0.08, height: 5.1, depth: 0.08 }, scene), 0.92, 3.85, 0, sailWoods);
      placeS(MeshBuilder.CreateBox('ms_r2', { width: 0.07, height: 5.1, depth: 0.08 }, scene), -0.24, 3.85, 0, sailWoods);
      for (let r = 0; r < 7; r++) {
        placeS(MeshBuilder.CreateBox('ms_cr', { width: 1.22, height: 0.07, depth: 0.09 }, scene), 0.34, 1.45 + r * 0.80, 0, sailWoods);
      }
      // Stitched cream-linen sailcloth stretched across the wooden lattice
      placeS(MeshBuilder.CreateBox('ms_cl', { width: 0.98, height: 4.85, depth: 0.04 }, scene), 0.42, 3.85, -0.05, sailCloths);
    }
    const msW = Mesh.MergeMeshes(sailWoods, true, true);
    if (msW) { msW.name = 'MillSailFrame'; msW.material = mSailWood; msW.parent = hub; msW.isPickable = false; }
    const msC = Mesh.MergeMeshes(sailCloths, true, true);
    if (msC) { msC.name = 'MillSailCanvas'; msC.material = mSailCloth; msC.parent = hub; msC.isPickable = false; }
    scene.onBeforeRenderObservable.add(() => { hub.rotation.z -= 0.9 * (scene.getEngine().getDeltaTime() / 1000); });

    // ---------- 7. Billowing Storybook Laundry Line (catenary rope + soft pastel draped cloth sheets!) ----------
    const laundryPost: Mesh[] = [], laundrySheet: Mesh[] = [];
    const sheetColors: [number, number, number][] = [
      [0.95, 0.91, 0.83], [0.89, 0.72, 0.74], [0.76, 0.84, 0.74],
      [0.94, 0.86, 0.68], [0.95, 0.91, 0.83], [0.76, 0.81, 0.88],
    ];
    let shIdx = 0;
    const mRopeLine = mk('LaundryPostMat', '#6c533c', 0.16);
    for (const sx of [-3.4, 3.4]) {
      const yA = gAt(sx, 76), yB = gAt(sx, 82);
      for (const pz of [76, 82]) {
        const py = gAt(sx, pz);
        const lp = MeshBuilder.CreateCylinder('LaundryPost', { diameterBottom: 0.16, diameterTop: 0.12, height: 2.85, tessellation: 7 }, scene);
        lp.position.set(OX + sx, py + 1.38, OZ + pz); lp.bakeCurrentTransformIntoVertices(); laundryPost.push(lp);
      }
      // Sagging catenary clothesline segments
      const ropeSegs = 8;
      for (let k = 0; k < ropeSegs; k++) {
        const t0 = k / ropeSegs, t1 = (k + 1) / ropeSegs;
        const z0 = 76 + 6 * t0, z1 = 76 + 6 * t1;
        const ry0 = yA * (1 - t0) + yB * t0 + 2.66 - 0.24 * Math.sin(t0 * Math.PI);
        const ry1 = yA * (1 - t1) + yB * t1 + 2.66 - 0.24 * Math.sin(t1 * Math.PI);
        const len = Math.hypot(z1 - z0, ry1 - ry0);
        const seg = MeshBuilder.CreateBox('LaundryRope', { width: 0.035, height: 0.035, depth: len + 0.02 }, scene);
        seg.position.set(OX + sx, (ry0 + ry1) * 0.5, OZ + (z0 + z1) * 0.5);
        seg.rotation.x = -Math.atan2(ry1 - ry0, z1 - z0);
        seg.bakeCurrentTransformIntoVertices(); laundryPost.push(seg);
      }
      // 3 gently curved billowing storybook cloth sheets per line
      for (const sz of [77.15, 79.0, 80.85]) {
        const u = (sz - 76) / 6;
        const topY = yA * (1 - u) + yB * u + 2.66 - 0.24 * Math.sin(u * Math.PI);
        const col = sheetColors[shIdx++ % sheetColors.length];
        const hSheet = 1.02 + (shIdx % 2) * 0.14, dSheet = 1.18;
        const ny = 5, nz = 4, pos: number[] = [], idx: number[] = [], cc: number[] = [];
        const breezeSign = sx < 0 ? 1 : -1;
        for (let iy = 0; iy <= ny; iy++) {
          const fy = iy / ny; // 0 top, 1 bottom hem
          for (let iz = 0; iz <= nz; iz++) {
            const fz = iz / nz;
            const billow = breezeSign * (0.16 * Math.sin(fy * Math.PI * 0.85) * (0.65 + 0.35 * Math.sin(fz * Math.PI)) + 0.05 * Math.sin(fz * 6.28) * fy);
            const px = OX + sx + billow;
            const py = topY - fy * hSheet;
            const pz = OZ + sz + (fz - 0.5) * dSheet;
            pos.push(px, py, pz);
            const shade = 0.86 + 0.14 * (1 - fy) + 0.04 * Math.sin(fz * Math.PI);
            cc.push(col[0] * shade, col[1] * shade, col[2] * shade, 1);
          }
        }
        for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) {
          const a = iy * (nz + 1) + iz, b0 = a + 1, c0 = a + (nz + 1), d0 = c0 + 1;
          idx.push(a, c0, b0, b0, c0, d0);
        }
        const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
        const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = cc;
        const sh = new Mesh('LaundrySheet', scene); vd.applyToMesh(sh);
        laundrySheet.push(sh);
        // Tiny wooden clothespins at top corners
        for (const dz of [-0.46, 0.46]) {
          const pin = MeshBuilder.CreateBox('LaundryPin', { width: 0.05, height: 0.12, depth: 0.04 }, scene);
          pin.position.set(OX + sx, topY + 0.02, OZ + sz + dz); pin.bakeCurrentTransformIntoVertices(); laundryPost.push(pin);
        }
      }
    }
    const mSheet = new StandardMaterial('LaundrySheet_mat', scene);
    mSheet.diffuseColor = new Color3(0.94, 0.92, 0.88); mSheet.emissiveColor = new Color3(0.24, 0.22, 0.20); mSheet.specularColor = Color3.Black(); mSheet.backFaceCulling = false;
    mergeStatic(laundryPost, 'LaundryRig_all', mRopeLine);
    mergeStatic(laundrySheet, 'LaundrySheet_all', mSheet, true);

    // ---------- 8. The Hush Lamp Memorial (STRICTLY dark/extinguished, cold ash, zero glow/indigo halo, merged!) ----------
    {
      const hx = OX + HUSH_LAMP[0], hz = OZ + HUSH_LAMP[1], hy = gAt(HUSH_LAMP[0], HUSH_LAMP[1]);
      const mAsh = new StandardMaterial('HushLamp_Ash', scene);
      mAsh.diffuseColor = new Color3(0.24, 0.24, 0.25); mAsh.emissiveColor = Color3.Black(); mAsh.specularColor = Color3.Black();
      const mSoot = new StandardMaterial('HushLamp_Soot', scene);
      mSoot.diffuseColor = new Color3(0.08, 0.08, 0.09); mSoot.emissiveColor = Color3.Black(); mSoot.specularColor = Color3.Black();
      const mPlinth = new StandardMaterial('HushLamp_Plinth', scene);
      mPlinth.diffuseColor = new Color3(0.48, 0.47, 0.45); mPlinth.emissiveColor = new Color3(0.05, 0.05, 0.05); mPlinth.specularColor = Color3.Black();
      const plinthParts: Mesh[] = [], postParts: Mesh[] = [], sootParts: Mesh[] = [];
      const pl1 = MeshBuilder.CreateCylinder('hl_p1', { diameter: 1.38, height: 0.16, tessellation: 8 }, scene);
      pl1.position.set(hx, hy + 0.08, hz); plinthParts.push(pl1);
      const pl2 = MeshBuilder.CreateCylinder('hl_p2', { diameter: 0.94, height: 0.18, tessellation: 8 }, scene);
      pl2.position.set(hx, hy + 0.24, hz); plinthParts.push(pl2);
      const post = MeshBuilder.CreateCylinder('hl_post', { diameterBottom: 0.30, diameterTop: 0.20, height: 3.45, tessellation: 8 }, scene);
      post.position.set(hx, hy + 1.85, hz); postParts.push(post);
      const pan = MeshBuilder.CreateCylinder('hl_pan', { diameterBottom: 0.34, diameterTop: 0.68, height: 0.16, tessellation: 6 }, scene);
      pan.position.set(hx, hy + 3.55, hz); postParts.push(pan);
      for (const [bx, bz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
        const bar = MeshBuilder.CreateBox('hl_bar', { width: 0.055, height: 0.62, depth: 0.055 }, scene);
        bar.position.set(hx + bx, hy + 3.92, hz + bz); postParts.push(bar);
      }
      const fin = MeshBuilder.CreateCylinder('hl_fin', { diameterBottom: 0.12, diameterTop: 0.02, height: 0.26, tessellation: 6 }, scene);
      fin.position.set(hx, hy + 4.72, hz); postParts.push(fin);
      const ash = MeshBuilder.CreateCylinder('HushLamp_AshMound', { diameterBottom: 0.42, diameterTop: 0.24, height: 0.10, tessellation: 8 }, scene);
      ash.position.set(hx, hy + 3.66, hz); ash.material = mAsh; ash.isPickable = false; ash.freezeWorldMatrix();
      const wick = MeshBuilder.CreateCylinder('hl_wick', { diameter: 0.06, height: 0.22, tessellation: 6 }, scene);
      wick.position.set(hx, hy + 3.78, hz); wick.rotation.z = 0.22; sootParts.push(wick);
      const hood = MeshBuilder.CreateCylinder('hl_hood', { diameterBottom: 0.82, diameterTop: 0.10, height: 0.42, tessellation: 4 }, scene);
      hood.rotation.y = Math.PI / 4; hood.position.set(hx, hy + 4.42, hz); sootParts.push(hood);
      const pm = mergeStatic(plinthParts, 'HushLamp_Plinth', mPlinth);
      if (pm) pm.receiveShadows = true;
      mergeStatic(postParts, 'HushLamp_Post', mPost);
      mergeStatic(sootParts, 'HushLamp_Hood', mSoot);
    }

    // ---------- 9. Handcrafted Woodland Lantern-Critters (Living watch Foto & flinch; Darkened lie still in shade!) ----------
    const mLive = new StandardMaterial('CreatureLive', scene);
    // Warm soft lamplight-wrap shading so living creatures glow softly inside golden lamp rings even when backlit!
    mLive.diffuseColor = new Color3(0.54, 0.52, 0.50); mLive.emissiveColor = new Color3(0.54, 0.50, 0.45); mLive.specularColor = Color3.Black();
    const mDark = new StandardMaterial('CreatureDark', scene);
    // Somber desaturated cold ash-grey (poignantly legible even inside Weaver's Row wall shade, zero glow/color)
    mDark.diffuseColor = new Color3(0.76, 0.75, 0.80); mDark.emissiveColor = new Color3(0.10, 0.10, 0.12); mDark.specularColor = Color3.Black();

    const liveCoats: [[number, number, number], [number, number, number], [number, number, number]][] = [
      [[0.96, 0.84, 0.72], [0.99, 0.95, 0.88], [0.88, 0.66, 0.58]], // warm apricot fawn
      [[0.95, 0.91, 0.82], [1.00, 0.98, 0.93], [0.85, 0.76, 0.66]], // cream lamb-spirit
      [[0.94, 0.80, 0.82], [0.99, 0.93, 0.92], [0.84, 0.60, 0.66]], // dusty sakura rose
      [[0.84, 0.90, 0.80], [0.95, 0.97, 0.91], [0.68, 0.78, 0.64]], // soft meadow sage
    ];
    const darkCoat: [number, number, number] = [0.54, 0.52, 0.57];
    const darkBelly: [number, number, number] = [0.60, 0.58, 0.63];
    const darkEar: [number, number, number] = [0.46, 0.44, 0.49];

    const darkParts: Mesh[] = [];
    interface LiveCritter {
      x: number;
      y: number;
      z: number;
      baseYaw: number;
      phase: number;
      coatIdx: number;
      districtIdx: number;
      isSanctuary: boolean;
      flinch: number;
      joy: number;
      reveal: number;
      pitch: number;
    }
    const liveCritters: LiveCritter[] = [];

    villageCreatures(L.lamps).forEach((c, i) => {
      const gy = gAt(c.x, c.z);
      if (c.kind === 'dark') {
        const { body } = buildCritterParts(scene, true, darkCoat, darkBelly, darkEar);
        const m = Mesh.MergeMeshes(body, true, true);
        if (m) {
          m.position.set(OX + c.x, gy + 0.02, OZ + c.z);
          m.rotation.y = c.yaw;
          m.bakeCurrentTransformIntoVertices();
          darkParts.push(m);
        }
      } else {
        liveCritters.push({
          x: OX + c.x,
          y: gy + 0.01,
          z: OZ + c.z,
          baseYaw: c.yaw,
          phase: i * 1.17,
          coatIdx: i % liveCoats.length,
          districtIdx: districtIndexForLamp(c.lampName),
          isSanctuary: false,
          flinch: 0,
          joy: 0,
          reveal: 1,
          pitch: 0,
        });
      }
    });

    // 8 Sunpool sanctuary critters (2 per village district, hidden until their district's light-works are mended)
    VILLAGE_SANCTUARY_DISTRICTS.forEach((d, di) => {
      d.slots.forEach((slot, si) => {
        const gy = gAt(slot.x, slot.z);
        liveCritters.push({
          x: OX + slot.x,
          y: gy + 0.02,
          z: OZ + slot.z,
          baseYaw: slot.yaw,
          phase: (di * 2 + si) * 1.43 + 0.5,
          coatIdx: slot.coatIdx % liveCoats.length,
          districtIdx: di,
          isSanctuary: true,
          flinch: 0,
          joy: 0,
          reveal: 0,
          pitch: 0,
        });
      });
    });

    const darkMerged = mergeStatic(darkParts, 'Creature_Dark_all', mDark, true);
    if (darkMerged) darkMerged.receiveShadows = true;

    // 2 ThinInstanced draw calls for ALL living critters (24 lamp + 8 Sunpool sanctuary), tinted per-instance by coatIdx
    const protoParts = buildCritterParts(scene, false, [1, 1, 1], [1.0, 0.99, 0.96], [0.89, 0.83, 0.81]);
    const bodyProto = Mesh.MergeMeshes(protoParts.body, true, true);
    const headProto = Mesh.MergeMeshes(protoParts.head, true, true);
    if (bodyProto && headProto && liveCritters.length > 0) {
      for (const [mesh, name] of [[bodyProto, 'Creature_Live_Bodies'], [headProto, 'Creature_Live_Heads']] as [Mesh, string][]) {
        mesh.name = name;
        mesh.material = mLive;
        mesh.useVertexColors = true;
        mesh.isPickable = false;
        mesh.receiveShadows = false; // zero shadows inside lamp & Sunpool rings!
        mesh.alwaysSelectAsActiveMesh = true;
      }

      const nLive = liveCritters.length;
      const bBuf = new Float32Array(nLive * 16);
      const hBuf = new Float32Array(nLive * 16);
      const cBuf = new Float32Array(nLive * 4);
      for (let i = 0; i < nLive; i++) {
        const coat = liveCoats[liveCritters[i].coatIdx % liveCoats.length][0];
        cBuf[i * 4] = coat[0];
        cBuf[i * 4 + 1] = coat[1];
        cBuf[i * 4 + 2] = coat[2];
        cBuf[i * 4 + 3] = 1;
      }
      bodyProto.thinInstanceSetBuffer('color', cBuf, 4, true);
      headProto.thinInstanceSetBuffer('color', cBuf, 4, true);

      // Lightweight warm-gold rising celebration mote burst (1 ThinInstanced draw call only while active, 0 when idle)
      const BURST_CAP = 48;
      interface BurstMote {
        x: number; y: number; z: number;
        vy: number; swirlR: number; ph: number; size: number;
        age: number; life: number;
      }
      const burstPool: BurstMote[] = Array.from({ length: BURST_CAP }, () => ({
        x: 0, y: -500, z: 0, vy: 1, swirlR: 0.2, ph: 0, size: 0.05, age: 1, life: 1,
      }));
      let burstCursor = 0;
      let burstSeed = 71093;
      const br = () => { burstSeed = (burstSeed * 1664525 + 1013904223) >>> 0; return burstSeed / 4294967296; };
      const burstMesh = MeshBuilder.CreateSphere('VillageSanctuaryBurstMotes', { diameter: 2, segments: 4 }, scene);
      const burstMat = new StandardMaterial('VillageSanctuaryBurstMotes_mat', scene);
      burstMat.disableLighting = true;
      burstMat.emissiveColor = new Color3(1.0, 0.90, 0.50);
      burstMat.alpha = 0.85;
      burstMat.disableDepthWrite = true;
      burstMesh.material = burstMat;
      burstMesh.isPickable = false;
      burstMesh.receiveShadows = false;
      burstMesh.alwaysSelectAsActiveMesh = true;
      burstMesh.setEnabled(false);
      const burstBuf = new Float32Array(BURST_CAP * 16);

      const lampByName = new Map(L.lamps.map((ld) => [ld.name, ld]));
      const emitBurstRing = (lx: number, lz: number, count: number, rMin: number, rMax: number) => {
        if (Math.hypot(lx - HUSH_LAMP[0], lz - HUSH_LAMP[1]) < 6.5) return; // keep Hush Lamp strictly dark
        for (let k = 0; k < count; k++) {
          const m = burstPool[burstCursor];
          burstCursor = (burstCursor + 1) % BURST_CAP;
          const a = (k / count) * Math.PI * 2 + br() * 0.45;
          const r = rMin + br() * (rMax - rMin);
          const mx = lx + Math.cos(a) * r;
          const mz = lz + Math.sin(a) * r;
          if (Math.hypot(mx - HUSH_LAMP[0], mz - HUSH_LAMP[1]) < 6.5) continue;
          m.x = OX + mx;
          m.y = gAt(mx, mz) + 0.25 + br() * 0.45;
          m.z = OZ + mz;
          m.vy = 0.75 + br() * 0.65;
          m.swirlR = 0.14 + br() * 0.22;
          m.ph = br() * Math.PI * 2;
          m.size = 0.048 + br() * 0.036;
          m.age = 0;
          m.life = 2.0 + br() * 0.8;
        }
      };

      let prevSanctuaryMask = 0;
      const bMat = new Matrix(), bQ = new Quaternion(), bS = new Vector3(), bP = new Vector3();
      const hMat = new Matrix(), hQ = new Quaternion(), hS = new Vector3(), hP = new Vector3();
      const idQ = Quaternion.Identity();

      const syncCritters = (t: number, dt: number, fx: number, fy: number, fz: number, sw: readonly number[]) => {
        const sState = evalVillageSanctuary(sw);
        const newlyDone = sState.completedMask & ~prevSanctuaryMask;
        if (newlyDone !== 0) {
          for (let di = 0; di < VILLAGE_SANCTUARY_DISTRICTS.length; di++) {
            if ((newlyDone & (1 << di)) === 0) continue;
            // Calm golden celebration burst at the Sunpool and newly mended district lamp(s)
            emitBurstRing(SUNPOOL_SANCTUARY_CENTER[0], SUNPOOL_SANCTUARY_CENTER[1], 14, 1.8, 3.2);
            for (const lname of VILLAGE_SANCTUARY_DISTRICTS[di].sourceLamps) {
              const ld = lampByName.get(lname);
              if (ld) emitBurstRing(ld.x, ld.z, 10, 0.7, 2.3);
            }
          }
        }
        prevSanctuaryMask = sState.completedMask;

        for (let i = 0; i < nLive; i++) {
          const c = liveCritters[i];
          const districtDone = c.districtIdx >= 0 && !!sState.districtsDone[c.districtIdx];

          if (c.isSanctuary) {
            if (districtDone) {
              c.reveal = Math.min(1, c.reveal + dt / 0.8);
            } else {
              c.reveal = 0;
            }
            if (c.reveal <= 0.001) {
              bS.set(0, 0, 0); bP.set(c.x, c.y, c.z);
              Matrix.ComposeToRef(bS, idQ, bP, bMat);
              bMat.copyToArray(bBuf, i * 16);
              bMat.copyToArray(hBuf, i * 16);
              continue;
            }
            // Smooth cubic ease-out scale 0 -> 1 over ~0.8 s
            const sc = 1 - Math.pow(1 - c.reveal, 3);
            const hopWave = Math.max(0, Math.sin(t * 3.4 + c.phase));
            const hopY = sc * hopWave * hopWave * 0.085;
            const breath = Math.sin(t * 2.4 + c.phase) * 0.014 * sc;
            const stretchY = sc * (1 + hopWave * 0.07 - 0.02);
            const stretchXZ = sc * (1 - hopWave * 0.035 + 0.01);

            bS.set(stretchXZ, stretchY, stretchXZ);
            Quaternion.RotationYawPitchRollToRef(c.baseYaw, 0, 0, bQ);
            bP.set(c.x, c.y + hopY, c.z);
            Matrix.ComposeToRef(bS, bQ, bP, bMat);
            bMat.copyToArray(bBuf, i * 16);

            // Smoothly turn & tilt heads up to watch Foto around the Sunpool and climbing the Great Tree
            const dx = fx - c.x, dz = fz - c.z, d = Math.hypot(dx, dz);
            const dy = fy + 0.55 - (c.y + 0.325);
            let yaw = c.baseYaw + Math.sin(t * 0.8 + c.phase) * 0.12;
            let targetPitch = 0;
            if (d < 36 && d > 0.15) {
              const toFoto = Math.atan2(dx, dz);
              const blend = 1 - sstep(16, 36, d);
              let diff = toFoto - yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              yaw += diff * blend * 0.88;
              const elev = Math.atan2(dy, Math.max(1.5, d));
              targetPitch = -Math.max(-0.18, Math.min(0.62, elev)) * blend;
            }
            c.pitch += (targetPitch - c.pitch) * Math.min(1, dt * 6);
            hS.set(sc, sc, sc);
            Quaternion.RotationYawPitchRollToRef(yaw, c.pitch, 0, hQ);
            hP.set(c.x, c.y + 0.325 * stretchY + hopY + breath, c.z);
            Matrix.ComposeToRef(hS, hQ, hP, hMat);
            hMat.copyToArray(hBuf, i * 16);
          } else {
            // Existing lit-lamp critter: frightened flinch until its district is mended, then joyful hop & warm gaze
            const dx = fx - c.x, dz = fz - c.z, d = Math.hypot(dx, dz);
            c.joy += ((districtDone ? 1 : 0) - c.joy) * Math.min(1, dt * 4);
            const targetFlinch = !districtDone && d < 3.0 ? 1 : 0;
            c.flinch += (targetFlinch - c.flinch) * Math.min(1, dt * 8);

            const hopWave = Math.max(0, Math.sin(t * 4.2 + c.phase));
            const hopY = c.joy * hopWave * hopWave * 0.13;
            const breath = Math.sin(t * 2.6 + c.phase) * 0.014;

            const bodySy = 1 - 0.10 * c.flinch + c.joy * (hopWave * 0.09 - 0.025);
            const bodySxz = 1 + 0.05 * c.flinch - c.joy * (hopWave * 0.045 - 0.012);
            bS.set(bodySxz, bodySy, bodySxz);
            Quaternion.RotationYawPitchRollToRef(c.baseYaw, 0, 0, bQ);
            bP.set(c.x, c.y + hopY, c.z);
            Matrix.ComposeToRef(bS, bQ, bP, bMat);
            bMat.copyToArray(bBuf, i * 16);

            let yaw = c.baseYaw + Math.sin(t * 0.9 + c.phase) * 0.14;
            if (d < 14 && d > 0.15) {
              const toFoto = Math.atan2(dx, dz);
              const blend = 1 - sstep(4, 14, d);
              let diff = toFoto - yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              yaw += diff * blend * 0.85;
            }
            const headSy = 1 - 0.16 * c.flinch;
            const headSxz = 1 + 0.08 * c.flinch;
            const headPitch = 0.08 * c.flinch - 0.06 * c.joy * hopWave;
            hS.set(headSxz, headSy, headSxz);
            Quaternion.RotationYawPitchRollToRef(yaw, headPitch, 0, hQ);
            hP.set(c.x, c.y + 0.325 * bodySy + hopY + breath - 0.04 * c.flinch, c.z);
            Matrix.ComposeToRef(hS, hQ, hP, hMat);
            hMat.copyToArray(hBuf, i * 16);
          }
        }
        bodyProto.thinInstanceSetBuffer('matrix', bBuf, 16, false);
        headProto.thinInstanceSetBuffer('matrix', hBuf, 16, false);

        // Update warm-gold celebration burst motes (0 draw calls when none are active)
        let activeBursts = 0;
        for (let i = 0; i < BURST_CAP; i++) {
          const m = burstPool[i];
          if (m.age < m.life) {
            m.age += dt;
            if (m.age < m.life) {
              activeBursts++;
              const u = m.age / m.life;
              const env = Math.sin(u * Math.PI);
              const sc = m.size * env;
              const ang = m.ph + m.age * 2.3;
              bS.set(sc, sc, sc);
              bP.set(m.x + Math.cos(ang) * m.swirlR * u, m.y + m.vy * m.age, m.z + Math.sin(ang) * m.swirlR * u);
              Matrix.ComposeToRef(bS, idQ, bP, bMat);
              bMat.copyToArray(burstBuf, i * 16);
              continue;
            }
          }
          bS.set(0, 0, 0); bP.set(0, -500, 0);
          Matrix.ComposeToRef(bS, idQ, bP, bMat);
          bMat.copyToArray(burstBuf, i * 16);
        }
        if (activeBursts > 0) {
          burstMesh.setEnabled(true);
          burstMesh.thinInstanceSetBuffer('matrix', burstBuf, 16, false);
        } else if (burstMesh.isEnabled()) {
          burstMesh.setEnabled(false);
        }
      };

      const resetSanctuary = (sw: readonly number[]) => {
        prevSanctuaryMask = 0;
        for (const c of liveCritters) {
          c.flinch = 0;
          c.joy = 0;
          c.pitch = 0;
          c.reveal = c.isSanctuary ? 0 : 1;
        }
        for (const m of burstPool) m.age = m.life;
        burstMesh.setEnabled(false);
        syncCritters(0, 0.016, OX, gAt(0, 10), OZ + 10, sw);
      };

      syncCritters(0, 0.016, OX, gAt(0, 10), OZ + 10, []);
      (w as any)._syncCritterHeads = syncCritters;
      (w as any)._resetVillageSanctuary = resetSanctuary;
    }

    // ---------- 10. Floating Sunlit Pollen Motes (1 ThinInstanced draw call, fades softly during Anti-Sun!) ----------
    {
      const moteCount = K.quality === 'high' ? 88 : 54;
      const moteData: { x: number; y: number; z: number; ph: number; sp: number; s: number }[] = [];
      let ms = 42091;
      const mr = () => { ms = (ms * 1664525 + 1013904223) >>> 0; return ms / 4294967296; };
      for (let i = 0; i < moteCount; i++) {
        const lx = -14 + mr() * 28, lz = 10 + mr() * 340;
        if (Math.hypot(lx - HUSH_LAMP[0], lz - HUSH_LAMP[1]) < 6.5) continue; // keep Hush Lamp memorial somber & still
        moteData.push({ x: OX + lx, y: gAt(lx, lz) + 0.7 + mr() * 3.4, z: OZ + lz, ph: mr() * 6.28, sp: 0.6 + mr() * 0.8, s: 0.032 + mr() * 0.028 });
      }
      const moteMesh = MeshBuilder.CreateSphere('VillageSunMotes', { diameter: 2, segments: 4 }, scene);
      const moteMat = new StandardMaterial('VillageSunMotes_mat', scene);
      moteMat.disableLighting = true; moteMat.emissiveColor = new Color3(1.0, 0.92, 0.64); moteMat.alpha = 0.68; moteMat.disableDepthWrite = true;
      moteMesh.material = moteMat; moteMesh.isPickable = false; moteMesh.receiveShadows = false; moteMesh.alwaysSelectAsActiveMesh = true;
      const mBuf = new Float32Array(moteData.length * 16);
      const mMat = new Matrix(), mQ = Quaternion.Identity(), mS = new Vector3(), mP = new Vector3();
      const syncMotes = (t: number, antiShade: number) => {
        moteMat.alpha = Math.max(0.06, 0.68 * (1 - antiShade * 0.88));
        for (let i = 0; i < moteData.length; i++) {
          const d = moteData[i];
          const sc = d.s * (0.75 + 0.35 * Math.sin(t * 2.2 * d.sp + d.ph));
          mS.set(sc, sc, sc);
          mP.set(d.x + Math.sin(t * 0.55 * d.sp + d.ph) * 0.45, d.y + Math.sin(t * 0.9 * d.sp + d.ph) * 0.28, d.z + Math.cos(t * 0.5 * d.sp + d.ph) * 0.45);
          Matrix.ComposeToRef(mS, mQ, mP, mMat);
          mMat.copyToArray(mBuf, i * 16);
        }
        moteMesh.thinInstanceSetBuffer('matrix', mBuf, 16, false);
      };
      syncMotes(0, 0);
      (w as any)._syncSunMotes = syncMotes;
    }

    // ---------- 11. Distant High Storybook Pastel Cumulus Sky Banks (1 ThinInstanced draw call, visual only) ----------
    {
      const skyCloudParts: Mesh[] = [];
      const addPuff = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
        const s = MeshBuilder.CreateSphere('sc_p', { diameter: 2, segments: 7 }, scene);
        s.scaling.set(rx, ry, rz); s.position.set(x, y, z);
        const p = s.getVerticesData('position')!, cc = new Float32Array((p.length / 3) * 4);
        for (let i = 0; i < p.length / 3; i++) {
          const wy = Math.max(0, Math.min(1, p[i * 3 + 1] * 0.5 + 0.5));
          cc[i * 4] = 0.87 + 0.13 * wy; cc[i * 4 + 1] = 0.91 + 0.085 * wy; cc[i * 4 + 2] = 0.97 + 0.02 * wy; cc[i * 4 + 3] = 1;
        }
        s.setVerticesData('color', cc);
        skyCloudParts.push(s);
      };
      addPuff(-1.2, 0.35, 0, 1.35, 0.48, 0.95);
      addPuff(0, 0.65, 0.1, 1.65, 0.68, 1.05);
      addPuff(1.25, 0.38, -0.1, 1.30, 0.46, 0.90);
      addPuff(-0.4, 0.55, -0.4, 1.15, 0.55, 0.85);
      const skyC = Mesh.MergeMeshes(skyCloudParts, true, true);
      if (skyC) {
        skyC.name = 'VillageSkyCumulus';
        const scm = new StandardMaterial('VillageSkyCumulus_mat', scene);
        scm.disableLighting = true; scm.fogEnabled = false; scm.emissiveColor = new Color3(0.98, 0.975, 0.96); scm.specularColor = Color3.Black();
        skyC.material = scm; skyC.useVertexColors = true; skyC.isPickable = false; skyC.receiveShadows = false;
        const slots: [number, number, number, number, number][] = [
          [-78, 62, 65, 11, 0.2], [82, 58, 95, 12, -0.3], [-95, 68, 180, 14, 0.5], [96, 66, 215, 13, -0.4],
          [-84, 72, 310, 15, 0.1], [86, 70, 340, 14, 0.6], [-48, 86, 445, 16, -0.2], [58, 84, 465, 15, 0.3],
        ];
        const buf = new Float32Array(slots.length * 16);
        slots.forEach(([sx, sy, sz, sc, ry], i) => {
          Matrix.Compose(new Vector3(sc, sc * 0.72, sc * 0.85), Quaternion.RotationAxis(Vector3.Up(), ry), new Vector3(OX + sx, sy, OZ + sz)).copyToArray(buf, i * 16);
        });
        skyC.thinInstanceSetBuffer('matrix', buf, 16, true);
        skyC.thinInstanceRefreshBoundingInfo(false);
      }
    }

    // ---------- 12. Architecture Dressing, Organic Nature, L1 Oaks & Pink Bushes ----------
    buildVillageArt(scene, OX, OZ, gAt, (L.groundBoxes ?? []) as ArtBox[]);
    {
      const seals: [number, number][] = [];
      const bushList: FloraPlacement[] = [];
      for (const t of L.trials as any[]) for (const s of [...(t.sunSeals ?? []), ...(t.receptors ?? []), ...(t.mirrors ?? [])]) seals.push([s.lx, s.lz]);
      const rp0 = (L.restPoints ?? [])[0];
      buildVillageNature(scene, {
        OX, OZ, gAt, boxes: (L.groundBoxes ?? []) as NatureBox[], lamps: L.lamps, hush: HUSH_LAMP, seals,
        sunpool: rp0 ? { x: rp0.x, z: rp0.z, r: rp0.r } : { x: 16, z: 332.5, r: 1.8 }, skyTemple: (L as any).skyTemple, oaks: oakList, bushes: bushList,
      });
      const q = K.quality === 'high' ? 'high' : 'low';
      const m0 = scene.meshes.length;
      buildOakTreeInstances(scene, oakList, { quality: q, addShadowCaster: K.addShadowCaster });
      buildPinkBushInstances(scene, bushList, { quality: q, addShadowCaster: K.addShadowCaster });
      if (!scene.environmentTexture) {
        const swap = new Map<any, StandardMaterial>();
        for (const m of scene.meshes.slice(m0)) {
          const pm = m.material as any; if (!pm || !(pm instanceof PBRMaterial)) continue;
          let sm = swap.get(pm);
          if (!sm) {
            sm = new StandardMaterial(pm.name + '_village', scene); const a = (pm.albedoColor as Color3) ?? Color3.White();
            sm.diffuseColor = a.scale(0.92); sm.emissiveColor = a.scale(0.30); sm.specularColor = Color3.Black(); sm.backFaceCulling = pm.backFaceCulling;
            if (pm.albedoTexture) sm.diffuseTexture = pm.albedoTexture; swap.set(pm, sm);
          }
          m.material = sm;
        }
      }
    }

    // Meadow fence (connected cleanly to Pasture Gate stone pillars, zero crossing |x|<2.35 lane)
    buildL1Fence(K, w, [[-2.35, 62], [-12, 62], [-12, 56], [-10, 56], [-10, 34], [-12, 34], [-12, 0], [0, -0.01], [12, 0], [12, 34], [10, 34], [10, 56], [12, 56], [12, 62], [2.35, 62]], { OX, OZ }, gAt);
    buildL1Fence(K, w, [[-30, 62], [-12, 62]], { OX, OZ }, gAt);
    buildL1Fence(K, w, [[12, 62], [30, 62]], { OX, OZ }, gAt);

    // Solid walkable wooden footbridge deck colliders + solid stone side parapets
    for (let i = 0; i < 6; i++) {
      const za = 34.2 + (5.6 * i) / 6, zb = 34.2 + (5.6 * (i + 1)) / 6, zc = (za + zb) * 0.5;
      const topY = footbridgeDeckY(zc, gAt);
      K.colBox(OX, topY - 0.6, OZ + zc, 3.65, 0.6, (zb - za) + 0.08, 0, { occlude: false, surface: 'wood' });
    }
    for (const sx of [-2.05, 2.05]) {
      const baseY = gAt(sx, 37) - 0.5;
      const topY = footbridgeDeckY(37, gAt) + 1.05;
      K.colBox(OX + sx, baseY, OZ + 37, 0.54, topY - baseY, 5.7, 0, { occlude: false, surface: 'stone' });
    }
    // Solid colliders for all ground gate flanking walls
    for (const gf of GATE_FLANK_RUNS) {
      for (const [xa, xb] of gf.segs) {
        const xc = (xa + xb) * 0.5, len = xb - xa;
        const gy = Math.min(gAt(xa, gf.z), gAt(xb, gf.z), gAt(xc, gf.z)) - 0.6;
        const top = Math.max(gAt(xa, gf.z), gAt(xb, gf.z), gAt(xc, gf.z)) + 2.2;
        K.colBox(OX + xc, gy, OZ + gf.z, len, top - gy, 0.64, 0, { occlude: false, surface: 'stone' });
      }
    }

    if (K.addShadowCaster) for (const m of scene.meshes) {
      if (/^(L1FencePost|L1FenceRail)/.test(m.name) || /^VillageNature_(bark|barkDeep|barkMoss|leaf|cypress|orchardLeaf|plank|rock|moss)/.test(m.name)) K.addShadowCaster(m, false);
    }
    texturizeVillage(K, scene);

    // Patch ground, far skirt, cobbles, kerbs, tufts, and Hush Plaza with EvilTintMaterialPlugin so 60 FPS analytical cloud shadows,
    // +2.0s telegraph ribbons, creeping violet-indigo Anti-Sun waves, Searing Burn veins, AND 4.5 m golden lamp cutouts work 1:1!
    if (K.v7EvilTint) {
      for (const nm of ['VillageGround_mat', 'VillageTerrainSkirt_mat', 'VillageNature_cobble', 'HushPlaza_Flags_mat', 'VillageNature_kerb', 'VillageNature_grassBlade']) {
        const mt = scene.getMaterialByName(nm);
        if (mt && !(mt as any)._v7EvilPatched) { (mt as any)._v7EvilPatched = true; K.v7EvilTint.patch(mt); }
      }
    }

    w.inter = w.inter || [];
    w._gateCues = [];
    const TRIALS = structuredClone(L.trials).map(({ logic: _logic, ...t }) => t) as PuzzleTrialSpec[];
    w.puzzles = createPuzzleSystem(K, w, [OX, OZ], gAt, TRIALS);
    buildVillageOverhaul(scene, K, OX, OZ, gAt, (L.groundBoxes ?? []) as OHBox[]);
    (w as any)._skin = createVillageSkinMats(scene);
    texturizeVillage(K, scene);
    { const T = vtexCache.get(scene)!; (w as any)._sailTex = [T.cloth, T.planks]; }
    if (typeof document !== 'undefined') document.body?.classList.add('lvl-village');
    prewarmVillage(scene);
    prewarmSkins(scene, (w as any)._skin);
    const navCtx = { OX, OZ, gAt, ter };
    w._gateBarriers = buildGateBarriers(K, L.gates, L.gateBarrier, navCtx);
    w.nav = buildNav(L.navigation, L.gates, navCtx);
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    void VILLAGE_SPEC;
  },
  reset(w: WorldInstance, K: EngineKit) {
    w.sw = VILLAGE_LEVEL_DEF.swInit!(w);
    if (w._gateCues) w._gateCues.length = 0;
    if (w.puzzles) w.puzzles.reset();
    if ((w as any)._resetVillageSanctuary) (w as any)._resetVillageSanctuary(w.sw || []);
    polishVillageLamps(K, w);
    const ww = w as any;
    if (!ww._rtPrewarmed) {
      ww._rtPrewarmed = true;
      if (!w._villageClouds && w.v7 && w.v7.movers) { w._villageClouds = true; sculptVillageClouds(K, w); brightenVillageClouds(K.scene, K, w); }
      try { villageLookC(K, w, 0, true); } catch (e) { console.warn('village prewarm lookC', e); }
      try { villageShadowFill(K, w, 0); } catch (e) { console.warn('village prewarm fill', e); }
      prewarmVillage(K.scene);
    }
  },
  light(w: WorldInstance, _K: EngineKit, p) {
    return w.puzzles ? w.puzzles.lightAt(p) : 0;
  },
  apply() {},
  tick(w: WorldInstance, K: EngineKit, dt: number, t: number) {
    if (!w._villageClouds && w.v7 && w.v7.movers) { w._villageClouds = true; sculptVillageClouds(K, w); brightenVillageClouds(K.scene, K, w); }
    polishVillageLamps(K, w);
    try { villageLookC(K, w, t); } catch (e) { (w as any)._lookT = 1e9; console.warn('village lookC', e); }
    try { villageShadowFill(K, w, t); } catch (e) { (w as any)._fillT = 1e9; (w as any)._boughDressed = true; console.warn('village fill', e); }

    const ww = w as any;
    const antiShade = w.v7 && w.v7.antiSun ? Math.max(0, Math.min(1, w.v7.antiSun.shade || 0)) : 0;
    const animT = K.animT || t || 0;

    // Gentle warm lantern breathing on the 8 lit lamps (zero blinding fog-ball glare!)
    const isLow = K.quality !== 'high';
    for (let i = 0; i < (w.lamps || []).length; i++) {
      const l: any = w.lamps[i];
      if (l._vGlowMat && l._vGlowMesh) {
        const pulse = Math.sin(animT * 2.1 + i * 0.95);
        const baseS = isLow ? 1.25 : 1.42;
        const s = baseS * (1 + 0.06 * pulse);
        l._vGlowMesh.scaling.set(s, s, s);
        l._vGlowMat.alpha = (isLow ? 0.16 : 0.22) * (1 + 0.14 * pulse);
      }
    }

    // Sync distant horizon skyline fog & Anti-Sun twilight tint
    if (ww._villageSkyline) {
      const sky: SkylineHandle = ww._villageSkyline;
      const shV = villageAntiCurve(antiShade);
      if (K.scene.fogColor) sky.setFogColor(K.scene.fogColor);
      sky.setTint(shV > 0.02 ? 0x2a1b54 : 0xd8e8f8, shV > 0.02 ? Math.min(0.84, 0.14 + shV * 0.70) : 0.08);
    }

    // Animate huddled living creatures & Sunpool sanctuary survivors watching Foto
    if (ww._syncCritterHeads && K.P?.pos) {
      ww._syncCritterHeads(animT, dt, K.P.pos.x, K.P.pos.y, K.P.pos.z, w.sw || []);
    }
    if (ww._syncSunMotes) {
      ww._syncSunMotes(animT, antiShade);
    }

    if (w._gateBarriers) {
      for (const gb of w._gateBarriers) {
        const isOpen = gb.open(w.sw || []);
        gb.box.y0 = isOpen ? -1e4 : gb.y0;
        gb.box.y1 = isOpen ? -1e4 + 1 : gb.y1;
      }
    }
    if (w.restPoints) {
      for (const rp of w.restPoints as any[]) {
        if (rp.poolMat) {
          rp.poolMat.setFloat('uTime', animT);
          rp.poolMat.setFloat('uSaved', rp.saved ? 1 : 0);
        }
        if (!rp.reflMat) continue;
        if (rp.saved) {
          rp.bloom = Math.min(1, (rp.bloom ?? 0) + dt / 1.2); rp.reflMat.alpha = 0.34 * rp.bloom;
          if (rp.ripple) {
            rp.rippleT = (rp.rippleT ?? 0) + dt;
            const u = Math.min(1, rp.rippleT / 1.6); const rad = 0.15 + (rp.r - 0.15) * u;
            rp.ripple.setEnabled(u < 1); if (u < 1) rp.setRipple(rad); rp.rippleMat.alpha = 0.75 * (1 - u);
            rp.rimMat.alpha = 0.55 * rp.bloom;
          }
        } else rp.reflMat.alpha = 0.06 + 0.04 * Math.sin(animT * 1.7);
      }
    }
    if (w.puzzles) {
      w.puzzles.tick(dt, animT, K.sunExposure, antiShade, t < (w.day || 160));
    }
  },
};

// Tame oversized kit.ts lamp billboards (scale 3.5 -> crisp warm golden lantern halo 1.3..1.45, zero white-fog washout!)
function polishVillageLamps(K: EngineKit, w: WorldInstance): void {
  if ((w as any)._vLampsPolished) return;
  const list = w.lamps || [];
  if (!list.length) return;
  (w as any)._vLampsPolished = true;
  const isLow = K.quality !== 'high';
  for (const l of list as any[]) {
    let spMesh: Mesh | null = l.sprite?.mesh ?? null;
    let spMat: StandardMaterial | null = l.sprite?.mat ?? null;
    if ((!spMesh || !spMat) && l.group) {
      for (const m of l.group.getChildMeshes(false)) {
        if (m.name === 'lampGlowSp' && m.material instanceof StandardMaterial) {
          spMesh = m as Mesh; spMat = m.material; break;
        }
      }
    }
    if (spMesh && spMat) {
      const s = isLow ? 1.25 : 1.42;
      spMesh.scaling.set(s, s, s);
      spMat.emissiveColor = new Color3(1.0, 0.78, 0.42);
      spMat.alpha = isLow ? 0.16 : 0.22;
      l._vGlowMesh = spMesh;
      l._vGlowMat = spMat;
    }
  }
}

// ---------------------------------------------------------------- Phase B + Storybook Texturing
type VTex = ReturnType<typeof createVillageTextures>;
const vtexCache = new WeakMap<Scene, VTex>();
function texturizeVillage(K: EngineKit, scene: Scene): void {
  let T = vtexCache.get(scene);
  if (!T) { T = createVillageTextures(scene); vtexCache.set(scene, T); }
  const bark = K.dreamTex('bark'), moss = K.dreamTex('moss_soil'), rock = K.dreamTex('stone');
  const rules: [RegExp, any, number, number, number, [number, number, number] | null, number, number?][] = [
    [/^VillageGround_mat$/, T.meadow, 7.5, 0.18, 0.46, null, 0.72],
    [/^VillageNature_cobble$/, T.cobble, 2.5, 0.95, 1, [0.96, 0.93, 0.88], 0.55],
    [/^(VillageNature_flags|.*[Ff]lag.*_mat|.*[Pp]laza.*_mat)$/, T.flags, 3.0, 0.90, 1, [0.90, 0.89, 0.86], 0.45],
    [/^VillageGrey_Wall$/, T.plaster, 6.0, 0.42, 1, [0.98, 0.95, 0.90], 0.45, 0.22],
    [/^VillageGrey_TowerStone$/, T.masonry, 2.4, 1.0, 1, [0.88, 0.84, 0.78], 0.35, 0.18],
    [/^VillageGrey_Thatch$/, T.tiles, 2.6, 1.0, 1, [0.94, 0.88, 0.84], 0.25],
    [/^VillageGrey_Terrace$/, bark, 2.2, 0.85, 1, [0.84, 0.76, 0.68], 0.7, 0.14],
    [/^VillageGrey_Trunk$/, bark, 2.0, 0.85, 1, [0.82, 0.76, 0.70], 0.5],
    [/^VillageGrey_TerraceCap$/, moss, 2.5, 0.80, 1, null, 0.5],
    [/^VillageArt_(stone|slate)$/, T.masonry, 2.3, 1.0, 1, [0.88, 0.85, 0.80], 0.30, 0.16],
    [/^VillageArt_(plaster2|plaster3)$/, T.plaster, 5.2, 0.40, 1, [0.98, 0.95, 0.90], 0.30],
    [/^VillageArt_trim$/, T.masonry, 1.8, 0.70, 0.55, [0.90, 0.86, 0.78], 0.32, 0.14],
    [/^VillageArt_(timber|door|rope)$/, T.planks, 1.4, 0.85, 1, [0.88, 0.82, 0.76], 0.32],
    [/^VillageArt_tile$/, T.tiles, 2.2, 1.0, 1, [0.96, 0.88, 0.82], 0.28],
    [/^VillageArt_(shutter|shutterB)$/, T.planks, 1.2, 0.80, 0.55, null, 0.32],
    [/^VillageArt_(clothA|clothB)$/, T.cloth, 2.0, 0.35, 1, [1, 1, 1], 0.35],
    [/^VillageArt_(iron|ironSage|bronze|glassDark)$/, T.iron, 1.0, 0.50, 0.65, null, 0.42],
    [/^VillageNature_(bark|barkDeep|barkMoss)$/, bark, 1.6, 0.85, 0.85, null, 0.82, 0.22],
    [/^VillageNature_trunkBark$/, bark, 2.4, 1.05, 0.55, null, 0.90, 0.26],
    [/^VillageOH_stone$/, T.masonry, 2.2, 1.0, 1, [0.82, 0.78, 0.72], 0.32, 0.14],
    [/^VillageOH_carved$/, T.masonry, 1.5, 0.90, 0.85, [0.90, 0.86, 0.78], 0.32, 0.14],
    [/^VillageOH_moss$/, moss, 1.2, 0.80, 1, null, 0.6],
    [/^VillageOH_(timber|sign|signB)$/, T.planks, 1.3, 0.85, 0.9, null, 0.38, 0.14],
    [/^VillageOH_tile$/, T.tiles, 2.2, 1.0, 1, [0.96, 0.88, 0.83], 0.28],
    [/^VillageOH_plaster[A-E]$/, T.plaster, 5.0, 0.42, 0.82, null, 0.38, 0.18],
    [/^VillageOH_iron$/, T.iron, 1.0, 0.50, 0.7, null, 0.4],
    [/^VillageOH_(shutter|shutterB|door)$/, T.planks, 1.2, 0.80, 0.55, null, 0.32],
    [/^VillageOH_stone_kit$/, T.masonry, 1.5, 0.90, 0.85, [0.82, 0.78, 0.72], 0.45, 0.14],
    [/^VillageOH_carved_kit$/, T.masonry, 1.4, 0.85, 0.80, [0.88, 0.84, 0.76], 0.45, 0.14],
    [/^VillageOH_timber_kit$/, T.planks, 1.1, 0.85, 0.9, null, 0.45, 0.14],
    [/^VillageOH_bronze_kit$/, T.iron, 0.8, 0.60, 0.45, null, 0.5],
    [/^VillageOH_slate_kit$/, T.tiles, 1.2, 0.90, 1, null, 0.45],
    [/^VillageNature_plank$/, T.planks, 1.4, 0.75, 0.88, [0.88, 0.80, 0.70], 0.42],
    [/^VillageNature_rock$/, rock, 1.5, 0.95, 1, null, 0.45],
    [/^HushLampPost$/, T.iron, 1.0, 0.55, 0.8, null, 0.6],
    [/^(MillSail|LaundrySheet_mat)/, T.linen, 3.0, 0.25, 0.85, [1, 0.98, 0.94], 0.9],
    [/^VillageNature_kerb$/, T.masonry, 1.5, 0.85, 0.9, [0.86, 0.84, 0.78], 0.42],
    [/^VillageNature_rope$/, T.planks, 0.8, 0.55, 0.5, null, 0.6],
    [/^(VillageNature_(hedge|leafA|leafB|leafC|cypress|orchardLeaf))$/, T.meadow, 2.0, 0.55, 0.45, null, 0.72],
  ];
  for (const m of scene.materials) {
    if (!(m instanceof StandardMaterial) || (m as any)._lumenTri) continue;
    const r = rules.find((x) => x[0].test(m.name));
    if (!r) continue;
    const [re, tex, metres, bump, mix, tint, eScale, fill0] = r;
    const fill = fill0 ?? (/Wall|plaster|stone|slate|timber|door|shutter|trim/.test(re.source) ? 0.14 : 0);
    (m as any)._lumenTri = new TriplanarPlugin(m, tex, { scale: 1 / metres, bump, mix, fill });
    if (tint) m.diffuseColor = new Color3(tint[0], tint[1], tint[2]);
    m.emissiveColor = m.emissiveColor.scale(eScale);
  }
}

function sculptVillageClouds(K: EngineKit, w: WorldInstance): void {
  const ims = new Set<Mesh>((w.v7?.movers || []).filter((m: any) => m.cloudInst && m.cloudInst.im).map((m: any) => m.cloudInst.im));
  for (const im of ims) {
    if ((im.metadata && im.metadata.artNode) || (im as any).userData?.artNode) continue;
    cloudGeo(K, { sy: 0.35, puffs: 6, quality: K.quality }).applyToMesh(im, false);
    im.useVertexColors = true;
  }
}

// Bounced shadow-side fill on vertical/organic pieces + lush living dressing on canopyGate & greatBough!
const GROUNDISH = /ground|terrain|cobble|flag|lane|path|road|grass|meadow|turf|sunpool|water|sky|cloud|foto|lamp|glow|ring|halo|ripple|refl|hush|shadow|decal|lantern|window|seal|creature|mote/i;
function villageShadowFill(K: EngineKit, w: WorldInstance, t: number): void {
  const s = K.scene, ww = w as any;
  const sh = 0.5 + 0.5 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1.1);
  for (const m of s.materials) {
    if (/^Sunpool(Refl|Glow)_mat_/.test(m.name) && m instanceof StandardMaterial) {
      const base: Color3 = (m as any)._spBase ??= m.emissiveColor.clone();
      const k = 0.9 + 0.22 * sh;
      m.emissiveColor.set(Math.min(1.25, base.r * k * 1.04), Math.min(1.2, base.g * k * 0.95), Math.min(1, base.b * k * 0.72));
    }
  }
  if (ww._fillT !== undefined && t - ww._fillT < 1) return;
  ww._fillT = t;
  const done: Set<any> = ww._fillDone ??= new Set();
  const lift = (c: Color3 | undefined, f: Color3) => { if (!c) return; c.r = Math.max(c.r, f.r); c.g = Math.max(c.g, f.g); c.b = Math.max(c.b, f.b); };
  const BARK = new Color3(0.24, 0.16, 0.09), STONE = new Color3(0.20, 0.21, 0.24), LEAF = new Color3(0.15, 0.27, 0.15);
  for (const m of s.meshes) {
    const mat = m.material as any; if (!mat || done.has(mat)) continue;
    const id = m.name + ' ' + mat.name; if (GROUNDISH.test(id)) continue;
    const cls = /bark|trunk|terrace|root|bough|timber|beam|plank|wood|fence|post/i.test(id) ? BARK
      : /leaf|leaves|tree|canopy|cypress|orchard|hedge|bush|flower|moss|vine|ivy/i.test(id) ? LEAF
      : /wall|stone|rock|slate|plaster|house|cottage|tower|chimney|arch|pillar|well|retain|kerb|mill|church|bell/i.test(id) ? STONE : null;
    done.add(mat); if (!cls) continue;
    if (mat instanceof PBRMaterial) { mat.metallicF0Factor = 0; mat.specularIntensity = 0; lift(mat.emissiveColor, cls.scale(cls === LEAF ? 1.3 : 1)); if (cls === LEAF) mat.albedoColor = mat.albedoColor.multiply(new Color3(0.95, 1.05, 0.85)); }
    else if (mat instanceof StandardMaterial) { mat.specularColor = Color3.Black(); lift(mat.emissiveColor, cls); }
  }

  // Canopy Gate mover: graceful rustic woven timber-and-living-vine trellis gate (replaces floating caterpillar balls!)
  if (!ww._gatesDressed) {
    ww._gatesDressed = true;
    const g = s.getMeshByName('mover_canopyGate') as Mesh | null;
    if (g && g.getTotalVertices()) {
      g.computeWorldMatrix(true);
      const bi = g.getBoundingInfo().boundingBox, ex = bi.extendSize, sc = g.scaling;
      const hx = ex.x * Math.abs(sc.x), hy = ex.y * Math.abs(sc.y), hz = ex.z * Math.abs(sc.z);
      const wide = hx >= hz, len = wide ? hx : hz;
      g.isVisible = false; // hide raw green box; sculpted woven vine trellis moves with the exact mover node!
      const parts: Mesh[] = [];
      let sd = 913;
      const rr = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      const addCol = (m: Mesh, r: number, gr: number, b: number) => { paintMesh(m, r, gr, b); parts.push(m); };
      // Rustic woven horizontal & vertical timber bough rails
      for (const yy of [-hy * 0.72, 0, hy * 0.72]) {
        const rail = MeshBuilder.CreateBox('cg_r', { width: wide ? len * 2 : 0.14, height: 0.14, depth: wide ? 0.14 : len * 2 }, s);
        rail.position.y = yy; rail.bakeCurrentTransformIntoVertices(); addCol(rail, 0.42, 0.29, 0.18);
      }
      const posts = Math.max(5, Math.round(len * 1.4));
      for (let i = 0; i <= posts; i++) {
        const u = -len + (2 * len * i) / posts;
        const p = MeshBuilder.CreateCylinder('cg_p', { diameter: 0.12, height: hy * 1.9, tessellation: 6 }, s);
        p.position.set(wide ? u : 0, 0, wide ? 0 : u); p.bakeCurrentTransformIntoVertices(); addCol(p, 0.38, 0.26, 0.16);
      }
      // Delicate clusters of organic sunlit emerald leaves woven across the trellis
      for (let i = 0; i < posts * 3; i++) {
        const u = -len * 0.92 + rr() * len * 1.84, yy = (rr() - 0.5) * hy * 1.65;
        const pr = 0.28 + rr() * 0.22;
        const q = MeshBuilder.CreateIcoSphere('cg_lf', { radius: pr, subdivisions: 2, flat: false }, s);
        q.scaling.set(wide ? 1.1 : 0.45, 0.85, wide ? 0.45 : 1.1);
        q.position.set(wide ? u : (rr() - 0.5) * 0.18, yy, wide ? (rr() - 0.5) * 0.18 : u);
        q.bakeCurrentTransformIntoVertices();
        const tt = Math.max(0, Math.min(1, 0.5 + yy / (hy * 2)));
        addCol(q, 0.24 + 0.32 * tt, 0.48 + 0.26 * tt, 0.22 + 0.06 * tt);
      }
      const mg = Mesh.MergeMeshes(parts, true, true);
      if (mg) {
        mg.scaling.set(1 / (sc.x || 1), 1 / (sc.y || 1), 1 / (sc.z || 1));
        const gm = new StandardMaterial('mover_canopyGate_VineMat', s);
        gm.diffuseColor = new Color3(0.92, 0.94, 0.86); gm.specularColor = Color3.Black(); gm.emissiveColor = new Color3(0.11, 0.18, 0.10);
        mg.name = 'mover_canopyGate_Ivy'; mg.material = gm; mg.useVertexColors = true; mg.isPickable = false; mg.receiveShadows = false; mg.parent = g; mg.position.copyFrom(bi.center);
      }
    }
  }

  // Great Bough mover: hide the raw flat beige square cardboard slab and dress BOTH topside & underside with gnarled
  // oak limbs + lush layered sunlit foliage puffs (zero flat beige drywall ceiling on terrace 7!).
  if (!ww._boughDressed) {
    const slab = s.meshes.find((m) => /greatBough/i.test(m.name) && m.getTotalVertices() > 0) as Mesh | undefined;
    if (slab) {
      ww._boughDressed = true;
      slab.isVisible = false; // hidden shadow caster; analytical w.occ & mover motion remain 100% intact!
      const parts: Mesh[] = []; let sd = 17;
      const rr = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
      // Gnarled wooden bough limbs crossing inside the canopy
      for (const [rotY, len, rad] of [[0.15, 9.2, 0.55], [0.85, 7.2, 0.36], [-0.72, 6.8, 0.34]] as [number, number, number][]) {
        const br = MeshBuilder.CreateCylinder('GBBranch', { diameterTop: rad * 0.55, diameterBottom: rad, height: len, tessellation: 8 }, s);
        br.rotation.set(0, rotY, Math.PI / 2); br.position.y = -0.1; br.bakeCurrentTransformIntoVertices();
        paintMesh(br, 0.38, 0.27, 0.17); parts.push(br);
      }
      // Rich layered leafy puffs tucked above the bough deck (never encroaching into Terrace 7 headroom!)
      for (let i = 0; i < 14; i++) {
        const a = i * 2.399, d = 0.7 + 3.0 * Math.sqrt((i + 0.5) / 14), pr = 1.15 + rr() * 0.85;
        const p = MeshBuilder.CreateIcoSphere('GBPuff' + i, { radius: pr, subdivisions: 2, flat: false, updatable: true }, s);
        const pv = p.getVerticesData('position')!, pn: number[] = [], pc: number[] = [], ph = rr() * 9;
        for (let j = 0; j < pv.length; j += 3) {
          const f = 1 + 0.12 * Math.sin(pv[j] / pr * 3 + ph) * Math.sin(pv[j + 1] / pr * 2.6 + ph) * Math.sin(pv[j + 2] / pr * 3.2 + ph);
          pv[j] *= f; pv[j + 1] *= f; pv[j + 2] *= f;
          const l = Math.hypot(pv[j], pv[j + 1], pv[j + 2]) || 1, ny = pv[j + 1] / l, tt = 0.56 + 0.38 * ny;
          pn.push(pv[j] / l, ny, pv[j + 2] / l);
          pc.push(0.32 + 0.38 * tt * tt, 0.52 + 0.30 * tt, 0.28 + 0.08 * tt, 1);
        }
        p.setVerticesData('position', pv); p.setVerticesData('normal', pn); p.setVerticesData('color', pc);
        p.position.set(Math.cos(a) * d, 0.28 + (rr() - 0.5) * 0.35, Math.sin(a) * d);
        p.scaling.y = 0.52; p.bakeCurrentTransformIntoVertices(); parts.push(p);
      }
      const merged = Mesh.MergeMeshes(parts, true, true);
      if (merged) {
        const inv = slab.scaling; merged.scaling.set(1 / (inv.x || 1), 1 / (inv.y || 1), 1 / (inv.z || 1));
        const bm = new StandardMaterial('GreatBough_LeafMat', s);
        bm.diffuseColor = new Color3(0.90, 0.94, 0.86); bm.specularColor = Color3.Black(); bm.emissiveColor = new Color3(0.20, 0.32, 0.19);
        merged.name = 'GreatBough_Leaves'; merged.material = bm; merged.useVertexColors = true; merged.isPickable = false; merged.receiveShadows = false; merged.parent = slab;
      }
    }
  }
}

// ---------------------------------------------------------------- Per-frame look-C upkeep
const WIN_DAY = new Color3(0.06, 0.07, 0.09);
const WIN_DUSK = new Color3(1.18, 0.74, 0.28);
function villageLookC(K: EngineKit, w: WorldInstance, t: number, force = false): void {
  const ww = w as any;
  const antiShade = w.v7 && w.v7.antiSun ? Math.max(0, Math.min(1, w.v7.antiSun.shade || 0)) : 0;
  villageShadowFloor(K, antiShade);
  const dayLen = w.day || 160;
  const fDay = ((t || 0) % (dayLen * 2)) / dayLen;
  const duskAmt = Math.max(antiShade, fDay > 0.72 ? Math.min(1, (fDay - 0.72) / 0.2) : fDay < 0.08 ? Math.min(1, (0.08 - fDay) / 0.08) : 0);
  for (const nm of ['VillageOH_glass', 'VillageArt_glassDark']) {
    const gm = K.scene.getMaterialByName(nm) as StandardMaterial | null;
    if (gm) Color3.LerpToRef(WIN_DAY, WIN_DUSK, duskAmt, gm.emissiveColor);
  }
  const now = typeof performance !== 'undefined' ? performance.now() / 1000 : t;
  if (!force && ww._lookT !== undefined && now - ww._lookT < 0.5) return; ww._lookT = now;
  if (!ww._cloudsDressed) {
    if (dressMovingClouds(K.scene, K) > 0) ww._cloudsDressed = true;
  }
  if (!ww._awningsDressed && ww._sailTex) {
    if (dressMarketAwnings(K.scene, ww._sailTex[0]) > 0) ww._awningsDressed = true;
  }
  if (!ww._gateDoorsDressed && ww._sailTex) {
    if (dressVillageGates(K.scene, ww._sailTex[1]) > 0) ww._gateDoorsDressed = true;
  }
  if (ww._skin) reskinVillagePropKit(K.scene, ww._skin);
}
function prewarmSkins(scene: Scene, skin: Record<string, StandardMaterial>): void {
  for (const m of Object.values(skin)) {
    const d = MeshBuilder.CreateBox('VillageSkinWarm_' + m.name, { size: 0.01 }, scene); d.isPickable = false; d.position.y = -500;
    m.forceCompilationAsync(d).catch(() => {}).finally(() => d.dispose());
  }
}
