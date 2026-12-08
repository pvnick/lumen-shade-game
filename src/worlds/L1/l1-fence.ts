// Phone pass item 7: brown wooden fence along both long sides of the Level 1 play space.
// It follows the walkable polygon (the east and west chains, every jog included) just outside its edge,
// so Foto's body touches the rails exactly where the walkable clamp already stops him. Each fence run
// also gets a tall thin collider (no sun occlusion, no camera push) so it is solid at any jump height.
// Visual only for light: the fence casts no sun shadow (it is not a shade occluder, so it must not draw shade).
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { boxGeo, vdToMesh } from '../../engine/geometry.js';
import type { EngineKit, WorldInstance } from '../../types/index.js';

export const FENCE_OFFSET = 0.16; // metres outside the walkable edge (rail centre line)
export const FENCE_HEIGHT = 1.15; // visual post height
export const FENCE_COLLIDER_H = 40; // collider height: no jump/double-jump/sprint-jump arc can clear it
const POST_STEP = 2.4;

type V2 = [number, number];

/** East and west side chains of a walkable polygon: drops the south edge (min z) and north edge (max z). */
export function fenceChains(poly: V2[]): V2[][] {
  const zs = poly.map((p) => p[1]);
  const zMin = Math.min(...zs);
  const zMax = Math.max(...zs);
  const n = poly.length;
  const isEnd = (a: V2, b: V2) => (a[1] === zMin && b[1] === zMin) || (a[1] === zMax && b[1] === zMax);
  // Find the end edges, then walk the two chains between them
  const ends: number[] = [];
  for (let i = 0; i < n; i++) if (isEnd(poly[i], poly[(i + 1) % n])) ends.push(i);
  if (ends.length !== 2) return [poly.slice()];
  const chain = (from: number, to: number): V2[] => {
    const out: V2[] = [];
    for (let i = (from + 1) % n; ; i = (i + 1) % n) {
      out.push(poly[i]);
      if (i === to) break;
    }
    return out;
  };
  return [chain(ends[0], ends[1]), chain(ends[1], ends[0])];
}

/** Polygon winding sign (+1 CCW in x/z) so outward normals point away from the play space. */
function winding(poly: V2[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a >= 0 ? 1 : -1;
}

export interface FenceInfo {
  chains: V2[][]; // local x/z rail lines (offset outside the walkable edge)
  posts: number;
  hiddenSpans: number; // spans left out because they run inside hedgerows / gate walls
  rails: number;
  colliders: number;
}

export function buildL1Fence(
  K: EngineKit,
  w: WorldInstance,
  poly: V2[],
  origin: { OX: number; OZ: number },
  gAt: (lx: number, lz: number) => number
): FenceInfo {
  const { OX, OZ } = origin;
  const scene = K.scene;
  const wind = winding(poly);
  const outN = (a: V2, b: V2): V2 => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    // for CCW polygons the outward normal of edge a->b is (dz, -dx)
    return [(dz / l) * wind, (-dx / l) * wind];
  };

  const wood = K.M(0x6e4527, { roughness: 0.92 });
  const woodDark = K.M(0x553419, { roughness: 0.95 });
  const postMesh = vdToMesh('L1FencePost', boxGeo(1, 1, 1), woodDark, scene) as Mesh;
  const railMesh = vdToMesh('L1FenceRail', boxGeo(1, 1, 1), wood, scene) as Mesh;
  for (const m of [postMesh, railMesh]) {
    m.receiveShadows = true;
    m.isPickable = false;
    m.parent = (w as any).group || (K as any).root || null;
  }

  const postM: Matrix[] = [];
  const railM: Matrix[] = [];
  const up = new Vector3(0, 1, 0);
  const chainsOut: V2[][] = [];
  let colliders = 0;

  const addPost = (x: number, z: number, y: number, h = FENCE_HEIGHT, s = 0.15) => {
    postM.push(Matrix.Compose(new Vector3(s, h, s), Quaternion.Identity(), new Vector3(OX + x, y + h / 2 - 0.08, OZ + z)));
  };
  // Spans that run inside an existing tall solid (hedgerow bushes, gate walls) are left out so the
  // fence never pokes through them; the walkable clamp + fence collider still hold the line there.
  const solids = ((K as any).boxes || []).filter((b: any) => !b.water && !b.gap && b.y1 - b.y0 >= 1.2 && b.id !== 'l1Fence');
  const inSolid = (lx: number, lz: number): boolean => {
    const x = OX + lx;
    const z = OZ + lz;
    for (const b of solids) {
      const px = x - b.x;
      const pz = z - b.z;
      const bx = b.c * px - b.s * pz;
      const bz = b.s * px + b.c * pz;
      if (Math.abs(bx) <= b.hw + 0.1 && Math.abs(bz) <= b.hd + 0.1) return true;
    }
    return false;
  };
  let skipped = 0;
  const addRail = (ax: number, az: number, ay: number, bx: number, bz: number, by: number, hgt: number) => {
    const a = new Vector3(OX + ax, ay + hgt, OZ + az);
    const b = new Vector3(OX + bx, by + hgt, OZ + bz);
    const d = b.subtract(a);
    const len = d.length();
    if (len < 0.05) return;
    const x1 = d.scale(1 / len);
    let z1 = Vector3.Cross(x1, up);
    if (z1.lengthSquared() < 1e-6) z1 = new Vector3(0, 0, 1);
    z1.normalize();
    const y1 = Vector3.Cross(z1, x1).normalize();
    const q = Quaternion.RotationQuaternionFromAxis(x1, y1, z1);
    const mid = a.add(b).scale(0.5);
    railM.push(Matrix.Compose(new Vector3(len + 0.1, 0.11, 0.06), q, mid));
  };

  for (const chain of fenceChains(poly)) {
    // Offset each vertex outward along the mitred normal of its two neighbouring edges
    const pts: V2[] = chain.map((p, i) => {
      const prev = chain[i - 1];
      const next = chain[i + 1];
      const n1 = prev ? outN(prev, p) : null;
      const n2 = next ? outN(p, next) : null;
      let nx = (n1 ? n1[0] : 0) + (n2 ? n2[0] : 0);
      let nz = (n1 ? n1[1] : 0) + (n2 ? n2[1] : 0);
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl;
      nz /= nl;
      const ref = n1 || n2 || [0, 0];
      const cosH = Math.max(0.5, nx * ref[0] + nz * ref[1]);
      const off = FENCE_OFFSET / cosH;
      return [p[0] + nx * off, p[1] + nz * off];
    });
    chainsOut.push(pts);
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(len / POST_STEP));
      let px = ax;
      let pz = az;
      let py = gAt(ax, az);
      if (i === 0) addPost(ax, az, py, FENCE_HEIGHT + 0.12, 0.2); // end post
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const qx = ax + (bx - ax) * t;
        const qz = az + (bz - az) * t;
        const qy = gAt(qx, qz);
        const corner = s === steps;
        if (inSolid((px + qx) / 2, (pz + qz) / 2)) {
          skipped++;
        } else {
          if (!inSolid(qx, qz)) addPost(qx, qz, qy, corner ? FENCE_HEIGHT + 0.08 : FENCE_HEIGHT, corner ? 0.18 : 0.15);
          addRail(px, pz, py, qx, qz, qy, 0.42);
          addRail(px, pz, py, qx, qz, qy, 0.86);
        }
        px = qx;
        pz = qz;
        py = qy;
      }
      // Solid collider along this run: thin, very tall, rotated to the run, no shade, no camera push
      const cx = (ax + bx) / 2;
      const cz = (az + bz) / 2;
      const yaw = Math.atan2(bx - ax, bz - az);
      const y0 = Math.min(gAt(ax, az), gAt(bx, bz), gAt(cx, cz)) - 2;
      K.colBox(OX + cx, y0, OZ + cz, 0.22, FENCE_COLLIDER_H, len + 0.3, yaw, {
        occlude: false,
        noCam: true,
        id: 'l1Fence',
      });
      colliders++;
    }
  }
  const toBuf = (ms: Matrix[]) => {
    const buf = new Float32Array(ms.length * 16);
    ms.forEach((m, i) => m.copyToArray(buf, i * 16));
    return buf;
  };
  postMesh.thinInstanceSetBuffer('matrix', toBuf(postM), 16, true);
  railMesh.thinInstanceSetBuffer('matrix', toBuf(railM), 16, true);
  // Thin-instance bounds must cover the instances (the template box sits at the world origin, far from OX)
  postMesh.thinInstanceRefreshBoundingInfo(false);
  railMesh.thinInstanceRefreshBoundingInfo(false);
  (w as any).fence = { chains: chainsOut, posts: postM.length, rails: railM.length, colliders, hiddenSpans: skipped } as FenceInfo;
  return (w as any).fence;
}

