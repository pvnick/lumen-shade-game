// Set dressing for the two OPEN ends of the Level 1 side fences (Paul, Dec 2026). Visual only: no colliders, no
// shade occluders, no shadow casters, so collision, gameplay, the solver and the fence checks are untouched.
//  - South end (z = 0, behind Foto's start): a worn trail running back out of the valley that fades into soft dawn
//    mist, a mossy stone marker beside it, and faint glowing motes / footprints trailing in.
//  - North end (z = 264, past First Bloom): the path continues past the meadow through a small timber archway with a
//    signpost, toward distant pastel village rooftops with chimney smoke and warm lantern glow in the haze.
import { Color3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import {
  boxGeo, coneVD, cylVD, icoVD, mergeGeos, rotateYVD, rotateZVD, scaleVD, translateVD, vdToMesh, withColor,
} from '../../engine/geometry.js';
import { hexToLinearColor3 } from '../../core/math.js';
import type { EngineKit, WorldInstance } from '../../types/index.js';

type GAt = (lx: number, lz: number) => number;
const HAZE = 0xe9dcc2; // soft dawn mist / haze colour the far dressing fades into

/** Ground-hugging ribbon (two vertices per cross-section) with vertex colours for a fade along its length. */
function ribbon(pts: { x: number; z: number; hw: number; y: number; col: number; k: number }[]): VertexData {
  const pos: number[] = [], idx: number[] = [], col: number[] = [];
  pts.forEach((p) => {
    pos.push(p.x - p.hw, p.y, p.z, p.x + p.hw, p.y, p.z);
    const c = hexToLinearColor3(p.col);
    const h = hexToLinearColor3(HAZE);
    for (let s = 0; s < 2; s++) col.push(c.r + (h.r - c.r) * p.k, c.g + (h.g - c.g) * p.k, c.b + (h.b - c.b) * p.k, 1);
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    // Front face up (counter-clockwise seen from above), whichever way the ribbon runs along z
    if (pts[i + 1].z >= pts[i].z) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.colors = col;
  const n: number[] = [];
  VertexData.ComputeNormals(pos, idx, n);
  vd.normals = n;
  return vd;
}

function paint(vd: VertexData, hex: number, tint = 1): VertexData {
  const c = hexToLinearColor3(hex);
  return withColor(vd, (_p, n, out) => {
    const up = 0.78 + 0.22 * Math.max(0, n.y);
    out.set(c.r * up * tint, c.g * up * tint, c.b * up * tint);
  });
}

/** Cottage: pastel plaster box, gabled roof prism, chimney. Local space, then placed. */
function cottage(cx: number, cz: number, gy: number, w: number, d: number, h: number, yaw: number, wall: number, roof: number) {
  const parts: VertexData[] = [];
  const body = boxGeo(w, h, d);
  translateVD(body, 0, h / 2, 0);
  parts.push(paint(body, wall));
  const rh = h * 0.7;
  // gable prism: ridge along z
  const hw = w / 2 + 0.3, hd = d / 2 + 0.35;
  const v = [
    -hw, h, -hd, hw, h, -hd, 0, h + rh, -hd,
    -hw, h, hd, hw, h, hd, 0, h + rh, hd,
  ];
  const idx = [
    0, 2, 1, 3, 4, 5, // gable ends
    0, 3, 5, 0, 5, 2, // left slope
    1, 2, 5, 1, 5, 4, // right slope
    0, 1, 4, 0, 4, 3, // underside
  ];
  const prism = new VertexData();
  prism.positions = v;
  prism.indices = idx;
  const n: number[] = [];
  VertexData.ComputeNormals(v, idx, n);
  prism.normals = n;
  parts.push(paint(prism, roof));
  const chim = boxGeo(0.5, 1.4, 0.5);
  translateVD(chim, w * 0.24, h + rh * 0.8, -d * 0.1);
  parts.push(paint(chim, 0xb9a08c));
  for (const p of parts) {
    rotateYVD(p, yaw);
    translateVD(p, cx, gy, cz);
  }
  const lx = w * 0.24, lz = -d * 0.1;
  const chimneyTop: [number, number, number] = [cx + Math.cos(yaw) * lx + Math.sin(yaw) * lz, gy + h + rh * 0.8 + 0.7, cz - Math.sin(yaw) * lx + Math.cos(yaw) * lz];
  return { parts, chimneyTop };
}

let glowTex: DynamicTexture | null = null;
function softGlowTexture(scene: Scene): DynamicTexture {
  if (glowTex && glowTex.getScene() === scene) return glowTex;
  const t = new DynamicTexture('L1EndsSoftGlow', { width: 64, height: 64 }, scene, false);
  const c = t.getContext() as CanvasRenderingContext2D;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.clearRect(0, 0, 64, 64);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  t.hasAlpha = true;
  t.update();
  glowTex = t;
  return t;
}

/** Upright quad in the xy plane with 0..1 UVs (for the soft radial glow texture), visible from both sides. */
function glowQuad(s: number): VertexData {
  const q = new VertexData();
  q.positions = [-s, -s, 0, s, -s, 0, s, s, 0, -s, s, 0];
  q.indices = [0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3];
  q.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
  q.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  return q;
}

function emissiveMat(K: EngineKit, name: string, hex: number, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, K.scene);
  const c = hexToLinearColor3(hex);
  m.emissiveColor = new Color3(c.r, c.g, c.b);
  m.disableLighting = true;
  m.alpha = alpha;
  m.fogEnabled = true;
  return m;
}

export function buildL1EndDressing(K: EngineKit, w: WorldInstance, origin: { OX: number; OZ: number }, gAt: GAt) {
  const { OX, OZ } = origin;
  const scene = K.scene;
  const group = new TransformNode('L1EndDressing', scene);
  group.parent = w.group;
  const vcMat = new StandardMaterial('L1EndsVertexColor', scene);
  vcMat.diffuseColor = Color3.White();
  vcMat.specularColor = Color3.Black();
  // Unlit pastel: the dressing stays readable in Anti-Sun twilight instead of going black in shade
  vcMat.emissiveColor = new Color3(0.95, 0.92, 0.88);
  vcMat.disableLighting = true;
  const add = (name: string, parts: VertexData[], mat = vcMat) => {
    const m = vdToMesh(name, parts.length === 1 ? parts[0] : mergeGeos(parts), mat, scene) as Mesh;
    m.parent = group;
    m.isPickable = false;
    m.receiveShadows = false;
    m.useVertexColors = true;
    return m;
  };
  const gy = (x: number, z: number) => gAt(x, z);

  // ------------------------------------------------------------------ South end: the trail Foto came in on
  {
    const trail: { x: number; z: number; hw: number; y: number; col: number; k: number }[] = [];
    const zs = [9, 4, 0, -5, -10, -15, -20, -25, -30];
    zs.forEach((z, i) => {
      const x = -4.2 + 0.6 * Math.sin(z * 0.12); // lined up with the footprint trail
      const k = Math.max(0, Math.min(1, (2 - z) / 22)) ** 1.1; // fade into the mist bank behind the start
      trail.push({ x: OX + x, z: OZ + z, hw: 1.3 + 0.2 * Math.sin(i * 1.7), y: gy(x, z) + 0.06, col: 0xcdb085, k: k * 0.95 });
    });
    add('L1SouthTrail', [ribbon(trail)]);

    // Soft dawn mist bank across the south opening: vertical sheet, opaque-ish at the ground fading to nothing upward
    const mist = new VertexData();
    const mp: number[] = [], mc: number[] = [], mi: number[] = [];
    const cols = 14;
    for (let i = 0; i <= cols; i++) {
      const x = -16 + (32 * i) / cols;
      const zb = -24;
      const yb = gy(x, zb) - 0.5;
      mp.push(OX + x, yb, OZ + zb, OX + x, yb + 7.5, OZ + zb);
      const h = hexToLinearColor3(0xf3e6cc);
      const edge = 1 - Math.abs(i / cols - 0.5) * 1.2;
      mc.push(h.r, h.g, h.b, 0.85 * edge, h.r, h.g, h.b, 0.0);
    }
    for (let i = 0; i < cols; i++) {
      const a = i * 2;
      mi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    mist.positions = mp;
    mist.colors = mc;
    mist.indices = mi;
    const mn: number[] = [];
    VertexData.ComputeNormals(mp, mi, mn);
    mist.normals = mn;
    const mistMat = emissiveMat(K, 'L1SouthMistMat', 0xffffff, 1);
    mistMat.fogEnabled = false;
    mistMat.disableDepthWrite = true;
    mistMat.backFaceCulling = false;
    const mistMesh = add('L1SouthMist', [mist], mistMat);
    mistMesh.hasVertexAlpha = true;

    // Footprints trailing in along the trail (pairs, alternating)
    const prints: VertexData[] = [];
    for (let i = 0; i < 9; i++) {
      const z = 6 - i * 2.6;
      const side = i % 2 ? 1 : -1;
      const x = -4.2 + 0.6 * Math.sin(z * 0.12) + side * 0.22;
      const f = icoVD(0.2, 0);
      scaleVD(f, 0.95, 0.12, 2.0);
      translateVD(f, OX + x, gy(x, z) + 0.05, OZ + z);
      const fade = Math.max(0.25, 1 - i * 0.09);
      prints.push(paint(f, 0x8a7355, fade));
    }
    add('L1SouthFootprints', prints);

    // Mossy stone marker beside the trail (outside the walking line, still inside the opening so it reads)
    const mx = -8.0, mz = -2.4, my = gy(mx, mz);
    const stone = icoVD(0.75, 1);
    scaleVD(stone, 1.0, 1.9, 0.75);
    rotateZVD(stone, 0.08);
    translateVD(stone, OX + mx, my + 1.15, OZ + mz);
    const moss = icoVD(0.62, 1);
    scaleVD(moss, 0.82, 0.45, 0.62);
    translateVD(moss, OX + mx, my + 2.15, OZ + mz);
    const base = icoVD(0.5, 0);
    scaleVD(base, 1.4, 0.35, 1.1);
    translateVD(base, OX + mx + 0.5, my + 0.08, OZ + mz + 0.3);
    add('L1SouthMarker', [paint(stone, 0xbdb8aa), paint(moss, 0x93b56a), paint(base, 0xb0ab9e)]);

    // Faint glowing motes drifting in along the trail: one mesh of small crossed quads, additive, no depth write
    const motes: VertexData[] = [];
    let seed = 12345;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 26; i++) {
      const z = 8 - rnd() * 30;
      const x = -4.2 + 0.6 * Math.sin(z * 0.12) + (rnd() - 0.5) * 5;
      const y = gy(x, z) + 0.4 + rnd() * 1.8;
      for (const rot of [0, Math.PI / 2]) {
        const s = 0.09 + rnd() * 0.07;
        const q = glowQuad(s);
        rotateYVD(q, rot);
        translateVD(q, OX + x, y, OZ + z);
        motes.push(paint(q, 0xffe6a8));
      }
    }
    const mm = emissiveMat(K, 'L1SouthMotesMat', 0xffffff, 0.85);
    mm.emissiveTexture = softGlowTexture(scene);
    mm.opacityTexture = softGlowTexture(scene);

    mm.alphaMode = 1; // ALPHA_ADD
    mm.disableDepthWrite = true;
    add('L1SouthMotes', motes, mm);
  }

  // ------------------------------------------------------------------ North end: the way on toward the village
  {
    const path: { x: number; z: number; hw: number; y: number; col: number; k: number }[] = [];
    for (const z of [252, 258, 264, 270, 277, 285, 294, 304]) {
      const x = 1.2 * Math.sin((z - 252) * 0.07);
      const k = Math.max(0, Math.min(1, (z - 266) / 40)) ** 1.2;
      path.push({ x: OX + x, z: OZ + z, hw: 1.3, y: gy(x, z) + 0.035, col: 0xb59a72, k });
    }
    add('L1NorthPath', [ribbon(path)]);

    // Timber archway just past the opening, and a signpost pointing on
    const wood: VertexData[] = [];
    const az = 268.5;
    for (const side of [-1, 1]) {
      const px = side * 3.1;
      const post = boxGeo(0.28, 3.3, 0.28);
      translateVD(post, OX + px, gy(px, az) + 1.65, OZ + az);
      wood.push(paint(post, 0x6e4a2c));
    }
    const beam = boxGeo(7.0, 0.3, 0.32);
    translateVD(beam, OX, gy(0, az) + 3.35, OZ + az);
    wood.push(paint(beam, 0x7a5232));
    const ridge = boxGeo(7.4, 0.18, 0.7);
    translateVD(ridge, OX, gy(0, az) + 3.62, OZ + az);
    wood.push(paint(ridge, 0x5e3c22));
    // signpost on the east side of the path, arrow board pointing north
    const sx = 3.0, sz = 266.2;
    const sp = cylVD(0.07, 0.09, 1.9, 6, false);
    translateVD(sp, OX + sx, gy(sx, sz) + 0.95, OZ + sz);
    wood.push(paint(sp, 0x6a4628));
    const board = boxGeo(1.25, 0.34, 0.06);
    translateVD(board, OX + sx - 0.45, gy(sx, sz) + 1.62, OZ + sz);
    wood.push(paint(board, 0xc9a878));
    const tip = coneVD(0.2, 0.3, 4);
    rotateZVD(tip, Math.PI / 2);
    translateVD(tip, OX + sx - 1.2, gy(sx, sz) + 1.62, OZ + sz);
    wood.push(paint(tip, 0xc9a878));
    add('L1NorthArchSign', wood);

    // Distant pastel village: a few low-poly cottages in the haze beyond the path
    const houses: VertexData[] = [];
    const chimneys: [number, number, number][] = [];
    const specs: [number, number, number, number, number, number, number, number][] = [
      // x, z, w, d, h, yaw, wall, roof
      [-7.5, 292, 5.2, 4.2, 3.0, 0.25, 0xf1dcc8, 0xc98f86],
      [1.5, 300, 6.4, 4.6, 3.4, -0.15, 0xe6d6ee, 0x9d8fb8],
      [10.5, 291, 4.8, 4.0, 2.8, 0.4, 0xf6e6bf, 0xb98a6a],
      [-15, 306, 5.6, 4.4, 3.1, -0.3, 0xdde8f0, 0x8fa3b8],
      [17, 308, 5.0, 4.2, 3.0, 0.1, 0xf3d9d2, 0xb07f8e],
    ];
    for (const [x, z, cw, cd, ch, yaw, wall, roof] of specs) {
      const c = cottage(OX + x, OZ + z, gy(x, Math.min(z, 262)) - 0.3, cw, cd, ch, yaw, wall, roof);
      houses.push(...c.parts);
      chimneys.push(c.chimneyTop);
    }
    add('L1NorthVillage', houses);

    // Chimney smoke: soft stacked puffs (transparent, unlit), drifting up and sideways
    const smoke: VertexData[] = [];
    chimneys.forEach(([cx, cy, cz], ci) => {
      for (let i = 0; i < 5; i++) {
        const p = icoVD(0.45 + i * 0.22, 0);
        translateVD(p, cx + i * 0.35 + ci * 0.05, cy + 0.4 + i * 0.85, cz + i * 0.12);
        smoke.push(paint(p, 0xf2ece4));
      }
    });
    const sm = emissiveMat(K, 'L1NorthSmokeMat', 0xf4eee6, 0.55);

    sm.disableDepthWrite = true;
    add('L1NorthSmoke', smoke, sm);

    // Warm lantern glow at the village: additive glow quads facing south (toward the player)
    const glows: VertexData[] = [];
    const lanternBodies: VertexData[] = [];
    const lanterns: [number, number, number][] = [
      [-5.2, 290.2, 1.9], [3.8, 298.2, 2.1], [8.6, 289.4, 1.7], [-12.6, 304.2, 1.9], [15.2, 306.2, 1.8], [0.4, 272, 2.6],
    ];
    for (const [x, z, h] of lanterns) {
      const s = z < 280 ? 0.9 : 1.8;
      const q = glowQuad(s);
      const y = gy(x, Math.min(z, 262)) + h;
      translateVD(q, OX + x, y, OZ + z);
      glows.push(paint(q, 0xffc46a));
      // small lantern body under the glow
      const lb = boxGeo(0.22, 0.32, 0.22);
      translateVD(lb, OX + x, y, OZ + z);
      lanternBodies.push(paint(lb, 0x5a3c22));
    }
    const gm = emissiveMat(K, 'L1NorthLanternGlowMat', 0xffffff, 0.55);
    gm.alphaMode = 1;
    gm.disableDepthWrite = true;
    gm.backFaceCulling = false;
    gm.emissiveTexture = softGlowTexture(scene);
    gm.opacityTexture = softGlowTexture(scene);
    add('L1NorthLanternGlow', glows, gm);
    add('L1NorthLanterns', lanternBodies);
  }
}
