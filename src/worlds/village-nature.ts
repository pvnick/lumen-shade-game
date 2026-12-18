// M3 pass 2 + Storybook Nature Polish: organic environment (visual only).
// Great Tree roots/trunk/terraces/canopy, village & orchard trees, animated flowing brook, Sunpool oasis,
// hillside mossy boulders, lush meadow grass tufts, multi-bloom wildflowers, draped cobble lanes, and Hush Lamp plaza.
// Nothing here is a collider, nothing is pickable, no light is added (8-light cap strictly respected).
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import '@babylonjs/core/Meshes/thinInstanceMesh';

export interface NatureBox { id: string; x: number; z: number; w: number; h: number; d: number }
export interface NatureCtx {
  OX: number; OZ: number; gAt: (x: number, z: number) => number;
  boxes: NatureBox[]; lamps: { x: number; z: number }[]; hush: [number, number];
  sunpool: { x: number; z: number; r: number }; skyTemple?: { x: number; y: number; z: number };
  seals: [number, number][];
  oaks?: { x: number; y: number; z: number; yaw?: number; s?: number }[];
  bushes?: { x: number; y: number; z: number; yaw?: number; s?: number }[];
}

const PAL: Record<string, [string, number]> = {
  bark: ['#8e6848', 0.22],
  trunkBark: ['#e8c298', 0.28],
  barkDeep: ['#6f523a', 0.18],
  barkMoss: ['#567647', 0.22],
  leafDeep: ['#588a5a', 0.38],
  leafA: ['#88b66f', 0.36],
  leafB: ['#6ca064', 0.34],
  leafC: ['#a8cc84', 0.38],
  cypress: ['#5e9264', 0.38],
  orchardLeaf: ['#90b66c', 0.36],
  fruit: ['#ebb963', 0.44],
  blossom: ['#f6d4dc', 0.44],
  plank: ['#a07d5c', 0.28],
  rope: ['#c4aa80', 0.32],
  vine: ['#6c9c56', 0.34],
  moss: ['#7ea062', 0.34],
  rock: ['#a8a092', 0.34],
  reed: ['#9db46e', 0.36],
  grassBlade: ['#8cb25e', 0.30],
  fpink: ['#ef98ba', 0.46],
  fgold: ['#f4d262', 0.46],
  hedge: ['#6e9e5e', 0.32],
  kerb: ['#b4a792', 0.28],
  flagDark: ['#867f75', 0.22],
  palePetal: ['#d2c9c0', 0.16],
  dryLeaf: ['#7b634b', 0.14],
  sunLily: ['#649c5a', 0.36],
  sunLotus: ['#fae6a8', 0.56],
};

// Register animated brook water shader once
let _brookShaderReady = false;
function ensureBrookShader(): void {
  if (_brookShaderReady) return;
  _brookShaderReady = true;
  Effect.ShadersStore['villageBrookVertexShader'] = /* glsl */ `
    precision highp float;
    attribute vec3 position;
    attribute vec4 color;
    attribute vec2 uv;
    uniform mat4 worldViewProjection;
    uniform float uTime;
    varying vec4 vCol;
    varying vec2 vUv;
    varying vec3 vPos;
    void main(void) {
      vCol = color;
      vUv = uv;
      vec3 p = position;
      float edge = abs(uv.y - 0.5) * 2.0;
      p.y += sin(uv.x * 5.0 - uTime * 2.6 + uv.y * 6.0) * 0.016 * (1.0 - edge * edge);
      vPos = p;
      gl_Position = worldViewProjection * vec4(p, 1.0);
    }
  `;
  Effect.ShadersStore['villageBrookFragmentShader'] = /* glsl */ `
    precision highp float;
    uniform float uTime;
    uniform float uAnti;
    varying vec4 vCol;
    varying vec2 vUv;
    varying vec3 vPos;
    float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n2(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main(void) {
      float edge = abs(vUv.y - 0.5) * 2.0;
      vec2 flowA = vec2(vUv.x * 2.4 - uTime * 0.72, vUv.y * 5.5 + sin(vUv.x * 2.2 - uTime * 1.1) * 0.25);
      vec2 flowB = vec2(vUv.x * 4.8 - uTime * 1.18, vUv.y * 9.0 - sin(vUv.x * 3.1 + uTime * 0.9) * 0.2);
      float w1 = n2(flowA);
      float w2 = n2(flowB);
      float rip = w1 * 0.6 + w2 * 0.4;
      // Sunlit turquoise-azure stream transitioning to crisp pearly foam along mossy banks
      vec3 deepDay = vec3(0.14, 0.52, 0.68);
      vec3 midDay  = vec3(0.28, 0.72, 0.84);
      vec3 skyGlint = vec3(0.86, 0.96, 1.0);
      vec3 col = mix(deepDay, midDay, clamp(rip * 0.95 + edge * 0.35, 0.0, 1.0));
      // Flowing white current streaks & sunlit sparkles
      float streak = smoothstep(0.68, 0.88, rip) * (1.0 - edge * 0.5);
      float sparkle = smoothstep(0.80, 0.93, w2 * (0.65 + 0.35 * sin(vUv.x * 16.0 - uTime * 4.2))) * (1.0 - uAnti * 0.85);
      col = mix(col, skyGlint, streak * 0.36 + sparkle * 0.52);
      // Soft frothy bank foam
      float bankFoam = smoothstep(0.66, 0.94, edge + (w1 - 0.5) * 0.22);
      col = mix(col, vec3(0.92, 0.97, 0.98), bankFoam * 0.62);
      // Cool twilight violet-teal shift when Anti-Sun dominates (never black)
      vec3 antiWater = vec3(0.18, 0.20, 0.42) + vec3(0.16, 0.14, 0.32) * (rip * 0.7 + bankFoam * 0.5);
      col = mix(col, antiWater, clamp(uAnti * 0.78, 0.0, 0.78));
      // Soft feathered edge alpha at far banks and ends
      float endFade = smoothstep(0.0, 0.06, vUv.x / 6.0) * smoothstep(1.0, 0.94, vUv.x / 6.0);
      float alpha = mix(0.92, 0.72, smoothstep(0.82, 1.0, edge)) * endFade;
      gl_FragColor = vec4(col, alpha);
    }
  `;
}

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export function buildVillageNature(scene: Scene, c: NatureCtx): Mesh[] {
  const { OX, OZ, gAt } = c;
  const R = rng(20261216);
  const bins: Record<string, Mesh[]> = {};
  let n = 0;
  const add = (k: string, m: Mesh) => { (bins[k] ||= []).push(m); return m; };
  const blob = (k: string, x: number, y: number, z: number, r: number, sy = 1, sub = 1) => {
    const m = MeshBuilder.CreateIcoSphere('vn' + n++, { radius: r, subdivisions: Math.min(3, sub + 1), flat: false, updatable: true }, scene);
    const p = m.getVerticesData('position')!, ph = R() * 10;
    for (let i = 0; i < p.length; i += 3) {
      const ux = p[i] / r, uy = p[i + 1] / r, uz = p[i + 2] / r;
      const f = 1 + 0.13 * Math.sin(ux * 3.1 + ph) * Math.sin(uy * 2.7 + ph * 1.3) * Math.sin(uz * 3.3 + ph * 0.7) + 0.07 * Math.sin((ux + uy + uz) * 5 + ph);
      p[i] *= f; p[i + 1] *= f; p[i + 2] *= f;
    }
    const nr: number[] = [];
    for (let i = 0; i < p.length; i += 3) { const l = Math.hypot(p[i], p[i + 1], p[i + 2]) || 1; nr.push(p[i] / l, p[i + 1] / l, p[i + 2] / l); }
    m.setVerticesData('position', p); m.setVerticesData('normal', nr);
    m.position.set(OX + x, y, OZ + z); m.scaling.y = sy; m.rotation.y = R() * 6.28; return add(k, m);
  };
  const cyl = (k: string, x: number, y: number, z: number, dB: number, dT: number, h: number, tess = 7) => {
    const m = MeshBuilder.CreateCylinder('vn' + n++, { diameterBottom: dB, diameterTop: dT, height: h, tessellation: tess }, scene);
    m.position.set(OX + x, y, OZ + z); return add(k, m);
  };
  const limb = (k: string, a: Vector3, b: Vector3, dA: number, dB: number, tess = 6) => {
    const d = b.subtract(a), len = d.length();
    const m = MeshBuilder.CreateCylinder('vn' + n++, { diameterBottom: dA, diameterTop: dB, height: len, tessellation: tess }, scene);
    const mid = a.add(b).scale(0.5); m.position.set(OX + mid.x, mid.y, OZ + mid.z);
    const up = new Vector3(0, 1, 0), dir = d.normalize(), axis = Vector3.Cross(up, dir), ang = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(up, dir))));
    m.rotationQuaternion = axis.lengthSquared() < 1e-6 ? Quaternion.Identity() : Quaternion.RotationAxis(axis.normalize(), ang);
    return add(k, m);
  };
  const box = (k: string, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0) => {
    const m = MeshBuilder.CreateBox('vn' + n++, { width: w, height: h, depth: d }, scene);
    m.position.set(OX + x, y, OZ + z); m.rotation.y = ry; return add(k, m);
  };
  const near = (x: number, z: number, px: number, pz: number, r: number) => (x - px) ** 2 + (z - pz) ** 2 < r * r;
  const inBox = (x: number, z: number, pad: number) => c.boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);
  const nearLamp = (x: number, z: number, r: number) => c.lamps.some((l) => near(x, z, l.x, l.z, r)) || near(x, z, c.hush[0], c.hush[1], r);

  // ---------- Great Tree ----------
  const trunk = c.boxes.find((b) => b.id === 'greatTreeTrunk');
  const terraces = c.boxes.filter((b) => /^rootTerrace/.test(b.id));
  if (trunk) {
    const tx = trunk.x, tz = trunk.z, g0 = gAt(tx, tz), H = trunk.h;
    const root = (a0: number, r0: number, y0: number, reach: number, d0: number, segs: number, k: string) => {
      let p = new Vector3(tx + Math.cos(a0) * r0, y0, tz + Math.sin(a0) * r0), d = d0;
      for (let s = 1; s <= segs; s++) {
        const f = s / segs, a = a0 + Math.sin(s * 1.7 + a0 * 3) * 0.16, rr = r0 + (reach - r0) * f;
        const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr;
        const y = gAt(x, z) - 0.12 + (y0 - gAt(x, z)) * (1 - f) * (1 - f) * 0.85;
        const q = new Vector3(x, y, z), dn = Math.max(0.16, d * (0.58 + 0.08 * Math.sin(s * 2.3)));
        limb(k, p, q, d, dn, 6);
        if (s < segs) blob('barkDeep', q.x, q.y, q.z, dn * 0.62, 0.8, 0);
        p = q; d = dn;
      }
      blob('barkMoss', p.x, p.y + 0.05, p.z, 0.55, 0.35, 0);
    };
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * (Math.PI / 4), ca = Math.cos(a), sa = Math.sin(a);
      const ox = tx + ca * 7.2, oz = tz + sa * 7.2;
      if (near(ox, oz, c.sunpool.x, c.sunpool.z, c.sunpool.r + 3)) continue;
      root(a, 2.2, g0 + 2.4, 7.4, 1.25, 4, 'bark');
      root(a + 0.27, 2.5, g0 + 1.1, 5.4, 0.75, 3, 'barkDeep');
      blob('barkMoss', tx + ca * 2.9, g0 + 0.25, tz + sa * 2.9, 0.9, 0.4, 0);
    }
    // Continuous fluted gnarled trunk lathe
    {
      const Ht = H + 9.8, band = H + 0.8, NY = 44, NA = 56, pos: number[] = [], col: number[] = [], idx: number[] = [];
      for (let j = 0; j <= NY; j++) {
        const y = -0.4 + (Ht + 0.4) * j / NY, u = Math.max(0, (y - band) / (Ht - band));
        const base = 3.60 - 1.50 * Math.pow(u, 0.9), amp = 0.075 + 0.095 * u, tw = 0.065 * y, lx = 0.8 * u * u, lz = -0.45 * u * u;
        for (let i = 0; i <= NA; i++) {
          const a = (i / NA) * Math.PI * 2, fl = Math.cos(7 * (a - tw)), fis = Math.sin(a * 23 + y * 0.95) * Math.sin(a * 13 - y * 1.7);
          const rr = Math.min(3.72, base * (1 + amp * fl) + 0.055 * fis + 0.05 * Math.sin(y * 2.1 + a * 3));
          pos.push(OX + tx + lx + Math.cos(a) * rr, g0 + y, OZ + tz + lz + Math.sin(a) * rr);
          const k = 0.5 + 0.5 * fl, ridge = Math.pow(k, 0.85), dk = 0.56 + 0.54 * ridge - 0.22 * Math.max(0, fis);
          const moss = Math.max(0, Math.sin(a + 1.2)) * Math.max(0, 1 - y / 6.5) * 0.48;
          col.push(Math.min(1, 0.88 * dk * (1 - moss) + 0.42 * moss), Math.min(1, 0.67 * dk * (1 - moss) + 0.56 * moss), Math.min(1, 0.46 * dk * (1 - moss) + 0.28 * moss), 1);
        }
      }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NA; i++) { const a0 = j * (NA + 1) + i, a1 = a0 + 1, b0 = a0 + NA + 1, b1 = b0 + 1; idx.push(a0, a1, b0, a1, b1, b0); }
      const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm);
      if (nrm[0] * (pos[0] - OX - tx) + nrm[2] * (pos[2] - OZ - tz) < 0) { for (let q = 0; q < idx.length; q += 3) { const s0 = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = s0; } for (let q = 0; q < nrm.length; q++) nrm[q] = -nrm[q]; }
      const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col;
      const tm = new Mesh('vn' + n++, scene); vd.applyToMesh(tm); add('trunkBark', tm);
      blob('barkDeep', tx + 0.8, g0 + Ht - 0.2, tz - 0.45, 2.1, 0.7, 1);
    }
    const top = new Vector3(tx, g0 + H + 6.4, tz);
    const crown = terraces.find((t) => t.id === 'rootTerrace8') ?? terraces[terraces.length - 1];
    const eye = crown ? new Vector3(crown.x, gAt(crown.x, crown.z) + crown.h + 1.2, crown.z) : top;
    const st = c.skyTemple ? new Vector3(c.skyTemple.x, c.skyTemple.y, c.skyTemple.z) : null;
    const stDir = st ? st.subtract(eye).normalize() : null;
    const clearOfSightlines = (p: Vector3, r: number) => {
      if (crown && Math.hypot(p.x - crown.x, p.z - crown.z) < 4.2 + r) return false;
      if (stDir) { const v = p.subtract(eye); const along = Vector3.Dot(v, stDir); if (along > 0) { const perp = v.subtract(stDir.scale(along)).length(); if (perp < r + 2 + along * 0.35) return false; } }
      return true;
    };
    const L = ['leafA', 'leafB', 'leafC'];
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + 2.2, len = 7 + R() * 4, rise = 4 + R() * 4;
      const end = new Vector3(tx + Math.cos(a) * len, top.y + rise, tz + Math.sin(a) * len);
      if (!clearOfSightlines(end, 3.5)) continue;
      { const st0 = top.add(new Vector3(0, -1.5 + R() * 2.5, 0)), knee = st0.add(end.subtract(st0).scale(0.45)).add(new Vector3(0, -0.9 - R() * 0.8, 0));
        limb('bark', st0, knee, 1.7, 1.0, 7); blob('barkDeep', knee.x, knee.y, knee.z, 0.55, 0.9, 0); limb('bark', knee, end, 1.0, 0.36, 6); }
      for (let k = 0; k < 4; k++) {
        const p = end.add(new Vector3((R() - 0.5) * 4, (R() - 0.2) * 2.4, (R() - 0.5) * 4)), rr = 2.2 + R() * 1.6;
        if (clearOfSightlines(p, rr)) blob(L[(i + k) % 3], p.x, p.y, p.z, rr, 0.72);
      }
    }
    for (let k = 0; k < 10; k++) {
      const a = Math.PI * (0.55 + R() * 0.9), rr2 = 3 + R() * 6;
      const p = new Vector3(tx + Math.cos(a) * rr2, top.y + 5 + R() * 6, tz + Math.sin(a) * rr2), rr = 2.6 + R() * 1.8;
      if (clearOfSightlines(p, rr)) blob(L[k % 3], p.x, p.y, p.z, rr, 0.7);
    }
    const clearOfSeals = (p: Vector3, r: number) => !c.seals.some(([sx, sz]) => Math.hypot(p.x - sx, p.z - sz) < r + 2.5);
    for (let k = 0; k < 16; k++) {
      const a = k * 2.399 + 0.4, rr2 = 4 + R() * 6;
      const p = new Vector3(tx + Math.cos(a) * rr2, top.y + 1.5 + R() * 5, tz + Math.sin(a) * rr2), rr = 2.0 + R() * 1.6;
      if (clearOfSightlines(p, rr) && clearOfSeals(p, rr)) blob(k % 3 ? 'leafDeep' : 'leafB', p.x, p.y, p.z, rr, 0.68);
    }

    // Walkway dressing on every terrace: slimmed organic bark root-knuckles (no oversized brown silo!), plank decks,
    // sturdy diagonal timber cantilever brackets, single clean outer rope railing, and delicate draped vine tendrils
    for (const t of terraces) {
      const yTop = gAt(t.x, t.z) + t.h, ax = t.x - tx, az = t.z - tz, ang = Math.atan2(az, ax);
      const isCrown = t.id === 'rootTerrace8';
      {
        const g = gAt(t.x, t.z), CH = yTop - 0.04 - (g - 0.3);
        const col = MeshBuilder.CreateCylinder('vn' + n++, {
          diameterBottom: isCrown ? 5.6 : 5.3,
          diameterTop: isCrown ? 5.0 : 4.85,
          height: CH,
          tessellation: 16,
          subdivisions: Math.max(2, Math.round(CH)),
          updatable: true,
        }, scene);
        const p = col.getVerticesData('position')!, ph = R() * 6;
        const inx = (tx - t.x) / 6, inz = (tz - t.z) / 6;
        for (let i = 0; i < p.length; i += 3) {
          const yy = p[i + 1] / CH + 0.5, a2 = Math.atan2(p[i + 2], p[i]);
          const f = 1 + 0.09 * Math.sin(a2 * 5 + ph + yy * 2.2) + 0.045 * Math.sin(a2 * 11 - yy * 5) + 0.24 * Math.max(0, 0.3 - yy) * (1 + Math.sin(a2 * 3 + ph));
          p[i] *= f; p[i + 2] *= f;
          const lean = 0.45 * yy * yy; p[i] += inx * lean; p[i + 2] += inz * lean;
        }
        const nr: number[] = []; VertexData.ComputeNormals(p, col.getIndices()!, nr); col.setVerticesData('position', p); col.setVerticesData('normal', nr);
        const cc: number[] = [];
        for (let i = 0; i < p.length; i += 3) {
          const yy = p[i + 1] / CH + 0.5, a2 = Math.atan2(p[i + 2], p[i]);
          const rk = 0.5 + 0.5 * Math.sin(a2 * 5 + ph + yy * 2.2), dk = 0.56 + 0.46 * rk, ms = Math.max(0, 0.38 - yy) * 0.85;
          cc.push(Math.min(1, 0.88 * dk * (1 - ms) + 0.42 * ms), Math.min(1, 0.68 * dk * (1 - ms) + 0.58 * ms), Math.min(1, 0.48 * dk * (1 - ms) + 0.3 * ms), 1);
        }
        col.removeVerticesData('uv'); col.setVerticesData('color', cc);
        col.position.set(OX + t.x, (g - 0.3) + CH / 2, OZ + t.z); add('trunkBark', col);
        for (let k = 0; k < 5; k++) { const a3 = R() * 6.28; blob('barkMoss', t.x + Math.cos(a3) * 2.55, yTop - 0.25, t.z + Math.sin(a3) * 2.55, 0.4 + R() * 0.2, 0.38, 0); }
      }
      // Handcrafted plank decking + outer timber cantilever struts
      for (let s = -2; s <= 2; s++) box('plank', t.x, yTop + 0.04, t.z, 4.5, 0.07, 0.78, -ang + Math.PI / 2).position.addInPlace(new Vector3(Math.cos(ang + Math.PI / 2) * s * 0.88, 0, Math.sin(ang + Math.PI / 2) * s * 0.88));
      const ox = tx + Math.cos(ang) * 8.1, oz = tz + Math.sin(ang) * 8.1;
      if (t.h > 1.5) limb('barkDeep', new Vector3(tx + Math.cos(ang) * 2.6, yTop - 2.0, tz + Math.sin(ang) * 2.6), new Vector3(tx + Math.cos(ang) * 6.5, yTop - 0.12, tz + Math.sin(ang) * 6.5), 0.42, 0.28, 6);
      const pa = ang + Math.PI / 2, ex = Math.cos(pa) * 2.1, ez = Math.sin(pa) * 2.1;
      for (const s of [-1, 0, 1]) cyl('plank', ox + ex * s, yTop + 0.48, oz + ez * s, 0.14, 0.12, 0.96, 6);
      // Gently sagging outer twin rope rails
      limb('rope', new Vector3(ox - ex, yTop + 0.88, oz - ez), new Vector3(ox, yTop + 0.82, oz), 0.065, 0.065, 5);
      limb('rope', new Vector3(ox, yTop + 0.82, oz), new Vector3(ox + ex, yTop + 0.88, oz + ez), 0.065, 0.065, 5);
      limb('rope', new Vector3(ox - ex, yTop + 0.48, oz - ez), new Vector3(ox + ex, yTop + 0.48, oz + ez), 0.045, 0.045, 4);
      // Graceful hanging vine cords + small rounded leaf clusters (replaces blocky green hexagonal gems!)
      for (let v = 0; v < 4; v++) {
        const f = -0.78 + v * 0.52, vx = ox + ex * f, vz = oz + ez * f, drop = 0.42 + (v % 2) * 0.3;
        limb('vine', new Vector3(vx, yTop + 0.82, vz), new Vector3(vx + Math.cos(ang) * 0.14, yTop + 0.82 - drop, vz + Math.sin(ang) * 0.14), 0.03, 0.018, 4);
        for (let lf = 0; lf < 3; lf++) {
          const ly = yTop + 0.72 - lf * (drop * 0.34);
          blob('leafA', vx + Math.cos(ang) * (0.08 + lf * 0.04), ly, vz + Math.sin(ang) * (0.08 + lf * 0.04), 0.11 - lf * 0.018, 0.75, 1);
        }
      }
      // Sculpted flaring buttress roots & mossy bark ledges on taller terraces (breaks up sheer vertical bark column!)
      if (t.h >= 5.5) {
        const gBase = gAt(t.x, t.z);
        for (let b = 0; b < 3; b++) {
          const ba = ang + (b - 1) * 0.92;
          const bx = t.x + Math.cos(ba) * 4.2, bz = t.z + Math.sin(ba) * 4.2;
          if (near(bx, bz, c.sunpool.x, c.sunpool.z, c.sunpool.r + 2.2)) continue;
          limb('bark', new Vector3(t.x + Math.cos(ba) * 2.2, gBase + 3.4, t.z + Math.sin(ba) * 2.2), new Vector3(bx, gAt(bx, bz) - 0.15, bz), 1.05, 0.36, 6);
          blob('barkMoss', t.x + Math.cos(ba) * 2.7, gBase + 2.3, t.z + Math.sin(ba) * 2.7, 0.58, 0.42, 0);
        }
        // Subtle living mossy bark bracket shelf halfway up the column
        const midY = gBase + t.h * 0.52;
        for (let m = -1; m <= 1; m++) {
          const ma = ang + m * 0.55;
          blob('barkMoss', t.x + Math.cos(ma) * 2.48, midY + m * 0.35, t.z + Math.sin(ma) * 2.48, 0.52, 0.32, 0);
        }
      }
      // Canopy Crown (terrace 8): extra soft mossy lichen cushions tucked cleanly along the upper bark rim (100% clear of vistas!)
      if (isCrown) {
        for (let k = 0; k < 5; k++) {
          const ka = ang - 0.8 + (k / 4) * 1.6;
          blob('barkMoss', t.x + Math.cos(ka) * 2.42, yTop - 0.22, t.z + Math.sin(ka) * 2.42, 0.36, 0.34, 0);
        }
      }
    }
  }

  // ---------- Village Trees, Graceful Cypresses, Blossoming Orchard & Hillside Boulders ----------
  const broad = (x: number, z: number, s: number) => {
    (c.oaks ??= []).push({ x: OX + x, y: gAt(x, z) - 0.25, z: OZ + z, yaw: R() * 6.28, s: 0.95 * s });
  };
  const cypress = (x: number, z: number, s: number) => {
    const y = gAt(x, z);
    cyl('barkDeep', x, y + 0.55, z, 0.38, 0.28, 1.2, 6);
    // Tapered painterly Mediterranean cypress (5 sculpted overlapping clusters tapering softly to a tip)
    const tiers: [number, number, number][] = [
      [1.7 * s, 1.05 * s, 1.25], [2.9 * s, 0.96 * s, 1.28], [4.1 * s, 0.80 * s, 1.32], [5.2 * s, 0.58 * s, 1.38], [6.1 * s, 0.32 * s, 1.45],
    ];
    for (const [dy, rad, sy] of tiers) {
      blob('cypress', x + (R() - 0.5) * 0.16, y + dy, z + (R() - 0.5) * 0.16, rad, sy, 1);
    }
  };
  const orchard = (x: number, z: number) => {
    const y = gAt(x, z), lean = (R() - 0.5) * 0.7;
    limb('bark', new Vector3(x, y - 0.1, z), new Vector3(x + lean, y + 2.0, z + lean * 0.5), 0.54, 0.34, 6);
    for (let k = 0; k < 4; k++) {
      const ba = k * 1.57 + R() * 0.4;
      limb('bark', new Vector3(x + lean, y + 1.85, z + lean * 0.5), new Vector3(x + lean + Math.cos(ba) * 1.35, y + 2.85 + R() * 0.25, z + Math.sin(ba) * 1.35), 0.28, 0.12, 5);
    }
    // Lush leafy orchard crown with delicate scattered pink/cream blossom sprays & golden fruits (no giant white ball!)
    for (let k = 0; k < 5; k++) {
      const ba = (k / 5) * 6.283 + R() * 0.4, dist = k === 4 ? 0.2 : 1.05 + R() * 0.45;
      const px = x + lean + Math.cos(ba) * dist, pz = z + Math.sin(ba) * dist, py = y + 3.05 + (k === 4 ? 0.65 : R() * 0.5);
      blob(k % 2 ? 'orchardLeaf' : 'leafA', px, py, pz, 1.05 + R() * 0.32, 0.74, 1);
      // Delicate blossom spray & golden orchard fruit tucked on outer boughs
      if (k < 4) {
        blob('blossom', px + Math.cos(ba) * 0.72, py + 0.12, pz + Math.sin(ba) * 0.72, 0.34 + R() * 0.12, 0.75, 1);
        blob('fruit', px + Math.cos(ba + 0.5) * 0.75, py - 0.25, pz + Math.sin(ba + 0.5) * 0.75, 0.14, 1, 0);
      }
    }
  };

  for (const [x, z, s] of [
    [-25, 72, 1.1], [26, 76, 1], [-27, 116, 1.15], [27, 98, 1], [27, 126, 1.05], [21, 141, 0.95], [-21, 162, 1], [-26, 190, 1.1],
    [-22, 18, 1.0], [22, 22, 1.05], [-24, 44, 1.1], [24, 48, 1.0], [-28, 60, 1.15], [28, 64, 1.1],
    [-31, 88, 1.2], [30, 84, 1.1], [-30, 138, 1.15], [29, 152, 1.05], [-28, 174, 1.15], [28, 176, 1.05],
    [-32, 212, 1.2], [32, 208, 1.1], [-33, 248, 1.15], [34, 244, 1.1], [-28, 286, 1.1], [28, 294, 1.05],
    [-30, 316, 1.15], [30, 322, 1.1], [-24, 344, 1.15], [26, 344, 1.1],
  ] as [number, number, number][]) if (!inBox(x, z, 2.5)) broad(x, z, s);

  for (const [x, z] of [[-27, 86], [-27, 96], [24, 188], [26, 180], [-26, 202], [-20, 318], [22, 318], [-25, 334], [25, 346], [-14, 330]] as [number, number][]) cypress(x, z, 1 + R() * 0.22);

  for (const z of [282, 289, 302]) for (const x of [-17, -23, 17, 23]) if (!c.seals.some(([sx, sz]) => near(x, z, sx, sz, 5))) orchard(x + (R() - 0.5), z + (R() - 0.5) * 1.5);
  for (const z of [266, 274]) for (const x of [-20, 20]) orchard(x, z);

  // Smooth rounded organic river cobble / mossy boulder helper (deeply grounded so stones NEVER hover on slopes!)
  const cobbleStone = (x: number, z: number, rx: number, ry: number, rz: number, mossy = true) => {
    const y = Math.min(gAt(x, z), gAt(x + rx * 0.6, z), gAt(x - rx * 0.6, z), gAt(x, z + rz * 0.6), gAt(x, z - rz * 0.6));
    const m = MeshBuilder.CreateSphere('vn' + n++, { diameter: 2, segments: 8 }, scene);
    m.scaling.set(rx, ry, rz);
    m.rotation.y = R() * 6.283;
    m.position.set(OX + x, y + ry * 0.28 - 0.08, OZ + z);
    add('rock', m);
    if (mossy && R() < 0.72) {
      const ms = MeshBuilder.CreateSphere('vn' + n++, { diameter: 2, segments: 6 }, scene);
      ms.scaling.set(rx * 0.78, ry * 0.34, rz * 0.78);
      ms.position.set(OX + x, y + ry * 0.76 - 0.08, OZ + z);
      add('moss', ms);
    }
  };

  // Scenic hillside mossy boulder outcrops framing the smooth green valley slopes (0 extra draw calls!)
  for (const [bx, bz, s] of [
    [-16.5, 16, 1.3], [-18.5, 29, 1.5], [16.5, 18, 1.2], [18.5, 31, 1.4],
    [-15.5, 48, 1.3], [16.0, 50, 1.25], [-21.5, 76, 1.6], [21.5, 78, 1.45],
    [-22.5, 134, 1.5], [22.0, 144, 1.4], [-18.5, 182, 1.65], [-22.5, 194, 1.8],
    [-16.5, 196, 1.3], [24.0, 174, 1.5], [-23.5, 272, 1.55], [23.5, 274, 1.5],
    [-21.5, 310, 1.6], [22.5, 312, 1.5], [-18.5, 326, 1.45], [24.0, 336, 1.55],
  ] as [number, number, number][]) {
    if (inBox(bx, bz, 1.2) || nearLamp(bx, bz, 5.2)) continue;
    cobbleStone(bx, bz, 0.85 * s, 0.52 * s, 0.72 * s, true);
    cobbleStone(bx + 0.9 * s, bz + 0.5 * s, 0.55 * s, 0.36 * s, 0.48 * s, true);
    if (R() > 0.35) blob('leafB', bx - 0.65 * s, gAt(bx - 0.65 * s, bz + 0.35 * s) + 0.22, bz + 0.35 * s, 0.48 * s, 0.55, 1);
  }

  // ---------- Animated Flowing Meadow Brook (z=35.3..38.7): sparkling turquoise-azure current + frothy foam + mossy cobbles & sedge reeds ----------
  {
    ensureBrookShader();
    const nx = 44, nz = 10, x0 = -12.0, x1 = 12.0, z0 = 35.3, z1 = 38.7;
    const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let iz = 0; iz <= nz; iz++) {
      const vz = iz / nz, z = z0 + (z1 - z0) * vz;
      const edge = Math.abs(vz - 0.5) * 2;
      for (let ix = 0; ix <= nx; ix++) {
        const vx = ix / nx, x = x0 + (x1 - x0) * vx;
        const gy = gAt(x, z) + 0.11 + (1 - edge * edge) * 0.05;
        pos.push(OX + x, gy, OZ + z);
        uv.push(vx * 6, vz);
        col.push(0.22, 0.66, 0.80, 1);
      }
    }
    const stride = nx + 1;
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const a = iz * stride + ix, b = a + 1, c0 = a + stride, d = c0 + 1;
      idx.push(a, c0, b, b, c0, d);
    }
    const wm = new Mesh('VillageBrook_Water', scene);
    const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col; vd.uvs = uv;
    const nrm: number[] = []; VertexData.ComputeNormals(pos, idx, nrm); vd.normals = nrm; vd.applyToMesh(wm);
    const wmat = new ShaderMaterial('VillageBrook_Water_mat', scene, { vertex: 'villageBrook', fragment: 'villageBrook' }, {
      attributes: ['position', 'color', 'uv'],
      uniforms: ['worldViewProjection', 'uTime', 'uAnti'],
      needAlphaBlending: true,
    });
    wmat.backFaceCulling = false;
    wmat.zOffset = -1;
    wmat.setFloat('uTime', 0);
    wmat.setFloat('uAnti', 0);
    let brookT = 0;
    const obs = scene.onBeforeRenderObservable.add(() => {
      if (wm.isDisposed()) { scene.onBeforeRenderObservable.remove(obs); return; }
      brookT += Math.min(0.05, scene.getEngine().getDeltaTime() / 1000);
      wmat.setFloat('uTime', brookT);
      wmat.setFloat('uAnti', (scene as any)._villageAntiShade ?? 0);
    });
    wm.material = wmat; wm.isPickable = false; wm.receiveShadows = true; wm.freezeWorldMatrix();
  }

  // Graceful leaning brook sedge reeds & deeply grounded river cobbles along both banks (clear of x=-2.5..+2.5 footbridge)
  const reedCluster = (x: number, z: number, blades = 4, hBase = 1.05) => {
    const gy = gAt(x, z);
    for (let k = 0; k < blades; k++) {
      const a = (k / blades) * 6.283 + R() * 0.6;
      const h = hBase + R() * 0.45, lean = 0.26 + R() * 0.24;
      const p0 = new Vector3(x + (R() - 0.5) * 0.16, gy - 0.04, z + (R() - 0.5) * 0.16);
      const p1 = new Vector3(p0.x + Math.cos(a) * lean, gy + h, p0.z + Math.sin(a) * lean);
      limb('reed', p0, p1, 0.052, 0.014, 4);
    }
  };
  for (const bz of [35.1, 38.9]) for (let i = 0; i < 16; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (2.8 + R() * 7.8), z = bz + (R() - 0.5) * 0.45;
    reedCluster(x, z, 4, 0.95);
  }
  for (let i = 0; i < 24; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (2.65 + R() * 8.2), z = 37 + (R() < 0.5 ? -1.72 : 1.72) + (R() - 0.5) * 0.45;
    cobbleStone(x, z, 0.30 + R() * 0.26, 0.18 + R() * 0.12, 0.26 + R() * 0.22, true);
  }

  // ---------- Hedges + Level 1 Pink-Flowering Bushes ----------
  const bush = (x: number, z: number, s: number) => (c.bushes ??= []).push({ x: OX + x, y: gAt(x, z) - 0.04, z: OZ + z, yaw: R() * 6.28, s });
  for (let z = 4; z < 32; z += 1.9) for (const x of [-11.2, 11.2]) if (!nearLamp(x, z, 5.5)) bush(x + (R() - 0.5) * 0.4, z, 0.8 + R() * 0.3);
  for (let z = 41; z < 56; z += 1.9) for (const x of [-9.3, 9.3]) if (!nearLamp(x, z, 5.5)) bush(x, z, 0.75 + R() * 0.25);
  for (const [x, z] of [[-6.5, 10], [7, 16], [-8, 24], [5.5, 48]] as [number, number][]) if (!nearLamp(x, z, 5.5)) bush(x, z, 0.9 + R() * 0.3);
  for (const [x, z, s] of [
    [-19, 68, 1.0], [18, 70, 0.95], [-21, 80, 1.05], [20, 86, 1.0], [-20, 134, 1.0], [19, 136, 0.95],
    [-18, 156, 1.0], [18, 158, 1.0], [-20, 178, 1.1], [21, 182, 1.0], [-22, 198, 1.05], [22, 204, 1.0],
    [-22, 276, 1.0], [22, 278, 1.0], [-21, 296, 1.05], [21, 298, 1.0], [-18, 314, 1.0], [19, 316, 1.0],
    [-16, 26, 0.95], [16, 28, 0.95], [-17, 50, 0.95], [17, 52, 0.95],
    [-16, 188, 1.05], [18, 326, 1.0], [-16, 332, 1.0],
  ] as [number, number, number][]) if (!inBox(x, z, 1.4) && !nearLamp(x, z, 5.5)) bush(x, z, s);

  // ---------- Sunpool of the Great Tree Oasis: mossy stone spring basin, arching sedge reeds, flat floating lily pads & golden lotus buds ----------
  {
    const sp = c.sunpool;
    // Continuous natural river-stone basin rim hugging the 2.75 m spring edge (grounds the glowing pool cleanly on the hillside slope!)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 6.283 + (R() - 0.5) * 0.14;
      const rr = 2.68 + R() * 0.42;
      const x = sp.x + Math.cos(a) * rr, z = sp.z + Math.sin(a) * rr;
      if (nearLamp(x, z, 4.6)) continue;
      cobbleStone(x, z, 0.46 + R() * 0.24, 0.24 + R() * 0.12, 0.38 + R() * 0.22, true);
      if (i % 4 === 0) {
        reedCluster(sp.x + Math.cos(a) * (rr + 0.45), sp.z + Math.sin(a) * (rr + 0.45), 4, 0.85);
      }
    }
    // Delicate flat floating lily pads & golden lotus blossoms resting cleanly ON TOP of the turquoise-gold Sunpool spring!
    for (let i = 0; i < 9; i++) {
      const a = i * 2.399 + 0.5, rr = 0.65 + (i % 3) * 0.58;
      const x = sp.x + Math.cos(a) * rr, z = sp.z + Math.sin(a) * rr, gy = gAt(x, z);
      const d = 0.42 + R() * 0.16;
      cyl('sunLily', x, gy + 0.15, z, d, d, 0.028, 10);
      if (i % 2 === 0) {
        blob('sunLotus', x + 0.05, gy + 0.21, z, 0.12 + R() * 0.04, 0.65, 1);
      }
    }
  }
  // Lush flowering hedge along the orchard wall top
  for (let z = 216; z < 261; z += 1.8) if (!near(-4, z, c.hush[0], c.hush[1], 7)) blob('hedge', -6.2, gAt(-16.5, z) + 3.2 + 0.3, z, 0.8, 0.6);

  // ---------- Hush Lamp Memorial Plaza: somber weathered flagstones, kerb, moss, and authentic pale wilted petals & dry autumn leaves ----------
  {
    const [hx, hz] = c.hush;
    drapeDisc(scene, 'HushPlaza_Flags', OX, OZ, gAt, hx, hz, 4.35, 0.036, [0.60, 0.58, 0.56], [0.49, 0.47, 0.46], R, add);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, x = hx + Math.cos(a) * 4.48, z = hz + Math.sin(a) * 4.48;
      box('kerb', x, gAt(x, z) + 0.07, z, 0.96, 0.20, 0.34, -a + Math.PI / 2);
      if (i % 4 === 1) blob('moss', x, gAt(x, z) + 0.18, z, 0.24, 0.38, 0);
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + R() * 0.3, rr = 1.2 + R() * 2.6, x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr;
      box('moss', x, gAt(x, z) + 0.045, z, 0.42 + R() * 0.36, 0.018, 0.08, R() * Math.PI);
    }
    // Delicate fallen dry autumn leaves & pale wilted petals resting flat on flagstones (authentic muted palette, zero magenta!)
    for (let i = 0; i < 42; i++) {
      const a = R() * Math.PI * 2, rr = 0.72 + R() * 3.1, x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr;
      const k = i % 3 === 0 ? 'palePetal' : 'dryLeaf';
      const d = 0.14 + R() * 0.08;
      cyl(k, x, gAt(x, z) + 0.046, z, d, d, 0.014, 6);
    }
  }

  // ---------- Cobble lanes (draped strips; cut cleanly outside lit lamp rings; seamlessly meets Hush Plaza kerb!) ----------
  const nearLitOnly = (x: number, z: number, r: number) => c.lamps.some((l) => near(x, z, l.x, l.z, r));
  const lanes: [number, number][][] = [
    [[0, 61.5], [0, 225.4]], [[0, 234.6], [0, 320]],
    [[-1, 96], [-15, 93]], [[1, 112], [12, 111]], [[0, 150], [-7, 150]], [[0, 150], [7, 150]], [[1, 200], [11, 200]],
  ];
  for (const ln of lanes) {
    drapeStrip(scene, OX, OZ, gAt, ln, 2.55, (x, z) => nearLitOnly(x, z, 4.9) || near(x, z, c.hush[0], c.hush[1], 4.42) || inBox(x, z, -0.2), R, add);
  }
  // Natural stepping-stone taper approaching Pasture Gate (z=56.5..61.4) + bridge approaches (z=31.2..34.0 and 40.0..42.4)
  for (const [sx, sz, sw, sd, ry] of [
    [-0.55, 60.8, 0.85, 0.62, 0.12], [0.55, 60.5, 0.8, 0.58, -0.15], [0.0, 59.7, 0.9, 0.65, 0.08],
    [-0.48, 58.9, 0.72, 0.55, -0.2], [0.42, 58.4, 0.68, 0.52, 0.22], [-0.15, 57.5, 0.62, 0.48, 0.1],
    [-0.45, 33.6, 0.82, 0.55, 0.1], [0.45, 33.4, 0.78, 0.52, -0.12], [0.0, 32.5, 0.72, 0.50, 0.05],
    [-0.4, 40.5, 0.8, 0.54, -0.08], [0.42, 40.7, 0.76, 0.52, 0.14], [0.0, 41.6, 0.7, 0.48, -0.06],
  ] as [number, number, number, number, number][]) {
    if (!nearLitOnly(sx, sz, 4.9)) box('kerb', sx, gAt(sx, sz) + 0.03, sz, sw, 0.05, sd, ry);
  }

  // ---------- Scatter (thin instances): soft pastel meadow grass clumps + multi-bloom storybook wildflowers ----------
  const tufts: Matrix[] = [], flowers: Matrix[] = [];
  for (let i = 0; i < 1650; i++) {
    const x = -29 + R() * 58, z = 2 + R() * 350;
    if (z < 62 && Math.abs(x) > 11) continue;
    if (Math.abs(x) < 2.2) continue;
    if (inBox(x, z, 0.8) || nearLamp(x, z, 5.2) || near(x, z, c.sunpool.x, c.sunpool.z, c.sunpool.r + 1.5) || c.seals.some(([sx, sz]) => near(x, z, sx, sz, 2.5))) continue;
    if (trunk && near(x, z, trunk.x, trunk.z, 9)) continue;
    if (Math.abs(z - 37) < 2.7 && Math.abs(x) < 12.6) continue;
    if (Math.abs(x) < 3.4 && z >= 33.2 && z <= 40.8) continue;
    const s = 0.62 + R() * 0.68;
    const m = Matrix.Compose(new Vector3(s, s * (0.78 + R() * 0.5), s), Quaternion.RotationAxis(Vector3.Up(), R() * 6.28), new Vector3(OX + x, gAt(x, z) - 0.03, OZ + z));
    if (R() < 0.34 && ((z > 66 && z < 160) || z < 60 || (z > 262 && z < 344))) flowers.push(m); else tufts.push(m);
  }
  const out: Mesh[] = [];
  const mat = (k: string) => {
    const [hex, e] = PAL[k] ?? ['#b8a890', 0.24];
    const m = new StandardMaterial('VillageNature_' + k, scene);
    const col = Color3.FromHexString(hex);
    m.diffuseColor = col.scale(k.startsWith('bark') ? 0.46 : 0.80);
    m.emissiveColor = col.scale(e);
    m.specularColor = Color3.Black();
    return m;
  };

  // Soft pastel curved meadow grass clump (warm lifted sage-meadow base -> sunlit chartreuse tip, zero dark black spikes!)
  const tuft = new Mesh('VillageNature_tufts', scene);
  {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], col: number[] = [];
    for (let b = 0; b < 9; b++) {
      const a = (b / 9) * 6.283 + 0.45 * (b % 2), lean = 0.16 + 0.09 * (b % 3), h = 0.32 + 0.10 * ((b * 7) % 3), w = 0.048;
      const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w, pz = ca * w, o = 0.07 * ((b % 3) - 1), base = pos.length / 3;
      pos.push(
        o * ca + px, 0, o * sa + pz,
        o * ca - px, 0, o * sa - pz,
        ca * (lean * 0.48 + o) + px * 0.6, h * 0.55, sa * (lean * 0.48 + o) + pz * 0.6,
        ca * (lean * 0.48 + o) - px * 0.6, h * 0.55, sa * (lean * 0.48 + o) - pz * 0.6,
        ca * (lean + o), h, sa * (lean + o),
      );
      for (let v = 0; v < 5; v++) nor.push(ca * 0.22, 0.96, sa * 0.22);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
      const j = 0.92 + 0.16 * ((b * 5) % 3) / 2;
      col.push(
        0.34 * j, 0.52 * j, 0.22 * j, 1,
        0.34 * j, 0.52 * j, 0.22 * j, 1,
        0.48 * j, 0.68 * j, 0.28 * j, 1,
        0.48 * j, 0.68 * j, 0.28 * j, 1,
        0.76 * j, 0.80 * j, 0.40 * j, 1,
      );
    }
    const vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.indices = idx; vd.colors = col; vd.applyToMesh(tuft);
  }
  {
    const tm = mat('grassBlade'); tm.backFaceCulling = false; tm.diffuseColor = new Color3(0.92, 0.94, 0.88);
    tm.emissiveColor = new Color3(0.11, 0.15, 0.06); tuft.material = tm; tuft.useVertexColors = true;
  }
  tuft.isPickable = false; tuft.receiveShadows = true; tuft.thinInstanceAdd(tufts); tuft.freezeWorldMatrix(); out.push(tuft);

  // Ultra-lightweight handcrafted multi-bloom storybook wildflower clusters (~60 tris/cluster -> saves ~900k tris vs spheres!)
  const fsets: Matrix[][] = [[], [], []]; flowers.forEach((m, i) => fsets[i % 3].push(m));
  (['blossom', 'fpink', 'fgold'] as const).forEach((k, i) => {
    if (!fsets[i].length) return;
    const colHex = Color3.FromHexString(PAL[k][0]);
    const stemBot: [number, number, number] = [0.38, 0.62, 0.28];
    const stemTop: [number, number, number] = [0.56, 0.78, 0.36];
    const ctrCol: [number, number, number] = [1.0, 0.88, 0.36];
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], col: number[] = [];
    const pushV = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number) => {
      pos.push(x, y, z); nor.push(nx, ny, nz); col.push(r, g, b, 1);
      return pos.length / 3 - 1;
    };
    const blooms: [number, number, number, number][] = [[0, 0.34, 0, 1.0], [-0.13, 0.26, 0.10, 0.84], [0.12, 0.24, -0.09, 0.80]];
    for (const [bx, by, bz, sc] of blooms) {
      // Crossed tapered spring-green stem ribbons (4 tris)
      const w = 0.018 * sc;
      for (const [dx, dz] of [[w, 0], [0, w]]) {
        const v0 = pushV(bx * 0.25 - dx, 0, bz * 0.25 - dz, 0, 1, 0, ...stemBot);
        const v1 = pushV(bx * 0.25 + dx, 0, bz * 0.25 + dz, 0, 1, 0, ...stemBot);
        const v2 = pushV(bx - dx * 0.5, by, bz - dz * 0.5, 0, 1, 0, ...stemTop);
        const v3 = pushV(bx + dx * 0.5, by, bz + dz * 0.5, 0, 1, 0, ...stemTop);
        idx.push(v0, v1, v2, v1, v3, v2);
      }
      // Crisp 5-petal star rosette + sunlit golden pollen center (15 tris)
      const vc = pushV(bx, by + 0.018 * sc, bz, 0, 1, 0, ...ctrCol);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2, aL = a - 0.34, aR = a + 0.34;
        const rMid = 0.052 * sc, rTip = 0.115 * sc;
        const vL = pushV(bx + Math.cos(aL) * rMid, by + 0.008, bz + Math.sin(aL) * rMid, 0, 1, 0, colHex.r, colHex.g, colHex.b);
        const vR = pushV(bx + Math.cos(aR) * rMid, by + 0.008, bz + Math.sin(aR) * rMid, 0, 1, 0, colHex.r, colHex.g, colHex.b);
        const vT = pushV(bx + Math.cos(a) * rTip, by + 0.022 * sc, bz + Math.sin(a) * rTip, 0, 1, 0, Math.min(1, colHex.r * 1.08), Math.min(1, colHex.g * 1.08), Math.min(1, colHex.b * 1.08));
        idx.push(vc, vL, vT, vc, vT, vR);
      }
    }
    const fl = new Mesh('VillageNature_flowers_' + k, scene);
    const vd = new VertexData(); vd.positions = pos; vd.normals = nor; vd.indices = idx; vd.colors = col; vd.applyToMesh(fl);
    const fm = new StandardMaterial('VillageNature_flowersMat_' + k, scene);
    fm.diffuseColor = new Color3(0.92, 0.92, 0.90); fm.emissiveColor = new Color3(0.36, 0.35, 0.33); fm.specularColor = Color3.Black(); fm.backFaceCulling = false;
    fl.material = fm; fl.useVertexColors = true; fl.isPickable = false; fl.receiveShadows = false; fl.thinInstanceAdd(fsets[i]); fl.freezeWorldMatrix(); out.push(fl);
  });

  for (const [k, ms] of Object.entries(bins)) {
    const merged = Mesh.MergeMeshes(ms, true, true);
    if (!merged) continue;
    merged.name = 'VillageNature_' + k; merged.material = k === 'cobble' || k === 'flags' ? merged.material : mat(k);
    merged.isPickable = false; merged.receiveShadows = true; merged.freezeWorldMatrix();
    out.push(merged);
  }
  return out;
}

// Vertex-colored, terrain-draped cobble strip along a polyline; softly darkened mossy border stones
function drapeStrip(scene: Scene, OX: number, OZ: number, gAt: (x: number, z: number) => number, pts: [number, number][], width: number,
  skip: (x: number, z: number) => boolean, R: () => number, add: (k: string, m: Mesh) => Mesh) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], across = 4;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.ceil(len / 0.7));
    const nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let i = 0; i < steps; i++) for (let j = 0; j < across; j++) {
      const t0 = i / steps, t1 = (i + 1) / steps, u0 = (j / across - 0.5) * width, u1 = ((j + 1) / across - 0.5) * width;
      const cx = ax + (bx - ax) * (t0 + t1) / 2 + nx * (u0 + u1) / 2, cz = az + (bz - az) * (t0 + t1) / 2 + nz * (u0 + u1) / 2;
      if (skip(cx, cz)) continue;
      const edge = j === 0 || j === across - 1, v = 0.74 + R() * 0.14 - (edge ? 0.07 : 0);
      const base = pos.length / 3;
      for (const [t, u] of [[t0, u0], [t0, u1], [t1, u0], [t1, u1]]) {
        const x = ax + (bx - ax) * t + nx * u, z = az + (bz - az) * t + nz * u;
        pos.push(OX + x, gAt(x, z) + 0.036, OZ + z); col.push(v * 1.02, v * 0.98, v * 0.90, 1);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
  }
  if (!idx.length) return;
  const m = new Mesh('vnLane', scene); const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
  const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals); vd.normals = normals; vd.applyToMesh(m);
  const mt = new StandardMaterial('VillageNature_cobble', scene); mt.diffuseColor = new Color3(0.88, 0.85, 0.78); mt.emissiveColor = new Color3(0.08, 0.075, 0.065); mt.specularColor = Color3.Black(); mt.zOffset = -1; mt.backFaceCulling = false;
  m.useVertexColors = true; m.material = mt; add('cobble', m);
}

function drapeDisc(scene: Scene, name: string, OX: number, OZ: number, gAt: (x: number, z: number) => number, cx: number, cz: number, r: number, lift: number,
  cA: number[], cB: number[], R: () => number, add: (k: string, m: Mesh) => Mesh) {
  const NR = 6, NA = 28, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const r0 = (i / NR) * r, r1 = ((i + 1) / NR) * r, a0 = (j / NA) * Math.PI * 2, a1 = ((j + 1) / NA) * Math.PI * 2;
    const c = R() < 0.5 ? cA : cB, k = 0.9 + R() * 0.14, base = pos.length / 3;
    for (const [rr, aa] of [[r0, a0], [r0, a1], [r1, a0], [r1, a1]]) { const x = cx + Math.cos(aa) * rr, z = cz + Math.sin(aa) * rr; pos.push(OX + x, gAt(x, z) + lift, OZ + z); col.push(c[0] * k, c[1] * k, c[2] * k, 1); }
    idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
  }
  const m = new Mesh(name, scene); const vd = new VertexData(); vd.positions = pos; vd.indices = idx; vd.colors = col;
  const normals: number[] = []; VertexData.ComputeNormals(pos, idx, normals); vd.normals = normals; vd.applyToMesh(m);
  const mt = new StandardMaterial(name + '_mat', scene); mt.diffuseColor = new Color3(0.84, 0.82, 0.79); mt.emissiveColor = new Color3(0.10, 0.10, 0.095); mt.specularColor = Color3.Black(); mt.zOffset = -1; mt.backFaceCulling = false;
  m.useVertexColors = true; m.material = mt; add('flags', m);
}
