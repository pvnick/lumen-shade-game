// Lumen instanced groundcover scatter (grass tufts, wildflowers, pebbles, clover).
// Reusable ES module (pass THREE as parameter, zero external npm dependencies).
//
// Rules enforced:
//   - castShadow = false ALWAYS (never casts misleading shade on puzzles)
//   - receiveShadow = true ONLY on 'high'
//   - NEVER on walkable path / flagstone cells, NEVER on 'W' hazard cells or within 1.2 m, NEVER inside lamp rings (4.5 m)
//   - Deterministic seeded placement snapped to heightfield via sampleHeight/sampleNormal

import { SURFACE, sampleHeight, sampleNormal, sampleSurface } from '../terrain/terrain-gen.js';

export const GROUNDCOVER_BUDGETS = Object.freeze({
  low: {
    cutoff: 52,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 150, minScale: 0.85, maxScale: 1.35, maxSlope: 0.42 },
    ],
  },
  mobile: {
    cutoff: 76,
    wind: false,
    receiveShadow: false,
    layers: [
      { id: 'tuft', packNode: null, cap: 320, minScale: 0.85, maxScale: 1.38, maxSlope: 0.44 },
      { id: 'pebble', packNode: 'Pebble_A', cap: 56, minScale: 0.9, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
    ],
  },
  high: {
    cutoff: 115,
    wind: true,
    receiveShadow: true,
    layers: [
      { id: 'tuft', packNode: null, cap: 620, minScale: 0.85, maxScale: 1.45, maxSlope: 0.45 },
      { id: 'grass_short', packNode: 'Grass_Short', cap: 90, minScale: 0.75, maxScale: 1.15, maxSlope: 0.36 },
      { id: 'clover', packNode: 'Clover', cap: 70, minScale: 0.8, maxScale: 1.25, maxSlope: 0.34, mossBias: true },
      { id: 'flowers', packNode: 'Flowers_A', cap: 55, minScale: 0.65, maxScale: 1.0, maxSlope: 0.30 },
      { id: 'pebble', packNode: 'Pebble_A', cap: 70, minScale: 0.85, maxScale: 1.5, maxSlope: 0.55, edgeBias: true },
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

// Cheap crossed-quad grass tuft (4 tris total, vertex-colored pastel spring meadow blades)
function makeCrossedTuftGeometry(THREE) {
  const pos = [];
  const nor = [];
  const col = [];
  const uvs = [];
  const idx = [];
  const w = 0.42, h = 0.56;
  // Base darker warm sage, tip bright sunlit meadow green
  const cBot = [0.46, 0.60, 0.36];
  const cTop = [0.76, 0.88, 0.56];

  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  // 2 crossed quads (4 tris) keeps mobile/low ultra lean
  for (let k = 0; k < 2; k++) {
    const a = angles[k] + (k === 1 ? Math.PI / 6 : 0);
    const dx = Math.cos(a) * w * 0.5;
    const dz = Math.sin(a) * w * 0.5;
    const b = pos.length / 3;
    pos.push(
      -dx, 0, -dz,
      dx, 0, dz,
      dx * 1.18, h, dz * 1.18,
      -dx * 1.18, h, -dz * 1.18
    );
    // Upward-biased normals so grass tufts stay in the sunlit tier without dark backfaces
    for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
    col.push(...cBot, ...cBot, ...cTop, ...cTop);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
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
    side: THREE.DoubleSide,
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
          float sway = sin(uGcWind * 1.85 + ph) * 0.09 * smoothstep(0.05, 0.55, position.y);
          transformed.x += sway;
          transformed.z += sway * 0.55;` : ''}
          // Soft distance scale-down near cutoff so tufts never pop
          float dCam = length((modelMatrix * vec4(instP, 1.0)).xyz - cameraPosition);
          float vis = 1.0 - smoothstep(uGcCut * 0.78, uGcCut, dCam);
          transformed *= vis;
        #endif`
      );
    };
    mat.customProgramCacheKey = () => `lumenGcTuft_${wind ? 'w' : 's'}_${Math.round(cutoff)}`;
  }
  return { mat, uWind };
}

function makePebbleFallback(THREE) {
  const g = new THREE.DodecahedronGeometry(0.24, 0);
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
      // Pick primary part (keeps instanced scatter to 1 draw call per pack node)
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
  const playRect = meta?.playableRect || [x0 + 20, z0 + 20, x1 - 20, z1 - 20];
  const lamps = meta?.lamps || [];
  const wZones = meta?.wZones || [];
  const edgeMarkers = meta?.edgeMarkers || [];

  // Safety filter: never on path/flagstone, never on/near W hazard zones, never in lamp rings
  const isSafe = (x, z, maxSlope) => {
    if (x < x0 + 2 || x > x1 - 2 || z < z0 + 2 || z > z1 - 2) return false;
    const surf = sampleSurface(terrain, x, z);
    if (surf === SURFACE.PATH || surf === SURFACE.FLAGSTONE) return false;
    // Also reject any point right at y=0 inside the playable envelope (protects wide meadow corridors)
    const y = sampleHeight(terrain, x, z);
    if (
      y <= 0.04 &&
      x >= playRect[0] - 0.5 && x <= playRect[2] + 0.5 &&
      z >= playRect[1] - 0.5 && z <= playRect[3] + 0.5
    ) {
      return false;
    }
    const n = sampleNormal(terrain, x, z);
    if (1 - n[1] > maxSlope) return false;

    for (let i = 0; i < wZones.length; i++) {
      const r = wZones[i];
      if (x >= r[0] - 1.3 && x <= r[2] + 1.3 && z >= r[1] - 1.3 && z <= r[3] + 1.3) return false;
    }
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const dx = x - l.x, dz = z - l.z;
      if (dx * dx + dz * dz < (l.r + 0.35) * (l.r + 0.35)) return false;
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
        // Fallback to crossed tuft if pack node not loaded
        geo = tuftGeo;
        mat = tuftMat;
      }
    } else {
      geo = tuftGeo;
      mat = tuftMat;
    }

    const placements = [];
    const maxAttempts = targetCap * 10;

    // Focus scatter inside the scenic corridor-visible valley (within 32 m of playable rect)
    const minX = Math.max(x0 + 3, playRect[0] - 28);
    const maxX = Math.min(x1 - 3, playRect[2] + 28);
    const minZ = Math.max(z0 + 3, playRect[1] - 16);
    const maxZ = Math.min(z1 - 3, playRect[3] + 24);

    for (let a = 0; a < maxAttempts && placements.length < targetCap; a++) {
      let x, z;
      if (layer.edgeBias && edgeMarkers.length > 0 && rng() < 0.72) {
        const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
        const jitter = (rng() - 0.5) * 3.2;
        const push = 0.6 + rng() * 2.4;
        x = em.x + em.nx * push - em.nz * jitter;
        z = em.z + em.nz * push + em.nx * jitter;
      } else {
        // Slightly denser near the visible bank lips (first 16 m from corridor)
        if (edgeMarkers.length > 0 && rng() < 0.55) {
          const em = edgeMarkers[Math.floor(rng() * edgeMarkers.length)];
          const spread = 1.2 + rng() * 15.0;
          const along = (rng() - 0.5) * 8.0;
          x = em.x + em.nx * spread - em.nz * along;
          z = em.z + em.nz * spread + em.nx * along;
        } else {
          x = minX + rng() * (maxX - minX);
          z = minZ + rng() * (maxZ - minZ);
        }
      }

      if (!isSafe(x, z, layer.maxSlope ?? 0.42)) continue;
      const surf = sampleSurface(terrain, x, z);
      if (layer.mossBias && surf !== SURFACE.MOSS && rng() < 0.65) continue;
      if (layer.id === 'flowers' && surf === SURFACE.BANK) continue;

      const y = sampleHeight(terrain, x, z);
      const n = sampleNormal(terrain, x, z);
      const sc = layer.minScale + rng() * (layer.maxScale - layer.minScale);
      const yaw = rng() * Math.PI * 2;
      placements.push({ x, y, z, n, sc, yaw, surf });
    }

    if (!placements.length) continue;

    const im = new THREE.InstancedMesh(geo, mat, placements.length);
    im.name = `GC_${layer.id}`;
    im.castShadow = false; // ALWAYS false
    im.receiveShadow = budget.receiveShadow;

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const sink = layer.id === 'pebble' ? 0.03 : 0.05;
      P.set(p.x, p.y - sink, p.z);
      // Gentle tilt toward terrain slope (35%) so tufts stay mostly upright like real grass
      N.set(p.n[0] * 0.35, 1, p.n[2] * 0.35).normalize();
      QTilt.setFromUnitVectors(UP, N);
      QYaw.setFromAxisAngle(UP, p.yaw);
      Q.copy(QTilt).multiply(QYaw);
      S.set(p.sc, p.sc * (0.85 + rng() * 0.3), p.sc);
      M.compose(P, Q, S);
      if (localMat) M.multiply(localMat);
      im.setMatrixAt(i, M);

      // Subtle pastel color tinting on crossed tufts (no instance colors on textured GLBs unless needed)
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
