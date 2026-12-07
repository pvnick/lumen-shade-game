// Foto GLB loader + AnimationGroup crossfade controller + Rim luminescence plugin + Primitive Foto fallback.
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

import { clamp, hexToColor3 } from '../core/math.js';
import { RimMaterialPlugin } from './materials.js';
import { ensureOfflineMeshopt } from './assets.js';
import { sphereVD, coneVD, capsuleVD, planeVD, rotateXVD, vdToMesh, createBillboardGlow } from './geometry.js';

const ONCE = new Set(['jump', 'death']);
const BRIGHT_EMI = new Color3(1, 1, 1);
const DIM_EMI = hexToColor3(0x3a2a48);
const BRIGHT_COL = new Color3(1, 1, 1);
const DIM_COL = hexToColor3(0x4a4450);

export interface FotoController {
  root: TransformNode;
  bones: Record<string, TransformNode>;
  mats: { body: PBRMaterial | null; eyes: PBRMaterial | null };
  rimPlugin: RimMaterialPlugin | null;
  groups: Record<string, AnimationGroup>;
  clips: string[];
  play: (name: string, fade?: number, timeScale?: number) => void;
  readonly current: string | null;
  setLuminescence: (m: number, flicker?: number) => void;
  update: (dt: number) => void;
}

export async function loadFoto(
  scene: Scene,
  url: string,
  opts: {
    scale?: number;
    castShadow?: boolean;
    glow?: number;
    rim?: number;
    selfLight?: number;
    addShadowCaster?: (m: AbstractMesh, includeDescendants?: boolean) => void;
  } = {}
): Promise<FotoController> {
  ensureOfflineMeshopt();
  const scale = opts.scale ?? 1;
  const castShadow = opts.castShadow !== false;
  const glow = opts.glow ?? 0.65;
  const rim = opts.rim ?? 0.9;
  const selfLight = opts.selfLight ?? 0.12;

  const container = await LoadAssetContainerAsync(url, scene, { pluginExtension: '.glb' });
  container.addAllToScene();

  const root = new TransformNode('Foto', scene);
  const modelRoot = new TransformNode('FotoModel', scene);
  modelRoot.parent = root;
  modelRoot.scaling.set(scale, scale, scale);

  for (const m of container.meshes) {
    if (!m.parent) m.parent = modelRoot;
  }
  for (const tn of container.transformNodes) {
    if (!tn.parent) tn.parent = modelRoot;
  }

  const bones: Record<string, TransformNode> = {};
  for (const tn of container.transformNodes) {
    if (tn.name) bones[tn.name] = tn;
  }
  for (const skel of container.skeletons) {
    for (const b of skel.bones) {
      const tn = b.getTransformNode();
      if (tn && b.name) bones[b.name] = tn;
    }
  }

  const mats: { body: PBRMaterial | null; eyes: PBRMaterial | null } = { body: null, eyes: null };
  let rimPlugin: RimMaterialPlugin | null = null;
  const baseEmissive = new Map<PBRMaterial, number>();
  const clonedMats = new Map<any, PBRMaterial>();

  for (const m of container.meshes) {
    if (m.name === '__root__') continue;
    m.alwaysSelectAsActiveMesh = true;
    m.isPickable = false;
    if (castShadow && opts.addShadowCaster) opts.addShadowCaster(m, false);
    if (m.material && m.material instanceof PBRMaterial) {
      let cm = clonedMats.get(m.material);
      if (!cm) {
        cm = m.material.clone(m.material.name + '_foto');
        clonedMats.set(m.material, cm);
        baseEmissive.set(cm, (cm.emissiveIntensity ?? 1) * glow);
        if (m.material.name === 'FotoEyes') {
          mats.eyes = cm;
        } else {
          mats.body = cm;
          rimPlugin = new RimMaterialPlugin(cm, {
            color: hexToColor3(0x8ff4ff),
            strength: rim,
            power: 2.2,
            selfLight,
          });
        }
      }
      m.material = cm;
    }
  }

  const groups: Record<string, AnimationGroup> = {};
  const weights: Record<string, number> = {};
  const fadeRates: Record<string, number> = {};
  const clips: string[] = [];

  for (const ag of container.animationGroups) {
    ag.stop();
    ag.enableBlending = false;
    groups[ag.name] = ag;
    weights[ag.name] = 0;
    fadeRates[ag.name] = 0;
    clips.push(ag.name);
  }

  let currentName: string | null = null;

  const api: FotoController = {
    root,
    bones,
    mats,
    rimPlugin,
    groups,
    clips,
    play(name: string, fade = 0.2, timeScale = 1) {
      const next = groups[name];
      if (!next) return;
      next.speedRatio = timeScale;
      if (currentName === name) return;

      const fadeRate = fade > 1e-4 ? 1 / fade : 100;
      for (const k of Object.keys(groups)) {
        if (k === name) continue;
        if (groups[k].isPlaying) fadeRates[k] = -fadeRate;
      }

      const loop = !ONCE.has(name);
      next.reset();
      next.start(loop, timeScale);
      next.setWeightForAllAnimatables(fade > 1e-4 ? 0.01 : 1.0);
      weights[name] = fade > 1e-4 ? 0.01 : 1.0;
      fadeRates[name] = fadeRate;
      currentName = name;
    },
    get current() {
      return currentName;
    },
    setLuminescence(m: number, flicker = 1) {
      m = clamp(m, 0, 1);
      const b = mats.body;
      const e = mats.eyes;
      if (b) {
        Color3.LerpToRef(DIM_EMI, BRIGHT_EMI, Math.pow(m, 0.8), b.emissiveColor);
        b.emissiveIntensity = (baseEmissive.get(b) ?? 1) * (0.03 + 0.97 * m) * flicker;
        Color3.LerpToRef(DIM_COL, BRIGHT_COL, m, b.albedoColor);
        if (rimPlugin) rimPlugin.rimStrength = rim * m * flicker;
      }
      if (e) {
        e.emissiveIntensity = (baseEmissive.get(e) ?? 1) * (0.25 + 0.75 * m) * flicker;
      }
    },
    update(dt: number) {
      // Advance animation groups deterministically via manual frame stepping or weight blending
      for (const name of clips) {
        const ag = groups[name];
        const rate = fadeRates[name];
        if (!ag.isPlaying && rate === 0) continue;
        if (rate !== 0) {
          weights[name] = clamp(weights[name] + rate * dt, 0, 1);
          ag.setWeightForAllAnimatables(weights[name]);
          if (weights[name] <= 0 && rate < 0) {
            ag.stop();
            fadeRates[name] = 0;
          } else if (weights[name] >= 1 && rate > 0) {
            fadeRates[name] = 0;
          }
        }
      }
    },
  };

  api.setLuminescence(1);
  return api;
}

/** Build the synchronous primitive Foto fallback + persistent halo, PointLight, and ground lightRing. */
export function buildPrimitiveFoto(
  scene: Scene,
  glowTex: BaseTexture,
  ringTex: BaseTexture,
  addShadowCaster?: (m: AbstractMesh, includeDescendants?: boolean) => void
) {
  const player = new TransformNode('player', scene);
  const primRoot = new TransformNode('primFoto', scene);
  primRoot.parent = player;

  const fotoMat = new PBRMaterial('fotoPrimMat', scene);
  fotoMat.albedoColor = hexToColor3(0xeaffff);
  fotoMat.emissiveColor = hexToColor3(0x7ff6ff);
  fotoMat.emissiveIntensity = 2;
  fotoMat.roughness = 0.3;
  fotoMat.metallic = 0;

  const body = vdToMesh('fotoBody', sphereVD(0.3, 14), fotoMat, scene);
  body.scaling.set(0.85, 0.8, 1.25);
  body.position.y = 0.42;
  body.parent = primRoot;
  if (addShadowCaster) addShadowCaster(body, false);

  const head = vdToMesh('fotoHead', sphereVD(0.22, 14), fotoMat, scene);
  head.position.set(0, 0.68, 0.32);
  head.parent = primRoot;
  if (addShadowCaster) addShadowCaster(head, false);

  const eyeM = new StandardMaterial('fotoEyeMat', scene);
  eyeM.disableLighting = true;
  eyeM.emissiveColor = hexToColor3(0x0a1a3a);

  const legs: { mesh: Mesh; s: number; f: number }[] = [];
  for (const s of [-1, 1]) {
    const eye = vdToMesh('fotoEye', sphereVD(0.05, 8), eyeM, scene);
    eye.position.set(s * 0.09, 0.72, 0.5);
    eye.scaling.set(1, 1.4, 0.6);
    eye.parent = primRoot;

    const ear = vdToMesh('fotoEar', coneVD(0.065, 0.55, 10), fotoMat, scene);
    ear.position.set(s * 0.12, 1.0, 0.2);
    ear.rotation.set(-0.6, 0, s * -0.35);
    ear.parent = primRoot;

    for (const f of [-1, 1]) {
      const leg = vdToMesh('leg', capsuleVD(0.05, 0.22), fotoMat, scene);
      leg.position.set(s * 0.15, 0.15, f * 0.18);
      leg.parent = primRoot;
      legs.push({ mesh: leg, s, f });
    }
  }

  const tail: Mesh[] = [];
  let tailParent: TransformNode = primRoot;
  for (let i = 0; i < 7; i++) {
    const t = vdToMesh('fotoTail_' + i, sphereVD(0.115 - i * 0.012, 8), fotoMat, scene);
    t.position.set(0, i === 0 ? 0.48 : 0.03, i === 0 ? -0.38 : -0.16);
    t.parent = tailParent;
    tail.push(t);
    tailParent = t;
  }

  const halo = createBillboardGlow('fotoHalo', glowTex, 0x9ff8ff, 0.5, 2.4, scene, player, true);
  halo.mesh.position.y = 0.5;

  const pLight = new PointLight('fotoLight', new Vector3(0, 0.8, 0), scene);
  pLight.diffuse = hexToColor3(0x9ff8ff);
  pLight.specular = hexToColor3(0x9ff8ff);
  pLight.intensity = 5;
  pLight.range = 8;
  pLight.parent = player;

  // Ground light-state ring decal under Foto
  const ringMat = new StandardMaterial('fotoLightRingMat', scene);
  ringMat.disableLighting = true;
  ringMat.emissiveColor = hexToColor3(0xffd34d);
  ringMat.emissiveTexture = ringTex;
  ringMat.opacityTexture = ringTex;
  ringTex.hasAlpha = true;
  ringMat.alpha = 0.45;
  ringMat.disableDepthWrite = true;
  ringMat.backFaceCulling = false;
  ringMat.fogEnabled = false;
  const rvd = planeVD(1.75, 1.75, true);
  rotateXVD(rvd, -Math.PI / 2);
  const lightRing = vdToMesh('fotoLightRing', rvd, ringMat, scene);
  lightRing.renderingGroupId = 1;
  lightRing.setEnabled(false);

  return {
    player,
    primRoot,
    fotoMat,
    body,
    head,
    legs,
    tail,
    halo,
    pLight,
    lightRing,
    ringMat,
  };
}
