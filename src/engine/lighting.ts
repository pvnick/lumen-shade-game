// Analytic light exposure & sun occlusion raycasting (6-point SAMPLES parity across all quality tiers).
import { Vector3 } from '@babylonjs/core/Maths/math';
import { smooth } from '../core/math.js';
import type { BoxCollider, BoxOccluder, LampEntry, Occluder, SphereOccluder } from '../types/index.js';

export const SAMPLES: readonly [number, number, number][] = [
  [0, 0.55, 0],
  [0.3, 0.35, 0],
  [-0.3, 0.35, 0],
  [0, 0.35, 0.3],
  [0, 0.35, -0.3],
  [0, 0.9, 0],
];

export function rayBox(
  o: BoxCollider | BoxOccluder,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number
): number {
  const px = ox - o.x;
  const pz = oz - o.z;
  const lx = o.c * px - o.s * pz;
  const lz = o.s * px + o.c * pz;
  const ldx = o.c * dx - o.s * dz;
  const ldz = o.s * dx + o.c * dz;
  let t0 = 0;
  let t1 = 400;
  if (Math.abs(ldx) < 1e-8) {
    if (lx < -o.hw || lx > o.hw) return -1;
  } else {
    let a = (-o.hw - lx) / ldx;
    let b = (o.hw - lx) / ldx;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  if (Math.abs(dy) < 1e-8) {
    if (oy < o.y0 || oy > o.y1) return -1;
  } else {
    let a = (o.y0 - oy) / dy;
    let b = (o.y1 - oy) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  if (Math.abs(ldz) < 1e-8) {
    if (lz < -o.hd || lz > o.hd) return -1;
  } else {
    let a = (-o.hd - lz) / ldz;
    let b = (o.hd - lz) / ldz;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

/** rayBox(...) >= 0 as a boolean. The shade-field and exposure loops call this thousands of times a frame; a double return
 *  from a non-inlined call is boxed on the heap, a boolean is not (this was the largest per-frame allocation left). */
export function rayBoxHit(
  o: BoxCollider | BoxOccluder,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number
): boolean {
  const px = ox - o.x;
  const pz = oz - o.z;
  const lx = o.c * px - o.s * pz;
  const lz = o.s * px + o.c * pz;
  const ldx = o.c * dx - o.s * dz;
  const ldz = o.s * dx + o.c * dz;
  let t0 = 0;
  let t1 = 400;
  if (Math.abs(ldx) < 1e-8) {
    if (lx < -o.hw || lx > o.hw) return false;
  } else {
    let a = (-o.hw - lx) / ldx;
    let b = (o.hw - lx) / ldx;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-8) {
    if (oy < o.y0 || oy > o.y1) return false;
  } else {
    let a = (o.y0 - oy) / dy;
    let b = (o.y1 - oy) / dy;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  if (Math.abs(ldz) < 1e-8) {
    if (lz < -o.hd || lz > o.hd) return false;
  } else {
    let a = (-o.hd - lz) / ldz;
    let b = (o.hd - lz) / ldz;
    if (a > b) { const t = a; a = b; b = t; }
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}

export function raySph(
  o: SphereOccluder,
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number
): boolean {
  const px = ox - o.x;
  const py = (oy - o.y) / o.sy;
  const pz = oz - o.z;
  const ddy = dy / o.sy;
  const a = dx * dx + ddy * ddy + dz * dz;
  const b = px * dx + py * ddy + pz * dz;
  const c = px * px + py * py + pz * pz - o.r * o.r;
  const disc = b * b - a * c;
  if (disc < 0) return false;
  return (-b + Math.sqrt(disc)) / a > 0;
}

/** Stride of one packed occluder: box [0, x, z, c, s, hw, hd, y0, y1, t], sphere [1, x, z, y, sy, r, 0, 0, 0, t]. */
export const OCC_STRIDE = 10;
/** Packs occluders into a flat Float64Array for the per-cell loops. Occluder objects come in many shapes, so every field read
 *  in a hot loop is a megamorphic load that copies the double into a new heap number; reading them once per frame here and
 *  then from the typed array removes that garbage. Returns the (possibly grown) buffer. */
export function packOccluders(list: readonly Occluder[], buf: Float64Array): Float64Array {
  const need = list.length * OCC_STRIDE;
  if (buf.length < need) buf = new Float64Array(Math.max(need, buf.length * 2, OCC_STRIDE * 16));
  for (let i = 0; i < list.length; i++) {
    const o: any = list[i];
    const j = i * OCC_STRIDE;
    if (o.type === 'box') {
      buf[j] = 0; buf[j + 1] = o.x; buf[j + 2] = o.z; buf[j + 3] = o.c; buf[j + 4] = o.s;
      buf[j + 5] = o.hw; buf[j + 6] = o.hd; buf[j + 7] = o.y0; buf[j + 8] = o.y1;
    } else {
      buf[j] = 1; buf[j + 1] = o.x; buf[j + 2] = o.z; buf[j + 3] = o.y; buf[j + 4] = o.sy;
      buf[j + 5] = o.r; buf[j + 6] = 0; buf[j + 7] = 0; buf[j + 8] = 0;
    }
    buf[j + 9] = o.t;
  }
  return buf;
}

export function createLightingEngine(
  getOcc: () => Occluder[],
  getLamps: () => LampEntry[],
  getTerrain: () => any
) {
  const sunDir = new Vector3(0, 1, 0);

  const sunUp = (): number => smooth(0.04, 0.14, sunDir.y);

  function transmit(ox: number, oy: number, oz: number, dx = sunDir.x, dy = sunDir.y, dz = sunDir.z): number {
    let T = 1;
    const ter = getTerrain();
    if (ter && ter.occlude && ter.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
    const occ = getOcc();
    for (let i = 0; i < occ.length; i++) {
      const o = occ[i];
      const hit = o.type === 'box' ? rayBoxHit(o, ox, oy, oz, dx, dy, dz) : raySph(o, ox, oy, oz, dx, dy, dz);
      if (hit) {
        T *= o.t;
        if (T < 0.01) return 0;
      }
    }
    return T;
  }

  function transmitList(ox: number, oy: number, oz: number, list: Occluder[]): number {
    let T = 1;
    const dx = sunDir.x;
    const dy = sunDir.y;
    const dz = sunDir.z;
    const ter = getTerrain();
    if (ter && ter.occlude && ter.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const hit = o.type === 'box' ? rayBoxHit(o, ox, oy, oz, dx, dy, dz) : raySph(o, ox, oy, oz, dx, dy, dz);
      if (hit) {
        T *= o.t;
        if (T < 0.01) return 0;
      }
    }
    return T;
  }

  /** transmitList over occluders packed by packOccluders (same math as rayBox / raySph, same order, same early-outs). */
  function transmitPacked(ox: number, oy: number, oz: number, buf: Float64Array, n: number): number {
    let T = 1;
    const dx = sunDir.x;
    const dy = sunDir.y;
    const dz = sunDir.z;
    const ter = getTerrain();
    if (ter && ter.occlude && ter.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
    for (let i = 0; i < n; i++) {
      const j = i * OCC_STRIDE;
      let hit = false;
      if (buf[j] === 0) {
        const c = buf[j + 3];
        const sn = buf[j + 4];
        const hw = buf[j + 5];
        const hd = buf[j + 6];
        const px = ox - buf[j + 1];
        const pz = oz - buf[j + 2];
        const lx = c * px - sn * pz;
        const lz = sn * px + c * pz;
        const ldx = c * dx - sn * dz;
        const ldz = sn * dx + c * dz;
        let t0 = 0;
        let t1 = 400;
        hit = true;
        if (Math.abs(ldx) < 1e-8) {
          if (lx < -hw || lx > hw) hit = false;
        } else {
          let a = (-hw - lx) / ldx;
          let b = (hw - lx) / ldx;
          if (a > b) { const t = a; a = b; b = t; }
          t0 = Math.max(t0, a);
          t1 = Math.min(t1, b);
          if (t0 > t1) hit = false;
        }
        if (hit) {
          const y0 = buf[j + 7];
          const y1 = buf[j + 8];
          if (Math.abs(dy) < 1e-8) {
            if (oy < y0 || oy > y1) hit = false;
          } else {
            let a = (y0 - oy) / dy;
            let b = (y1 - oy) / dy;
            if (a > b) { const t = a; a = b; b = t; }
            t0 = Math.max(t0, a);
            t1 = Math.min(t1, b);
            if (t0 > t1) hit = false;
          }
        }
        if (hit) {
          if (Math.abs(ldz) < 1e-8) {
            if (lz < -hd || lz > hd) hit = false;
          } else {
            let a = (-hd - lz) / ldz;
            let b = (hd - lz) / ldz;
            if (a > b) { const t = a; a = b; b = t; }
            t0 = Math.max(t0, a);
            t1 = Math.min(t1, b);
            if (t0 > t1) hit = false;
          }
        }
      } else {
        const sy = buf[j + 4];
        const r = buf[j + 5];
        const px = ox - buf[j + 1];
        const py = (oy - buf[j + 3]) / sy;
        const pz = oz - buf[j + 2];
        const ddy = dy / sy;
        const a = dx * dx + ddy * ddy + dz * dz;
        const b = px * dx + py * ddy + pz * dz;
        const cc = px * px + py * py + pz * pz - r * r;
        const disc = b * b - a * cc;
        hit = disc >= 0 && (-b + Math.sqrt(disc)) / a > 0;
      }
      if (hit) {
        T *= buf[j + 9];
        if (T < 0.01) return 0;
      }
    }
    return T;
  }

  function collectRayOcc(
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    pad: number,
    out: Occluder[]
  ): Occluder[] {
    out.length = 0;
    const occ = getOcc();
    for (let i = 0; i < occ.length; i++) {
      const o: any = occ[i];
      let ocy: number;
      let br: number;
      if (o.type === 'box') {
        if (o._y0 !== o.y0 || o._y1 !== o.y1) {
          o._y0 = o.y0;
          o._y1 = o.y1;
          o._cy = (o.y0 + o.y1) * 0.5;
          const hy = (o.y1 - o.y0) * 0.5;
          o._br = Math.sqrt(o.hw * o.hw + hy * hy + o.hd * o.hd);
        }
        ocy = o._cy;
        br = o._br;
      } else {
        ocy = o.y;
        br = o._br || (o._br = o.r * Math.max(1, Math.abs(o.sy)));
      }
      const rm = br + pad;
      const rx = o.x - cx;
      const ry = ocy - cy;
      const rz = o.z - cz;
      const proj = rx * dx + ry * dy + rz * dz;
      if (proj < -rm) continue;
      const ex = rx - proj * dx;
      const ey = ry - proj * dy;
      const ez = rz - proj * dz;
      if (ex * ex + ey * ey + ez * ez <= rm * rm) out.push(o);
    }
    return out;
  }

  function sunExposure(p: Vector3): number {
    const up = sunUp();
    if (up <= 0) return 0;
    let s = 0;
    for (let i = 0; i < SAMPLES.length; i++) {
      const [a, b, c] = SAMPLES[i];
      s += transmit(p.x + a, p.y + b, p.z + c);
    }
    return (s / SAMPLES.length) * up;
  }

  function nearLamp(p: Vector3): LampEntry | null {
    const lamps = getLamps();
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      if (Vector3.Distance(p, l.pos) < l.r) return l;
    }
    return null;
  }

  return {
    sunDir,
    sunUp,
    transmit,
    transmitList,
    transmitPacked,
    collectRayOcc,
    sunExposure,
    nearLamp,
    rayBox,
    raySph,
  };
}
