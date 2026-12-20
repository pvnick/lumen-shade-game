// Typed LevelBuilderKit (K): cleanly bridges the Babylon.js engine with worlds & Level 1.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3, Color3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';

import { clamp, lerp, smooth, rand, rr, V3, C, C4, hexToColor3 } from '../core/math.js';
import {
  boxGeo,
  unitBoxVD,
  cylVD,
  octaVD,
  icoVD,
  sphereVD,
  ringVD,
  mergeGeos,
  withColor,
  translateVD,
  rotateXVD,
  vdToMesh,
  createBillboardGlow,
  applyThinInstances,
} from './geometry.js';
import type {
  BoxCollider,
  CylCollider,
  EngineKit,
  LampEntry,
  Occluder,
  RampCollider,
  RectXZ,
  SphereOccluder,
  WorldInstance,
} from '../types/index.js';
import { MOBILE_PRESET } from '../ui/touch.js';

export const PLAT = 7.4;

export interface KitBuilderDeps {
  babylon: any;
  texKit: any;
  matKit: any;
  lighting: any;
  physics: any;
  embers: any;
  smoke: any;
  prompts: any;
  sfx: any;
  createTerrain: any;
  mazeWalls: any;
  evalMotion: any;
  getWorld: () => WorldInstance;
  getStateRefs: () => {
    root: TransformNode;
    boxes: BoxCollider[];
    cyls: CylCollider[];
    ramps: RampCollider[];
    occ: Occluder[];
    lamps: LampEntry[];
    activeTerrain: any;
    animT: number;
    DAY: number;
    quality: 'high' | 'mobile' | 'low';
    lib: any;
    fxKit: any;
    evilTint: any;
    ctl: any;
  };
  flashHint: (text: string, sec?: number) => void;
  showToast?: (text: string, sec?: number) => void;
  finishLevel?: () => void;
  nudge: (pos: Vector3, dur?: number, slow?: number) => void;
}

export function createEngineKit(deps: KitBuilderDeps) {
  const { babylon, texKit, matKit, lighting, physics } = deps;
  const scene: Scene = babylon.scene;
  const { mat, M } = matKit;
  const { tex, glowTex, canvasTex, noiseFill, dreamTex, dreamNormal } = texKit;

  const BOXG = unitBoxVD();
  const CYLG = cylVD(0.5, 0.5, 1, 10);

  // Batch registries for instanced props
  const batches: Record<string, { geo: VertexData; m: Material; cast: boolean; list: any[] }> = {};
  const instMeshes: Record<string, Mesh[]> = {};
  const artBatches: Record<string, { list: any[]; lod1?: string; lodDist?: number; cast?: boolean }> = {};
  const lodGroups: TransformNode[] = [];
  const lampWardQueue: { x: number; y: number; z: number; r: number }[] = [];

  function inst(
    name: string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    yaw = 0,
    color?: number | Color3
  ): void {
    const b = batches[name];
    if (b) b.list.push({ x, y, z, sx, sy, sz, yaw, color });
  }

  function mesh(
    geo: VertexData | Mesh,
    m: Material,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    yaw = 0,
    cast = true
  ): Mesh {
    const refs = deps.getStateRefs();
    const o = geo instanceof Mesh ? geo.clone('m') : vdToMesh('m', geo, m, scene);
    if (m && o.material !== m) o.material = m;
    o.position.set(x, y, z);
    o.scaling.set(sx, sy, sz);
    o.rotation.y = yaw;
    o.receiveShadows = true;
    o.parent = refs.root;
    if (cast) babylon.addShadowCaster(o, false);
    return o;
  }

  function colBox(
    x: number,
    y0: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    o: any = {}
  ): BoxCollider {
    const refs = deps.getStateRefs();
    const b: BoxCollider = {
      x,
      z,
      y0,
      y1: y0 + h,
      hw: w / 2,
      hd: d / 2,
      c: Math.cos(yaw),
      s: Math.sin(yaw),
      thin: !!o.thin,
      lip: !!o.lip,
      noCam: !!o.noCam,
      surface: o.surface || null,
      water: !!o.water,
      gap: !!o.gap,
      id: o.id || null,
    };
    if (o.collide !== false) refs.boxes.push(b);
    if (o.occlude !== false) refs.occ.push({ type: 'box', ...b, t: o.t ?? 0 });
    return b;
  }

  function box(
    x: number,
    y0: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: Material,
    yaw = 0,
    o: any = {}
  ): BoxCollider {
    const b = colBox(x, y0, z, w, h, d, yaw, o);
    if (o.mesh !== false) {
      mesh(
        o.tex ? boxGeo(w, h, d) : BOXG,
        m,
        x,
        y0 + h / 2,
        z,
        o.tex ? 1 : w,
        o.tex ? 1 : h,
        o.tex ? 1 : d,
        yaw,
        o.cast !== false
      );
    }
    return b;
  }

  function colCyl(x: number, z: number, r: number, y0: number, y1: number, o: any = {}): CylCollider {
    const refs = deps.getStateRefs();
    const c: CylCollider = {
      x,
      z,
      r,
      y0,
      y1,
      climb: !!o.climb,
      climbTop: o.climbTop ?? y1,
      surface: o.surface || null,
      noCam: !!o.noCam,
    };
    refs.cyls.push(c);
    return c;
  }

  function occSph(x: number, y: number, z: number, r: number, sy: number, t: number): SphereOccluder {
    const refs = deps.getStateRefs();
    const o: SphereOccluder = { type: 'sph', x, y, z, r, sy, t };
    refs.occ.push(o);
    return o;
  }

  function artInst(name: string, t: any, o: any = {}): boolean {
    const refs = deps.getStateRefs();
    const b = artBatches[name] || (artBatches[name] = { list: [], lod1: o.lod1, lodDist: o.lodDist, cast: o.cast });
    if (o.lod1) b.lod1 = o.lod1;
    if (o.lodDist != null) b.lodDist = o.lodDist;
    if (o.cast != null) b.cast = o.cast;
    const item = t && t.y == null ? { ...t, y: refs.activeTerrain ? refs.activeTerrain.groundAt(t.x, t.z) : 0 } : t;
    b.list.push(item);
    return true;
  }

  function placeClone(name: string, x: number, y: number | null | undefined, z: number, o: any = {}): TransformNode | null {
    const refs = deps.getStateRefs();
    if (!refs.lib || !refs.lib.has(name)) return null;
    const g: TransformNode | null = refs.lib.clone(name);
    if (!g) return null;
    const py = y == null ? (refs.activeTerrain ? refs.activeTerrain.groundAt(x, z) : 0) : y;
    g.position.set(x, py, z);
    if (o.yaw) g.rotation.y = o.yaw;
    if (o.sx != null) g.scaling.set(o.sx, o.sy ?? o.sx, o.sz ?? o.sx);
    else if (o.s != null) g.scaling.set(o.s, o.s, o.s);
    g.parent = refs.root;
    if (o.cast) {
      for (const m of g.getChildMeshes(false)) {
        m.receiveShadows = true;
        babylon.addShadowCaster(m, false);
      }
    }
    return g;
  }

  // Shrine glowing orbs merged geometry
  const shrineOrbsGeo = mergeGeos(
    Array.from({ length: 5 }, (_, i) => {
      const a = i * 1.3;
      const sc = 0.6 + i * 0.12;
      const g = sphereVD(0.22 * sc, 6);
      translateVD(g, Math.cos(a) * 1.2, 0.1, Math.sin(a) * 1.2);
      return g;
    })
  );

  let lampPostPatched = false;

  function lamp(x: number, y: number | null | undefined, z: number, kind = 'post', name = 'Lamp'): LampEntry {
    const refs = deps.getStateRefs();
    const py = y == null ? (refs.activeTerrain ? refs.activeTerrain.groundAt(x, z) : 0) : y;
    const g = new TransformNode(kind === 'post' ? 'Lamp_Post' : 'Lamp_Shrine', scene);
    g.position.set(x, py, z);
    g.parent = refs.root;
    (g as any).metadata = { noCam: true };

    if (kind === 'post') {
      if (refs.lib?.has('Lamp_Post')) {
        if (!lampPostPatched) {
          lampPostPatched = true;
          const tpl: TransformNode | undefined = refs.lib.nodes.get('Lamp_Post');
          if (tpl) {
            for (const ch of tpl.getChildMeshes(false)) {
              if (ch.name === 'Lamp_Post_Glow' || ch.parent?.name === 'Lamp_Post_Glow') {
                ch.material = mat.lampGlow;
              }
            }
          }
          if (refs.lib._partCache) refs.lib._partCache.delete('Lamp_Post');
        }
        artInst('Lamp_Post', { x, y: py, z, yaw: 0, s: 1 }, { cast: true });
      } else {
        const p = vdToMesh('lpPost', CYLG, mat.darkwood, scene);
        p.scaling.set(0.12, 2.6, 0.12);
        p.position.y = 1.3;
        p.parent = g;
        babylon.addShadowCaster(p, false);
        const arm = vdToMesh('lpArm', BOXG, mat.darkwood, scene);
        arm.scaling.set(0.8, 0.1, 0.1);
        arm.position.set(0.35, 2.55, 0);
        arm.parent = g;
        babylon.addShadowCaster(arm, false);
        const lan = vdToMesh('lpLan', octaVD(0.28), mat.lampGlow, scene);
        lan.position.set(0.7, 2.25, 0);
        lan.parent = g;
      }
      colCyl(x, z, 0.18, py, py + 2.6, { noCam: true, surface: 'wood' });
    } else {
      if (refs.lib?.has('Lamp_Shrine')) {
        const mdl: TransformNode | null = refs.lib.clone('Lamp_Shrine');
        if (mdl) {
          mdl.parent = g;
          for (const d of mdl.getDescendants(false)) {
            if (d.name === 'Lamp_Shrine_Crystal') d.name = 'spin';
          }
          for (const m of mdl.getChildMeshes(false)) {
            m.receiveShadows = true;
            if (m.name !== 'spin' && m.parent?.name !== 'spin') {
              babylon.addShadowCaster(m, false);
            }
          }
        }
      } else {
        const b = vdToMesh('shrineBase', cylVD(0.7, 0.9, 0.5, 8), mat.stone, scene);
        b.position.y = 0.25;
        b.receiveShadows = true;
        b.parent = g;
        babylon.addShadowCaster(b, false);
        const cr = vdToMesh('spin', octaVD(0.38), mat.lampGlow, scene);
        cr.position.y = 1.4;
        cr.parent = g;
      }
      const orbs = vdToMesh('shrineOrbs', shrineOrbsGeo, mat.lampGlow, scene);
      orbs.parent = g;
      colCyl(x, z, 0.85, py, py + 0.5, { noCam: true, surface: 'stone' });
    }

    const L = new PointLight('lampLight_' + name, new Vector3(kind === 'post' ? 0.7 : 0, kind === 'post' ? 2.2 : 1.4, 0), scene);
    L.diffuse = hexToColor3(0xffb060);
    L.specular = hexToColor3(0xffb060);
    L.intensity = 18;
    L.range = 14;
    L.parent = g;

    const sp = createBillboardGlow('lampGlowSp', glowTex, 0xffb060, 0.6, 3.5, scene, g, true);
    sp.mesh.position.copyFrom(L.position);

    if (refs.fxKit) {
      lampWardQueue.push({ x, y: py, z, r: 4.5 });
    } else {
      const rMat = new StandardMaterial('lampRingMat', scene);
      rMat.disableLighting = true;
      rMat.emissiveColor = hexToColor3(0xffc070);
      rMat.alpha = 0.35;
      rMat.disableDepthWrite = true;
      rMat.backFaceCulling = false;
      const rvd = ringVD(4.2, 4.5, 48);
      rotateXVD(rvd, -Math.PI / 2);
      const ring = vdToMesh('lampRing', rvd, rMat, scene);
      ring.position.y = 0.05;
      ring.parent = g;
    }

    const entry: LampEntry = { pos: new Vector3(x, py, z), r: 4.5, group: g, light: L, name, sprite: sp };
    refs.lamps.push(entry);
    return entry;
  }

  function flushBatches(): void {
    const refs = deps.getStateRefs();
    const chunkSz = refs.quality === 'high' ? 50 : 120;
    for (const k in batches) {
      const b = batches[k];
      if (!b.list.length) continue;
      const chunks: Record<string, any[]> = {};
      for (const p of b.list) {
        const key = Math.floor(p.x / chunkSz) + ',' + Math.floor(p.z / chunkSz);
        (chunks[key] = chunks[key] || []).push(p);
      }
      instMeshes[k] = instMeshes[k] || [];
      for (const key in chunks) {
        const list = chunks[key];
        const im = vdToMesh(`batch_${k}_${key}`, b.geo, b.m, scene);
        im.receiveShadows = true;
        im.parent = refs.root;
        (im as any).metadata = { full: list.length };
        const maxCnt =
          k === 'grass' && refs.quality !== 'high' ? Math.ceil(list.length * MOBILE_PRESET.grassFraction) : list.length;
        applyThinInstances(im, list, maxCnt);
        if (b.cast) babylon.addShadowCaster(im, false);
        instMeshes[k].push(im);
      }
      b.list = [];
    }

    if (lampWardQueue.length) {
      if (refs.fxKit && refs.fxKit.lampWards) {
        const lwObj = refs.fxKit.lampWards(lampWardQueue).object;
        if (lwObj) lwObj.parent = refs.root;
      } else if (refs.fxKit && refs.fxKit.lampWard) {
        for (const lw of lampWardQueue) {
          const m = refs.fxKit.lampWard(lw.r).object;
          if (m) {
            m.position.set(lw.x, lw.y + 0.06, lw.z);
            m.parent = refs.root;
          }
        }
      }
      lampWardQueue.length = 0;
    }

    if (refs.lib) {
      for (const name of Object.keys(artBatches)) {
        const b = artBatches[name];
        if (!b.list.length || !refs.lib.has(name)) {
          b.list = [];
          continue;
        }
        const g: TransformNode = refs.lib.instanced(name, b.list, {
          lod1: b.lod1,
          lodDist: b.lodDist,
          cast: b.cast ?? true,
        });
        g.parent = refs.root;
        if ((g as any).metadata?.updateLOD) lodGroups.push(g);
        b.list = [];
      }
    } else {
      for (const k of Object.keys(artBatches)) artBatches[k].list = [];
    }
  }

  function updateGrassQuality(q: 'high' | 'mobile' | 'low'): void {
    for (const im of instMeshes.grass || []) {
      const full = (im as any).metadata?.full ?? 0;
      if (full > 0) {
        im.thinInstanceCount = q === 'high' ? full : Math.ceil(full * MOBILE_PRESET.grassFraction);
      }
    }
  }

  const K: EngineKit = {
    scene,
    engine: babylon.engine,
    get shadowGen() { return babylon.shadowGen; },
    sunLight: babylon.sunLight,
    hemiLight: babylon.hemiLight,
    V3,
    C,
    C4,
    rand,
    rr,
    clamp,
    lerp,
    smooth,
    mesh,
    colBox,
    box,
    colCyl,
    occSph,
    lamp,
    inst,
    artInst,
    placeClone,
    BOXG,
    CYLG,
    PLAT,
    boxGeo,
    mergeGeos,
    withColor: (g: any, fn: any) => withColor(g, fn),
    canvasTex,
    noiseFill,
    dreamTex,
    dreamNormal,
    M,
    mat,
    tex,
    glowTex,
    embers: deps.embers,
    smoke: deps.smoke,
    get root() { return deps.getStateRefs().root; },
    get boxes() { return deps.getStateRefs().boxes; },
    get occ() { return deps.getStateRefs().occ; },
    get cyls() { return deps.getStateRefs().cyls; },
    get ramps() { return deps.getStateRefs().ramps; },
    get lamps() { return deps.getStateRefs().lamps; },
    get terrain() { return deps.getStateRefs().activeTerrain; },
    get P() { return physics.P; },
    get animT() { return deps.getStateRefs().animT; },
    get DAY() { return deps.getStateRefs().DAY; },
    get camera() { return babylon.camera; },
    get quality() { return deps.getStateRefs().quality === 'high' ? 'high' : 'low'; },
    get rawQuality() { return deps.getStateRefs().quality; },
    get lib() { return deps.getStateRefs().lib; },
    get fxKit() { return deps.getStateRefs().fxKit; },
    get evilTint() { return deps.getStateRefs().evilTint; },
    sunDir: lighting.sunDir,
    setSunAt: () => {}, // wired in main.ts
    sunExposure: lighting.sunExposure,
    transmit: lighting.transmit,
    rayBox: lighting.rayBox,
    raySph: lighting.raySph,
    nearLamp: lighting.nearLamp,
    groundAt: (x: number, z: number) => {
      const ter = deps.getStateRefs().activeTerrain;
      return ter ? ter.groundAt(x, z) : physics.findGround(x, z, 1e6);
    },
    normalAt: (x: number, z: number) => {
      const ter = deps.getStateRefs().activeTerrain;
      return ter ? ter.normalAt(x, z) : { x: 0, y: 1, z: 0 };
    },
    findGround: physics.findGround,
    createTerrain: deps.createTerrain,
    mechanics: { mazeWalls: deps.mazeWalls, evalMotion: deps.evalMotion },
    prompts: deps.prompts,
    flashHint: deps.flashHint,
    showToast: deps.showToast,
    finishLevel: deps.finishLevel,
    sfx: deps.sfx,
    nudge: deps.nudge,
    get ctl() { return deps.getStateRefs().ctl; },
    addShadowCaster: (m: AbstractMesh, inc?: boolean) => babylon.addShadowCaster(m, inc),
    removeShadowCaster: (m: AbstractMesh, inc?: boolean) => babylon.removeShadowCaster(m, inc),
  };

  return {
    K,
    flushBatches,
    updateGrassQuality,
    lodGroups,
    instMeshes,
  };
}
