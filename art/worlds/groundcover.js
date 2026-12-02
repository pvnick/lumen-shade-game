// Lumen instanced groundcover scatter (grass tufts, Grass_Short, Grass_Tall, wildflowers, pebbles, clover).
// Reusable ES module (pass THREE as parameter, zero external npm dependencies).
//
// Rules enforced (ART-L1.md + CODER-L1.md):
//   - castShadow = false ALWAYS (never casts misleading shade on puzzles)
//   - receiveShadow = true ONLY on 'high'
//   - NEVER on walkable PATH / FLAGSTONE cells, NEVER on 'W' hazard cells or within 1.6 m,
//     NEVER inside lamp rings (4.5 m), NEVER colliding with gameplay walls or interactables
//   - Act-aware density for L1: lush meadow & brook in Act 1, thinning near umbral hedges in Act 2, sparse in Act 3
//   - Deterministic seeded placement snapped to exact heightfield via sampleHeight/sampleNormal

import { SURFACE, sampleHeight, sampleNormal, sampleSurface } from '../terrain/terrain-gen.js';

export const GROUNDCOVER_BUDGETS = Object.freeze({
  low: {
    cutoff: 52,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 160, minScale: 0.85, maxScale: 1.35, maxSlope: 0.38 },
    ],
  },
  mobile: {
    cutoff: 78,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 340, minScale: 0.85, maxScale: 1.40, maxSlope: 0.40 },
      { id: 'pebble', packNode: 'Pebble_A', cap: 56, minScale: 0.9, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
    ],
  },
  high: {
    cutoff: 115,
    wind: true,
    receiveShadow: true,
    layers: [
      { id: 'tuft', packNode: null, cap: 580, minScale: 0.85, maxScale: 1.45, maxSlope: 0.42 },
      { id: 'grass_short', packNode: 'Grass_Short', cap: 110, minScale: 0.72, maxScale: 1.12, maxSlope: 0.34 },
      { id: 'grass_tall', packNode: 'Grass_Tall', cap: 65, minScale: 0.65, maxScale: 0.98, maxSlope: 0.32, act1Bias: true },
      { id: 'clover', packNode: 'Clover', cap: 60, minScale: 0.78, maxScale: 1.20, maxSlope: 0.34, mossBias: true },
      { id: 'pebble', packNode: 'Pebble_A', cap: 68, minScale: 0.85, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
    ],
  },
});

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToSegSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  if (l2 < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  const cx = ax + dx * t, cz = az + dz * t;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

// Graceful 4-blade tapered spring-meadow grass tuft (8 tiny tris total, double-faced FrontSide with UP normals
// so directional light NEVER turns backfaces black like Three.js DoubleSide MeshLambertMaterial does).
function makeCrossedTuftGeometry(THREE) {
  const pos = [];
  const nor = [];
  const col = [];
  const uvs = [];
  const idx = [];
  // Warm spring meadow base -> bright sunlit pastel tip (matches meadow_grass.webp)
  const cBot = [0.46, 0.59, 0.34];
  const cTip = [0.76, 0.87, 0.54];

  const blades = [
    { ang: 0.15, w: 0.11, h: 0.44, lean: 0.12, ox: -0.04, oz: 0.02 },
    { ang: 1.72, w: 0.10, h: 0.38, lean: 0.10, ox: 0.05, oz: -0.03 },
    { ang: 3.25, w: 0.11, h: 0.48, lean: 0.14, ox: 0.02, oz: 0.05 },
    { ang: 4.82, w: 0.09, h: 0.33, lean: 0.09, ox: -0.05, oz: -0.04 },
  ];

  for (const bl of blades) {
    const ca = Math.cos(bl.ang), sa = Math.sin(bl.ang);
    const dx = -sa * bl.w * 0.5, dz = ca * bl.w * 0.5;
    const tipX = bl.ox + ca * bl.lean;
    const tipZ = bl.oz + sa * bl.lean;
    // Front face & back face both get normal (0, 1, 0) so grass stays softly lit from every viewing angle
    const b = pos.length / 3;
    pos.push(
      bl.ox - dx, 0, bl.oz - dz,
      bl.ox + dx, 0, bl.oz + dz,
      tipX, bl.h, tipZ
    );
    nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    col.push(...cBot, ...cBot, ...cTip);
    uvs.push(0, 0, 1, 0, 0.5, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function makeTuftMaterial(THREE, wind, windUniform, cutoff) {
  const uWind = windUniform || { value: 0 };
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.FrontSide,
  });
  if (wind || cutoff > 0) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uGcWind = uWind;
      sh.uniforms.uGcCut = { value: cutoff };
      sh.vertexShader = `uniform float uGcWind;\nuniform float uGcCut;\n` + sh.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instP = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          ${wind ? `
          float ph = instP.x * 0.37 + instP.z * 0.29;
          float sway = sin(uGcWind * 1.85 + ph) * 0.085 * smoothstep(0.05, 0.55, position.y);
          transformed.x += sway;
          transformed.z += sway * 0.55;` : ''}
          float dCam = length((modelMatrix * vec4(instP, 1.0)).xyz - cameraPosition);
          float vis = 1.0 - smoothstep(uGcCut * 0.78, uGcCut, dCam);
          transformed *= vis;
        #endif`
      );
    };
    mat.customProgramCacheKey = () => `lumenGcTuft2_${wind ? 'w' : 's'}_${Math.round(cutoff)}`;
  }
  return { mat, uWind };
}

function makePebbleFallback(THREE) {
  const g = new THREE.DodecahedronGeometry(0.22, 0);
  g.scale(1.2, 0.42, 0.95);
  g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: 0xc2bcb0 });
  return { geometry: g, material: mat };
}

// Extract single-part geometry + material from an AssetLib node if available
export function extractPackGeometry(THREE, lib, nodeName) {
  if (!lib || !lib.has || !lib.has(nodeName)) return null;
  try {
    const parts = typeof lib._parts === 'function' ? lib._parts(nodeName) : null;
    if (parts && parts.length > 0) {
      const p = parts[0];
      return { geometry: p.geo, material: p.mat, local: p.local };
    }
    const src = lib.nodes && lib.nodes.get(nodeName);
    if (!src) return null;
    let found = null;
    src.traverse(m => {
      if (!found && m.isMesh) found = { geometry: m.geometry, material: Array.isArray(m.material) ? m.material[0] : m.material };
    });
    return found;
  } catch (_) {
    return null;
  }
}

export function buildGroundcover(THREE, terrain, meta, opts = {}) {
  const quality = opts.quality || 'high';
  const budget = GROUNDCOVER_BUDGETS[quality] || GROUNDCOVER_BUDGETS.high;
  const seed = opts.seed ?? 4201;
  const rng = mulberry32(seed);
  const densityScale = opts.densityScale ?? 1.0;

  const getGeometry = opts.getGeometry || (name => extractPackGeometry(THREE, opts.lib, name));

  const group = new THREE.Group();
  group.name = `Groundcover_${quality}`;

  const [x0, z0] = terrain.origin;
  const [nx, nz] = terrain.size;
  const x1 = x0 + nx * terrain.res;
  const z1 = z0 + nz * terrain.res;
  const [OX, OZ] = terrain.levelOrigin || [(x0 + x1) * 0.5, z0 + 10];
  const playRect = meta?.playableRect || [x0 + 16, z0 + 10, x1 - 16, z1 - 10];
  const lamps = meta?.lamps || [];
  const wZones = meta?.wZones || [];
  const wallSegs = meta?.wallSegs || [];
  const acts = meta?.acts || [];
  const edgeMarkers = meta?.edgeMarkers || [];
  const isLdSpec = meta?.source === 'ld-json';

  // Safety filter: never on path/flagstone, never on/near W hazard zones, never in lamp rings,
  // never inside gameplay wall footprints, never blocking First Bloom central sight axis with tall grass.
  const isSafe = (x, z, layer) => {
    const maxSlope = layer.maxSlope ?? 0.40;
    if (x < x0 + 2 || x > x1 - 2 || z < z0 + 2 || z > z1 - 2) return false;
    const surf = sampleSurface(terrain, x, z);
    if (surf === SURFACE.PATH || surf === SURFACE.FLAGSTONE) return false;

    // Legacy grid fallback: protect flat y=0 corridors when not using ld-json
    if (!isLdSpec) {
      const y = sampleHeight(terrain, x, z);
      if (
        y <= 0.04 &&
        x >= playRect[0] - 0.5 && x <= playRect[2] + 0.5 &&
        z >= playRect[1] - 0.5 && z <= playRect[3] + 0.5
      ) {
        return false;
      }
    }

    const n = sampleNormal(terrain, x, z);
    if (1 - n[1] > maxSlope) return false;

    // Keep tall grass off the central First Bloom sight-line corridor (|lx| < 4.5)
    const lx = x - OX, lz = z - OZ;
    if (layer.id === 'grass_tall' && Math.abs(lx) < 4.8) return false;

    // Keep strict margin around umbral W zones (and thin grass smoothly nearby in Act 2-3)
    for (let i = 0; i < wZones.length; i++) {
      const r = wZones[i];
      if (x >= r[0] - 1.7 && x <= r[2] + 1.7 && z >= r[1] - 1.7 && z <= r[3] + 1.7) return false;
      if (layer.id !== 'pebble' && x >= r[0] - 4.2 && x <= r[2] + 4.2 && z >= r[1] - 4.2 && z <= r[3] + 4.2) {
        if (rng() < 0.72) return false; // grass thins near umbral hedges (ART-L1.md)
      }
    }
    // Keep lamp wards clean
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const dx = x - l.x, dz = z - l.z;
      const rad = (l.r ?? 4.5) + 0.35;
      if (dx * dx + dz * dz < rad * rad) return false;
    }
    // Keep interactable pads clean
    for (let i = 0; i < acts.length; i++) {
      const a = acts[i];
      if (Math.hypot(x - a.wx, z - a.wz) < 2.2) return false;
    }
    // Keep gameplay wall segments clear
    for (let i = 0; i < wallSegs.length; i++) {
      const ws = wallSegs[i];
      if (ws.id === 'westEscarpment') continue;
      const pad = (ws.thick ?? 1.6) * 0.5 + 1.1;
      if (distToSegSq(x, z, ws.ax, ws.az, ws.bx, ws.bz) < pad * pad) return false;
    }

    // Act-based density shaping for L1 (ART-L1.md):
    // Act 1 (z=0..86): dense meadow & brook; Act 2 (86..206): medium/thinning; Act 3 (206..264): sparse rocky
    if (isLdSpec && layer.id !== 'pebble') {
      if (layer.act1Bias && lz > 95 && rng() < 0.78) return false;
      if (lz > 206 && rng() < 0.58) return false;
      else if (lz > 136 && rng() < 0.34) return false;
    }
    return true;
  };

  const tuftGeo = makeCrossedTuftGeometry(THREE);
  const { mat: tuftMat, uWind } = makeTuftMaterial(THREE, budget.wind, opts.windUniform, budget.cutoff);

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const QYaw = new THREE.Quaternion();
  const QTilt = new THREE.Quaternion();
  const P = new THREE.Vector3();
  const S = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const N = new THREE.Vector3();
  const C = new THREE.Color();

  const statsByType = {};
  let totalCalls = 0, totalTris = 0, totalInstances = 0;

  for (const layer of budget.layers) {
    const targetCap = Math.max(0, Math.round(layer.cap * densityScale));
    if (targetCap === 0) continue;

    let geo = null, mat = null, localMat = null;
    if (layer.packNode) {
      const res = getGeometry(layer.packNode);
      if (res && res.geometry && res.material) {
        geo = res.geometry;
        mat = res.material;
        localMat = res.local || null;
      } else if (layer.id === 'pebble') {
        const fb = makePebbleFallback(THREE);
        geo = fb.geometry;
        mat = fb.material;
      } else {
        geo = tuftGeo;
        mat = tuftMat;
      }
    } else {
      geo = tuftGeo;
      mat = tuftMat;
    }

    const placements = [];
    const maxAttempts = targetCap * 14;

    // Focus scatter inside the scenic corridor-visible valley (within 24 m of playable rect)
    const minX = Math.max(x0 + 3, playRect[0] - 24);
    const maxX = Math.min(x1 - 3, playRect[2] + 24);
    const minZ = Math.max(z0 + 3, playRect[1] - 8);
    const maxZ = Math.min(z1 - 3, playRect[3] + 10);

    for (let a = 0; a < maxAttempts && placements.length < targetCap; a++) {
      let x, z;
      if (layer.edgeBias && edgeMarkers.length > 0 && rng() < 0.72) {
        const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
        const jitter = (rng() - 0.5) * 3.2;
        const push = (rng() - 0.25) * 2.2;
        x = em.x + em.nx * push - em.nz * jitter;
        z = em.z + em.nz * push + em.nx * jitter;
      } else if (layer.act1Bias && rng() < 0.65) {
        // Dense meadow & brook margins in Act 1
        x = OX + (rng() * 2 - 1) * 22;
        z = OZ + 2 + rng() * 82;
      } else if (edgeMarkers.length > 0 && rng() < 0.52) {
        const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
        const spread = -3.0 + rng() * 16.0;
        const along = (rng() - 0.5) * 8.0;
        x = em.x + em.nx * spread - em.nz * along;
        z = em.z + em.nz * spread + em.nx * along;
      } else {
        x = minX + rng() * (maxX - minX);
        z = minZ + rng() * (maxZ - minZ);
      }

      if (!isSafe(x, z, layer)) continue;
      const surf = sampleSurface(terrain, x, z);
      if (layer.mossBias && surf !== SURFACE.MOSS && rng() < 0.62) continue;
      if (layer.id === 'grass_tall' && surf === SURFACE.BANK) continue;

      const y = sampleHeight(terrain, x, z);
      const n = sampleNormal(terrain, x, z);
      const sc = layer.minScale + rng() * (layer.maxScale - layer.minScale);
      const yaw = rng() * Math.PI * 2;
      placements.push({ x, y, z, n, sc, yaw, surf });
    }

    if (!placements.length) continue;

    const im = new THREE.InstancedMesh(geo, mat, placements.length);
    im.name = `GC_${layer.id}`;
    im.castShadow = false; // ALWAYS false (no misleading puzzle shade)
    im.receiveShadow = budget.receiveShadow;

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const sink = layer.id === 'pebble' ? 0.04 : 0.06;
      P.set(p.x, p.y - sink, p.z);
      N.set(p.n[0] * 0.35, 1, p.n[2] * 0.35).normalize();
      QTilt.setFromUnitVectors(UP, N);
      QYaw.setFromAxisAngle(UP, p.yaw);
      Q.copy(QTilt).multiply(QYaw);
      S.set(p.sc, p.sc * (0.85 + rng() * 0.3), p.sc);
      M.compose(P, Q, S);
      if (localMat) M.multiply(localMat);
      im.setMatrixAt(i, M);

      if (!layer.packNode) {
        if (p.surf === SURFACE.MOSS) C.setHSL(0.35 + rng() * 0.04, 0.28, 0.72 + rng() * 0.08);
        else C.setHSL(0.24 + rng() * 0.05, 0.34, 0.78 + rng() * 0.10);
        im.setColorAt(i, C);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.frustumCulled = false;
    group.add(im);

    const triPer = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    const layerTris = Math.round(triPer * placements.length);
    statsByType[layer.id] = {
      packNode: layer.packNode || 'crossed-quad',
      instances: placements.length,
      tris: layerTris,
      calls: 1,
    };
    totalCalls += 1;
    totalTris += layerTris;
    totalInstances += placements.length;
  }

  return {
    group,
    update(dt) {
      if (budget.wind && !opts.windUniform) uWind.value += dt;
    },
    stats: {
      quality,
      calls: totalCalls,
      tris: totalTris,
      instances: totalInstances,
      cutoff: budget.cutoff,
      byType: statsByType,
    },
  };
}
