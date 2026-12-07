// Art hook points (v7.2): data-driven 3D model skinning for movers, walls, zones, and sky dressing.
// Models are visual skins only; colliders, occluders, and shade rules never change.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Vector3 } from '@babylonjs/core/Maths/math';

import type { EngineKit } from '../types/index.js';
import { cloneVD, scaleVD, translateVD } from './geometry.js';

export interface ArtModelSpec {
  node: string;
  fit?: 'box' | 'height' | 'none';
  yaw?: number;
  scale?: number;
  cast?: boolean;
  section?: number;
}

export function moverModelSpec(def: any, spec: any): ArtModelSpec | null {
  const tg = spec.target || {};
  if (tg.model) return typeof tg.model === 'string' ? { node: tg.model } : tg.model;
  const models = def && def.art && def.art.models;
  if (!models) return null;
  const m = models[spec.id] ?? models[tg.kind || 'mesh'];
  if (!m) return null;
  return typeof m === 'string' ? { node: m } : m;
}

function hierarchyBounds(node: TransformNode): { min: Vector3; max: Vector3 } {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const meshes = node.getChildMeshes(false);
  if (node instanceof Mesh && node.getTotalVertices() > 0) meshes.push(node);
  for (const m of meshes) {
    m.computeWorldMatrix(true);
    m.refreshBoundingInfo({});
    const bb = m.getBoundingInfo().boundingBox;
    min.minimizeInPlace(bb.minimumWorld);
    max.maximizeInPlace(bb.maximumWorld);
  }
  if (!isFinite(min.x)) {
    min.set(0, 0, 0);
    max.set(0, 0, 0);
  }
  return { min, max };
}

function vdBounds(vd: VertexData): { min: Vector3; max: Vector3 } {
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  const pos = vd.positions;
  if (pos) {
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      const y = pos[i + 1];
      const z = pos[i + 2];
      if (x < min.x) min.x = x;
      if (y < min.y) min.y = y;
      if (z < min.z) min.z = z;
      if (x > max.x) max.x = x;
      if (y > max.y) max.y = y;
      if (z > max.z) max.z = z;
    }
  }
  if (!isFinite(min.x)) {
    min.set(0, 0, 0);
    max.set(0, 0, 0);
  }
  return { min, max };
}

export function artModel(
  K: EngineKit,
  ms: ArtModelSpec | null | undefined,
  size: [number, number, number] | null,
  o: { base?: 'center' | 'bottom'; cast?: boolean } = {}
): TransformNode | null {
  if (!ms || !ms.node || !K.lib || !K.lib.has(ms.node)) return null;
  const src: TransformNode = K.lib.clone(ms.node);
  if (!src) return null;
  if (ms.yaw) src.rotation.y = ms.yaw;

  const inner = new TransformNode('ArtInner_' + ms.node, K.scene);
  src.parent = inner;

  const b1 = hierarchyBounds(inner);
  const dim = b1.max.subtract(b1.min);
  const fit = ms.fit || 'box';
  if (size && fit !== 'none' && dim.x > 1e-4 && dim.y > 1e-4 && dim.z > 1e-4) {
    if (fit === 'height') {
      const s = size[1] / dim.y;
      inner.scaling.set(s, s, s);
    } else {
      inner.scaling.set(size[0] / dim.x, size[1] / dim.y, size[2] / dim.z);
    }
  } else if (ms.scale) {
    inner.scaling.set(ms.scale, ms.scale, ms.scale);
  }

  const b2 = hierarchyBounds(inner);
  const c = b2.min.add(b2.max).scale(0.5);
  inner.position.x -= c.x;
  inner.position.z -= c.z;
  inner.position.y -= o.base === 'center' ? c.y : b2.min.y;

  const g = new TransformNode('Art_' + ms.node, K.scene);
  inner.parent = g;
  const doCast = !!(ms.cast ?? o.cast);
  for (const m of g.getChildMeshes(false)) {
    m.receiveShadows = true;
    if (doCast && K.addShadowCaster) K.addShadowCaster(m, false);
  }
  return g;
}

export function artSwapName(K: EngineKit, art: any, node: string): string {
  const to = art && art.swap && art.swap[node];
  return to && K.lib && K.lib.has(to) ? to : node;
}

export function artBatchPart(K: EngineKit, node: string, lodTiers: string[] = ['low']) {
  if (!node || !K.lib || !K.lib.has(node) || !K.lib._parts) return null;
  let useNode = node;
  if (lodTiers.includes(K.rawQuality || K.quality) && K.lib.has(node + '_LOD1')) {
    useNode = node + '_LOD1';
  }
  const parts = K.lib._parts(useNode);
  if (parts.length !== 1) return null;
  const geo = cloneVD(parts[0].geo);
  const box = vdBounds(geo);
  return { geo, mat: parts[0].mat, box };
}

export function artFitGeo(
  _K: EngineKit,
  part: { geo: VertexData; box: { min: Vector3; max: Vector3 } },
  size: [number, number, number],
  base?: 'center' | 'bottom'
): VertexData {
  const b = part.box;
  const d = b.max.subtract(b.min);
  const c = b.min.add(b.max).scale(0.5);
  const g = cloneVD(part.geo);
  translateVD(g, -c.x, base === 'center' ? -c.y : -b.min.y, -c.z);
  scaleVD(g, size[0] / Math.max(d.x, 1e-4), size[1] / Math.max(d.y, 1e-4), size[2] / Math.max(d.z, 1e-4));
  return g;
}

export function tileArtAlong(
  K: EngineKit,
  ms: ArtModelSpec | string | null | undefined,
  len: number,
  size: [number, number, number | null] | null,
  place: (mdl: TransformNode, k: number, n: number) => void
): TransformNode[] {
  if (!ms) return [];
  const spec: ArtModelSpec = typeof ms === 'string' ? { node: ms } : ms;
  const n = spec.section ? Math.max(1, Math.round(len / spec.section)) : 1;
  const pieces: TransformNode[] = [];
  for (let k = 0; k < n; k++) {
    const slot: [number, number, number] | null =
      size && size.length ? [size[0], size[1], size[2] != null ? size[2] : len / n] : null;
    const mdl = artModel(K, spec, slot);
    if (!mdl) return [];
    place(mdl, k, n);
    pieces.push(mdl);
  }
  return pieces;
}
