// Level 1 "First Light" — Grounded Dawn Meadow Valley World Instance.
// Reusable pattern for L2-L8: biome params, lighting theme, per-beat tutorial landmarks & dressing,
// groundcover, skyline, three-act Evil Sun timeline, and L1 VFX polish.

import {
  BIOME_PRESETS,
  heightfieldFromGrid,
  buildTerrainMesh,
  loadGroundTextures,
  makeGroundMaterial,
  sampleHeight,
} from '../../terrain/terrain-gen.js';
import { buildGroundcover } from '../groundcover.js';
import { buildSkyline } from '../skyline.js';
import { placeCluster } from '../dressing.js';
import {
  L1_ACT_TRIGGERS,
  L1_ACTS_SPEC,
  computeL1Progress,
  evalL1Acts,
  applyL1Acts,
} from './acts.js';

// Dawn Meadow lighting theme for L1 (Act 1 baseline, graded dynamically by acts.js)
export const L1_THEME = Object.freeze({
  skyTop: 0x4c88c4,
  skyHor: 0xffe4c2,
  skyMix: 0.54,
  fog: 0xc6dfd2,
  fogMix: 0.52,
  fogNear: 78,
  fogFar: 275,
  hemi: 1.02,
  sun: 1.06,
});

export const L1_BIOME = Object.freeze({
  ...BIOME_PRESETS['dawn-meadow'],
  id: 'dawn-meadow',
});

// Per-beat tutorial dressing & landmark plan (local coords relative to [OX, OZ]).
// Keyed to LD's 7 tutorial beats + final combine puzzle; overrideable via opts.ldSpec.
export const L1_BEATS = [
  {
    id: 'beat1_move',
    order: 1,
    mechanic: 'Move',
    room: 'r1_spine',
    focusLocal: [0, 12],
    lookAtLocal: [0, 32],
    goalSightline: 'Warm cottage yard & valley path invite Foto forward along the sunlit dawn corridor.',
    clusters: [
      { preset: 'cottage-yard', lx: -15.5, lz: 10, yaw: 0.25, scale: 1.05, seed: 101 },
      { preset: 'fence-run', lx: -5.4, lz: 15, yaw: 0.0, scale: 1.0, seed: 102 },
      { preset: 'path-edge-stones', lx: -3.2, lz: 10, yaw: 0.0, scale: 0.95, seed: 103 },
      { preset: 'oak-grove', lx: 15.5, lz: 16, yaw: 0.6, scale: 1.05, seed: 104 },
      { preset: 'meadow-rocks', lx: -9.5, lz: -5, yaw: 0.4, scale: 0.9, seed: 105 },
    ],
  },
  {
    id: 'beat2_jump',
    order: 2,
    mechanic: 'Jump',
    room: 'r1_spine',
    focusLocal: [0, 30],
    lookAtLocal: [0, 52],
    goalSightline: 'Standing shrine stones mark the Spine midpoint while the east stone wall casts clean morning shade.',
    clusters: [
      { preset: 'shrine-stones', lx: -7.5, lz: 32, yaw: 0.2, scale: 1.0, seed: 201 },
      { preset: 'path-edge-stones', lx: -3.3, lz: 30, yaw: 0.0, scale: 0.95, seed: 202 },
      { preset: 'hedgerow-bank', lx: -6.8, lz: 42, yaw: 0.08, scale: 0.95, seed: 203 },
      { preset: 'meadow-rocks', lx: 12.5, lz: 36, yaw: -0.3, scale: 1.0, seed: 204 },
    ],
  },
  {
    id: 'beat3_interact',
    order: 3,
    mechanic: 'Interact',
    room: 'r1_spine',
    focusLocal: [0, 48],
    lookAtLocal: [1.4, 56],
    goalSightline: 'Heroic lone oak on the west knoll draws the eye straight to Hedgegate Lamp.',
    clusters: [
      { preset: 'lone-oak-landmark', lx: -12.5, lz: 54, yaw: 0.35, scale: 1.1, seed: 301 },
      { preset: 'meadow-rocks', lx: 9.2, lz: 49, yaw: 0.5, scale: 0.95, seed: 302 },
    ],
  },
  {
    id: 'beat4_lamps',
    order: 4,
    mechanic: 'Lamps & Rekindling',
    room: 'r2_hedges',
    focusLocal: [0, 56],
    lookAtLocal: [0, 76],
    goalSightline: 'Flagstone lamp plaza opens into the wide meadow clearing ahead.',
    clusters: [
      { preset: 'path-edge-stones', lx: -6.8, lz: 61, yaw: 0.45, scale: 0.95, seed: 401 },
      { preset: 'path-edge-stones', lx: 7.4, lz: 61, yaw: -0.45, scale: 0.95, seed: 402 },
    ],
  },
  {
    id: 'beat5_shade_drain',
    order: 5,
    mechanic: 'Shade Drain',
    room: 'r2_hedges',
    focusLocal: [0, 66],
    lookAtLocal: [0, 88],
    goalSightline: 'Uncluttered sunlit meadow floor contrasts sharply with cool shade and dark umbral bands.',
    clusters: [
      { preset: 'hedgerow-bank', lx: -14.8, lz: 74, yaw: 0.0, scale: 1.0, seed: 501 },
      { preset: 'hedgerow-bank', lx: 14.8, lz: 74, yaw: Math.PI, scale: 1.0, seed: 502 },
    ],
  },
  {
    id: 'beat6_shade_maze',
    order: 6,
    mechanic: 'Shade-Maze (W) Walls',
    room: 'r2_hedges',
    focusLocal: [-4, 84],
    lookAtLocal: [0, 114],
    goalSightline: 'Wide flanking groves sit well behind the banks so the two umbral W walls read cleanly 3 s ahead.',
    clusters: [
      { preset: 'oak-grove', lx: -21.0, lz: 96, yaw: 0.4, scale: 1.05, seed: 601 },
      { preset: 'oak-grove', lx: 20.5, lz: 90, yaw: -0.5, scale: 1.05, seed: 602 },
      { preset: 'shrine-stones', lx: -13.5, lz: 112, yaw: -0.25, scale: 0.95, seed: 603 },
      { preset: 'meadow-rocks', lx: 13.5, lz: 112, yaw: 0.4, scale: 0.95, seed: 604 },
    ],
  },
  {
    id: 'beat7_moving_shade',
    order: 7,
    mechanic: 'Moving Shade (Clouds) & Evening Tunnel',
    room: 'r3_meadow',
    focusLocal: [0, 132],
    lookAtLocal: [0, 178],
    goalSightline: 'Open sky runway for drifting clouds, distant east hillside cottage, and open western sunset overlook at the tunnel.',
    clusters: [
      { preset: 'path-edge-stones', lx: -8.2, lz: 136, yaw: 0.0, scale: 0.95, seed: 701 },
      { preset: 'path-edge-stones', lx: 8.2, lz: 152, yaw: 0.0, scale: 0.95, seed: 702 },
      { preset: 'cottage-yard', lx: 19.5, lz: 154, yaw: -1.35, scale: 1.0, seed: 703 },
      { preset: 'lone-oak-landmark', lx: -17.5, lz: 164, yaw: 0.2, scale: 1.15, seed: 704 },
      { preset: 'hedgerow-bank', lx: -10.5, lz: 184, yaw: 0.2, scale: 0.95, seed: 705 },
      { preset: 'meadow-rocks', lx: 11.0, lz: 184, yaw: -0.3, scale: 0.95, seed: 706 },
      // Evening tunnel (r4_ledge): carved into east hillside, open west valley for sunset light
      { preset: 'oak-grove', lx: 14.5, lz: 206, yaw: 0.3, scale: 1.05, seed: 707 },
      { preset: 'hedgerow-bank', lx: 8.5, lz: 224, yaw: 0.0, scale: 0.92, seed: 708 },
      { preset: 'meadow-rocks', lx: -15.5, lz: 212, yaw: 0.6, scale: 0.85, seed: 709 },
    ],
  },
  {
    id: 'beat8_combine',
    order: 8,
    mechanic: 'Combined Puzzle (Two Suns & Cloud Lanes)',
    room: 'r5_bloom',
    focusLocal: [0, 244],
    lookAtLocal: [0, 306],
    goalSightline: 'Twin standing stones frame Bloom Lamp; distant sanctuary ridge & glowing First Bloom anchor the horizon.',
    clusters: [
      { preset: 'shrine-stones', lx: -14.5, lz: 252, yaw: 0.35, scale: 1.05, seed: 801 },
      { preset: 'shrine-stones', lx: 14.5, lz: 252, yaw: -0.35, scale: 1.05, seed: 802 },
      { preset: 'oak-grove', lx: -22.0, lz: 280, yaw: 0.2, scale: 1.1, seed: 803 },
      { preset: 'oak-grove', lx: 22.0, lz: 276, yaw: -0.4, scale: 1.1, seed: 804 },
      { preset: 'hedgerow-bank', lx: -14.8, lz: 296, yaw: 0.15, scale: 0.95, seed: 805 },
      { preset: 'hedgerow-bank', lx: 14.8, lz: 296, yaw: -0.15, scale: 0.95, seed: 806 },
      // Sanctuary amphitheatre behind First Bloom (z = 308)
      { preset: 'lone-oak-landmark', lx: -11.5, lz: 318, yaw: 0.3, scale: 1.2, seed: 807 },
      { preset: 'lone-oak-landmark', lx: 11.5, lz: 318, yaw: -0.3, scale: 1.15, seed: 808 },
      { preset: 'shrine-stones', lx: 0.0, lz: 321, yaw: 0.0, scale: 1.15, seed: 809 },
    ],
  },
];

// Subtle L1 VFX polish (tames blown-out lamp halos & adds gentle First Bloom ground aura)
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
      l._l1BaseIntensity = l.name === 'Dawn Shrine' ? 6.2 : 7.0;
      l.light.intensity = l._l1BaseIntensity;
    }
    if (l.group) {
      l.group.traverse(o => {
        if (o.isSprite && o.material) {
          // Tame giant clipped white halo (especially visible on Low preset without bloom composer)
          o.scale.setScalar(l.name === 'Dawn Shrine' ? 1.75 : 1.55);
          o.material.opacity = isLow ? 0.14 : 0.25;
        }
      });
    }
  }
}

// Build grounded Level 1 world inside levels-v7.js extraBuild(K, w, B)
export function buildWorld(K, w, B, opts = {}) {
  const { THREE } = K;
  const quality = opts.quality || K.rawQuality || (typeof window !== 'undefined' && window.__game?.quality) || K.quality || 'high';
  const def = opts.def || w.def;
  const OX = B?.OX ?? def?.origin?.[0] ?? 21000;
  const OZ = B?.OZ ?? def?.origin?.[1] ?? 0;

  // 1) Generate exact heightfield + bounds + metadata from v7 grid (+ optional LD JSON spec)
  const gridSpec = {
    rows: opts.rows || def?._rows || [],
    origin: [OX, OZ],
    rooms: def?.rooms || [],
    extraWalls: def?.walls || opts.extraWalls || [],
    tunnelOpenWest: opts.tunnelOpenWest ?? true,
    pitChars: opts.pitChars || '',
  };
  const { terrain, bounds, meta } = heightfieldFromGrid(gridSpec, L1_BIOME, {
    ldSpec: opts.ldSpec || null,
    seed: opts.seed ?? 1071,
  });

  // Expose engine terrain + bounds + meta on world object for coder/engine collision hookup
  w.terrain = terrain;
  w.terrainBounds = bounds;
  w.terrainMeta = meta;

  // 2) Load tileable WebP ground textures & create slope-aware splat material
  const texBase = opts.texBase || 'assets/worlds/tex/';
  const groundTex = loadGroundTextures(THREE, texBase, quality);
  const groundMat = makeGroundMaterial(THREE, groundTex, L1_BIOME, quality);

  // CRITICAL: pass every terrain material to K.v7EvilTint.patch() so evil-sun tint works on terrain
  if (K.v7EvilTint) K.v7EvilTint.patch(groundMat);

  // 3) Build exact heightfield mesh (no y offset, not a collider) + far skirt ring
  const builtTerrain = buildTerrainMesh(THREE, terrain, {
    biome: L1_BIOME,
    material: groundMat,
    quality,
    seed: opts.seed ?? 1071,
  });
  w.group.add(builtTerrain.terrainMesh);
  w.group.add(builtTerrain.skirtMesh);

  // 4) Per-biome dawn meadow skyline (3 concentric pastel rings, 1 draw call, < 3.5k tris)
  const centerX = OX;
  const centerZ = OZ + 156;
  const skyline = buildSkyline(THREE, {
    biome: 'dawn-meadow',
    center: [centerX, centerZ],
    fogColor: L1_THEME.fog,
    quality,
  });
  w.group.add(skyline.mesh);

  // 5) Groundcover instanced scatter (strictly off paths, W zones, and lamp rings)
  const groundcover = buildGroundcover(THREE, terrain, meta, {
    quality,
    lib: K.lib,
    seed: 4201,
  });
  w.group.add(groundcover.group);

  // 6) Per-beat set-dressing & guiding landmarks snapped to heightfield
  const playRect = meta.playableRect;
  const isBlocked = (px, pz, r = 0.8) => {
    // Reject anything touching walkable floor (y <= 0.05 inside playable corridor)
    const h = sampleHeight(terrain, px, pz);
    if (
      h <= 0.08 &&
      px >= playRect[0] - r - 0.6 && px <= playRect[2] + r + 0.6 &&
      pz >= playRect[1] - r - 0.6 && pz <= playRect[3] + r + 0.6
    ) {
      return true;
    }
    // Keep clear of W hazard zones (+2.2 m margin)
    for (const wz of meta.wZones) {
      if (px >= wz[0] - 2.2 - r && px <= wz[2] + 2.2 + r && pz >= wz[1] - 2.2 - r && pz <= wz[3] + 2.2 + r) {
        return true;
      }
    }
    // Keep clear of lamp ward circles (+0.5 m margin)
    for (const lp of meta.lamps) {
      const dx = px - lp.x, dz = pz - lp.z;
      if (dx * dx + dz * dz < (lp.r + 0.5 + r) * (lp.r + 0.5 + r)) return true;
    }
    return false;
  };

  const sampleH = (x, z) => sampleHeight(terrain, x, z);
  const beats = opts.ldSpec?.beats || L1_BEATS;
  let dressingPlaced = 0;
  for (const beat of beats) {
    for (const cl of (beat.clusters || [])) {
      const wx = OX + cl.lx;
      const wz = OZ + cl.lz;
      const res = placeCluster(K, cl.preset, wx, wz, cl.seed ?? 1, sampleH, {
        quality,
        yaw: cl.yaw ?? 0,
        scale: cl.scale ?? 1.0,
        isBlocked,
      });
      dressingPlaced += res.length;
    }
  }

  // 7) Subtle glowing sanctuary halo beneath First Bloom goal (1 cheap additive disc)
  if (meta.goalPos) {
    const [gx, gz] = meta.goalPos;
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe49a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloGeo = new THREE.CircleGeometry(3.8, 32);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.name = 'FirstBloomHalo';
    haloMesh.position.set(gx, 0.05, gz);
    haloMesh.renderOrder = 3;
    w.group.add(haloMesh);
  }

  // 8) Three-act Evil Sun runtime controller
  const actCtx = {
    _csDir: new THREE.Vector3(),
    lastState: evalL1Acts(THREE, 0, 0),
    triggers: { ...L1_ACT_TRIGGERS, ...(opts.ldSpec?.actTriggers || {}) },
  };

  const worldHandle = {
    terrain,
    bounds,
    meta,
    beats,
    terrainMesh: builtTerrain.terrainMesh,
    skirtMesh: builtTerrain.skirtMesh,
    groundMat,
    skyline,
    groundcover,
    actsSpec: L1_ACTS_SPEC,
    get actState() { return actCtx.lastState; },

    // Called per frame from levels-v7 tick(w, K, dt, t)
    tick(dt, t) {
      polishL1Lamps(K, w, quality);
      // Keep lamp PointLight pulse gentle (overrides main.js 16+1.5*sin loop via post-step or hook)
      for (const l of (w.lamps || [])) {
        if (l.light && l._l1BaseIntensity != null) {
          l.light.intensity = l._l1BaseIntensity + Math.sin((K.animT || 0) * 5 + l.pos.x) * 0.55;
        }
      }
      groundcover.update(dt);
    },

    // Called from updateSky() after base sky/fog/hemi/sun & liftShade are computed
    applySky(skyCtx) {
      const lastLampLit = !!(skyCtx.checkpoint && skyCtx.checkpoint.name === 'Bloom Lamp');
      const prog = computeL1Progress(K.P?.pos, {
        oz: OZ,
        triggers: actCtx.triggers,
        lastLampLit,
      });
      const st = evalL1Acts(THREE, prog.progress, prog.pushback);
      actCtx.lastState = st;
      applyL1Acts(THREE, {
        theme: w.theme,
        skyU: skyCtx.skyU,
        fog: skyCtx.fog,
        hemi: skyCtx.hemi,
        sun: skyCtx.sun,
        skyline,
        counterSun: skyCtx.counterSun,
        camera: K.camera,
        sunDir: K.sunDir,
        _csDir: actCtx._csDir,
      }, st);
      return st;
    },

    stats: {
      quality,
      terrain: builtTerrain.stats,
      skyline: skyline.stats,
      groundcover: groundcover.stats,
      dressingPlaced,
    },
  };

  w._groundedWorld = worldHandle;
  return worldHandle;
}
