// Foto loader + luminescence controller for three.js r170 (Lumen).
// Usage:
//   import { loadFoto } from './foto.js';
//   const foto = await loadFoto('foto.glb');            // GLTFLoader must be resolvable as 'three/addons/loaders/GLTFLoader.js'
//   player.add(foto.root);                               // root is at Foto's feet, faces +Z (same as the old primitive Foto)
//   foto.play('run');                                    // crossfades (0.2 s default); 'jump' and 'death' play once and clamp
//   foto.setLuminescence(meter / 100, flicker);          // 1 = full glow, 0 = dark (ash-grey body, eyes keep a faint ember)
//   foto.update(dt);
//   foto.bones.fx_core / foto.bones.fx_head              // attach points: ember/ash emitter, halo sprite, point light
import * as THREE from 'three';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';

const ONCE = new Set(['jump', 'death']);
const BRIGHT_EMI = new THREE.Color(1, 1, 1), DIM_EMI = new THREE.Color(0x3a2a48);
const BRIGHT_COL = new THREE.Color(1, 1, 1), DIM_COL = new THREE.Color(0x4a4450);

function patchRim(mat, uniforms) {
  // fresnel rim emission: soft translucent / fur-edge glow that scales with luminescence
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRimColor = uniforms.uRimColor; sh.uniforms.uRimStrength = uniforms.uRimStrength; sh.uniforms.uPointScale = uniforms.uPointScale;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uPointScale;')
      // the game's glow PointLight sits right against Foto's fur; let it light the world but only lightly light Foto himself
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
        .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\n\t\tdirectLight.color *= uPointScale;'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fotoFres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.2);
        totalEmissiveRadiance += uRimColor * fotoFres * uRimStrength;`);
  };
  mat.customProgramCacheKey = () => 'fotoRim';
}

export async function loadFoto(url, opts = {}) {
  const gltf = await new GLTFLoader().loadAsync(url);
  return makeFoto(gltf.scene, gltf.animations, opts);
}

export function makeFoto(scene, clips, { scale = 1, castShadow = true, glow = 0.65, rim = 0.9, selfLight = 0.12 } = {}) {
  const root = new THREE.Group(); root.name = 'Foto'; root.add(scene); scene.scale.setScalar(scale);
  const uniforms = { uRimColor: { value: new THREE.Color(0x8ff4ff) }, uRimStrength: { value: rim }, uPointScale: { value: selfLight } };
  const mats = { body: null, eyes: null }; const bones = {};
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) {
      o.castShadow = castShadow; o.frustumCulled = false;
      const m = o.material = o.material.clone();
      if (m.name === 'FotoEyes') mats.eyes = m; else { mats.body = m; patchRim(m, uniforms); }
      m.userData.baseEmissiveIntensity = m.emissiveIntensity * glow;   // glb ships emissive strength 2.0
    }
  });
  const mixer = new THREE.AnimationMixer(scene);
  const actions = {};
  for (const c of clips) {
    const a = mixer.clipAction(c); actions[c.name] = a;
    if (ONCE.has(c.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
  }
  let current = null;
  const api = {
    root, scene, mixer, actions, bones, mats, uniforms, clips,
    play(name, fade = 0.2, timeScale = 1) {
      const next = actions[name]; if (!next) return;
      next.timeScale = timeScale;
      if (current === next) return;
      next.reset().setEffectiveWeight(1).fadeIn(fade).play();
      if (current) current.fadeOut(fade);
      current = next;
    },
    get current() { return current ? current.getClip().name : null; },
    setLuminescence(m, flicker = 1) {
      m = THREE.MathUtils.clamp(m, 0, 1);
      const b = mats.body, e = mats.eyes;
      if (b) {
        b.emissive.copy(DIM_EMI).lerp(BRIGHT_EMI, Math.pow(m, 0.8));
        b.emissiveIntensity = b.userData.baseEmissiveIntensity * (0.03 + 0.97 * m) * flicker;
        b.color.copy(DIM_COL).lerp(BRIGHT_COL, m);
        uniforms.uRimStrength.value = rim * m * flicker;
      }
      if (e) e.emissiveIntensity = e.userData.baseEmissiveIntensity * (0.25 + 0.75 * m) * flicker;
    },
    update(dt) { mixer.update(dt); },
  };
  api.setLuminescence(1);
  return api;
}
