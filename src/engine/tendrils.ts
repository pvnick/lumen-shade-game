// Living Object-Shadow Creep & Searing Anti-Sun Burn Ground Shader (Babylon.js + TypeScript).
// Shade originates EXCLUSIVELY from physical world objects (trees, pink bushes, rocks, cottages, walls, fences, clouds):
//   1. Under Regular Sun: when Foto lingers slowly near object shadows, those shadows extend dark wispy fingers toward Foto.
//   2. Under Anti-Sun dominance (uAnti > 0.25): every real object's cast shadow on the ground IGNITES with pulsing
//      crimson-amethyst scorch veins (SEARING BURN — 3x faster damage!), visually telegraphing deadly double-shade zones!
//   3. Golden Lamps cleanly repel both creeping shade and searing burn right at the Lamp ward ring.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Vector3, Vector4 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, lerp } from '../core/math.js';
import type { Occluder } from '../types/index.js';

const GRID_N = 34; // 34x34 terrain-conformed ground sheet (1 draw call)
const SHEET_HALF = 12.2;

Effect.ShadersStore['lumenShadeCreepVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vWorld;
void main(void) {
  vWorld = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenShadeCreepFragmentShader'] = /* glsl */ `
precision highp float;
varying vec3 vWorld;

uniform vec3 uFoto;
uniform float uTime;
uniform float uCreep;
uniform float uAnti;
uniform vec4 uLamp;   // (lx, lz, radius, hasLamp)
uniform vec4 uSrc0;   // (sx, sz, weight, baseRadius) real object shadow source 0
uniform vec4 uSrc1;   // real object shadow source 1
uniform vec4 uSrc2;   // real object shadow source 2
uniform vec4 uSrc3;   // real object shadow source 3

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += a * noise2(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

// Returns living creeping shadow intensity extending strictly from the real object's shadow toward Foto.
// (Exact-shape Searing Burn footprints are rendered across the whole valley by the 60 FPS terrain shader!)
float evalObjectCreep(vec2 p, vec2 foto, vec4 src, float creep, float t) {
  if (src.z <= 0.005 || creep <= 0.005) return 0.0;
  vec2 a = src.xy;
  float baseR = max(src.w, 0.65);
  vec2 ab = foto - a;
  float segLen = max(length(ab), 0.35);
  vec2 dir = ab / segLen;
  vec2 perp = vec2(-dir.y, dir.x);

  vec2 ap = p - a;
  float along = dot(ap, dir);
  float lat = dot(ap, perp);
  float u = along / segLen;

  float flow1 = fbm2(p * 0.48 - dir * (t * 0.68));
  float flow2 = fbm2(p * 1.18 - dir * (t * 1.12) + vec2(flow1 * 1.35, -flow1 * 1.05));
  float warp = (flow1 - 0.5) * 1.25 + (flow2 - 0.5) * 0.50;

  float latWarped = lat + warp * mix(0.25, 0.95, clamp(u, 0.0, 1.0));
  float fingerWave = sin(latWarped * 3.6 + flow2 * 3.2) * 0.16 + (flow2 - 0.45) * 0.24;

  float reach = mix(0.02, 1.06, pow(creep, 0.78)) + fingerWave * smoothstep(0.02, 0.35, creep);
  float halfW = mix(baseR * 1.05, 0.58, smoothstep(0.0, 1.0, u)) * (0.85 + 0.32 * flow2);

  float rootMask = smoothstep(-baseR * 0.60, baseR * 0.25, along);
  float frontMask = 1.0 - smoothstep(reach - 0.24, reach + 0.04, u);
  float sideMask = 1.0 - smoothstep(halfW * 0.22, halfW, abs(latWarped));

  float veins = smoothstep(0.22, 0.74, 0.56 + 0.44 * sin(latWarped * 4.2 + flow1 * 3.8) + (flow2 - 0.5) * 0.6);
  float body = mix(1.0, veins, smoothstep(0.20, 0.90, u) * 0.62);
  return rootMask * frontMask * sideMask * body * src.z * smoothstep(0.005, 0.22, creep);
}

void main(void) {
  vec2 p = vWorld.xz;
  float dist = length(p - uFoto.xz);

  float sheetFade = 1.0 - smoothstep(9.8, 12.0, dist);
  if (sheetFade <= 0.002) discard;

  float c0 = evalObjectCreep(p, uFoto.xz, uSrc0, uCreep, uTime);
  float c1 = evalObjectCreep(p, uFoto.xz, uSrc1, uCreep, uTime);
  float c2 = evalObjectCreep(p, uFoto.xz, uSrc2, uCreep, uTime);
  float c3 = evalObjectCreep(p, uFoto.xz, uSrc3, uCreep, uTime);

  float creepMask = max(max(c0, c1), max(c2, c3));

  // Golden Lamp wards push back creeping shadows right at the ring border!
  if (uLamp.w > 0.5) {
    float lampDist = length(p - uLamp.xy);
    float ward = smoothstep(uLamp.z - 0.25, uLamp.z + 0.65, lampDist);
    creepMask *= ward;
  }

  float mask = clamp(creepMask * sheetFade, 0.0, 1.0);
  if (mask <= 0.008) discard;

  float edge = smoothstep(0.04, 0.38, mask) * (1.0 - smoothstep(0.45, 0.85, mask));
  // Natural cool shadow (blue-grey), matching the ground drain tell in v7fx — no violet mass.
  vec3 shadowCore = vec3(0.030, 0.040, 0.062);
  vec3 creepEdge = vec3(0.15, 0.19, 0.26);
  vec3 col = mix(shadowCore, creepEdge, edge * 0.52);

  // Under Anti-Sun dominance, creeping shadow fingers smolder crimson-violet along their leading veins
  if (uAnti > 0.14) {
    float nA = fbm2(p * 1.35 + vec2(uTime * 0.55, -uTime * 0.48));
    float nB = fbm2(p * 2.65 - vec2(uTime * 0.72, uTime * 0.41) + vec2(nA * 1.8));
    float crack = smoothstep(0.38, 0.66, nB) * (0.76 + 0.24 * sin(uTime * 6.2 + nA * 9.0));
    vec3 searCrimson = mix(vec3(1.10, 0.14, 0.50), vec3(1.85, 0.28, 0.22), crack);
    col = mix(col, searCrimson, clamp((crack * 0.75 + edge * 0.65) * mask * smoothstep(0.14, 0.52, uAnti), 0.0, 0.90));
  }

  float alpha = clamp(mask * (0.80 + 0.10 * uAnti), 0.0, 0.88);
  gl_FragColor = vec4(col, alpha);
}
`;

export interface ShadeCasterSource {
  x: number;
  z: number;
  r: number;
  h: number;
  kind?: string;
}

export interface TendrilUpdateInput {
  dt: number;
  time: number;
  pos: Vector3;
  vel: Vector3;
  sunDir: Vector3;
  inLamp: boolean;
  inShade: boolean;
  isBurning?: boolean;
  /** Sprinting at full speed sheds creeping shade (Sprint replaced the removed Luminous Dash). */
  sprinting?: boolean;
  antiShade: number;
  nearestLamp?: { x: number; z: number; r: number } | null;
  shadeCasters?: ShadeCasterSource[] | null;
  occluders?: Occluder[] | null;
  sunExposureAt: (p: Vector3) => number;
  groundAt: (x: number, z: number) => number;
  emitSiphon?: (
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number, a0: number,
    c0: Color3, c1: Color3
  ) => void;
}

export interface TendrilUpdateResult {
  creep: number;
  extraDrain: number;
  active: boolean;
  draining: boolean;
}

export interface ShadeTendrilsController {
  root: TransformNode;
  mesh: Mesh;
  readonly creep: number;
  reset: () => void;
  snapOff: () => void;
  update: (input: TendrilUpdateInput) => TendrilUpdateResult;
}

export function createShadeTendrils(scene: Scene): ShadeTendrilsController {
  const root = new TransformNode('ShadeTendrilsRoot', scene);

  const vertsSide = GRID_N + 1;
  const totalVerts = vertsSide * vertsSide;
  const positions = new Float32Array(totalVerts * 3);
  const indices: number[] = [];

  for (let iz = 0; iz < GRID_N; iz++) {
    for (let ix = 0; ix < GRID_N; ix++) {
      const a = iz * vertsSide + ix;
      const b = a + 1;
      const c = a + vertsSide;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const mat = new ShaderMaterial(
    'ShadeCreepMat',
    scene,
    { vertex: 'lumenShadeCreep', fragment: 'lumenShadeCreep' },
    {
      attributes: ['position'],
      uniforms: [
        'worldViewProjection',
        'uFoto',
        'uTime',
        'uCreep',
        'uAnti',
        'uLamp',
        'uSrc0',
        'uSrc1',
        'uSrc2',
        'uSrc3',
      ],
      needAlphaBlending: true,
    }
  );
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.alphaMode = Constants.ALPHA_COMBINE;
  mat.zOffset = -2;
  mat.zOffsetUnits = -2;

  const mesh = new Mesh('ShadeTendrils', scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, positions, true);
  mesh.setIndices(new Uint16Array(indices));
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.receiveShadows = false;
  mesh.alphaIndex = 3;
  mesh.parent = root;
  mesh.setEnabled(false);

  let creep = 0;
  let lingerT = 0;
  let siphonAcc = 0;
  let burnSparkAcc = 0;
  let nearShadeAmt = 0;
  let activeSourceCount = 0;

  // Stable object-ID slot locking: each slot stays bound to its unique caster/occluder ID until it
  // fades smoothly to weight 0, eliminating 100% of anchor jumps/slot-swapping!
  const slotKeys: (string | null)[] = [null, null, null, null];
  const anchors = [
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
  ];
  const targetAnchors = [
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
    new Vector4(0, 0, 0, 1),
  ];
  const uFoto = new Vector3();
  const uLamp = new Vector4(0, 0, 4.5, 0);
  const cCyan = new Color3(1.1, 2.2, 2.4);
  const cDark = new Color3(0.28, 0.12, 0.48);
  const cBurnA = new Color3(3.2, 0.55, 0.72);
  const cBurnB = new Color3(1.4, 0.15, 0.95);

  function reset(): void {
    creep = 0;
    lingerT = 0;
    siphonAcc = 0;
    burnSparkAcc = 0;
    nearShadeAmt = 0;
    activeSourceCount = 0;
    for (let i = 0; i < 4; i++) {
      slotKeys[i] = null;
      anchors[i].set(0, 0, 0, 1);
      targetAnchors[i].set(0, 0, 0, 1);
    }
    mesh.setEnabled(false);
  }

  /** Called when Foto grabs a Sun-Mote or enters a Lamp — snaps creeping shade cleanly off! */
  function snapOff(): void {
    creep = Math.min(creep, 0.08);
    lingerT = 0;
  }

  function probeObjectShadows(
    pos: Vector3,
    sunDir: Vector3,
    antiShade: number,
    shadeCasters: ShadeCasterSource[] | null | undefined,
    occluders: Occluder[] | null | undefined
  ): void {
    const candidates: { key: string; x: number; z: number; baseR: number; dist: number; score: number; ang: number }[] = [];

    const sunY = Math.max(0.28, sunDir.y);
    const shDx = -sunDir.x / sunY;
    const shDz = -sunDir.z / sunY;
    const maxReach = antiShade > 0.25 ? 11.4 : 9.4;

    if (shadeCasters && shadeCasters.length) {
      for (let i = 0; i < shadeCasters.length; i++) {
        const sc = shadeCasters[i];
        const rawDx = sc.x - pos.x;
        const rawDz = sc.z - pos.z;
        if (Math.abs(rawDx) > maxReach + 4 || Math.abs(rawDz) > maxReach + 4) continue;

        const castLen = clamp(sc.h / sunY, sc.r * 0.5, 5.5);
        const shLen = Math.hypot(shDx, shDz);
        const dirX = shLen > 1e-4 ? shDx / shLen : 0;
        const dirZ = shLen > 1e-4 ? shDz / shLen : -1;
        const tProj = clamp((pos.x - sc.x) * dirX + (pos.z - sc.z) * dirZ, 0, castLen * 0.75);
        const ax = sc.x + dirX * tProj;
        const az = sc.z + dirZ * tProj;
        const dist = Math.hypot(ax - pos.x, az - pos.z);
        if (dist > maxReach) continue;

        const edgeDist = Math.max(0.2, dist - sc.r * 0.85);
        const prox = clamp(1 - edgeDist / maxReach, 0, 1);
        const ang = Math.atan2(az - pos.z, ax - pos.x);
        const sizeBoost = clamp(sc.r * 0.35 + sc.h * 0.08, 0.35, 1.0);
        candidates.push({
          key: `c:${i}`,
          x: ax,
          z: az,
          baseR: clamp(sc.r * 1.05, 0.65, 2.2),
          dist: edgeDist,
          score: prox * (0.72 + 0.28 * sizeBoost),
          ang,
        });
      }
    }

    if (occluders && occluders.length) {
      for (let i = 0; i < occluders.length; i++) {
        const o: any = occluders[i];
        if (!o) continue;
        if (o.type === 'sph') {
          const h = Math.max(0, (o.y ?? 0) - pos.y);
          const sx = (o.x ?? 0) + shDx * h;
          const sz = (o.z ?? 0) + shDz * h;
          const r = o.r ?? 4;
          const dist = Math.hypot(sx - pos.x, sz - pos.z);
          if (dist <= maxReach + r * 0.5) {
            const ang = Math.atan2(sz - pos.z, sx - pos.x);
            const anchorDist = clamp(dist - r * 0.4, 2.2, maxReach);
            const ax = pos.x + Math.cos(ang) * anchorDist;
            const az = pos.z + Math.sin(ang) * anchorDist;
            const edgeDist = Math.max(0.2, dist - r);
            const prox = clamp(1 - edgeDist / maxReach, 0, 1);
            candidates.push({ key: `s:${i}`, x: ax, z: az, baseR: 2.0, dist: edgeDist, score: prox * 1.05, ang });
          }
        } else if (typeof o.x === 'number' && typeof o.z === 'number' && typeof o.hw === 'number' && typeof o.hd === 'number') {
          const c = o.c ?? 1;
          const s = o.s ?? 0;
          const relX = pos.x - o.x;
          const relZ = pos.z - o.z;
          const lx = relX * c - relZ * s;
          const lz = relX * s + relZ * c;
          const cx = clamp(lx, -o.hw, o.hw);
          const cz = clamp(lz, -o.hd, o.hd);
          const wx = o.x + cx * c + cz * s;
          const wz = o.z - cx * s + cz * c;
          const wallH = Math.max(0.6, (o.y1 ?? pos.y + 2) - pos.y);
          const castLen = clamp(wallH / sunY, 0.5, 4.5);
          const shLen = Math.hypot(shDx, shDz);
          const dirX = shLen > 1e-4 ? shDx / shLen : 0;
          const dirZ = shLen > 1e-4 ? shDz / shLen : -1;
          const tProj = clamp((pos.x - wx) * dirX + (pos.z - wz) * dirZ, 0, castLen * 0.65);
          const ax = wx + dirX * tProj;
          const az = wz + dirZ * tProj;
          const dist = Math.hypot(ax - pos.x, az - pos.z);
          if (dist <= maxReach) {
            const prox = clamp(1 - dist / maxReach, 0, 1);
            const ang = Math.atan2(az - pos.z, ax - pos.x);
            candidates.push({ key: `b:${i}`, x: ax, z: az, baseR: 1.55, dist, score: prox * 1.15, ang });
          }
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const chosen: typeof candidates = [];
    for (const cand of candidates) {
      let tooClose = false;
      for (const ex of chosen) {
        let da = Math.abs(cand.ang - ex.ang);
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da < 0.68) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        chosen.push(cand);
        if (chosen.length >= 4) break;
      }
    }

    activeSourceCount = chosen.length;
    nearShadeAmt = chosen.length ? clamp(chosen[0].score * 1.25, 0, 1) : 0;

    // 1) Update any already-bound slots whose object is still in the chosen set (zero slot-swapping!)
    const chosenMap = new Map(chosen.map((c) => [c.key, c]));
    const assigned = new Set<string>();
    for (let i = 0; i < 4; i++) {
      const k = slotKeys[i];
      if (k && chosenMap.has(k)) {
        const ch = chosenMap.get(k)!;
        const w = clamp(ch.score * 1.25 + (antiShade > 0.25 ? 0.25 : 0), 0.35, 1.0);
        targetAnchors[i].set(ch.x, ch.z, w, ch.baseR);
        assigned.add(k);
      } else {
        // Smoothly fade out old slot before releasing it
        targetAnchors[i].z = 0;
        if (anchors[i].z < 0.025) slotKeys[i] = null;
      }
    }
    // 2) Assign newly arrived objects ONLY into completely faded-out free slots!
    for (const ch of chosen) {
      if (assigned.has(ch.key)) continue;
      let freeIdx = -1;
      for (let i = 0; i < 4; i++) {
        if (slotKeys[i] === null && anchors[i].z < 0.025) {
          freeIdx = i;
          break;
        }
      }
      if (freeIdx >= 0) {
        slotKeys[freeIdx] = ch.key;
        const w = clamp(ch.score * 1.25 + (antiShade > 0.25 ? 0.25 : 0), 0.35, 1.0);
        anchors[freeIdx].set(ch.x, ch.z, 0, ch.baseR);
        targetAnchors[freeIdx].set(ch.x, ch.z, w, ch.baseR);
        assigned.add(ch.key);
      }
    }
  }

  function update(inp: TendrilUpdateInput): TendrilUpdateResult {
    const {
      dt,
      time,
      pos,
      vel,
      sunDir,
      inLamp,
      inShade,
      isBurning,
      sprinting,
      antiShade,
      nearestLamp,
      shadeCasters,
      occluders,
      groundAt,
      emitSiphon,
    } = inp;
    const speed = Math.hypot(vel.x, vel.z);

    // Probe continuously every frame (fast distance-culled loop) so anchors glide smoothly with sun & clouds
    probeObjectShadows(pos, sunDir, antiShade, shadeCasters, occluders);

    if (inLamp || sprinting) {
      lingerT = 0;
      creep = Math.max(0, creep - dt * 3.4);
      if (inLamp) {
        nearShadeAmt = 0;
        for (let i = 0; i < 4; i++) targetAnchors[i].z = 0;
      }
    } else {
      const slow = clamp(1 - (speed - 0.9) / 2.2, 0, 1);
      const hasObjectSource = activeSourceCount > 0;
      const threat = !hasObjectSource
        ? 0
        : isBurning || inShade || antiShade > 0.32
          ? 1.0
          : nearShadeAmt > 0.24
            ? nearShadeAmt * slow
            : 0;

      if (threat > 0.26) {
        lingerT += dt * (isBurning ? 2.2 : inShade ? 1.8 : 1.0 + slow * 0.75);
        const riseRate = isBurning
          ? 0.85 + slow * 0.45
          : inShade
            ? 0.65 + slow * 0.42
            : 0.44 * threat * clamp(lingerT / 0.45, 0.30, 1.35);
        creep = clamp(creep + dt * riseRate, 0, 1);
      } else {
        lingerT = Math.max(0, lingerT - dt * 2.4);
        creep = Math.max(0, creep - dt * 2.6);
      }
    }

    const blend = Math.min(1, dt * 6.5);
    for (let i = 0; i < 4; i++) {
      anchors[i].x = lerp(anchors[i].x, targetAnchors[i].x, blend);
      anchors[i].y = lerp(anchors[i].y, targetAnchors[i].y, blend);
      anchors[i].z = lerp(anchors[i].z, targetAnchors[i].z, blend);
      anchors[i].w = lerp(anchors[i].w, targetAnchors[i].w, blend);
    }

    // Continuous fade all the way to 0.004 — zero hard popping thresholds!
    if (creep <= 0.004) {
      mesh.setEnabled(false);
      return { creep: 0, extraDrain: 0, active: false, draining: false };
    }

    mesh.setEnabled(true);

    const step = (SHEET_HALF * 2) / GRID_N;
    const x0 = pos.x - SHEET_HALF;
    const z0 = pos.z - SHEET_HALF;
    let ptr = 0;
    for (let iz = 0; iz <= GRID_N; iz++) {
      const wz = z0 + iz * step;
      for (let ix = 0; ix <= GRID_N; ix++) {
        const wx = x0 + ix * step;
        positions[ptr++] = wx;
        positions[ptr++] = groundAt(wx, wz) + 0.05;
        positions[ptr++] = wz;
      }
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind, positions, false, false);

    uFoto.copyFrom(pos);
    if (nearestLamp) {
      uLamp.set(nearestLamp.x, nearestLamp.z, nearestLamp.r, 1.0);
    } else {
      uLamp.set(0, 0, 4.5, 0.0);
    }
    mat.setVector3('uFoto', uFoto);
    mat.setFloat('uTime', time);
    mat.setFloat('uCreep', creep);
    mat.setFloat('uAnti', clamp(antiShade, 0, 1));
    mat.setVector4('uLamp', uLamp);
    mat.setVector4('uSrc0', anchors[0]);
    mat.setVector4('uSrc1', anchors[1]);
    mat.setVector4('uSrc2', anchors[2]);
    mat.setVector4('uSrc3', anchors[3]);

    // Crackling searing crimson sparks when Foto is actively BURNING in double-shade!
    if (emitSiphon && isBurning && !inLamp) {
      burnSparkAcc += dt * 36;
      while (burnSparkAcc >= 1) {
        burnSparkAcc--;
        const a = Math.random() * 6.28;
        const sp = 0.6 + Math.random() * 1.6;
        emitSiphon(
          pos.x + Math.cos(a) * 0.45,
          pos.y + 0.15 + Math.random() * 0.45,
          pos.z + Math.sin(a) * 0.45,
          Math.cos(a) * sp,
          1.4 + Math.random() * 2.2,
          Math.sin(a) * sp,
          0.35 + Math.random() * 0.35,
          0.10,
          0.02,
          1.0,
          cBurnA,
          cBurnB
        );
      }
    }

    // Siphon glowing luminescence motes back toward the shadow-casting object as creeping shade reaches Foto!
    if (emitSiphon && creep > 0.20 && !inLamp && !sprinting && activeSourceCount > 0) {
      siphonAcc += dt * (4 + creep * 16);
      while (siphonAcc >= 1) {
        siphonAcc -= 1;
        let target = anchors[0];
        for (let tries = 0; tries < 4; tries++) {
          const idx = Math.floor(Math.random() * 4);
          if (anchors[idx].z > 0.15) {
            target = anchors[idx];
            break;
          }
        }
        const dirX = target.x - pos.x;
        const dirZ = target.y - pos.z;
        const inv = 1 / (Math.hypot(dirX, dirZ) || 1);
        const spd = 2.2 + Math.random() * 1.4;
        emitSiphon(
          pos.x + (Math.random() - 0.5) * 0.4,
          pos.y + 0.55 + Math.random() * 0.35,
          pos.z + (Math.random() - 0.5) * 0.4,
          dirX * inv * spd,
          -0.45 + Math.random() * 0.25,
          dirZ * inv * spd,
          0.65 + Math.random() * 0.45,
          0.11,
          0.025,
          0.95,
          cCyan,
          cDark
        );
      }
    }

    const draining = !inLamp && !sprinting && activeSourceCount > 0 && creep > 0.20;
    const drainFrac = draining ? clamp((creep - 0.20) / 0.80, 0, 1) : 0;
    const rampIn = draining ? clamp((creep - 0.18) / 0.08, 0, 1) : 0;
    // Smoothly ramps from ~4/s as tendrils reach Foto up to 18/s when latched;
    // when already inside deep shade/burn, scales to additive pressure (~1.8/s -> 8.1/s) so it stays fair.
    const creepDrain = draining ? rampIn * (4.0 + Math.pow(drainFrac, 1.25) * 14.0) : 0;
    const extraDrain = draining ? (inShade || isBurning ? creepDrain * 0.45 : creepDrain) : 0;
    return { creep, extraDrain, active: creep > 0.004, draining };
  }

  return {
    root,
    mesh,
    get creep() { return creep; },
    reset,
    snapOff,
    update,
  };
}
