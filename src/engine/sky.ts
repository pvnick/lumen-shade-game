// Procedural Sky Dome in Babylon.js: horizon-zenith gradient, pastel cloud panorama, aurora,
// sun + 24 rays, v7.2 inverse Counter-Sun, twinkling stars, and moon.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { Vector3, Color3 } from '@babylonjs/core/Maths/math';
import type { Scene } from '@babylonjs/core/scene';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';

Effect.ShadersStore['lumenSkyVertexShader'] = /* glsl */ `
precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
varying vec3 vDir;
void main(void) {
  vDir = position;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

Effect.ShadersStore['lumenSkyFragmentShader'] = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uSun;
uniform vec3 uMoon;
uniform vec3 uTop;
uniform vec3 uHor;
uniform vec3 uSunCol;
uniform float uNight;
uniform float uTime;
uniform float uPanoAmt;
uniform sampler2D uPano;
uniform vec3 uAnti;
uniform vec3 uAntiCol;
uniform float uAntiK;
uniform float uAntiSize;

vec3 acesTone(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main(void) {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
  col = mix(col, uHor * 0.5, clamp(-h * 3.0, 0.0, 1.0));

  // Painterly drifting cloud panorama
  float pu = atan(d.x, d.z) / 6.2831853 + 0.5 + uTime * 0.0012;
  vec3 panoRaw = texture2D(uPano, vec2(pu, 0.03 + pow(clamp(h, 0.0, 1.0), 0.75) * 0.95)).rgb;
  vec3 pano = pow(max(panoRaw, vec3(0.0)), vec3(2.2));
  float lum = dot(col, vec3(0.3, 0.5, 0.2));
  float plum = dot(pano, vec3(0.3, 0.5, 0.2));
  vec3 hue = col / max(lum, 0.001);
  vec3 painted = mix(pano / max(plum, 0.001), hue, 0.5) * lum * (0.2 + 1.45 * plum);
  col = mix(col, painted, uPanoAmt * smoothstep(-0.04, 0.06, h));

  // Night aurora ribbons
  float ar = sin(d.x * 3.1 + uTime * 0.05 + sin(d.z * 4.3 + uTime * 0.07) * 1.6);
  float band = smoothstep(0.12, 0.45, h) * (1.0 - smoothstep(0.55, 0.9, h))
    * pow(0.5 + 0.5 * ar, 5.0)
    * (0.6 + 0.4 * sin(d.z * 11.0 + d.x * 3.0 + uTime * 0.25));
  col += (vec3(0.15, 0.75, 0.6) + vec3(0.5, 0.15, 0.6) * (0.5 + 0.5 * sin(d.x * 4.0 + uTime * 0.03)))
    * band * uNight * 0.22;

  // Dreamy misty horizon veil (Shadow-of-the-Colossus luminous aerial haze)
  float horHaze = pow(1.0 - clamp(h, 0.0, 1.0), 3.6);
  col = mix(col, uHor * 1.12, horHaze * 0.42 * (1.0 - uNight * 0.75));

  // Regular Sun disc (crisp warm golden solar orb + subtle halo + rays so both binary suns read clearly!)
  float sd = max(dot(d, uSun), 0.0);
  col += uSunCol * (pow(sd, 14.0) * 0.14 + pow(sd, 72.0) * 0.42 + pow(sd, 340.0) * 1.4);
  float sunDisc = smoothstep(0.9972, 0.9986, sd);
  float sunRim = smoothstep(0.9958, 0.9976, sd) * (1.0 - sunDisc);
  float sunVis = clamp(length(uSunCol), 0.0, 1.0);
  col = mix(col, vec3(1.0, 0.92, 0.62) * 3.8, sunDisc * sunVis);
  col += vec3(1.0, 0.78, 0.34) * sunRim * 2.2 * sunVis;
  float rays = 0.5 + 0.5 * sin(atan(dot(d, cross(uSun, vec3(0.0, 1.0, 0.0))), dot(d, vec3(0.0, 1.0, 0.0))) * 24.0 + uTime * 0.25);
  col += uSunCol * pow(sd, 110.0) * rays * 0.42;

  // Binary Orbiting Anti-Sun (void-indigo eclipse disc with amethyst/crimson corona when dominating)
  if (uAntiK > 0.001) {
    // Glowing celestial orbit ring connecting the Regular Sun & Anti-Sun (brightens during close eclipse conjunction!)
    vec3 binMid = normalize(uSun + uAnti);
    float binRad = acos(clamp(dot(binMid, uSun), -1.0, 1.0));
    float dAng = acos(clamp(dot(d, binMid), -1.0, 1.0));
    float conj = smoothstep(0.24, 0.06, binRad);
    float orbRing = exp(-pow((dAng - binRad) / (0.0085 + 0.005 * conj), 2.0)) * smoothstep(0.02, 0.10, h);
    vec3 ringCol = mix(
      vec3(1.0, 0.90, 0.68),
      mix(vec3(0.68, 0.40, 0.96), vec3(1.0, 0.34, 0.42), conj),
      smoothstep(0.60, 0.98, max(dot(d, uAnti), 0.0))
    );
    col += ringCol * orbRing * (0.28 + 0.24 * conj) * clamp(uAntiK, 0.0, 1.0) * (1.0 - uNight);

    float ad = max(dot(d, uAnti), 0.0);
    vec3 refAxis = abs(uAnti.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 t1 = normalize(cross(uAnti, refAxis));
    vec3 t2 = cross(uAnti, t1);
    float ang = atan(dot(d, t2), dot(d, t1));
    float drays = 0.58 + 0.42 * sin(ang * 13.0 + uTime * 0.38) * sin(ang * 5.0 - uTime * 0.20);
    float sz = max(uAntiSize, 0.45);
    float theta = 0.044 * sz;
    float cor = pow(ad, 14.0 / sz) * 0.55 + pow(ad, 72.0 / sz) * 0.78 * drays + pow(ad, 360.0 / sz) * 0.68;
    col = mix(col, vec3(0.03, 0.006, 0.075), clamp(cor * uAntiK, 0.0, 0.96));
    float disc = smoothstep(cos(theta * 1.08), cos(theta * 0.88), ad);
    float rim = smoothstep(cos(theta * 1.50), cos(theta * 1.12), ad)
      * (1.0 - smoothstep(cos(theta * 1.02), cos(theta * 0.76), ad));
    col = mix(col, vec3(0.012, 0.0, 0.032), disc * clamp(2.0 * uAntiK, 0.0, 1.0));
    vec3 coronaCol = mix(uAntiCol, vec3(1.0, 0.26, 0.42), conj * 0.65);
    col += coronaCol * rim * (0.90 + 0.50 * drays) * clamp(uAntiK, 0.0, 1.0);
  }

  // Twinkling stars
  vec3 sp = d * 260.0;
  vec3 cell = floor(sp);
  float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float star = step(0.986, r) * smoothstep(0.45, 0.0, length(fract(sp) - 0.5)) * (0.55 + 0.45 * sin(uTime * 2.5 + r * 90.0));
  col += vec3(0.85, 0.88, 1.0) * star * uNight * smoothstep(0.02, 0.25, h) * 2.5;

  // Moon disc + halo
  float md = max(dot(d, uMoon), 0.0);
  col += vec3(0.85, 0.88, 1.0) * (smoothstep(0.9993, 0.9996, md) * 3.0 + pow(md, 300.0) * 0.5 + pow(md, 20.0) * 0.08) * uNight;

  // Output linear HDR (DefaultRenderingPipeline applies ACES + sRGB when active; on Low we still stay well-behaved)
  gl_FragColor = vec4(col, 1.0);
}
`;

export interface SkyUniforms {
  uSun: { value: Vector3 };
  uMoon: { value: Vector3 };
  uTop: { value: Color3 };
  uHor: { value: Color3 };
  uSunCol: { value: Color3 };
  uNight: { value: number };
  uTime: { value: number };
  uPanoAmt: { value: number };
  uAnti: { value: Vector3 };
  uAntiK: { value: number };
  uAntiSize: { value: number };
  uAntiCol: { value: Color3 };
}

export interface SkyDome {
  mesh: Mesh;
  material: ShaderMaterial;
  uniforms: SkyUniforms;
  syncUniforms: () => void;
}

export function createSkyDome(scene: Scene, panoTex: BaseTexture, windTimeRef: { value: number }): SkyDome {
  const uniforms: SkyUniforms = {
    uSun: { value: new Vector3(0, 1, 0) },
    uMoon: { value: new Vector3(0, 1, 0) },
    uTop: { value: new Color3(0.2, 0.45, 0.85) },
    uHor: { value: new Color3(0.75, 0.88, 1.0) },
    uSunCol: { value: new Color3(1, 0.8, 0.5) },
    uNight: { value: 0 },
    uTime: windTimeRef,
    uPanoAmt: { value: 0.85 },
    uAnti: { value: new Vector3(-1, 0.3, 0).normalize() },
    uAntiK: { value: 0 },
    uAntiSize: { value: 0 },
    uAntiCol: { value: new Color3(0xb8 / 255, 0x28 / 255, 1.0) },
  };

  const mat = new ShaderMaterial(
    'skyMat',
    scene,
    { vertex: 'lumenSky', fragment: 'lumenSky' },
    {
      attributes: ['position'],
      uniforms: [
        'worldViewProjection',
        'uSun',
        'uMoon',
        'uTop',
        'uHor',
        'uSunCol',
        'uNight',
        'uTime',
        'uPanoAmt',
        'uAnti',
        'uAntiK',
        'uAntiSize',
        'uAntiCol',
      ],
      samplers: ['uPano'],
      needAlphaBlending: false,
    }
  );
  mat.backFaceCulling = false;
  mat.disableDepthWrite = true;
  mat.setTexture('uPano', panoTex);

  const mesh = MeshBuilder.CreateSphere(
    'sky',
    { diameter: 1000, segments: 24, sideOrientation: Mesh.BACKSIDE },
    scene
  );
  mesh.material = mat;
  mesh.infiniteDistance = true;
  mesh.isPickable = false;
  mesh.applyFog = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.renderingGroupId = 0;

  function syncUniforms(): void {
    mat.setVector3('uSun', uniforms.uSun.value);
    mat.setVector3('uMoon', uniforms.uMoon.value);
    mat.setColor3('uTop', uniforms.uTop.value);
    mat.setColor3('uHor', uniforms.uHor.value);
    mat.setColor3('uSunCol', uniforms.uSunCol.value);
    mat.setFloat('uNight', uniforms.uNight.value);
    mat.setFloat('uTime', uniforms.uTime.value);
    mat.setFloat('uPanoAmt', uniforms.uPanoAmt.value);
    mat.setVector3('uAnti', uniforms.uAnti.value);
    mat.setFloat('uAntiK', uniforms.uAntiK.value);
    mat.setFloat('uAntiSize', uniforms.uAntiSize.value);
    mat.setColor3('uAntiCol', uniforms.uAntiCol.value);
  }

  syncUniforms();

  return { mesh, material: mat, uniforms, syncUniforms };
}
