// Temple of Light: the floating sky temple from the intro cutscene, shown as a Level 1 backdrop set piece.
// Procedural low-poly geometry, 2 draw calls total:
//   1. body: one merged flat-shaded mesh (rock island, marble temple, gold dome) with baked key light,
//      unlit ShaderMaterial (same aerial-haze + act-tint model as the skyline), opaque.
//   2. fx: one merged billboard mesh (Cosmic Flame, soft halo, cloud wisps) with a premultiplied-alpha
//      ShaderMaterial (flame + halo part-blend so they read on a bright sky, clouds blend), no depth write.
// Purely visual: never a shadow caster or receiver, never in w.occ / w.shadeCasters, no colliders, not pickable.
// It floats far beyond the north end of the meadow, well above the hills, so it never covers Foto or the path.
import { Color3, Vector3 } from '@babylonjs/core/Maths/math';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

import { clamp, hexToColor3 } from '../core/math.js';

Effect.ShadersStore['lumenSkyTempleVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
varying vec4 vCol;
void main(void) {
  vCol = color;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenSkyTempleFragmentShader'] = /* glsl */ `
precision highp float;
uniform vec3 uFogCol;
uniform vec3 uTintCol;
uniform float uTintMix;
uniform float uHaze;
uniform float uVein;
varying vec4 vCol;
void main(void) {
  // vCol.a: 1 = plain surface, < 1 = corruption vein (violet, brightens a touch as the Anti-Sun grows)
  float vein = 1.0 - vCol.a;
  vec3 base = vCol.rgb + vec3(0.55, 0.18, 0.85) * vein * uVein;
  base = mix(base, uTintCol, uTintMix);
  gl_FragColor = vec4(mix(base, uFogCol, uHaze), 1.0);
}
`;

Effect.ShadersStore['lumenSkyTempleFxVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
attribute vec2 uv2;
attribute vec4 color;
uniform mat4 world;
uniform mat4 view;
uniform mat4 viewProjection;
uniform float uTime;
varying vec2 vUv;
varying vec4 vCol;
varying float vKind;
varying float vSeed;
void main(void) {
  vUv = uv;
  vCol = color;
  vKind = uv2.y;
  vSeed = uv2.x;
  vec3 c = (world * vec4(position, 1.0)).xyz;
  float sc = length(world[0].xyz);
  vec3 right = vec3(view[0][0], view[1][0], view[2][0]);
  vec3 up = vec3(view[0][1], view[1][1], view[2][1]);
  float size = abs(uv2.x) * sc;
  vec2 off = uv * vec2(1.0, vKind < 0.5 ? 1.5 : 1.0);
  if (vKind > 1.5) off.x += 0.04 * sin(uTime * 0.25 + uv2.x);
  vec3 p = c + (right * off.x + up * off.y) * size;
  gl_Position = viewProjection * vec4(p, 1.0);
}
`;

Effect.ShadersStore['lumenSkyTempleFxFragmentShader'] = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uFogCol;
uniform float uFlame;
uniform float uHaze;
varying vec2 vUv;
varying vec4 vCol;
varying float vKind;
varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main(void) {
  vec2 q = vUv;
  if (vKind < 0.5) {
    // Cosmic Flame: teardrop, white-gold core, flickering tongue
    float y = q.y * 0.5 + 0.5;
    float wob = (noise(vec2(q.y * 3.0 - uTime * 2.6, uTime * 0.7)) - 0.5) * 0.35 * y;
    float w = mix(0.7, 0.04, pow(y, 0.9));
    float d = abs(q.x - wob) / max(w, 0.001);
    float body = (1.0 - smoothstep(0.25, 1.0, d)) * (1.0 - smoothstep(0.82, 1.0, y)) * smoothstep(0.0, 0.12, y);
    float core = (1.0 - smoothstep(0.0, 0.55, d)) * (1.0 - smoothstep(0.15, 0.75, y));
    // saturated gold-orange tongue with a small white-gold heart (reads on a cream dawn sky)
    vec3 c = mix(vec3(0.95, 0.38, 0.05), vec3(1.0, 0.68, 0.2), core);
    c = mix(c, vec3(1.0, 0.95, 0.75), smoothstep(0.5, 1.0, core) * 0.7);
    // blended (not added) so it still reads as a gold flame against the bright dawn sky; the core adds a little on top
    float a = body * uFlame;
    gl_FragColor = vec4(c * a, a);
  } else if (vKind < 1.5) {
    // Soft warm halo (additive), very gentle
    float r = length(q);
    float g = exp(-r * r * 3.2) * (1.0 - smoothstep(0.7, 1.0, r));
    // half blended, half added: tints a bright sky gold instead of vanishing into it
    float a = g * vCol.a * (0.85 + 0.15 * sin(uTime * 1.3 + vSeed)) * uFlame;
    gl_FragColor = vec4(vCol.rgb * a, a * 0.6);
  } else {
    // Cloud wisp: lumpy soft puff, blended
    float r = length(q * vec2(1.0, 1.7));
    float n = noise(q * 2.3 + vec2(vSeed * 3.1 + uTime * 0.02, vSeed)) * 0.55 + noise(q * 5.1 + vSeed) * 0.25;
    float a = (1.0 - smoothstep(0.25, 1.0, r + (0.5 - n) * 0.55)) * vCol.a;
    // lit tops, soft lavender-grey undersides so the wisps separate from a cream sky
    vec3 shadeCol = vCol.rgb * vec3(0.74, 0.72, 0.8);
    vec3 c = mix(mix(shadeCol, vCol.rgb, smoothstep(-0.7, 0.5, q.y)), uFogCol, uHaze * 0.8);
    gl_FragColor = vec4(c * a, a);
  }
}
`;

export interface SkyTempleOptions {
  /** World-space anchor (island top centre). */
  position: Vector3;
  /** Uniform scale (1 = island top radius 26 m). */
  scale?: number;
  /** Yaw in radians (0 = portico faces -Z, toward the Level 1 start). */
  yaw?: number;
  fogColor?: Color3 | number;
  /** Aerial-perspective haze toward the fog colour (0..0.9). */
  haze?: number;
  /** Parent node. */
  parent?: TransformNode | null;
}

export interface SkyTempleHandle {
  root: TransformNode;
  body: Mesh;
  fx: Mesh;
  update: (t: number) => void;
  setFogColor: (c: Color3 | number) => void;
  setTint: (c: Color3 | number, mix?: number) => void;
  /** 0..1 how loud the violet corruption veins read (driven by the Anti-Sun stages). */
  setCorruption: (k: number) => void;
  stats: { calls: number; tris: number; fxQuads: number };
  dispose: () => void;
}

// ---------------------------------------------------------------- geometry helpers (flat-shaded, baked light)
const KEY = new Vector3(0.55, 0.62, -0.56).normalize(); // warm key from the upper front-left, as in the intro
const KEY_COL = new Color3(1.0, 0.94, 0.8);
const SKY_COL = new Color3(0.62, 0.68, 0.78);

class Builder {
  pos: number[] = [];
  col: number[] = [];
  private shade(n: Vector3, c: Color3, gloss = 0): Color3 {
    const d = Math.max(0, Vector3.Dot(n, KEY));
    const sky = 0.5 + 0.5 * n.y;
    const r = c.r * (0.3 * SKY_COL.r * sky + 0.16 + 0.86 * d * KEY_COL.r) + gloss * Math.pow(d, 6);
    const g = c.g * (0.3 * SKY_COL.g * sky + 0.16 + 0.86 * d * KEY_COL.g) + gloss * Math.pow(d, 6) * 0.9;
    const b = c.b * (0.3 * SKY_COL.b * sky + 0.16 + 0.86 * d * KEY_COL.b) + gloss * Math.pow(d, 6) * 0.6;
    return new Color3(Math.min(1.2, r), Math.min(1.2, g), Math.min(1.2, b));
  }
  tri(a: Vector3, b: Vector3, c: Vector3, color: Color3, gloss = 0, vein = 0): void {
    const n = Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
    const s = this.shade(n, color, gloss);
    for (const p of [a, b, c]) {
      this.pos.push(p.x, p.y, p.z);
      this.col.push(s.r, s.g, s.b, 1 - vein);
    }
  }
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color3, gloss = 0, vein = 0): void {
    this.tri(a, b, c, color, gloss, vein);
    this.tri(a, c, d, color, gloss, vein);
  }
  /** Axis-aligned box (x0..x1, y0..y1, z0..z1); bottom face skipped when open. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Color3, bottom = false): void {
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
    this.quad(v(x0, y1, z0), v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), c); // top
    this.quad(v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), v(x1, y0, z0), c); // -z front
    this.quad(v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), v(x0, y0, z1), c); // +z back
    this.quad(v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), v(x0, y0, z0), c); // -x
    this.quad(v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), v(x1, y0, z1), c); // +x
    if (bottom) this.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), c);
  }
  /** Vertical prism / frustum around (cx, cz). */
  prism(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, sides: number, c: Color3, cap = true, gloss = 0, rot = 0): void {
    for (let i = 0; i < sides; i++) {
      const a0 = rot + (i / sides) * Math.PI * 2;
      const a1 = rot + ((i + 1) / sides) * Math.PI * 2;
      const p0 = new Vector3(cx + Math.cos(a0) * r0, y0, cz + Math.sin(a0) * r0);
      const p1 = new Vector3(cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0);
      const q0 = new Vector3(cx + Math.cos(a0) * r1, y1, cz + Math.sin(a0) * r1);
      const q1 = new Vector3(cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1);
      this.quad(p0, q0, q1, p1, c, gloss);
      if (cap && r1 > 0) this.tri(new Vector3(cx, y1, cz), q1, q0, c, gloss);
    }
  }
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildBody(): Builder {
  const B = new Builder();
  const R = rng(4711);
  const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // --- Floating rock island: jagged inverted cone, warm grey stone, a few faint violet veins underneath
  const SEG = 14;
  const rings = [
    { y: 0.6, r: 26 },
    { y: -5, r: 25.5 },
    { y: -14, r: 20 },
    { y: -25, r: 12.5 },
    { y: -35, r: 5.5 },
  ];
  const ringPts: Vector3[][] = rings.map((rg, ri) => {
    const pts: Vector3[] = [];
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * Math.PI * 2 + ri * 0.11;
      const rr = rg.r * (ri === 0 ? 1 : 0.86 + R() * 0.28);
      const yy = rg.y + (ri === 0 ? 0 : (R() - 0.5) * 3.2);
      pts.push(V(Math.cos(a) * rr, yy, Math.sin(a) * rr));
    }
    return pts;
  });
  const tip = V(1.5, -44, -1);
  const rockTop = hexToColor3(0xa8977c);
  const rockCols = [0x8c7a64, 0x72645a, 0x5c5049, 0x4a403d, 0x3b3434].map(hexToColor3);
  // Top cap (paved stone)
  for (let i = 0; i < SEG; i++) {
    const a = ringPts[0][i], b = ringPts[0][(i + 1) % SEG];
    B.tri(V(0, 0.6, 0), b, a, rockTop);
  }
  for (let ri = 0; ri < rings.length - 1; ri++) {
    for (let i = 0; i < SEG; i++) {
      const a = ringPts[ri][i], b = ringPts[ri][(i + 1) % SEG];
      const c = ringPts[ri + 1][(i + 1) % SEG], d = ringPts[ri + 1][i];
      const tone = Color3.Lerp(rockCols[ri], rockCols[ri + 1], R() * 0.6).scale(0.92 + R() * 0.16);
      const vein = ri >= 1 && R() < 0.22 ? 0.35 + R() * 0.3 : 0;
      // split each quad along alternating diagonals for a faceted look
      if ((i + ri) % 2) { B.tri(a, b, c, tone, 0, vein); B.tri(a, c, d, tone.scale(0.95), 0, 0); }
      else { B.tri(a, b, d, tone, 0, 0); B.tri(b, c, d, tone.scale(0.95), 0, vein); }
    }
  }
  const last = ringPts[rings.length - 1];
  for (let i = 0; i < SEG; i++) {
    const vein = R() < 0.3 ? 0.45 : 0;
    B.tri(last[i], last[(i + 1) % SEG], tip, rockCols[4].scale(0.9 + R() * 0.15), 0, vein);
  }
  // A few hanging rock shards under the rim
  for (let k = 0; k < 5; k++) {
    const a = k * 1.31 + 0.4;
    const rr = 18 + R() * 4;
    const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
    B.prism(cx, cz, -6 - R() * 2, -15 - R() * 8, 2.6 + R() * 1.2, 0.2, 4, rockCols[3], false, 0, R() * 3);
  }

  // --- Marble temple
  const marble = hexToColor3(0xf0dfbd);
  const marbleShadow = hexToColor3(0xcdb994);
  const gold = hexToColor3(0xe8a632);
  const door = hexToColor3(0x5a4636);
  // Stylobate (3 steps all round) + front stair
  B.box(-15.5, 15.5, 0.4, 1.4, -11.5, 11.5, marbleShadow);
  B.box(-14.5, 14.5, 1.4, 2.4, -10.5, 10.5, marbleShadow);
  B.box(-13.5, 13.5, 2.4, 3.2, -9.5, 9.5, marble);
  for (let s = 0; s < 3; s++) B.box(-6, 6, 0.4, 0.4 + (3 - s) * 0.95, -15.5 + s * 1.3, -11.5, marbleShadow);
  // Cella with a warm, dim doorway
  B.box(-8.5, 8.5, 3.2, 15, -5.5, 6.5, marbleShadow);
  B.quad(V(-2.4, 3.2, -5.56), V(-2.4, 10.4, -5.56), V(2.4, 10.4, -5.56), V(2.4, 3.2, -5.56), door);
  // Peristyle: 6 front, 6 back, 2 per side
  const colX = [-11.6, -7, -2.35, 2.35, 7, 11.6];
  const cols: [number, number][] = [];
  for (const x of colX) { cols.push([x, -8.2]); cols.push([x, 8.2]); }
  for (const z of [-2.75, 2.75]) { cols.push([-11.6, z]); cols.push([11.6, z]); }
  for (const [x, z] of cols) {
    B.prism(x, z, 3.2, 3.8, 1.3, 1.3, 6, marbleShadow, false); // base
    B.prism(x, z, 3.8, 14.2, 0.95, 0.82, 7, marble, false, 0.04);
    B.prism(x, z, 14.2, 15, 0.9, 1.35, 6, marble, false); // capital
  }
  // Entablature + gabled roof with front/back pediments
  B.box(-13.6, 13.6, 15, 17.2, -9.6, 9.6, marble);
  const ridge = 21.4;
  B.quad(V(-13.9, 17.2, -9.9), V(0, ridge, -9.9), V(0, ridge, 9.9), V(-13.9, 17.2, 9.9), marbleShadow);
  B.quad(V(13.9, 17.2, 9.9), V(0, ridge, 9.9), V(0, ridge, -9.9), V(13.9, 17.2, -9.9), marbleShadow);
  B.tri(V(-13.9, 17.2, -9.9), V(13.9, 17.2, -9.9), V(0, ridge, -9.9), marble);
  B.tri(V(13.9, 17.2, 9.9), V(-13.9, 17.2, 9.9), V(0, ridge, 9.9), marble);
  // Drum, gold dome, lantern and brazier bowl
  B.prism(0, 0, 18.5, 24.2, 7.4, 7.4, 16, marble, false);
  B.prism(0, 0, 24.2, 24.9, 7.9, 7.9, 16, marbleShadow, true);
  const DS = 16, DR = 5;
  const domeR = 7.6, domeY = 24.9;
  for (let j = 0; j < DR; j++) {
    const t0 = (j / DR) * Math.PI * 0.5, t1 = ((j + 1) / DR) * Math.PI * 0.5;
    for (let i = 0; i < DS; i++) {
      const a0 = (i / DS) * Math.PI * 2, a1 = ((i + 1) / DS) * Math.PI * 2;
      const p = (t: number, a: number) => V(Math.cos(a) * Math.cos(t) * domeR, domeY + Math.sin(t) * domeR * 0.82, Math.sin(a) * Math.cos(t) * domeR);
      if (j === DR - 1) B.tri(p(t0, a0), p(t1, a0), p(t0, a1), gold, 0.55);
      else B.quad(p(t0, a0), p(t1, a0), p(t1, a1), p(t0, a1), gold, 0.55);
    }
  }
  B.prism(0, 0, 30.9, 32.6, 1.1, 0.9, 8, gold, false, 0.4);
  B.prism(0, 0, 32.6, 34.4, 0.9, 3.0, 10, gold, true, 0.6);
  return B;
}

// ---------------------------------------------------------------- build
export function buildSkyTemple(scene: Scene, opts: SkyTempleOptions): SkyTempleHandle {
  const root = new TransformNode('SkyTemple', scene);
  root.position.copyFrom(opts.position);
  root.rotation.y = opts.yaw ?? 0;
  const s = opts.scale ?? 1;
  root.scaling.set(s, s, s);
  if (opts.parent) root.parent = opts.parent;

  const fog = opts.fogColor instanceof Color3 ? opts.fogColor.clone() : hexToColor3((opts.fogColor as number) ?? 0xdcd8cc);
  const haze = clamp(opts.haze ?? 0.22, 0, 0.9);

  // Body
  const B = buildBody();
  const vd = new VertexData();
  vd.positions = new Float32Array(B.pos);
  vd.colors = new Float32Array(B.col);
  const nv = B.pos.length / 3;
  const idx = new Uint32Array(nv);
  for (let i = 0; i < nv; i++) idx[i] = i;
  vd.indices = idx;
  const body = new Mesh('SkyTemple_body', scene);
  vd.applyToMesh(body, false);
  const mat = new ShaderMaterial('SkyTempleMat', scene, { vertex: 'lumenSkyTemple', fragment: 'lumenSkyTemple' }, {
    attributes: ['position', 'color'],
    uniforms: ['worldViewProjection', 'uFogCol', 'uTintCol', 'uTintMix', 'uHaze', 'uVein'],
    needAlphaBlending: false,
  });
  mat.backFaceCulling = false;
  mat.fogEnabled = false;
  mat.setColor3('uFogCol', fog);
  mat.setColor3('uTintCol', Color3.White());
  mat.setFloat('uTintMix', 0);
  mat.setFloat('uHaze', haze);
  mat.setFloat('uVein', 0.15);
  body.material = mat;

  // FX billboards: [center xyz, size, kind(0 flame, 1 halo, 2 cloud), rgba]
  type Fx = [number, number, number, number, number, number, number, number, number];
  const fxList: Fx[] = [
    // drawn in this order inside one draw call: halos first, then clouds, the flame last so nothing veils it
    [0, 18, 0, 46, 1, 1.0, 0.84, 0.5, 0.3],
    [0, 37.5, 0, 12, 1, 1.0, 0.78, 0.36, 0.8],
  ];
  const R = rng(99);
  const cloudCol = [1.0, 0.97, 0.92];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + R() * 0.4;
    const rr = 20 + R() * 9;
    fxList.push([Math.cos(a) * rr, -3 - R() * 7, Math.sin(a) * rr, 9 + R() * 6, 2, cloudCol[0], cloudCol[1], cloudCol[2], 0.9]);
  }
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + 0.5;
    fxList.push([Math.cos(a) * 10, -26 - R() * 10, Math.sin(a) * 10, 11 + R() * 5, 2, 0.96, 0.92, 0.9, 0.75]);
  }
  fxList.push([0, 39.6, 0, 4.8, 0, 1, 1, 1, 1]);
  const fp: number[] = [], fuv: number[] = [], fuv2: number[] = [], fc: number[] = [], fi: number[] = [];
  fxList.forEach((f, q) => {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [u, v] of corners) {
      fp.push(f[0], f[1], f[2]);
      fuv.push(u, v);
      // uv2.x carries size (and doubles as a per-quad seed), uv2.y the kind
      fuv2.push(f[3] + q * 1e-3, f[4]);
      fc.push(f[5], f[6], f[7], f[8]);
    }
    const b = q * 4;
    fi.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const fx = new Mesh('SkyTemple_fx', scene);
  const fvd = new VertexData();
  fvd.positions = new Float32Array(fp);
  fvd.uvs = new Float32Array(fuv);
  fvd.uvs2 = new Float32Array(fuv2);
  fvd.colors = new Float32Array(fc);
  fvd.indices = new Uint32Array(fi);
  fvd.applyToMesh(fx, false);
  const fxMat = new ShaderMaterial('SkyTempleFxMat', scene, { vertex: 'lumenSkyTempleFx', fragment: 'lumenSkyTempleFx' }, {
    attributes: ['position', 'uv', 'uv2', 'color'],
    uniforms: ['world', 'view', 'viewProjection', 'uTime', 'uFogCol', 'uFlame', 'uHaze'],
    needAlphaBlending: true,
  });
  fxMat.backFaceCulling = false;
  fxMat.disableDepthWrite = true;
  fxMat.fogEnabled = false;
  fxMat.alphaMode = 7; // Constants.ALPHA_PREMULTIPLIED: rgb is premultiplied; alpha < coverage adds light on top
  fxMat.setColor3('uFogCol', fog);
  fxMat.setFloat('uTime', 0);
  fxMat.setFloat('uFlame', 1);
  fxMat.setFloat('uHaze', haze);
  fx.material = fxMat;

  for (const m of [body, fx]) {
    m.parent = root;
    m.isPickable = false;
    m.receiveShadows = false;
    m.applyFog = false;
    m.checkCollisions = false;
    m.doNotSyncBoundingInfo = true;
  }
  // Billboards grow past the static bounds: keep the fx mesh from being frustum-culled at screen edges.
  fx.alwaysSelectAsActiveMesh = true;

  let corruption = 0;
  const setFogColor = (c: Color3 | number): void => {
    const col = c instanceof Color3 ? c : hexToColor3(c);
    mat.setColor3('uFogCol', col);
    fxMat.setColor3('uFogCol', col);
  };
  const setTint = (c: Color3 | number, mix = 0): void => {
    mat.setColor3('uTintCol', c instanceof Color3 ? c : hexToColor3(c));
    mat.setFloat('uTintMix', clamp(mix, 0, 1) * 0.6);
  };
  const setCorruption = (k: number): void => {
    corruption = clamp(k, 0, 1);
    mat.setFloat('uVein', 0.15 + 0.85 * corruption);
    fxMat.setFloat('uFlame', 1 - 0.3 * corruption);
  };
  return {
    root,
    body,
    fx,
    update: (t: number) => fxMat.setFloat('uTime', t % 1000),
    setFogColor,
    setTint,
    setCorruption,
    stats: { calls: 2, tris: nv / 3 + fi.length / 3, fxQuads: fxList.length },
    dispose: () => {
      body.dispose(false, true);
      fx.dispose(false, true);
      root.dispose();
    },
  };
}
