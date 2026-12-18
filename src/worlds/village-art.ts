// M3 pass 1 + Storybook Craft Polish: stylized village architecture dressing (visual only).
// Every piece hugs the existing greybox building / terrace volumes from levels/village/level.json, so gameplay
// colliders, occluders, and shadow-casting volumes stay untouched.
// Nothing here is a collider, nothing casts shadows, nothing is pickable, and no light is added (8-light cap).
// Pieces are merged per material (0 extra draw calls for new architectural detail).
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export interface ArtBox { id: string; x: number; z: number; w: number; h: number; d: number; yaw?: number; surface?: string }
type Face = '+x' | '-x' | '+z' | '-z';

const PAL: Record<string, [string, number]> = {
  stone: ['#a39680', 0.22],
  plaster2: ['#ead7bc', 0.30],
  plaster3: ['#dfd1c2', 0.28],
  timber: ['#78583e', 0.20],
  trim: ['#d8cbb4', 0.26],
  shutter: ['#6f8f7e', 0.24],
  shutterB: ['#778ba2', 0.24],
  glassDark: ['#3e4854', 0.14],
  door: ['#6b4a35', 0.20],
  iron: ['#495156', 0.16],
  ironSage: ['#4e6058', 0.18],
  clothA: ['#ede0c2', 0.34],
  clothB: ['#c67a5c', 0.28],
  rope: ['#bda47c', 0.28],
  bronze: ['#b8924e', 0.30],
  slate: ['#7c7a82', 0.22],
  tile: ['#be6646', 0.20],
  pot: ['#c4734f', 0.24],
  botLeaf: ['#5d8f4e', 0.26],
  botRose: ['#eb93b2', 0.38],
  botGold: ['#f0cb60', 0.38],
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
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) => {
    const m = MeshBuilder.CreateBox('va' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m);
  };
  const cyl = (k: string, x: number, y: number, z: number, dia: number, h: number, tess = 10, rx = 0, rz = 0, ry = 0, dTop?: number) => {
    const m = MeshBuilder.CreateCylinder('va' + n++, { diameter: dTop === undefined ? dia : undefined, diameterTop: dTop, diameterBottom: dTop === undefined ? undefined : dia, height: h, tessellation: tess }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.set(rx, ry, rz); return add(k, m);
  };
  const sph = (k: string, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const m = MeshBuilder.CreateSphere('va' + n++, { diameter: 2, segments: 6 }, scene);
    m.scaling.set(rx, ry, rz); m.position.set(OX + x, y, OZ + z); return add(k, m);
  };

  // Surface-mounted panel laid cleanly proud of box b's face (mobile-safe depth separation, zero coplanar faces)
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

  // Shuttered window with strict non-overlapping depth layers (mobile 16/24-bit depth buffer safe)
  const window_ = (b: ArtBox, f: Face, u: number, v: number, sh: string) => {
    const y0 = gAt(b.x, b.z);
    const [wx, wz] = panelPos(b, f, u, 0.15);
    const gFace = gAt(wx, wz);
    const sillY = y0 + v - 0.82;
    if (sillY < gFace + 0.25) return;
    panel('trim', b, f, u, v, 1.26, 1.46, 0.09, 0.06);
    panel('glassDark', b, f, u, v, 0.94, 1.14, 0.145, 0.04);
    panel('trim', b, f, u, v, 0.08, 1.14, 0.185, 0.03);
    panel('trim', b, f, u, v, 0.94, 0.07, 0.185, 0.03);
    panel('trim', b, f, u, v - 0.78, 1.48, 0.14, 0.17, 0.22);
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
    // Warm timber door canopy hood + brass ring handle
    panel('timber', b, f, u, 2.30, 1.72, 0.20, 0.28, 0.42);
    panel('tile', b, f, u, 2.46, 1.78, 0.12, 0.30, 0.48);
    panel('bronze', b, f, u + 0.34, 1.05, 0.12, 0.12, 0.19, 0.05);
    const stepTop = y0 + 0.12, stepBot = Math.min(gFace - 0.6, y0 - 0.6);
    const stepH = Math.max(0.2, stepTop - stepBot);
    panel('stone', b, f, u, (stepTop + stepBot) * 0.5 - y0, 1.7, stepH, 0.32, 0.62);
  };

  // Full 4-sided solid stone masonry retaining foundation extending down to minCornerY - 2.2 m
  const foundation = (b: ArtBox, topOffset = 0.68, pad = 0.34) => {
    const { centerY: y0, minY } = footprintGroundRange(b, gAt);
    const bot = minY - 2.2;
    const top = y0 + topOffset;
    const fh = Math.max(0.8, top - bot);
    box('stone', b.x, bot + fh * 0.5, b.z, b.w + pad, fh, b.d + pad);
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

  // Cottages: 4-sided stone foundation, proud timber frame, hooded door, shuttered windows, chimney + terracotta pots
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
    const chx = b.x - b.w * 0.22, chz = b.z - b.d * 0.22;
    box('stone', chx, y0 + b.h + 1.4, chz, 0.78, 2.8, 0.78);
    box('trim', chx, y0 + b.h + 2.84, chz, 0.96, 0.14, 0.96);
    cyl('pot', chx - 0.16, y0 + b.h + 3.12, chz, 0.22, 0.44, 8, 0, 0, 0, 0.18);
    cyl('pot', chx + 0.16, y0 + b.h + 3.08, chz, 0.20, 0.36, 8, 0, 0, 0, 0.16);
  }

  // Windmill (P1): keep Paul's beloved windmill silhouette + deep stone cellar, add subtle quoins & bronze hub collar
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
      // Subtle weathered corner stone quoins on lower third of the windmill
      for (let q = 0; q < 4; q++) {
        const qy = y0 + 1.15 + q * 0.85, wide = q % 2 === 0;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          box('trim', b.x + sx * (b.w / 2 + 0.06), qy, b.z + sz * (b.d / 2 + 0.06), wide ? 0.56 : 0.36, 0.38, wide ? 0.36 : 0.56);
        }
      }
      door(b, '+x', 0);
      window_(b, '+x', 0, 5.4, 'shutter');
      window_(b, '-z', 0, 4.1, 'shutter');
      window_(b, '+z', 0, 5.4, 'shutterB');
      cyl('bronze', b.x, y0 + 7.2, b.z - b.d / 2 - 0.35, 0.96, 0.52, 12, Math.PI / 2);
      cyl('iron', b.x, y0 + 7.2, b.z - b.d / 2 - 0.62, 0.42, 0.16, 10, Math.PI / 2);
    }
  }

  // Greenhouse Conservatory (P2): handcrafted sage-iron ribbed conservatory with symmetrical gabled roof rafters,
  // ornamental ridge cresting, and lush sunlit interior terracotta potting benches & botanical plants (occlude:false!)
  {
    const b = by.greenhouse; if (b) {
      const y0 = gAt(b.x, b.z);
      const hw = b.w * 0.5, hd = b.d * 0.5, roofRise = b.w * 0.28; // matches village.ts gabled glass roof
      const th = Math.atan2(roofRise, hw), rafterLen = Math.hypot(hw, roofRise);
      foundation(b, 0.62, 0.32);
      // Sage-green painted wrought-iron wall ribs, horizontal transoms, and symmetrical pitched roof rafters
      for (let i = 0; i <= 6; i++) {
        const z = b.z - hd + (b.d / 6) * i;
        for (const sx of [-1, 1]) {
          box('ironSage', b.x + sx * (hw + 0.05), y0 + b.h * 0.5, z, 0.11, b.h, 0.11);
          // Symmetrical pitched roof rafter from eave to ridge
          box('ironSage', b.x + sx * hw * 0.5, y0 + b.h + roofRise * 0.5, z, rafterLen + 0.1, 0.10, 0.10, 0, 0, -sx * th);
        }
        // Horizontal collar tie at eaves
        if (i === 0 || i === 6) {
          box('ironSage', b.x, y0 + b.h + 0.02, z, b.w + 0.16, 0.12, 0.12);
          box('ironSage', b.x, y0 + b.h + roofRise * 0.5, z, 0.10, roofRise, 0.10);
          box('ironSage', b.x, y0 + b.h + roofRise * 0.45, z, b.w * 0.55, 0.08, 0.09);
        }
      }
      // End-wall glazing mullions + decorative conservatory ridge beam + botanical cresting finials
      for (let i = 1; i < 4; i++) {
        const x = b.x - hw + (b.w / 4) * i;
        for (const sz of [-1, 1]) box('ironSage', x, y0 + b.h * 0.5, b.z + sz * (hd + 0.05), 0.10, b.h, 0.10);
      }
      for (const sx of [-1, 1]) {
        for (const vh of [b.h * 0.42, b.h * 0.78, b.h + 0.02]) box('ironSage', b.x + sx * (hw + 0.05), y0 + vh, b.z, 0.09, 0.09, b.d + 0.12);
        // Roof purlins midway up each glass slope
        box('ironSage', b.x + sx * hw * 0.5, y0 + b.h + roofRise * 0.5, b.z, 0.08, 0.08, b.d + 0.08);
      }
      // Ridge beam + delicate ornamental iron cresting spikes & end finials
      box('ironSage', b.x, y0 + b.h + roofRise + 0.04, b.z, 0.14, 0.16, b.d + 0.24);
      for (let i = 0; i <= 10; i++) {
        const cz = b.z - hd + (b.d / 10) * i;
        const end = i === 0 || i === 10;
        cyl('bronze', b.x, y0 + b.h + roofRise + (end ? 0.34 : 0.20), cz, end ? 0.16 : 0.08, end ? 0.56 : 0.28, 6, 0, 0, 0, 0.02);
      }
      // Sunlit interior conservatory tables, terracotta pots & lush indoor blooms (visible through clear glass!)
      for (const sx of [-1, 1]) {
        const tx = b.x + sx * (hw - 1.55);
        box('timber', tx, y0 + 1.15, b.z, 1.45, 0.12, b.d - 2.0);
        for (const dz of [-4.2, 0, 4.2]) box('timber', tx, y0 + 0.6, b.z + dz, 0.14, 1.05, 0.14);
        for (let k = 0; k < 5; k++) {
          const pz = b.z - 4.0 + k * 2.0;
          cyl('pot', tx, y0 + 1.44, pz, 0.42, 0.44, 8, 0, 0, 0, 0.52);
          sph('botLeaf', tx, y0 + 1.92, pz, 0.52, 0.42, 0.52);
          sph(k % 2 === 0 ? 'botRose' : 'botGold', tx + (k % 2 ? 0.16 : -0.14), y0 + 2.18, pz + 0.1, 0.24, 0.20, 0.24);
        }
      }
      // Center raised stone planter bed with a vibrant conservatory rose bush
      box('stone', b.x, y0 + 0.55, b.z, 2.2, 0.72, 4.4);
      box('trim', b.x, y0 + 0.94, b.z, 2.38, 0.10, 4.58);
      for (const dz of [-1.2, 0, 1.2]) {
        sph('botLeaf', b.x, y0 + 1.45, b.z + dz, 0.78, 0.65, 0.78);
        sph(dz === 0 ? 'botGold' : 'botRose', b.x + dz * 0.2, y0 + 1.95, b.z + dz, 0.34, 0.28, 0.34);
      }
    }
  }

  // Market stalls (P3): grounded 4-sided plinth, counters, posts, striped valance & market wares
  for (const id of ['stallW', 'stallE']) {
    const b = by[id]; if (!b) continue; const y0 = gAt(b.x, b.z); const f: Face = b.x < 0 ? '+x' : '-x';
    frame(b, { mid: false });
    const s = f === '+x' ? 1 : -1;
    box('timber', b.x + s * (b.w / 2 + 0.42), y0 + 0.5, b.z, 0.66, 1.0, b.d * 0.88);
    box('trim', b.x + s * (b.w / 2 + 0.44), y0 + 1.03, b.z, 0.78, 0.08, b.d * 0.92);
    const stripes = 8;
    for (let i = 0; i < stripes; i++) panel(i % 2 ? 'clothB' : 'clothA', b, f, -b.d / 2 + (b.d / stripes) * (i + 0.5), b.h - 0.35, b.d / stripes, 0.6, 0.11, 0.06);
    // Storybook market wares on the counters: woven baskets, terracotta amphorae, pastel fruit & blossom bundles
    for (let i = 0; i < 3; i++) {
      const wz = b.z - 1.15 + i * 1.15, wx = b.x + s * (b.w / 2 + 0.38);
      cyl(i === 1 ? 'pot' : 'rope', wx, y0 + 1.24, wz, 0.38, 0.34, 8, 0, 0, 0, 0.46);
      sph(i === 0 ? 'botGold' : i === 1 ? 'botRose' : 'botLeaf', wx, y0 + 1.48, wz, 0.24, 0.16, 0.24);
    }
  }

  // Bell Tower (P4): heroic medieval village stone clock & bell tower with steep terracotta spire roof,
  // corner stone quoins, arched open belfry with visible bronze bell + yoke, carved gilded sundial & sun-finial!
  {
    const b = by.bellTower; if (b) {
      const y0 = gAt(b.x, b.z);
      const hw = b.w * 0.5, hd = b.d * 0.5;
      foundation(b, 1.15, 0.52);
      // Alternating carved corner stone quoins running up all 4 corners to the belfry cornice
      for (let q = 0; q < 14; q++) {
        const qy = y0 + 1.5 + q * 1.12, wide = q % 2 === 0;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          box('trim', b.x + sx * (hw + 0.08), qy, b.z + sz * (hd + 0.08), wide ? 0.64 : 0.42, 0.52, wide ? 0.42 : 0.64);
        }
      }
      // Carved stone stringcourses & belfry cornice ledges
      for (const v of [5.4, 11.4, 13.4, b.h - 0.15]) box('trim', b.x, y0 + v, b.z, b.w + 0.44, 0.28, b.d + 0.44);
      // Four faces: shuttered lancet windows + grand arched open belfry arcade with timber louvers
      for (const f of ['+x', '-x', '+z', '-z'] as Face[]) {
        panel('glassDark', b, f, 0, 15.5, 1.85, 2.55, 0.11, 0.06);
        const yA = y0 + 16.75;
        const c = f === '+x' || f === '-x';
        const sgn = f === '+x' || f === '+z' ? 1 : -1;
        const px = c ? b.x + sgn * (hw + 0.11) : b.x, pz = c ? b.z : b.z + sgn * (hd + 0.11);
        cyl('glassDark', px, yA, pz, 1.85, 0.06, 14, c ? 0 : Math.PI / 2, c ? Math.PI / 2 : 0);
        // Carved stone belfry arch piers & sill + bronze bell peeking out in the opening
        panel('trim', b, f, -1.04, 15.7, 0.26, 3.0, 0.16, 0.10);
        panel('trim', b, f, 1.04, 15.7, 0.26, 3.0, 0.16, 0.10);
        panel('trim', b, f, 0, 14.18, 2.34, 0.22, 0.18, 0.22);
        // Slatted timber sound-louvers at lower belfry half
        for (let lv = 0; lv < 3; lv++) panel('timber', b, f, 0, 14.5 + lv * 0.34, 1.72, 0.12, 0.16, 0.10);
        if (f !== '-x') windowsOn(b, f, 8.2, 'shutterB');
        windowsOn(b, f, 3.4, 'shutter');
      }
      // Heroic carved stone & burnished-bronze Sundial on the lane/square-facing (-x) wall
      const dialY = y0 + 9.4, dialX = b.x - hw - 0.13;
      cyl('trim', dialX, dialY, b.z, 2.85, 0.14, 24, 0, Math.PI / 2);
      cyl('bronze', dialX - 0.05, dialY, b.z, 2.52, 0.06, 24, 0, Math.PI / 2);
      cyl('plaster2', dialX - 0.07, dialY, b.z, 2.34, 0.06, 24, 0, Math.PI / 2);
      cyl('bronze', dialX - 0.11, dialY, b.z, 0.44, 0.08, 12, 0, Math.PI / 2);
      for (let k = 0; k < 11; k++) {
        const q = Math.PI * (k / 10);
        box('bronze', dialX - 0.11, dialY - Math.sin(q) * 0.9, b.z + Math.cos(q) * 0.9, 0.06, 0.28, 0.07, 0, q + Math.PI / 2, 0);
      }
      // Bold triangular cast-bronze gnomon rod
      box('bronze', dialX - 0.44, dialY - 0.12, b.z, 0.72, 0.08, 0.08, 0, 0, 0.32);
      box('bronze', dialX - 0.28, dialY - 0.28, b.z, 0.44, 0.06, 0.06, 0, 0, -0.42);
      // Gleaming bronze bell suspended from a heavy oak yoke beam inside the belfry
      box('timber', b.x, y0 + 16.5, b.z, b.w * 0.75, 0.24, 0.24);
      cyl('bronze', b.x, y0 + 15.55, b.z, 1.35, 1.35, 14, 0, 0, 0, 0.62);
      cyl('bronze', b.x, y0 + 14.88, b.z, 1.56, 0.22, 14);
      // Steep storybook terracotta-tiled pyramidal spire roof + timber eave brackets + sun-finial weathervane!
      const roofTop = y0 + b.h;
      const eaveW = b.w + 1.45;
      // Timber corbel eaves supporting the spire overhang
      box('timber', b.x, roofTop + 0.12, b.z, eaveW - 0.15, 0.26, eaveW - 0.15);
      for (const s of [-1, 1]) for (const u of [-1.8, -0.6, 0.6, 1.8]) {
        box('timber', b.x + u, roofTop - 0.18, b.z + s * (hd + 0.35), 0.16, 0.38, 0.56, 0, s * 0.45, 0);
        box('timber', b.x + s * (hw + 0.35), roofTop - 0.18, b.z + u, 0.56, 0.38, 0.16, 0, 0, -s * 0.45);
      }
      // Lower flared bell-skirt + tall graceful terracotta spire pyramid (rotated 45 deg so square aligns with walls!)
      const skirt = MeshBuilder.CreateCylinder('va' + n++, { diameterBottom: eaveW * 1.414, diameterTop: (b.w - 0.4) * 1.414, height: 1.5, tessellation: 4 }, scene);
      skirt.position.set(OX + b.x, roofTop + 0.95, OZ + b.z); skirt.rotation.y = Math.PI / 4; add('tile', skirt);
      const spire = MeshBuilder.CreateCylinder('va' + n++, { diameterBottom: (b.w - 0.35) * 1.414, diameterTop: 0.22, height: 4.8, tessellation: 4 }, scene);
      spire.position.set(OX + b.x, roofTop + 4.05, OZ + b.z); spire.rotation.y = Math.PI / 4; add('tile', spire);
      // Gilded bronze lantern finial & sun-ring weathervane at apex
      const apexY = roofTop + 6.45;
      cyl('bronze', b.x, apexY + 0.2, b.z, 0.42, 0.42, 10);
      cyl('iron', b.x, apexY + 1.05, b.z, 0.08, 1.7, 6);
      cyl('bronze', b.x, apexY + 1.55, b.z, 0.72, 0.08, 14, Math.PI / 2);
      sph('bronze', b.x, apexY + 1.55, b.z, 0.18, 0.18, 0.18);
    }
  }

  // Weaver's Row (east block): solid grounded 4-sided stone foundation (facades owned by village-overhaul.ts)
  {
    const b = by.rowHousesE; if (b) {
      foundation(b, 0.55, 0.24);
    }
  }
  // Orchard wall (west): warm stone coping along wall top (east lane bays & south return wall owned by village-overhaul.ts)
  {
    const b = by.orchardWallW; if (b) {
      const y0 = gAt(b.x, b.z);
      box('trim', b.x + b.w / 2 - 0.4, y0 + b.h + 0.1, b.z, 1.15, 0.20, b.d + 0.24);
    }
  }
  // Great Tree (P6): timber rim fascia boards around each root terrace deck (outer rope rails are owned solely by village-nature.ts so zero double-posts!)
  {
    const t = by.greatTreeTrunk;
    for (const b of boxes.filter((q) => /^rootTerrace/.test(q.id))) {
      const y0 = gAt(b.x, b.z), top = y0 + b.h;
      box('timber', b.x, top - 0.1, b.z + b.d / 2 + 0.06, b.w + 0.24, 0.24, 0.12);
      box('timber', b.x, top - 0.1, b.z - b.d / 2 - 0.06, b.w + 0.24, 0.24, 0.12);
      box('timber', b.x + b.w / 2 + 0.06, top - 0.1, b.z, 0.12, 0.24, b.d + 0.24);
      box('timber', b.x - b.w / 2 - 0.06, top - 0.1, b.z, 0.12, 0.24, b.d + 0.24);
    }
    if (t) {
      const y0 = gAt(t.x, t.z);
      for (const v of [2.5, 5.5, 8.2]) cyl('rope', t.x, y0 + v, t.z, t.w * 1.18, 0.22, 14);
    }
  }

  const out: Mesh[] = [];
  for (const [k, list] of Object.entries(bins)) {
    const merged = Mesh.MergeMeshes(list, true, true);
    if (!merged) continue;
    merged.name = 'VillageArt_' + k;
    const [hex, e] = PAL[k] ?? ['#b8a890', 0.24];
    const mt = new StandardMaterial('VillageArt_' + k, scene);
    const c = Color3.FromHexString(hex);
    mt.diffuseColor = c.scale(0.82); mt.emissiveColor = c.scale(e); mt.specularColor = Color3.Black();
    merged.material = mt; merged.isPickable = false; merged.receiveShadows = true; merged.freezeWorldMatrix();
    out.push(merged);
  }
  return out;
}
