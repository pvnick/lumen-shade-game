// Babylon.js Particle Systems (PSys), God-Ray Shafts, Ground Fog Planes, Shade Creep, and Lamp Beacon.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3, Color3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

import { lerp } from '../core/math.js';
import { cylVD, ringVD, translateVD, rotateXVD, vdToMesh, createBillboardGlow } from './geometry.js';

// Register custom point-cloud shader for embers, smoke, ambient motes, and shade creep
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

/** Point-cloud particle system matching Lumen's PSys API in Babylon.js. */
export class PSys {
  readonly n: number;
  i = 0;
  pos: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  col: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  s0: Float32Array;
  s1: Float32Array;
  a0: Float32Array;
  c0: Float32Array;
  c1: Float32Array;
  mesh: Mesh;
  mat: ShaderMaterial;
  private _dirty = true;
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
    this.pxRef = pxRef;
    this.timeRef = timeRef;
    this.pos = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.a0 = new Float32Array(n);
    this.c0 = new Float32Array(n * 3);
    this.c1 = new Float32Array(n * 3);

    this.mat = new ShaderMaterial(
      name + '_mat',
      scene,
      { vertex: 'lumenPoints', fragment: 'lumenPoints' },
      {
        attributes: ['position', 'aSize', 'aAlpha', 'aColor'],
        uniforms: ['worldViewProjection', 'worldView', 'uPx'],
        needAlphaBlending: true,
      }
    );
    this.mat.pointsCloud = true;
    this.mat.disableDepthWrite = true;
    this.mat.backFaceCulling = false;
    this.mat.alphaMode = additive ? Constants.ALPHA_ADD : Constants.ALPHA_COMBINE;

    this.mesh = new Mesh(name, scene);
    this.mesh.setVerticesData(VertexBuffer.PositionKind, this.pos, true);
    this.mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), this.size, 'aSize', true, false, 1));
    this.mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), this.alpha, 'aAlpha', true, false, 1));
    this.mesh.setVerticesBuffer(new VertexBuffer(scene.getEngine(), this.col, 'aColor', true, false, 3));
    this.mesh.material = this.mat;
    this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.isPickable = false;
    this.mesh.applyFog = false;
    this.mesh.renderingGroupId = 1;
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
    c1: Color3 = c0
  ): void {
    const i = this.i;
    this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.s0[i] = s0;
    this.s1[i] = s1;
    this.a0[i] = a0;
    this.c0[i * 3] = c0.r;
    this.c0[i * 3 + 1] = c0.g;
    this.c0[i * 3 + 2] = c0.b;
    this.c1[i * 3] = c1.r;
    this.c1[i * 3 + 1] = c1.g;
    this.c1[i * 3 + 2] = c1.b;
    this._dirty = true;
  }

  update(dt: number, buoy = 0, drag = 0, wobble = 0): void {
    this.mat.setFloat('uPx', this.pxRef.value);
    const t0 = this.timeRef.value;
    let alive = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (this.alpha[i] !== 0) {
          this.alpha[i] = 0;
          alive = true;
        }
        continue;
      }
      alive = true;
      this.life[i] -= dt;
      const t = 1 - this.life[i] / this.max[i];
      const k = i * 3;
      this.vel[k + 1] += buoy * dt;
      const dmp = 1 - drag * dt;
      this.vel[k] *= dmp;
      this.vel[k + 1] *= dmp;
      this.vel[k + 2] *= dmp;
      this.pos[k] += (this.vel[k] + Math.sin(t0 * 2 + i) * wobble) * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += (this.vel[k + 2] + Math.cos(t0 * 1.7 + i) * wobble) * dt;
      this.size[i] = lerp(this.s0[i], this.s1[i], t);
      this.alpha[i] = this.a0[i] * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      for (let c = 0; c < 3; c++) this.col[k + c] = lerp(this.c0[k + c], this.c1[k + c], t);
    }
    if (alive || this._dirty) {
      this._dirty = false;
      this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.pos, false, false);
      this.mesh.updateVerticesData('aSize', this.size, false, false);
      this.mesh.updateVerticesData('aAlpha', this.alpha, false, false);
      this.mesh.updateVerticesData('aColor', this.col, false, false);
    }
  }
}

/** Shade-creep shimmer points (64 additive violet dots on ground entering shade within 2.5s). */
export function createShadeCreepPoints(scene: Scene, pxRef: { value: number }, maxPts = 64) {
  const pos = new Float32Array(maxPts * 3);
  const size = new Float32Array(maxPts);
  const alpha = new Float32Array(maxPts);
  const col = new Float32Array(maxPts * 3);
  for (let i = 0; i < maxPts; i++) {
    col[i * 3] = 0xb4 / 255;
    col[i * 3 + 1] = 0x78 / 255;
    col[i * 3 + 2] = 1.0;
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
