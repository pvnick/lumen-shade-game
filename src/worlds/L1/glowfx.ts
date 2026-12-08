// Level 1 "First Light" — Dawn Look-Dev Glow FX (Babylon.js 9 + TypeScript).
// Self-contained visual polish module:
//   1) Lamp glow: soft ~3 s breathing warm halo/bloom pulse on every lamp (never changes light range or gameplay radius).
//   2) Crystal shimmer: slow emissive sparkle + subtle rotation/bob + 1-draw-call additive shimmer shell on RecCrystal_* and Orb_*
//      meshes, applied after puzzles.ts updates (preserving exact charge/latch sun & eclipse colours).
//   3) Landmark sightlines: tall, fog-exempt, alpha-blended warm-gold light pillars above Gates I/II/III and a brighter one
//      above First Bloom; solved/open gate pillars smoothly fade out. Unpickable, no collisions, no shadows.

import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3, Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Scene } from '@babylonjs/core/scene';
import type { PointLight } from '@babylonjs/core/Lights/pointLight';
import type { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';

import { clamp, lerp, smooth, hexToColor3 } from '../../core/math.js';
import { mergeGeos, octaVD, translateVD, vdToMesh } from '../../engine/geometry.js';
import type { EngineKit, LampEntry, QualityTier, Vec2Tuple, WorldInstance } from '../../types/index.js';

export interface GlowParams {
  /** 0 disables lamp breathing glow, 1 = default, up to 2 = stronger. */
  lampGlow: number;
  /** 0 disables crystal shimmer, 1 = default, up to 2 = stronger. */
  crystalShimmer: number;
  /** 0 disables landmark sightline pillars, 1 = default, up to 2 = stronger. */
  sightlines: number;
}

/** Live mutable parameters read every frame (Feel Tuner ready; 0 = off, 1 = baseline, up to 2 = stronger). */
export const GLOW_PARAMS: GlowParams = {
  lampGlow: 1,
  crystalShimmer: 1,
  sightlines: 1,
};

export interface L1GlowFxOptions {
  origin?: Vec2Tuple;
  groundAt?: (wx: number, wz: number) => number;
  goalPos?: Vec2Tuple | null;
  quality?: QualityTier | string;
}

export interface L1GlowFxHandle {
  group: TransformNode;
  params: GlowParams;
  update: (dt: number, time: number) => void;
  dispose: () => void;
  readonly stats: {
    lamps: number;
    crystals: number;
    pillars: number;
  };
}

interface LampGlowState {
  entry: LampEntry;
  light: PointLight | null;
  spriteMesh: Mesh | null;
  spriteMat: StandardMaterial | null;
  baseScale: number;
  baseAlpha: number;
  baseColor: Color3;
  warmColor: Color3;
  phase: number;
  savedIntensity: number;
}

interface CrystalShimmerState {
  mesh: Mesh;
  mat: StandardMaterial;
  baseRadius: number;
  phase: number;
  savedR: number;
  savedG: number;
  savedB: number;
  savedY: number;
  savedRx: number;
  savedRy: number;
  savedRz: number;
}

interface SightlinePillar {
  id: string;
  mesh: Mesh;
  mat: StandardMaterial;
  wx: number;
  wy: number;
  wz: number;
  height: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  isSolved: ((sw: number[]) => boolean) | null;
  fade: number;
}

const LAMP_PERIOD_SEC = 3.05;
const LAMP_OMEGA = (Math.PI * 2) / LAMP_PERIOD_SEC;

function paramLevel(v: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 2) : 0;
}

/**
 * Build a single reusable unit-height (y in [0, 1]) dual-sleeve tapered light pillar geometry
 * with 4-component RGBA vertex colors that fade smoothly to 0 at both the bottom and top edges.
 */
function buildSightlinePillarVD(): VertexData {
  const buildSleeve = (
    diamBot: number,
    diamTop: number,
    brightness: number,
    tintBot: [number, number, number],
    tintTop: [number, number, number]
  ): VertexData => {
    const vd = CreateCylinderVertexData({
      diameterTop: diamTop,
      diameterBottom: diamBot,
      height: 1.0,
      tessellation: 8,
      subdivisions: 6,
      cap: Mesh.NO_CAP,
      sideOrientation: Mesh.DOUBLESIDE,
    });
    translateVD(vd, 0, 0.5, 0);
    const pos = vd.positions!;
    const count = pos.length / 3;
    const cols = new Float32Array(count * 4);
    // Normalize vertical curve peak (~0.858 at u = 1/6) so peak brightness equals `brightness`.
    // Note: StandardMaterial applies toLinearSpace (pow 2.2) to vertex colors, so pow(1-u, 0.85) yields
    // a smooth linear falloff of ~pow(1-u, 1.87) up the full height of the pillar.
    const norm = 1 / 0.858;
    for (let i = 0; i < count; i++) {
      const u = clamp(pos[i * 3 + 1], 0, 1);
      const fadeBot = smooth(0.0, 0.14, u);
      const fadeTop = Math.pow(Math.max(0, 1 - u), 0.85);
      const k = clamp(fadeBot * fadeTop * norm, 0, 1) * brightness;
      // rgb carries the tint; the falloff lives in vertex alpha so the pillar alpha-blends as a
      // solid warm band that reads against a bright pastel sky (additive white washed out)
      cols[i * 4] = lerp(tintBot[0], tintTop[0], u);
      cols[i * 4 + 1] = lerp(tintBot[1], tintTop[1], u);
      cols[i * 4 + 2] = lerp(tintBot[2], tintTop[2], u);
      cols[i * 4 + 3] = k;
    }
    vd.colors = cols;
    return vd;
  };

  // Concentric inner core + gossamer outer veil merged into 1 draw call per pillar
  const core = buildSleeve(0.72, 0.28, 1.0, [1.0, 0.98, 0.9], [1.0, 0.94, 0.84]);
  const veil = buildSleeve(2.0, 1.18, 0.5, [1.0, 0.86, 0.66], [1.0, 0.9, 0.76]);
  return mergeGeos([core, veil]);
}

function findLampBillboard(l: LampEntry): { mesh: Mesh | null; mat: StandardMaterial | null } {
  if (l.sprite && l.sprite.mesh && l.sprite.mat) {
    return { mesh: l.sprite.mesh as Mesh, mat: l.sprite.mat as StandardMaterial };
  }
  if (l.group) {
    for (const m of l.group.getChildMeshes(false)) {
      if (m instanceof Mesh && m.name === 'lampGlowSp' && m.material instanceof StandardMaterial) {
        return { mesh: m, mat: m.material };
      }
    }
  }
  return { mesh: null, mat: null };
}

export function createL1GlowFx(K: EngineKit, w: WorldInstance, opts: L1GlowFxOptions = {}): L1GlowFxHandle {
  const scene: Scene = K.scene;
  const quality = opts.quality || K.rawQuality || K.quality || 'high';
  const isLow = quality === 'low';

  const OX = w.def?.origin?.[0] ?? opts.origin?.[0] ?? 21000;
  const OZ = w.def?.origin?.[1] ?? opts.origin?.[1] ?? 0;
  const groundAt = (wx: number, wz: number): number => {
    if (opts.groundAt) return opts.groundAt(wx, wz);
    if (w.terrain && typeof w.terrain.groundAt === 'function') return w.terrain.groundAt(wx, wz);
    return 0;
  };

  const group = new TransformNode('L1GlowFx', scene);
  group.parent = w.group;

  // ---------------------------------------------------------------- 3) Landmark Sightlines
  const goalLx = opts.goalPos ? opts.goalPos[0] - OX : 0;
  const goalLz = opts.goalPos ? opts.goalPos[1] - OZ : 254;

  const pillarSpecs: {
    id: string;
    lx: number;
    lz: number;
    yOffset: number;
    height: number;
    radius: number;
    baseAlpha: number;
    colorHex: number;
    phase: number;
    isSolved: ((sw: number[]) => boolean) | null;
  }[] = [
    {
      id: 'Gate1',
      lx: 0,
      lz: 62,
      yOffset: 3.5,
      height: 34,
      radius: 1.05,
      baseAlpha: isLow ? 0.36 : 0.44,
      colorHex: 0xffc768,
      phase: 0.0,
      isSolved: (sw) => !!sw[0],
    },
    {
      id: 'Gate2',
      lx: 0,
      lz: 198,
      yOffset: 3.7,
      height: 40,
      radius: 1.18,
      baseAlpha: isLow ? 0.37 : 0.46,
      colorHex: 0xffc768,
      phase: 1.9,
      isSolved: (sw) => !!(sw[1] && sw[3]),
    },
    {
      id: 'Gate3',
      lx: 0,
      lz: 244,
      yOffset: 4.0,
      height: 44,
      radius: 1.25,
      baseAlpha: isLow ? 0.38 : 0.48,
      colorHex: 0xffc768,
      phase: 3.8,
      isSolved: (sw) => !!(sw[4] && sw[6]),
    },
    {
      id: 'FirstBloom',
      lx: goalLx,
      lz: goalLz,
      yOffset: 4.9,
      height: 62,
      radius: 1.75,
      baseAlpha: isLow ? 0.46 : 0.58,
      colorHex: 0xffd98c,
      phase: 5.4,
      isSolved: null,
    },
  ];

  const pillarVD = buildSightlinePillarVD();
  const basePillarMat = new StandardMaterial('L1SightlineBaseMat', scene);
  basePillarMat.disableLighting = true;
  // black diffuse so the (unlit) colour is exactly the warm emissive tint times the vertex tint
  basePillarMat.diffuseColor = new Color3(0, 0, 0);
  basePillarMat.specularColor = new Color3(0, 0, 0);
  basePillarMat.emissiveColor = hexToColor3(0xffc768);
  basePillarMat.alpha = 0.3;
  basePillarMat.disableDepthWrite = true;
  basePillarMat.alphaMode = Constants.ALPHA_COMBINE;
  basePillarMat.backFaceCulling = false;
  basePillarMat.fogEnabled = false;

  const pillars: SightlinePillar[] = [];
  let masterPillarMesh: Mesh | null = null;

  for (let i = 0; i < pillarSpecs.length; i++) {
    const sp = pillarSpecs[i];
    const mat = i === 0 ? basePillarMat : basePillarMat.clone(`L1SightlineMat_${sp.id}`);
    mat.emissiveColor = hexToColor3(sp.colorHex);
    mat.alpha = sp.baseAlpha;
    mat.fogEnabled = false;

    let mesh: Mesh;
    if (!masterPillarMesh) {
      mesh = vdToMesh(`L1Sightline_${sp.id}`, pillarVD, mat, scene);
      mesh.parent = group;
      masterPillarMesh = mesh;
    } else {
      // Clone shares underlying GPU vertex/index geometry buffers cleanly across all 4 landmarks
      mesh = masterPillarMesh.clone(`L1Sightline_${sp.id}`, group, true);
      mesh.material = mat;
    }
    const wx = OX + sp.lx;
    const wz = OZ + sp.lz;
    const wy = groundAt(wx, wz) + sp.yOffset;
    mesh.position.set(wx, wy, wz);
    mesh.scaling.set(sp.radius, sp.height, sp.radius);
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    mesh.receiveShadows = false;
    mesh.applyFog = false;
    mesh.hasVertexAlpha = true;
    // group 0 keeps depth testing, so pillars never paint over Foto or nearer walls
    mesh.alphaIndex = 2;

    pillars.push({
      id: sp.id,
      mesh,
      mat,
      wx,
      wy,
      wz,
      height: sp.height,
      radius: sp.radius,
      baseAlpha: sp.baseAlpha,
      phase: sp.phase,
      isSolved: sp.isSolved,
      fade: 1,
    });
  }

  // ---------------------------------------------------------------- 1) Lamp Glow State
  const seenLamps = new Set<LampEntry>();
  const lampStates: LampGlowState[] = [];
  let baseLampEmissive: number | null = null;
  let lampLightApplied = false;

  function syncLamps(): void {
    const list = w.lamps || [];
    if (baseLampEmissive === null && K.mat && K.mat.lampGlow && typeof K.mat.lampGlow.emissiveIntensity === 'number') {
      baseLampEmissive = K.mat.lampGlow.emissiveIntensity;
    }
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      if (!l || seenLamps.has(l)) continue;
      seenLamps.add(l);
      const { mesh: spriteMesh, mat: spriteMat } = findLampBillboard(l);
      const baseScale = spriteMesh ? spriteMesh.scaling.x : 1.5;
      const baseAlpha = spriteMat ? spriteMat.alpha : isLow ? 0.14 : 0.24;
      const baseColor = spriteMat ? spriteMat.emissiveColor.clone() : hexToColor3(0xffb060);
      const warmColor = Color3.Lerp(baseColor, new Color3(1.0, 0.86, 0.62), 0.45);
      lampStates.push({
        entry: l,
        light: (l.light as PointLight) || null,
        spriteMesh,
        spriteMat,
        baseScale,
        baseAlpha,
        baseColor,
        warmColor,
        phase: lampStates.length * 0.95 + (l.pos.z - OZ) * 0.035,
        savedIntensity: l.light ? l.light.intensity : 0,
      });
    }
  }

  // ---------------------------------------------------------------- 2) Crystal Shimmer State
  let lastPuzzleGroup: TransformNode | null = null;
  let crystalsFallbackScanned = false;
  const crystals: CrystalShimmerState[] = [];
  let shimmerMesh: Mesh | null = null;
  let shimmerMat: StandardMaterial | null = null;
  let shimmerMats: Float32Array | null = null;
  let shimmerCols: Float32Array | null = null;
  let crystalApplied = false;

  // Reusable math temporaries (zero per-frame allocations)
  const tmpS = new Vector3();
  const tmpP = new Vector3();
  const tmpQ = new Quaternion();
  const tmpM = new Matrix();

  function disposeShimmerMesh(): void {
    if (shimmerMesh) {
      shimmerMesh.dispose(false, false);
      shimmerMesh = null;
    }
    if (shimmerMat) {
      shimmerMat.dispose(false, false);
      shimmerMat = null;
    }
    shimmerMats = null;
    shimmerCols = null;
  }

  function syncCrystals(): void {
    const pGroup: TransformNode | null = (w.puzzles && w.puzzles.group) || null;
    if (pGroup) {
      if (pGroup === lastPuzzleGroup) return;
      lastPuzzleGroup = pGroup;
    } else {
      if (crystalsFallbackScanned) return;
      crystalsFallbackScanned = true;
    }

    const searchRoot = pGroup || w.group;
    crystals.length = 0;
    for (const m of searchRoot.getChildMeshes(false)) {
      if (!(m instanceof Mesh)) continue;
      const isRec = m.name.startsWith('RecCrystal_');
      const isOrb = !isRec && m.name.startsWith('Orb_');
      if (!isRec && !isOrb) continue;
      if (!(m.material instanceof StandardMaterial)) continue;
      crystals.push({
        mesh: m,
        mat: m.material,
        baseRadius: isRec ? 0.42 : 0.46,
        phase: crystals.length * 1.37 + 0.4,
        savedR: m.material.emissiveColor.r,
        savedG: m.material.emissiveColor.g,
        savedB: m.material.emissiveColor.b,
        savedY: m.position.y,
        savedRx: m.rotation.x,
        savedRy: m.rotation.y,
        savedRz: m.rotation.z,
      });
    }

    disposeShimmerMesh();
    if (crystals.length > 0) {
      const mat = new StandardMaterial('L1CrystalShimmerMat', scene);
      mat.disableLighting = true;
      mat.emissiveColor = Color3.White();
      mat.alpha = isLow ? 0.16 : 0.22;
      mat.disableDepthWrite = true;
      mat.alphaMode = Constants.ALPHA_ADD;
      mat.backFaceCulling = true;

      const mesh = vdToMesh('L1CrystalShimmerShells', octaVD(1.0), mat, scene);
      // Anchor at level origin so Float32 ThinInstance matrices stay small and precise at OX = 21000
      mesh.position.set(OX, 0, OZ);
      mesh.isPickable = false;
      mesh.checkCollisions = false;
      mesh.receiveShadows = false;
      mesh.alwaysSelectAsActiveMesh = true;
      // default rendering group keeps depth testing (never drawn over nearer geometry)
      mesh.alphaIndex = 3;
      mesh.parent = group;

      const n = crystals.length;
      const mats = new Float32Array(n * 16);
      const cols = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        mats[i * 16 + 15] = 1;
        cols[i * 4 + 3] = 1;
      }
      mesh.thinInstanceSetBuffer('matrix', mats, 16, false);
      mesh.thinInstanceSetBuffer('color', cols, 4, false);
      mesh.setEnabled(false);

      shimmerMat = mat;
      shimmerMesh = mesh;
      shimmerMats = mats;
      shimmerCols = cols;
    }
  }

  // ---------------------------------------------------------------- Per-frame state & updaters
  let curTime = 0;
  let lastAnimT: number | null = null;
  let lastLampParam = GLOW_PARAMS.lampGlow;
  let lastSightParam = GLOW_PARAMS.sightlines;

  function applyLampGlow(time: number): void {
    const lk = paramLevel(GLOW_PARAMS.lampGlow);
    lastLampParam = GLOW_PARAMS.lampGlow;

    if (baseLampEmissive !== null && K.mat && K.mat.lampGlow) {
      const sharedWave = Math.sin(time * LAMP_OMEGA);
      K.mat.lampGlow.emissiveIntensity =
        lk <= 0 ? baseLampEmissive : baseLampEmissive * (1 + 0.06 * lk + 0.14 * lk * sharedWave);
    }

    const maxAlpha = isLow ? 0.42 : 0.65;
    for (let i = 0; i < lampStates.length; i++) {
      const st = lampStates[i];
      if (!st.spriteMesh || !st.spriteMat || st.spriteMesh.isDisposed()) continue;
      if (lk <= 0) {
        st.spriteMesh.scaling.set(st.baseScale, st.baseScale, st.baseScale);
        st.spriteMat.alpha = st.baseAlpha;
        st.spriteMat.emissiveColor.copyFrom(st.baseColor);
        continue;
      }
      const wave = Math.sin(time * LAMP_OMEGA + st.phase);
      const crest = 0.5 + 0.5 * wave;
      const sMul = 1 + 0.10 * lk + 0.12 * lk * wave;
      const sc = st.baseScale * sMul;
      st.spriteMesh.scaling.set(sc, sc, sc);

      const aMul = 1 + 0.16 * lk + 0.18 * lk * wave;
      st.spriteMat.alpha = clamp(st.baseAlpha * aMul, 0, maxAlpha);
      Color3.LerpToRef(st.baseColor, st.warmColor, clamp(crest * 0.55 * lk, 0, 1), st.spriteMat.emissiveColor);
    }
  }

  function applySightlines(stepDt: number, time: number): void {
    const sk = paramLevel(GLOW_PARAMS.sightlines);
    lastSightParam = GLOW_PARAMS.sightlines;
    const sw = w.sw || [];
    const cam = scene.activeCamera || K.camera;
    const camPos = cam ? cam.globalPosition || cam.position : null;
    const fadeStep = stepDt > 0 ? Math.min(1, stepDt / 1.35) : 0;

    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      if (p.mesh.isDisposed()) continue;
      const solved = p.isSolved ? p.isSolved(sw) : false;
      const target = solved ? 0 : 1;
      if (fadeStep > 0) {
        if (p.fade > target) p.fade = Math.max(target, p.fade - fadeStep);
        else if (p.fade < target) p.fade = Math.min(target, p.fade + fadeStep * 2.0);
      }

      const fadeVis = p.fade * p.fade * (3 - 2 * p.fade);
      if (sk <= 0 || fadeVis <= 0.002) {
        p.mesh.setEnabled(false);
        continue;
      }

      let distWiden = 1;
      let nearSoft = 1;
      if (camPos) {
        const horizDist = Math.hypot(camPos.x - p.wx, camPos.z - p.wz);
        // Gently widen angular footprint from afar so distant gates read through valley mist
        distWiden = 1 + clamp((horizDist - 30) / 110, 0, 2.0);
        // Gently soften when standing directly underneath so gate lock orbs stay crisp
        nearSoft = p.isSolved
          ? lerp(0.42, 1.0, smooth(2.5, 11.0, horizDist))
          : lerp(0.65, 1.0, smooth(3.0, 12.0, horizDist));
      }

      const breath = 0.90 + 0.10 * Math.sin(time * 1.15 + p.phase);
      const hMul = 1 + 0.12 * (sk - 1);
      const rScaled = p.radius * distWiden;
      p.mesh.scaling.set(rScaled, p.height * hMul, rScaled);
      p.mat.alpha = clamp(p.baseAlpha * sk * fadeVis * nearSoft * breath, 0, 0.8);
      p.mesh.setEnabled(true);
    }
  }

  function restoreRenderScoped(): void {
    if (crystalApplied) {
      for (let i = 0; i < crystals.length; i++) {
        const c = crystals[i];
        if (c.mesh.isDisposed()) continue;
        c.mat.emissiveColor.set(c.savedR, c.savedG, c.savedB);
        c.mesh.position.y = c.savedY;
        c.mesh.rotation.set(c.savedRx, c.savedRy, c.savedRz);
      }
      crystalApplied = false;
    }
    if (lampLightApplied) {
      for (let i = 0; i < lampStates.length; i++) {
        const st = lampStates[i];
        if (st.light && !st.light.isDisposed()) {
          st.light.intensity = st.savedIntensity;
        }
      }
      lampLightApplied = false;
    }
  }

  // Render-scoped hook runs strictly AFTER puzzles.tick() and animate(dt), so crystal emissive/bob/rotation
  // multiplies the exact colour puzzles.ts wrote this frame and lamp PointLight breathing respects base intensity.
  // Restoring in onAfterRender keeps state 100% drift-free across pause, readingPause, and incremental spins.
  const beforeRenderObs: Observer<Scene> = scene.onBeforeRenderObservable.add(() => {
    if (group.isDisposed() || !w.group.isEnabled()) return;
    restoreRenderScoped();

    // Live Feel Tuner responsiveness even if scene renders while paused
    if (GLOW_PARAMS.lampGlow !== lastLampParam && w._l1VfxPolished) {
      applyLampGlow(curTime);
    }
    if (GLOW_PARAMS.sightlines !== lastSightParam) {
      applySightlines(0, curTime);
    }

    // Gentle breathing modulation on PointLight 'lampLight_*' intensity (never touches light.range or lamp.r)
    const lk = paramLevel(GLOW_PARAMS.lampGlow);
    if (lk > 0 && lampStates.length > 0) {
      for (let i = 0; i < lampStates.length; i++) {
        const st = lampStates[i];
        if (!st.light || st.light.isDisposed()) continue;
        st.savedIntensity = st.light.intensity;
        const wave = Math.sin(curTime * LAMP_OMEGA + st.phase);
        st.light.intensity = st.savedIntensity * (1 + 0.065 * lk * wave);
      }
      lampLightApplied = true;
    }

    // Crystal shimmer on RecCrystal_* and Orb_* (slow emissive sparkle + tiny bob/rotation + additive aura shell)
    const ck = paramLevel(GLOW_PARAMS.crystalShimmer);
    if (ck <= 0 || crystals.length === 0) {
      if (shimmerMesh && !shimmerMesh.isDisposed()) shimmerMesh.setEnabled(false);
      return;
    }

    let anyActive = false;
    for (let i = 0; i < crystals.length; i++) {
      const c = crystals[i];
      if (c.mesh.isDisposed() || !c.mesh.isEnabled()) {
        if (shimmerMats) {
          tmpS.set(0, 0, 0);
          tmpQ.set(0, 0, 0, 1);
          tmpP.set(0, -100, 0);
          Matrix.ComposeToRef(tmpS, tmpQ, tmpP, tmpM);
          tmpM.copyToArray(shimmerMats, i * 16);
        }
        continue;
      }
      anyActive = true;
      const ec = c.mat.emissiveColor;
      c.savedR = ec.r;
      c.savedG = ec.g;
      c.savedB = ec.b;
      c.savedY = c.mesh.position.y;
      c.savedRx = c.mesh.rotation.x;
      c.savedRy = c.mesh.rotation.y;
      c.savedRz = c.mesh.rotation.z;

      const waveA = Math.sin(curTime * 1.75 + c.phase);
      const waveB = Math.sin(curTime * 2.85 + c.phase * 1.73 + 0.8);
      const glint = Math.pow(0.5 + 0.5 * Math.sin(curTime * 1.12 + c.phase * 2.3), 4);
      const emissiveMul = Math.max(0.55, 1 + ck * (0.10 * waveA + 0.05 * waveB + 0.20 * glint));

      // Multiply puzzles.ts's exact charge/latch colour instead of overwriting it
      ec.set(c.savedR * emissiveMul, c.savedG * emissiveMul, c.savedB * emissiveMul);

      const bob = ck * (0.042 * Math.sin(curTime * 2.05 + c.phase) + 0.012 * Math.sin(curTime * 3.35 + c.phase * 1.4));
      c.mesh.position.y = c.savedY + bob;
      c.mesh.rotation.set(
        c.savedRx + ck * 0.075 * Math.sin(curTime * 1.6 + c.phase * 1.3),
        c.savedRy + ck * 0.14 * Math.sin(curTime * 1.35 + c.phase * 0.9),
        c.savedRz + ck * 0.075 * Math.cos(curTime * 1.45 + c.phase * 0.7)
      );

      if (shimmerMats && shimmerCols) {
        c.mesh.computeWorldMatrix(true);
        const wp = c.mesh.absolutePosition;
        const shellMul = 1.18 + ck * 0.05 * (0.4 + 0.6 * glint);
        tmpS.set(
          c.baseRadius * c.mesh.scaling.x * shellMul,
          c.baseRadius * c.mesh.scaling.y * shellMul,
          c.baseRadius * c.mesh.scaling.z * shellMul
        );
        Quaternion.RotationYawPitchRollToRef(c.mesh.rotation.y, c.mesh.rotation.x, c.mesh.rotation.z, tmpQ);
        tmpP.set(wp.x - OX, wp.y, wp.z - OZ);
        Matrix.ComposeToRef(tmpS, tmpQ, tmpP, tmpM);
        tmpM.copyToArray(shimmerMats, i * 16);

        const shellBright = (0.65 + 0.55 * glint + 0.12 * (0.5 + 0.5 * waveA)) * Math.sqrt(ck);
        shimmerCols[i * 4] = c.savedR * shellBright;
        shimmerCols[i * 4 + 1] = c.savedG * shellBright;
        shimmerCols[i * 4 + 2] = c.savedB * shellBright;
        shimmerCols[i * 4 + 3] = 1;
      }
    }

    if (shimmerMesh && !shimmerMesh.isDisposed() && shimmerMat && shimmerMats && shimmerCols) {
      shimmerMat.alpha = clamp((isLow ? 0.16 : 0.22) * ck, 0, 0.38);
      shimmerMesh.setEnabled(anyActive);
      if (anyActive) {
        shimmerMesh.thinInstanceSetBuffer('matrix', shimmerMats, 16, false);
        shimmerMesh.thinInstanceSetBuffer('color', shimmerCols, 4, false);
      }
    }
    crystalApplied = true;
  });

  const afterRenderObs: Observer<Scene> = scene.onAfterRenderObservable.add(() => {
    restoreRenderScoped();
  });

  let disposed = false;
  function dispose(): void {
    if (disposed) return;
    disposed = true;
    restoreRenderScoped();
    scene.onBeforeRenderObservable.remove(beforeRenderObs);
    scene.onAfterRenderObservable.remove(afterRenderObs);
    if (baseLampEmissive !== null && K.mat && K.mat.lampGlow) {
      K.mat.lampGlow.emissiveIntensity = baseLampEmissive;
    }
    for (let i = 0; i < lampStates.length; i++) {
      const st = lampStates[i];
      if (st.spriteMesh && !st.spriteMesh.isDisposed()) {
        st.spriteMesh.scaling.set(st.baseScale, st.baseScale, st.baseScale);
      }
      if (st.spriteMat) {
        st.spriteMat.alpha = st.baseAlpha;
        st.spriteMat.emissiveColor.copyFrom(st.baseColor);
      }
    }
    disposeShimmerMesh();
    for (let i = 0; i < pillars.length; i++) {
      const p = pillars[i];
      if (!p.mesh.isDisposed()) p.mesh.dispose(false, false);
      p.mat.dispose(false, false);
    }
    pillars.length = 0;
    if (!group.isDisposed()) group.dispose();
  }

  group.onDisposeObservable.add(() => {
    if (!disposed) dispose();
  });

  // Initialize sightline visibility on build (respects initial GLOW_PARAMS.sightlines)
  applySightlines(0, 0);

  return {
    group,
    params: GLOW_PARAMS,
    update(dt: number, time: number) {
      if (disposed) return;
      const animDt =
        lastAnimT !== null && time >= lastAnimT ? clamp(time - lastAnimT, 0, 0.1) : Math.max(0, dt);
      lastAnimT = time;
      curTime = time;

      syncLamps();
      syncCrystals();
      applyLampGlow(time);
      applySightlines(animDt, time);
    },
    dispose,
    get stats() {
      return {
        lamps: lampStates.length,
        crystals: crystals.length,
        pillars: pillars.length,
      };
    },
  };
}
