// Player physics, OBB/cylinder/ramp/gap/water collision, vine climbing, and orbit camera controller.
import { activePhysics } from '../levels/physics.js';
import { TUNE } from '../core/tune.js';
import { Vector3 } from '@babylonjs/core/Maths/math';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

import { clamp, rand, rr, C } from '../core/math.js';
import { consume, held } from '../core/input.js';
import { rayBox } from './lighting.js';
import type {
  BoxCollider,
  CylCollider,
  PlayerState,
  RampCollider,
  WorldInstance,
} from '../types/index.js';

export const STEP = 0.5;

const CAM_YAW_OFFS: readonly number[] = [0, 0.38, -0.38, 0.78, -0.78, 1.18, -1.18, 1.58, -1.58, 2.05, -2.05, 2.55, -2.55, Math.PI];
const CAM_PITCH_OFFS: readonly number[] = [0, 0.24, 0.48];
const ESCORT_RESCUE_PITCH_OFFS: readonly number[] = [0, 0.3, 0.55, 0.8];
const ESCORT_CAM_MIN_DIST = 2.0;
const ESCORT_CAM_MARGIN = 0.35;
const ESCORT_WHISKER_START = 0.45;
const STATIC_GRID_CELL = 4.0;
const STATIC_MESH_EXCLUDE = /paving|decal|halo|pool|glow|particle|mote|ring|sparkle|sky|beam|creature|foto|wisp|spirit|conduit|trim|bollard|shutter|water|cloud/i;
const _escortProbe = new Vector3();

interface StaticTriGrid {
  cellSize: number; // 4.0 m
  tris: Float32Array; // stride 10: ax, ay, az, e1x, e1y, e1z, e2x, e2y, e2z, maxY
  triCount: number;
  cells: Map<number, Int32Array>; // packed (cx, cz) -> triangle indices
  seenStamp: Int32Array; // length triCount; dedupes triangles across cells
  stamp: number;
}

interface CamOccluders {
  boxes: BoxCollider[];
  cyls: CylCollider[];
  srcBoxes: BoxCollider[];
  srcBoxLen: number;
  srcCyls: CylCollider[];
  srcCylLen: number;
  srcWorld: WorldInstance | null;
  srcGroup: TransformNode | null;
  srcChildCount: number;
  srcBridgeSolid: boolean;
  triGrid: StaticTriGrid | null;
}

function packCellKey(cx: number, cz: number): number {
  return ((cx + 32768) & 0xffff) * 65536 + ((cz + 32768) & 0xffff);
}

function isBridgeDeckMesh(name: string): boolean {
  return name === 'LightSolidBridgeDeck' || name === 'LightSolidBridgeDeckTop';
}

function isBridgeDeckSolid(childMeshes: ReturnType<TransformNode['getChildMeshes']> | null): boolean {
  if (!childMeshes) return false;
  for (let i = 0; i < childMeshes.length; i++) {
    const m = childMeshes[i];
    if (isBridgeDeckMesh(m.name) && !m.isDisposed() && m.isEnabled() && (m.material?.alpha ?? 0) >= 0.5) {
      return true;
    }
  }
  return false;
}

function buildStaticTriGrid(childMeshes: ReturnType<TransformNode['getChildMeshes']>): StaticTriGrid | null {
  let maxTris = 0;
  const included: ReturnType<TransformNode['getChildMeshes']> = [];
  for (let i = 0; i < childMeshes.length; i++) {
    const m = childMeshes[i];
    if (m.isDisposed() || !m.isEnabled() || m.getTotalVertices() <= 0) continue;
    const isVillageStatic = m.name.startsWith('VillageStatic_') && !STATIC_MESH_EXCLUDE.test(m.name);
    const isSolidBridgeDeck = isBridgeDeckMesh(m.name) && (m.material?.alpha ?? 0) >= 0.5;
    if (!isVillageStatic && !isSolidBridgeDeck) continue;
    const pos = m.getVerticesData('position');
    const idx = m.getIndices();
    if (!pos || pos.length < 9 || !idx || idx.length < 3) continue;
    included.push(m);
    maxTris += Math.floor(idx.length / 3);
  }
  if (maxTris === 0) return null;

  const rawTris = new Float32Array(maxTris * 10);
  const buckets = new Map<number, number[]>();
  const invCell = 1 / STATIC_GRID_CELL;
  let triCount = 0;

  for (let i = 0; i < included.length; i++) {
    const m = included[i];
    const pos = m.getVerticesData('position')!;
    const idx = m.getIndices()!;
    m.computeWorldMatrix(true);
    const wm = m.getWorldMatrix().m;
    const m0 = wm[0], m1 = wm[1], m2 = wm[2];
    const m4 = wm[4], m5 = wm[5], m6 = wm[6];
    const m8 = wm[8], m9 = wm[9], m10 = wm[10];
    const m12 = wm[12], m13 = wm[13], m14 = wm[14];
    const posLen = pos.length;

    for (let k = 0; k + 2 < idx.length; k += 3) {
      const o0 = idx[k] * 3;
      const o1 = idx[k + 1] * 3;
      const o2 = idx[k + 2] * 3;
      if (o0 + 2 >= posLen || o1 + 2 >= posLen || o2 + 2 >= posLen) continue;

      const x0 = pos[o0], y0 = pos[o0 + 1], z0 = pos[o0 + 2];
      const ax = x0 * m0 + y0 * m4 + z0 * m8 + m12;
      const ay = x0 * m1 + y0 * m5 + z0 * m9 + m13;
      const az = x0 * m2 + y0 * m6 + z0 * m10 + m14;

      const x1 = pos[o1], y1 = pos[o1 + 1], z1 = pos[o1 + 2];
      const bx = x1 * m0 + y1 * m4 + z1 * m8 + m12;
      const by = x1 * m1 + y1 * m5 + z1 * m9 + m13;
      const bz = x1 * m2 + y1 * m6 + z1 * m10 + m14;

      const x2 = pos[o2], y2 = pos[o2 + 1], z2 = pos[o2 + 2];
      const cx = x2 * m0 + y2 * m4 + z2 * m8 + m12;
      const cy = x2 * m1 + y2 * m5 + z2 * m9 + m13;
      const cz = x2 * m2 + y2 * m6 + z2 * m10 + m14;

      const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      if (nx * nx + ny * ny + nz * nz < 1e-10) continue;

      const maxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);
      const triIdx = triCount++;
      const dst = triIdx * 10;
      rawTris[dst] = ax;
      rawTris[dst + 1] = ay;
      rawTris[dst + 2] = az;
      rawTris[dst + 3] = e1x;
      rawTris[dst + 4] = e1y;
      rawTris[dst + 5] = e1z;
      rawTris[dst + 6] = e2x;
      rawTris[dst + 7] = e2y;
      rawTris[dst + 8] = e2z;
      rawTris[dst + 9] = maxY;

      const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
      const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
      const minZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
      const maxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
      const gx0 = Math.floor(minX * invCell);
      const gx1 = Math.floor(maxX * invCell);
      const gz0 = Math.floor(minZ * invCell);
      const gz1 = Math.floor(maxZ * invCell);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = packCellKey(gx, gz);
          let list = buckets.get(key);
          if (!list) {
            list = [];
            buckets.set(key, list);
          }
          list.push(triIdx);
        }
      }
    }
  }
  if (triCount === 0) return null;

  const cells = new Map<number, Int32Array>();
  buckets.forEach((list, key) => {
    cells.set(key, Int32Array.from(list));
  });
  return {
    cellSize: STATIC_GRID_CELL,
    tris: triCount === maxTris ? rawTris : rawTris.slice(0, triCount * 10),
    triCount,
    cells,
    seenStamp: new Int32Array(triCount),
    stamp: 0,
  };
}

function castStaticTriRay(
  grid: StaticTriGrid,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minT: number,
  maxT: number,
  minY: number
): number {
  if (maxT <= minT || grid.triCount === 0) return maxT;
  let stamp = (grid.stamp + 1) | 0;
  if (stamp <= 0) {
    grid.seenStamp.fill(0);
    stamp = 1;
  }
  grid.stamp = stamp;

  const cellSize = grid.cellSize;
  const invCell = 1 / cellSize;
  const sx = ox + dx * minT;
  const sz = oz + dz * minT;
  let cx = Math.floor(sx * invCell);
  let cz = Math.floor(sz * invCell);
  const endCx = Math.floor((ox + dx * maxT) * invCell);
  const endCz = Math.floor((oz + dz * maxT) * invCell);

  let stepX = 0;
  let tMaxX = Infinity;
  let tDeltaX = Infinity;
  if (dx > 1e-8) {
    stepX = 1;
    tMaxX = minT + ((cx + 1) * cellSize - sx) / dx;
    tDeltaX = cellSize / dx;
  } else if (dx < -1e-8) {
    stepX = -1;
    tMaxX = minT + (cx * cellSize - sx) / dx;
    tDeltaX = -cellSize / dx;
  }

  let stepZ = 0;
  let tMaxZ = Infinity;
  let tDeltaZ = Infinity;
  if (dz > 1e-8) {
    stepZ = 1;
    tMaxZ = minT + ((cz + 1) * cellSize - sz) / dz;
    tDeltaZ = cellSize / dz;
  } else if (dz < -1e-8) {
    stepZ = -1;
    tMaxZ = minT + (cz * cellSize - sz) / dz;
    tDeltaZ = -cellSize / dz;
  }

  const tris = grid.tris;
  const seen = grid.seenStamp;
  const cells = grid.cells;
  let bestT = maxT;

  for (;;) {
    const cell = cells.get(packCellKey(cx, cz));
    if (cell) {
      for (let i = 0; i < cell.length; i++) {
        const ti = cell[i];
        if (seen[ti] === stamp) continue;
        seen[ti] = stamp;
        const o = ti * 10;
        if (tris[o + 9] < minY) continue;
        const e1x = tris[o + 3];
        const e1y = tris[o + 4];
        const e1z = tris[o + 5];
        const e2x = tris[o + 6];
        const e2y = tris[o + 7];
        const e2z = tris[o + 8];
        const px = dy * e2z - dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) <= 1e-7) continue;
        const invDet = 1 / det;
        const tx = ox - tris[o];
        const ty = oy - tris[o + 1];
        const tz = oz - tris[o + 2];
        const u = (tx * px + ty * py + tz * pz) * invDet;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * invDet;
        if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
        if (t >= minT && t < bestT) bestT = t;
      }
    }
    if (cx === endCx && cz === endCz) break;
    let nextT: number;
    if (tMaxX <= tMaxZ) {
      nextT = tMaxX;
      cx += stepX;
      tMaxX += tDeltaX;
    } else {
      nextT = tMaxZ;
      cz += stepZ;
      tMaxZ += tDeltaZ;
    }
    if (!(nextT <= bestT)) break;
  }
  return bestT;
}

function rayCyl(
  c: CylCollider,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number
): number {
  const px = ox - c.x;
  const pz = oz - c.z;
  const cc = px * px + pz * pz - c.r * c.r;
  const a = dx * dx + dz * dz;
  let tx0: number;
  let tx1: number;
  if (a < 1e-10) {
    if (cc > 0) return -1;
    tx0 = 0;
    tx1 = 400;
  } else {
    const b = px * dx + pz * dz;
    const disc = b * b - a * cc;
    if (disc < 0) return -1;
    const sq = Math.sqrt(disc);
    tx0 = (-b - sq) / a;
    tx1 = (-b + sq) / a;
    if (tx1 < 0) return -1;
  }
  let t0 = tx0 > 0 ? tx0 : 0;
  let t1 = tx1 < 400 ? tx1 : 400;
  if (Math.abs(dy) < 1e-8) {
    if (oy < c.y0 || oy > c.y1) return -1;
  } else {
    let ya = (c.y0 - oy) / dy;
    let yb = (c.y1 - oy) / dy;
    if (ya > yb) {
      const tmp = ya;
      ya = yb;
      yb = tmp;
    }
    if (ya > t0) t0 = ya;
    if (yb < t1) t1 = yb;
    if (t0 > t1) return -1;
  }
  return t0;
}

function pointInsideEscortSolid(
  occ: CamOccluders,
  ter: any,
  x: number,
  y: number,
  z: number,
  pad: number
): boolean {
  const boxes = occ.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (y < b.y0 - pad || y > b.y1 + pad) continue;
    const px = x - b.x;
    const pz = z - b.z;
    const lx = b.c * px - b.s * pz;
    const lz = b.s * px + b.c * pz;
    if (Math.abs(lx) <= b.hw + pad && Math.abs(lz) <= b.hd + pad) return true;
  }
  const cyls = occ.cyls;
  for (let i = 0; i < cyls.length; i++) {
    const c = cyls[i];
    if (y < c.y0 - pad || y > c.y1 + pad) continue;
    const dx = x - c.x;
    const dz = z - c.z;
    const rad = c.r + pad;
    if (dx * dx + dz * dz <= rad * rad) return true;
  }
  if (ter && y < ter.groundAt(x, z) + 0.35) return true;
  return false;
}

function castEscortRay(
  occ: CamOccluders,
  ter: any,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxD: number,
  minY: number,
  minTriT = ESCORT_WHISKER_START
): number {
  let hit = maxD;
  const boxes = occ.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.y1 < minY) continue;
    const t = rayBox(b, ox, oy, oz, dx, dy, dz);
    if (t >= 0 && t < hit) hit = t;
  }
  const cyls = occ.cyls;
  for (let i = 0; i < cyls.length; i++) {
    const c = cyls[i];
    if (c.y1 < minY) continue;
    const t = rayCyl(c, ox, oy, oz, dx, dy, dz);
    if (t >= 0 && t < hit) hit = t;
  }
  if (ter && hit > 0.8) {
    const step = Math.max(0.5, (hit - 0.8) / 20);
    let prevT = 0.8;
    let prevClr = oy + dy * prevT - (ter.groundAt(ox + dx * prevT, oz + dz * prevT) + 0.35);
    if (prevClr < 0) return prevT;
    for (let s = 1; s <= 20; s++) {
      const t = Math.min(hit, prevT + step);
      const clr = oy + dy * t - (ter.groundAt(ox + dx * t, oz + dz * t) + 0.35);
      if (clr < 0) {
        const denom = prevClr - clr;
        const frac = denom > 1e-6 ? prevClr / denom : 0;
        const th = prevT + (t - prevT) * frac;
        if (th < hit) hit = th;
        break;
      }
      if (t >= hit) break;
      prevT = t;
      prevClr = clr;
    }
  }
  if (occ.triGrid && hit > minTriT) {
    hit = castStaticTriRay(occ.triGrid, ox, oy, oz, dx, dy, dz, minTriT, hit, minY);
  }
  return hit;
}

function castEscortWhiskers(
  occ: CamOccluders,
  ter: any,
  ox: number,
  oy: number,
  oz: number,
  ndx: number,
  ndy: number,
  ndz: number,
  hit: number,
  minY: number
): number {
  if (hit <= ESCORT_WHISKER_START) return hit;
  const hLen = Math.hypot(ndx, ndz);
  const rx = hLen > 1e-6 ? -ndz / hLen : 1;
  const rz = hLen > 1e-6 ? ndx / hLen : 0;
  const w = 0.35;
  const rxw = rx * w;
  const rzw = rz * w;
  const sx = ox + ndx * ESCORT_WHISKER_START;
  const sy = oy + ndy * ESCORT_WHISKER_START;
  const sz = oz + ndz * ESCORT_WHISKER_START;
  let rem = hit - ESCORT_WHISKER_START;
  rem = castEscortRay(occ, ter, sx + rxw, sy, sz + rzw, ndx, ndy, ndz, rem, minY, 0);
  if (rem > 0) rem = castEscortRay(occ, ter, sx - rxw, sy, sz - rzw, ndx, ndy, ndz, rem, minY, 0);
  if (rem > 0) rem = castEscortRay(occ, ter, sx + rxw, sy + w, sz + rzw, ndx, ndy, ndz, rem, minY, 0);
  if (rem > 0) rem = castEscortRay(occ, ter, sx - rxw, sy + w, sz - rzw, ndx, ndy, ndz, rem, minY, 0);
  return ESCORT_WHISKER_START + rem;
}

function escortPullback(hit: number, maxD: number): number {
  if (hit >= maxD) return maxD;
  return Math.min(maxD, Math.max(Math.min(ESCORT_CAM_MIN_DIST, maxD), hit - ESCORT_CAM_MARGIN));
}

function castEscortHit(
  occ: CamOccluders,
  ter: any,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxD: number
): number {
  const dirLen = Math.hypot(dx, dy, dz);
  if (dirLen < 1e-6) return maxD;
  const ndx = dx / dirLen;
  const ndy = dy / dirLen;
  const ndz = dz / dirLen;
  const minY = oy - 0.15;
  const hit = castEscortRay(occ, ter, ox, oy, oz, ndx, ndy, ndz, maxD, minY);
  return castEscortWhiskers(occ, ter, ox, oy, oz, ndx, ndy, ndz, hit, minY);
}

function escortSightBlocked(occ: CamOccluders, ter: any, tgt: Vector3, cam: Vector3): boolean {
  if (pointInsideEscortSolid(occ, ter, cam.x, cam.y, cam.z, 0.2)) return true;
  const dx = cam.x - tgt.x;
  const dy = cam.y - tgt.y;
  const dz = cam.z - tgt.z;
  const len = Math.hypot(dx, dy, dz);
  if (len <= 0.15) return false;
  const invLen = 1 / len;
  const minY = (tgt.y < cam.y ? tgt.y : cam.y) - 0.15;
  const hit = castEscortRay(occ, ter, tgt.x, tgt.y, tgt.z, dx * invLen, dy * invLen, dz * invLen, len, minY);
  return hit < len - 0.15;
}

function findClearEscortCamPos(
  occ: CamOccluders,
  ter: any,
  fotoPos: Vector3,
  tgt: Vector3,
  curCam: Vector3,
  off: Vector3,
  camYaw: number,
  camPitch: number,
  maxDist: number,
  out: Vector3
): boolean {
  let curDx = curCam.x - tgt.x;
  let curDy = curCam.y - tgt.y;
  let curDz = curCam.z - tgt.z;
  const curLen = Math.hypot(curDx, curDy, curDz);
  if (curLen > 1e-4) {
    const inv = 1 / curLen;
    curDx *= inv;
    curDy *= inv;
    curDz *= inv;
  } else {
    curDx = off.x;
    curDy = off.y;
    curDz = off.z;
  }

  let found = false;
  let bestD = -1;
  let bestDot = -2;
  let bestX = 0;
  let bestY = 0;
  let bestZ = 0;

  const curYaw = Math.atan2(curDx, curDz);
  const curPitch = Math.asin(clamp(curDy, -1, 1));
  const offYaw = Math.atan2(off.x, off.z);
  const offPitch = Math.asin(clamp(off.y, -1, 1));
  const skipOff = curDx * off.x + curDy * off.y + curDz * off.z > 0.9999;

  const baseCount = 2 + CAM_YAW_OFFS.length;
  if (maxDist >= ESCORT_CAM_MIN_DIST) {
    for (let bi = 0; bi < baseCount; bi++) {
      let baseYaw: number;
      let basePitch: number;
      if (bi === 0) {
        baseYaw = curYaw;
        basePitch = curPitch;
      } else if (bi === 1) {
        if (skipOff) continue;
        baseYaw = offYaw;
        basePitch = offPitch;
      } else {
        baseYaw = camYaw + CAM_YAW_OFFS[bi - 2];
        basePitch = camPitch;
      }
      let prevPitch = -1e9;
      for (let pi = 0; pi < ESCORT_RESCUE_PITCH_OFFS.length; pi++) {
        const lift = ESCORT_RESCUE_PITCH_OFFS[pi];
        const cp = pi === 0 ? basePitch : Math.min(1.25, basePitch + lift);
        if (pi > 0 && cp <= prevPitch + 1e-4) continue;
        prevPitch = cp;
        const cosP = Math.cos(cp);
        const dx = Math.sin(baseYaw) * cosP;
        const dy = Math.sin(cp);
        const dz = Math.cos(baseYaw) * cosP;

        let d = maxDist;
        for (;;) {
          if (found && d < bestD - 1e-3) break;
          const cx = tgt.x + dx * d;
          const cz = tgt.z + dz * d;
          const floorY = ter ? ter.groundAt(cx, cz) + 0.65 : 0.4;
          const cy = Math.max(tgt.y + dy * d, floorY);
          const df = Math.hypot(cx - fotoPos.x, cy - fotoPos.y, cz - fotoPos.z);
          if (df >= ESCORT_CAM_MIN_DIST) {
            const vx = cx - tgt.x;
            const vy = cy - tgt.y;
            const vz = cz - tgt.z;
            const vLen = Math.hypot(vx, vy, vz);
            const dot = vLen > 1e-4 ? (vx * curDx + vy * curDy + vz * curDz) / vLen : -1;
            if (!found || d > bestD + 1e-3 || (Math.abs(d - bestD) <= 1e-3 && dot > bestDot)) {
              _escortProbe.set(cx, cy, cz);
              if (!escortSightBlocked(occ, ter, tgt, _escortProbe)) {
                found = true;
                bestD = d;
                bestDot = dot;
                bestX = cx;
                bestY = cy;
                bestZ = cz;
                break;
              }
            }
          }
          if (d <= ESCORT_CAM_MIN_DIST + 1e-4) break;
          d = Math.max(ESCORT_CAM_MIN_DIST, d - 0.5);
        }
      }
    }
  }

  const curFloorY = ter ? ter.groundAt(curCam.x, curCam.z) + 0.65 : 0.4;
  for (let lift = 0.5; lift <= 4.0 + 1e-4; lift += 0.5) {
    const cx = curCam.x;
    const cz = curCam.z;
    const cy = Math.max(curCam.y + lift, curFloorY);
    const df = Math.hypot(cx - fotoPos.x, cy - fotoPos.y, cz - fotoPos.z);
    if (df < ESCORT_CAM_MIN_DIST) continue;
    const vx = cx - tgt.x;
    const vy = cy - tgt.y;
    const vz = cz - tgt.z;
    const vLen = Math.hypot(vx, vy, vz);
    const scoreD = Math.min(vLen, maxDist);
    if (found && scoreD < bestD - 1e-3) continue;
    const dot = vLen > 1e-4 ? (vx * curDx + vy * curDy + vz * curDz) / vLen : -1;
    if (!found || scoreD > bestD + 1e-3 || (Math.abs(scoreD - bestD) <= 1e-3 && dot > bestDot)) {
      _escortProbe.set(cx, cy, cz);
      if (!escortSightBlocked(occ, ter, tgt, _escortProbe)) {
        found = true;
        bestD = scoreD;
        bestDot = dot;
        bestX = cx;
        bestY = cy;
        bestZ = cz;
      }
    }
  }

  if (!found) return false;
  out.set(bestX, bestY, bestZ);
  return true;
}

export interface PhysicsDeps {
  getWorld: () => WorldInstance;
  getBoxes: () => BoxCollider[];
  getCyls: () => CylCollider[];
  getRamps: () => RampCollider[];
  getTerrain: () => any;
  getState: () => string;
  getClockT: () => number;
  keys: Record<string, boolean>;
  touchMove: { x: number; y: number };
  sfx: any;
  embers: any;
  flashHint: (text: string, sec?: number) => void;
  capture: boolean;
}

export function createPhysicsEngine(deps: PhysicsDeps) {
  const P: PlayerState = {
    pos: new Vector3(0, 0, -77),
    vel: new Vector3(0, 0, 0),
    r: 0.36,
    h: 1.0,
    ground: true,
    jumps: 0,
    coyote: 0,
    climbing: false,
    touchClimb: null,
    face: 0,
  };

  let landSq = 0;
  let jumpSt = 0; // jump stretch pulse (visual only)
  let landPuffQ = 0; // pending landing puff strength (visual only, consumed by emitLandPuff)
  const laSm = new Vector3(); // smoothed camera look-ahead offset
  let jumpBufferT = 0;
  let sprintHeld = false;
  let waterWadeHint = false;
  let waterSplashArmed = true;
  let waterFaceContact = false;
  let lastGapTakeoff: { x: number; z: number } | null = null;
  let waterSplashT = 0;

  let camYaw = Math.PI;
  let camPitch = 0.22;
  // Default follow distance. Was 7 (camera height above Foto = sin(pitch) * dist, so height scales with it at the same angle); widened ~17% to 8.2.
  let camDist = 8.2;
  let curFovDeg = 60;
  let driveYaw: number | null = null;
  let escortViewYaw: number | null = null; // heading of the rendered escort camera toward Foto on the ground plane; null on non-escort levels
  let nudgeT = 0;
  let nudgeDur = 0.85;
  let nudgeSlow = 0;
  const nudgePos = new Vector3();
  const camTmp = new Vector3();
  const camOff = new Vector3();
  const camWant = new Vector3();
  const camLook = new Vector3();
  const nudgeDir = new Vector3();
  let camAvoidSide = 0;
  let camArm = -1;
  const camOcc: CamOccluders = {
    boxes: [],
    cyls: [],
    srcBoxes: [],
    srcBoxLen: -1,
    srcCyls: [],
    srcCylLen: -1,
    srcWorld: null,
    srcGroup: null,
    srcChildCount: -1,
    srcBridgeSolid: false,
    triGrid: null,
  };

  function syncCamOccluders(world: WorldInstance, boxes: BoxCollider[], cyls: CylCollider[]): CamOccluders {
    if (
      camOcc.srcBoxes !== boxes ||
      camOcc.srcBoxLen !== boxes.length ||
      camOcc.srcCyls !== cyls ||
      camOcc.srcCylLen !== cyls.length
    ) {
      camOcc.boxes.length = 0;
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (!b.thin) camOcc.boxes.push(b);
      }
      camOcc.cyls.length = 0;
      for (let i = 0; i < cyls.length; i++) {
        const c = cyls[i];
        if (c.y1 - c.y0 >= 1.0 && c.r >= 0.2) camOcc.cyls.push(c);
      }
      camOcc.srcBoxes = boxes;
      camOcc.srcBoxLen = boxes.length;
      camOcc.srcCyls = cyls;
      camOcc.srcCylLen = cyls.length;
    }
    const group = world.group || null;
    const childMeshes = group ? group.getChildMeshes(false) : null;
    const childCount = childMeshes ? childMeshes.length : 0;
    const bridgeSolid = isBridgeDeckSolid(childMeshes);
    if (
      world !== camOcc.srcWorld ||
      group !== camOcc.srcGroup ||
      childCount !== camOcc.srcChildCount ||
      bridgeSolid !== camOcc.srcBridgeSolid
    ) {
      camOcc.triGrid = childMeshes ? buildStaticTriGrid(childMeshes) : null;
      camOcc.srcWorld = world;
      camOcc.srcGroup = group;
      camOcc.srcChildCount = childCount;
      camOcc.srcBridgeSolid = bridgeSolid;
    }
    return camOcc;
  }

  function pointInsideCamBox(boxes: BoxCollider[], x: number, y: number, z: number, pad = 0.22): boolean {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.thin || b.noCam) continue;
      if (y < b.y0 - pad || y > b.y1 + pad) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + pad && Math.abs(lz) <= b.hd + pad) return true;
    }
    return false;
  }

  function castCamDist(boxes: BoxCollider[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxD: number): number {
    let d = maxD;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.thin || b.noCam) continue;
      const t = rayBox(b, ox, oy, oz, dx, dy, dz);
      if (t >= 0 && t < d) d = Math.max(0.45, t - 0.3);
    }
    return d;
  }

  function boxLocalXZ(b: BoxCollider, x: number, z: number) {
    const px = x - b.x;
    const pz = z - b.z;
    return { lx: b.c * px - b.s * pz, lz: b.s * px + b.c * pz };
  }

  function emitWaterSplash(x: number, y: number, z: number): void {
    waterFaceContact = true;
    if (!waterSplashArmed) return;
    waterSplashArmed = false;
    waterSplashT = 0.35;
    deps.sfx('splash');
    for (let i = 0; i < 10; i++) {
      const a = rand() * 6.28;
      const sp = rr(0.4, 1.6);
      deps.embers.emit(
        x,
        y + 0.15,
        z,
        Math.cos(a) * sp,
        rr(0.8, 2.2),
        Math.sin(a) * sp,
        rr(0.25, 0.55),
        0.06,
        0.02,
        0.9,
        C(1.6, 1.5, 1.2),
        C(1.3, 1.25, 1.1)
      );
    }
    if (!waterWadeHint) {
      waterWadeHint = true;
      deps.flashHint('Too deep to wade. Jump.', 3);
    }
  }

  function findBoxRampGround(x: number, z: number, maxY: number): number {
    let g = -1e9;
    const boxes = deps.getBoxes();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.lip || b.gap || b.y1 > maxY || b.y1 < g) continue;
      const px = x - b.x;
      const pz = z - b.z;
      const lx = b.c * px - b.s * pz;
      const lz = b.s * px + b.c * pz;
      if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) g = b.y1;
    }
    const ramps = deps.getRamps();
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const px = x - r.ax;
      const pz = z - r.az;
      const s = px * r.ux + pz * r.uz;
      if (s < -0.2 || s > r.len + 0.2) continue;
      if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
      const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
      if (h <= maxY + 0.35 && h > g) g = h;
    }
    return g;
  }

  const findGround = Object.assign(
    function findGroundFn(x: number, z: number, maxY: number): number {
      const ter = deps.getTerrain();
      const W = deps.getWorld();
      let g = ter ? -1e9 : W.floorY;
      let surf: string | null = null;
      if (ter) {
        const th = ter.groundAt(x, z);
        if (th <= maxY + 0.02) {
          g = th;
          surf = ter.surfaceAt(x, z);
        }
      }
      const boxes = deps.getBoxes();
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (b.lip || b.gap || b.y1 > maxY || b.y1 < g || (b.y1 === g && (!b.surface || surf))) continue;
        const px = x - b.x;
        const pz = z - b.z;
        const lx = b.c * px - b.s * pz;
        const lz = b.s * px + b.c * pz;
        if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) {
          g = b.y1;
          surf = b.surface || null;
        }
      }
      const ramps = deps.getRamps();
      for (let i = 0; i < ramps.length; i++) {
        const r = ramps[i];
        const px = x - r.ax;
        const pz = z - r.az;
        const s = px * r.ux + pz * r.uz;
        if (s < -0.2 || s > r.len + 0.2) continue;
        if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
        const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
        if (h <= maxY + 0.35 && h > g) {
          g = h;
          surf = r.surface || null;
        }
      }
      const cyls = deps.getCyls();
      for (let i = 0; i < cyls.length; i++) {
        const c = cyls[i];
        if (!c.surface || c.y1 > maxY || c.y1 < g || (c.y1 === g && surf)) continue;
        if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.12) {
          g = c.y1;
          surf = c.surface;
        }
      }
      findGround.surface = surf;
      return g;
    },
    { surface: null as string | null }
  );

  function resolveGapLanding(): void {
    if (deps.getState() !== 'play' || !P.ground) return;
    const p = P.pos;
    const boxes = deps.getBoxes();
    const ter = deps.getTerrain();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b.gap) continue;
      const { lx, lz } = boxLocalXZ(b, p.x, p.z);
      if (Math.abs(lx) > b.hw || Math.abs(lz) > b.hd) continue;
      const opts = [
        { d: b.hw - lx, lx: b.hw + P.r + 0.04, lz },
        { d: lx + b.hw, lx: -(b.hw + P.r + 0.04), lz },
        { d: b.hd - lz, lx, lz: b.hd + P.r + 0.04 },
        { d: lz + b.hd, lx, lz: -(b.hd + P.r + 0.04) },
      ];
      let best = Infinity;
      let pick = opts[3];
      const take = lastGapTakeoff;
      const takeLocal = take ? boxLocalXZ(b, take.x, take.z) : null;
      for (const o of opts) {
        if (o.d < best - 1e-4) {
          best = o.d;
          pick = o;
        } else if (Math.abs(o.d - best) <= 1e-4 && takeLocal) {
          const curD = Math.hypot(pick.lx - takeLocal.lx, pick.lz - takeLocal.lz);
          const newD = Math.hypot(o.lx - takeLocal.lx, o.lz - takeLocal.lz);
          if (newD < curD) pick = o;
        }
      }
      p.x = b.x + b.c * pick.lx + b.s * pick.lz;
      p.z = b.z - b.s * pick.lx + b.c * pick.lz;
      const gy = (ter ? ter.groundAt(p.x, p.z) : findGround(p.x, p.z, p.y + 2)) + 0.04;
      p.y = gy;
      // Gentle dry-bank hop instead of jarring dead stop
      P.vel.set(P.vel.x * -0.25, 2.6, P.vel.z * -0.25);
      P.ground = false;
      if (b.water) emitWaterSplash(p.x, p.y, p.z);
      return;
    }
    lastGapTakeoff = { x: p.x, z: p.z };
  }

  function resolveWalls(): void {
    const p = P.pos;
    P.touchClimb = null;
    const ter = deps.getTerrain();
    const stepH = ter ? ter.stepHeight : STEP;
    const boxes = deps.getBoxes();
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (b.gap && !P.ground) continue;
      if (b.gap || b.lip) {
        if (P.climbing || b.y1 <= p.y || b.y0 >= p.y + P.h) continue;
      } else if (b.thin || b.y1 <= p.y + stepH || b.y0 >= p.y + P.h) continue;
      const px = p.x - b.x;
      const pz = p.z - b.z;
      let lx = b.c * px - b.s * pz;
      let lz = b.s * px + b.c * pz;
      const cx = clamp(lx, -b.hw, b.hw);
      const cz = clamp(lz, -b.hd, b.hd);
      const ddx = lx - cx;
      const ddz = lz - cz;
      const d = Math.hypot(ddx, ddz);
      if (d >= P.r) continue;
      let nLx = 0;
      let nLz = 0;
      if (d < 1e-6) {
        const ex = b.hw - Math.abs(lx);
        const ez = b.hd - Math.abs(lz);
        if (ex < ez) {
          nLx = Math.sign(lx || 1);
          lx = nLx * (b.hw + P.r);
        } else {
          nLz = Math.sign(lz || 1);
          lz = nLz * (b.hd + P.r);
        }
      } else {
        nLx = ddx / d;
        nLz = ddz / d;
        lx = cx + nLx * P.r;
        lz = cz + nLz * P.r;
      }
      p.x = b.x + b.c * lx + b.s * lz;
      p.z = b.z - b.s * lx + b.c * lz;
      // Smooth tangent wall sliding: strip only inward normal velocity so corners never snag
      const wnx = b.c * nLx + b.s * nLz;
      const wnz = -b.s * nLx + b.c * nLz;
      const vInto = -(P.vel.x * wnx + P.vel.z * wnz);
      if (vInto > 0) {
        P.vel.x += wnx * vInto;
        P.vel.z += wnz * vInto;
      }
      if (b.water && P.ground) emitWaterSplash(p.x, p.y, p.z);
    }

    const cyls = deps.getCyls();
    for (let i = 0; i < cyls.length; i++) {
      const c = cyls[i];
      if (c.y1 <= p.y + stepH * 0.6 || c.y0 >= p.y + P.h) continue;
      const dx = p.x - c.x;
      const dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      const m = c.r + P.r;
      if (d < m) {
        const nx = d > 1e-6 ? dx / d : 1;
        const nz = d > 1e-6 ? dz / d : 0;
        p.x = c.x + nx * m;
        p.z = c.z + nz * m;
        const vInto = -(P.vel.x * nx + P.vel.z * nz);
        if (vInto > 0) {
          P.vel.x += nx * vInto;
          P.vel.z += nz * vInto;
        }
        if (c.climb && p.y < c.climbTop) P.touchClimb = c;
      }
    }

    const bd = deps.getWorld().bounds;
    if (bd && bd.length >= 4) {
      p.x = clamp(p.x, bd[0], bd[1]);
      p.z = clamp(p.z, bd[2], bd[3]);
    }
  }

  function updatePlayer(dt: number): void {
    waterFaceContact = false;
    if (waterSplashT > 0) waterSplashT = Math.max(0, waterSplashT - dt);

    let ix = 0;
    let iz = 0;
    const keys = deps.keys;
    if (keys.KeyW || keys.ArrowUp) iz += 1;
    if (keys.KeyS || keys.ArrowDown) iz -= 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    ix += deps.touchMove.x;
    iz -= deps.touchMove.y;
    const il = Math.hypot(ix, iz);
    if (il > 1) {
      ix /= il;
      iz /= il;
    }

    const driveOverride = deps.capture && driveYaw !== null;
    const my = driveOverride
      ? (driveYaw as number)
      : (deps.getWorld().escort && escortViewYaw !== null ? escortViewYaw : camYaw);
    const fx = -Math.sin(my);
    const fz = -Math.cos(my);
    const rx = Math.cos(my);
    const rz = -Math.sin(my);
    const wx = fx * iz + rx * ix;
    const wz = fz * iz + rz * ix;

    sprintHeld = !!(keys.ShiftLeft || keys.ShiftRight || held('sprint'));
    let speed = (sprintHeld ? activePhysics().movement.sprintMul : 1) * TUNE.walkSpeed;
    const W = deps.getWorld();
    if (W.mechanics && W.mechanics.speedMul) speed *= W.mechanics.speedMul(P.pos, deps.getClockT(), W.sw);
    if (W.sandbox && W.sandbox.speedMul) speed *= W.sandbox.speedMul();
    const ter = deps.getTerrain();

    // Gentle slope-aware momentum boost downhill (makes rolling meadows feel alive!)
    if (P.ground && ter && Math.hypot(wx, wz) > 0.1) {
      const tn = ter.normalAt(P.pos.x, P.pos.z);
      const downhill = wx * tn.x + wz * tn.z; // >0 moving downhill
      if (downhill > 0.05) speed *= 1 + Math.min(0.08, downhill * 0.25);
    }

    // Crisp acceleration, snappy braking, responsive turnaround & controlled air steering
    const hasInput = Math.hypot(wx, wz) > 0.08;
    const curSpd = Math.hypot(P.vel.x, P.vel.z);
    const reversing = hasInput && curSpd > 1.0 && (wx * P.vel.x + wz * P.vel.z) < 0;
    const rate = P.ground
      ? (reversing ? 28 * (TUNE.decel / 24) : hasInput ? TUNE.accel : TUNE.decel)
      : (hasInput ? TUNE.airControl : TUNE.airDrag);
    const k = 1 - Math.exp(-dt * rate);
    P.vel.x += (wx * speed - P.vel.x) * k;
    P.vel.z += (wz * speed - P.vel.z) * k;
    if (hasInput) {
      const tf = Math.atan2(wx, wz);
      let d = tf - P.face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      P.face += d * Math.min(1, dt * 14);
    }

    P.climbing = false;
    if (P.touchClimb && il > 0.3) {
      const c = P.touchClimb;
      const tx = c.x - P.pos.x;
      const tz = c.z - P.pos.z;
      const tl = Math.hypot(tx, tz) || 1;
      if ((tx * wx + tz * wz) / tl > 0.3 && P.pos.y < c.climbTop - 0.3) {
        P.climbing = true;
        P.vel.y = 4.6;
        P.jumps = 0;
      }
    }

    // Coyote time (0.14s) + Jump buffer (0.14s) for ultra-responsive brook/log/ledge jumps!
    P.coyote = P.ground ? TUNE.coyoteMs / 1000 : Math.max(0, P.coyote - dt);
    if (consume('jump')) jumpBufferT = TUNE.jumpBufferMs / 1000;
    else if (jumpBufferT > 0) jumpBufferT = Math.max(0, jumpBufferT - dt);

    if (jumpBufferT > 0) {
      if (P.ground || P.coyote > 0 || P.climbing) {
        P.vel.y = TUNE.jumpImpulse;
        jumpSt = 1;
        P.jumps = 1;
        P.ground = false;
        P.coyote = 0;
        jumpBufferT = 0;
        deps.sfx('jump');
      } else if (P.jumps < 2) {
        P.vel.y = TUNE.jumpImpulse * activePhysics().movement.doubleJumpMul;
        jumpSt = 0.8;
        P.jumps = 2;
        jumpBufferT = 0;
        deps.sfx('jump', { rate: 1.2 });
        for (let i = 0; i < 14; i++) {
          deps.embers.emit(
            P.pos.x,
            P.pos.y + 0.2,
            P.pos.z,
            rr(-1.6, 1.6),
            rr(-0.9, 0.2),
            rr(-1.6, 1.6),
            0.5,
            0.07,
            0.01,
            0.85,
            C(2.8, 2.3, 1.3),
            C(1.0, 0.65, 0.3)
          );
        }
      }
    }

    // Asymmetric gravity: crisp short-hop cut on jump release, subtle apex hang, grounded fall!
    if (!P.climbing) {
      {
        const jumpDown = !!(keys.Space || held('jumpHeld'));
        const nearApex = !P.ground && Math.abs(P.vel.y) < 1.25;
        const GR = activePhysics().movement.gravity; // level physics (PHYSICS_BASE: 16.5 / 21.5 / 35 / 30.5)
        const grav = nearApex
          ? GR.apex
          : P.vel.y > 0
            ? (jumpDown ? GR.riseHeld : GR.riseCut)
            : GR.fall;
        P.vel.y -= grav * TUNE.gravityMul * dt;
      }
    }
    P.vel.y = Math.max(P.vel.y, -32);

    const sub = 2;
    const h = dt / sub;
    const stepH = ter ? ter.stepHeight : STEP;
    const boxes = deps.getBoxes();

    for (let i = 0; i < sub; i++) {
      const prevX = P.pos.x;
      const prevY = P.pos.y;
      const prevZ = P.pos.z;
      const wasGround = P.ground;
      P.pos.x += P.vel.x * h;
      P.pos.z += P.vel.z * h;
      resolveWalls();
      if (ter) {
        ter.resolvePlayer(P, prevX, prevY, prevZ, h, findBoxRampGround);
        resolveWalls();
      }
      const ny = P.pos.y + P.vel.y * h;
      const g = findGround(P.pos.x, P.pos.z, P.pos.y + stepH);
      const thFloor = ter ? ter.groundAt(P.pos.x, P.pos.z) : -1e9;
      if (P.vel.y <= 0 && ny <= g) {
        if (!P.ground && P.vel.y < -6) {
          landSq = Math.min(1, -P.vel.y / 16);
          deps.sfx('land');
        } else if (!P.ground && P.vel.y < -3.5) {
          landSq = Math.max(landSq, Math.min(1, -P.vel.y / 16) * 0.6);
        }
        if (!P.ground && P.vel.y < -3.5) landPuffQ = Math.max(landPuffQ, Math.min(1, (-P.vel.y - 3.5) / 10));
        P.pos.y = g;
        P.vel.y = 0;
        P.ground = true;
        P.jumps = 0;
      } else if (ter && wasGround && P.vel.y <= 0 && ny > g && P.pos.y - g <= 0.28 && P.pos.y - g >= -stepH) {
        P.pos.y = g;
        P.vel.y = 0;
        P.ground = true;
        P.jumps = 0;
      } else {
        let y2 = ny;
        if (P.vel.y > 0) {
          for (let j = 0; j < boxes.length; j++) {
            const b = boxes[j];
            if (b.gap || b.thin || b.y0 < P.pos.y + P.h - 0.05 || b.y0 > y2 + P.h) continue;
            const px = P.pos.x - b.x;
            const pz = P.pos.z - b.z;
            const lx = b.c * px - b.s * pz;
            const lz = b.s * px + b.c * pz;
            if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) {
              y2 = b.y0 - P.h;
              P.vel.y = 0;
            }
          }
        }
        if (ter && y2 < thFloor) {
          y2 = thFloor;
          if (P.vel.y < 0) P.vel.y = 0;
        }
        P.pos.y = y2;
        P.ground = P.vel.y <= 0 && Math.abs(P.pos.y - g) < 0.02;
      }
      resolveGapLanding();
    }

    if (!waterFaceContact && waterSplashT <= 0) waterSplashArmed = true;
  }

  function cameraNudge(pos: Vector3, dur = 0.85, slow = 0.25): void {
    if (deps.capture || !pos) return;
    nudgePos.copyFrom(pos);
    nudgeDur = dur;
    nudgeT = dur;
    nudgeSlow = Math.max(nudgeSlow, slow);
  }

  function tickNudgeSlow(dt: number): number {
    if (nudgeSlow > 0) {
      nudgeSlow = Math.max(0, nudgeSlow - dt);
      return 0.45;
    }
    return 1;
  }

  function updateCamera(camera: UniversalCamera, dt: number, celT: number, snap = false): void {
    const tgt = camTmp.set(P.pos.x, P.pos.y + 1.0, P.pos.z);
    const off = camOff.set(
      Math.sin(camYaw) * Math.cos(camPitch),
      Math.sin(camPitch),
      Math.cos(camYaw) * Math.cos(camPitch)
    );
    // Phones in portrait see far less sideways at the same vertical FOV, and the HUD takes the top: pull back up to 12% more as the aspect drops toward 0.5.
    const aspect = camera.getEngine().getAspectRatio(camera);
    let dist = camDist * (aspect < 1 ? 1 + 0.12 * clamp((1 - aspect) / 0.5, 0, 1) : 1);
    const celAmt = !deps.capture && celT > 0 ? Math.sin(clamp(celT / 1.6, 0, 1) * Math.PI) : 0;
    const horizSpd = Math.hypot(P.vel.x, P.vel.z);
    const wantFov = 60 + clamp((horizSpd - 6.0) * 0.75, 0, 4.5);
    curFovDeg += (wantFov - curFovDeg) * Math.min(1, dt * 8);
    camera.fov = (curFovDeg * Math.PI) / 180;
    dist *= 1 - 0.28 * celAmt;
    const boxes = deps.getBoxes();
    const ter = deps.getTerrain();
    const world = deps.getWorld();
    const isEscort = !!world.escort;
    const occ = isEscort ? syncCamOccluders(world, boxes, deps.getCyls()) : null;
    if (!isEscort) {
      camArm = -1;
      camOcc.triGrid = null;
      camOcc.srcWorld = null;
      camOcc.srcGroup = null;
      camOcc.srcChildCount = -1;
      camOcc.srcBridgeSolid = false;
    }
    const maxDist = dist;
    let rawHit = maxDist;
    if (isEscort) {
      rawHit = castEscortHit(occ!, ter, tgt.x, tgt.y, tgt.z, off.x, off.y, off.z, maxDist);
      dist = escortPullback(rawHit, maxDist);
    } else {
      dist = castCamDist(boxes, tgt.x, tgt.y, tgt.z, off.x, off.y, off.z, maxDist);
    }
    // If a solid building/wall sits right behind Foto (< 4.5 m), swing/lift the camera smoothly to a clear vantage without mutating camYaw.
    const escortBlockedClose = isEscort && rawHit < ESCORT_CAM_MIN_DIST + ESCORT_CAM_MARGIN;
    if (!deps.capture && (dist < 4.5 || escortBlockedClose)) {
      let bestOx = off.x;
      let bestOy = off.y;
      let bestOz = off.z;
      let bestDist = dist;
      let bestScore = -1e9;
      let bestSide = camAvoidSide;
      const yawOffs = CAM_YAW_OFFS;
      const pitchOffs = CAM_PITCH_OFFS;
      for (let pi = 0; pi < pitchOffs.length; pi++) {
        const cp = clamp(camPitch + pitchOffs[pi], -0.25, 1.05);
        const cosP = Math.cos(cp);
        const sinP = Math.sin(cp);
        for (let yi = 0; yi < yawOffs.length; yi++) {
          const dyaw = yawOffs[yi];
          if (pi === 0 && yi === 0) continue;
          const cy = camYaw + dyaw;
          const ox = Math.sin(cy) * cosP;
          const oy = sinP;
          const oz = Math.cos(cy) * cosP;
          const side = dyaw === 0 ? 0 : dyaw > 0 ? 1 : -1;
          const sideBonus = camAvoidSide !== 0 && side === camAvoidSide ? 0.45 : 0;
          let cd: number;
          if (isEscort) {
            const minY = tgt.y - 0.15;
            const centerHit = castEscortRay(occ!, ter, tgt.x, tgt.y, tgt.z, ox, oy, oz, maxDist, minY);
            const centerCd = escortPullback(centerHit, maxDist);
            if (centerCd < 2.2) continue;
            const upperScore =
              (centerCd >= 4.5 ? 20 : 0) +
              Math.min(centerCd, maxDist) * 1.4 -
              Math.abs(dyaw) * 1.15 -
              pitchOffs[pi] * 1.6 +
              sideBonus;
            if (upperScore <= bestScore) continue;
            const fullHit = castEscortWhiskers(occ!, ter, tgt.x, tgt.y, tgt.z, ox, oy, oz, centerHit, minY);
            cd = escortPullback(fullHit, maxDist);
            if (cd < 2.2) continue;
          } else {
            cd = castCamDist(boxes, tgt.x, tgt.y, tgt.z, ox, oy, oz, maxDist);
            if (cd < 2.2) continue;
          }
          const wx = tgt.x + ox * cd;
          const wz = tgt.z + oz * cd;
          const wy = Math.max(tgt.y + oy * cd, ter ? ter.groundAt(wx, wz) + (isEscort ? 0.65 : 0.45) : 0.4);
          if (isEscort ? pointInsideEscortSolid(occ!, ter, wx, wy, wz, 0.25) : pointInsideCamBox(boxes, wx, wy, wz, 0.25)) continue;
          const clearBonus = cd >= 4.5 ? 20 : 0;
          const score = clearBonus + Math.min(cd, maxDist) * 1.4 - Math.abs(dyaw) * 1.15 - pitchOffs[pi] * 1.6 + sideBonus;
          if (score > bestScore) {
            bestScore = score;
            bestDist = cd;
            bestOx = ox;
            bestOy = oy;
            bestOz = oz;
            bestSide = side;
          }
        }
      }
      if (bestDist > dist + 0.5 || (escortBlockedClose && bestScore > -1e9)) {
        off.set(bestOx, bestOy, bestOz);
        dist = bestDist;
        if (bestSide !== 0) camAvoidSide = bestSide;
      }
    } else if (dist >= 5.0) {
      camAvoidSide = 0;
    }
    if (isEscort && dist < 3.5) {
      const closeT = clamp((3.5 - dist) / (3.5 - ESCORT_CAM_MIN_DIST), 0, 1);
      const effPitch = Math.asin(clamp(off.y, -1, 1));
      if (effPitch < 0.75) {
        const liftPitch = Math.min(1.05, effPitch + 0.22 * closeT);
        const effYaw = Math.atan2(off.x, off.z);
        const cosP = Math.cos(liftPitch);
        off.set(Math.sin(effYaw) * cosP, Math.sin(liftPitch), Math.cos(effYaw) * cosP);
      }
    }
    let armDist = dist;
    if (isEscort) {
      if (snap || camArm < 0 || dist < camArm) {
        camArm = dist;
      } else {
        camArm += (dist - camArm) * clamp(dt * 3, 0, 1);
      }
      armDist = camArm;
    }
    const want = camWant.set(tgt.x + off.x * armDist, tgt.y + off.y * armDist, tgt.z + off.z * armDist);
    const camFloor = ter ? ter.groundAt(want.x, want.z) + (isEscort ? 0.65 : 0.45) : 0.4;
    want.y = Math.max(want.y, camFloor);
    if (snap) {
      camera.position.copyFrom(want);
    } else {
      const rate = Math.max(1, TUNE.camSmooth) * (1 - 0.6 * celAmt);
      Vector3.LerpToRef(camera.position, want, Math.min(1, dt * rate), camera.position);
      if (isEscort && pointInsideEscortSolid(occ!, ter, camera.position.x, camera.position.y, camera.position.z, 0.2)) {
        camera.position.copyFrom(want);
      }
    }
    if (isEscort && escortSightBlocked(occ!, ter, tgt, camera.position)) {
      if (findClearEscortCamPos(occ!, ter, P.pos, tgt, camera.position, off, camYaw, camPitch, maxDist, camWant)) {
        camera.position.copyFrom(camWant);
        camArm = Math.hypot(camera.position.x - tgt.x, camera.position.y - tgt.y, camera.position.z - tgt.z);
      }
    }
    camLook.copyFrom(tgt);
    // Look-ahead: lead the target toward where Foto is heading (smoothed; visual only, never in capture runs)
    if (!deps.capture && TUNE.camLookAhead > 0 && !snap) {
      const la = 0.32 * TUNE.camLookAhead;
      let lx = P.vel.x * la, lz = P.vel.z * la;
      const ll = Math.hypot(lx, lz), cap = 2.2 * Math.min(1.5, TUNE.camLookAhead);
      if (ll > cap) { lx *= cap / ll; lz *= cap / ll; }
      const k = Math.min(1, dt * 3);
      laSm.x += (lx - laSm.x) * k;
      laSm.z += (lz - laSm.z) * k;
      camLook.x += laSm.x;
      camLook.z += laSm.z;
    } else if (snap) {
      laSm.set(0, 0, 0);
    }
    if (nudgeT > 0 && !deps.capture) {
      nudgeT = Math.max(0, nudgeT - dt);
      const u = Math.sin(clamp(nudgeT / nudgeDur, 0, 1) * Math.PI);
      nudgePos.subtractToRef(tgt, nudgeDir);
      const len = Math.min(nudgeDir.length(), 14);
      if (len > 0.1) {
        nudgeDir.normalize();
        camLook.addInPlace(nudgeDir.scale(len * 0.42 * u));
      }
    }
    camera.setTarget(camLook);
    if (isEscort) {
      const dx = P.pos.x - camera.position.x;
      const dz = P.pos.z - camera.position.z;
      if (Math.hypot(dx, dz) > 0.05) {
        escortViewYaw = Math.atan2(-dx, -dz);
      } else if (escortViewYaw === null) {
        escortViewYaw = camYaw;
      }
    } else {
      escortViewYaw = null;
    }
  }

  return {
    P,
    findBoxRampGround,
    findGround,
    resolveWalls,
    resolveGapLanding,
    updatePlayer,
    cameraNudge,
    tickNudgeSlow,
    updateCamera,
    resetWaterHints() {
      waterWadeHint = false;
      waterSplashArmed = true;
      waterFaceContact = false;
      lastGapTakeoff = null;
      waterSplashT = 0;
    },
    get landSq() { return landSq; },
    get jumpSt() { return jumpSt; },
    set jumpSt(v: number) { jumpSt = v; },
    /** Emits (and clears) the pending landing dust puff; visual only. */
    emitLandPuff(mul: number) {
      const q = landPuffQ;
      landPuffQ = 0;
      if (q <= 0 || mul <= 0 || deps.capture) return;
      const n = Math.round((5 + 11 * q) * Math.min(3, mul));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + rr(-0.2, 0.2);
        const sp = rr(1.1, 2.4) * (0.6 + 0.6 * q);
        deps.embers.emit(P.pos.x + Math.cos(a) * 0.25, P.pos.y + 0.06, P.pos.z + Math.sin(a) * 0.25, Math.cos(a) * sp, rr(0.15, 0.55), Math.sin(a) * sp, rr(0.35, 0.7), 0.09, 0.22, 0.42, C(1.05, 0.98, 0.88), C(0.7, 0.66, 0.62));
      }
    },
    set landSq(v: number) { landSq = v; },
    /** Sprint held (keyboard Shift or the touch Sprint button). Sprint is Foto's only burst move. */
    get sprinting() { return sprintHeld; },
    resetMotion() { jumpBufferT = 0; },
    get camYaw() { return camYaw; },
    set camYaw(v: number) { camYaw = v; },
    get camPitch() { return camPitch; },
    set camPitch(v: number) { camPitch = clamp(v, -0.25, 1.25); },
    get camDist() { return camDist; },
    set camDist(v: number) { camDist = clamp(v, 3, 16); },
    get driveYaw() { return driveYaw; },
    set driveYaw(v: number | null) { driveYaw = v; },
    clearNudge() { nudgeT = 0; nudgeSlow = 0; },
  };
}
