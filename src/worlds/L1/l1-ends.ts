// Painterly vistas for the two OPEN ends of the Level 1 side fences (Paul, Dec 2026). Visual only: no colliders, no
// shade occluders, no shadow casters, so collision, gameplay, the solver and the fence checks are untouched.
// Each end is layered for real parallax as the camera moves:
//   foreground framing (oaks / pink bushes just outside the fence line) -> midground path, stones or lanterns ->
//   drifting mist veils at several depths (curved, fog-blended) -> soft light shafts -> a curved painted matte card.
//  - South end (stop at z ~ -4, behind Foto's start): a misty dawn trail winding back into soft haze; the trail fades
//    into the first mist veil right at the stop so the edge reads as "the way you came", not a wall.
//  - North end (z = 264, past First Bloom): the path runs on through a timber archway with a signpost and lantern
//    posts toward an open pastel village (painted) with rooftops, chimney smoke and warm lantern glow in the haze.
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import {
  boxGeo, coneVD, cylVD, icoVD, mergeGeos, rotateXVD, rotateYVD, rotateZVD, scaleVD, translateVD, vdToMesh, withColor,
} from '../../engine/geometry.js';
import { hexToLinearColor3 } from '../../core/math.js';
import type { EngineKit, WorldInstance } from '../../types/index.js';
import { buildOakTreeInstances, buildPinkBushInstances, type FloraPlacement } from '../flora.js';
import { NORTH_VISTA_WEBP, SOUTH_VISTA_WEBP } from './l1-ends-art.js';
import { buildTempleHorizon } from './temple-horizon.js';

type GAt = (lx: number, lz: number) => number;
const HAZE = 0xf3e2bd; // Golden Dew dawn haze (close to the preset fog 0xf2dcaa, a touch paler)

function paint(vd: VertexData, hex: number, tint = 1): VertexData {
  const c = hexToLinearColor3(hex);
  return withColor(vd, (_p, n, out) => {
    const up = 0.78 + 0.22 * Math.max(0, n.y);
    out.set(c.r * up * tint, c.g * up * tint, c.b * up * tint);
  });
}

/**
 * Curved vertical card (arc around a pivot) so it never reads as a flat billboard: `dir` +1 = looking +z (north),
 * -1 = looking -z (south). u runs left -> right as seen from the pivot; v bottom -> top. `alpha(v)` sets vertex alpha.
 */
function arcCard(o: {
  cx: number; cz: number; dir: 1 | -1; R: number; span: number; yb: (x: number, z: number) => number; H: number;
  segs?: number; uRep?: number; alpha?: (v: number, u: number) => number; wobble?: (u: number) => number; rows?: number;
}): VertexData {
  const segs = o.segs ?? 24;
  const rows = Math.max(1, o.rows ?? 1); // extra rows let a card ramp its alpha over height (soft foot) instead of a hard bottom edge
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const th = (u * 2 - 1) * o.span;
    const x = o.cx + o.dir * o.R * Math.sin(th);
    const z = o.cz + o.dir * o.R * Math.cos(th);
    const y0 = o.yb(x, z);
    const h = o.H * (o.wobble ? o.wobble(u) : 1);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      pos.push(x, y0 + h * v, z);
      uv.push(u * (o.uRep ?? 1), v);
      const a = o.alpha ? o.alpha(v, u) : 1;
      col.push(1, 1, 1, a);
    }
  }
  const stride = rows + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * stride + j, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const vd = new VertexData();
  vd.positions = pos;
  vd.indices = idx;
  vd.uvs = uv;
  vd.colors = col;
  const n: number[] = [];
  VertexData.ComputeNormals(pos, idx, n);
  vd.normals = n;
  return vd;
}

/** Ground ribbon with soft (alpha 0) outer edges and a colour fade into haze along its length. */
function softRibbon(pts: { x: number; z: number; hw: number; y: number; col: number; k: number; a: number }[]): VertexData {
  const pos: number[] = [], idx: number[] = [], col: number[] = [];
  const h = hexToLinearColor3(HAZE);
  pts.forEach((p) => {
    const c = hexToLinearColor3(p.col);
    const r = c.r + (h.r - c.r) * p.k, g = c.g + (h.g - c.g) * p.k, b = c.b + (h.b - c.b) * p.k;
    // 4 verts across: soft edge, core, core, soft edge
    for (const [off, al] of [[-1.0, 0], [-0.55, 1], [0.55, 1], [1.0, 0]] as const) {
      pos.push(p.x + off * p.hw, p.y, p.z);
      col.push(r, g, b, al * p.a);
    }
  });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 4, up = pts[i + 1].z >= pts[i].z;
    for (let k = 0; k < 3; k++) {
      const p0 = a + k, p1 = a + k + 1, q0 = a + 4 + k, q1 = a + 4 + k + 1;
      if (up) idx.push(p0, p1, q0, p1, q1, q0);
      else idx.push(p0, q0, p1, p1, q0, q1);
    }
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

/** Upright quad in the xy plane with 0..1 UVs, both sides. */
function quad(w: number, h: number, y0 = 0): VertexData {
  const q = new VertexData();
  q.positions = [-w / 2, y0, 0, w / 2, y0, 0, w / 2, y0 + h, 0, -w / 2, y0 + h, 0];
  q.indices = [0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3];
  q.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
  q.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  return q;
}

function canvasTex(scene: Scene, name: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, wrapU = false) {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  const c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.clearRect(0, 0, w, h);
  draw(c);
  t.hasAlpha = true;
  t.update(false);
  if (wrapU) t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.CLAMP_ADDRESSMODE;
  return t;
}

/** Soft drifting mist band: opaque-ish at the bottom, breaking into soft wisps at the top (tileable in u). */
function mistTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'L1EndsMistTex', 256, 64, (c) => {
    const img = c.createImageData(256, 64);
    let seed = 7;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const oct = [4, 9, 17].map((f) => ({ f, ph: Array.from({ length: f }, () => rnd()) }));
    const noise = (u: number) => {
      let v = 0, a = 0.55;
      for (const o of oct) {
        const x = u * o.f, i = Math.floor(x), t = x - i, s = t * t * (3 - 2 * t);
        v += a * (o.ph[i % o.f] * (1 - s) + o.ph[(i + 1) % o.f] * s);
        a *= 0.5;
      }
      return v / 0.96;
    };
    for (let x = 0; x < 256; x++) {
      const top = 0.45 + 0.5 * noise(x / 256); // wispy top edge height (0..1 of the band)
      for (let y = 0; y < 64; y++) {
        const v = y / 63; // DynamicTexture is uploaded flipped: canvas row 0 ends up at v=0 (bottom)
        const k = Math.max(0, Math.min(1, (top - v) / Math.max(0.05, top)));
        const a = Math.pow(k, 0.85) * (0.82 + 0.18 * noise((x + y * 3) / 256 + 0.37));
        const o = (y * 256 + x) * 4;
        img.data[o] = 243; img.data[o + 1] = 226; img.data[o + 2] = 189; img.data[o + 3] = Math.round(255 * a);
      }
    }
    c.putImageData(img, 0, 0);
  }, true);
}

/** Ground mist: transparent where it meets the ground (bottom), soft body, wispy transparent top — no hard line. */
function groundMistTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'L1EndsGroundMistTex', 256, 64, (c) => {
    const img = c.createImageData(256, 64);
    let seed = 11;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const ph = Array.from({ length: 7 }, () => rnd());
    const noise = (u: number) => {
      const x = u * 7, i = Math.floor(x), t = x - i, s = t * t * (3 - 2 * t);
      return ph[i % 7] * (1 - s) + ph[(i + 1) % 7] * s;
    };
    const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let x = 0; x < 256; x++) {
      const top = 0.62 + 0.3 * noise(x / 256);
      for (let y = 0; y < 64; y++) {
        const v = y / 63; // canvas row 0 ends up at v=0 (bottom)
        const rise = ss(0.12, 0.5, v); // fade in above the ground line
        const fall = 1 - ss(top * 0.55, top, v);
        const a = rise * fall * 0.9;
        const o = (y * 256 + x) * 4;
        img.data[o] = 243; img.data[o + 1] = 226; img.data[o + 2] = 189; img.data[o + 3] = Math.round(255 * a);
      }
    }
    c.putImageData(img, 0, 0);
  }, true);
}

/** Soft light-print of Foto's cloven hoof: two small teardrops side by side (tip toward +v = the way Foto walks), glowing, no hard edge. */
function lightPrintTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'L1EndsLightPrintTex', 64, 64, (c) => {
    const drop = (cx: number) => {
      c.save();
      c.translate(cx, 34);
      // teardrop: rounder heel at the bottom, a narrower toe toward the top (canvas row 0 ends up at the top of the quad)
      const g = c.createRadialGradient(0, 3, 0, 0, 3, 17);
      g.addColorStop(0, 'rgba(255,246,220,0.95)');
      g.addColorStop(0.5, 'rgba(255,236,190,0.6)');
      g.addColorStop(1, 'rgba(255,230,176,0)');
      c.fillStyle = g;
      c.scale(0.52, 1);
      c.beginPath();
      c.ellipse(0, 6, 15, 17, 0, 0, Math.PI * 2);
      c.ellipse(0, -9, 10, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };
    drop(23);
    drop(41);
  });
}

function shaftTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'L1EndsShaftTex', 64, 128, (c) => {
    const gx = c.createLinearGradient(0, 0, 64, 0);
    gx.addColorStop(0, 'rgba(255,219,153,0)');
    gx.addColorStop(0.5, 'rgba(255,219,153,1)');
    gx.addColorStop(1, 'rgba(255,219,153,0)');
    c.fillStyle = gx;
    c.fillRect(0, 0, 64, 128);
    c.globalCompositeOperation = 'destination-in';
    const gy = c.createLinearGradient(0, 0, 0, 128);
    gy.addColorStop(0, 'rgba(255,255,255,0.0)');
    gy.addColorStop(0.25, 'rgba(255,255,255,0.9)');
    gy.addColorStop(0.7, 'rgba(255,255,255,0.6)');
    gy.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gy;
    c.fillRect(0, 0, 64, 128);
  });
}

function glowTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, 'L1EndsGlowTex', 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

export function buildL1EndDressing(K: EngineKit, w: WorldInstance, origin: { OX: number; OZ: number }, gAt: GAt) {
  const { OX, OZ } = origin;
  const scene = K.scene;
  const group = new TransformNode('L1EndDressing', scene);
  group.parent = w.group;
  // Temple of Light: painted backdrop card on the far horizon (see temple-horizon.ts)
  const templeCard = buildTempleHorizon(scene, group, K.rawQuality || K.quality);
  const templeObs = scene.onBeforeRenderObservable.add(() => templeCard.update());
  group.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(templeObs));
  const hazeC = hexToLinearColor3(HAZE);
  const gy = (x: number, z: number) => gAt(x, z);
  const gyW = (x: number, z: number) => gAt(x - OX, Math.max(-6, Math.min(z - OZ, 262)));

  const vcMat = new StandardMaterial('L1EndsVertexColor', scene);
  vcMat.diffuseColor = Color3.White();
  vcMat.specularColor = Color3.Black();
  vcMat.emissiveColor = new Color3(0.95, 0.92, 0.88); // unlit pastel: stays readable in Anti-Sun twilight
  vcMat.disableLighting = true;
  const softMat = vcMat.clone('L1EndsSoftVC') as StandardMaterial;
  softMat.disableDepthWrite = true;
  softMat.backFaceCulling = false;

  const meshes: Mesh[] = [];
  const add = (name: string, parts: VertexData[], mat: StandardMaterial = vcMat, alpha = false) => {
    const m = vdToMesh(name, parts.length === 1 ? parts[0] : mergeGeos(parts), mat, scene) as Mesh;
    m.parent = group;
    m.isPickable = false;
    m.receiveShadows = false;
    m.useVertexColors = true;
    if (alpha) m.hasVertexAlpha = true;
    meshes.push(m);
    return m;
  };

  // Shared textures / materials ---------------------------------------------------------------------------------------
  const shaftTex = shaftTexture(scene);
  const glowTex = glowTexture(scene);

  const cardMat = (name: string, url: string) => {
    const t = new Texture(url, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
    t.hasAlpha = true;
    t.wrapU = Texture.CLAMP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    const m = new StandardMaterial(name, scene);
    // StandardMaterial ADDS emissiveColor to the emissive texture, so keep the colour black and scale with level
    t.level = 1.0;
    m.emissiveTexture = t;
    m.opacityTexture = t;
    m.emissiveColor = Color3.Black();
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.disableLighting = true;
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    m.transparencyMode = 2;
    m.fogEnabled = false; // painted with its own aerial perspective
    return m;
  };
  const veilMat = (name: string, speed: number, ground = false) => {
    const t = ground ? groundMistTexture(scene) : mistTexture(scene);
    t.name = name + 'Tex';
    const m = new StandardMaterial(name, scene);
    m.emissiveTexture = t;
    m.opacityTexture = t;
    m.emissiveColor = Color3.Black(); // haze colour is baked into the mist texture
    m.diffuseColor = Color3.Black();
    m.specularColor = Color3.Black();
    m.disableLighting = true;
    m.backFaceCulling = false;
    m.disableDepthWrite = true;
    m.transparencyMode = 2;
    m.fogEnabled = false;
    drift.push({ t: t as Texture, speed });
    return m;
  };
  const shaftMat = new StandardMaterial('L1EndsShaftMat', scene);
  shaftMat.emissiveTexture = shaftTex;
  shaftMat.opacityTexture = shaftTex;
  shaftMat.diffuseColor = Color3.Black();
  shaftMat.emissiveColor = Color3.Black(); // warm tint baked into the shaft texture
  shaftMat.specularColor = Color3.Black();
  shaftMat.disableLighting = true;
  shaftMat.backFaceCulling = false;
  shaftMat.disableDepthWrite = true;
  shaftMat.alpha = 0.14;
  shaftMat.alphaMode = Constants.ALPHA_ADD;
  shaftMat.fogEnabled = false;
  const glowMat = new StandardMaterial('L1EndsGlowMat', scene);
  glowMat.emissiveTexture = glowTex;
  glowMat.opacityTexture = glowTex;
  glowMat.diffuseColor = Color3.Black();
  glowMat.emissiveColor = Color3.Black(); // tint comes from vertex colours
  glowMat.specularColor = Color3.Black();
  glowMat.disableLighting = true;
  glowMat.backFaceCulling = false;
  glowMat.disableDepthWrite = true;
  glowMat.alphaMode = Constants.ALPHA_ADD;
  glowMat.alpha = 0.85;
  glowMat.fogEnabled = false;

  const printTex = lightPrintTexture(scene);
  const printMat = new StandardMaterial('L1EndsLightPrintMat', scene);
  printMat.emissiveTexture = printTex;
  printMat.opacityTexture = printTex;
  printMat.diffuseColor = Color3.Black();
  printMat.emissiveColor = Color3.Black(); // warm tint baked into the texture; brightness from vertex colour
  printMat.specularColor = Color3.Black();
  printMat.disableLighting = true;
  printMat.backFaceCulling = false;
  printMat.disableDepthWrite = true;
  printMat.alphaMode = Constants.ALPHA_ADD;
  printMat.fogEnabled = false;

  const drift: { t: Texture; speed: number }[] = [];
  const tiltFade: Mesh[] = []; // south mist layers: faded out as the camera tilts down onto them (no flat ribbons / hard intersections)
  const portraitSkip: Mesh[] = []; // full-width translucent layers the painted card already implies: skipped on tall (portrait) screens to save fill-rate
  const veil = (name: string, cx: number, cz: number, dir: 1 | -1, R: number, span: number, H: number, a: number, speed: number, idx: number, ground = false, lift = 0) => {
    const vd = arcCard({
      cx, cz, dir, R, span, H, segs: 28, uRep: Math.max(1, Math.round((R * span * 2) / 40)),
      yb: (x, z) => gyW(x, z) - 0.6 + lift,
      alpha: (_v, u) => a * Math.min(1, Math.sin(Math.PI * u) * 2.2),
      wobble: (u) => 0.8 + 0.2 * Math.sin(u * 9.0 + R),
    });
    const m = add(name, [vd], veilMat(name + 'Mat', speed, ground), true);
    m.alphaIndex = idx;
    return m;
  };
  const card = (name: string, url: string, cx: number, cz: number, dir: 1 | -1, R: number, span: number, yb: number, H: number, foot = 0) => {
    // foot = how far (0..1 of the card height) the bottom fades in; the south card needs it so its painted ground melts into the meadow
    const vd = arcCard({ cx, cz, dir, R, span, H, segs: 32, yb: () => yb, rows: foot > 0 ? 8 : 1, alpha: (v) => (foot > 0 ? Math.min(1, Math.max(0, (v - foot * 0.35) / (foot * 0.65))) ** 1.4 : 1) });
    const m = add(name, [vd], cardMat(name + 'Mat', url), true);
    m.alphaIndex = 0;
    return m;
  };
  const shafts = (name: string, list: [number, number, number, number, number][]) => {
    // [x, z, width, height, tilt] local; tilted toward +x (light from the upper left as painted)
    const parts: VertexData[] = [];
    for (const [x, z, sw, sh, tilt] of list) {
      const q = quad(sw, sh, 0);
      rotateZVD(q, tilt);
      translateVD(q, OX + x, gy(Math.max(-6, Math.min(x, 10)), Math.max(-6, Math.min(z, 262))) - 1, OZ + z);
      parts.push(q);
    }
    const m = vdToMesh(name, mergeGeos(parts), shaftMat, scene) as Mesh;
    m.parent = group;
    m.isPickable = false;
    m.alphaIndex = 6;
    meshes.push(m);
    return m;
  };

  const oaks: FloraPlacement[] = [];
  const bushes: FloraPlacement[] = [];
  const oak = (x: number, z: number, s: number, yaw: number) => oaks.push({ x: OX + x, y: gyW(OX + x, OZ + z) - 0.1, z: OZ + z, s, yaw });
  const bush = (x: number, z: number, s: number, yaw: number) => bushes.push({ x: OX + x, y: gyW(OX + x, OZ + z) - 0.05, z: OZ + z, s, yaw });

  // ------------------------------------------------------------------ South end: the misty trail Foto came in on
  {
    const S = -1 as const, cx = OX, cz = OZ + 10;
    // Trail: from behind the Dawn Shrine, winding back out and fading into the first veil right at the stop (z ~ -4)
    const trail: { x: number; z: number; hw: number; y: number; col: number; k: number; a: number }[] = [];
    for (const z of [3.5, 1.5, -0.5, -2.5, -4, -6, -9, -13]) {
      const x = -1.6 + 1.4 * Math.sin(z * 0.16);
      const k = Math.max(0, Math.min(1, (1 - z) / 11)) ** 1.1;
      const a = (1 - Math.max(0, Math.min(1, (-4 - z) / 9))) * Math.min(1, (3.5 - z) / 2);
      trail.push({ x: OX + x, z: OZ + z, hw: 1.5 - Math.max(0, -z) * 0.03, y: gy(x, Math.max(z, -6)) + 0.05, col: 0xcfb289, k: k * 0.9, a: 0.9 * a });
    }
    const tr = add('L1SouthTrail', [softRibbon(trail)], softMat, true);
    tr.alphaIndex = 1;

    // Footprints of light trailing in out of the mist: small cloven hoof prints (alternating left/right, turned along the trail),
    // brightest by Foto's feet and thinning to nothing well before the mist, so they read as a trail of steps, not dashes.
    const prints: VertexData[] = [];
    for (let i = 0; i < 12; i++) {
      const z = 3.4 - i * 0.78;
      const side = i % 2 ? 1 : -1;
      const x = -1.6 + 1.4 * Math.sin(z * 0.16) + side * 0.2;
      const heading = Math.atan2(1.4 * 0.16 * Math.cos(z * 0.16), -1);
      const f = quad(0.5, 0.58, -0.29);
      rotateXVD(f, -Math.PI / 2); // lay flat on the ground, toe toward +z
      rotateYVD(f, -heading * 0.9 + side * 0.07);
      translateVD(f, OX + x, gy(x, z) + 0.04, OZ + z);
      const k = Math.max(0, 1 - i / 11) ** 1.3 * 1.0;
      prints.push(withColor(f, (_p, _n, out) => out.set(k, k, k)));
    }
    const pm = add('L1SouthFootprints', prints, printMat, true);
    pm.alphaIndex = 2;

    // Ground haze across the seam where the textured meadow ends (z ~ -10) and the flat far skirt begins: a horizontal strip lying on the
    // ground whose alpha fades smoothly to nothing on every side, so there is no vertical edge and no depth intersection to catch the eye
    // when the camera tilts down (the mist curtains fade out in that case; see tiltFade).
    {
      const hz = hexToLinearColor3(HAZE);
      const rows: [number, number][] = [[-2, 0], [-5, 0.22], [-8, 0.42], [-10.1, 0.5], [-13, 0.44], [-17, 0.3], [-22, 0.14], [-27, 0]];
      const xs = [-24, -18, -12, -6, 0, 6, 12, 18, 24];
      const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      const pos: number[] = [], col: number[] = [], idx: number[] = [];
      for (const [z, a] of rows) {
        for (const x of xs) {
          const t = Math.max(0, Math.min(1, (-10.1 - z) / 31.8));
          const y = z > -10.1 ? gy(x, Math.max(z, -6)) + 0.05 : 1.0 + 0.8 * t + 0.07; // follows the flattened skirt
          pos.push(OX + x, y, OZ + z);
          col.push(hz.r, hz.g, hz.b, a * (1 - ss(14, 24, Math.abs(x))));
        }
      }
      const W = xs.length;
      for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < W - 1; c++) {
        const a = r * W + c, b = a + 1, d = a + W, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
      const vd = new VertexData();
      vd.positions = pos; vd.indices = idx; vd.colors = col;
      const n: number[] = [];
      VertexData.ComputeNormals(pos, idx, n);
      vd.normals = n;
      const hm = add('L1SouthGroundHaze', [vd], softMat, true);
      hm.alphaIndex = 3;
    }

    // Mossy standing stones: one by the stop, two more fading into the mist (midground depth)
    const stones: VertexData[] = [];
    const stone = (x: number, z: number, s: number, lean: number) => {
      const y = gy(x, Math.max(z, -6));
      const st = icoVD(0.75 * s, 1);
      scaleVD(st, 1.0, 1.9, 0.75);
      rotateZVD(st, lean);
      translateVD(st, OX + x, y + 1.15 * s, OZ + z);
      const moss = icoVD(0.62 * s, 1);
      scaleVD(moss, 0.82, 0.42, 0.62);
      translateVD(moss, OX + x + lean * -1.2, y + 2.15 * s, OZ + z);
      const base = icoVD(0.5 * s, 0);
      scaleVD(base, 1.4, 0.35, 1.1);
      translateVD(base, OX + x + 0.5 * s, y + 0.08, OZ + z + 0.3);
      stones.push(paint(st, 0xc2bcae), paint(moss, 0x98b46c), paint(base, 0xb0ab9e));
    };
    stone(-8.0, -2.4, 1, 0.08);
    stone(5.2, -9.5, 0.85, -0.1);
    stone(-6.4, -16, 0.95, 0.12);
    add('L1SouthStones', stones);

    // Foreground framing + midground trees and pink bushes (outside the walkable space)
    oak(-14.2, -2.5, 1.2, 0.6); oak(14.0, -4.5, 1.15, 2.4);
    oak(-11.5, -19, 1.0, 1.7); oak(12.5, -24, 1.05, 4.0); oak(-21, -30, 0.95, 2.9); oak(22, -16, 1.0, 5.2);
    bush(-5.8, -6.5, 0.95, 0.3); bush(6.8, -5.2, 1.05, 1.9); bush(9.5, -14, 0.9, 3.3); bush(-10.5, -9, 1.0, 4.6);

    // Light shafts slanting through the mist from the upper left
    const sh = shafts('L1SouthShafts', [[-9, -22, 3.2, 22, -0.42], [-2, -28, 2.4, 20, -0.42], [6, -20, 2.0, 16, -0.4]]);
    portraitSkip.push(sh); tiltFade.push(sh);

    // Mist veils: the first sits right at the stop so the trail melts into it there
    // Nearest veil sits right at the z ~ -4 stop: soft where it meets the ground so the trail dissolves into mist
    tiltFade.push(veil('L1SouthVeil1', cx, cz, S, 14.5, 1.0, 4.2, 0.7, 0.006, 5, true));
    tiltFade.push(veil('L1SouthVeil2', cx, cz, S, 24, 0.95, 5.0, 0.6, 0.004, 4, true, 0.9));
    const v3 = veil('L1SouthVeil3', cx, cz, S, 30, 0.9, 3.0, 0.42, 0.003, 3, true, 1.1);
    portraitSkip.push(v3); tiltFade.push(v3);
    tiltFade.push(veil('L1SouthVeil4', cx, cz, S, 35, 0.66, 3.4, 0.62, 0.002, 2, true, 1.3));

    // Painted matte: misty dawn trail winding back into haze
    card('L1SouthVista', SOUTH_VISTA_WEBP, cx, cz, S, 38, 0.6, gy(0, -6) - 1.6, 15, 0.3);

    // Faint glowing motes drifting in along the trail
    const motes: VertexData[] = [];
    let seed = 12345;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 24; i++) {
      const z = 8 - rnd() * 20;
      const x = -1.6 + 1.4 * Math.sin(z * 0.16) + (rnd() - 0.5) * 6;
      const y = gy(x, Math.max(z, -6)) + 0.4 + rnd() * 1.8;
      for (const rot of [0, Math.PI / 2]) {
        const s = 0.18 + rnd() * 0.14;
        const q = quad(s, s, -s / 2);
        rotateYVD(q, rot);
        translateVD(q, OX + x, y, OZ + z);
        motes.push(paint(q, 0xffe6a8));
      }
    }
    const mm = add('L1SouthMotes', motes, glowMat);
    mm.alphaIndex = 7;
  }

  // ------------------------------------------------------------------ North end: the way on toward the village
  {
    const N = 1 as const, cx = OX, cz = OZ + 250;
    const path: { x: number; z: number; hw: number; y: number; col: number; k: number; a: number }[] = [];
    for (const z of [252, 258, 264, 270, 277, 285, 294, 304]) {
      const x = 1.2 * Math.sin((z - 252) * 0.07);
      const k = Math.max(0, Math.min(1, (z - 268) / 34)) ** 1.2;
      const a = 1 - Math.max(0, Math.min(1, (z - 286) / 18));
      path.push({ x: OX + x, z: OZ + z, hw: 1.7 - Math.max(0, z - 264) * 0.018, y: gy(x, Math.min(z, 262)) + 0.04, col: 0xc9ad84, k, a: 0.92 * a });
    }
    const pm = add('L1NorthPath', [softRibbon(path)], softMat, true);
    pm.alphaIndex = 1;

    // Timber archway just past the opening (frames the village), signpost and lantern posts along the path
    const wood: VertexData[] = [];
    const az = 268.5;
    for (const side of [-1, 1]) {
      const px = side * 3.1;
      const post = boxGeo(0.3, 3.4, 0.3);
      translateVD(post, OX + px, gy(px, 262) + 1.7, OZ + az);
      wood.push(paint(post, 0x6e4a2c));
      // little flower boxes at the post feet
      const fb = icoVD(0.45, 1);
      scaleVD(fb, 1.0, 0.6, 1.0);
      translateVD(fb, OX + px, gy(px, 262) + 0.3, OZ + az);
      wood.push(paint(fb, 0x8fb070));
    }
    const beam = boxGeo(7.0, 0.32, 0.34);
    translateVD(beam, OX, gy(0, 262) + 3.42, OZ + az);
    wood.push(paint(beam, 0x7a5232));
    const ridge = boxGeo(7.6, 0.2, 0.8);
    translateVD(ridge, OX, gy(0, 262) + 3.7, OZ + az);
    wood.push(paint(ridge, 0xb98a6a));
    const sx = 3.0, sz = 266.2;
    const sp = cylVD(0.07, 0.09, 1.9, 6, false);
    translateVD(sp, OX + sx, gy(sx, 262) + 0.95, OZ + sz);
    wood.push(paint(sp, 0x6a4628));
    const board = boxGeo(1.25, 0.34, 0.06);
    translateVD(board, OX + sx - 0.45, gy(sx, 262) + 1.62, OZ + sz);
    wood.push(paint(board, 0xd9bb8a));
    const tip = coneVD(0.2, 0.3, 4);
    rotateZVD(tip, Math.PI / 2);
    translateVD(tip, OX + sx - 1.2, gy(sx, 262) + 1.62, OZ + sz);
    wood.push(paint(tip, 0xd9bb8a));
    const lanterns: [number, number, number][] = [[-2.4, 274, 2.3], [2.6, 282, 2.2], [-2.2, 291, 2.1]];
    const glows: VertexData[] = [];
    for (const [x, z, h] of lanterns) {
      const y = gy(x, 262);
      const p = cylVD(0.06, 0.08, h, 6, false);
      translateVD(p, OX + x, y + h / 2, OZ + z);
      wood.push(paint(p, 0x5a3c22));
      const arm = boxGeo(0.5, 0.06, 0.06);
      translateVD(arm, OX + x + 0.2 * Math.sign(-x), y + h - 0.05, OZ + z);
      wood.push(paint(arm, 0x5a3c22));
      const lb = boxGeo(0.24, 0.34, 0.24);
      translateVD(lb, OX + x + 0.42 * Math.sign(-x), y + h - 0.3, OZ + z);
      wood.push(paint(lb, 0xffd28a, 1.15));
      for (const rot of [0, Math.PI / 2]) {
        const q = quad(1.6, 1.6, -0.8);
        rotateYVD(q, rot);
        translateVD(q, OX + x + 0.42 * Math.sign(-x), y + h - 0.3, OZ + z);
        glows.push(paint(q, 0xffc46a));
      }
    }
    add('L1NorthArchSign', wood);
    const gm = add('L1NorthLanternGlow', glows, glowMat);
    gm.alphaIndex = 7;

    // Foreground framing + midground trees and pink bushes along the path (outside the walkable space)
    oak(-13.8, 266.5, 1.25, 1.1); oak(13.4, 269, 1.2, 3.6);
    oak(-9.5, 284, 1.0, 2.2); oak(10.5, 292, 1.05, 0.4); oak(-17, 300, 0.95, 4.4); oak(18, 286, 1.0, 5.6);
    bush(-4.6, 271.5, 1.0, 0.8); bush(4.8, 276, 1.05, 2.6); bush(-5.6, 286, 0.95, 4.1); bush(6.2, 296, 0.9, 1.4);

    shafts('L1NorthShafts', [[-12, 300, 3.0, 22, -0.4], [-4, 308, 2.4, 20, -0.42], [7, 298, 2.0, 16, -0.38]]);

    veil('L1NorthVeil1', cx, cz, N, 27, 0.95, 2.6, 0.4, 0.005, 5);
    veil('L1NorthVeil2', cx, cz, N, 34, 0.9, 2.8, 0.4, 0.004, 4);
    veil('L1NorthVeil3', cx, cz, N, 39, 0.66, 3.2, 0.58, 0.003, 3);

    // Painted matte: the open village ahead (rooftops, chimney smoke, lantern glow), up a gentle rise
    card('L1NorthVista', NORTH_VISTA_WEBP, cx, cz, N, 42, 0.6, gy(0, 262) - 1.4, 15.5);
  }

  // South ledge fix (Sentinel D2): the far terrain skirt starts 10 m past the stop as a flat tan shelf that steps up unevenly (4.2 m on
  // the left of x = 0, 2.1 m on the right) and cut the painted card and the trail off in a hard band. Visual only (the skirt is far
  // scenery, never collision): flatten its first 32 m in front of the stop and grade its colour from the meadow's green into the
  // painted vista's haze, so the ground simply carries on into the picture.
  // (The skirt is built after the level, so this runs on the first frame(s) in which it exists.)
  {
    let tries = 0;
    const fixSkirt = (): boolean => {
      const skirt = scene.getMeshByName('TerrainFarSkirt') as Mesh | null;
      const P = skirt?.getVerticesData(VertexBuffer.PositionKind, true, true);
      const C = skirt?.getVerticesData(VertexBuffer.ColorKind, true, true);
      if (!skirt || !P || !C || C.length / 4 !== P.length / 3) return false;
      const near = hexToLinearColor3(0x86a64c), far = hexToLinearColor3(0xd6c690);
      const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < P.length / 3; i++) {
        const x = P[i * 3] - OX, z = P[i * 3 + 2] - OZ;
        if (z > -9 || z < -46 || Math.abs(x) > 70) continue;
        const t = Math.max(0, Math.min(1, (-10.1 - z) / 31.8));
        const flat = 1 - ss(13, 30, Math.abs(x)); // the side hills keep their shape
        // Meet the terrain edge (y 1.0 at z -10) with no gap: the original skirt tucks 0.14 m below it and 0.1 m outward, which showed
        // up as a thin dark seam line when the camera looks down. Ring 0 now starts 2 cm under the terrain edge, then rises gently.
        if (z > -10.4) P[i * 3 + 2] = OZ - 9.98;
        P[i * 3 + 1] += ((t < 0.01 ? 0.98 : 1.0 + 0.8 * t) - P[i * 3 + 1]) * flat;
        const k = ss(0.0, 0.42, t) * 0.95 * flat;
        C[i * 4] += (near.r + (far.r - near.r) * k - C[i * 4]) * Math.max(flat, 0.0);
        C[i * 4 + 1] += (near.g + (far.g - near.g) * k - C[i * 4 + 1]) * Math.max(flat, 0.0);
        C[i * 4 + 2] += (near.b + (far.b - near.b) * k - C[i * 4 + 2]) * Math.max(flat, 0.0);
      }
      skirt.setVerticesData(VertexBuffer.PositionKind, P, false); // re-set (the skirt buffers are not updatable)
      skirt.setVerticesData(VertexBuffer.ColorKind, C, false);
      skirt.refreshBoundingInfo();
      return true;
    };
    if (!fixSkirt()) {
      const sObs = scene.onBeforeRenderObservable.add(() => {
        if (fixSkirt() || ++tries > 600) scene.onBeforeRenderObservable.remove(sObs);
      });
      group.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(sObs));
    }
  }

  // Mist ribbons fix (Sentinel D-new-1): the south mist curtains are painted to be seen near the horizon. With the camera tilted down onto
  // them they show up as flat, crisp-edged diagonal ribbons (and hard intersections with the ground). So they fade out smoothly as the
  // view pitches down (fully gone by about 25 degrees below the horizon) and are left alone at the level camera. Visual only.
  {
    const tmp = new Vector3();
    let last = -1;
    const fadeObs = scene.onBeforeRenderObservable.add(() => {
      const cam = scene.activeCamera;
      let k = 1;
      if (cam && cam.globalPosition.z < OZ + 30) {
        cam.getDirectionToRef(Vector3.Forward(), tmp);
        const fy = scene.useRightHandedSystem ? -tmp.y : tmp.y; // forward.y (negative = looking down), handedness-safe
        k = 1 - Math.min(1, Math.max(0, (-fy - 0.18) / 0.2)); // look-down 0.18 -> full mist, 0.38 -> none
        k = k * k * (3 - 2 * k);
      }
      if (Math.abs(k - last) < 0.004) return;
      last = k;
      for (const m of tiltFade) { m.visibility = k; m.isVisible = k > 0.01; }
    });
    group.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(fadeObs));
  }

  // Portrait cost fix (Sentinel D2): on a tall screen the south veils and shafts cover the whole width several layers deep (about 28 fps
  // on the device). Two of the full-width layers are redundant with the painted card, so they are skipped while the canvas is portrait.
  {
    let wasTall: boolean | null = null;
    const eng = scene.getEngine();
    const tallObs = scene.onBeforeRenderObservable.add(() => {
      const tall = eng.getRenderHeight() > eng.getRenderWidth() * 1.05;
      if (tall === wasTall) return;
      wasTall = tall;
      for (const m of portraitSkip) m.setEnabled(!tall);
    });
    group.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(tallObs));
  }

  // Flora: one instanced set for both ends (visual only: no shadow casters, no shade occluders)
  const q = K.quality === 'high' ? 'high' : 'low';
  const og = buildOakTreeInstances(scene, oaks, { quality: q, parent: group });
  const bg = buildPinkBushInstances(scene, bushes, { quality: q, parent: group });
  for (const g of [og.group, bg.group]) for (const m of g.getChildMeshes()) m.isPickable = false;

  // Mist drifts slowly sideways (texture scroll only: no per-frame geometry work)
  const obs = scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    for (const d of drift) d.t.uOffset = (d.t.uOffset + d.speed * dt * 10) % 1;
  });
  group.onDisposeObservable.add(() => scene.onBeforeRenderObservable.remove(obs));
}
