// M3 pass 1: stylized village architecture dressing (visual only).
// Every piece here hugs the existing greybox building / terrace volumes from levels/village/level.json, so the gameplay
// colliders, the occluders the light sampler reads, and the shadow-casting greybox boxes stay exactly as they were.
// Nothing here is a collider, nothing casts shadows, nothing is pickable, and no light is added (8-light cap).
// Pieces are merged per material, so the whole dressing costs about one draw call per material.
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export interface ArtBox { id: string; x: number; z: number; w: number; h: number; d: number; yaw?: number; surface?: string }
type Face = '+x' | '-x' | '+z' | '-z';

const PAL: Record<string, [string, number]> = {
  stone: ['#b2a48f', 0.26], plaster2: ['#f0dcc0', 0.34], plaster3: ['#e3d6c9', 0.32], timber: ['#7a5a40', 0.22],
  trim: ['#e8dcc5', 0.32], shutter: ['#7f9c8c', 0.26], shutterB: ['#8296aa', 0.26], glassDark: ['#3e4854', 0.14],
  door: ['#6b4a35', 0.2], iron: ['#4c5157', 0.16], clothA: ['#efe0bf', 0.38], clothB: ['#c98b6b', 0.32], rope: ['#bba27a', 0.3],
  bronze: ['#a88a55', 0.3], slate: ['#8a8790', 0.24],
};

/** Sample terrain height across a building's center, 4 corners, and 4 edge midpoints (handles rotated footprints). */
export function footprintGroundRange(b: ArtBox, gAt: (x: number, z: number) => number): { centerY: number; minY: number; maxY: number } {
  const cy = gAt(b.x, b.z);
  const yaw = b.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const hw = b.w * 0.5, hd = b.d * 0.5;
  let minY = cy, maxY = cy;
  for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd], [0, -hd], [0, hd], [-hw, 0], [hw, 0]]) {
    const wx = b.x + lx * c - lz * s, wz = b.z + lx * s + lz * c;
    const gy = gAt(wx, wz);
    if (gy < minY) minY = gy;
    if (gy > maxY) maxY = gy;
  }
  return { centerY: cy, minY, maxY };
}

export function buildVillageArt(scene: Scene, OX: number, OZ: number, gAt: (x: number, z: number) => number, boxes: ArtBox[]): Mesh[] {
  const bins: Record<string, Mesh[]> = {};
  const add = (k: string, m: Mesh) => { (bins[k] ||= []).push(m); return m; };
  let n = 0;
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => {
    const m = MeshBuilder.CreateBox('va' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.y = ry; return add(k, m);
  };
  const cyl = (k: string, x: number, y: number, z: number, dia: number, h: number, tess = 10, rx = 0, rz = 0, ry = 0, dTop?: number) => {
    const m = MeshBuilder.CreateCylinder('va' + n++, { diameter: dTop === undefined ? dia : undefined, diameterTop: dTop, diameterBottom: dTop === undefined ? undefined : dia, height: h, tessellation: tess }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m);
  };
  // Surface-mounted panel laid cleanly proud of box b's face (mobile-safe depth separation, zero coplanar faces):
  // out = center distance off the wall face; back face sits at (out - th/2), which is always >= +0.04 m off the wall.
  const panelPos = (b: ArtBox, f: Face, u: number, out: number): [number, number] => {
    if (f === '+x' || f === '-x') {
      const s = f === '+x' ? 1 : -1;
      return [b.x + s * (b.w / 2 + out), b.z + u];
    }
    const s = f === '+z' ? 1 : -1;
    return [b.x + u, b.z + s * (b.d / 2 + out)];
  };
  const panel = (k: string, b: ArtBox, f: Face, u: number, v: number, pw: number, ph: number, out: number, th = 0.06) => {
    const y0 = gAt(b.x, b.z);
    const [wx, wz] = panelPos(b, f, u, out);
    if (f === '+x' || f === '-x') return box(k, wx, y0 + v, wz, th, ph, pw);
    return box(k, wx, y0 + v, wz, pw, ph, th);
  };
  const faceLen = (b: ArtBox, f: Face) => (f === '+x' || f === '-x' ? b.d : b.w);

  // Shuttered window with strict non-overlapping depth layers (mobile 16/24-bit depth buffer safe):
  // wall=0.00 -> trim back=0.06..front=0.12 -> glass back=0.125..front=0.165 -> mullion back=0.17..front=0.20;
  // shutters sit outside the trim at u +/- 0.88 (back=0.10..front=0.16). Skips windows that would be buried in hillside.
  const window_ = (b: ArtBox, f: Face, u: number, v: number, sh: string) => {
    const y0 = gAt(b.x, b.z);
    const [wx, wz] = panelPos(b, f, u, 0.15);
    const gFace = gAt(wx, wz);
    const sillY = y0 + v - 0.82;
    if (sillY < gFace + 0.25) return; // never bury a first-floor window into an uphill slope
    panel('trim', b, f, u, v, 1.26, 1.46, 0.09, 0.06);
    panel('glassDark', b, f, u, v, 0.94, 1.14, 0.145, 0.04);
    panel('trim', b, f, u, v, 0.08, 1.14, 0.185, 0.03); // vertical mullion
    panel('trim', b, f, u, v, 0.94, 0.07, 0.185, 0.03); // horizontal muntin
    panel('trim', b, f, u, v - 0.78, 1.48, 0.14, 0.17, 0.22); // sill
    panel(sh, b, f, u - 0.88, v, 0.42, 1.22, 0.13, 0.05);
    panel(sh, b, f, u + 0.88, v, 0.42, 1.22, 0.13, 0.05);
  };
  const door = (b: ArtBox, f: Face, u: number) => {
    const y0 = gAt(b.x, b.z);
    const [wx, wz] = panelPos(b, f, u, 0.2);
    const gFace = gAt(wx, wz);
    if (y0 + 0.1 < gFace - 0.8) return;
    panel('trim', b, f, u, 1.15, 1.46, 2.34, 0.09, 0.06);
    panel('door', b, f, u, 1.05, 1.12, 2.06, 0.145, 0.05);
    panel('timber', b, f, u, 2.26, 1.66, 0.22, 0.18, 0.16);
    // grounded stone threshold step down to local grade
    const stepTop = y0 + 0.12, stepBot = Math.min(gFace - 0.6, y0 - 0.6);
    const stepH = Math.max(0.2, stepTop - stepBot);
    panel('stone', b, f, u, (stepTop + stepBot) * 0.5 - y0, 1.7, stepH, 0.32, 0.62);
  };

  // Full 4-sided solid stone masonry retaining foundation extending down to minCornerY - 2.2 m (never floats on slopes!)
  // plus proud timber framing and corner posts.
  const foundation = (b: ArtBox, topOffset = 0.68, pad = 0.34) => {
    const { centerY: y0, minY } = footprintGroundRange(b, gAt);
    const bot = minY - 2.2;
    const top = y0 + topOffset;
    const fh = Math.max(0.8, top - bot);
    box('stone', b.x, bot + fh * 0.5, b.z, b.w + pad, fh, b.d + pad);
    // carved stone water-table coping ledge around the top of the foundation
    box('trim', b.x, top + 0.07, b.z, b.w + pad + 0.12, 0.14, b.d + pad + 0.12);
  };

  const frame = (b: ArtBox, opts: { plinth?: boolean; mid?: boolean; posts?: boolean }) => {
    const y0 = gAt(b.x, b.z);
    if (opts.plinth !== false) foundation(b, 0.65, 0.32);
    const bands = [b.h - 0.14, ...(opts.mid !== false ? [Math.min(b.h * 0.55, 3.0)] : [])];
    for (const v of bands) {
      box('timber', b.x, y0 + v, b.z + b.d / 2 + 0.09, b.w + 0.28, 0.22, 0.12);
      box('timber', b.x, y0 + v, b.z - b.d / 2 - 0.09, b.w + 0.28, 0.22, 0.12);
      box('timber', b.x + b.w / 2 + 0.09, y0 + v, b.z, 0.12, 0.22, b.d + 0.28);
      box('timber', b.x - b.w / 2 - 0.09, y0 + v, b.z, 0.12, 0.22, b.d + 0.28);
    }
    if (opts.posts !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('timber', b.x + sx * (b.w / 2 + 0.05), y0 + b.h / 2, b.z + sz * (b.d / 2 + 0.05), 0.28, b.h, 0.28);
  };
  const windowsOn = (b: ArtBox, f: Face, v: number, sh: string, skipU?: number) => {
    const L = faceLen(b, f), cnt = Math.max(1, Math.floor(L / 2.8));
    for (let i = 0; i < cnt; i++) { const u = -L / 2 + (L / cnt) * (i + 0.5); if (skipU !== undefined && Math.abs(u - skipU) < 1.2) continue; window_(b, f, u, v, sh); }
  };
  const by = Object.fromEntries(boxes.map((b) => [b.id, b]));

  // cottages: 4-sided hillside stone foundation + proud timber frame + door toward lane (+x) + non-buried shuttered windows + chimney
  for (const id of ['cottageA', 'cottageB']) {
    const b = by[id]; if (!b) continue; const y0 = gAt(b.x, b.z);
    frame(b, {});
    door(b, '+x', 0);
    windowsOn(b, '+x', 3.6, id === 'cottageA' ? 'shutter' : 'shutterB');
    for (const f of ['+z', '-z'] as Face[]) {
      windowsOn(b, f, 3.55, id === 'cottageA' ? 'shutter' : 'shutterB');
      windowsOn(b, f, 1.65, id === 'cottageA' ? 'shutter' : 'shutterB');
    }
    windowsOn(b, '-x', 3.55, 'shutter');
    window_(b, '+x', -2.35, 1.65, 'shutterB'); window_(b, '+x', 2.35, 1.65, 'shutterB');
    box('stone', b.x - b.w * 0.22, y0 + b.h + 1.4, b.z - b.d * 0.22, 0.72, 2.8, 0.72); // chimney
    box('slate', b.x - b.w * 0.22, y0 + b.h + 2.85, b.z - b.d * 0.22, 0.88, 0.14, 0.88);
  }
  // mill (P1): Paul likes the windmill design! Keep it intact, anchor it deeply into the steep hillside with a tall
  // 4-sided stone masonry retaining cellar down to minCornerY - 2.2 m, and give windows/doors proud mobile-safe depth offsets.
  {
    const b = by.mill; if (b) {
      const y0 = gAt(b.x, b.z);
      frame(b, { mid: true, posts: false });
      for (const v of [2.2, 4.4, 6.6]) {
        box('stone', b.x, y0 + v, b.z + b.d / 2 + 0.08, b.w + 0.2, 0.14, 0.12);
        box('stone', b.x, y0 + v, b.z - b.d / 2 - 0.08, b.w + 0.2, 0.14, 0.12);
        box('stone', b.x + b.w / 2 + 0.08, y0 + v, b.z, 0.12, 0.14, b.d + 0.2);
        box('stone', b.x - b.w / 2 - 0.08, y0 + v, b.z, 0.12, 0.14, b.d + 0.2);
      }
      door(b, '+x', 0);
      window_(b, '+x', 0, 5.4, 'shutter');
      window_(b, '-z', 0, 4.1, 'shutter');
      window_(b, '+z', 0, 5.4, 'shutterB');
      cyl('bronze', b.x, y0 + 7.2, b.z - b.d / 2 - 0.35, 0.9, 0.5, 12, Math.PI / 2);
    }
  }
  // greenhouse (P2): grounded 4-sided stone foundation + iron ribs and sills on the glass box
  {
    const b = by.greenhouse; if (b) {
      const y0 = gAt(b.x, b.z);
      foundation(b, 0.5, 0.3);
      for (let i = 0; i <= 6; i++) {
        const z = b.z - b.d / 2 + (b.d / 6) * i;
        for (const sx of [-1, 1]) box('iron', b.x + sx * (b.w / 2 + 0.06), y0 + b.h / 2, z, 0.1, b.h, 0.1);
        box('iron', b.x, y0 + b.h + 0.06, z, b.w + 0.14, 0.08, 0.1);
      }
      for (let i = 1; i < 4; i++) { const x = b.x - b.w / 2 + (b.w / 4) * i; for (const sz of [-1, 1]) box('iron', x, y0 + b.h / 2, b.z + sz * (b.d / 2 + 0.06), 0.1, b.h, 0.1); }
      for (const sx of [-1, 1]) box('iron', b.x + sx * (b.w / 2 + 0.06), y0 + b.h * 0.5, b.z, 0.08, 0.08, b.d);
    }
  }
  // market stalls (P3): grounded 4-sided plinth, counters, posts and a proud striped valance on the lane side
  for (const id of ['stallW', 'stallE']) {
    const b = by[id]; if (!b) continue; const y0 = gAt(b.x, b.z); const f: Face = b.x < 0 ? '+x' : '-x';
    frame(b, { mid: false });
    const s = f === '+x' ? 1 : -1;
    box('timber', b.x + s * (b.w / 2 + 0.4), y0 + 0.5, b.z, 0.62, 1.0, b.d * 0.85);
    box('trim', b.x + s * (b.w / 2 + 0.42), y0 + 1.03, b.z, 0.74, 0.08, b.d * 0.9);
    const stripes = 8;
    for (let i = 0; i < stripes; i++) panel(i % 2 ? 'clothB' : 'clothA', b, f, -b.d / 2 + (b.d / stripes) * (i + 0.5), b.h - 0.35, b.d / stripes, 0.6, 0.11, 0.06);
    for (let i = 0; i < 3; i++) cyl(i % 2 ? 'clothB' : 'clothA', b.x + s * (b.w / 2 + 0.36), y0 + 1.25, b.z - 1.1 + i * 1.1, 0.32, 0.36, 8);
  }
  // bell tower (P4): grounded 4-sided stone foundation, stone courses, sundial, open belfry with proud trim & bronze bell
  {
    const b = by.bellTower; if (b) {
      const y0 = gAt(b.x, b.z);
      foundation(b, 0.85, 0.4);
      for (const v of [6, 12, 13.2, b.h - 0.15]) box('trim', b.x, y0 + v, b.z, b.w + 0.32, 0.24, b.d + 0.32);
      for (const f of ['+x', '-x', '+z', '-z'] as Face[]) {
        panel('glassDark', b, f, 0, 15.4, 1.6, 2.4, 0.11, 0.06);
        const yA = y0 + 16.6;
        const c = f === '+x' || f === '-x';
        const sgn = f === '+x' || f === '+z' ? 1 : -1;
        const px = c ? b.x + sgn * (b.w / 2 + 0.11) : b.x, pz = c ? b.z : b.z + sgn * (b.d / 2 + 0.11);
        cyl('glassDark', px, yA, pz, 1.6, 0.06, 14, c ? 0 : Math.PI / 2, c ? Math.PI / 2 : 0);
        panel('trim', b, f, -0.92, 15.6, 0.22, 2.8, 0.15, 0.08); panel('trim', b, f, 0.92, 15.6, 0.22, 2.8, 0.15, 0.08);
        windowsOn(b, f, 8.5, 'shutterB');
      }
      // sundial on the lane face (-x)
      cyl('trim', b.x - b.w / 2 - 0.12, y0 + 10.2, b.z, 2.2, 0.1, 24, 0, Math.PI / 2);
      for (let k = 0; k < 9; k++) { const q = Math.PI * (k / 8); box('timber', b.x - b.w / 2 - 0.19, y0 + 10.2 - Math.sin(q) * 0.8, b.z + Math.cos(q) * 0.8, 0.05, 0.22, 0.06).rotation.x = q + Math.PI / 2; }
      box('bronze', b.x - b.w / 2 - 0.42, y0 + 10.2, b.z, 0.5, 0.06, 0.06);
      cyl('bronze', b.x, y0 + 15.2, b.z, 1.1, 1.2, 12, 0, 0, 0, 0.6);
    }
  }
  // Weaver's Row (east block): solid grounded 4-sided stone foundation (all facade bays, doors, windows and gables are
  // owned exclusively by village-overhaul.ts so zero duplicate panels z-fight on mobile).
  {
    const b = by.rowHousesE; if (b) {
      foundation(b, 0.55, 0.24);
    }
  }
  // orchard wall (west): coping stones on the wall top (east lane bays & south return corner are owned by village-overhaul.ts)
  {
    const b = by.orchardWallW; if (b) {
      const y0 = gAt(b.x, b.z);
      box('slate', b.x + b.w / 2 - 0.4, y0 + b.h + 0.1, b.z, 1.1, 0.18, b.d + 0.2);
    }
  }
  // great tree (P6): timber rim boards on each root terrace and a low rope rail on the outer edge only (never across a
  // jump edge); trunk bands of rope. The terraces keep their exact boxes and heights.
  {
    const t = by.greatTreeTrunk;
    for (const b of boxes.filter((q) => /^rootTerrace/.test(q.id))) {
      const y0 = gAt(b.x, b.z), top = y0 + b.h;
      box('timber', b.x, top - 0.1, b.z + b.d / 2 + 0.06, b.w + 0.22, 0.22, 0.1);
      box('timber', b.x, top - 0.1, b.z - b.d / 2 - 0.06, b.w + 0.22, 0.22, 0.1);
      box('timber', b.x + b.w / 2 + 0.06, top - 0.1, b.z, 0.1, 0.22, b.d + 0.22);
      box('timber', b.x - b.w / 2 - 0.06, top - 0.1, b.z, 0.1, 0.22, b.d + 0.22);
      for (let i = 1; i < 5; i++) box('timber', b.x - b.w / 2 + (b.w / 5) * i, top + 0.012, b.z, 0.04, 0.016, b.d - 0.1);
      if (t) {
        const dx = b.x - t.x, dz = b.z - t.z;
        const f: Face = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? '+x' : '-x') : (dz > 0 ? '+z' : '-z');
        const c = f === '+x' || f === '-x', sgn = f === '+x' || f === '+z' ? 1 : -1;
        const ox = c ? b.x + sgn * (b.w / 2 + 0.04) : b.x, oz = c ? b.z : b.z + sgn * (b.d / 2 + 0.04);
        for (const u of [-1.8, 0, 1.8]) box('timber', ox + (c ? 0 : u), top + 0.45, oz + (c ? u : 0), 0.14, 0.9, 0.14);
        box('rope', ox, top + 0.8, oz, c ? 0.08 : 3.7, 0.08, c ? 3.7 : 0.08);
      }
    }
    if (t) {
      const y0 = gAt(t.x, t.z);
      for (const v of [2.5, 5.5, 8.2]) cyl('rope', t.x, y0 + v, t.z, t.w * 1.18, 0.24, 14);
    }
  }

  const out: Mesh[] = [];
  for (const [k, list] of Object.entries(bins)) {
    const merged = Mesh.MergeMeshes(list, true, true);
    if (!merged) continue;
    merged.name = 'VillageArt_' + k;
    const [hex, e] = PAL[k] ?? ['#ff00ff', 0.3];
    const mt = new StandardMaterial('VillageArt_' + k, scene);
    const c = Color3.FromHexString(hex);
    mt.diffuseColor = c.scale(0.8); mt.emissiveColor = c.scale(e); mt.specularColor = Color3.Black();
    merged.material = mt; merged.isPickable = false; merged.receiveShadows = true; merged.freezeWorldMatrix();
    out.push(merged);
  }
  return out;
}
