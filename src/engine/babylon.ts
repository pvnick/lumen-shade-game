// Babylon.js 9.x Engine, Scene, Camera, Lights, Soft PCF Shadows, Procedural IBL Environment,
// SSAO2 Contact Occlusion, and Built-In DefaultRenderingPipeline (ACES, Dreamy Bloom, ColorCurves, Vignette, Grain).
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3, Color3, Color4 } from '@babylonjs/core/Maths/math';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { SceneInstrumentation } from '@babylonjs/core/Instrumentation/sceneInstrumentation';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Effect } from '@babylonjs/core/Materials/effect';

// Required Babylon.js ES6 side-effect imports for tree-shaken bundles
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/Animations/animatable';

import { clamp, lerp } from '../core/math.js';
import { TUNE } from '../core/tune.js';
import { LOOK_GRADE, lookGradeLive } from '../core/look-grade.js';
import { MOBILE_PRESET } from '../ui/touch.js';
import type { QualityTier } from '../types/index.js';

// Dreamy halation bloom tuning
export const BLOOM_STR = 0.36;
export const BLOOM_RAD = 0.55;
export const BLOOM_THR = 0.90;

/**
 * Procedural 100%-offline HDR-like sky-mist cubemap for Babylon PBR Image-Based Lighting (IBL).
 * Gives every stone, water surface, cottage, lantern, and Foto authentic sky bounce & grazing Fresnel sheen.
 */
function createSotcEnvironmentTexture(scene: Scene, size = 32): RawCubeTexture {
  const faces: Uint8Array[] = [];
  // Cubemap face direction basis: +X, -X, +Y, -Y, +Z, -Z
  const dirFor = (face: number, u: number, v: number): [number, number, number] => {
    switch (face) {
      case 0: return [1, -v, -u];   // +X
      case 1: return [-1, -v, u];   // -X
      case 2: return [u, 1, v];     // +Y
      case 3: return [u, -1, -v];   // -Y
      case 4: return [u, -v, 1];    // +Z
      default: return [-u, -v, -1]; // -Z
    }
  };
  // Soft pale cerulean zenith, bleached luminous ivory mist horizon, warm east sun glow, cool slate-stone ground
  const cZenith = [0.46, 0.59, 0.70];
  const cHorizon = [0.95, 0.92, 0.84];
  const cGround = [0.24, 0.26, 0.28];
  const cSun = [1.0, 0.95, 0.82];
  const sunDir = [0.68, 0.56, -0.47];

  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = ((y + 0.5) / size) * 2 - 1;
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * 2 - 1;
        const [dx, dy, dz] = dirFor(f, u, v);
        const inv = 1 / Math.hypot(dx, dy, dz);
        const nx = dx * inv, ny = dy * inv, nz = dz * inv;

        let r: number, g: number, b: number;
        if (ny >= 0) {
          const t = Math.pow(ny, 0.52);
          r = lerp(cHorizon[0], cZenith[0], t);
          g = lerp(cHorizon[1], cZenith[1], t);
          b = lerp(cHorizon[2], cZenith[2], t);
        } else {
          const t = Math.pow(-ny, 0.45);
          r = lerp(cHorizon[0] * 0.75, cGround[0], t);
          g = lerp(cHorizon[1] * 0.75, cGround[1], t);
          b = lerp(cHorizon[2] * 0.75, cGround[2], t);
        }
        const sd = Math.max(0, nx * sunDir[0] + ny * sunDir[1] + nz * sunDir[2]);
        const sg = Math.pow(sd, 6) * 0.35 + Math.pow(sd, 32) * 0.45;
        r = clamp(r + cSun[0] * sg, 0, 1);
        g = clamp(g + cSun[1] * sg, 0, 1);
        b = clamp(b + cSun[2] * sg, 0, 1);

        const idx = (y * size + x) * 4;
        data[idx] = Math.round(r * 255);
        data[idx + 1] = Math.round(g * 255);
        data[idx + 2] = Math.round(b * 255);
        data[idx + 3] = 255;
      }
    }
    faces.push(data);
  }

  const tex = new RawCubeTexture(
    scene,
    faces,
    size,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false,
    Constants.TEXTURE_TRILINEAR_SAMPLINGMODE
  );
  tex.name = 'SotcSkyIBL';
  tex.gammaSpace = true;
  return tex;
}

export interface BabylonContext {
  canvas: HTMLCanvasElement;
  engine: Engine;
  scene: Scene;
  camera: UniversalCamera;
  hemiLight: HemisphericLight;
  sunLight: DirectionalLight;
  moonLight: DirectionalLight;
  shadowGen: ShadowGenerator;
  instrumentation: SceneInstrumentation;
  pipeline: DefaultRenderingPipeline | null;
  ssao: SSAO2RenderingPipeline | null;
  gradeUniforms: { uDark: number; uDesat: number; uAnti: number; uSoftVig?: boolean };
  pxScale: { value: number };
  quality: QualityTier;
  setQuality: (q: QualityTier) => void;
  setBloomBoost: (extraStrength: number) => void;
  addShadowCaster: (mesh: AbstractMesh, includeDescendants?: boolean) => void;
  removeShadowCaster: (mesh: AbstractMesh, includeDescendants?: boolean) => void;
  getDrawStats: () => { calls: number; tris: number };
  resize: () => void;
  renderFrame: () => void;
  /** Resolves once the GPU has finished everything submitted so far (a 1-pixel readback forces the sync). */
  settleGpu: () => Promise<void>;
}

export function createBabylonContext(canvas: HTMLCanvasElement, initialQuality: QualityTier): BabylonContext {
  const engine = new Engine(canvas, initialQuality === 'high', {
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    stencil: false,
    antialias: initialQuality === 'high',
  }, true);
  // Compile PBR shaders synchronously so Frame 1 renders every mesh without single-frame pop-in
  (engine.getCaps() as any).parallelShaderCompile = undefined;

  const scene = new Scene(engine);
  // Right-Handed Y-Up coordinate system (+X East, +Y Up, +Z North) matching glTF natively
  scene.useRightHandedSystem = true;
  scene.clearColor = new Color4(0.84, 0.83, 0.79, 1.0);
  scene.ambientColor = new Color3(0, 0, 0);
  scene.autoClear = true;
  scene.autoClearDepthAndStencil = true;
  scene.skipPointerMovePicking = true;

  // Procedural offline PBR Image-Based Lighting (calibrated so regular shadows keep rich, cool contrast)
  scene.environmentTexture = createSotcEnvironmentTexture(scene, 32);
  scene.environmentIntensity = 0.22;

  // Misty linear aerial haze (tuned per-act in acts.ts)
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogColor = new Color3(0xdc / 255, 0xd8 / 255, 0xcc / 255);
  scene.fogStart = 58;
  scene.fogEnd = 260;

  // Built-in Babylon ACES Filmic Tone Mapping + ColorCurves + Vignette
  const imgCfg = scene.imageProcessingConfiguration;
  imgCfg.toneMappingEnabled = true;
  imgCfg.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  imgCfg.exposure = 1.04;
  imgCfg.contrast = 1.06;

  const curves = new ColorCurves();
  // bleached ochre-ivory sunlit haze & cool misty slate shadows
  curves.globalSaturation = -14;
  curves.highlightsHue = 40;
  curves.highlightsDensity = 16;
  curves.highlightsSaturation = -10;
  curves.midtonesHue = 44;
  curves.midtonesDensity = 8;
  curves.shadowsHue = 212;
  curves.shadowsDensity = 32;
  curves.shadowsSaturation = -6;
  imgCfg.colorCurvesEnabled = true;
  imgCfg.colorCurves = curves;

  imgCfg.vignetteEnabled = true;
  imgCfg.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
  imgCfg.vignetteWeight = 1.1;
  imgCfg.vignetteStretch = 0.35;
  imgCfg.vignetteColor = new Color4(0.11, 0.13, 0.17, 1.0);

  const camera = new UniversalCamera('mainCam', new Vector3(0, 5, -7), scene);
  camera.fov = (60 * Math.PI) / 180;
  camera.minZ = 0.35;
  camera.maxZ = 700;
  camera.setTarget(new Vector3(0, 1, 0));
  scene.activeCamera = camera;

  // Lights: bleached warm ivory sun + cool misty slate-cerulean sky hemisphere
  const hemiLight = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemiLight.diffuse = new Color3(0x92 / 255, 0xa8 / 255, 0xbc / 255);
  hemiLight.groundColor = new Color3(0x36 / 255, 0x3b / 255, 0x44 / 255);
  hemiLight.specular = new Color3(0, 0, 0);
  hemiLight.intensity = 0.48;

  const sunLight = new DirectionalLight('sun', new Vector3(0, -1, 0), scene);
  sunLight.diffuse = new Color3(1.0, 0xf3 / 255, 0xd8 / 255);
  sunLight.specular = new Color3(1.0, 0xf0 / 255, 0xd4 / 255);
  sunLight.intensity = 3.25;
  sunLight.position = new Vector3(0, 110, 0);
  sunLight.shadowMinZ = 1;
  sunLight.shadowMaxZ = 280;
  sunLight.autoCalcShadowZBounds = false;
  sunLight.autoUpdateExtends = false;
  const SH = 58;
  sunLight.shadowOrthoScale = 0;
  sunLight.orthoLeft = -SH;
  sunLight.orthoRight = SH;
  sunLight.orthoTop = SH;
  sunLight.orthoBottom = -SH;

  const moonLight = new DirectionalLight('moon', new Vector3(0, -1, 0), scene);
  moonLight.diffuse = new Color3(0x88 / 255, 0x98 / 255, 0xac / 255);
  moonLight.specular = new Color3(0.18, 0.22, 0.30);
  moonLight.intensity = 0;

  let shadowGen = createShadowGen(sunLight, initialQuality);
  const shadowCasters = new Set<AbstractMesh>();

  /**
   * Phone pass shadow spec: every tier now filters (PCF), the phone tier doubles its map to 2048.
   * Texel size at ±58 m: 2048 → 5.7 cm (was 11.3 cm unfiltered on phones = stair-stepped edges).
   * The light frustum stays ±58 m and the texel snapping in main.ts keeps edges stable while Foto moves.
   */
  const FENCE_FOOTING_MESH = 'Fence_Meadow_Cast';
  const FENCE_FOOTING_BIAS = 0.0001;
  const footingHooked = new WeakSet<AbstractMesh>();

  /**
   * Fence_Meadow footing only (mesh Fence_Meadow_Cast, split out of MazeWalls_Cast in mechanics/movers.ts): the footing's bottom sat on the
   * terrain, and with the global bias of 0.0005 a ~1 px sliver of sunlit ground flickered along its foot on phones (Sentinel v8.0.8,
   * gate II at z=198). The mesh's own draw callback writes depth with bias 0.0001, but only while the sun shadow map is the bound
   * render target, so that contact shadow stays attached; every other caster keeps 0.0005 (the global 0.0001 of v8.0.10 caused new
   * shadow streaks at phone gates 1 and 3).
   * v8.0.11 did this from the generator's onBeforeShadowMapRender* observables. Those run for every caster draw, and Sentinel's
   * v8.0.11 pass found new lamp-post shadow streaks (desktop Gate 3, phone Gate 3 on the repeat run). The callback now lives on the
   * footing mesh alone, and the generator has no observers, so no other caster's shadow-map draw is touched.
   */
  function hookFootingBias(mesh: AbstractMesh): void {
    if (mesh.name !== FENCE_FOOTING_MESH || footingHooked.has(mesh)) return;
    const m = mesh as Mesh;
    if (typeof m.onBeforeDrawObservable?.add !== 'function') return;
    footingHooked.add(mesh);
    const eng = engine as unknown as { _currentRenderTarget: unknown; _currentEffect: Effect | null };
    m.onBeforeDrawObservable.add(() => {
      const sm = shadowGen.getShadowMap();
      const rt = sm ? sm.renderTarget : null;
      if (!rt || eng._currentRenderTarget !== rt) return; // main pass (or another target): leave the bound effect alone
      const effect = eng._currentEffect;
      if (effect) effect.setFloat3('biasAndScaleSM', FENCE_FOOTING_BIAS, shadowGen.normalBias, shadowGen.depthScale);
    });
  }

  function shadowSpec(q: QualityTier): { map: number; quality: number } {
    if (q === 'high') return { map: 2048, quality: ShadowGenerator.QUALITY_HIGH };
    if (q === 'mobile') return { map: MOBILE_PRESET.shadowMap, quality: ShadowGenerator.QUALITY_MEDIUM };
    return { map: 1024, quality: ShadowGenerator.QUALITY_LOW };
  }

  function createShadowGen(light: DirectionalLight, q: QualityTier): ShadowGenerator {
    const spec = shadowSpec(q);
    const sg = new ShadowGenerator(spec.map, light);
    sg.usePercentageCloserFiltering = true;
    sg.filteringQuality = spec.quality;
    sg.bias = 0.0005;
    sg.normalBias = 0.02;
    sg.darkness = 0;
    return sg;
  }

  const instrumentation = new SceneInstrumentation(scene);
  instrumentation.captureFrameTime = false;
  instrumentation.captureRenderTime = false;

  const gradeUniforms: { uDark: number; uDesat: number; uAnti: number; uSoftVig?: boolean } = { uDark: 0, uDesat: 0, uAnti: 0, uSoftVig: false };
  const pxScale = { value: 1 };

  let pipeline: DefaultRenderingPipeline | null = null;
  let ssao: SSAO2RenderingPipeline | null = null;
  let activeQuality: QualityTier = initialQuality;
  let baseBloomWeight = BLOOM_STR;
  let baseExposure = 1.04;

  function updatePxScale(): void {
    const pr = 1 / engine.getHardwareScalingLevel();
    pxScale.value = (window.innerHeight * pr) / (2 * Math.tan(camera.fov / 2));
  }

  // Smooth-dips fix (v8.0.22): the exposure setter notifies onUpdateParameters, which marks EVERY
  // material's sub-meshes dirty, so each frame re-ran define/effect preparation for all meshes
  // (~15 ms CPU/frame while the Anti-Sun grade animates exposure = the recurring 20 fps bands).
  // Exposure is a plain uniform (bound every frame in bind()); only its "!== 1" EXPOSURE define
  // matters to effects, so write the value quietly and notify only when that define would flip.
  function setExposureQuiet(cfg: ImageProcessingConfiguration, v: number): void {
    const cur = cfg.exposure;
    if (cur === v) return;
    if ((cur !== 1) === (v !== 1)) {
      (cfg as unknown as { _exposure: number })._exposure = v;
      // Mirror the one value-carrying observer: DefaultRenderingPipeline copies exposure into the
      // bloom highlight-extract threshold on every onUpdateParameters.
      const ds = (pipeline as unknown as { bloom?: { _downscale?: { _exposure: number } } } | null)?.bloom?._downscale;
      if (ds && cfg === scene.imageProcessingConfiguration) ds._exposure = v;
    } else cfg.exposure = v;
  }

  function syncGrading(): void {
    const dark = clamp(gradeUniforms.uDark, 0, 1);
    const desat = clamp(gradeUniforms.uDesat, 0, 0.85);
    const anti = clamp(gradeUniforms.uAnti, 0, 1);

    // Drive Babylon's built-in ColorCurves, Exposure, Environment IBL, and Vignette natively
    curves.globalSaturation = -14 - desat * 48 - anti * 14;
    curves.shadowsHue = lerp(212, 266, anti);
    curves.shadowsDensity = 32 + anti * 36 + dark * 16;
    curves.highlightsDensity = lerp(16, 14, anti);
    // Feel Tuner dawn tint: baseline intensity 0 keeps the shipped midtone grade (hue 44, density 8).
    const dawnK = clamp(TUNE.dawnTintIntensity, 0, 1) * (1 - anti);
    curves.midtonesHue = lerp(44, lerp(12, 52, clamp(TUNE.dawnTintWarmth, 0, 1)), dawnK);
    curves.midtonesDensity = 8 + dawnK * 42;
    curves.midtonesSaturation = dawnK * 30;
    // Level Look layer (L1 dawn presets) composes on top of the base grade; the Anti-Sun mutes it
    // Sentinel D3: creeping/deep shade (uDark > 0, no Anti-Sun) loses the golden look and cools toward steel blue-grey (no violet)
    const coolK = clamp(dark * 2.2, 0, 1) * (1 - anti);
    const lk = lookGradeLive(performance.now()) * (1 - 0.8 * anti) * (1 - 0.85 * coolK);
    curves.highlightsHue = 40;
    if (lk > 0) {
      const g = LOOK_GRADE;
      if (dawnK <= 0.001) {
        curves.midtonesHue = g.midHue;
        curves.midtonesDensity = 8 + g.midDensity * lk;
        curves.midtonesSaturation = g.midSat * lk;
      }
      curves.highlightsHue = lerp(40, g.hiHue, Math.min(1, lk * 1.5));
      curves.highlightsDensity += g.hiDensity * lk;
      curves.globalSaturation += g.globalSat * lk;
    }
    if (coolK > 0.001) {
      curves.midtonesHue = lerp(curves.midtonesHue, 214, coolK);
      curves.midtonesDensity += 16 * coolK;
      curves.midtonesSaturation = lerp(curves.midtonesSaturation, 24, coolK);
      curves.globalSaturation -= 12 * coolK;
    }
    scene.environmentIntensity = lerp(0.22, 0.12, anti);

    const ip = pipeline ? pipeline.imageProcessing : imgCfg;
    const softVig = !!gradeUniforms.uSoftVig;
    setExposureQuiet(
      pipeline ? pipeline.imageProcessing.imageProcessingConfiguration : imgCfg,
      baseExposure - anti * (softVig ? 0.08 : 0.14) - dark * (softVig ? 0.06 : 0.12) + (lk > 0 ? LOOK_GRADE.exposure * lk : 0)
    );
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.1 + dark * (softVig ? 1.0 : 3.0) + anti * (softVig ? 0.45 : 0.8);
    ip.vignetteColor.set(
      lerp(0.11, 0.14, anti),
      lerp(0.13, 0.09, anti),
      lerp(0.17, 0.24, anti),
      1.0
    );
  }

  function rebuildPostProcessing(q: QualityTier): void {
    if (ssao) {
      ssao.dispose(false);
      ssao = null;
    }
    if (pipeline) {
      pipeline.dispose();
      pipeline = null;
    }
    const isHigh = q === 'high';
    const isMob = q === 'mobile';
    baseExposure = isMob ? MOBILE_PRESET.exposure + 0.02 : 1.04;

    // Grounded contact shadows on rocks, cottages, stone walls, and shrine bases via Babylon SSAO2 (High tier)
    if (isHigh && SSAO2RenderingPipeline.IsSupported) {
      try {
        ssao = new SSAO2RenderingPipeline('lumenSSAO', scene, { ssaoRatio: 0.5, blurRatio: 1.0 }, [camera], false);
        ssao.radius = 1.1;
        ssao.totalStrength = 0.45;
        ssao.base = 0.12;
        ssao.samples = 16;
        ssao.maxZ = 160;
        ssao.minZAspect = 0.4;
        ssao.expensiveBlur = true;
        ssao.bilateralSamples = 8;
        ssao.bilateralSoften = 0.35;
        ssao.bilateralTolerance = 1.0;
      } catch {
        ssao = null;
      }
    }

    if (isHigh || isMob) {
      pipeline = new DefaultRenderingPipeline('lumenPipeline', true, scene, [camera]);
      pipeline.samples = isHigh ? 4 : 1;
      pipeline.fxaaEnabled = isHigh;
      pipeline.imageProcessingEnabled = true;
      pipeline.imageProcessing.toneMappingEnabled = true;
      pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      pipeline.imageProcessing.exposure = baseExposure;
      pipeline.imageProcessing.contrast = 1.06;
      pipeline.imageProcessing.colorCurvesEnabled = true;
      pipeline.imageProcessing.colorCurves = curves;
      pipeline.imageProcessing.vignetteEnabled = true;
      pipeline.imageProcessing.vignetteBlendMode = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;
      pipeline.imageProcessing.vignetteStretch = 0.35;

      // Soft dreamy halation bloom
      baseBloomWeight = isHigh ? BLOOM_STR : Math.max(MOBILE_PRESET.bloom.strength, 0.34);
      pipeline.bloomEnabled = true;
      pipeline.bloomThreshold = isHigh ? BLOOM_THR : 0.86;
      pipeline.bloomWeight = baseBloomWeight;
      pipeline.bloomKernel = isHigh ? Math.round(BLOOM_RAD * 128) : 64;
      pipeline.bloomScale = 0.5;

      // Subtle nostalgic PS2 / cinematic film grain on high tier
      pipeline.grainEnabled = isHigh;
      if (isHigh) {
        pipeline.grain.intensity = 1.5;
        pipeline.grain.animated = true;
      }
    } else {
      imgCfg.toneMappingEnabled = true;
      imgCfg.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      imgCfg.exposure = baseExposure;
      imgCfg.contrast = 1.06;
    }
    syncGrading();
  }

  function applyQuality(q: QualityTier): void {
    activeQuality = q;
    const isHigh = q === 'high';
    const isMob = q === 'mobile';
    const dpr = isHigh
      ? Math.min(window.devicePixelRatio || 1, 1.5)
      : isMob
        ? Math.min(window.devicePixelRatio || 1, MOBILE_PRESET.pixelRatioCap)
        : 1;
    engine.setHardwareScalingLevel(1 / dpr);
    engine.resize();

    const want = shadowSpec(q);
    if (shadowGen.mapSize !== want.map || shadowGen.filteringQuality !== want.quality) {
      shadowGen.dispose();
      shadowGen = createShadowGen(sunLight, q);
      ctx.shadowGen = shadowGen;
      for (const m of shadowCasters) {
        if (!m.isDisposed()) shadowGen.addShadowCaster(m, false);
      }
    }

    rebuildPostProcessing(q);
    updatePxScale();
  }

  const ctx: BabylonContext = {
    canvas,
    engine,
    scene,
    camera,
    hemiLight,
    sunLight,
    moonLight,
    shadowGen,
    instrumentation,
    get pipeline() { return pipeline; },
    get ssao() { return ssao; },
    gradeUniforms,
    pxScale,
    get quality() { return activeQuality; },
    setQuality: applyQuality,
    setBloomBoost(extraStrength: number) {
      if (pipeline) pipeline.bloomWeight = baseBloomWeight + extraStrength;
    },
    addShadowCaster(mesh: AbstractMesh, includeDescendants = false) {
      if (!mesh) return;
      if (includeDescendants) {
        const list = [mesh, ...mesh.getChildMeshes(false)];
        for (const m of list) {
          shadowCasters.add(m);
          hookFootingBias(m);
          shadowGen.addShadowCaster(m, false);
        }
      } else {
        shadowCasters.add(mesh);
        hookFootingBias(mesh);
        shadowGen.addShadowCaster(mesh, false);
      }
    },
    removeShadowCaster(mesh: AbstractMesh, includeDescendants = false) {
      if (!mesh) return;
      if (includeDescendants) {
        const list = [mesh, ...mesh.getChildMeshes(false)];
        for (const m of list) {
          shadowCasters.delete(m);
          shadowGen.removeShadowCaster(m, false);
        }
      } else {
        shadowCasters.delete(mesh);
        shadowGen.removeShadowCaster(mesh, false);
      }
    },
    getDrawStats() {
      const calls = instrumentation.drawCallsCounter.current || (engine as any)._drawCalls?.current || 0;
      const tris = Math.round((scene.getActiveIndices() || 0) / 3);
      return { calls, tris };
    },
    resize() {
      engine.resize();
      updatePxScale();
    },
    renderFrame() {
      syncGrading();
      scene.render();
    },
    async settleGpu() {
      await engine.readPixels(0, 0, 1, 1, true, true);
    },
  };

  applyQuality(initialQuality);
  return ctx;
}
