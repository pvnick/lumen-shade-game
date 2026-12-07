// Pure Babylon.js VertexData builders, transforms, merging, procedural trees/canopies,
// and ThinInstance batching helpers (always 4-component RGBA vertex colors for Babylon).
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinderVertexData } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreatePlaneVertexData } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateSphereVertexData } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateIcoSphereVertexData } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { CreatePolyhedronVertexData } from '@babylonjs/core/Meshes/Builders/polyhedronBuilder';
import { CreateDiscVertexData } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateTorusVertexData } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreateCapsuleVertexData } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { Vector3, Color3, Matrix, Quaternion } from '@babylonjs/core/Maths/math';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

import { hexToColor3 } from '../core/math.js';

export function cloneVD(src: VertexData): VertexData {
  const out = new VertexData();
  if (src.positions) out.positions = new Float32Array(src.positions);
  if (src.normals) out.normals = new Float32Array(src.normals);
  if (src.uvs) out.uvs = new Float32Array(src.uvs);
  if (src.colors) out.colors = new Float32Array(src.colors);
  if (src.indices) out.indices = new Uint32Array(src.indices);
  return out;
}

export function translateVD(vd: VertexData, dx: number, dy: number, dz: number): VertexData {
  const pos = vd.positions;
  if (!pos) return vd;
  const arr = pos instanceof Float32Array ? pos : new Float32Array(pos);
  for (let i = 0; i < arr.length; i += 3) {
    arr[i] += dx;
    arr[i + 1] += dy;
    arr[i + 2] += dz;
  }
  vd.positions = arr;
  return vd;
}

export function scaleVD(vd: VertexData, sx: number, sy: number, sz: number): VertexData {
  const m = Matrix.Scaling(sx, sy, sz);
  vd.transform(m);
  return vd;
}

export function rotateXVD(vd: VertexData, a: number): VertexData {
  vd.transform(Matrix.RotationX(a));
  return vd;
}

export function rotateYVD(vd: VertexData, a: number): VertexData {
  vd.transform(Matrix.RotationY(a));
  return vd;
}

export function rotateZVD(vd: VertexData, a: number): VertexData {
  vd.transform(Matrix.RotationZ(a));
  return vd;
}

export function computeNormalsVD(vd: VertexData, ccw = false): VertexData {
  if (!vd.positions || !vd.indices) return vd;
  const normals = new Float32Array(vd.positions.length);
  // Babylon RH FRONTSIDE (ClockWiseSideOrientation) uses CW indices -> useRightHandedSystem:false gives outward normals;
  // hand-built CCW meshes pass ccw = true -> useRightHandedSystem:true gives outward normals.
  VertexData.ComputeNormals(vd.positions, vd.indices, normals, { useRightHandedSystem: ccw });
  vd.normals = normals;
  return vd;
}

/** Populate 4-component RGBA vertex colors on a VertexData. */
export function withColor(
  vd: VertexData,
  fn: (p: Vector3, n: Vector3, col: Color3, i: number) => void
): VertexData {
  const pos = vd.positions!;
  const nor = vd.normals;
  const count = pos.length / 3;
  const c = new Float32Array(count * 4);
  const p = new Vector3();
  const q = new Vector3(0, 1, 0);
  const col = new Color3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    if (nor) q.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]);
    col.set(1, 1, 1);
    fn(p, q, col, i);
    c[i * 4] = col.r;
    c[i * 4 + 1] = col.g;
    c[i * 4 + 2] = col.b;
    c[i * 4 + 3] = 1;
  }
  vd.colors = c;
  return vd;
}

export function fillColorVD(vd: VertexData, color: number | Color3): VertexData {
  const col = color instanceof Color3 ? color : hexToColor3(color);
  const count = (vd.positions?.length || 0) / 3;
  const c = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    c[i * 4] = col.r;
    c[i * 4 + 1] = col.g;
    c[i * 4 + 2] = col.b;
    c[i * 4 + 3] = 1;
  }
  vd.colors = c;
  return vd;
}

/** Merge multiple VertexData instances cleanly into a single indexed VertexData (4-float colors). */
export function mergeGeos(list: VertexData[]): VertexData {
  let nv = 0;
  let ni = 0;
  let hasColors = false;
  for (const g of list) {
    if (!g || !g.positions) continue;
    const n = g.positions.length / 3;
    nv += n;
    ni += g.indices ? g.indices.length : n;
    if (g.colors) hasColors = true;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const col = hasColors ? new Float32Array(nv * 4) : null;
  const idx = new Uint32Array(ni);
  let vo = 0;
  let io = 0;
  for (const g of list) {
    if (!g || !g.positions) continue;
    const n = g.positions.length / 3;
    pos.set(g.positions as Float32Array, vo * 3);
    if (g.normals) {
      nor.set(g.normals as Float32Array, vo * 3);
    } else {
      for (let i = 0; i < n; i++) nor[(vo + i) * 3 + 1] = 1;
    }
    if (g.uvs) uv.set(g.uvs as Float32Array, vo * 2);
    if (col) {
      if (g.colors) {
        if (g.colors.length === n * 4) {
          col.set(g.colors as Float32Array, vo * 4);
        } else if (g.colors.length === n * 3) {
          for (let i = 0; i < n; i++) {
            col[(vo + i) * 4] = g.colors[i * 3];
            col[(vo + i) * 4 + 1] = g.colors[i * 3 + 1];
            col[(vo + i) * 4 + 2] = g.colors[i * 3 + 2];
            col[(vo + i) * 4 + 3] = 1;
          }
        }
      } else {
        col.fill(1, vo * 4, (vo + n) * 4);
      }
    }
    if (g.indices) {
      const a = g.indices;
      for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo;
      io += a.length;
    } else {
      for (let i = 0; i < n; i++) idx[io + i] = vo + i;
      io += n;
    }
    vo += n;
  }
  const out = new VertexData();
  out.positions = pos;
  out.normals = nor;
  out.uvs = uv;
  if (col) out.colors = col;
  out.indices = idx;
  return out;
}

/** Box VertexData with world-scaled UVs (1/s repeat per metre), matching Three.js boxGeo(w,h,d,s). */
export function boxGeo(w: number, h: number, d: number, s = 2.5): VertexData {
  const vd = CreateBoxVertexData({ width: w, height: h, depth: d, sideOrientation: Mesh.FRONTSIDE });
  // Scale UVs per face using face normal direction
  const pos = vd.positions!;
  const nor = vd.normals!;
  const uv = new Float32Array(vd.uvs!);
  for (let i = 0; i < pos.length / 3; i++) {
    const nx = Math.abs(nor[i * 3]);
    const ny = Math.abs(nor[i * 3 + 1]);
    if (nx > 0.5) {
      uv[i * 2] *= d / s;
      uv[i * 2 + 1] *= h / s;
    } else if (ny > 0.5) {
      uv[i * 2] *= w / s;
      uv[i * 2 + 1] *= d / s;
    } else {
      uv[i * 2] *= w / s;
      uv[i * 2 + 1] *= h / s;
    }
  }
  vd.uvs = uv;
  return vd;
}

export function unitBoxVD(): VertexData {
  return CreateBoxVertexData({ width: 1, height: 1, depth: 1, sideOrientation: Mesh.FRONTSIDE });
}

export function cylVD(
  rTop: number,
  rBot: number,
  height: number,
  tess = 10,
  openEnded = false
): VertexData {
  const vd = CreateCylinderVertexData({
    diameterTop: rTop * 2,
    diameterBottom: rBot * 2,
    height,
    tessellation: tess,
    hasRings: false,
    enclose: false,
    sideOrientation: openEnded ? Mesh.DOUBLESIDE : Mesh.FRONTSIDE,
  });
  return vd;
}

export function coneVD(radius: number, height: number, tess = 10): VertexData {
  return CreateCylinderVertexData({
    diameterTop: 0,
    diameterBottom: radius * 2,
    height,
    tessellation: tess,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function planeVD(w: number, h: number, doubleSide = false): VertexData {
  return CreatePlaneVertexData({
    width: w,
    height: h,
    sideOrientation: doubleSide ? Mesh.DOUBLESIDE : Mesh.FRONTSIDE,
  });
}

export function sphereVD(radius: number, segs = 14): VertexData {
  return CreateSphereVertexData({
    diameter: radius * 2,
    segments: segs,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function icoVD(radius: number, subdivisions = 1): VertexData {
  return CreateIcoSphereVertexData({
    radius,
    subdivisions: Math.max(1, subdivisions + 1),
    flat: false,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function octaVD(radius: number): VertexData {
  return CreatePolyhedronVertexData({
    type: 1, // Octahedron
    size: radius,
    flat: true,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function dodecaVD(radius: number): VertexData {
  return CreatePolyhedronVertexData({
    type: 2, // Dodecahedron
    size: radius,
    flat: true,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function discVD(radius: number, tess = 24): VertexData {
  return CreateDiscVertexData({
    radius,
    tessellation: tess,
    sideOrientation: Mesh.DOUBLESIDE,
  });
}

export function ringVD(innerR: number, outerR: number, tess = 32): VertexData {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= tess; i++) {
    const a = (i / tess) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    pos.push(ca * innerR, sa * innerR, 0, ca * outerR, sa * outerR, 0);
    nor.push(0, 0, 1, 0, 0, 1);
    uv.push(i / tess, 0, i / tess, 1);
  }
  for (let i = 0; i < tess; i++) {
    const a = i * 2;
    idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
  }
  const vd = new VertexData();
  vd.positions = new Float32Array(pos);
  vd.normals = new Float32Array(nor);
  vd.uvs = new Float32Array(uv);
  vd.indices = new Uint32Array(idx);
  return vd;
}

export function torusVD(radius: number, tube: number, radialSegs = 12, tubularSegs = 24): VertexData {
  return CreateTorusVertexData({
    diameter: radius * 2,
    thickness: tube * 2,
    tessellation: tubularSegs,
    sideOrientation: Mesh.FRONTSIDE,
  });
}

export function capsuleVD(radius: number, length: number): VertexData {
  return CreateCapsuleVertexData({
    radius,
    height: length + radius * 2,
    tessellation: 8,
    subdivisions: 4,
  });
}

/** Create a Babylon Mesh from a VertexData with optional material and flat shading. */
export function vdToMesh(name: string, vd: VertexData, mat: Material | null, scene: Scene): Mesh {
  const m = new Mesh(name, scene);
  vd.applyToMesh(m, false);
  if (mat) {
    m.material = mat;
    if (mat.sideOrientation === 1 /* Material.CounterClockWiseSideOrientation */) {
      m.sideOrientation = 1;
      m.overrideMaterialSideOrientation = 1;
    }
    if ((mat as any)._flatShading) m.convertToFlatShadedMesh();
  }
  m.isPickable = false;
  return m;
}

/** Create a billboarded glow plane (Babylon equivalent of additive THREE.Sprite). */
export function createBillboardGlow(
  name: string,
  tex: BaseTexture,
  color: number | Color3,
  opacity: number,
  size: number,
  scene: Scene,
  parent?: TransformNode,
  additive = true
): { mesh: Mesh; mat: StandardMaterial } {
  const mat = new StandardMaterial(name + '_m', scene);
  mat.disableLighting = true;
  mat.emissiveColor = color instanceof Color3 ? color.clone() : hexToColor3(color);
  mat.emissiveTexture = tex;
  mat.opacityTexture = tex;
  tex.hasAlpha = true;
  mat.alpha = opacity;
  mat.disableDepthWrite = true;
  mat.backFaceCulling = false;
  if (additive) mat.alphaMode = Constants.ALPHA_ADD;
  const mesh = vdToMesh(name, planeVD(1, 1, true), mat, scene);
  mesh.scaling.set(size, size, size);
  mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  mesh.renderingGroupId = 1;
  mesh.applyFog = false;
  if (parent) mesh.parent = parent;
  return { mesh, mat };
}

/** Build a ThinInstance matrix buffer + optional color buffer for batched props. */
export function applyThinInstances(
  mesh: Mesh,
  items: { x: number; y: number; z: number; sx: number; sy: number; sz: number; yaw?: number; color?: number | Color3 }[],
  maxCount?: number
): void {
  const n = maxCount != null ? Math.min(items.length, maxCount) : items.length;
  if (n === 0) {
    mesh.thinInstanceCount = 0;
    mesh.setEnabled(false);
    return;
  }
  mesh.setEnabled(true);
  const mats = new Float32Array(n * 16);
  let anyColor = false;
  for (let i = 0; i < n; i++) if (items[i].color != null) { anyColor = true; break; }
  const cols = anyColor ? new Float32Array(n * 4) : null;
  const s = new Vector3();
  const q = new Quaternion();
  const p = new Vector3();
  const m = new Matrix();
  for (let i = 0; i < n; i++) {
    const it = items[i];
    s.set(it.sx, it.sy, it.sz);
    Quaternion.RotationYawPitchRollToRef(it.yaw || 0, 0, 0, q);
    p.set(it.x, it.y, it.z);
    Matrix.ComposeToRef(s, q, p, m);
    m.copyToArray(mats, i * 16);
    if (cols) {
      const c = it.color != null ? (it.color instanceof Color3 ? it.color : hexToColor3(it.color)) : Color3.White();
      cols[i * 4] = c.r;
      cols[i * 4 + 1] = c.g;
      cols[i * 4 + 2] = c.b;
      cols[i * 4 + 3] = 1;
    }
  }
  mesh.thinInstanceSetBuffer('matrix', mats, 16, true);
  if (cols) mesh.thinInstanceSetBuffer('color', cols, 4, true);
  mesh.thinInstanceRefreshBoundingInfo(true);
}
