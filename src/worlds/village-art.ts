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
  stone: ['#b8aa96', 0.3], plaster2: ['#f0dcc0', 0.36], plaster3: ['#e3d6c9', 0.34], timber: ['#7a5a40', 0.22],
  trim: ['#efe4cf', 0.36], shutter: ['#7f9c8c', 0.26], shutterB: ['#8296aa', 0.26], glassDark: ['#46505a', 0.12],
  door: ['#6b4a35', 0.2], iron: ['#4c5157', 0.16], clothA: ['#efe0bf', 0.4], clothB: ['#c98b6b', 0.32], rope: ['#bba27a', 0.3],
  bronze: ['#a88a55', 0.3], slate: ['#8a8790', 0.24],
};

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
  // a flat panel laid on one face of box b: u = offset along the face, v = height above the base, out = distance off the wall
  const panel = (k: string, b: ArtBox, f: Face, u: number, v: number, pw: number, ph: number, out: number, th = 0.06) => {
    const y0 = gAt(b.x, b.z);
    if (f === '+x' || f === '-x') {
      const s = f === '+x' ? 1 : -1;
      return box(k, b.x + s * (b.w / 2 + out), y0 + v, b.z + u, th, ph, pw);
    }
    const s = f === '+z' ? 1 : -1;
    return box(k, b.x + u, y0 + v, b.z + s * (b.d / 2 + out), pw, ph, th);
  };
  const faceLen = (b: ArtBox, f: Face) => (f === '+x' || f === '-x' ? b.d : b.w);
  const window_ = (b: ArtBox, f: Face, u: number, v: number, sh: string) => {
    panel('trim', b, f, u, v, 1.25, 1.45, 0.03);
    panel('glassDark', b, f, u, v, 0.95, 1.15, 0.06);
    panel('trim', b, f, u, v, 0.08, 1.15, 0.08); // mullion
    panel('trim', b, f, u, v - 0.78, 1.45, 0.12, 0.09, 0.22); // sill
    panel(sh, b, f, u - 0.78, v, 0.42, 1.2, 0.07);
    panel(sh, b, f, u + 0.78, v, 0.42, 1.2, 0.07);
  };
  const door = (b: ArtBox, f: Face, u: number) => {
    panel('trim', b, f, u, 1.1, 1.4, 2.3, 0.03);
    panel('door', b, f, u, 1.0, 1.1, 2.0, 0.06);
    panel('timber', b, f, u, 2.2, 1.6, 0.2, 0.08, 0.14);
    panel('stone', b, f, u, 0.06, 1.6, 0.12, 0.25, 0.5);
  };
  // timber framing + stone plinth + eave band around a building
  const frame = (b: ArtBox, opts: { plinth?: boolean; mid?: boolean; posts?: boolean }) => {
    const y0 = gAt(b.x, b.z);
    if (opts.plinth !== false) box('stone', b.x, y0 + 0.35, b.z, b.w + 0.16, 0.7, b.d + 0.16);
    const bands = [b.h - 0.12, ...(opts.mid !== false ? [Math.min(b.h * 0.55, 3.0)] : [])];
    for (const v of bands) {
      box('timber', b.x, y0 + v, b.z + b.d / 2 + 0.05, b.w + 0.2, 0.2, 0.1);
      box('timber', b.x, y0 + v, b.z - b.d / 2 - 0.05, b.w + 0.2, 0.2, 0.1);
      box('timber', b.x + b.w / 2 + 0.05, y0 + v, b.z, 0.1, 0.2, b.d + 0.2);
      box('timber', b.x - b.w / 2 - 0.05, y0 + v, b.z, 0.1, 0.2, b.d + 0.2);
    }
    if (opts.posts !== false) for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('timber', b.x + sx * (b.w / 2 + 0.02), y0 + b.h / 2, b.z + sz * (b.d / 2 + 0.02), 0.26, b.h, 0.26);
  };
  const windowsOn = (b: ArtBox, f: Face, v: number, sh: string, skipU?: number) => {
    const L = faceLen(b, f), cnt = Math.max(1, Math.floor(L / 2.8));
    for (let i = 0; i < cnt; i++) { const u = -L / 2 + (L / cnt) * (i + 0.5); if (skipU !== undefined && Math.abs(u - skipU) < 1.2) continue; window_(b, f, u, v, sh); }
  };
  const by = Object.fromEntries(boxes.map((b) => [b.id, b]));

  // cottages: plaster + timber frame + door toward the lane (x = 0) + shuttered windows + chimney
  for (const id of ['cottageA', 'cottageB']) {
    const b = by[id]; if (!b) continue; const y0 = gAt(b.x, b.z);
    frame(b, {});
    door(b, '+x', 0);
    windowsOn(b, '+x', 3.6, id === 'cottageA' ? 'shutter' : 'shutterB');
    for (const f of ['+z', '-z'] as Face[]) windowsOn(b, f, 1.6, id === 'cottageA' ? 'shutter' : 'shutterB');
    windowsOn(b, '-x', 1.6, 'shutter');
    window_(b, '+x', -2.4, 1.6, 'shutterB'); window_(b, '+x', 2.4, 1.6, 'shutterB');
    box('stone', b.x - b.w * 0.22, y0 + b.h + 1.3, b.z - b.d * 0.22, 0.7, 2.6, 0.7); // chimney (stays inside the roof footprint)
    box('slate', b.x - b.w * 0.22, y0 + b.h + 2.65, b.z - b.d * 0.22, 0.85, 0.12, 0.85);
  }
  // mill (P1): stone tower body, doors and windows facing the lane, a bronze hub cap (the sail blades themselves are the
  // turning dressing in village.ts; the gameplay sail bands are movers in level.json and are untouched)
  {
    const b = by.mill; if (b) {
      const y0 = gAt(b.x, b.z);
      frame(b, { mid: true, posts: false });
      for (const v of [2.2, 4.4, 6.6]) { box('stone', b.x, y0 + v, b.z + b.d / 2 + 0.04, b.w + 0.1, 0.12, 0.08); box('stone', b.x + b.w / 2 + 0.04, y0 + v, b.z, 0.08, 0.12, b.d + 0.1); }
      door(b, '+x', 0); window_(b, '+x', 0, 5.4, 'shutter'); window_(b, '-z', 1.6, 4.0, 'shutter');
      cyl('bronze', b.x, y0 + 7.2, b.z - b.d / 2 - 0.35, 0.9, 0.5, 12, Math.PI / 2);
    }
  }
  // greenhouse (P2): iron ribs and sills on the glass box (thin, non-occluding; the glass still passes sun)
  {
    const b = by.greenhouse; if (b) {
      const y0 = gAt(b.x, b.z);
      box('stone', b.x, y0 + 0.25, b.z, b.w + 0.2, 0.5, b.d + 0.2);
      for (let i = 0; i <= 6; i++) {
        const z = b.z - b.d / 2 + (b.d / 6) * i;
        for (const sx of [-1, 1]) box('iron', b.x + sx * (b.w / 2 + 0.03), y0 + b.h / 2, z, 0.1, b.h, 0.1);
        box('iron', b.x, y0 + b.h + 0.04, z, b.w + 0.1, 0.08, 0.1);
      }
      for (let i = 1; i < 4; i++) { const x = b.x - b.w / 2 + (b.w / 4) * i; for (const sz of [-1, 1]) box('iron', x, y0 + b.h / 2, b.z + sz * (b.d / 2 + 0.03), 0.1, b.h, 0.1); }
      for (const sx of [-1, 1]) box('iron', b.x + sx * (b.w / 2 + 0.03), y0 + b.h * 0.5, b.z, 0.08, 0.08, b.d);
    }
  }
  // market stalls (P3): counters, posts and a striped valance on the lane side (the coupled awnings are movers, untouched)
  for (const id of ['stallW', 'stallE']) {
    const b = by[id]; if (!b) continue; const y0 = gAt(b.x, b.z); const f: Face = b.x < 0 ? '+x' : '-x';
    frame(b, { mid: false });
    const s = f === '+x' ? 1 : -1;
    box('timber', b.x + s * (b.w / 2 + 0.35), y0 + 0.5, b.z, 0.6, 1.0, b.d * 0.85);
    box('trim', b.x + s * (b.w / 2 + 0.38), y0 + 1.03, b.z, 0.72, 0.08, b.d * 0.9);
    const stripes = 8;
    for (let i = 0; i < stripes; i++) panel(i % 2 ? 'clothB' : 'clothA', b, f, -b.d / 2 + (b.d / stripes) * (i + 0.5), b.h - 0.35, b.d / stripes, 0.6, 0.07);
    for (let i = 0; i < 3; i++) cyl(i % 2 ? 'clothB' : 'clothA', b.x + s * (b.w / 2 + 0.3), y0 + 1.25, b.z - 1.1 + i * 1.1, 0.32, 0.36, 8); // baskets of nothing
  }
  // bell tower (P4): stone courses, a sundial face toward the lane, an open belfry with arched openings (dark insets) and a
  // bronze bell glimpsed inside. The tower box, its shadow and the bell-tower mirror are unchanged.
  {
    const b = by.bellTower; if (b) {
      const y0 = gAt(b.x, b.z);
      box('stone', b.x, y0 + 0.4, b.z, b.w + 0.3, 0.8, b.d + 0.3);
      for (const v of [6, 12, 13.2, b.h - 0.15]) box('trim', b.x, y0 + v, b.z, b.w + 0.24, 0.22, b.d + 0.24);
      for (const f of ['+x', '-x', '+z', '-z'] as Face[]) {
        panel('glassDark', b, f, 0, 15.4, 1.6, 2.4, 0.05);
        const yA = y0 + 16.6;
        const c = f === '+x' || f === '-x';
        const sgn = f === '+x' || f === '+z' ? 1 : -1;
        const px = c ? b.x + sgn * (b.w / 2 + 0.05) : b.x, pz = c ? b.z : b.z + sgn * (b.d / 2 + 0.05);
        cyl('glassDark', px, yA, pz, 1.6, 0.06, 14, c ? 0 : Math.PI / 2, c ? Math.PI / 2 : 0);
        panel('trim', b, f, -0.9, 15.6, 0.2, 2.8, 0.07); panel('trim', b, f, 0.9, 15.6, 0.2, 2.8, 0.07);
        windowsOn(b, f, 8.5, 'shutterB');
      }
      // sundial on the lane face (-x): a pale disc with hour marks and a bronze gnomon
      cyl('trim', b.x - b.w / 2 - 0.06, y0 + 10.2, b.z, 2.2, 0.08, 24, 0, Math.PI / 2);
      for (let k = 0; k < 9; k++) { const q = Math.PI * (k / 8); box('timber', b.x - b.w / 2 - 0.12, y0 + 10.2 - Math.sin(q) * 0.8, b.z + Math.cos(q) * 0.8, 0.04, 0.22, 0.05).rotation.x = q + Math.PI / 2; }
      box('bronze', b.x - b.w / 2 - 0.35, y0 + 10.2, b.z, 0.5, 0.06, 0.06);
      cyl('bronze', b.x, y0 + 15.2, b.z, 1.1, 1.2, 12, 0, 0, 0, 0.6);
    }
  }
  // Weaver's Row (east block): six house fronts on the lane face, alternating plaster, timber floor beams, doors and
  // shuttered windows. All flat on the existing wall.
  {
    const b = by.rowHousesE; if (b) {
      const f: Face = '-x', L = b.d, houses = 6, hw = L / houses;
      for (let i = 0; i < houses; i++) {
        const u = -L / 2 + hw * (i + 0.5);
        panel(i % 3 === 0 ? 'plaster2' : i % 3 === 1 ? 'plaster3' : 'trim', b, f, u, b.h / 2, hw - 0.3, b.h - 0.2, 0.02, 0.04);
        panel('timber', b, f, u - hw / 2 + 0.1, b.h / 2, 0.24, b.h, 0.05);
        for (const v of [4.4, 8.8, b.h - 0.15]) panel('timber', b, f, u, v, hw, 0.2, 0.06);
        door({ ...b }, f, u - 1.6);
        window_(b, f, u + 1.6, 2.0, i % 2 ? 'shutter' : 'shutterB');
        for (const v of [6.4, 10.8]) { window_(b, f, u - 1.6, v, i % 2 ? 'shutterB' : 'shutter'); window_(b, f, u + 1.6, v, i % 2 ? 'shutter' : 'shutterB'); }
      }
    }
  }
  // orchard wall (west): coping stones and shallow buttress pilasters on the lane face
  {
    const b = by.orchardWallW; if (b) {
      const y0 = gAt(b.x, b.z);
      box('slate', b.x + b.w / 2 - 0.4, y0 + b.h + 0.08, b.z, 1.0, 0.16, b.d + 0.1);
      for (let i = 0; i <= 8; i++) panel('stone', b, '+x', -b.d / 2 + (b.d / 8) * i, b.h / 2, 0.7, b.h, 0.08, 0.16);
      panel('stone', b, '+x', 0, 0.3, b.d, 0.6, 0.06, 0.12);
    }
  }
  // the old brook bridge: two stone abutments and a broken timber deck beside the path (it fell; Foto jumps the brook)
  {
    const bx = 5.2;
    for (const [z, s] of [[34.6, 1], [39.4, -1]] as [number, number][]) {
      const y = gAt(bx, z);
      box('stone', bx, y + 0.35, z, 2.4, 1.0, 1.0);
      box('stone', bx - 1.05, y + 0.95, z, 0.3, 0.6, 1.0); box('stone', bx + 1.05, y + 0.95, z, 0.3, 0.6, 1.0);
      const deck = box('timber', bx, y + 0.8, z + s * 0.9, 1.8, 0.12, 1.0);
      deck.rotation.x = s * 0.32;
    }
    const plank = box('timber', bx + 0.4, gAt(bx, 37) - 0.05, 37.1, 0.3, 0.08, 1.6); plank.rotation.set(0.2, 0.5, 0.25);
  }
  // great tree (P6): timber rim boards on each root terrace and a low rope rail on the outer edge only (never across a
  // jump edge); trunk bands of rope. The terraces keep their exact boxes and heights.
  {
    const t = by.greatTreeTrunk;
    for (const b of boxes.filter((q) => /^rootTerrace/.test(q.id))) {
      const y0 = gAt(b.x, b.z), top = y0 + b.h;
      box('timber', b.x, top - 0.1, b.z + b.d / 2 + 0.05, b.w + 0.2, 0.22, 0.1);
      box('timber', b.x, top - 0.1, b.z - b.d / 2 - 0.05, b.w + 0.2, 0.22, 0.1);
      box('timber', b.x + b.w / 2 + 0.05, top - 0.1, b.z, 0.1, 0.22, b.d + 0.2);
      box('timber', b.x - b.w / 2 - 0.05, top - 0.1, b.z, 0.1, 0.22, b.d + 0.2);
      for (let i = 1; i < 5; i++) box('timber', b.x - b.w / 2 + (b.w / 5) * i, top + 0.006, b.z, 0.04, 0.012, b.d - 0.1); // plank seams
      if (t) {
        const dx = b.x - t.x, dz = b.z - t.z;
        const outX = Math.abs(dx) > Math.abs(dz);
        const s = outX ? Math.sign(dx) : Math.sign(dz);
        const ex = outX ? b.x + s * (b.w / 2 - 0.15) : b.x, ez = outX ? b.z : b.z + s * (b.d / 2 - 0.15);
        for (const k of [-1, 1]) {
          const px = outX ? ex : b.x + k * (b.w / 2 - 0.3), pz = outX ? b.z + k * (b.d / 2 - 0.3) : ez;
          cyl('timber', px, top + 0.45, pz, 0.12, 0.9, 6);
        }
        const rope = outX ? box('rope', ex, top + 0.82, ez, 0.05, 0.05, b.d - 0.6) : box('rope', ex, top + 0.82, ez, b.w - 0.6, 0.05, 0.05);
        void rope;
      }
    }
    if (t) { const y0 = gAt(t.x, t.z); for (const v of [1.4, 4.2, 7.0]) box('rope', t.x, y0 + v, t.z, t.w + 0.12, 0.14, t.d + 0.12); }
  }

  const out: Mesh[] = [];
  for (const [k, ms] of Object.entries(bins)) {
    const [hex, e] = PAL[k] ?? ['#ff00ff', 0.3];
    const m = new StandardMaterial('VillageArt_' + k, scene);
    const c = Color3.FromHexString(hex);
    m.diffuseColor = c.scale(0.8); m.emissiveColor = c.scale(e); m.specularColor = Color3.Black();
    const merged = Mesh.MergeMeshes(ms, true, true);
    if (!merged) continue;
    merged.name = 'VillageArt_' + k; merged.material = m; merged.isPickable = false; merged.receiveShadows = true;
    merged.freezeWorldMatrix();
    out.push(merged);
  }
  return out;
}
