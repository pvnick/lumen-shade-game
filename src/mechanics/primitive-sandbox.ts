// Unified 15-Primitive Light & Shadow Sandbox Module for Lumen (?level=primitives).
// Data-first discriminated union (PrimitiveStationSpec) drives all 15 grounded showcase stations,
// dynamic live LampEntry safe-light pools, solid colliders/occluders, and programmatic test hooks.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, lerp, hexToColor3, C, rand, rr } from '../core/math.js';
import {
  boxGeo,
  cylVD,
  coneVD,
  octaVD,
  ringVD,
  torusVD,
  planeVD,
  rotateXVD,
  rotateYVD,
  vdToMesh,
} from '../engine/geometry.js';
import type {
  BoxCollider,
  BoxOccluder,
  EngineKit,
  Interactable,
  LampEntry,
  Vec2Tuple,
  WorldInstance,
} from '../types/index.js';

// ========================================================================= 1. Data Shape

export type PrimitiveStationSpec =
  | {
      kind: 'native-trial';
      num: 1 | 2 | 3;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      trialId: string;
      archPos: Vec2Tuple;
    }
  | {
      kind: 'rail-carts';
      num: 4;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      sunRailX: number;
      shadeRailX: number;
      stopsZ: readonly [number, number, number];
    }
  | {
      kind: 'light-bridge';
      num: 5;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      spanZ: readonly [number, number];
      deckH: number;
      leverPos: Vec2Tuple;
    }
  | {
      kind: 'beam-splitter';
      num: 6;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      mirrorPos: Vec2Tuple;
      splitterPos: Vec2Tuple;
      sunOrbPos: Vec2Tuple;
      inverterPos: Vec2Tuple;
      eclipseOrbPos: Vec2Tuple;
    }
  | {
      kind: 'sun-battery';
      num: 7;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      pillarPos: Vec2Tuple;
      leverPos: Vec2Tuple;
      beaconPos: Vec2Tuple;
      holdSec: number;
    }
  | {
      kind: 'orrery-louvre';
      num: 8;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      rotorCenter: Vec2Tuple;
      rotorRadius: number;
      rotorPeriod: number;
      louvreRect: readonly [number, number, number, number];
      louvreSegs: readonly (readonly [number, number])[];
      louvrePeriod: number;
      louvreOpen: number;
      louvreStep: number;
      lampPos: Vec2Tuple;
    }
  | {
      kind: 'reclamation-beacons';
      num: 9;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      mirrorPos: Vec2Tuple;
      beacon1Pos: Vec2Tuple;
      beacon2Pos: Vec2Tuple;
      canopyRect: readonly [number, number, number, number];
    }
  | {
      kind: 'self-shadow';
      num: 10;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      emitterPos: Vec2Tuple;
      receptorPos: Vec2Tuple;
      spotPos: Vec2Tuple;
    }
  | {
      kind: 'light-vine-lift';
      num: 11;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      liftPos: Vec2Tuple;
      leverPos: Vec2Tuple;
      terracePos: Vec2Tuple;
      terraceH: number;
    }
  | {
      kind: 'carry-lantern';
      num: 12;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      pedestalPos: Vec2Tuple;
      carrySpeedMul: number;
    }
  | {
      kind: 'dual-phase';
      num: 13;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      leverPos: Vec2Tuple;
      lightLaneX: number;
      shadeLaneX: number;
      tileZs: readonly [number, number, number];
      deckH: number;
    }
  | {
      kind: 'light-revealed-path';
      num: 14;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      mirrorPos: Vec2Tuple;
      patchCenter: Vec2Tuple;
      stones: readonly Vec2Tuple[];
    }
  | {
      kind: 'sanctuary-finale';
      num: 15;
      id: string;
      name: string;
      hint: string;
      center: Vec2Tuple;
      plinth: Vec2Tuple;
      ringR: number;
    };

export const PRIMITIVE_STATION_SPECS: readonly PrimitiveStationSpec[] = [
  {
    kind: 'native-trial',
    num: 1,
    id: 'st1-prism-mirror',
    name: 'Prism Mirror',
    hint: '[E] rotate Sun Prism Mirror toward the Solar Receptor',
    center: [-10, 14],
    plinth: [-5.6, 14],
    trialId: 'trial1_prism_mirror',
    archPos: [-6.4, 15.6],
  },
  {
    kind: 'native-trial',
    num: 2,
    id: 'st2-shadow-shutter',
    name: 'Shadow Shutter',
    hint: '[E] pull lever to slide the Shadow Shutter clear of the beam',
    center: [10, 14],
    plinth: [5.6, 14],
    trialId: 'trial2_shadow_shutter',
    archPos: [6.4, 15.6],
  },
  {
    kind: 'native-trial',
    num: 3,
    id: 'st3-sun-seal-dual',
    name: 'Sun Seal & Dual Gate',
    hint: 'Stand on Sun Seal in sunlight & [E] aim Eclipse Mirror during Anti-Sun',
    center: [-10, 30],
    plinth: [-5.6, 30],
    trialId: 'trial3_sun_seal_dual',
    archPos: [-6.4, 31.6],
  },
  {
    kind: 'rail-carts',
    num: 4,
    id: 'st4-rail-carts',
    name: 'Sun-Cart & Shade-Cart',
    hint: '[E] push the Sun-Cart (safe pool) or Shade-Cart (moving wall) along rails',
    center: [10, 30],
    plinth: [5.6, 30],
    sunRailX: 8.8,
    shadeRailX: 12.6,
    stopsZ: [27.5, 30.0, 32.5],
  },
  {
    kind: 'light-bridge',
    num: 5,
    id: 'st5-light-bridge',
    name: 'Light-Solid Bridge',
    hint: '[E] toggle overhead shutter — bridge is solid only when bathed in light',
    center: [-10, 48],
    plinth: [-5.6, 48],
    spanZ: [45.1, 50.9],
    deckH: 1.4,
    leverPos: [-7.0, 45.0],
  },
  {
    kind: 'beam-splitter',
    num: 6,
    id: 'st6-beam-splitter',
    name: 'Splitter & Polarity Inverter',
    hint: '[E] rotate mirror into splitter to power Sun Orb and inverted Eclipse Orb',
    center: [10, 48],
    plinth: [5.6, 48],
    mirrorPos: [8.2, 45.0],
    splitterPos: [8.2, 49.0],
    sunOrbPos: [8.2, 53.0],
    inverterPos: [10.8, 49.0],
    eclipseOrbPos: [13.4, 49.0],
  },
  {
    kind: 'sun-battery',
    num: 7,
    id: 'st7-sun-battery',
    name: 'Sun-Battery Pillar',
    hint: '[E] close shutter after charging — holds safe light & conduit for 10 s',
    center: [-10, 66],
    plinth: [-5.6, 66],
    pillarPos: [-10.5, 66.0],
    leverPos: [-7.8, 64.0],
    beaconPos: [-13.8, 66.0],
    holdSec: 10,
  },
  {
    kind: 'orrery-louvre',
    num: 8,
    id: 'st8-orrery-louvre',
    name: 'Orrery & Louvre Shadows',
    hint: 'Time the rotating orrery arm and rhythmic louvre slats; rest at the east lamp',
    center: [10, 66],
    plinth: [5.6, 66],
    rotorCenter: [10.0, 62.5],
    rotorRadius: 4.0,
    rotorPeriod: 16,
    louvreRect: [6.5, 67.2, 13.5, 72.2],
    louvreSegs: [
      [67.4, 68.8],
      [69.0, 70.4],
      [70.6, 72.0],
    ],
    louvrePeriod: 12,
    louvreOpen: 5.5,
    louvreStep: 1.8,
    lampPos: [15.5, 66.0],
  },
  {
    kind: 'reclamation-beacons',
    num: 9,
    id: 'st9-reclamation-beacons',
    name: 'Reclamation Beacons',
    hint: '[E] aim Sun Mirror at Brazier 1 to permanently chain-ignite both safe braziers',
    center: [-10, 84],
    plinth: [-5.6, 84],
    mirrorPos: [-8.0, 81.2],
    beacon1Pos: [-11.2, 84.5],
    beacon2Pos: [-14.6, 86.2],
    canopyRect: [-16.2, 82.8, -9.8, 87.8],
  },
  {
    kind: 'self-shadow',
    num: 10,
    id: 'st10-self-shadow',
    name: 'Shadow-Cast Occlusion',
    hint: 'Stand on the bronze floor disc so Foto casts a shadow across the beam',
    center: [10, 84],
    plinth: [5.6, 84],
    emitterPos: [7.6, 84.0],
    receptorPos: [13.6, 84.0],
    spotPos: [10.6, 84.0],
  },
  {
    kind: 'light-vine-lift',
    num: 11,
    id: 'st11-light-vine-lift',
    name: 'Light-Grown Vine Lift',
    hint: '[E] open shutter to grow the vine lift up to the terrace (locks permanently)',
    center: [-10, 102],
    plinth: [-5.6, 102],
    liftPos: [-10.2, 102.0],
    leverPos: [-7.6, 100.0],
    terracePos: [-13.8, 102.0],
    terraceH: 2.6,
  },
  {
    kind: 'carry-lantern',
    num: 12,
    id: 'st12-carry-lantern',
    name: 'Carryable Lantern',
    hint: '[E] pick up or set down the portable safe Lantern (0.78× carry speed)',
    center: [10, 102],
    plinth: [5.6, 102],
    pedestalPos: [9.5, 102.0],
    carrySpeedMul: 0.78,
  },
  {
    kind: 'dual-phase',
    num: 13,
    id: 'st13-dual-phase',
    name: 'Dual-Phase Platforms',
    hint: '[E] flip shutter to swap Gold (Light-Solid) and Indigo (Shade-Solid) lanes',
    center: [-10, 120],
    plinth: [-5.6, 120],
    leverPos: [-7.2, 117.4],
    lightLaneX: -12.0,
    shadeLaneX: -9.6,
    tileZs: [118.4, 120.4, 122.4],
    deckH: 1.15,
  },
  {
    kind: 'light-revealed-path',
    num: 14,
    id: 'st14-light-revealed-path',
    name: 'Light-Revealed Path',
    hint: '[E] rotate mirror (or bring #12 Lantern) to reveal the hidden stepping stones',
    center: [10, 120],
    plinth: [5.6, 120],
    mirrorPos: [7.8, 117.2],
    patchCenter: [10.8, 120.8],
    stones: [
      [8.8, 118.6],
      [9.9, 119.5],
      [11.0, 120.4],
      [11.8, 121.4],
      [12.4, 122.4],
      [13.1, 123.3],
    ],
  },
  {
    kind: 'sanctuary-finale',
    num: 15,
    id: 'st15-sanctuary-finale',
    name: 'Sanctuary Shrine',
    hint: 'Step inside the Sanctuary Shrine lamplight ring to complete the showcase',
    center: [0, 166],
    plinth: [-4.0, 162],
    ringR: 4.2,
  },
];

export interface PrimitiveSandboxHandle {
  group: TransformNode;
  tick: (dt: number, clockT: number, animT: number, sunExpFn: (p: Vector3) => number, antiShade: number, isDay: boolean) => void;
  reset: () => void;
  speedMul: () => number;
  lightAt: (p: Vector3) => number;
  nearestHint: (p: Vector3) => string;
  triggerStation: (idOrNum: string | number) => boolean;
  getState: () => {
    stations: Record<string, any>[];
    carrySpeedMul: number;
  };
}

// ========================================================================= 2. Helpers

function posMod(a: number, m: number): number {
  return ((a % m) + m) % m;
}

function distToSegXZ(px: number, pz: number, ax: number, az: number, bx: number, bz: number): { dist: number; t: number } {
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-6 ? clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1) : 0;
  return { dist: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t };
}

/** Grounded sloped wedge VertexData spanning from (0, 0, -len/2) to (0, dy, +len/2) with solid base at y = 0. */
function buildWedgeVD(w: number, len: number, hStart: number, hEnd: number): VertexData {
  const hw = w * 0.5;
  const hl = len * 0.5;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const b0 = [-hw, 0, -hl], b1 = [hw, 0, -hl], b2 = [hw, 0, hl], b3 = [-hw, 0, hl];
  const t0 = [-hw, Math.max(0.04, hStart), -hl];
  const t1 = [hw, Math.max(0.04, hStart), -hl];
  const t2 = [hw, Math.max(0.04, hEnd), hl];
  const t3 = [-hw, Math.max(0.04, hEnd), hl];
  // top slope (+Y)
  pushQuad(t0, t3, t2, t1);
  // south face (-Z)
  pushQuad(b0, t0, t1, b1);
  // north face (+Z)
  pushQuad(b2, t2, t3, b3);
  // west face (-X)
  pushQuad(b3, t3, t0, b0);
  // east face (+X)
  pushQuad(b1, t1, t2, b2);
  const vd = new VertexData();
  vd.positions = new Float32Array(positions);
  vd.normals = new Float32Array(normals);
  vd.indices = new Uint32Array(indices);
  return vd;
}

// ========================================================================= 3. Main Factory

export function createPrimitiveSandbox(
  K: EngineKit,
  w: WorldInstance,
  origin: [number, number],
  gAt: (lx: number, lz: number) => number
): PrimitiveSandboxHandle {
  const scene: Scene = K.scene;
  const [OX, OZ] = origin;
  const group = new TransformNode('PrimitiveSandbox', scene);
  group.parent = w.group;

  // Shared PBR/Standard materials (zero bespoke procedural world textures)
  const stoneMat = K.M(0x7c7b74, { roughness: 0.9, metalness: 0.04 });
  const darkStoneMat = K.M(0x4a4d57, { roughness: 0.88, metalness: 0.08 });
  const basinStoneMat = K.M(0x363944, { roughness: 0.92, metalness: 0.05 });
  const bronzeMat = K.M(0x9b7e48, { roughness: 0.42, metalness: 0.65 });
  const steelMat = K.M(0x636a76, { roughness: 0.45, metalness: 0.72 });
  const woodMat = K.M(0x684b34, { roughness: 0.86, metalness: 0.04 });
  const vineMat = K.M(0x4c7c42, { roughness: 0.78, metalness: 0.04, emissive: 0x1e3818, emissiveIntensity: 0.25 });

  function makeEmissiveMat(name: string, hex: number, alpha = 1, additive = false): StandardMaterial {
    const m = new StandardMaterial(name, scene);
    m.disableLighting = true;
    m.emissiveColor = hexToColor3(hex);
    if (alpha < 1 || additive) {
      m.alpha = alpha;
      m.disableDepthWrite = true;
      m.backFaceCulling = false;
      m.alphaMode = additive ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;
    }
    return m;
  }

  function makeLampEntry(name: string, wx: number, wy: number, wz: number, r: number): LampEntry {
    const g = new TransformNode(`SandboxLamp_${name}`, scene);
    g.position.set(wx, wy, wz);
    g.parent = group;
    // Lightweight stub satisfies main.ts lamp animation loop without consuming WebGL PointLight slots
    const lightStub = { intensity: 0, range: 10, setEnabled() {} } as any;
    const entry: LampEntry = {
      pos: new Vector3(wx, wy, wz),
      r,
      group: g,
      light: lightStub,
      name,
    };
    w.lamps.push(entry);
    return entry;
  }

  function makeGroundHalo(name: string, r: number, hex: number, parent: TransformNode, alpha = 0.45): { mesh: Mesh; mat: StandardMaterial } {
    const rvd = ringVD(Math.max(0.2, r - 0.22), r, 36);
    rotateXVD(rvd, -Math.PI / 2);
    const mat = makeEmissiveMat(name + '_mat', hex, alpha, false);
    mat.zOffset = -2;
    const mesh = vdToMesh(name, rvd, mat, scene);
    mesh.isPickable = false;
    mesh.position.y = 0.06;
    mesh.parent = parent;
    return { mesh, mat };
  }

  function emitSparkBurst(wx: number, wy: number, wz: number, violet = false, count = 18): void {
    const c0 = violet ? C(2.4, 0.85, 3.2) : C(3.2, 2.5, 0.9);
    const c1 = violet ? C(1.2, 0.4, 2.2) : C(2.1, 1.4, 0.5);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const sp = rr(0.7, 2.8);
      K.embers.emit(wx, wy, wz, Math.cos(a) * sp, rr(0.5, 2.4), Math.sin(a) * sp, rr(0.4, 0.9), 0.1, 0.02, 1, c0, c1);
    }
  }

  /** Grounded sloped ramp in w.ramps + grounded visual wedge touching gAt at both ends. */
  function addGroundedRamp(
    name: string,
    lx: number,
    zStart: number,
    hStart: number,
    zEnd: number,
    hEnd: number,
    width: number
  ): void {
    const gy0 = gAt(lx, zStart);
    const gy1 = gAt(lx, zEnd);
    const ax = OX + lx;
    const az = OZ + zStart;
    const bx = OX + lx;
    const bz = OZ + zEnd;
    const ay = gy0 + hStart;
    const by = gy1 + hEnd;
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    w.ramps.push({ ax, ay, az, bx, by, bz, ux, uz, len, hw: width * 0.5, dy: by - ay, surface: 'stone' });

    const loZ = Math.min(zStart, zEnd);
    const hiZ = Math.max(zStart, zEnd);
    const loH = zStart < zEnd ? hStart : hEnd;
    const hiH = zStart < zEnd ? hEnd : hStart;
    const baseY = Math.min(gy0, gy1);
    const wedge = vdToMesh(name, buildWedgeVD(width, hiZ - loZ, loH, hiH), stoneMat, scene);
    wedge.position.set(OX + lx, baseY - 0.02, OZ + (loZ + hiZ) * 0.5);
    wedge.receiveShadows = true;
    wedge.parent = group;
    K.addShadowCaster(wedge, false);
  }

  /** Grounded numbered station plinth (#1..#15) with DynamicTexture plaque facing the promenade. */
  function buildPlinth(spec: PrimitiveStationSpec): void {
    const [plx, plz] = spec.plinth;
    const wx = OX + plx;
    const wz = OZ + plz;
    const wy = gAt(plx, plz);
    const pGrp = new TransformNode(`Plinth_${spec.num}`, scene);
    pGrp.position.set(wx, wy, wz);
    // Face toward the central promenade (x = 0)
    const faceYaw = plx < -1 ? Math.PI * 0.5 : plx > 1 ? -Math.PI * 0.5 : Math.PI;
    pGrp.rotation.y = faceYaw;
    pGrp.parent = group;

    const base = vdToMesh(`PlinthBase_${spec.num}`, boxGeo(0.95, 0.24, 0.95), darkStoneMat, scene);
    base.position.y = 0.1;
    base.receiveShadows = true;
    base.parent = pGrp;
    K.addShadowCaster(base, false);

    const shaft = vdToMesh(`PlinthShaft_${spec.num}`, boxGeo(0.68, 1.24, 0.68), stoneMat, scene);
    shaft.position.y = 0.72;
    shaft.receiveShadows = true;
    shaft.parent = pGrp;
    K.addShadowCaster(shaft, false);

    const cap = vdToMesh(`PlinthCap_${spec.num}`, boxGeo(0.84, 0.16, 0.84), bronzeMat, scene);
    cap.position.y = 1.4;
    cap.receiveShadows = true;
    cap.parent = pGrp;
    K.addShadowCaster(cap, false);

    // DynamicTexture plaque on the front (+Z local) face
    const tex = new DynamicTexture(`PlinthTex_${spec.num}`, { width: 256, height: 192 }, scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#1b1d28';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#d8b464';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 240, 176);
    ctx.fillStyle = '#ffd978';
    ctx.font = 'bold 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${spec.num}`, 128, 72);
    ctx.fillStyle = '#ebe4d0';
    ctx.font = '600 22px sans-serif';
    const shortName = spec.name.length > 20 ? spec.name.slice(0, 19) + '…' : spec.name;
    ctx.fillText(shortName, 128, 142);
    tex.update();
    // Counteract horizontal UV flip from rotateYVD(plaqueVD, Math.PI) on the +Z front face
    tex.uScale = -1;
    tex.uOffset = 1;

    const pMat = new StandardMaterial(`PlinthPlaqueMat_${spec.num}`, scene);
    pMat.diffuseTexture = tex;
    pMat.emissiveTexture = tex;
    pMat.emissiveColor = new Color3(0.75, 0.72, 0.68);
    pMat.specularColor = Color3.Black();
    const plaqueVD = planeVD(0.62, 0.46, true);
    rotateYVD(plaqueVD, Math.PI);
    const plaque = vdToMesh(`PlinthPlaque_${spec.num}`, plaqueVD, pMat, scene);
    plaque.position.set(0, 0.98, 0.365);
    plaque.parent = pGrp;

    K.colBox(wx, wy, wz, 0.9, 1.5, 0.9, 0, { occlude: false, noCam: true, surface: 'stone' });
  }

  /** Grounded stone lever post with animated bronze handle. */
  function buildLever(
    id: string,
    lx: number,
    lz: number,
    getLabel: () => string,
    onToggle: () => void
  ): { handle: Mesh; setOn: (on: boolean) => void } {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = gAt(lx, lz);
    const lGrp = new TransformNode(`Lever_${id}`, scene);
    lGrp.position.set(wx, wy, wz);
    lGrp.parent = group;

    const base = vdToMesh(`LeverBase_${id}`, boxGeo(0.68, 0.24, 0.68), darkStoneMat, scene);
    base.position.y = 0.1;
    base.receiveShadows = true;
    base.parent = lGrp;
    K.addShadowCaster(base, false);

    const post = vdToMesh(`LeverPost_${id}`, boxGeo(0.42, 0.9, 0.42), stoneMat, scene);
    post.position.y = 0.55;
    post.receiveShadows = true;
    post.parent = lGrp;
    K.addShadowCaster(post, false);

    const handle = vdToMesh(`LeverHandle_${id}`, boxGeo(0.1, 0.72, 0.1), bronzeMat, scene);
    handle.position.set(0, 1.12, 0);
    handle.rotation.z = -0.42;
    handle.parent = lGrp;

    const knob = vdToMesh(`LeverKnob_${id}`, octaVD(0.14), makeEmissiveMat(`LeverKnobMat_${id}`, 0xffc864), scene);
    knob.position.set(0, 0.38, 0);
    knob.parent = handle;

    K.colBox(wx, wy, wz, 0.65, 1.2, 0.65, 0, { occlude: false, noCam: true, surface: 'stone' });

    const inter: Interactable = {
      pos: new Vector3(wx, wy + 0.8, wz),
      r: 2.3,
      label: getLabel,
      use: onToggle,
    };
    w.inter.push(inter);

    return {
      handle,
      setOn(on: boolean) {
        handle.rotation.z = on ? 0.42 : -0.42;
      },
    };
  }

  /** Grounded 4-post overhead shutter pergola with sliding shade blade (real BoxOccluder when closed). */
  function buildOverheadShutter(
    id: string,
    cx: number,
    cz: number,
    wSpan: number,
    dSpan: number,
    hRoof: number,
    slideDirX: number
  ): {
    setClosed: (closed: boolean, dt: number) => void;
    snapClosed: (closed: boolean) => void;
  } {
    const wx = OX + cx;
    const wz = OZ + cz;
    const wy = gAt(cx, cz);
    const sGrp = new TransformNode(`OverheadShutter_${id}`, scene);
    sGrp.position.set(wx, wy, wz);
    sGrp.parent = group;

    const hx = wSpan * 0.5;
    const hz = dSpan * 0.5;
    for (const sx of [-hx, hx]) {
      for (const sz of [-hz, hz]) {
        const py = gAt(cx + sx, cz + sz);
        const post = vdToMesh(`ShutterPost_${id}_${sx}_${sz}`, boxGeo(0.32, hRoof + 0.2, 0.32), darkStoneMat, scene);
        post.position.set(sx, (py - wy) + (hRoof + 0.2) * 0.5 - 0.05, sz);
        post.receiveShadows = true;
        post.parent = sGrp;
        K.addShadowCaster(post, false);
        K.colBox(OX + cx + sx, py, OZ + cz + sz, 0.34, hRoof, 0.34, 0, { occlude: false, noCam: true, surface: 'stone' });
      }
    }
    // Top side beams along Z
    for (const sx of [-hx, hx]) {
      const beam = vdToMesh(`ShutterBeam_${id}_${sx}`, boxGeo(0.28, 0.26, dSpan + 0.4), stoneMat, scene);
      beam.position.set(sx, hRoof, 0);
      beam.receiveShadows = true;
      beam.parent = sGrp;
      K.addShadowCaster(beam, false);
    }

    // Sliding shade blade
    const bladeW = wSpan - 0.1;
    const bladeD = dSpan - 0.1;
    const blade = vdToMesh(`ShutterBlade_${id}`, boxGeo(bladeW, 0.24, bladeD), darkStoneMat, scene);
    blade.position.set(0, hRoof + 0.08, 0);
    blade.receiveShadows = true;
    blade.parent = sGrp;
    K.addShadowCaster(blade, false);

    // Real sun occluder synced to the blade
    const occBox: BoxOccluder = {
      type: 'box',
      x: wx,
      z: wz,
      y0: wy + hRoof - 0.05,
      y1: wy + hRoof + 0.25,
      hw: bladeW * 0.5,
      hd: bladeD * 0.5,
      c: 1,
      s: 0,
      t: 0,
    };
    w.occ.push(occBox);

    let closedFrac = 0;
    const apply = () => {
      const offX = (1 - closedFrac) * slideDirX * (wSpan + 0.35);
      blade.position.x = offX;
      occBox.x = wx + offX;
      occBox.y0 = wy + hRoof - 0.05;
      occBox.y1 = wy + hRoof + 0.25;
    };

    return {
      setClosed(closed: boolean, dt: number) {
        const target = closed ? 1 : 0;
        closedFrac += (target - closedFrac) * Math.min(1, dt * 7);
        if (Math.abs(closedFrac - target) < 0.005) closedFrac = target;
        apply();
      },
      snapClosed(closed: boolean) {
        closedFrac = closed ? 1 : 0;
        apply();
      },
    };
  }

  /** Grounded rotatable mirror pedestal with live volumetric beam mesh. */
  function buildSandboxMirror(
    id: string,
    lx: number,
    lz: number,
    yawAngles: readonly number[],
    initialIdx: number,
    onRotate: () => void,
    getLabel: () => string
  ): {
    gimbal: TransformNode;
    beamMesh: Mesh;
    beamMat: StandardMaterial;
    setPose: (yaw: number, active: boolean, length: number) => void;
    wx: number;
    wy: number;
    wz: number;
    beamY: number;
  } {
    const wx = OX + lx;
    const wz = OZ + lz;
    const wy = gAt(lx, lz);
    const mGrp = new TransformNode(`SBMirror_${id}`, scene);
    mGrp.position.set(wx, wy, wz);
    mGrp.parent = group;

    const ped = vdToMesh(`SBMirrorPed_${id}`, cylVD(0.46, 0.58, 1.0, 8), stoneMat, scene);
    ped.position.y = 0.48;
    ped.receiveShadows = true;
    ped.parent = mGrp;
    K.addShadowCaster(ped, false);

    const gimbal = new TransformNode(`SBMirrorGimbal_${id}`, scene);
    gimbal.position.set(0, 1.38, 0);
    gimbal.rotation.y = yawAngles[initialIdx] || 0;
    gimbal.parent = mGrp;

    const frame = vdToMesh(`SBMirrorFrame_${id}`, boxGeo(0.92, 0.92, 0.16), bronzeMat, scene);
    frame.parent = gimbal;
    K.addShadowCaster(frame, false);

    const glass = vdToMesh(`SBMirrorGlass_${id}`, boxGeo(0.74, 0.74, 0.19), makeEmissiveMat(`SBMirrorGlassMat_${id}`, 0xffe082), scene);
    glass.parent = gimbal;

    const beamMat = makeEmissiveMat(`SBMirrorBeamMat_${id}`, 0xffd25a, 0.58, true);
    const beamMesh = vdToMesh(`SBMirrorBeam_${id}`, boxGeo(0.24, 0.24, 1.0), beamMat, scene);
    beamMesh.isPickable = false;
    beamMesh.parent = gimbal;
    beamMesh.setEnabled(false);

    K.colCyl(wx, wz, 0.62, wy, wy + 1.8, { noCam: true, surface: 'stone' });

    w.inter.push({
      pos: new Vector3(wx, wy + 1.0, wz),
      r: 2.5,
      label: getLabel,
      use: onRotate,
    });

    const beamY = wy + 1.38;
    return {
      gimbal,
      beamMesh,
      beamMat,
      wx,
      wy,
      wz,
      beamY,
      setPose(yaw: number, active: boolean, length: number) {
        gimbal.rotation.y = yaw;
        beamMesh.setEnabled(active && length > 0.1);
        if (active && length > 0.1) {
          beamMesh.scaling.set(1, 1, length);
          beamMesh.position.set(0, 0, length * 0.5);
        }
      },
    };
  }

  /** Horizontal beam segment between two world points (at fixed y). */
  function makeSegmentBeam(name: string, hex: number, radius = 0.22): { mesh: Mesh; mat: StandardMaterial; setSpan: (ax: number, az: number, bx: number, bz: number, y: number, on: boolean) => void } {
    const mat = makeEmissiveMat(name + '_mat', hex, 0.65, true);
    const mesh = vdToMesh(name, boxGeo(radius, radius, 1.0), mat, scene);
    mesh.isPickable = false;
    mesh.parent = group;
    mesh.setEnabled(false);
    return {
      mesh,
      mat,
      setSpan(ax, az, bx, bz, y, on) {
        const len = Math.hypot(bx - ax, bz - az);
        mesh.setEnabled(on && len > 0.08);
        if (!on || len <= 0.08) return;
        mesh.position.set((ax + bx) * 0.5, y, (az + bz) * 0.5);
        mesh.rotation.y = Math.atan2(bx - ax, bz - az);
        mesh.scaling.set(1, 1, len);
      },
    };
  }

  // ========================================================================= 4. Station Builders

  interface StationRuntime {
    spec: PrimitiveStationSpec;
    tick: (dt: number, clockT: number, animT: number, sunExpFn: (p: Vector3) => number, antiShade: number, isDay: boolean) => void;
    reset: () => void;
    trigger: (sub?: string) => boolean;
    lightAt?: (p: Vector3) => number;
    state: () => Record<string, any>;
  }

  const runtimes: StationRuntime[] = [];
  let lampsDirty = true;
  let lastLampSyncX = 1e9;
  let lastLampSyncZ = 1e9;

  // Shared cross-station reference for Station #12 Carryable Lantern -> Station #14 Light-Revealed Path + speedMul()
  const lanternShared = {
    carried: false,
    wx: OX + 9.5,
    wy: gAt(9.5, 102.0),
    wz: OZ + 102.0,
    carrySpeedMul: 0.78,
  };

  for (const spec of PRIMITIVE_STATION_SPECS) {
    buildPlinth(spec);

    switch (spec.kind) {
      // ----------------------------------------------------------- #1, #2, #3 Native Trials
      case 'native-trial': {
        const [ax, az] = spec.archPos;
        const wx = OX + ax;
        const wz = OZ + az;
        const wy = gAt(ax, az);
        const miniGrp = new TransformNode(`MiniArch_${spec.num}`, scene);
        miniGrp.position.set(wx, wy, wz);
        miniGrp.parent = group;

        // Grounded miniature stone archway tied to w.puzzles trial solved state
        for (const sx of [-0.46, 0.46]) {
          const p = vdToMesh(`MiniArchP_${spec.num}_${sx}`, boxGeo(0.2, 1.35, 0.24), stoneMat, scene);
          p.position.set(sx, 0.65, 0);
          p.receiveShadows = true;
          p.parent = miniGrp;
          K.addShadowCaster(p, false);
        }
        const top = vdToMesh(`MiniArchT_${spec.num}`, boxGeo(1.18, 0.2, 0.28), bronzeMat, scene);
        top.position.set(0, 1.36, 0);
        top.parent = miniGrp;
        K.addShadowCaster(top, false);

        const orbMat = makeEmissiveMat(`MiniArchOrbMat_${spec.num}`, 0x3b4d6b);
        const orb = vdToMesh(`MiniArchOrb_${spec.num}`, octaVD(0.2), orbMat, scene);
        orb.position.set(0, 1.66, 0);
        orb.parent = miniGrp;

        let solved = false;
        runtimes.push({
          spec,
          tick(_dt, _clockT, animT) {
            const ps = w.puzzles?.getState?.();
            const tr = ps?.trials?.find((t: any) => t.id === spec.trialId);
            solved = !!tr?.solved;
            orb.rotation.y = animT * (solved ? 1.8 : 0.45);
            if (solved) {
              orbMat.emissiveColor.set(1.5, 1.22, 0.4);
            } else {
              orbMat.emissiveColor.set(0.24, 0.34, 0.5);
            }
          },
          reset() {
            solved = false;
          },
          trigger() {
            if (!w.puzzles) return false;
            if (spec.num === 1) return w.puzzles.rotateMirror('s1_sun_mirror');
            if (spec.num === 2) return w.puzzles.toggleShutter('s2_shutter');
            if (spec.num === 3) {
              w.puzzles.rotateMirror('s3_eclipse_mirror');
              if (w.sw) w.sw[3] = 1;
              return true;
            }
            return false;
          },
          state: () => ({ id: spec.id, num: spec.num, kind: spec.kind, trialId: spec.trialId, solved }),
        });
        break;
      }

      // ----------------------------------------------------------- #4 Pushable Sun-Cart & Shade-Cart on Rails
      case 'rail-carts': {
        const stopsZ = spec.stopsZ;
        const zMin = stopsZ[0] - 1.2;
        const zMax = stopsZ[stopsZ.length - 1] + 1.2;
        const trackLen = zMax - zMin;
        const zMid = (zMin + zMax) * 0.5;

        const buildRailTrack = (rx: number, tag: string) => {
          const wy = gAt(rx, zMid);
          // Grounded wooden crossties
          const nTies = 9;
          for (let i = 0; i < nTies; i++) {
            const tz = lerp(zMin + 0.25, zMax - 0.25, i / (nTies - 1));
            const ty = gAt(rx, tz);
            const tie = vdToMesh(`RailTie_${tag}_${i}`, boxGeo(1.45, 0.08, 0.22), woodMat, scene);
            tie.position.set(OX + rx, ty + 0.03, OZ + tz);
            tie.receiveShadows = true;
            tie.parent = group;
          }
          // Twin grounded steel rails
          for (const ox of [-0.52, 0.52]) {
            const rail = vdToMesh(`RailBar_${tag}_${ox}`, boxGeo(0.1, 0.1, trackLen), steelMat, scene);
            rail.position.set(OX + rx + ox, wy + 0.11, OZ + zMid);
            rail.receiveShadows = true;
            rail.parent = group;
          }
          // Grounded end bumpers
          for (const bz of [zMin, zMax]) {
            const by = gAt(rx, bz);
            const bump = vdToMesh(`RailBump_${tag}_${bz}`, boxGeo(1.5, 0.34, 0.26), darkStoneMat, scene);
            bump.position.set(OX + rx, by + 0.15, OZ + bz);
            bump.receiveShadows = true;
            bump.parent = group;
          }
          // Discrete stop markers flush on ground
          for (let si = 0; si < stopsZ.length; si++) {
            const sy = gAt(rx, stopsZ[si]);
            const mk = vdToMesh(`RailStop_${tag}_${si}`, boxGeo(1.65, 0.05, 0.14), bronzeMat, scene);
            mk.position.set(OX + rx, sy + 0.025, OZ + stopsZ[si]);
            mk.parent = group;
          }
        };

        buildRailTrack(spec.sunRailX, 'sun');
        buildRailTrack(spec.shadeRailX, 'shade');

        // Sun-Cart (moving safe LampEntry + forward light beam)
        const sunSeq = [0, 1, 2, 1];
        let sunStep = 0;
        let sunCurZ = stopsZ[0];
        const sunWx = OX + spec.sunRailX;
        const sunCartGrp = new TransformNode('SunCartGrp', scene);
        sunCartGrp.position.set(sunWx, gAt(spec.sunRailX, sunCurZ), OZ + sunCurZ);
        sunCartGrp.parent = group;

        // Wheels sitting cleanly on the steel rails
        for (const wxOff of [-0.52, 0.52]) {
          for (const wzOff of [-0.5, 0.5]) {
            const wh = vdToMesh(`SunCartWh_${wxOff}_${wzOff}`, cylVD(0.18, 0.18, 0.12, 12), steelMat, scene);
            wh.rotation.z = Math.PI * 0.5;
            wh.position.set(wxOff, 0.22, wzOff);
            wh.parent = sunCartGrp;
          }
        }
        const sunBed = vdToMesh('SunCartBed', boxGeo(1.32, 0.24, 1.48), bronzeMat, scene);
        sunBed.position.y = 0.42;
        sunBed.receiveShadows = true;
        sunBed.parent = sunCartGrp;
        K.addShadowCaster(sunBed, false);

        const sunLanPost = vdToMesh('SunCartPost', boxGeo(0.26, 0.85, 0.26), darkStoneMat, scene);
        sunLanPost.position.y = 0.94;
        sunLanPost.parent = sunCartGrp;

        const sunOrb = vdToMesh('SunCartOrb', octaVD(0.36), makeEmissiveMat('SunCartOrbMat', 0xffd264), scene);
        sunOrb.position.y = 1.56;
        sunOrb.parent = sunCartGrp;

        // Visible forward golden light beam cone (+Z)
        const sunConeVD = coneVD(0.95, 3.6, 16);
        rotateXVD(sunConeVD, -Math.PI * 0.5);
        const sunBeamMat = makeEmissiveMat('SunCartBeamMat', 0xffd466, 0.28, true);
        const sunBeam = vdToMesh('SunCartBeam', sunConeVD, sunBeamMat, scene);
        sunBeam.isPickable = false;
        sunBeam.position.set(0, 1.35, 2.0);
        sunBeam.parent = sunCartGrp;

        makeGroundHalo('SunCartHalo', 3.8, 0xffc864, sunCartGrp, 0.36);

        const sunCartLamp = makeLampEntry('Sun-Cart Lamp', sunWx, gAt(spec.sunRailX, sunCurZ), OZ + sunCurZ, 3.8);
        const sunCartCol = K.colBox(sunWx, gAt(spec.sunRailX, sunCurZ), OZ + sunCurZ, 1.36, 1.6, 1.5, 0, {
          occlude: false,
          noCam: true,
          surface: 'wood',
        });
        const sunCartInter: Interactable = {
          pos: new Vector3(sunWx, gAt(spec.sunRailX, sunCurZ) + 0.9, OZ + sunCurZ),
          r: 2.6,
          label: () => `Push Sun-Cart (Stop ${sunSeq[sunStep] + 1}/3)`,
          use: () => {
            sunStep = (sunStep + 1) % sunSeq.length;
            if (K.sfx) K.sfx('switch');
            lampsDirty = true;
          },
        };
        w.inter.push(sunCartInter);

        // Shade-Cart (moving solid BoxCollider + real BoxOccluder shadow wall)
        const shadeSeq = [0, 1, 2, 1];
        let shadeStep = 0;
        let shadeCurZ = stopsZ[0];
        const shadeWx = OX + spec.shadeRailX;
        const shadeCartGrp = new TransformNode('ShadeCartGrp', scene);
        shadeCartGrp.position.set(shadeWx, gAt(spec.shadeRailX, shadeCurZ), OZ + shadeCurZ);
        shadeCartGrp.parent = group;

        for (const wxOff of [-0.52, 0.52]) {
          for (const wzOff of [-0.5, 0.5]) {
            const wh = vdToMesh(`ShadeCartWh_${wxOff}_${wzOff}`, cylVD(0.18, 0.18, 0.12, 12), steelMat, scene);
            wh.rotation.z = Math.PI * 0.5;
            wh.position.set(wxOff, 0.22, wzOff);
            wh.parent = shadeCartGrp;
          }
        }
        const shadeBed = vdToMesh('ShadeCartBed', boxGeo(1.4, 0.24, 1.48), woodMat, scene);
        shadeBed.position.y = 0.42;
        shadeBed.receiveShadows = true;
        shadeBed.parent = shadeCartGrp;
        K.addShadowCaster(shadeBed, false);

        const shadeWallMesh = vdToMesh('ShadeCartWall', boxGeo(2.0, 2.5, 1.1), darkStoneMat, scene);
        shadeWallMesh.position.y = 1.66;
        shadeWallMesh.receiveShadows = true;
        shadeWallMesh.parent = shadeCartGrp;
        K.addShadowCaster(shadeWallMesh, false);

        const shadeCol = K.colBox(shadeWx, gAt(spec.shadeRailX, shadeCurZ), OZ + shadeCurZ, 2.0, 2.9, 1.15, 0, {
          occlude: false,
          surface: 'stone',
        });
        const shadeOcc: BoxOccluder = {
          type: 'box',
          x: shadeWx,
          z: OZ + shadeCurZ,
          y0: gAt(spec.shadeRailX, shadeCurZ),
          y1: gAt(spec.shadeRailX, shadeCurZ) + 2.9,
          hw: 1.0,
          hd: 0.58,
          c: 1,
          s: 0,
          t: 0,
        };
        w.occ.push(shadeOcc);

        const shadeCartInter: Interactable = {
          pos: new Vector3(shadeWx, gAt(spec.shadeRailX, shadeCurZ) + 0.9, OZ + shadeCurZ),
          r: 2.8,
          label: () => `Push Shade-Cart (Stop ${shadeSeq[shadeStep] + 1}/3)`,
          use: () => {
            shadeStep = (shadeStep + 1) % shadeSeq.length;
            if (K.sfx) K.sfx('switch');
          },
        };
        w.inter.push(shadeCartInter);

        const syncCarts = () => {
          const sy = gAt(spec.sunRailX, sunCurZ);
          sunCartGrp.position.set(sunWx, sy, OZ + sunCurZ);
          sunCartLamp.pos.set(sunWx, sy, OZ + sunCurZ);
          sunCartLamp.group.position.set(sunWx, sy, OZ + sunCurZ);
          sunCartCol.z = OZ + sunCurZ;
          sunCartInter.pos.set(sunWx, sy + 0.9, OZ + sunCurZ);

          const shy = gAt(spec.shadeRailX, shadeCurZ);
          shadeCartGrp.position.set(shadeWx, shy, OZ + shadeCurZ);
          shadeCol.z = OZ + shadeCurZ;
          shadeOcc.z = OZ + shadeCurZ;
          shadeOcc.y0 = shy;
          shadeOcc.y1 = shy + 2.9;
          shadeCartInter.pos.set(shadeWx, shy + 0.9, OZ + shadeCurZ);
        };

        runtimes.push({
          spec,
          tick(dt, _clockT, animT) {
            const sunTarget = stopsZ[sunSeq[sunStep]];
            const shadeTarget = stopsZ[shadeSeq[shadeStep]];
            const movedSun = Math.abs(sunTarget - sunCurZ) > 0.004;
            sunCurZ += (sunTarget - sunCurZ) * Math.min(1, dt * 6);
            shadeCurZ += (shadeTarget - shadeCurZ) * Math.min(1, dt * 6);
            if (Math.abs(sunTarget - sunCurZ) < 0.004) sunCurZ = sunTarget;
            if (Math.abs(shadeTarget - shadeCurZ) < 0.004) shadeCurZ = shadeTarget;
            sunOrb.rotation.y = animT * 1.4;
            syncCarts();
            if (movedSun) lampsDirty = true;
          },
          reset() {
            sunStep = 0;
            shadeStep = 0;
            sunCurZ = stopsZ[0];
            shadeCurZ = stopsZ[0];
            syncCarts();
            lampsDirty = true;
          },
          trigger(sub) {
            if (sub === 'shade-cart') shadeCartInter.use();
            else if (sub === 'sun-cart') sunCartInter.use();
            else {
              sunCartInter.use();
              shadeCartInter.use();
            }
            return true;
          },
          lightAt(p) {
            const dz = p.z - (OZ + sunCurZ);
            const dx = Math.abs(p.x - sunWx);
            if (dz >= 0 && dz <= 4.0 && dx <= 1.2) return 0.9;
            return 0;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            sunStop: sunSeq[sunStep],
            shadeStop: shadeSeq[shadeStep],
            sunZ: +sunCurZ.toFixed(2),
            shadeZ: +shadeCurZ.toFixed(2),
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #5 Light-Solid Bridge
      case 'light-bridge': {
        const [cx] = spec.center;
        const [zA, zB] = spec.spanZ;
        const h = spec.deckH;
        const zMid = (zA + zB) * 0.5;
        const spanLen = zB - zA;

        // Grounded south & north stone abutments + grounded ramps
        const southAbutZ = zA - 0.9;
        const northAbutZ = zB + 0.9;
        for (const az of [southAbutZ, northAbutZ]) {
          const gy = gAt(cx, az);
          K.box(OX + cx, gy, OZ + az, 3.2, h, 1.8, stoneMat, 0, { surface: 'stone' });
        }
        addGroundedRamp('BridgeRampS', cx, southAbutZ - 2.9, 0, southAbutZ - 0.9, h, 2.8);
        addGroundedRamp('BridgeRampN', cx, northAbutZ + 0.9, h, northAbutZ + 2.9, 0, 2.8);

        // Grounded dark stone basin floor slab (safe walkable bottom with clear return to ramps)
        const basinY = gAt(cx, zMid);
        const basin = vdToMesh('LightBridgeBasin', boxGeo(3.6, 0.08, spanLen + 0.1), basinStoneMat, scene);
        basin.position.set(OX + cx, basinY + 0.03, OZ + zMid);
        basin.receiveShadows = true;
        basin.parent = group;

        // Grounded overhead shutter pergola + lever
        const shutter = buildOverheadShutter('st5_bridge', cx, zMid, 3.8, spanLen - 0.2, 3.6, -1);
        let shutterClosed = false;
        let bridgeSolid = true;

        const lever = buildLever(
          'st5_bridge',
          spec.leverPos[0],
          spec.leverPos[1],
          () => (shutterClosed ? 'Open Bridge Shutter (Solidify Bridge)' : 'Close Bridge Shutter (Dissolve Bridge)'),
          () => {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            if (K.sfx) K.sfx('switch');
          }
        );

        // Hardlight bridge mesh + dynamic BoxCollider (solid ONLY when lit)
        const bridgeMat = makeEmissiveMat('LightBridgeMat', 0xffd25a, 0.92, false);
        const bridgeMesh = vdToMesh('LightBridgeDeck', boxGeo(2.6, 0.16, spanLen), bridgeMat, scene);
        bridgeMesh.position.set(OX + cx, basinY + h - 0.08, OZ + zMid);
        bridgeMesh.parent = group;

        const bridgeCol = K.colBox(OX + cx, basinY + h - 0.16, OZ + zMid, 2.6, 0.16, spanLen, 0, {
          occlude: false,
          noCam: true,
          surface: 'stone',
        });

        const probePos = new Vector3(OX + cx, basinY + h + 0.3, OZ + zMid);

        const applyBridge = () => {
          if (bridgeSolid) {
            bridgeCol.y0 = basinY + h - 0.16;
            bridgeCol.y1 = basinY + h;
            bridgeMat.emissiveColor.set(1.45, 1.15, 0.35);
            bridgeMat.alpha = 0.92;
          } else {
            bridgeCol.y0 = -1e4;
            bridgeCol.y1 = -1e4 + 0.16;
            bridgeMat.emissiveColor.set(0.32, 0.42, 0.62);
            bridgeMat.alpha = 0.2;
          }
        };

        shutter.snapClosed(false);
        applyBridge();

        runtimes.push({
          spec,
          tick(dt, _clockT, _animT, sunExpFn, _antiShade, isDay) {
            shutter.setClosed(shutterClosed, dt);
            const lit = isDay && !shutterClosed && sunExpFn(probePos) > 0.25;
            if (lit !== bridgeSolid) {
              bridgeSolid = lit;
              applyBridge();
            }
          },
          reset() {
            shutterClosed = false;
            lever.setOn(false);
            shutter.snapClosed(false);
            bridgeSolid = true;
            applyBridge();
          },
          trigger() {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            shutter.snapClosed(shutterClosed);
            bridgeSolid = !shutterClosed;
            applyBridge();
            if (K.sfx) K.sfx('switch');
            return true;
          },
          state: () => ({ id: spec.id, num: spec.num, kind: spec.kind, shutterClosed, bridgeSolid }),
        });
        break;
      }

      // ----------------------------------------------------------- #6 Beam-Splitter / Polarity-Inverter Prism
      case 'beam-splitter': {
        const yawAngles = [0.72, 0, -0.72] as const;
        let angleIdx = 0;
        let curYaw: number = yawAngles[0];
        let aligned = false;
        let litBoth = false;
        let chimeLatched = false;

        const [mx, mz] = spec.mirrorPos;
        const [sx, sz] = spec.splitterPos;
        const [ox, oz] = spec.sunOrbPos;
        const [ix, iz] = spec.inverterPos;
        const [ex, ez] = spec.eclipseOrbPos;

        const mirror = buildSandboxMirror(
          'st6_in',
          mx,
          mz,
          yawAngles,
          0,
          () => {
            angleIdx = (angleIdx + 1) % yawAngles.length;
            if (K.sfx) K.sfx('switch');
          },
          () => `Rotate Splitter Mirror (${angleIdx + 1}/${yawAngles.length})`
        );

        // Grounded crystal splitter pedestal
        const sWy = gAt(sx, sz);
        const splitPed = vdToMesh('St6SplitPed', cylVD(0.45, 0.58, 1.05, 8), stoneMat, scene);
        splitPed.position.set(OX + sx, sWy + 0.5, OZ + sz);
        splitPed.receiveShadows = true;
        splitPed.parent = group;
        K.addShadowCaster(splitPed, false);
        const splitCrystalMat = makeEmissiveMat('St6SplitCrystalMat', 0x7aa4d6);
        const splitCrystal = vdToMesh('St6SplitCrystal', octaVD(0.42), splitCrystalMat, scene);
        splitCrystal.position.set(OX + sx, sWy + 1.38, OZ + sz);
        splitCrystal.parent = group;
        K.colCyl(OX + sx, OZ + sz, 0.58, sWy, sWy + 1.8, { noCam: true, surface: 'stone' });

        // Grounded violet Polarity Inverter lens arch
        const iWy = gAt(ix, iz);
        const invGrp = new TransformNode('St6InverterGrp', scene);
        invGrp.position.set(OX + ix, iWy, OZ + iz);
        invGrp.parent = group;
        for (const dz of [-0.42, 0.42]) {
          const p = vdToMesh(`St6InvPost_${dz}`, boxGeo(0.22, 1.85, 0.22), darkStoneMat, scene);
          p.position.set(0, 0.9, dz);
          p.receiveShadows = true;
          p.parent = invGrp;
          K.addShadowCaster(p, false);
        }
        const invTop = vdToMesh('St6InvTop', boxGeo(0.26, 0.2, 1.08), bronzeMat, scene);
        invTop.position.set(0, 1.86, 0);
        invTop.parent = invGrp;
        const invLensMat = makeEmissiveMat('St6InvLensMat', 0xa64dff, 0.72, false);
        const invLens = vdToMesh('St6InvLens', boxGeo(0.14, 0.88, 0.68), invLensMat, scene);
        invLens.position.set(0, 1.38, 0);
        invLens.parent = invGrp;
        K.colBox(OX + ix, iWy, OZ + iz, 0.4, 1.9, 1.05, 0, { occlude: false, noCam: true, surface: 'stone' });

        // Grounded Sun Orb & Eclipse Orb pedestals
        const buildOrbPedestal = (id: string, px: number, pz: number, idleHex: number) => {
          const py = gAt(px, pz);
          const p = vdToMesh(`${id}_ped`, cylVD(0.42, 0.55, 1.05, 8), darkStoneMat, scene);
          p.position.set(OX + px, py + 0.5, OZ + pz);
          p.receiveShadows = true;
          p.parent = group;
          K.addShadowCaster(p, false);
          const mat = makeEmissiveMat(`${id}_orbMat`, idleHex);
          const orb = vdToMesh(`${id}_orb`, octaVD(0.36), mat, scene);
          orb.position.set(OX + px, py + 1.42, OZ + pz);
          orb.parent = group;
          K.colCyl(OX + px, OZ + pz, 0.54, py, py + 1.8, { noCam: true, surface: 'stone' });
          return { orb, mat };
        };
        const sunOrb = buildOrbPedestal('St6SunOrb', ox, oz, 0x3b4d6b);
        const eclOrb = buildOrbPedestal('St6EclOrb', ex, ez, 0x382452);

        // Live split beams
        const beamNorth = makeSegmentBeam('St6BeamNorth', 0xffd25a, 0.22);
        const beamEastPre = makeSegmentBeam('St6BeamEastPre', 0xffd25a, 0.22);
        const beamEastPost = makeSegmentBeam('St6BeamEastPost', 0xb64eff, 0.22);

        const mirrorProbe = new Vector3(OX + mx, mirror.wy + 1.2, OZ + mz);

        runtimes.push({
          spec,
          tick(dt, _clockT, animT, sunExpFn, _antiShade, isDay) {
            const targetYaw = yawAngles[angleIdx];
            curYaw += (targetYaw - curYaw) * Math.min(1, dt * 10);
            const sunLit = isDay && sunExpFn(mirrorProbe) > 0.25;
            aligned = angleIdx === 1 && Math.abs(curYaw) < 0.08;
            litBoth = aligned && sunLit;

            mirror.setPose(curYaw, sunLit, aligned ? Math.hypot(sx - mx, sz - mz) : 5.5);
            beamNorth.setSpan(OX + sx, OZ + sz, OX + ox, OZ + oz, mirror.beamY, litBoth);
            beamEastPre.setSpan(OX + sx, OZ + sz, OX + ix, OZ + iz, mirror.beamY, litBoth);
            beamEastPost.setSpan(OX + ix, OZ + iz, OX + ex, OZ + ez, mirror.beamY, litBoth);

            splitCrystal.rotation.y = animT * (litBoth ? 2.2 : 0.6);
            sunOrb.orb.rotation.y = animT * (litBoth ? 2.0 : 0.4);
            eclOrb.orb.rotation.y = -animT * (litBoth ? 2.0 : 0.4);

            if (litBoth) {
              splitCrystalMat.emissiveColor.set(1.5, 1.35, 0.9);
              sunOrb.mat.emissiveColor.set(1.6, 1.28, 0.35);
              eclOrb.mat.emissiveColor.set(1.05, 0.38, 1.55);
              if (!chimeLatched) {
                chimeLatched = true;
                if (K.sfx) K.sfx('open');
                emitSparkBurst(OX + ox, gAt(ox, oz) + 1.4, OZ + oz, false, 14);
                emitSparkBurst(OX + ex, gAt(ex, ez) + 1.4, OZ + ez, true, 14);
              }
            } else {
              chimeLatched = false;
              splitCrystalMat.emissiveColor.set(0.35, 0.5, 0.72);
              sunOrb.mat.emissiveColor.set(0.24, 0.32, 0.46);
              eclOrb.mat.emissiveColor.set(0.26, 0.16, 0.38);
            }
          },
          reset() {
            angleIdx = 0;
            curYaw = yawAngles[0];
            aligned = false;
            litBoth = false;
            chimeLatched = false;
            beamNorth.setSpan(0, 0, 0, 0, 0, false);
            beamEastPre.setSpan(0, 0, 0, 0, 0, false);
            beamEastPost.setSpan(0, 0, 0, 0, 0, false);
          },
          trigger() {
            angleIdx = (angleIdx + 1) % yawAngles.length;
            curYaw = yawAngles[angleIdx];
            if (K.sfx) K.sfx('switch');
            return true;
          },
          lightAt(p) {
            if (!litBoth) return 0;
            const d1 = distToSegXZ(p.x, p.z, OX + mx, OZ + mz, OX + ox, OZ + oz).dist;
            const d2 = distToSegXZ(p.x, p.z, OX + sx, OZ + sz, OX + ix, OZ + iz).dist;
            return Math.min(d1, d2) < 1.1 ? 0.9 : 0;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            angleIdx,
            aligned,
            sunOrbLit: litBoth,
            eclipseOrbLit: litBoth,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #7 Sun-Battery Pillar
      case 'sun-battery': {
        const [px, pz] = spec.pillarPos;
        const [bx, bz] = spec.beaconPos;
        const pWy = gAt(px, pz);
        const pWx = OX + px;
        const pWz = OZ + pz;

        const shutter = buildOverheadShutter('st7_bat', px, pz, 3.6, 3.4, 3.5, 1);
        let shutterClosed = false;
        let charge = 0;

        const lever = buildLever(
          'st7_bat',
          spec.leverPos[0],
          spec.leverPos[1],
          () => (shutterClosed ? 'Open Battery Shutter (Charge in Sun)' : 'Close Battery Shutter (Test 10 s Hold)'),
          () => {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            if (K.sfx) K.sfx('switch');
          }
        );

        // Grounded battery pillar + visible rising/draining charge sleeve & ring
        const batGrp = new TransformNode('St7BatteryGrp', scene);
        batGrp.position.set(pWx, pWy, pWz);
        batGrp.parent = group;

        const base = vdToMesh('St7BatBase', cylVD(0.7, 0.85, 0.34, 10), darkStoneMat, scene);
        base.position.y = 0.15;
        base.receiveShadows = true;
        base.parent = batGrp;
        K.addShadowCaster(base, false);

        const core = vdToMesh('St7BatCore', cylVD(0.38, 0.42, 2.2, 10), stoneMat, scene);
        core.position.y = 1.32;
        core.receiveShadows = true;
        core.parent = batGrp;
        K.addShadowCaster(core, false);

        const chargeBarMat = makeEmissiveMat('St7ChargeBarMat', 0xffcc4d, 0.9, false);
        const chargeBar = vdToMesh('St7ChargeBar', cylVD(0.48, 0.48, 1.9, 14), chargeBarMat, scene);
        chargeBar.position.y = 0.42;
        chargeBar.scaling.y = 0.02;
        chargeBar.parent = batGrp;

        const chargeRingMat = makeEmissiveMat('St7ChargeRingMat', 0xffe484);
        const chargeRing = vdToMesh('St7ChargeRing', torusVD(0.62, 0.08, 10, 24), chargeRingMat, scene);
        chargeRing.position.y = 0.42;
        chargeRing.parent = batGrp;

        const batHalo = makeGroundHalo('St7BatHalo', 4.2, 0xffc860, batGrp, 0.4);
        batHalo.mesh.setEnabled(false);

        K.colCyl(pWx, pWz, 0.82, pWy, pWy + 2.5, { noCam: true, surface: 'stone' });

        // Grounded indicator conduit from pillar -> indicator beacon
        const condLen = Math.hypot(bx - px, bz - pz);
        const condMat = makeEmissiveMat('St7CondMat', 0x354866);
        condMat.zOffset = -2;
        const condMesh = vdToMesh('St7Cond', boxGeo(condLen, 0.07, 0.26), condMat, scene);
        condMesh.position.set(OX + (px + bx) * 0.5, gAt((px + bx) * 0.5, (pz + bz) * 0.5) + 0.04, OZ + (pz + bz) * 0.5);
        condMesh.parent = group;

        const bWy = gAt(bx, bz);
        const bPed = vdToMesh('St7BeaconPed', cylVD(0.36, 0.48, 0.9, 8), darkStoneMat, scene);
        bPed.position.set(OX + bx, bWy + 0.43, OZ + bz);
        bPed.receiveShadows = true;
        bPed.parent = group;
        K.addShadowCaster(bPed, false);
        const bOrbMat = makeEmissiveMat('St7BeaconOrbMat', 0x354866);
        const bOrb = vdToMesh('St7BeaconOrb', octaVD(0.34), bOrbMat, scene);
        bOrb.position.set(OX + bx, bWy + 1.24, OZ + bz);
        bOrb.parent = group;

        const batLamp = makeLampEntry('Sun-Battery Pillar', pWx, pWy, pWz, 0);
        const probePos = new Vector3(pWx, pWy + 2.1, pWz);
        shutter.snapClosed(false);

        const syncVisuals = (animT: number) => {
          const active = charge > 0.02;
          const wantR = active ? 4.2 : 0;
          if (Math.abs(batLamp.r - wantR) > 0.01) {
            batLamp.r = wantR;
            lampsDirty = true;
          }
          const barH = Math.max(0.02, charge);
          chargeBar.scaling.y = barH;
          chargeBar.position.y = 0.35 + barH * 0.95;
          chargeRing.position.y = 0.35 + charge * 1.9;
          batHalo.mesh.setEnabled(active);
          batHalo.mat.alpha = active ? 0.18 + 0.32 * charge : 0;
          bOrb.rotation.y = animT * (active ? 2.0 : 0.4);
          if (active) {
            const g = 0.65 + 0.85 * charge;
            chargeBarMat.emissiveColor.set(1.4 * g, 1.08 * g, 0.32 * g);
            condMat.emissiveColor.set(1.35 * g, 1.05 * g, 0.3 * g);
            bOrbMat.emissiveColor.set(1.5 * g, 1.2 * g, 0.38 * g);
          } else {
            chargeBarMat.emissiveColor.set(0.22, 0.28, 0.42);
            condMat.emissiveColor.set(0.22, 0.3, 0.44);
            bOrbMat.emissiveColor.set(0.22, 0.3, 0.44);
          }
        };

        runtimes.push({
          spec,
          tick(dt, _clockT, animT, sunExpFn, _antiShade, isDay) {
            shutter.setClosed(shutterClosed, dt);
            const lit = isDay && !shutterClosed && sunExpFn(probePos) > 0.25;
            if (lit) {
              charge = clamp(charge + dt / 2.8, 0, 1);
            } else {
              charge = clamp(charge - dt / spec.holdSec, 0, 1);
            }
            syncVisuals(animT);
          },
          reset() {
            shutterClosed = false;
            charge = 0;
            lever.setOn(false);
            shutter.snapClosed(false);
            syncVisuals(0);
          },
          trigger() {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            shutter.snapClosed(shutterClosed);
            if (K.sfx) K.sfx('switch');
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            shutterClosed,
            charge: +charge.toFixed(3),
            lampActive: batLamp.r > 0,
            remainingSec: +(charge * spec.holdSec).toFixed(2),
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #8 Orrery / Louvre Moving Shadows (synced to zones.ts)
      case 'orrery-louvre': {
        const [rcx, rcz] = spec.rotorCenter;
        const rWy = gAt(rcx, rcz);
        const rWx = OX + rcx;
        const rWz = OZ + rcz;

        // Grounded bronze & stone central orrery mast
        const mastBase = vdToMesh('St8MastBase', cylVD(0.65, 0.8, 0.35, 10), darkStoneMat, scene);
        mastBase.position.set(rWx, rWy + 0.16, rWz);
        mastBase.receiveShadows = true;
        mastBase.parent = group;
        K.addShadowCaster(mastBase, false);

        const mast = vdToMesh('St8Mast', cylVD(0.24, 0.32, 3.35, 10), bronzeMat, scene);
        mast.position.set(rWx, rWy + 1.66, rWz);
        mast.receiveShadows = true;
        mast.parent = group;
        K.addShadowCaster(mast, false);
        K.colCyl(rWx, rWz, 0.55, rWy, rWy + 3.4, { noCam: true, surface: 'stone' });

        // Overhead rotating 2-arm orrery shadow bar (synced 1:1 to st8_orrery_rotor in zones.ts)
        const rotorHub = new TransformNode('St8RotorHub', scene);
        rotorHub.position.set(rWx, rWy + 3.25, rWz);
        rotorHub.parent = group;

        const armBar = vdToMesh('St8RotorArm', boxGeo(spec.rotorRadius * 2, 0.18, 0.85), darkStoneMat, scene);
        armBar.parent = rotorHub;
        const capRing = vdToMesh('St8RotorCap', torusVD(0.5, 0.08, 8, 20), bronzeMat, scene);
        capRing.parent = rotorHub;

        // Grounded 4-post louvre pergola frame + 3 tilting roof slats (synced 1:1 to st8_louvre_shutter)
        const [lx0, lz0, lx1, lz1] = spec.louvreRect;
        const lW = lx1 - lx0;
        const lD = lz1 - lz0;
        const lCx = (lx0 + lx1) * 0.5;
        const lCz = (lz0 + lz1) * 0.5;
        const lWy = gAt(lCx, lCz);

        for (const px of [lx0, lx1]) {
          for (const pz of [lz0, lz1]) {
            const py = gAt(px, pz);
            const post = vdToMesh(`St8LouvrePost_${px}_${pz}`, boxGeo(0.32, 3.4, 0.32), darkStoneMat, scene);
            post.position.set(OX + px, py + 1.68, OZ + pz);
            post.receiveShadows = true;
            post.parent = group;
            K.addShadowCaster(post, false);
            K.colBox(OX + px, py, OZ + pz, 0.34, 3.4, 0.34, 0, { occlude: false, noCam: true, surface: 'stone' });
          }
        }
        for (const px of [lx0, lx1]) {
          const rail = vdToMesh(`St8LouvreRail_${px}`, boxGeo(0.28, 0.24, lD + 0.32), stoneMat, scene);
          rail.position.set(OX + px, lWy + 3.28, OZ + lCz);
          rail.parent = group;
        }

        const slatMeshes: Mesh[] = [];
        for (let k = 0; k < spec.louvreSegs.length; k++) {
          const [a, b] = spec.louvreSegs[k];
          const midZ = (a + b) * 0.5;
          const slatD = Math.max(0.5, b - a);
          const slat = vdToMesh(`St8LouvreSlat_${k}`, boxGeo(lW - 0.36, 0.14, slatD * 0.92), bronzeMat, scene);
          slat.position.set(OX + lCx, lWy + 3.26, OZ + midZ);
          slat.parent = group;
          slatMeshes.push(slat);
        }

        // Grounded safe lamp alcove post beside Station #8
        const [alx, alz] = spec.lampPos;
        const aWy = gAt(alx, alz);
        const aGrp = new TransformNode('St8LampAlcove', scene);
        aGrp.position.set(OX + alx, aWy, OZ + alz);
        aGrp.parent = group;
        const aBase = vdToMesh('St8LampBase', cylVD(0.42, 0.54, 0.26, 8), stoneMat, scene);
        aBase.position.y = 0.12;
        aBase.parent = aGrp;
        const aPost = vdToMesh('St8LampPost', cylVD(0.11, 0.14, 2.3, 8), bronzeMat, scene);
        aPost.position.y = 1.2;
        aPost.parent = aGrp;
        K.addShadowCaster(aPost, false);
        const aGlobe = vdToMesh('St8LampGlobe', octaVD(0.3), makeEmissiveMat('St8LampGlobeMat', 0xffcc66), scene);
        aGlobe.position.y = 2.48;
        aGlobe.parent = aGrp;
        makeGroundHalo('St8LampHalo', 3.4, 0xffc864, aGrp, 0.38);
        K.colCyl(OX + alx, OZ + alz, 0.35, aWy, aWy + 2.5, { noCam: true, surface: 'stone' });
        makeLampEntry('Station #8 Alcove Lamp', OX + alx, aWy, OZ + alz, 3.4);

        let curAngleDeg = 0;
        let closedSlats = 0;

        runtimes.push({
          spec,
          tick(dt, clockT) {
            const cyc = (w.day || 60) + (w.night || 20);
            const tw = cyc > 0 ? posMod(clockT, cyc) : clockT;
            curAngleDeg = posMod((360 * tw) / spec.rotorPeriod, 360);
            rotorHub.rotation.y = -(curAngleDeg * Math.PI) / 180;

            closedSlats = 0;
            for (let k = 0; k < slatMeshes.length; k++) {
              const ph = posMod(tw - k * spec.louvreStep, spec.louvrePeriod);
              const isShaded = ph >= spec.louvreOpen;
              if (isShaded) closedSlats++;
              const targetRx = isShaded ? 0 : Math.PI * 0.46;
              slatMeshes[k].rotation.x += (targetRx - slatMeshes[k].rotation.x) * Math.min(1, dt * 10);
            }
          },
          reset() {},
          trigger() {
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            rotorAngleDeg: +curAngleDeg.toFixed(1),
            closedSlats,
            totalSlats: slatMeshes.length,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #9 Reclamation Beacon / Chain-Ignition Brazier
      case 'reclamation-beacons': {
        const [cx0, cz0, cx1, cz1] = spec.canopyRect;
        const cW = cx1 - cx0;
        const cD = cz1 - cz0;
        const cCx = (cx0 + cx1) * 0.5;
        const cCz = (cz0 + cz1) * 0.5;
        const cWy = gAt(cCx, cCz);

        // Grounded shaded pergola canopy casting real physical shade over both braziers
        for (const px of [cx0, cx1]) {
          for (const pz of [cz0, cz1]) {
            const py = gAt(px, pz);
            const post = vdToMesh(`St9Post_${px}_${pz}`, boxGeo(0.36, 3.4, 0.36), darkStoneMat, scene);
            post.position.set(OX + px, py + 1.68, OZ + pz);
            post.receiveShadows = true;
            post.parent = group;
            K.addShadowCaster(post, false);
            K.colBox(OX + px, py, OZ + pz, 0.38, 3.4, 0.38, 0, { occlude: false, noCam: true, surface: 'stone' });
          }
        }
        const canopy = vdToMesh('St9Canopy', boxGeo(cW + 0.5, 0.3, cD + 0.5), darkStoneMat, scene);
        canopy.position.set(OX + cCx, cWy + 3.42, OZ + cCz);
        canopy.receiveShadows = true;
        canopy.parent = group;
        K.addShadowCaster(canopy, false);
        w.occ.push({
          type: 'box',
          x: OX + cCx,
          z: OZ + cCz,
          y0: cWy + 3.25,
          y1: cWy + 3.6,
          hw: (cW + 0.5) * 0.5,
          hd: (cD + 0.5) * 0.5,
          c: 1,
          s: 0,
          t: 0,
        });

        const [b1x, b1z] = spec.beacon1Pos;
        const [b2x, b2z] = spec.beacon2Pos;
        const [mx, mz] = spec.mirrorPos;

        const buildBrazier = (id: string, lx: number, lz: number, name: string) => {
          const wy = gAt(lx, lz);
          const wx = OX + lx;
          const wz = OZ + lz;
          const grp = new TransformNode(`Brazier_${id}`, scene);
          grp.position.set(wx, wy, wz);
          grp.parent = group;

          const base = vdToMesh(`BrazierBase_${id}`, cylVD(0.62, 0.78, 0.36, 8), darkStoneMat, scene);
          base.position.y = 0.16;
          base.receiveShadows = true;
          base.parent = grp;
          K.addShadowCaster(base, false);

          const bowl = vdToMesh(`BrazierBowl_${id}`, cylVD(0.76, 0.52, 0.52, 8), bronzeMat, scene);
          bowl.position.y = 0.6;
          bowl.receiveShadows = true;
          bowl.parent = grp;
          K.addShadowCaster(bowl, false);

          const flameMat = makeEmissiveMat(`BrazierFlameMat_${id}`, 0xffb84d);
          const flame = vdToMesh(`BrazierFlame_${id}`, octaVD(0.42), flameMat, scene);
          flame.position.y = 1.24;
          flame.setEnabled(false);
          flame.parent = grp;

          const halo = makeGroundHalo(`BrazierHalo_${id}`, 4.2, 0xffbe55, grp, 0.42);
          halo.mesh.setEnabled(false);

          K.colCyl(wx, wz, 0.75, wy, wy + 1.1, { noCam: true, surface: 'stone' });
          const lamp = makeLampEntry(name, wx, wy, wz, 0);
          return { grp, flame, halo, lamp, wx, wy, wz };
        };

        const b1 = buildBrazier('1', b1x, b1z, 'Reclamation Beacon I');
        const b2 = buildBrazier('2', b2x, b2z, 'Reclamation Beacon II');

        // Grounded conduit linking Beacon 1 -> Beacon 2
        const chainLen = Math.hypot(b2x - b1x, b2z - b1z);
        const chainCondMat = makeEmissiveMat('St9ChainCondMat', 0x354866);
        chainCondMat.zOffset = -2;
        const chainCond = vdToMesh('St9ChainCond', boxGeo(0.24, 0.06, chainLen), chainCondMat, scene);
        chainCond.position.set(OX + (b1x + b2x) * 0.5, gAt((b1x + b2x) * 0.5, (b1z + b2z) * 0.5) + 0.04, OZ + (b1z + b2z) * 0.5);
        chainCond.rotation.y = Math.atan2(b2x - b1x, b2z - b1z);
        chainCond.parent = group;

        // Rotatable Sun Mirror in open sunlight aiming at Beacon 1 on index 1
        const aimYaw = Math.atan2(b1x - mx, b1z - mz);
        const yawAngles = [aimYaw + 0.72, aimYaw, aimYaw - 0.72] as const;
        let angleIdx = 0;
        let curYaw: number = yawAngles[0];
        let beacon1Lit = false;
        let beacon2Lit = false;
        let chainTimer = -1;

        const mirror = buildSandboxMirror(
          'st9_reclaim',
          mx,
          mz,
          yawAngles,
          0,
          () => {
            angleIdx = (angleIdx + 1) % yawAngles.length;
            if (K.sfx) K.sfx('switch');
          },
          () => `Rotate Reclamation Mirror (${angleIdx + 1}/${yawAngles.length})`
        );
        const mirrorProbe = new Vector3(OX + mx, mirror.wy + 1.2, OZ + mz);

        const ignite1 = () => {
          if (beacon1Lit) return;
          beacon1Lit = true;
          b1.flame.setEnabled(true);
          b1.halo.mesh.setEnabled(true);
          b1.lamp.r = 4.2;
          chainTimer = 0.4;
          chainCondMat.emissiveColor.set(1.5, 1.15, 0.35);
          lampsDirty = true;
          if (K.sfx) K.sfx('open');
          emitSparkBurst(b1.wx, b1.wy + 1.2, b1.wz, false, 20);
        };

        const ignite2 = () => {
          if (beacon2Lit) return;
          beacon2Lit = true;
          b2.flame.setEnabled(true);
          b2.halo.mesh.setEnabled(true);
          b2.lamp.r = 4.2;
          lampsDirty = true;
          if (K.sfx) K.sfx('open');
          emitSparkBurst(b2.wx, b2.wy + 1.2, b2.wz, false, 22);
        };

        runtimes.push({
          spec,
          tick(dt, _clockT, animT, sunExpFn, _antiShade, isDay) {
            const targetYaw = yawAngles[angleIdx];
            curYaw += (targetYaw - curYaw) * Math.min(1, dt * 10);
            const sunLit = isDay && sunExpFn(mirrorProbe) > 0.25;
            const aimed = angleIdx === 1 && Math.abs(curYaw - aimYaw) < 0.08;
            mirror.setPose(curYaw, sunLit, aimed ? Math.hypot(b1x - mx, b1z - mz) : 5.0);

            if (sunLit && aimed && !beacon1Lit) {
              ignite1();
            }
            if (chainTimer >= 0) {
              chainTimer -= dt;
              if (chainTimer <= 0) {
                chainTimer = -1;
                ignite2();
              }
            }
            if (beacon1Lit) {
              b1.flame.rotation.y = animT * 2.2;
              b1.flame.scaling.y = 1 + 0.14 * Math.sin(animT * 9);
            }
            if (beacon2Lit) {
              b2.flame.rotation.y = -animT * 2.2;
              b2.flame.scaling.y = 1 + 0.14 * Math.cos(animT * 8.5);
            }
          },
          reset() {
            angleIdx = 0;
            curYaw = yawAngles[0];
            beacon1Lit = false;
            beacon2Lit = false;
            chainTimer = -1;
            b1.flame.setEnabled(false);
            b1.halo.mesh.setEnabled(false);
            b1.lamp.r = 0;
            b2.flame.setEnabled(false);
            b2.halo.mesh.setEnabled(false);
            b2.lamp.r = 0;
            chainCondMat.emissiveColor.set(0.22, 0.3, 0.44);
            lampsDirty = true;
          },
          trigger() {
            angleIdx = 1;
            curYaw = yawAngles[1];
            ignite1();
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            angleIdx,
            beacon1Lit,
            beacon2Lit,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #10 Shadow-Cast Occlusion (Foto's own shadow)
      case 'self-shadow': {
        const [ex, ez] = spec.emitterPos;
        const [rx, rz] = spec.receptorPos;
        const [sx, sz] = spec.spotPos;
        const eWy = gAt(ex, ez);
        const rWy = gAt(rx, rz);
        const sWy = gAt(sx, sz);
        const beamY = eWy + 0.85;

        // Grounded emitter pedestal
        const emPed = vdToMesh('St10EmitterPed', cylVD(0.38, 0.48, 1.15, 8), bronzeMat, scene);
        emPed.position.set(OX + ex, eWy + 0.56, OZ + ez);
        emPed.receiveShadows = true;
        emPed.parent = group;
        K.addShadowCaster(emPed, false);
        const emLens = vdToMesh('St10EmitterLens', octaVD(0.24), makeEmissiveMat('St10EmLensMat', 0xffd264), scene);
        emLens.position.set(OX + ex, beamY, OZ + ez);
        emLens.parent = group;
        K.colCyl(OX + ex, OZ + ez, 0.48, eWy, eWy + 1.2, { noCam: true, surface: 'stone' });

        // Grounded receptor sensor post
        const recPost = vdToMesh('St10RecPost', boxGeo(0.56, 1.45, 0.56), darkStoneMat, scene);
        recPost.position.set(OX + rx, rWy + 0.7, OZ + rz);
        recPost.receiveShadows = true;
        recPost.parent = group;
        K.addShadowCaster(recPost, false);
        const recOrbMat = makeEmissiveMat('St10RecOrbMat', 0xffd264);
        const recOrb = vdToMesh('St10RecOrb', octaVD(0.34), recOrbMat, scene);
        recOrb.position.set(OX + rx, rWy + 1.66, OZ + rz);
        recOrb.parent = group;
        K.colBox(OX + rx, rWy, OZ + rz, 0.6, 1.5, 0.6, 0, { occlude: false, noCam: true, surface: 'stone' });

        // Marked grounded floor disc where Foto stands to cast own shadow
        const discGrp = new TransformNode('St10SpotGrp', scene);
        discGrp.position.set(OX + sx, sWy, OZ + sz);
        discGrp.parent = group;
        const discMesh = vdToMesh('St10SpotDisc', cylVD(1.05, 1.12, 0.06, 24), bronzeMat, scene);
        discMesh.position.y = 0.03;
        discMesh.receiveShadows = true;
        discMesh.parent = discGrp;
        const spotRing = makeGroundHalo('St10SpotRing', 1.22, 0xffd264, discGrp, 0.55);

        const beam = makeSegmentBeam('St10Beam', 0xffd264, 0.18);
        let occludedByFoto = false;
        let forcedOcclude = false;

        runtimes.push({
          spec,
          tick(_dt, _clockT, animT) {
            const p = K.P.pos;
            const eWx = OX + ex, eWz = OZ + ez;
            const rWx = OX + rx, rWz = OZ + rz;
            const seg = distToSegXZ(p.x, p.z, eWx, eWz, rWx, rWz);
            const hitFoto = forcedOcclude || (seg.dist < 0.85 && seg.t > 0.08 && seg.t < 0.92 && Math.abs(p.y - sWy) < 1.8);

            if (hitFoto && !occludedByFoto) {
              occludedByFoto = true;
              if (K.sfx) K.sfx('open');
              emitSparkBurst(rWx, rWy + 1.65, rWz, true, 16);
            } else if (!hitFoto && occludedByFoto) {
              occludedByFoto = false;
            }

            if (hitFoto) {
              const stopT = forcedOcclude ? 0.5 : clamp(seg.t, 0.1, 0.92);
              beam.setSpan(eWx, eWz, lerp(eWx, rWx, stopT), lerp(eWz, rWz, stopT), beamY, true);
              recOrbMat.emissiveColor.set(1.1, 0.36, 1.6);
              spotRing.mat.emissiveColor.set(0.95, 0.36, 1.5);
              recOrb.rotation.y = animT * 2.8;
            } else {
              beam.setSpan(eWx, eWz, rWx, rWz, beamY, true);
              recOrbMat.emissiveColor.set(1.4, 1.1, 0.35);
              spotRing.mat.emissiveColor.set(1.3, 1.0, 0.35);
              recOrb.rotation.y = animT * 0.6;
            }
          },
          reset() {
            occludedByFoto = false;
            forcedOcclude = false;
          },
          trigger() {
            forcedOcclude = !forcedOcclude;
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            occludedByFoto,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #11 Light-Grown Vine or Lift
      case 'light-vine-lift': {
        const [lx, lz] = spec.liftPos;
        const [tx, tz] = spec.terracePos;
        const th = spec.terraceH;
        const lWy = gAt(lx, lz);
        const lWx = OX + lx;
        const lWz = OZ + lz;

        // Grounded elevated stone terrace + grounded north descent ramp
        const tWy = gAt(tx, tz);
        K.box(OX + tx, tWy, OZ + tz, 3.8, th, 4.2, stoneMat, 0, { surface: 'stone' });
        addGroundedRamp('St11TerraceRamp', tx, tz + 2.1, th, tz + 6.5, 0, 2.6);

        // Grounded overhead shutter frame over the lift (starts CLOSED so player opens it to watch vine grow)
        const shutter = buildOverheadShutter('st11_vine', lx, lz, 3.4, 3.4, 4.2, 1);
        let shutterClosed = true;
        let growFrac = 0;
        let locked = false;

        const lever = buildLever(
          'st11_vine',
          spec.leverPos[0],
          spec.leverPos[1],
          () => (locked ? 'Vine Lift Grown & Locked' : shutterClosed ? 'Open Shutter (Grow Vine Lift)' : 'Close Shutter'),
          () => {
            shutterClosed = !shutterClosed;
            lever.setOn(!shutterClosed);
            if (K.sfx) K.sfx('switch');
          }
        );

        // Grounded stone lift socket base
        const basePad = vdToMesh('St11LiftBase', boxGeo(2.6, 0.14, 2.6), darkStoneMat, scene);
        basePad.position.set(lWx, lWy + 0.05, lWz);
        basePad.receiveShadows = true;
        basePad.parent = group;

        // 4 grounded growing vine stalks anchoring the platform to the ground at all heights
        const vineStalks: Mesh[] = [];
        for (const sx of [-0.9, 0.9]) {
          for (const sz of [-0.9, 0.9]) {
            const stalk = vdToMesh(`St11Vine_${sx}_${sz}`, cylVD(0.14, 0.18, 1.0, 8), vineMat, scene);
            stalk.position.set(lWx + sx, lWy + 0.12, lWz + sz);
            stalk.scaling.y = 0.25;
            stalk.parent = group;
            K.addShadowCaster(stalk, false);
            vineStalks.push(stalk);
          }
        }

        // Rising platform mesh + dynamic BoxCollider
        const platMat = K.M(0x6e8c4e, { roughness: 0.72, metalness: 0.08, emissive: 0x2a4a1a, emissiveIntensity: 0.35 });
        const platMesh = vdToMesh('St11LiftPlat', boxGeo(2.35, 0.24, 2.35), platMat, scene);
        platMesh.position.set(lWx, lWy + 0.13, lWz);
        platMesh.receiveShadows = true;
        platMesh.parent = group;
        K.addShadowCaster(platMesh, false);

        const liftCol = K.colBox(lWx, lWy, lWz, 2.35, 0.25, 2.35, 0, {
          occlude: false,
          noCam: true,
          surface: 'stone',
        });

        const probePos = new Vector3(lWx, lWy + 2.8, lWz);

        const syncLift = () => {
          const topY = lWy + 0.25 + growFrac * (th - 0.25);
          const prevY1 = liftCol.y1;
          liftCol.y0 = lWy;
          liftCol.y1 = topY;
          platMesh.position.y = topY - 0.12;
          const stalkH = Math.max(0.18, topY - lWy - 0.12);
          for (const s of vineStalks) {
            s.scaling.y = stalkH;
            s.position.y = lWy + stalkH * 0.5;
          }
          // Smoothly lift Foto if standing on top of the growing platform
          const dy = topY - prevY1;
          if (dy > 0 && K.P) {
            const p = K.P.pos;
            if (Math.abs(p.x - lWx) <= 1.3 && Math.abs(p.z - lWz) <= 1.3 && Math.abs(p.y - prevY1) < 0.4) {
              p.y = topY;
            }
          }
        };

        shutter.snapClosed(true);
        lever.setOn(false);
        syncLift();

        runtimes.push({
          spec,
          tick(dt, _clockT, _animT, sunExpFn, _antiShade, isDay) {
            shutter.setClosed(shutterClosed, dt);
            if (!locked) {
              const lit = isDay && !shutterClosed && sunExpFn(probePos) > 0.25;
              if (lit) {
                growFrac = clamp(growFrac + dt / 2.8, 0, 1);
                if (growFrac >= 1) {
                  locked = true;
                  if (K.sfx) K.sfx('open');
                  emitSparkBurst(lWx, lWy + th + 0.2, lWz, false, 20);
                }
              }
            }
            syncLift();
          },
          reset() {
            shutterClosed = true;
            growFrac = 0;
            locked = false;
            lever.setOn(false);
            shutter.snapClosed(true);
            syncLift();
          },
          trigger() {
            shutterClosed = false;
            lever.setOn(true);
            shutter.snapClosed(false);
            if (K.sfx) K.sfx('switch');
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            shutterClosed,
            growFrac: +growFrac.toFixed(3),
            locked,
            topY: +liftCol.y1.toFixed(2),
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #12 Carryable Lantern
      case 'carry-lantern': {
        const [px, pz] = spec.pedestalPos;
        const pWx = OX + px;
        const pWz = OZ + pz;
        const pWy = gAt(px, pz);

        // Grounded carved pedestal
        const pedBase = vdToMesh('St12PedBase', cylVD(0.54, 0.68, 0.26, 8), darkStoneMat, scene);
        pedBase.position.set(pWx, pWy + 0.12, pWz);
        pedBase.receiveShadows = true;
        pedBase.parent = group;
        K.addShadowCaster(pedBase, false);

        const pedShaft = vdToMesh('St12PedShaft', cylVD(0.34, 0.44, 0.72, 8), stoneMat, scene);
        pedShaft.position.set(pWx, pWy + 0.56, pWz);
        pedShaft.receiveShadows = true;
        pedShaft.parent = group;
        K.addShadowCaster(pedShaft, false);
        K.colCyl(pWx, pWz, 0.55, pWy, pWy + 0.96, { noCam: true, surface: 'stone' });

        // Portable Lantern mesh (grounded flat base sits solidly on pedestal or ground)
        const lanGrp = new TransformNode('St12LanternGrp', scene);
        lanGrp.position.set(pWx, pWy + 0.92, pWz);
        lanGrp.parent = group;

        const lanFoot = vdToMesh('St12LanFoot', cylVD(0.24, 0.28, 0.08, 10), bronzeMat, scene);
        lanFoot.position.y = 0.04;
        lanFoot.parent = lanGrp;

        const lanCore = vdToMesh('St12LanCore', octaVD(0.24), makeEmissiveMat('St12LanCoreMat', 0xffd466), scene);
        lanCore.position.y = 0.34;
        lanCore.parent = lanGrp;

        const lanCap = vdToMesh('St12LanCap', coneVD(0.24, 0.18, 8), bronzeMat, scene);
        lanCap.position.y = 0.64;
        lanCap.parent = lanGrp;

        const lanHalo = makeGroundHalo('St12LanHalo', 4.0, 0xffcc60, lanGrp, 0.36);

        const lanLamp = makeLampEntry('Carryable Lantern', pWx, pWy, pWz, 4.0);
        lanternShared.carried = false;
        lanternShared.wx = pWx;
        lanternShared.wy = pWy;
        lanternShared.wz = pWz;
        lanternShared.carrySpeedMul = spec.carrySpeedMul;

        let curWx = pWx;
        let curWy = pWy + 0.92;
        let curWz = pWz;
        let onPedestal = true;

        const lanInter: Interactable = {
          pos: new Vector3(pWx, pWy + 0.9, pWz),
          r: 2.5,
          label: () => (lanternShared.carried ? 'Set Down Carryable Lantern' : 'Pick Up Carryable Lantern'),
          use: () => {
            if (!lanternShared.carried) {
              lanternShared.carried = true;
              onPedestal = false;
              if (K.sfx) K.sfx('switch');
              lampsDirty = true;
            } else {
              lanternShared.carried = false;
              const p = K.P.pos;
              curWx = p.x;
              curWz = p.z;
              curWy = gAt(curWx - OX, curWz - OZ);
              lanGrp.position.set(curWx, curWy, curWz);
              lanHalo.mesh.position.y = 0.06;
              lanLamp.pos.set(curWx, curWy, curWz);
              lanLamp.group.position.set(curWx, curWy, curWz);
              lanInter.pos.set(curWx, curWy + 0.6, curWz);
              lanternShared.wx = curWx;
              lanternShared.wy = curWy;
              lanternShared.wz = curWz;
              if (K.sfx) K.sfx('switch');
              lampsDirty = true;
            }
          },
        };
        w.inter.push(lanInter);

        runtimes.push({
          spec,
          tick(_dt, _clockT, animT) {
            lanCore.rotation.y = animT * 1.8;
            if (lanternShared.carried) {
              const p = K.P.pos;
              const f = K.P.face || 0;
              const hx = p.x + Math.sin(f + 0.7) * 0.55;
              const hz = p.z + Math.cos(f + 0.7) * 0.55;
              const hy = p.y + 0.68 + Math.sin(animT * 5) * 0.04;
              const gy = gAt(p.x - OX, p.z - OZ);
              curWx = hx;
              curWy = hy;
              curWz = hz;
              lanGrp.position.set(hx, hy, hz);
              lanHalo.mesh.position.y = gy - hy + 0.06;
              lanLamp.pos.set(p.x, gy, p.z);
              lanLamp.group.position.set(p.x, gy, p.z);
              // Slight rear offset lets closer levers/mirrors win when standing right against them
              lanInter.pos.set(p.x - Math.sin(f) * 1.15, p.y + 0.7, p.z - Math.cos(f) * 1.15);
              lanternShared.wx = p.x;
              lanternShared.wy = gy;
              lanternShared.wz = p.z;
              lampsDirty = true;
            } else {
              const gy = gAt(curWx - OX, curWz - OZ);
              lanHalo.mesh.position.y = onPedestal ? gy - curWy + 0.06 : 0.06;
            }
          },
          reset() {
            lanternShared.carried = false;
            onPedestal = true;
            curWx = pWx;
            curWy = pWy + 0.92;
            curWz = pWz;
            lanGrp.position.set(curWx, curWy, curWz);
            lanHalo.mesh.position.y = pWy - curWy + 0.06;
            lanLamp.pos.set(pWx, pWy, pWz);
            lanLamp.group.position.set(pWx, pWy, pWz);
            lanInter.pos.set(pWx, pWy + 0.9, pWz);
            lanternShared.wx = pWx;
            lanternShared.wy = pWy;
            lanternShared.wz = pWz;
            lampsDirty = true;
          },
          trigger() {
            lanInter.use();
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            carried: lanternShared.carried,
            pos: [+lanternShared.wx.toFixed(2), +lanternShared.wz.toFixed(2)],
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #13 Dual-Phase Platforms (Light-Solid vs Shade-Solid)
      case 'dual-phase': {
        const midX = (spec.lightLaneX + spec.shadeLaneX) * 0.5;
        const h = spec.deckH;
        const zSouthDeck = spec.tileZs[0] - 2.0;
        const zNorthDeck = spec.tileZs[spec.tileZs.length - 1] + 2.0;

        // Grounded south & north launch/landing decks + grounded ramps
        for (const dz of [zSouthDeck, zNorthDeck]) {
          const gy = gAt(midX, dz);
          K.box(OX + midX, gy, OZ + dz, 4.8, h, 1.8, stoneMat, 0, { surface: 'stone' });
        }
        addGroundedRamp('St13RampS', midX, zSouthDeck - 2.9, 0, zSouthDeck - 0.9, h, 3.6);
        addGroundedRamp('St13RampN', midX, zNorthDeck + 0.9, h, zNorthDeck + 2.9, 0, 3.6);

        // Grounded overhead shutter pergola covering both lanes + lever
        const zMid = (spec.tileZs[0] + spec.tileZs[spec.tileZs.length - 1]) * 0.5;
        const shutter = buildOverheadShutter('st13_dual', midX, zMid, 5.6, 5.8, 3.6, -1);
        let shutterClosed = false;
        let isLitNow = true;

        const lever = buildLever(
          'st13_dual',
          spec.leverPos[0],
          spec.leverPos[1],
          () => (shutterClosed ? 'Open Shutter (Solidify Gold Lane)' : 'Close Shutter (Solidify Indigo Lane)'),
          () => {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            if (K.sfx) K.sfx('switch');
          }
        );

        interface PhaseTile {
          col: BoxCollider;
          mat: StandardMaterial;
          gy: number;
          phase: 'light' | 'shade';
        }
        const tiles: PhaseTile[] = [];

        const makeLaneTile = (lx: number, lz: number, phase: 'light' | 'shade', idx: number) => {
          const gy = gAt(lx, lz);
          const wx = OX + lx;
          const wz = OZ + lz;
          // Grounded slender stone column under every tile (zero floating props in either phase!)
          const pillar = vdToMesh(`St13Pillar_${phase}_${idx}`, cylVD(0.22, 0.3, h - 0.16, 8), darkStoneMat, scene);
          pillar.position.set(wx, gy + (h - 0.16) * 0.5, wz);
          pillar.receiveShadows = true;
          pillar.parent = group;

          const mat = makeEmissiveMat(`St13TileMat_${phase}_${idx}`, phase === 'light' ? 0xffcf54 : 0x7b5cff, 0.94, false);
          const slab = vdToMesh(`St13Tile_${phase}_${idx}`, boxGeo(1.75, 0.18, 1.55), mat, scene);
          slab.position.set(wx, gy + h - 0.09, wz);
          slab.parent = group;

          const col = K.colBox(wx, gy + h - 0.18, wz, 1.75, 0.18, 1.55, 0, {
            occlude: false,
            noCam: true,
            surface: 'stone',
          });
          tiles.push({ col, mat, gy, phase });
        };

        for (let i = 0; i < spec.tileZs.length; i++) {
          makeLaneTile(spec.lightLaneX, spec.tileZs[i], 'light', i);
          makeLaneTile(spec.shadeLaneX, spec.tileZs[i], 'shade', i);
        }

        const applyPhase = () => {
          for (const t of tiles) {
            const solid = t.phase === 'light' ? isLitNow : !isLitNow;
            if (solid) {
              t.col.y0 = t.gy + h - 0.18;
              t.col.y1 = t.gy + h;
              t.mat.alpha = 0.94;
              if (t.phase === 'light') t.mat.emissiveColor.set(1.45, 1.15, 0.34);
              else t.mat.emissiveColor.set(0.62, 0.42, 1.45);
            } else {
              t.col.y0 = -1e4;
              t.col.y1 = -1e4 + 0.18;
              t.mat.alpha = 0.18;
              if (t.phase === 'light') t.mat.emissiveColor.set(0.55, 0.45, 0.2);
              else t.mat.emissiveColor.set(0.28, 0.22, 0.52);
            }
          }
        };

        const probePos = new Vector3(OX + midX, gAt(midX, zMid) + h + 0.3, OZ + zMid);
        shutter.snapClosed(false);
        applyPhase();

        runtimes.push({
          spec,
          tick(dt, _clockT, _animT, sunExpFn, _antiShade, isDay) {
            shutter.setClosed(shutterClosed, dt);
            const lit = isDay && !shutterClosed && sunExpFn(probePos) > 0.25;
            if (lit !== isLitNow) {
              isLitNow = lit;
              applyPhase();
            }
          },
          reset() {
            shutterClosed = false;
            isLitNow = true;
            lever.setOn(false);
            shutter.snapClosed(false);
            applyPhase();
          },
          trigger() {
            shutterClosed = !shutterClosed;
            lever.setOn(shutterClosed);
            shutter.snapClosed(shutterClosed);
            isLitNow = !shutterClosed;
            applyPhase();
            if (K.sfx) K.sfx('switch');
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            shutterClosed,
            lightLaneSolid: isLitNow,
            shadeLaneSolid: !isLitNow,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #14 Light-Revealed Path
      case 'light-revealed-path': {
        const [pcx, pcz] = spec.patchCenter;
        const pWy = gAt(pcx, pcz);

        // Grounded dark recessed stone patch + grounded low border curb
        const patch = vdToMesh('St14DarkPatch', boxGeo(6.8, 0.06, 6.8), basinStoneMat, scene);
        patch.position.set(OX + pcx, pWy + 0.025, OZ + pcz);
        patch.receiveShadows = true;
        patch.parent = group;

        // 6 hidden grounded stepping stones flush on the patch
        const stoneMats: StandardMaterial[] = [];
        const stoneAlphas: number[] = [];
        const stoneWorld: { x: number; z: number }[] = [];
        for (let i = 0; i < spec.stones.length; i++) {
          const [sx, sz] = spec.stones[i];
          const sy = gAt(sx, sz);
          const sm = makeEmissiveMat(`St14StoneMat_${i}`, 0xffe07d, 0.08, false);
          sm.zOffset = -1;
          const st = vdToMesh(`St14Stone_${i}`, cylVD(0.68, 0.74, 0.12, 12), sm, scene);
          st.position.set(OX + sx, sy + 0.06, OZ + sz);
          st.parent = group;
          stoneMats.push(sm);
          stoneAlphas.push(0.08);
          stoneWorld.push({ x: OX + sx, z: OZ + sz });
        }

        // Rotatable Sun Mirror sweeping across the hidden stepping-stone trail
        const [mx, mz] = spec.mirrorPos;
        const sweepYaw = Math.atan2(spec.stones[5][0] - mx, spec.stones[5][1] - mz);
        const yawAngles = [sweepYaw - 0.85, sweepYaw, sweepYaw + 0.55] as const;
        let angleIdx = 0;
        let curYaw: number = yawAngles[0];
        let revealedCount = 0;

        const mirror = buildSandboxMirror(
          'st14_reveal',
          mx,
          mz,
          yawAngles,
          0,
          () => {
            angleIdx = (angleIdx + 1) % yawAngles.length;
            if (K.sfx) K.sfx('switch');
          },
          () => `Rotate Path-Reveal Mirror (${angleIdx + 1}/${yawAngles.length})`
        );
        const mirrorProbe = new Vector3(OX + mx, mirror.wy + 1.2, OZ + mz);
        const beamRange = 8.6;

        runtimes.push({
          spec,
          tick(dt, _clockT, _animT, sunExpFn, _antiShade, isDay) {
            const targetYaw = yawAngles[angleIdx];
            curYaw += (targetYaw - curYaw) * Math.min(1, dt * 10);
            const sunLit = isDay && sunExpFn(mirrorProbe) > 0.25;
            mirror.setPose(curYaw, sunLit, beamRange);

            const bx = OX + mx + Math.sin(curYaw) * beamRange;
            const bz = OZ + mz + Math.cos(curYaw) * beamRange;

            revealedCount = 0;
            for (let i = 0; i < stoneWorld.length; i++) {
              const swp = stoneWorld[i];
              const litByMirror = sunLit && distToSegXZ(swp.x, swp.z, OX + mx, OZ + mz, bx, bz).dist < 1.55;
              const litByLantern = Math.hypot(swp.x - lanternShared.wx, swp.z - lanternShared.wz) < 5.4;
              const lit = litByMirror || litByLantern;
              const wantAlpha = lit ? 0.95 : 0.08;
              stoneAlphas[i] += (wantAlpha - stoneAlphas[i]) * Math.min(1, dt * 7);
              stoneMats[i].alpha = stoneAlphas[i];
              if (lit) {
                stoneMats[i].emissiveColor.set(1.5, 1.24, 0.42);
                revealedCount++;
              } else {
                stoneMats[i].emissiveColor.set(0.32, 0.4, 0.56);
              }
            }
          },
          reset() {
            angleIdx = 0;
            curYaw = yawAngles[0];
            revealedCount = 0;
            for (let i = 0; i < stoneMats.length; i++) {
              stoneAlphas[i] = 0.08;
              stoneMats[i].alpha = 0.08;
            }
          },
          trigger() {
            angleIdx = (angleIdx + 1) % yawAngles.length;
            curYaw = yawAngles[angleIdx];
            if (K.sfx) K.sfx('switch');
            return true;
          },
          lightAt(p) {
            const bx = OX + mx + Math.sin(curYaw) * beamRange;
            const bz = OZ + mz + Math.cos(curYaw) * beamRange;
            return distToSegXZ(p.x, p.z, OX + mx, OZ + mz, bx, bz).dist < 1.1 && angleIdx === 1 ? 0.85 : 0;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            angleIdx,
            revealedCount,
            totalStones: stoneWorld.length,
          }),
        });
        break;
      }

      // ----------------------------------------------------------- #15 Safe Lamplight Spots (Sanctuary Finale)
      case 'sanctuary-finale': {
        const [cx, cz] = spec.center;
        const wy = gAt(cx, cz);
        const wx = OX + cx;
        const wz = OZ + cz;
        const fGrp = new TransformNode('St15SanctuaryGrp', scene);
        fGrp.position.set(wx, wy, wz);
        fGrp.parent = group;

        // Grounded warm lamplight refuge ring + 6 grounded low stone bollards
        const ring = makeGroundHalo('St15RefugeRing', spec.ringR, 0xffd068, fGrp, 0.5);
        const nBollards = 6;
        for (let i = 0; i < nBollards; i++) {
          const a = (i / nBollards) * Math.PI * 2 + Math.PI / 6;
          const bx = Math.cos(a) * (spec.ringR + 0.35);
          const bz = Math.sin(a) * (spec.ringR + 0.35);
          const by = gAt(cx + bx, cz + bz);
          const bol = vdToMesh(`St15Bollard_${i}`, cylVD(0.22, 0.28, 0.72, 8), stoneMat, scene);
          bol.position.set(bx, (by - wy) + 0.34, bz);
          bol.receiveShadows = true;
          bol.parent = fGrp;
          K.addShadowCaster(bol, false);
          const cap = vdToMesh(`St15BollardCap_${i}`, octaVD(0.14), makeEmissiveMat(`St15CapMat_${i}`, 0xffd670), scene);
          cap.position.set(bx, (by - wy) + 0.82, bz);
          cap.parent = fGrp;
        }

        runtimes.push({
          spec,
          tick(_dt, _clockT, animT) {
            ring.mat.alpha = 0.42 + 0.14 * Math.sin(animT * 2.4);
          },
          reset() {},
          trigger() {
            return true;
          },
          state: () => ({
            id: spec.id,
            num: spec.num,
            kind: spec.kind,
            ringR: spec.ringR,
          }),
        });
        break;
      }
    }
  }

  // ========================================================================= 5. Public Handle

  function syncDynamicLamps(): void {
    if (!K.fxKit || !K.fxKit.setLamps) return;
    const px = K.P ? K.P.pos.x : OX;
    const pz = K.P ? K.P.pos.z : OZ;
    if (!lampsDirty && Math.hypot(px - lastLampSyncX, pz - lastLampSyncZ) < 2.2) return;
    lampsDirty = false;
    lastLampSyncX = px;
    lastLampSyncZ = pz;
    const activeLamps = (w.lamps || []).filter((l) => l.r > 0.01);
    K.fxKit.setLamps(activeLamps, px, pz);
  }

  return {
    group,
    tick(dt, clockT, animT, sunExpFn, antiShade, isDay) {
      for (const r of runtimes) r.tick(dt, clockT, animT, sunExpFn, antiShade, isDay);
      syncDynamicLamps();
    },
    reset() {
      for (const r of runtimes) r.reset();
      lampsDirty = true;
      syncDynamicLamps();
    },
    speedMul() {
      return lanternShared.carried ? lanternShared.carrySpeedMul : 1;
    },
    lightAt(p) {
      let best = 0;
      for (const r of runtimes) {
        if (r.lightAt) {
          const v = r.lightAt(p);
          if (v > best) best = v;
        }
      }
      return best;
    },
    nearestHint(p) {
      let bestD = 8.5;
      let bestText = '';
      for (const r of runtimes) {
        const s = r.spec;
        const dc = Math.hypot(p.x - (OX + s.center[0]), p.z - (OZ + s.center[1]));
        const dp = Math.hypot(p.x - (OX + s.plinth[0]), p.z - (OZ + s.plinth[1]));
        const d = Math.min(dc, dp);
        if (d < bestD) {
          bestD = d;
          bestText = `#${s.num} ${s.name} — ${s.hint}`;
        }
      }
      return bestText;
    },
    triggerStation(idOrNum) {
      if (typeof idOrNum === 'number') {
        const found = runtimes.find((r) => r.spec.num === idOrNum);
        return found ? found.trigger() : false;
      }
      const key = String(idOrNum).trim().toLowerCase();
      if (key === 'sun-cart' || key === 'shade-cart') {
        const st4 = runtimes.find((r) => r.spec.num === 4);
        return st4 ? st4.trigger(key) : false;
      }
      const numMatch = /^#?(\d+)$/.exec(key);
      if (numMatch) {
        const n = parseInt(numMatch[1], 10);
        const found = runtimes.find((r) => r.spec.num === n);
        return found ? found.trigger() : false;
      }
      const found = runtimes.find((r) => r.spec.id.toLowerCase() === key);
      return found ? found.trigger() : false;
    },
    getState() {
      return {
        stations: runtimes.map((r) => r.state()),
        carrySpeedMul: lanternShared.carried ? lanternShared.carrySpeedMul : 1,
      };
    },
  };
}
