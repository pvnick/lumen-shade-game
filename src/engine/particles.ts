// Babylon.js CPU ParticleSystem (PSys), God-Ray Shafts, Ground Fog Planes, Shade Creep, and Lamp Beacon.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3, Color3 } from '@babylonjs/core/Maths/math';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

import { lerp } from '../core/math.js';
import { cylVD, ringVD, translateVD, rotateXVD, vdToMesh, createBillboardGlow } from './geometry.js';

// Custom point-cloud shader for the shade-creep shimmer
Effect.ShadersStore['lumenPointsVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform mat4 worldViewProjection;
uniform mat4 worldView;
uniform float uPx;
varying float vA;
varying vec3 vC;
void main(void) {
  vA = aAlpha;
  vC = aColor;
  vec4 mv = worldView * vec4(position, 1.0);
  float dist = max(abs(mv.z), 0.1);
  gl_PointSize = clamp(aSize * uPx / dist, 0.0, 96.0);
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenPointsFragmentShader'] = /* glsl */ `
precision highp float;
varying float vA;
varying vec3 vC;
void main(void) {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d) * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC, a);
}
`;

interface PSysSpec {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  s0: number; s1: number; a0: number;
  c0: Color3; c1: Color3;
  slot: number; seq: number; live: boolean;
  /** smallest on-screen size in px (0 = none), so far-off sparks stay visible */
  minPx: number;
  /** kept when the system is full: the oldest non-kept particle is replaced first */
  keep: boolean;
}

const softDots = new WeakMap<Scene, RawTexture>();

/** White disc whose alpha is smoothstep(0.5, 0, r): the old point-sprite falloff, baked once per scene. */
function softDotTexture(scene: Scene): RawTexture {
  let t = softDots.get(scene);
  if (t) return t;
  const N = 128;
  const px = new Uint8Array(N * N * 4).fill(255);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = Math.min(1, Math.max(0, (0.5 - Math.hypot((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5)) / 0.5));
      px[(y * N + x) * 4 + 3] = Math.round(k * k * (3 - 2 * k) * 255);
    }
  }
  t = RawTexture.CreateRGBATexture(px, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = 'lumenSoftDot';
  softDots.set(scene, t);
  return t;
}

/**
 * Lumen's PSys API on a CPU Babylon ParticleSystem. emit() queues a particle (manualEmitCount); update(dt) integrates
 * every live one with the game's own dt (buoyancy, drag, wobble, per-particle size/alpha/colour ramps), so callers'
 * seeded rand() use and the look stay exactly as before. Billboards are world-sized like the old perspective point
 * sprites, capped at the old 96 px on screen.
 */
export class PSys {
  /** allocated capacity (the high-tier cap) */
  readonly n: number;
  /** live cap for the current quality tier (<= n) */
  cap: number;
  /** multiplies every emitted life / size (no rand involved), so low tiers get shorter, smaller puffs */
  lifeScale = 1;
  sizeScale = 1;
  i = 0;
  readonly ps: ParticleSystem;
  private seq = 0;
  private queue: PSysSpec[] = [];
  private pxRef: { value: number };
  private timeRef: { value: number };

  constructor(
    scene: Scene,
    n: number,
    additive: boolean,
    pxRef: { value: number },
    timeRef: { value: number },
    name = 'psys'
  ) {
    this.n = n;
    this.cap = n;
    this.pxRef = pxRef;
    this.timeRef = timeRef;
    const ps = (this.ps = new ParticleSystem(name, n, scene));
    ps.particleTexture = softDotTexture(scene);
    ps.blendMode = additive ? ParticleSystem.BLENDMODE_ADD : ParticleSystem.BLENDMODE_STANDARD;
    ps.emitter = Vector3.Zero();
    ps.emitRate = 0;
    ps.manualEmitCount = 0;
    ps.minSize = ps.maxSize = 0; // invisible until update() applies the queued spec
    ps.minLifeTime = ps.maxLifeTime = 1e9;
    ps.renderingGroupId = 1;
    const ip = new ImageProcessingConfiguration();
    ip.isEnabled = false; // the old point shader never ran image processing in-shader
    ps.imageProcessingConfiguration = ip;
    ps.startPositionFunction = (_m, pos, p) => {
      const s = this.queue.shift();
      if (!s) return;
      p.metadata = s;
      pos.set(s.x, s.y, s.z);
    };
    ps.updateFunction = () => {}; // all motion happens in update(dt)
    ps.start();
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    a0: number,
    c0: Color3,
    c1: Color3 = c0,
    minPx = 0,
    keep = false
  ): void {
    const slot = this.i;
    this.i = (this.i + 1) % this.n;
    life *= this.lifeScale;
    s0 *= this.sizeScale;
    s1 *= this.sizeScale;
    const parts = this.ps.particles;
    if (parts.length + this.queue.length >= this.cap) {
      // Full: replace the oldest particle, like the old ring buffer (oldest non-kept one first)
      let oldest = -1;
      let oldestFree = -1;
      for (let k = 0; k < parts.length; k++) {
        const m = parts[k].metadata as PSysSpec;
        if (oldest < 0 || m.seq < (parts[oldest].metadata as PSysSpec).seq) oldest = k;
        if (!m.keep && (oldestFree < 0 || m.seq < (parts[oldestFree].metadata as PSysSpec).seq)) oldestFree = k;
      }
      if (oldestFree >= 0) oldest = oldestFree;
      if (oldest >= 0) parts.splice(oldest, 1);
      else this.queue.shift();
    }
    this.queue.push({ x, y, z, vx, vy, vz, life, max: life, s0, s1, a0, c0, c1, slot, seq: this.seq++, live: false, minPx, keep });
    this.ps.manualEmitCount = this.queue.length;
  }

  /** Quality tier: live-particle cap (clamped to the allocation) and life / size multipliers. Trims the oldest if over the new cap. */
  setTier(cap: number, lifeScale = 1, sizeScale = 1): void {
    this.cap = Math.max(1, Math.min(this.n, Math.floor(cap)));
    this.lifeScale = lifeScale;
    this.sizeScale = sizeScale;
    const parts = this.ps.particles;
    while (parts.length > this.cap) {
      let oldest = 0;
      for (let k = 1; k < parts.length; k++) if ((parts[k].metadata as PSysSpec).seq < (parts[oldest].metadata as PSysSpec).seq) oldest = k;
      parts.splice(oldest, 1);
    }
  }

  /** live particles (drawn + queued) */
  get live(): number {
    return this.ps.particles.length + this.queue.length;
  }

  update(dt: number, buoy = 0, drag = 0, wobble = 0): void {
    const t0 = this.timeRef.value;
    const cam = this.ps.getScene()?.activeCamera;
    const vm = cam ? cam.getViewMatrix().m : null;
    const maxPx = 96 / Math.max(this.pxRef.value, 1e-6);
    const parts = this.ps.particles;
    let w = 0;
    for (let k = 0; k < parts.length; k++) {
      const p = parts[k];
      const s = p.metadata as PSysSpec | null;
      if (!s || s.life <= 0) continue;
      if (!s.live) {
        s.live = true;
        p.direction.set(s.vx, s.vy, s.vz);
      }
      s.life -= dt;
      const t = 1 - s.life / s.max;
      const v = p.direction;
      v.y += buoy * dt;
      v.scaleInPlace(1 - drag * dt);
      const pos = p.position;
      pos.x += (v.x + Math.sin(t0 * 2 + s.slot) * wobble) * dt;
      pos.y += v.y * dt;
      pos.z += (v.z + Math.cos(t0 * 1.7 + s.slot) * wobble) * dt;
      const dist = vm ? Math.max(Math.abs(vm[2] * pos.x + vm[6] * pos.y + vm[10] * pos.z + vm[14]), 0.1) : 1;
      let size = lerp(s.s0, s.s1, t);
      if (s.minPx > 0) size = Math.max(size, (s.minPx * dist) / Math.max(this.pxRef.value, 1e-6));
      p.size = Math.min(size, maxPx * dist);
      p.angle = 0;
      p.scale.set(1, 1);
      p.color.set(
        lerp(s.c0.r, s.c1.r, t),
        lerp(s.c0.g, s.c1.g, t),
        lerp(s.c0.b, s.c1.b, t),
        Math.max(0, s.a0 * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85))
      );
      parts[w++] = p;
    }
    parts.length = w;
  }
}

/** Shade-creep shimmer points (64 additive violet dots on ground entering shade within 2.5s). */
export function createShadeCreepPoints(scene: Scene, pxRef: { value: number }, maxPts = 64) {
  const pos = new Float32Array(maxPts * 3);
  const size = new Float32Array(maxPts);
  const alpha = new Float32Array(maxPts);
  const col = new Float32Array(maxPts * 3);
  for (let i = 0; i < maxPts; i++) {
    // dim ember amber (was violet b478ff): B keeps every particle warm; only the death puff carries a magenta tinge
    col[i * 3] = 0.85;
    col[i * 3 + 1] = 0.5;
    col[i * 3 + 2] = 0.22;
    size[i] = 1.1;
  }

  const mat = new ShaderMaterial(
    'creepMat',
    scene,
    { vertex: 'lumenPoints', fragment: 'lumenPoints' },
    {
      attributes: ['position', 'aSize', 'aAlpha', 'aColor'],
      uniforms: ['worldViewProjection', 'worldView', 'uPx'],
      needAlphaBlending: true,
    }
  );
  mat.pointsCloud = true;
  mat.disableDepthWrite = true;
  mat.alphaMode = Constants.ALPHA_ADD;

  const mesh = new Mesh('shadeCreep', scene);
  mesh.setVerticesData(VertexBuffer.PositionKind, pos, true);
  mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), size, 'aSize', true, false, 1));
  mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), alpha, 'aAlpha', true, false, 1));
  mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), col, 'aColor', true, false, 3));
  mesh.material = mat;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.renderingGroupId = 1;
  mesh.setEnabled(false);

  return {
    mesh,
    pos,
    size,
    alpha,
    col,
    sync(count: number, pulseAlpha = 0.6) {
      mat.setFloat('uPx', pxRef.value);
      for (let i = 0; i < maxPts; i++) {
        alpha[i] = i < count ? pulseAlpha : 0;
      }
      mesh.setEnabled(count > 0);
      if (count > 0) {
        mesh.updateVerticesData(VertexBuffer.PositionKind, pos, false, false);
        mesh.updateVerticesData('aAlpha', alpha, false, false);
        mesh.updateVerticesData('aSize', size, false, false);
      }
    },
  };
}

/** Pulsing lamp beacon guiding the player to the nearest lamp during non-lamp sun-skip. */
export function createLampBeacon(scene: Scene, glowTex: BaseTexture) {
  const group = new TransformNode('lampBeacon', scene);
  group.setEnabled(false);

  const beamMat = new StandardMaterial('lampBeaconBeamMat', scene);
  beamMat.disableLighting = true;
  beamMat.emissiveColor = new Color3(1.0, 0.85, 0.42);
  beamMat.alpha = 0.28;
  beamMat.disableDepthWrite = true;
  beamMat.backFaceCulling = false;
  beamMat.alphaMode = Constants.ALPHA_ADD;
  beamMat.fogEnabled = false;
  const beamVD = cylVD(0.55, 0.28, 22, 16, true);
  translateVD(beamVD, 0, 11, 0);
  const beam = vdToMesh('lampBeaconBeam', beamVD, beamMat, scene);
  beam.parent = group;
  beam.renderingGroupId = 1;

  const ringMat = new StandardMaterial('lampBeaconRingMat', scene);
  ringMat.disableLighting = true;
  ringMat.emissiveColor = new Color3(1.0, 0.88, 0.5);
  ringMat.alpha = 0.55;
  ringMat.disableDepthWrite = true;
  ringMat.backFaceCulling = false;
  ringMat.alphaMode = Constants.ALPHA_ADD;
  ringMat.fogEnabled = false;
  const rvd = ringVD(1.1, 1.55, 32);
  rotateXVD(rvd, -Math.PI / 2);
  const ring = vdToMesh('lampBeaconRing', rvd, ringMat, scene);
  ring.position.y = 0.14;
  ring.parent = group;
  ring.renderingGroupId = 1;

  const glow = createBillboardGlow('lampBeaconGlow', glowTex, 0xffd56a, 0.55, 4.5, scene, group, true);
  glow.mesh.position.y = 2.5;

  return {
    group,
    beam,
    beamMat,
    ring,
    ringMat,
    glow,
    get visible() { return group.isEnabled(); },
    set visible(v: boolean) { group.setEnabled(v); },
  };
}
