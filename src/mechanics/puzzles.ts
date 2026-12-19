// Systematic Light-Craft Puzzle Engine for Lumen (Babylon.js + TypeScript).
// Unified visual grammar across all trials:
//   - Glowing Ground Conduit Strips (slate-blue idle -> flowing HDR gold/violet powered)
//   - Gate Archways with Crystal Lock Orbs (1/1, 2/2, Sun ☀ + Eclipse ☾)
//   - Rotatable Prism Mirrors (Golden Sunbeam or Violet Anti-Sun Eclipse Beam)
//   - Solar & Eclipse Receptor Crystals (charge & latch on matching beam contact)
//   - Sliding Dynamic Shadow-Shutters (real collider + real sun occluder + beam blocker)

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, lerp, hexToColor3, C, rand, rr } from '../core/math.js';
import {
  boxGeo,
  cylVD,
  octaVD,
  torusVD,
  discVD,
  rotateXVD,
  vdToMesh,
  mergeGeos,
  translateVD,
} from '../engine/geometry.js';
import { applyPropSkins } from './prop-skins.js';
import { SUN_ACT, eclipseActLit, sunCharge } from '../core/sun-act.js';
import type {
  BoxCollider,
  BoxOccluder,
  EngineKit,
  Vec2Tuple,
  Vec3Tuple,
  WorldInstance,
} from '../types/index.js';

export type PuzzlePolarity = 'sun' | 'eclipse' | 'shutter';

export interface ConduitSpec {
  id: string;
  polarity: PuzzlePolarity;
  /** Local XZ waypoints from source -> target. */
  points: Vec2Tuple[];
  /** optional per-point heights above the terrain (a vein that climbs) */
  ups?: number[];
}

export interface GateOrbSpec {
  id: string;
  polarity: 'sun' | 'eclipse';
  /** Switch index that indicates this orb is locked/powered (when sw[swIdx] === 1). */
  swIdx: number;
}

export interface GateDisplaySpec {
  id: string;
  trialNum: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  lx: number;
  lz: number;
  width: number;
  height?: number;
  /** deck height above the terrain (a gate on a raised terrace; default 0) */
  up?: number;
  orbs: GateOrbSpec[];
}

export interface ShadowShutterSpec {
  id: string;
  name: string;
  swIdx: number;
  /** Closed center in local XZ */
  lx: number;
  lz: number;
  w: number;
  h: number;
  d: number;
  /** Offset [dx, dy, dz] applied when sw[swIdx] === 1 (open) */
  slideOffset: Vec3Tuple;
  /** Lever position in local XZ */
  leverLx: number;
  leverLz: number;
  /** Optional conduit from lever -> shutter */
  conduitPoints?: Vec2Tuple[];
}

export interface ReceptorSpec {
  id: string;
  name: string;
  polarity: 'sun' | 'eclipse';
  lx: number;
  lz: number;
  swIdx: number;
  /** Optional shaded stone hood opening in +X or -X direction (explains why overhead sun can't reach it) */
  hoodOpenDir?: '+x' | '-x' | '-z' | '+z';
  conduitPoints: Vec2Tuple[];
}

export interface PrismMirrorSpec {
  id: string;
  name: string;
  polarity: 'sun' | 'eclipse';
  lx: number;
  lz: number;
  /** Discrete yaw angles (radians, 0 = +Z North, +PI/2 = +X East, -PI/2 = -X West) */
  yawAngles: number[];
  initialIdx: number;
  /** Index in yawAngles that aims straight at targetReceptorId */
  solutionIdx: number;
  targetReceptorId: string;
  maxRange?: number;
  /** Switch index set to 1 once target receptor latches (also supports direct solver sync) */
  swIdx: number;
}

/** A sun seal: Foto stands on it in unbroken sun for chargeSec (shared rule, src/core/sun-act.ts) and it latches its
 * switch for good; a root-vein conduit then glows from the seal to the gate. */
export interface SunSealSpec {
  id: string;
  name: string;
  swIdx: number;
  lx: number;
  lz: number;
  chargeSec: number;
  /** how close Foto must stand (m, default 1.6) */
  radius?: number;
  /** height of the seal's deck above the terrain (raised terraces; default 0) */
  up?: number;
  /** per-point heights above the terrain for the root-vein (one per conduitPoints entry; a vein can climb a trunk) */
  conduitUp?: number[];
  conduitPoints: Vec2Tuple[];
}

export interface BellConduitSpec {
  id: string;
  swIdx: number;
  polarity: 'sun' | 'eclipse';
  points: Vec2Tuple[];
}

export interface PuzzleTrialSpec {
  id: string;
  trialNum: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  gate: GateDisplaySpec;
  shutters?: ShadowShutterSpec[];
  receptors?: ReceptorSpec[];
  mirrors?: PrismMirrorSpec[];
  bellConduits?: BellConduitSpec[];
  sunSeals?: SunSealSpec[];
}

interface ConduitRuntime {
  id: string;
  polarity: PuzzlePolarity;
  mesh: Mesh;
  count: number;
  cols: Float32Array;
  setProgress: (prog: number, powered: boolean, time: number) => void;
}

interface ShutterRuntime {
  spec: ShadowShutterSpec;
  group: TransformNode;
  leverHandle: Mesh;
  conduit: ConduitRuntime | null;
  basePos: Vector3;
  curPos: Vector3;
  openFrac: number;
  colBox: BoxCollider;
  occBox: BoxOccluder;
}

interface ReceptorRuntime {
  spec: ReceptorSpec;
  wx: number;
  wy: number;
  wz: number;
  crystal: Mesh;
  ring: Mesh;
  crystalMat: StandardMaterial;
  conduit: ConduitRuntime;
  charge: number;
  latched: boolean;
  hitNow: boolean;
}

interface SunSealRuntime {
  spec: SunSealSpec;
  wx: number;
  wy: number;
  wz: number;
  ring: Mesh;
  ringMat: StandardMaterial;
  crystal: Mesh;
  crystalMat: StandardMaterial;
  conduit: ConduitRuntime;
  /** seconds of unbroken sun so far */
  charge: number;
  latched: boolean;
}

interface MirrorRuntime {
  spec: PrismMirrorSpec;
  wx: number;
  wy: number;
  wz: number;
  beamY: number;
  gimbal: TransformNode;
  beamCore: Mesh;
  beamGlow: Mesh;
  beamCoreMat: StandardMaterial;
  beamGlowMat: StandardMaterial;
  impactDisc: Mesh;
  impactMat: StandardMaterial;
  angleIdx: number;
  curYaw: number;
  beamActive: boolean;
  beamDist: number;
  beamDx: number;
  beamDz: number;
  blockedBy: string | null;
  hittingReceptor: boolean;
}

interface GateRuntime {
  spec: GateDisplaySpec;
  wx: number;
  wy: number;
  wz: number;
  orbs: {
    spec: GateOrbSpec;
    mesh: Mesh;
    mat: StandardMaterial;
    lit: boolean;
  }[];
  allOpenNotified: boolean;
}

export interface PuzzleSystemHandle {
  group: TransformNode;
  tick: (dt: number, time: number, sunExpFn: (p: Vector3) => number, antiShade: number, isDay: boolean) => void;
  lightAt: (pos: Vector3) => number;
  reset: () => void;
  getState: () => {
    trials: {
      id: string;
      trialNum: number;
      name: string;
      solved: boolean;
      orbsLit: number;
      orbsTotal: number;
      orbs: { id: string; polarity: string; lit: boolean }[];
      mirrors: { id: string; angleIdx: number; aligned: boolean; beamActive: boolean; blockedBy: string | null; hittingReceptor: boolean }[];
      shutters: { id: string; open: boolean; openFrac: number }[];
    }[];
  };
  /** Test/debug helper to inspect or rotate a mirror directly by id */
  rotateMirror: (id: string) => boolean;
  toggleShutter: (id: string) => boolean;
}

function polarityRGB(p: PuzzlePolarity): [number, number, number] {
  if (p === 'eclipse') return [0.95, 0.36, 1.45];
  if (p === 'shutter') return [1.4, 0.78, 0.24];
  return [1.55, 1.24, 0.36];
}

function idleRGB(p: PuzzlePolarity): [number, number, number] {
  if (p === 'eclipse') return [0.24, 0.16, 0.38];
  if (p === 'shutter') return [0.28, 0.24, 0.20];
  return [0.20, 0.30, 0.46];
}

/** Exact 2D ray-vs-AABB intersection in XZ. Returns nearest hit distance > 0.08 or Infinity. */
function rayHitBoxXZ(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  bx: number,
  bz: number,
  hw: number,
  hd: number,
  maxDist: number
): number {
  const minX = bx - hw;
  const maxX = bx + hw;
  const minZ = bz - hd;
  const maxZ = bz + hd;
  let tmin = 0.08;
  let tmax = maxDist;
  if (Math.abs(dx) < 1e-6) {
    if (ox < minX || ox > maxX) return Infinity;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  if (Math.abs(dz) < 1e-6) {
    if (oz < minZ || oz > maxZ) return Infinity;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return Infinity;
  }
  return tmin >= 0.08 && tmin <= maxDist ? tmin : Infinity;
}

export function createPuzzleSystem(
  K: EngineKit,
  w: WorldInstance,
  origin: [number, number],
  gAt: (lx: number, lz: number) => number,
  trialSpecs: PuzzleTrialSpec[]
): PuzzleSystemHandle {
  const scene: Scene = K.scene;
  const [OX, OZ] = origin;
  const group = new TransformNode('PuzzleSystem', scene);
  group.parent = w.group;

  // Shared sculpted stone & bronze materials (dreamy ancient ruins palette)
  const stoneMat = K.M(0x7c7b74, { roughness: 0.9, metalness: 0.05 });
  const darkStoneMat = K.M(0x4d4e56, { roughness: 0.88, metalness: 0.08 });
  const bronzeMat = K.M(0x9a7d48, { roughness: 0.42, metalness: 0.65 });
  const obsidianMat = K.M(0x2d2142, { roughness: 0.35, metalness: 0.45, emissive: 0x220c3a, emissiveIntensity: 0.45 });

  // Build a ThinInstanced ground conduit strip along polyline points (1 draw call per conduit!)
  function buildConduit(spec: ConduitSpec): ConduitRuntime {
    const segs: { x: number; y: number; z: number; yaw: number; len: number }[] = [];
    const step = 0.72;
    for (let i = 0; i < spec.points.length - 1; i++) {
      const [ax, az] = spec.points[i];
      const [bx, bz] = spec.points[i + 1];
      const ua = spec.ups ? spec.ups[i] ?? 0 : 0;
      const ub = spec.ups ? spec.ups[i + 1] ?? 0 : 0;
      const dist = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(Math.hypot(dist, ub - ua) / step));
      const yaw = Math.atan2(bx - ax, bz - az);
      const segLen = dist / n;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n;
        const lx = lerp(ax, bx, u);
        const lz = lerp(az, bz, u);
        const wy = gAt(lx, lz) + 0.065 + lerp(ua, ub, u);
        segs.push({ x: OX + lx, y: wy, z: OZ + lz, yaw, len: Math.max(0.28, segLen * 0.76) });
      }
    }

    const tileVD = boxGeo(0.22, 0.055, 1.0);
    const mat = new StandardMaterial(`ConduitMat_${spec.id}`, scene);
    mat.disableLighting = true;
    mat.emissiveColor = Color3.White();
    mat.zOffset = -2;
    const mesh = vdToMesh(`Conduit_${spec.id}`, tileVD, mat, scene);
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.parent = group;

    const count = segs.length;
    const mats = new Float32Array(count * 16);
    const cols = new Float32Array(count * 4);
    const s = new Vector3();
    const q = new Quaternion();
    const p = new Vector3();
    const m = new Matrix();
    const [ir, ig, ib] = idleRGB(spec.polarity);
    for (let i = 0; i < count; i++) {
      const sg = segs[i];
      s.set(1, 1, sg.len);
      Quaternion.RotationYawPitchRollToRef(sg.yaw, 0, 0, q);
      p.set(sg.x, sg.y, sg.z);
      Matrix.ComposeToRef(s, q, p, m);
      m.copyToArray(mats, i * 16);
      cols[i * 4] = ir;
      cols[i * 4 + 1] = ig;
      cols[i * 4 + 2] = ib;
      cols[i * 4 + 3] = 1;
    }
    mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
    mesh.thinInstanceSetBuffer('color', cols, 4, false);
    mesh.thinInstanceRefreshBoundingInfo(true);

    const [ar, ag, ab] = polarityRGB(spec.polarity);
    const setProgress = (prog: number, powered: boolean, time: number) => {
      const fill = powered ? 1 : clamp(prog, 0, 1);
      for (let i = 0; i < count; i++) {
        const u = count > 1 ? i / (count - 1) : 0;
        const lit = fill > 0.01 && u <= fill;
        if (lit) {
          const wave = powered ? 0.85 + 0.35 * Math.sin(time * 5.2 - u * 10.0) : 1.05;
          cols[i * 4] = ar * wave;
          cols[i * 4 + 1] = ag * wave;
          cols[i * 4 + 2] = ab * wave;
        } else {
          const idlePulse = 0.88 + 0.12 * Math.sin(time * 2.1 - u * 4.0);
          cols[i * 4] = ir * idlePulse;
          cols[i * 4 + 1] = ig * idlePulse;
          cols[i * 4 + 2] = ib * idlePulse;
        }
        cols[i * 4 + 3] = 1;
      }
      mesh.thinInstanceSetBuffer('color', cols, 4, false);
    };
    return { id: spec.id, polarity: spec.polarity, mesh, count, cols, setProgress };
  }

  function emitBurst(x: number, y: number, z: number, polarity: PuzzlePolarity, count = 24): void {
    const c0 =
      polarity === 'eclipse'
        ? C(2.4, 0.85, 3.2)
        : polarity === 'shutter'
          ? C(3.0, 1.8, 0.6)
          : C(3.2, 2.6, 0.9);
    const c1 = polarity === 'eclipse' ? C(1.2, 0.4, 2.2) : C(2.2, 1.5, 0.6); // only the eclipse burst stays violet
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const sp = rr(0.9, 3.4);
      K.embers.emit(x, y, z, Math.cos(a) * sp, rr(0.6, 3.0), Math.sin(a) * sp, rr(0.45, 1.05), 0.11, 0.02, 1, c0, c1);
    }
  }

  const gates: GateRuntime[] = [];
  const shutters: ShutterRuntime[] = [];
  const receptors = new Map<string, ReceptorRuntime>();
  const mirrors: MirrorRuntime[] = [];
  const bellConduits: { spec: BellConduitSpec; conduit: ConduitRuntime }[] = [];
  const sunSeals: SunSealRuntime[] = [];
  const trialRecords: {
    spec: PuzzleTrialSpec;
    gate: GateRuntime;
    mirrors: MirrorRuntime[];
    shutters: ShutterRuntime[];
    receptors: ReceptorRuntime[];
  }[] = [];

  for (const trial of trialSpecs) {
    // 1) Gate Lock Archway + Crystal Orbs
    const gSpec = trial.gate;
    const gWx = OX + gSpec.lx;
    const gWz = OZ + gSpec.lz;
    const gWy = gAt(gSpec.lx, gSpec.lz) + (gSpec.up ?? 0);
    const archH = gSpec.height ?? 3.45;
    const halfW = gSpec.width * 0.5 + 0.42;

    const archGrp = new TransformNode(`TrialArch_${gSpec.id}`, scene);
    archGrp.position.set(gWx, gWy, gWz);
    archGrp.parent = group;

    for (const side of [-1, 1]) {
      const pil = vdToMesh(`ArchPillar_${gSpec.id}_${side}`, boxGeo(0.72, archH + 0.5, 0.92), stoneMat, scene);
      pil.position.set(side * halfW, (archH + 0.5) * 0.5 - 0.15, 0);
      pil.receiveShadows = true;
      pil.parent = archGrp;
      K.addShadowCaster(pil, false);

      const cap = vdToMesh(`ArchCap_${gSpec.id}_${side}`, boxGeo(0.94, 0.26, 1.1), bronzeMat, scene);
      cap.position.set(side * halfW, archH + 0.36, 0);
      cap.receiveShadows = true;
      cap.parent = archGrp;
      K.addShadowCaster(cap, false);

      // Glowing Trial numeral pips (I, II, or III) on south face of pillar
      const pipMat = new StandardMaterial(`TrialPip_${gSpec.id}_${side}`, scene);
      pipMat.disableLighting = true;
      pipMat.emissiveColor = new Color3(1.15, 0.95, 0.48);
      for (let pIdx = 0; pIdx < gSpec.trialNum; pIdx++) {
        const px = (pIdx - (gSpec.trialNum - 1) * 0.5) * 0.17;
        const pip = vdToMesh(`Pip_${gSpec.id}_${side}_${pIdx}`, boxGeo(0.08, 0.42, 0.06), pipMat, scene);
        pip.position.set(side * halfW + px, 2.25, -0.49);
        pip.parent = archGrp;
      }
    }
    const lintel = vdToMesh(`ArchLintel_${gSpec.id}`, boxGeo(halfW * 2 + 1.1, 0.46, 0.96), darkStoneMat, scene);
    lintel.position.set(0, archH + 0.52, 0);
    lintel.receiveShadows = true;
    lintel.parent = archGrp;
    K.addShadowCaster(lintel, false);

    const gateOrbs: GateRuntime['orbs'] = [];
    const orbCount = gSpec.orbs.length;
    for (let oi = 0; oi < orbCount; oi++) {
      const oSpec = gSpec.orbs[oi];
      const oxOff = orbCount === 1 ? 0 : (oi === 0 ? -1.15 : 1.15);
      const cradle = vdToMesh(`OrbCradle_${oSpec.id}`, cylVD(0.32, 0.42, 0.26, 8), bronzeMat, scene);
      cradle.position.set(oxOff, archH + 0.88, 0);
      cradle.parent = archGrp;

      const oMat = new StandardMaterial(`OrbMat_${oSpec.id}`, scene);
      oMat.disableLighting = true;
      const [ir, ig, ib] = idleRGB(oSpec.polarity);
      oMat.emissiveColor = new Color3(ir * 1.15, ig * 1.15, ib * 1.15);
      const oMesh = vdToMesh(`Orb_${oSpec.id}`, octaVD(0.46), oMat, scene);
      oMesh.position.set(oxOff, archH + 1.46, 0);
      oMesh.parent = archGrp;

      const haloRing = vdToMesh(`OrbRing_${oSpec.id}`, torusVD(0.58, 0.045, 8, 20), oSpec.polarity === 'eclipse' ? obsidianMat : bronzeMat, scene);
      haloRing.position.set(oxOff, archH + 1.46, 0);
      haloRing.rotation.x = Math.PI * 0.5;
      haloRing.parent = archGrp;

      gateOrbs.push({ spec: oSpec, mesh: oMesh, mat: oMat, lit: false });
    }
    const gateRt: GateRuntime = {
      spec: gSpec,
      wx: gWx,
      wy: gWy,
      wz: gWz,
      orbs: gateOrbs,
      allOpenNotified: false,
    };
    gates.push(gateRt);

    // 2) Sliding Shadow-Shutters + Levers
    const trialShutters: ShutterRuntime[] = [];
    for (const sSpec of trial.shutters || []) {
      const sWx = OX + sSpec.lx;
      const sWz = OZ + sSpec.lz;
      const sWy = gAt(sSpec.lx, sSpec.lz);
      const basePos = new Vector3(sWx, sWy, sWz);

      // Floor rail showing exact slide path for clear spatial readability
      const railSpanX = Math.abs(sSpec.slideOffset[0]) + sSpec.w + 0.4;
      const railSpanZ = Math.abs(sSpec.slideOffset[2]) + sSpec.d + 0.4;
      // The rail follows the ground in ~1 m pieces along its length, each topped 5 cm above the highest ground under it:
      // one flat 9.4 m plate (Trial II) had the meadow poking 8 cm through its top, and the two near-coplanar surfaces
      // z-fought along the slide path.
      const rcLx = sSpec.lx + sSpec.slideOffset[0] * 0.5;
      const rcLz = sSpec.lz + sSpec.slideOffset[2] * 0.5;
      const alongX = railSpanX >= railSpanZ;
      const railLen = alongX ? railSpanX : railSpanZ;
      const railWid = alongX ? railSpanZ : railSpanX;
      const nSeg = Math.max(1, Math.ceil(railLen / 1.0));
      const segLen = railLen / nSeg;
      const railY0 = gAt(rcLx, rcLz);
      const railParts = [];
      for (let k = 0; k < nSeg; k++) {
        const c = -railLen * 0.5 + (k + 0.5) * segLen;
        let gMax = -Infinity;
        let gMin = Infinity;
        for (const a of [-0.5, 0, 0.5]) {
          for (const b of [-0.5, 0, 0.5]) {
            const u = c + a * segLen;
            const v = b * railWid;
            const g = gAt(rcLx + (alongX ? u : v), rcLz + (alongX ? v : u));
            gMax = Math.max(gMax, g);
            gMin = Math.min(gMin, g);
          }
        }
        const top = gMax + 0.05 - railY0;
        const bot = gMin - 0.06 - railY0;
        const seg = boxGeo(alongX ? segLen : railWid, top - bot, alongX ? railWid : segLen);
        translateVD(seg, alongX ? c : 0, (top + bot) * 0.5, alongX ? 0 : c);
        railParts.push(seg);
      }
      const rail = vdToMesh(`ShutterRail_${sSpec.id}`, mergeGeos(railParts), bronzeMat, scene);
      rail.position.set(OX + rcLx, railY0, OZ + rcLz);
      rail.receiveShadows = true;
      rail.parent = group;

      const sGrp = new TransformNode(`Shutter_${sSpec.id}`, scene);
      sGrp.position.copyFrom(basePos);
      sGrp.parent = group;

      const slab = vdToMesh(`ShutterSlab_${sSpec.id}`, boxGeo(sSpec.w, sSpec.h, sSpec.d), darkStoneMat, scene);
      slab.position.set(0, sSpec.h * 0.5, 0);
      slab.receiveShadows = true;
      slab.parent = sGrp;
      K.addShadowCaster(slab, false);

      // Decorative bronze frame bars on the shutter slab
      const topBar = vdToMesh(`ShutterTrim_${sSpec.id}`, boxGeo(sSpec.w + 0.14, 0.22, sSpec.d + 0.12), bronzeMat, scene);
      topBar.position.set(0, sSpec.h - 0.1, 0);
      topBar.receiveShadows = true;
      topBar.parent = sGrp;
      K.addShadowCaster(topBar, false);
      const midBar = vdToMesh(`ShutterMid_${sSpec.id}`, boxGeo(sSpec.w + 0.08, 0.18, sSpec.d + 0.1), bronzeMat, scene);
      midBar.position.set(0, 1.5, 0);
      midBar.receiveShadows = true;
      midBar.parent = sGrp;
      K.addShadowCaster(midBar, false);

      // Real dynamic collider + real dynamic sun occluder!
      const colBox: BoxCollider = {
        x: sWx,
        z: sWz,
        y0: sWy,
        y1: sWy + sSpec.h,
        hw: sSpec.w * 0.5,
        hd: sSpec.d * 0.5,
        c: 1,
        s: 0,
        surface: 'stone',
        id: `shutter_${sSpec.id}`,
      };
      const occBox: BoxOccluder = {
        type: 'box',
        x: sWx,
        z: sWz,
        y0: sWy,
        y1: sWy + sSpec.h,
        hw: sSpec.w * 0.5,
        hd: sSpec.d * 0.5,
        c: 1,
        s: 0,
        t: 0,
      };
      w.boxes.push(colBox);
      w.occ.push(occBox);

      // Lever pedestal
      const levWx = OX + sSpec.leverLx;
      const levWz = OZ + sSpec.leverLz;
      const levWy = gAt(sSpec.leverLx, sSpec.leverLz);
      const levPost = new TransformNode(`ShutterLever_${sSpec.id}`, scene);
      levPost.position.set(levWx, levWy, levWz);
      levPost.parent = group;

      const levBase = vdToMesh(`ShutterLeverBase_${sSpec.id}`, cylVD(0.22, 0.30, 1.05, 8), stoneMat, scene);
      levBase.position.y = 0.52;
      levBase.receiveShadows = true;
      levBase.parent = levPost;
      K.addShadowCaster(levBase, false);

      const levCollar = vdToMesh(`ShutterLeverCollar_${sSpec.id}`, cylVD(0.26, 0.26, 0.14, 8), bronzeMat, scene);
      levCollar.position.y = 1.04;
      levCollar.receiveShadows = true;
      levCollar.parent = levPost;
      K.addShadowCaster(levCollar, false);

      const handleMat = K.M(0xffbe54, { emissive: 0xcc7818, emissiveIntensity: 0.9 });
      const leverHandle = vdToMesh(`ShutterLeverHandle_${sSpec.id}`, boxGeo(0.13, 0.78, 0.13), handleMat, scene);
      leverHandle.position.set(0, 1.28, 0);
      leverHandle.rotation.z = -0.45;
      leverHandle.parent = levPost;
      K.addShadowCaster(leverHandle, false);

      const conduit = sSpec.conduitPoints
        ? buildConduit({ id: `shutter_c_${sSpec.id}`, polarity: 'shutter', points: sSpec.conduitPoints })
        : null;

      const sRt: ShutterRuntime = {
        spec: sSpec,
        group: sGrp,
        leverHandle,
        conduit,
        basePos,
        curPos: basePos.clone(),
        openFrac: 0,
        colBox,
        occBox,
      };
      shutters.push(sRt);
      trialShutters.push(sRt);

      w.inter.push({
        pos: K.V3(levWx, levWy, levWz),
        r: 2.6,
        sfx: 'latch',
        nudgePos: K.V3(sWx, sWy + 1.8, sWz),
        label: () => (w.sw[sSpec.swIdx] ? `${sSpec.name} (open · toggle)` : `Open ${sSpec.name}`),
        use: () => {
          w.sw[sSpec.swIdx] = w.sw[sSpec.swIdx] ? 0 : 1;
          leverHandle.rotation.z = w.sw[sSpec.swIdx] ? 0.45 : -0.45;
          emitBurst(sWx, sWy + 1.6, sWz, 'shutter', 18);
          if (K.sfx) K.sfx('open');
        },
        say: () =>
          w.sw[sSpec.swIdx]
            ? `${sSpec.name} slides open — the beam lane & sunlight are clear!`
            : `${sSpec.name} closes back across the lane.`,
      });
    }

    // 3) Receptor Crystals + Conduits
    const trialReceptors: ReceptorRuntime[] = [];
    for (const rSpec of trial.receptors || []) {
      const rWx = OX + rSpec.lx;
      const rWz = OZ + rSpec.lz;
      const rWy = gAt(rSpec.lx, rSpec.lz);

      const rGrp = new TransformNode(`Receptor_${rSpec.id}`, scene);
      rGrp.position.set(rWx, rWy, rWz);
      rGrp.parent = group;

      const ped = vdToMesh(`RecPed_${rSpec.id}`, cylVD(0.46, 0.62, 1.05, 8), rSpec.polarity === 'eclipse' ? obsidianMat : stoneMat, scene);
      ped.position.y = 0.52;
      ped.receiveShadows = true;
      ped.parent = rGrp;
      K.addShadowCaster(ped, false);

      const rim = vdToMesh(`RecRim_${rSpec.id}`, torusVD(0.56, 0.055, 8, 20), rSpec.polarity === 'eclipse' ? obsidianMat : bronzeMat, scene);
      rim.position.y = 1.52;
      rim.rotation.x = Math.PI * 0.5;
      rim.receiveShadows = true;
      rim.parent = rGrp;
      K.addShadowCaster(rim, false);

      // Optional sculpted stone alcove hood (Trial I: clearly shows why direct sun doesn't hit it)
      if (rSpec.hoodOpenDir) {
        const roof = vdToMesh(`RecHoodTop_${rSpec.id}`, boxGeo(1.75, 0.28, 1.75), stoneMat, scene);
        roof.position.set(0, 2.38, 0);
        roof.receiveShadows = true;
        roof.parent = rGrp;
        K.addShadowCaster(roof, false);
        const backOff: [number, number] =
          rSpec.hoodOpenDir === '+x' ? [-0.76, 0] : rSpec.hoodOpenDir === '-x' ? [0.76, 0] : rSpec.hoodOpenDir === '+z' ? [0, -0.76] : [0, 0.76];
        const backW = backOff[0] !== 0 ? 0.26 : 1.75;
        const backD = backOff[1] !== 0 ? 0.26 : 1.75;
        const back = vdToMesh(`RecHoodBack_${rSpec.id}`, boxGeo(backW, 2.35, backD), darkStoneMat, scene);
        back.position.set(backOff[0], 1.18, backOff[1]);
        back.receiveShadows = true;
        back.parent = rGrp;
        K.addShadowCaster(back, false);
      }

      const cMat = new StandardMaterial(`RecCrystalMat_${rSpec.id}`, scene);
      cMat.disableLighting = true;
      const [ir, ig, ib] = idleRGB(rSpec.polarity);
      cMat.emissiveColor = new Color3(ir * 1.25, ig * 1.25, ib * 1.25);
      const crystal = vdToMesh(`RecCrystal_${rSpec.id}`, octaVD(0.42), cMat, scene);
      crystal.position.y = 1.52;
      crystal.scaling.set(0.85, 1.35, 0.85);
      crystal.parent = rGrp;

      const conduit = buildConduit({
        id: `rec_c_${rSpec.id}`,
        polarity: rSpec.polarity,
        points: rSpec.conduitPoints,
      });

      const rRt: ReceptorRuntime = {
        spec: rSpec,
        wx: rWx,
        wy: rWy,
        wz: rWz,
        crystal,
        ring: rim,
        crystalMat: cMat,
        conduit,
        charge: 0,
        latched: false,
        hitNow: false,
      };
      receptors.set(rSpec.id, rRt);
      trialReceptors.push(rRt);
    }

    // 3b) Sun Seals: a low stone drum with a ground charge ring that fills gold while Foto stands on it in unbroken sun
    for (const sSpec of trial.sunSeals || []) {
      const sWx = OX + sSpec.lx;
      const sWz = OZ + sSpec.lz;
      const sWy = gAt(sSpec.lx, sSpec.lz) + (sSpec.up ?? 0);
      const sGrp = new TransformNode(`SunSeal_${sSpec.id}`, scene);
      sGrp.position.set(sWx, sWy, sWz);
      sGrp.parent = group;
      const drum = vdToMesh(`SunSealDrum_${sSpec.id}`, cylVD(0.5, 0.62, 0.42, 10), stoneMat, scene);
      drum.position.y = 0.21;
      drum.receiveShadows = true;
      drum.parent = sGrp;
      K.addShadowCaster(drum, false);
      const ringMat = new StandardMaterial(`SunSealRingMat_${sSpec.id}`, scene);
      ringMat.disableLighting = true;
      const [ir, ig, ib] = idleRGB('sun');
      ringMat.emissiveColor = new Color3(ir, ig, ib);
      const ring = vdToMesh(`SunSealRing_${sSpec.id}`, torusVD(sSpec.radius ?? 1.6, 0.07, 6, 32), ringMat, scene);
      ring.position.y = 0.09;
      ring.rotation.x = Math.PI * 0.5;
      ring.parent = sGrp;
      const crystalMat = new StandardMaterial(`SunSealCrystalMat_${sSpec.id}`, scene);
      crystalMat.disableLighting = true;
      crystalMat.emissiveColor = new Color3(ir * 1.2, ig * 1.2, ib * 1.2);
      const crystal = vdToMesh(`SunSealCrystal_${sSpec.id}`, octaVD(0.3), crystalMat, scene);
      crystal.position.y = 0.62;
      crystal.scaling.set(0.8, 1.2, 0.8);
      crystal.parent = sGrp;
      const conduit = buildConduit({ id: `seal_c_${sSpec.id}`, polarity: 'sun', points: sSpec.conduitPoints, ups: sSpec.conduitUp });
      sunSeals.push({ spec: sSpec, wx: sWx, wy: sWy, wz: sWz, ring, ringMat, crystal, crystalMat, conduit, charge: 0, latched: false });
    }

    // 4) Rotatable Prism Mirrors + Live Volumetric Beams
    const trialMirrors: MirrorRuntime[] = [];
    for (const mSpec of trial.mirrors || []) {
      const mWx = OX + mSpec.lx;
      const mWz = OZ + mSpec.lz;
      const mWy = gAt(mSpec.lx, mSpec.lz);
      const beamY = mWy + 1.52;
      const initYaw = mSpec.yawAngles[mSpec.initialIdx] ?? 0;

      const mGrp = new TransformNode(`Mirror_${mSpec.id}`, scene);
      mGrp.position.set(mWx, mWy, mWz);
      mGrp.parent = group;

      const base = vdToMesh(`MirrorBase_${mSpec.id}`, cylVD(0.44, 0.62, 0.96, 8), mSpec.polarity === 'eclipse' ? obsidianMat : stoneMat, scene);
      base.position.y = 0.48;
      base.receiveShadows = true;
      base.parent = mGrp;
      K.addShadowCaster(base, false);
      // Small collision cylinder so player doesn't walk inside the mirror pedestal
      w.cyls.push({ x: mWx, z: mWz, r: 0.62, y0: mWy, y1: mWy + 1.9, climb: false, climbTop: mWy + 1.9, surface: 'stone' });

      const gimbal = new TransformNode(`MirrorGimbal_${mSpec.id}`, scene);
      gimbal.position.set(0, 1.52, 0);
      gimbal.rotation.y = initYaw;
      gimbal.parent = mGrp;

      const yoke = vdToMesh(`MirrorYoke_${mSpec.id}`, torusVD(0.54, 0.06, 8, 20), mSpec.polarity === 'eclipse' ? obsidianMat : bronzeMat, scene);
      yoke.receiveShadows = true;
      yoke.parent = gimbal;
      K.addShadowCaster(yoke, false);

      const faceMat = new StandardMaterial(`MirrorFaceMat_${mSpec.id}`, scene);
      faceMat.disableLighting = true;
      faceMat.emissiveColor = mSpec.polarity === 'eclipse' ? new Color3(0.85, 0.32, 1.35) : new Color3(1.55, 1.28, 0.58);
      const faceVD = discVD(0.46, 16);
      const face = vdToMesh(`MirrorFace_${mSpec.id}`, faceVD, faceMat, scene);
      face.position.z = 0.04;
      face.parent = gimbal;

      // Direction pointer fin on top of mirror gimbal so aim direction is obvious even from behind
      const ptr = vdToMesh(`MirrorPtr_${mSpec.id}`, boxGeo(0.10, 0.10, 0.56), mSpec.polarity === 'eclipse' ? obsidianMat : bronzeMat, scene);
      ptr.position.set(0, 0.60, 0.24);
      ptr.receiveShadows = true;
      ptr.parent = gimbal;
      K.addShadowCaster(ptr, false);

      // Live volumetric beam (core + soft outer sheath, unit length along +Z scaled dynamically to beamDist!)
      const coreVD = cylVD(0.095, 0.095, 1.0, 10, false);
      rotateXVD(coreVD, Math.PI * 0.5);
      const coreMat = new StandardMaterial(`BeamCoreMat_${mSpec.id}`, scene);
      coreMat.disableLighting = true;
      coreMat.emissiveColor = mSpec.polarity === 'eclipse' ? new Color3(1.1, 0.45, 1.6) : new Color3(1.8, 1.5, 0.65);
      coreMat.alpha = 0.88;
      coreMat.disableDepthWrite = true;
      coreMat.alphaMode = Constants.ALPHA_ADD;
      coreMat.backFaceCulling = false;
      const beamCore = vdToMesh(`BeamCore_${mSpec.id}`, coreVD, coreMat, scene);
      beamCore.renderingGroupId = 1;
      beamCore.alphaIndex = 6;
      beamCore.parent = group;

      const glowVD = cylVD(0.28, 0.28, 1.0, 10, false);
      rotateXVD(glowVD, Math.PI * 0.5);
      const glowMat = new StandardMaterial(`BeamGlowMat_${mSpec.id}`, scene);
      glowMat.disableLighting = true;
      glowMat.emissiveColor = mSpec.polarity === 'eclipse' ? new Color3(0.72, 0.22, 1.15) : new Color3(1.25, 0.95, 0.30);
      glowMat.alpha = 0.34;
      glowMat.disableDepthWrite = true;
      glowMat.alphaMode = Constants.ALPHA_ADD;
      glowMat.backFaceCulling = false;
      const beamGlow = vdToMesh(`BeamGlow_${mSpec.id}`, glowVD, glowMat, scene);
      beamGlow.renderingGroupId = 1;
      beamGlow.alphaIndex = 5;
      beamGlow.parent = group;

      const impactMat = new StandardMaterial(`BeamImpactMat_${mSpec.id}`, scene);
      impactMat.disableLighting = true;
      impactMat.emissiveColor = mSpec.polarity === 'eclipse' ? new Color3(1.2, 0.4, 1.8) : new Color3(2.0, 1.6, 0.6);
      impactMat.alpha = 0.85;
      impactMat.disableDepthWrite = true;
      impactMat.alphaMode = Constants.ALPHA_ADD;
      impactMat.backFaceCulling = false;
      const impactDisc = vdToMesh(`BeamImpact_${mSpec.id}`, octaVD(0.26), impactMat, scene);
      impactDisc.renderingGroupId = 1;
      impactDisc.alphaIndex = 7;
      impactDisc.parent = group;

      const mRt: MirrorRuntime = {
        spec: mSpec,
        wx: mWx,
        wy: mWy,
        wz: mWz,
        beamY,
        gimbal,
        beamCore,
        beamGlow,
        beamCoreMat: coreMat,
        beamGlowMat: glowMat,
        impactDisc,
        impactMat,
        angleIdx: mSpec.initialIdx,
        curYaw: initYaw,
        beamActive: false,
        beamDist: 8,
        beamDx: Math.sin(initYaw),
        beamDz: Math.cos(initYaw),
        blockedBy: null,
        hittingReceptor: false,
      };
      mirrors.push(mRt);
      trialMirrors.push(mRt);

      w.inter.push({
        pos: K.V3(mWx, mWy, mWz),
        r: 2.7,
        sfx: 'latch',
        label: () => {
          const rec = receptors.get(mSpec.targetReceptorId);
          if (rec?.latched) return `${mSpec.name} (locked ✓)`;
          return `Rotate ${mSpec.name}`;
        },
        use: () => {
          mRt.angleIdx = (mRt.angleIdx + 1) % mSpec.yawAngles.length;
          emitBurst(mWx, beamY, mWz, mSpec.polarity, 14);
        },
        say: () => {
          const aligned = mRt.angleIdx === mSpec.solutionIdx;
          const rec = receptors.get(mSpec.targetReceptorId);
          if (rec?.latched) return `${mSpec.name} is already locked in!`;
          if (!aligned) return `${mSpec.name} turns — keep rotating (F) to aim the beam at the Receptor.`;
          if (mSpec.polarity === 'eclipse') {
            return `${mSpec.name} aimed! Wait safely at a Lamp (E) for the Anti-Sun to fire its Violet Eclipse Beam (and make sure the Shutter is open!).`;
          }
          return `${mSpec.name} aimed straight at the Receptor!`;
        },
      });
    }

    // 5) Optional Bell Conduits (Trial II Sluice Bell -> Gate 2)
    for (const bc of trial.bellConduits || []) {
      bellConduits.push({
        spec: bc,
        conduit: buildConduit({ id: bc.id, polarity: bc.polarity, points: bc.points }),
      });
    }

    trialRecords.push({
      spec: trial,
      gate: gateRt,
      mirrors: trialMirrors,
      shutters: trialShutters,
      receptors: trialReceptors,
    });
  }

  // Preview-only ?props=a|b|c visual skins (no-op by default and in release builds; colliders/logic untouched)
  applyPropSkins(K, group);
  // Preview-only QA hook (Sentinel v8.0.17): ?propstest=mirror steps every mirror to its next yaw every 1.5 s (the gimbal
  // eases between angles, so the heads sweep continuously); ?propstest=shutter flips every shutter's switch every 4 s.
  // Release builds fold __LUMEN_PREVIEW__ to false and drop this block; with no flag nothing here runs.
  if (__LUMEN_PREVIEW__ && typeof location !== 'undefined') {
    const pt = new URLSearchParams(location.search).get('propstest');
    if (pt === 'mirror' || pt === 'shutter') {
      let last = performance.now();
      K.scene.onBeforeRenderObservable.add(() => {
        const now = performance.now();
        if (now - last < (pt === 'mirror' ? 1500 : 4000)) return;
        last = now;
        if (pt === 'mirror') for (const m of mirrors) m.angleIdx = (m.angleIdx + 1) % m.spec.yawAngles.length;
        else for (const sh of shutters) w.sw[sh.spec.swIdx] = w.sw[sh.spec.swIdx] ? 0 : 1;
      });
    }
  }

  let sparkAcc = 0;

  function tick(dt: number, time: number, sunExpFn: (p: Vector3) => number, antiShade: number, isDay: boolean): void {
    const stepDt = Math.max(0, dt);

    // 1) Update sliding Shadow-Shutters (real collider + real occluder + lever conduit!)
    for (const sh of shutters) {
      const targetOpen = w.sw[sh.spec.swIdx] ? 1 : 0;
      if (stepDt > 0) {
        sh.openFrac += (targetOpen - sh.openFrac) * Math.min(1, stepDt * 4.8);
        if (Math.abs(targetOpen - sh.openFrac) < 0.005) sh.openFrac = targetOpen;
      } else {
        sh.openFrac = targetOpen;
      }
      const [ox, oy, oz] = sh.spec.slideOffset;
      sh.curPos.set(
        sh.basePos.x + ox * sh.openFrac,
        sh.basePos.y + oy * sh.openFrac,
        sh.basePos.z + oz * sh.openFrac
      );
      sh.group.position.copyFrom(sh.curPos);
      sh.leverHandle.rotation.z = targetOpen ? 0.45 : -0.45;
      // Sync live BoxCollider & BoxOccluder so real shadows & burn clear as shutter opens!
      sh.colBox.x = sh.curPos.x;
      sh.colBox.z = sh.curPos.z;
      sh.colBox.y0 = sh.curPos.y;
      sh.colBox.y1 = sh.curPos.y + sh.spec.h;
      sh.occBox.x = sh.curPos.x;
      sh.occBox.z = sh.curPos.z;
      sh.occBox.y0 = sh.curPos.y;
      sh.occBox.y1 = sh.curPos.y + sh.spec.h;
      if (sh.conduit) sh.conduit.setProgress(sh.openFrac, targetOpen === 1, time);
    }

    // Clear per-frame receptor hit flags
    for (const rec of receptors.values()) {
      rec.hitNow = false;
      // Keep synced if switch was set externally (e.g. solver or replay)
      if (w.sw[rec.spec.swIdx] && !rec.latched) {
        rec.latched = true;
        rec.charge = 1;
      }
    }

    // 2) Update Prism Mirrors & Volumetric Beams
    sparkAcc += stepDt;
    const doSparks = sparkAcc >= 0.14;
    if (doSparks) sparkAcc = 0;

    const tmpProbe = new Vector3();
    for (const mir of mirrors) {
      const targetYaw = mir.spec.yawAngles[mir.angleIdx] ?? 0;
      if (stepDt > 0) {
        let diff = targetYaw - mir.curYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        mir.curYaw += diff * Math.min(1, stepDt * 12);
      } else {
        mir.curYaw = targetYaw;
      }
      mir.gimbal.rotation.y = mir.curYaw;

      const dx = Math.sin(mir.curYaw);
      const dz = Math.cos(mir.curYaw);
      mir.beamDx = dx;
      mir.beamDz = dz;

      // Determine whether this mirror's sky source (Sun vs Anti-Sun) is powering the beam right now
      tmpProbe.set(mir.wx, mir.beamY + 0.35, mir.wz);
      const sunHere = isDay ? sunExpFn(tmpProbe) : 0;
      const isEclipse = mir.spec.polarity === 'eclipse';
      const active = isEclipse ? eclipseActLit(antiShade) : sunHere > SUN_ACT.exposureAbove && antiShade < 0.50;
      mir.beamActive = active;

      // Raycast against all shutters + target receptor
      let hitDist = mir.spec.maxRange ?? 16.5;
      let blockedBy: string | null = null;
      for (const sh of shutters) {
        // Skip shutters that have retracted below beam height
        if (sh.colBox.y1 < mir.beamY - 0.25 || sh.colBox.y0 > mir.beamY + 0.25) continue;
        const d = rayHitBoxXZ(
          mir.wx,
          mir.wz,
          dx,
          dz,
          sh.colBox.x,
          sh.colBox.z,
          sh.colBox.hw + 0.08,
          sh.colBox.hd + 0.08,
          hitDist
        );
        if (d < hitDist) {
          hitDist = d;
          blockedBy = sh.spec.id;
        }
      }

      let hittingRec = false;
      const targetRec = receptors.get(mir.spec.targetReceptorId);
      if (targetRec) {
        const rx = targetRec.wx - mir.wx;
        const rz = targetRec.wz - mir.wz;
        const proj = rx * dx + rz * dz;
        const perp = Math.abs(rx * -dz + rz * dx);
        if (proj > 0.5 && proj <= hitDist + 0.25 && perp < 0.95) {
          hitDist = proj;
          hittingRec = true;
          blockedBy = null;
          if (active) targetRec.hitNow = true;
        }
      }

      mir.beamDist = hitDist;
      mir.blockedBy = blockedBy;
      mir.hittingReceptor = hittingRec;

      // Position & scale live volumetric beam meshes
      const midX = mir.wx + dx * (hitDist * 0.5);
      const midZ = mir.wz + dz * (hitDist * 0.5);
      const pulse = active ? 0.92 + 0.14 * Math.sin(time * 8.5 + mir.wx) : 0.6;
      const coreR = active ? 1.05 * pulse : 0.42;
      const glowR = active ? 1.15 * pulse : 0.45;

      mir.beamCore.position.set(midX, mir.beamY, midZ);
      mir.beamCore.rotation.y = mir.curYaw;
      mir.beamCore.scaling.set(coreR, coreR, Math.max(0.1, hitDist));
      mir.beamCoreMat.alpha = active ? 0.88 : 0.24;

      mir.beamGlow.position.set(midX, mir.beamY, midZ);
      mir.beamGlow.rotation.y = mir.curYaw;
      mir.beamGlow.scaling.set(glowR, glowR, Math.max(0.1, hitDist));
      mir.beamGlowMat.alpha = active ? 0.36 : 0.10;

      // Impact glow disc at beam endpoint (bright flare when striking shutter or receptor!)
      const endX = mir.wx + dx * hitDist;
      const endZ = mir.wz + dz * hitDist;
      mir.impactDisc.position.set(endX, mir.beamY, endZ);
      mir.impactDisc.rotation.y = time * 4.0;
      const impScale = active && (blockedBy || hittingRec) ? 1.25 + 0.25 * Math.sin(time * 12) : active ? 0.72 : 0.38;
      mir.impactDisc.scaling.set(impScale, impScale, impScale);
      mir.impactMat.alpha = active ? 0.92 : 0.28;

      if (doSparks && active && (blockedBy || hittingRec)) {
        emitBurst(endX, mir.beamY, endZ, mir.spec.polarity, 2);
      }
    }

    // 3) Charge & Latch Receptor Crystals + Update Conduits
    for (const rec of receptors.values()) {
      const wasLatched = rec.latched;
      if (!rec.latched) {
        if (rec.hitNow) {
          rec.charge = Math.min(1, rec.charge + stepDt / 0.45);
          if (rec.charge >= 1) {
            rec.latched = true;
            w.sw[rec.spec.swIdx] = 1;
          }
        } else {
          rec.charge = Math.max(0, rec.charge - stepDt * 1.4);
        }
      }
      if (rec.latched && !wasLatched) {
        emitBurst(rec.wx, rec.wy + 1.6, rec.wz, rec.spec.polarity, 28);
        if (K.sfx) K.sfx('chime');
        if (K.flashHint) {
          const tag = rec.spec.polarity === 'eclipse' ? 'Violet Eclipse Orb' : 'Golden Sun Orb';
          K.flashHint(`${rec.spec.name} charged — ${tag} locked!`, 3.0);
        }
      }
      const spinSpeed = rec.latched ? 2.6 : rec.hitNow ? 5.5 : 0.8;
      rec.crystal.rotation.y += stepDt * spinSpeed;
      rec.crystal.position.y = 1.52 + Math.sin(time * 2.8 + rec.wx) * 0.08;
      rec.ring.rotation.z = time * (rec.latched ? 1.4 : 0.4);
      const [ir, ig, ib] = idleRGB(rec.spec.polarity);
      const [ar, ag, ab] = polarityRGB(rec.spec.polarity);
      const k = rec.latched ? 1 : rec.charge;
      const glow = rec.latched ? 0.92 + 0.16 * Math.sin(time * 4.5) : 1.0;
      rec.crystalMat.emissiveColor.set(
        lerp(ir * 1.25, ar * glow, k),
        lerp(ig * 1.25, ag * glow, k),
        lerp(ib * 1.25, ab * glow, k)
      );
      rec.conduit.setProgress(rec.charge, rec.latched, time);
    }

    // 3b) Sun Seals (shared rule with the solver's needsSun acts: src/core/sun-act.ts)
    for (const ss of sunSeals) {
      const wasLatched = ss.latched;
      if (!ss.latched && w.sw[ss.spec.swIdx]) ss.latched = true; // set elsewhere (debug/solver replay): stay lit
      if (!ss.latched) {
        const P = K.P.pos;
        const on = Math.hypot(P.x - ss.wx, P.z - ss.wz) <= (ss.spec.radius ?? 1.6);
        const probe = new Vector3(ss.wx, ss.wy + SUN_ACT.probeUp, ss.wz);
        ss.charge = on && isDay ? sunCharge(ss.charge, stepDt, sunExpFn(probe)) : 0;
        if (ss.charge >= ss.spec.chargeSec) {
          ss.latched = true;
          w.sw[ss.spec.swIdx] = 1;
        }
      }
      if (ss.latched && !wasLatched) {
        emitBurst(ss.wx, ss.wy + 1.0, ss.wz, 'sun', 28);
        if (K.sfx) K.sfx('chime');
      }
      const k = ss.latched ? 1 : clamp(ss.charge / ss.spec.chargeSec, 0, 1);
      const [ir, ig, ib] = idleRGB('sun');
      const [ar, ag, ab] = polarityRGB('sun');
      const glow = ss.latched ? 0.92 + 0.16 * Math.sin(time * 3.2) : 1 + 0.6 * k;
      ss.ringMat.emissiveColor.set(lerp(ir, ar * glow, k), lerp(ig, ag * glow, k), lerp(ib, ab * glow, k));
      ss.crystalMat.emissiveColor.set(lerp(ir * 1.2, ar * glow, k), lerp(ig * 1.2, ag * glow, k), lerp(ib * 1.2, ab * glow, k));
      const shrink = ss.latched ? 1 : 1 - 0.35 * k;
      ss.ring.scaling.set(shrink, shrink, 1);
      ss.crystal.position.y = 0.62 + 0.5 * k + (ss.latched ? Math.sin(time * 2.4 + ss.wx) * 0.06 : 0);
      ss.crystal.rotation.y += stepDt * (ss.latched ? 1.6 : 0.6 + 5 * k);
      // the root-vein fills with the charge and, once latched, stays lit all the way to the gate
      ss.conduit.setProgress(k, ss.latched, time);
    }

    // 4) Update Bell Conduits (Trial II Sluice Bell)
    for (const bc of bellConduits) {
      const lit = !!w.sw[bc.spec.swIdx];
      bc.conduit.setProgress(lit ? 1 : 0, lit, time);
    }

    // 5) Update Gate Lock Orbs & Gate-Open Celebration
    for (const g of gates) {
      let allLit = true;
      for (const orb of g.orbs) {
        const nowLit = !!w.sw[orb.spec.swIdx];
        if (nowLit && !orb.lit) {
          orb.lit = true;
          const p = orb.mesh.getAbsolutePosition();
          emitBurst(p.x, p.y, p.z, orb.spec.polarity, 22);
        } else if (!nowLit) {
          orb.lit = false;
        }
        if (!orb.lit) allLit = false;
        orb.mesh.rotation.y = time * (orb.lit ? 2.2 : 0.6);
        const [ir, ig, ib] = idleRGB(orb.spec.polarity);
        const [ar, ag, ab] = polarityRGB(orb.spec.polarity);
        const pulse = orb.lit ? 0.95 + 0.18 * Math.sin(time * 5.0) : 1.0;
        orb.mat.emissiveColor.set(
          orb.lit ? ar * pulse : ir * 1.15,
          orb.lit ? ag * pulse : ig * 1.15,
          orb.lit ? ab * pulse : ib * 1.15
        );
      }
      if (allLit && !g.allOpenNotified) {
        g.allOpenNotified = true;
        emitBurst(g.wx, g.wy + 2.2, g.wz, 'sun', 34);
        if (w._gateCues) w._gateCues.push(0.2);
        if (K.nudge) K.nudge(K.V3(g.wx, g.wy + 2.0, g.wz), 0.95, 0.35);
        if (K.flashHint) K.flashHint(`Trial ${g.spec.trialNum} Complete — ${g.spec.name} opens!`, 3.6);
      } else if (!allLit) {
        g.allOpenNotified = false;
      }
    }
  }

  /** Standing inside any active reflected Golden Sunbeam provides real sunlight! */
  function lightAt(pos: Vector3): number {
    for (const mir of mirrors) {
      if (mir.spec.polarity !== 'sun' || !mir.beamActive) continue;
      if (Math.abs(pos.y + 0.6 - mir.beamY) > 2.0) continue;
      const rx = pos.x - mir.wx;
      const rz = pos.z - mir.wz;
      const proj = rx * mir.beamDx + rz * mir.beamDz;
      if (proj < -0.4 || proj > mir.beamDist + 0.4) continue;
      const perp = Math.abs(rx * -mir.beamDz + rz * mir.beamDx);
      if (perp < 1.35) return 1.0;
    }
    return 0;
  }

  function reset(): void {
    for (const sh of shutters) {
      sh.openFrac = 0;
      sh.curPos.copyFrom(sh.basePos);
      sh.group.position.copyFrom(sh.basePos);
      sh.leverHandle.rotation.z = -0.45;
      sh.colBox.x = sh.basePos.x;
      sh.colBox.z = sh.basePos.z;
      sh.colBox.y0 = sh.basePos.y;
      sh.colBox.y1 = sh.basePos.y + sh.spec.h;
      sh.occBox.x = sh.basePos.x;
      sh.occBox.z = sh.basePos.z;
      sh.occBox.y0 = sh.basePos.y;
      sh.occBox.y1 = sh.basePos.y + sh.spec.h;
      if (sh.conduit) sh.conduit.setProgress(0, false, 0);
    }
    for (const rec of receptors.values()) {
      rec.charge = 0;
      rec.latched = false;
      rec.hitNow = false;
      rec.conduit.setProgress(0, false, 0);
    }
    for (const mir of mirrors) {
      mir.angleIdx = mir.spec.initialIdx;
      mir.curYaw = mir.spec.yawAngles[mir.angleIdx] ?? 0;
      mir.gimbal.rotation.y = mir.curYaw;
      mir.blockedBy = null;
      mir.hittingReceptor = false;
    }
    for (const bc of bellConduits) bc.conduit.setProgress(0, false, 0);
    for (const ss of sunSeals) {
      ss.charge = 0;
      ss.latched = false;
      ss.conduit.setProgress(0, false, 0);
    }
    for (const g of gates) {
      g.allOpenNotified = false;
      for (const orb of g.orbs) orb.lit = false;
    }
  }

  return {
    group,
    tick,
    lightAt,
    reset,
    getState: () => ({
      trials: trialRecords.map((tr) => {
        const orbs = tr.gate.orbs.map((o) => ({
          id: o.spec.id,
          polarity: o.spec.polarity,
          lit: !!w.sw[o.spec.swIdx],
        }));
        const orbsLit = orbs.filter((o) => o.lit).length;
        return {
          id: tr.spec.id,
          trialNum: tr.spec.trialNum,
          name: tr.spec.name,
          solved: orbsLit === orbs.length,
          orbsLit,
          orbsTotal: orbs.length,
          orbs,
          mirrors: tr.mirrors.map((m) => ({
            id: m.spec.id,
            angleIdx: m.angleIdx,
            aligned: m.angleIdx === m.spec.solutionIdx,
            beamActive: m.beamActive,
            blockedBy: m.blockedBy,
            hittingReceptor: m.hittingReceptor,
          })),
          shutters: tr.shutters.map((s) => ({
            id: s.spec.id,
            open: !!w.sw[s.spec.swIdx],
            openFrac: +s.openFrac.toFixed(2),
          })),
        };
      }),
    }),
    rotateMirror: (id: string) => {
      const m = mirrors.find((x) => x.spec.id === id);
      if (!m) return false;
      m.angleIdx = (m.angleIdx + 1) % m.spec.yawAngles.length;
      return true;
    },
    toggleShutter: (id: string) => {
      const s = shutters.find((x) => x.spec.id === id);
      if (!s) return false;
      w.sw[s.spec.swIdx] = w.sw[s.spec.swIdx] ? 0 : 1;
      return true;
    },
  };
}
