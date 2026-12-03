// Lumen v5: Foto and the moving sun. v4 Blender-built Foto + shade music; v5 adds the Sunlit Vale prologue plus four puzzle mazes (levels.js)
import * as THREE from 'three';
import { EffectComposer } from './vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/addons/postprocessing/OutputPass.js';
import { ShaderPass } from './vendor/addons/postprocessing/ShaderPass.js';
import { music } from './audio.js';
import { sfx, sfxLog } from './sfx.js';
import { loadFoto } from './foto.js';
import { LEVELS } from './levels.js';
import { solveLevel, naiveCheck } from './solver.js';
import { DREAM } from './dreamtex.js';
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './assets/vendor/meshopt_decoder.module.js';
import { AssetLib } from './assets/assets.js';
import { VineKit } from './assets/vines.js';
// MOBILE v6.2
import { touch, detectTouch, defaultQuality, nextQuality, qualityLabel, controlLabels, applyMossSafety, MOBILE_PRESET } from './touch.js';
// /MOBILE v6.2
import { input, press, release, consume, held, endFrame, clearAll } from './input.js';
import { LUMEN_VERSION, LUMEN_SHA } from './version.js';
// V7 ENGINE
import { attachV7, resolveLevelParam, mazeWalls, evalMotion, makeExpAt } from './movers.js';
import { lowLightWarnDue } from './warn.js';
import { hooks as audioHooks, setAudioHooks, hookLog, clearHookLog, callAudioHook } from './audio-hooks.js';
import { init as initV7Audio, loadSamples as loadV7AudioSamples, getMusicInsert as getV7MusicInsert, hooks as v7AudioHooks } from './audio/v7/v7audio.js';
import { V7FX } from './assets/v7/v7fx.js';
import { SANDBOX_LEVELS } from './levels-sandbox.js';
import { V7_LEVELS } from './levels-v7.js';
import { createTerrain } from './terrain.js';
import { PromptController } from './triggers.js';
setAudioHooks(v7AudioHooks);
// /V7 ENGINE

// ---------------------------------------------------------------- utils
let seed = 20261130;
const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rand() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = THREE.Vector3;
// Stamp version from game/version.js immediately (before any async asset load) so title & HUD never show stale version text.
function stampVersion() {
  const label = LUMEN_SHA && LUMEN_SHA !== 'dev' ? `${LUMEN_VERSION} · ${LUMEN_SHA}` : LUMEN_VERSION;
  for (const id of ['ver', 'verStart', 'verLevels', 'verDone']) {
    const el = document.getElementById(id);
    if (el) el.textContent = label;
  }
}
stampVersion();
// Queue title Play/Levels/Enter actions if clicked while art packs are still loading.
let pendingStartAction = null;
const earlyPlayClick = () => { pendingStartAction = 'play'; };
const earlyLevelsClick = e => { e.stopPropagation(); pendingStartAction = 'levels'; };
const earlyKeyDown = e => { if (e.code === 'Enter') pendingStartAction = 'play'; };
document.getElementById('playBtn')?.addEventListener('click', earlyPlayClick);
document.getElementById('levelsBtn')?.addEventListener('click', earlyLevelsClick);
addEventListener('keydown', earlyKeyDown);
const params = new URLSearchParams(location.search);
// l1-shade-fingers: level cutscenes play in normal sessions; test / capture harness flags (?fast / ?norender / ?capture) skip them unless ?cine
const CINE_OK = !(params.has('fast') || params.has('norender') || params.has('capture')) || params.has('cine');
// ?capture: deterministic video-capture mode (fixed 1/30 s steps driven by __game.frame); inert for normal players
const CAPTURE = params.has('capture');
// ?fast / ?norender: test-only playtest hooks (OFF by default; zero behavior/perf change for normal players)
const FAST = params.has('fast');
const NORENDER = params.has('norender');
let driveYaw = null;
// V7 ENGINE
const LEGACY_MODE = params.has('legacy');
if (!LEGACY_MODE) LEVELS.splice(1, LEVELS.length - 1, ...V7_LEVELS);
const BASE_LEVEL_COUNT = LEVELS.length;
const V7_LEVEL = resolveLevelParam(params.get('level'), LEVELS, LEGACY_MODE ? [...SANDBOX_LEVELS, ...V7_LEVELS] : SANDBOX_LEVELS);
let evilSmooth = 0, v7Status = 'sun', v7PrevStatus = 'sun', v7DrainPerSec = 0, v7LampRestPressed = false;
// /V7 ENGINE
// MOBILE v6.2
const isTouch = detectTouch();
let storedQ = null; try { storedQ = localStorage.getItem('lumenQuality'); } catch (e) {}
let quality = defaultQuality(params, storedQ);
if (isTouch) {
  document.documentElement.classList.add('touch');
  document.body.classList.add('touch');
  document.getElementById('controlsKeys')?.classList.add('hidden');
  document.getElementById('controlsTouch')?.classList.remove('hidden');
}
// /MOBILE v6.2

// ---------------------------------------------------------------- renderer / scene
const canvas = document.getElementById('c');
// MOBILE v6.2
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
// /MOBILE v6.2
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x9ec9ff, 55, 230);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 700);

const hemi = new THREE.HemisphereLight(0x8fa8d8, 0x3a2a50, 0.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe2b0, 3.2);
sun.castShadow = true;
const SH = 40;
Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 240 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const moonLight = new THREE.DirectionalLight(0x8090ff, 0);
scene.add(moonLight);

const windU = { value: 0 };

// ---------------------------------------------------------------- procedural textures
function canvasTex(size, draw, repeat = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function noiseFill(g, s, base, n, amt, sz = 2) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const l = rr(-amt, amt);
    g.fillStyle = l > 0 ? `rgba(255,255,255,${l})` : `rgba(0,0,0,${-l})`;
    g.fillRect(rand() * s, rand() * s, sz * rr(0.5, 2), sz * rr(0.5, 2));
  }
}
function leafTexture(dense) {
  return canvasTex(512, (g, s) => {
    const n = dense ? 150 : 70;
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * s * 0.36;
      const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
      const L = rr(34, 62) * (dense ? 1 : 0.85), W = L * rr(0.32, 0.45);
      const ang = a + rr(-0.6, 0.6);
      g.save(); g.translate(x, y); g.rotate(ang);
      const hue = dense ? rr(150, 175) : rr(78, 105), lit = dense ? rr(18, 34) : rr(38, 58);
      g.fillStyle = `hsl(${hue},${rr(35, 60)}%,${lit}%)`;
      g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(0, -W, L / 2, 0); g.quadraticCurveTo(0, W, -L / 2, 0); g.fill();
      g.strokeStyle = `hsla(${hue},40%,${lit + 18}%,0.6)`; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke();
      g.restore();
    }
  });
}
const tex = {
  leafDense: leafTexture(true),
  leafLight: leafTexture(false),
  bark: canvasTex(256, (g, s) => {
    g.fillStyle = '#6b5a4a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const x = rand() * s, w = rr(2, 7), l = rr(0.08, 0.35);
      g.fillStyle = rand() < 0.5 ? `rgba(20,12,8,${l})` : `rgba(200,180,150,${l * 0.5})`;
      g.beginPath(); g.moveTo(x, 0);
      let xx = x; for (let y = 0; y <= s; y += 16) { xx += rr(-3, 3); g.lineTo(xx, y); }
      g.lineTo(xx + w, s); g.lineTo(x + w, 0); g.fill();
    }
  }, 1),
  grass: canvasTex(256, (g, s) => {
    for (let i = 0; i < 70; i++) {
      const x = rr(10, s - 10), h = rr(s * 0.45, s * 0.95), lean = rr(-30, 30);
      g.fillStyle = `hsl(${rr(85, 120)},${rr(40, 60)}%,${rr(28, 48)}%)`;
      g.beginPath(); g.moveTo(x - 4, s); g.quadraticCurveTo(x + lean * 0.3, s - h * 0.6, x + lean, s - h); g.quadraticCurveTo(x + lean * 0.3 + 2, s - h * 0.5, x + 4, s); g.fill();
    }
  }),
  ground: canvasTex(256, (g, s) => noiseFill(g, s, '#ffffff', 2600, 0.16, 3), 70),
  plaster: canvasTex(256, (g, s) => noiseFill(g, s, '#e9dcc0', 2000, 0.07, 3), 1),
  stone: canvasTex(256, (g, s) => {
    g.fillStyle = '#8a8780'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 8; row++) for (let col = 0; col < 4; col++) {
      const x = col * 64 + (row % 2) * 32, y = row * 32;
      g.fillStyle = `hsl(${rr(30, 60)},${rr(5, 12)}%,${rr(42, 60)}%)`;
      g.fillRect(x + 2, y + 2, 60, 28); g.fillRect(x + 2 - 256, y + 2, 60, 28);
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,90,70,${rr(0, 0.25)})`; g.fillRect(rand() * s, rand() * s, rr(2, 8), rr(2, 8)); }
  }),
  roof: canvasTex(256, (g, s) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
    for (let row = 0; row < 16; row++) for (let col = 0; col < 8; col++) {
      g.fillStyle = `rgba(0,0,0,${rr(0.05, 0.25)})`; g.fillRect(col * 32 + (row % 2) * 16, row * 16, 30, 3);
      g.fillStyle = `rgba(0,0,0,${rr(0, 0.12)})`; g.fillRect(col * 32 + (row % 2) * 16, row * 16 + 3, 30, 12);
    }
  }, 3),
  wood: canvasTex(128, (g, s) => { g.fillStyle = '#8a6440'; g.fillRect(0, 0, s, s); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,20,10,${rr(0.1, 0.4)})`; g.fillRect(0, rand() * s, s, rr(1, 3)); } }, 1),
};

// ---------------------------------------------------------------- v6.1 dreamy textures (Gemini 4 Neon tiles, see dreamtex.js)
const texLoader = new THREE.TextureLoader();
// One decoded image per tile key. A level's dreamTex()/dreamNormal() calls used to start a fresh async load each time, so a
// world built after boot (Next from L1) drew its floors with an undecoded texture, i.e. black ground, for its first frames.
// With the cache a texture made after the tile has loaded once (all keys are used at boot, below) gets its image synchronously.
const dreamImgLoader = new THREE.ImageLoader(), dreamImgs = {};
function dreamImage(key, cb) {
  let e = dreamImgs[key];
  if (!e) { e = dreamImgs[key] = { img: null, wait: [] }; dreamImgLoader.load(DREAM[key], im => { e.img = im; const w = e.wait; e.wait = []; for (const f of w) f(im); }); }
  if (e.img) cb(e.img); else e.wait.push(cb);
}
function dreamTex(key, repeat = 1) {
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  dreamImage(key, im => { t.image = im; t.needsUpdate = true; });
  return t;
}
// normal map derived from the tile's luminance (wrap-around Sobel), so the painterly tiles catch light with relief
const normalCache = {};
function dreamNormal(key, repeat = 1, strength = 2.5) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.NoColorSpace;
  const fill = (src) => { const g = c.getContext('2d'); g.putImageData(src, 0, 0); t.needsUpdate = true; };
  const ck = key + strength;
  if (normalCache[ck]) { if (normalCache[ck].data) fill(normalCache[ck].data); else normalCache[ck].wait.push(fill); return t; }
  normalCache[ck] = { wait: [fill] };
  dreamImage(key, img => {
    const N = 256, g = c.getContext('2d'); g.drawImage(img, 0, 0, N, N); const d = g.getImageData(0, 0, N, N), px = d.data, L = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) L[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
    const l = (x, y) => L[((y + N) % N) * N + ((x + N) % N)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (l(x + 1, y) - l(x - 1, y)) * strength, dy = (l(x, y + 1) - l(x, y - 1)) * strength, n = 1 / Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      px[i] = (-dx * n * 0.5 + 0.5) * 255; px[i + 1] = (dy * n * 0.5 + 0.5) * 255; px[i + 2] = (n * 0.5 + 0.5) * 255; px[i + 3] = 255;
    }
    normalCache[ck].data = d; for (const f of normalCache[ck].wait) f(d); normalCache[ck].wait = [];
  });
  return t;
}
tex.groundNoise = tex.ground;   // the old speckle stays for dirt paths
tex.ground = dreamTex('ground_detail', 70); tex.groundN = dreamNormal('ground_detail', 70, 3);
tex.stone = dreamTex('stone', 1); tex.stoneN = dreamNormal('stone', 1, 4);
tex.bark = dreamTex('bark', 1); tex.barkN = dreamNormal('bark', 1, 4);
tex.moss = dreamTex('moss_soil', 70); tex.mossN = dreamNormal('moss_soil', 70, 1.1);
tex.grassFull = dreamTex('grass', 70); tex.grassFullN = dreamNormal('grass', 70, 3);
tex.crystal = dreamTex('crystal', 1); tex.crystalN = dreamNormal('crystal', 1, 4);
tex.temple = dreamTex('temple_tile', 1); tex.templeN = dreamNormal('temple_tile', 1, 4);
tex.cloudRock = dreamTex('cloud_rock', 1); tex.cloudRockN = dreamNormal('cloud_rock', 1, 5);

// ---------------------------------------------------------------- materials
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...o });
function addWind(m, amp, key) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
        ip = instanceMatrix[3].xyz;
      #endif
      float hh = max(transformed.y - 0.6, 0.0);
      float sw = sin(uTime * 1.3 + ip.x * 0.37 + ip.z * 0.23) + 0.45 * sin(uTime * 3.4 + transformed.x * 1.3 + transformed.z * 0.9);
      transformed.x += sw * ${amp.toFixed(4)} * hh;
      transformed.z += cos(uTime * 1.05 + ip.z * 0.31 + transformed.y) * ${amp.toFixed(4)} * 0.6 * hh;`);
  };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = sh => { prev(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal);'); };
  m.customProgramCacheKey = () => 'wind' + key + amp;
  return m;
}
function leafMat(map, amp, key) {
  const m = addWind(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75, emissive: 0x0a1a10, emissiveIntensity: 1 }), amp, key);
  const d = addWind(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 }), amp, key + 'd');
  return { m, d };
}
const mat = {
  wall: M(0xffffff, { map: tex.plaster }), wall2: M(0xf0e0c8, { map: tex.plaster }), wall3: M(0xd8cbb8, { map: tex.plaster }),
  roof: M(0xa0503a, { map: tex.roof, flatShading: true }), roof2: M(0x5d6a86, { map: tex.roof, flatShading: true }), roof3: M(0x7a5a3a, { map: tex.roof, flatShading: true }),
  wood: M(0xffffff, { map: tex.wood }), darkwood: M(0x5a4030, { map: tex.wood }),
  stone: M(0xffffff, { map: tex.stone, normalMap: tex.stoneN, roughness: 0.95 }),
  door: M(0x5a3a22, { map: tex.wood }), window: M(0xffe9a8, { emissive: 0xffb050, emissiveIntensity: 0.6 }),
  hedge: M(0x2f5a3a, { flatShading: true }),
  bark: M(0xffffff, { map: tex.bark, normalMap: tex.barkN, vertexColors: true, roughness: 0.95 }),
  path: M(0xb59c72, { roughness: 1, map: tex.groundNoise }),
  awningA: M(0xc94f5f, { side: THREE.DoubleSide }), awningB: M(0x4f7fc9, { side: THREE.DoubleSide }),
  vine: new THREE.MeshStandardMaterial({ color: 0x7ffff0, emissive: 0x3fe0c8, emissiveIntensity: 1.4 }),
  lampGlow: new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffa040, emissiveIntensity: 4 }),
};
const leafD = leafMat(tex.leafDense, 0.012, 'ld');
const leafL = leafMat(tex.leafLight, 0.016, 'll');
const grassM = addWind(new THREE.MeshStandardMaterial({ map: tex.grass, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 1 }), 0.18, 'g');

function glowTexture() {
  return canvasTex(128, (g, s) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); }, 1, false);
}
const glowTex = glowTexture();

// ---------------------------------------------------------------- sky dome (stylized sun, stars, moon)
const skyU = {
  uSun: { value: new V3(0, 1, 0) }, uMoon: { value: new V3(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uSunCol: { value: new THREE.Color(1, 0.8, 0.5) }, uNight: { value: 0 }, uTime: windU,
  uPano: { value: null }, uPanoAmt: { value: 0.85 },   // v6.1: painterly pastel cloud panorama (Gemini 4 Neon), drifting slowly
  uAnti: { value: new V3(-1, 0.3, 0).normalize() }, uAntiK: { value: 0 }, uAntiSize: { value: 0 }, uAntiCol: { value: new THREE.Color(0xb828ff) },   // v7.2 orbit: inverse bad sun (k = strength, size = angular scale)
};
skyU.uPano.value = (() => { const t = texLoader.load(DREAM.sky_pano); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec3 vDir; uniform vec3 uSun, uMoon, uTop, uHor, uSunCol; uniform float uNight, uTime, uPanoAmt; uniform sampler2D uPano; uniform vec3 uAnti, uAntiCol; uniform float uAntiK, uAntiSize;
  void main(){
    vec3 d = normalize(vDir); float h = d.y;
    vec3 col = mix(uHor, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
    col = mix(col, uHor * 0.5, clamp(-h * 3.0, 0.0, 1.0));
    // painterly clouds: the panorama keeps its brush texture but takes the sky's hue and brightness at this hour
    float pu = atan(d.x, d.z) / 6.2831853 + 0.5 + uTime * 0.0012;
    vec3 pano = texture2D(uPano, vec2(pu, 0.03 + pow(clamp(h, 0.0, 1.0), 0.75) * 0.95)).rgb;
    float lum = dot(col, vec3(0.3, 0.5, 0.2)), plum = dot(pano, vec3(0.3, 0.5, 0.2));
    vec3 hue = col / max(lum, 0.001);
    vec3 painted = mix(pano / max(plum, 0.001), hue, 0.5) * lum * (0.2 + 1.45 * plum);
    col = mix(col, painted, uPanoAmt * smoothstep(-0.04, 0.06, h));
    // night: faint aurora ribbons
    float ar = sin(d.x * 3.1 + uTime * 0.05 + sin(d.z * 4.3 + uTime * 0.07) * 1.6);
    float band = smoothstep(0.12, 0.45, h) * (1.0 - smoothstep(0.55, 0.9, h)) * pow(0.5 + 0.5 * ar, 5.0) * (0.6 + 0.4 * sin(d.z * 11.0 + d.x * 3.0 + uTime * 0.25));
    col += (vec3(0.15, 0.75, 0.6) + vec3(0.5, 0.15, 0.6) * (0.5 + 0.5 * sin(d.x * 4.0 + uTime * 0.03))) * band * uNight * 0.22;
    float sd = max(dot(d, uSun), 0.0);
    col += uSunCol * (pow(sd, 6.0) * 0.25 + pow(sd, 48.0) * 0.6 + pow(sd, 600.0) * 2.0);
    col += uSunCol * smoothstep(0.99935, 0.9996, sd) * 9.0;
    float rays = 0.5 + 0.5 * sin(atan(dot(d, cross(uSun, vec3(0.0,1.0,0.0))), dot(d, vec3(0.0,1.0,0.0))) * 24.0 + uTime * 0.2);
    col += uSunCol * pow(sd, 120.0) * rays * 0.6;
    // v7.2 the bad sun: an inverse light. A dark-violet corona swallows the sky around a near-black disc with a thin
    // violet rim and slow dark rays; strength uAntiK (0 = absent). uAntiSize scales the angular radius (~2.7 deg at 1,
    // smaller in Act 1 / after the win). The good sun is ~2.1 deg.
    if (uAntiK > 0.001) {
      float ad = max(dot(d, uAnti), 0.0);
      vec3 t1 = normalize(cross(uAnti, abs(uAnti.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))); vec3 t2 = cross(uAnti, t1);
      float ang = atan(dot(d, t2), dot(d, t1));
      float drays = 0.65 + 0.35 * sin(ang * 11.0 + uTime * 0.15) * sin(ang * 5.0 - uTime * 0.09);
      float sz = max(uAntiSize, 0.2);
      float theta = 0.0477 * sz;
      float cor = pow(ad, 9.0 / sz) * 0.55 + pow(ad, 70.0 / sz) * 0.6 * drays + pow(ad, 400.0 / sz) * 0.5;
      col = mix(col, vec3(0.045, 0.008, 0.08), clamp(cor * uAntiK, 0.0, 0.92));
      float disc = smoothstep(cos(theta * 1.10), cos(theta * 0.90), ad);
      float rim = smoothstep(cos(theta * 1.40), cos(theta * 1.15), ad) * (1.0 - smoothstep(cos(theta * 1.05), cos(theta * 0.70), ad));
      // a hole in the sky: faint + small at 'faint', mid at smudge, near-black when full; corona and rim grow with uAntiK
      col = mix(col, vec3(0.02, 0.0, 0.045), disc * clamp(1.8 * uAntiK - 0.1, 0.0, 1.0));
      col = mix(col, uAntiCol * 0.62, rim * clamp(0.35 + 0.55 * uAntiK, 0.0, 0.9));   // thin purple rim (0xb828ff), no bloom
    }
    vec3 sp = d * 260.0; vec3 cell = floor(sp);
    float r = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float star = step(0.986, r) * smoothstep(0.45, 0.0, length(fract(sp) - 0.5)) * (0.55 + 0.45 * sin(uTime * 2.5 + r * 90.0));
    col += vec3(0.85, 0.88, 1.0) * star * uNight * smoothstep(0.02, 0.25, h) * 2.5;
    float md = max(dot(d, uMoon), 0.0);
    col += vec3(0.85, 0.88, 1.0) * (smoothstep(0.9993, 0.9996, md) * 3.0 + pow(md, 300.0) * 0.5 + pow(md, 20.0) * 0.08) * uNight;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
}));
sky.renderOrder = -1; sky.frustumCulled = false;
scene.add(sky);

// ---------------------------------------------------------------- geometry helpers
function withColor(g, fn) {
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, c = new Float32Array(n * 3);
  const p = new V3(), q = new V3(), col = new THREE.Color();
  for (let i = 0; i < n; i++) { p.fromBufferAttribute(pos, i); q.fromBufferAttribute(nor, i); fn(p, q, col, i); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, vo * 2);
    if (g.attributes.color) col.set(g.attributes.color.array, vo * 3); else col.fill(1, vo * 3, (vo + n) * 3);
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; }
    else { for (let i = 0; i < n; i++) idx[io + i] = vo + i; io += n; }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
  return out;
}
function boxGeo(w, h, d, s = 2.5) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / s, uv.getY(i) * dims[f][1] / s); }
  return g;
}

// tapered, gnarled tube along a set of points
function taperTube(points, r0, r1, radial, tubular, barkCol, mossy) {
  const curve = new THREE.CatmullRomCurve3(points);
  const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const pos = g.attributes.position, P = new V3(), v = new V3();
  for (let i = 0; i <= tubular; i++) {
    curve.getPointAt(i / tubular, P);
    const r = lerp(r0, r1, Math.pow(i / tubular, 0.8));
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j; v.fromBufferAttribute(pos, k).sub(P);
      const bump = 1 + 0.14 * Math.sin(j * 2.1 + i * 1.3 + r0 * 7) + 0.08 * Math.sin(j * 5.3);
      v.multiplyScalar(r * bump).add(P); pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * curve.getLength() * 0.35);
  const moss = new THREE.Color(0x3f8a72), base = new THREE.Color(barkCol);
  return withColor(g, (p, n, c) => {
    const m = mossy ? clamp(n.y * 0.9 + (p.y < 1.6 ? 0.55 - p.y * 0.3 : 0), 0, 0.85) : 0;
    c.copy(base).lerp(moss, m).multiplyScalar(rr(0.9, 1.08));
  });
}
function leafCluster(list, c, size, tint, center) {
  for (let k = 0; k < 2; k++) {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateY(k * Math.PI / 2 + rand() * 3); g.rotateX(rr(-0.6, 0.6)); g.rotateZ(rr(-0.4, 0.4));
    g.translate(c.x, c.y, c.z);
    const pos = g.attributes.position, nor = g.attributes.normal, p = new V3();
    for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).sub(center).normalize(); p.y += 0.3; p.normalize(); nor.setXYZ(i, p.x, p.y, p.z); }
    list.push(withColor(g, (pp, nn, col) => col.copy(tint).multiplyScalar(0.75 + 0.35 * clamp((pp.y - center.y) * 0.3 + 0.5, 0, 1))));
  }
}
// recursive branching
function grow(wood, tips, start, dir, len, r, depth, o) {
  const pts = [start.clone()]; let p = start.clone(); const d = dir.clone();
  for (let k = 1; k <= 4; k++) {
    d.add(new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(o.gnarl)).normalize();
    d.y += o.up; d.normalize();
    p = p.clone().addScaledVector(d, len / 4); pts.push(p);
  }
  const r1 = r * o.taper;
  wood.push(taperTube(pts, r, r1, depth === o.depth ? o.radial : Math.max(4, o.radial - 2), depth === o.depth ? 8 : 5, o.bark, o.mossy));
  if (depth > 0) {
    const kids = depth === o.depth ? o.kids0 : o.kids;
    for (let c = 0; c < kids; c++) {
      const idx = 2 + Math.floor(rand() * 2.99);
      const a = (c / kids) * Math.PI * 2 + rr(-0.5, 0.5);
      const cd = new V3(Math.cos(a), o.spreadUp + rr(-0.15, 0.3), Math.sin(a)).normalize().lerp(d, 0.25).normalize();
      grow(wood, tips, pts[Math.min(idx, 4)], cd, len * o.lenK, Math.min(r1 * 1.15, r * 0.6), depth - 1, o);
    }
  } else tips.push(p);
}
function roots(wood, n, r, spread, bark) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rr(-0.3, 0.3), L = spread * rr(0.8, 1.3);
    const pts = [new V3(0, 0.9, 0), new V3(Math.cos(a) * L * 0.35, 0.35, Math.sin(a) * L * 0.35), new V3(Math.cos(a) * L * 0.75, 0.05, Math.sin(a) * L * 0.75), new V3(Math.cos(a) * L, -0.25, Math.sin(a) * L)];
    wood.push(taperTube(pts, r, r * 0.15, 5, 5, bark, true));
  }
}
function fillCanopy(leaves, center, rx, ry, n, size, tints, tips) {
  for (let i = 0; i < n; i++) {
    let c;
    if (tips && tips.length && i % 3 === 0) c = tips[i % tips.length].clone().add(new V3(rr(-0.6, 0.6), rr(-0.3, 0.6), rr(-0.6, 0.6)));
    else {
      const u = new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)); if (u.lengthSq() > 1 || u.lengthSq() < 0.01) { i--; continue; }
      u.normalize().multiplyScalar(Math.pow(rand(), 0.4) * 0.92);
      c = new V3(center.x + u.x * rx, center.y + u.y * ry, center.z + u.z * rx);
    }
    leafCluster(leaves, c, size * rr(0.8, 1.2), tints[Math.floor(rand() * tints.length)], center);
  }
}
const dTints = [new THREE.Color(0.75, 0.95, 0.9), new THREE.Color(0.65, 0.85, 0.95), new THREE.Color(0.9, 1, 0.8)];
const lTints = [new THREE.Color(1, 1, 0.85), new THREE.Color(0.95, 1, 0.75), new THREE.Color(1, 0.92, 0.7)];
function makeTemplate(kind, lod = 0) {
  const wood = [], leaves = [], tips = [];
  let can;
  if (kind === 'oak') {
    const o = { gnarl: 0.32, up: 0.12, taper: 0.62, radial: lod ? 5 : 8, kids0: 3, kids: 2, depth: lod ? 1 : 2, lenK: 0.62, spreadUp: 0.55, bark: 0x6a5848, mossy: true };
    grow(wood, tips, new V3(0, -0.2, 0), new V3(rr(-0.1, 0.1), 1, rr(-0.1, 0.1)), rr(4.6, 5.6), 0.48, o.depth, o);
    if (!lod) roots(wood, 5, 0.26, 1.7, 0x6a5848);
    can = { y: 7.2, rx: 3.7, ry: 2.9 };
    fillCanopy(leaves, new V3(0, can.y, 0), can.rx, can.ry, lod ? 34 : 62, 2.3, dTints, tips);
  } else if (kind === 'birch') {
    const o = { gnarl: 0.12, up: 0.3, taper: 0.55, radial: lod ? 4 : 6, kids0: 3, kids: 1, depth: 1, lenK: 0.45, spreadUp: 0.7, bark: 0xe8e2d4, mossy: false };
    grow(wood, tips, new V3(0, -0.1, 0), new V3(rr(-0.08, 0.08), 1, rr(-0.08, 0.08)), 7.2, 0.22, 1, o);
    can = { y: 7.4, rx: 2.6, ry: 3.0 };
    fillCanopy(leaves, new V3(0, can.y, 0), can.rx, can.ry, lod ? 18 : 30, 1.7, lTints, tips);
  }
  return { wood: mergeGeos(wood), leaves: mergeGeos(leaves), can };
}

// ---------------------------------------------------------------- world data
// v5: every world (the Sunlit Vale = level 0, and each puzzle maze) owns its own collision/occluder/lamp lists and
// scene group; the helpers below always write into the *current* lists/group, swapped by useArrays().
let boxes = [];   // collision boxes
let cyls = [];    // trunks/posts
let ramps = [];
let occ = [];     // light occluders (analytic, used for light exposure)
let lamps = [];
let activeTerrain = null; // current world's heightfield terrain (null for legacy/non-terrain worlds)
const overWorld = new THREE.Group(); overWorld.name = 'SunlitVale'; scene.add(overWorld);
let root = overWorld;
let W = { id: 0, floorY: 0, bounds: [-50, 50, -88, 154] };   // current world (filled in below)
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const CYLG = new THREE.CylinderGeometry(1, 1, 1, 10);
function mesh(geo, m, x, y, z, sx = 1, sy = 1, sz = 1, yaw = 0, cast = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.y = yaw;
  o.castShadow = cast; o.receiveShadow = true; root.add(o); return o;
}
function colBox(x, y0, z, w, h, d, yaw = 0, o = {}) {
  const b = { x, z, y0, y1: y0 + h, hw: w / 2, hd: d / 2, c: Math.cos(yaw), s: Math.sin(yaw), thin: !!o.thin, lip: !!o.lip, noCam: !!o.noCam, surface: o.surface || null, water: !!o.water, gap: !!o.gap, id: o.id || null };
  if (o.collide !== false) boxes.push(b);
  if (o.occlude !== false) occ.push({ type: 'box', ...b, t: o.t ?? 0 });
  return b;
}
function box(x, y0, z, w, h, d, m, yaw = 0, o = {}) {
  colBox(x, y0, z, w, h, d, yaw, o);
  if (o.mesh === false) return null;
  return mesh(o.tex ? boxGeo(w, h, d) : BOXG, m, x, y0 + h / 2, z, o.tex ? 1 : w, o.tex ? 1 : h, o.tex ? 1 : d, yaw, o.cast !== false);
}
function colCyl(x, z, r, y0, y1, o = {}) { cyls.push({ x, z, r, y0, y1, climb: !!o.climb, climbTop: o.climbTop ?? y1, surface: o.surface || null, noCam: !!o.noCam, camPull: !!o.camPull }); }
function occSph(x, y, z, r, sy, t) { occ.push({ type: 'sph', x, y, z, r, sy, t }); }

const batches = {};
function batch(name, geo, m, cast = true, depthMat = null) { batches[name] = { geo, m, cast, depthMat, list: [] }; return name; }
function inst(name, x, y, z, sx, sy, sz, yaw = 0, color) { batches[name].list.push({ x, y, z, sx, sy, sz, yaw, color }); }
const instMeshes = {};
function flushBatches() {
  // split each batch into chunks so frustum + shadow-camera culling can skip far ones (coarser on mobile/low to cut draw calls)
  const chunkSz = quality === 'high' ? 50 : 120;
  const d = new THREE.Object3D();
  for (const k in batches) {
    const b = batches[k]; if (!b.list.length) continue;
    const chunks = {};
    for (const p of b.list) { const key = Math.floor(p.x / chunkSz) + ',' + Math.floor(p.z / chunkSz); (chunks[key] = chunks[key] || []).push(p); }
    instMeshes[k] = instMeshes[k] || [];
    for (const key in chunks) {
      const list = chunks[key];
      const im = new THREE.InstancedMesh(b.geo, b.m, list.length);
      list.forEach((p, i) => {
        d.position.set(p.x, p.y, p.z); d.scale.set(p.sx, p.sy, p.sz); d.rotation.set(0, p.yaw, 0); d.updateMatrix();
        im.setMatrixAt(i, d.matrix);
        if (p.color !== undefined) im.setColorAt(i, new THREE.Color(p.color));
      });
      im.castShadow = b.cast; im.receiveShadow = true;
      if (b.depthMat) im.customDepthMaterial = b.depthMat;
      im.computeBoundingSphere(); im.userData.full = list.length;
      root.add(im); instMeshes[k].push(im);
    }
    b.list = [];
  }
  if (lampWardQueue.length) {
    if (v7fx && v7fx.lampWards) {
      root.add(v7fx.lampWards(lampWardQueue).object);
    } else if (v7fx) {
      for (const lw of lampWardQueue) {
        const m = v7fx.lampWard(lw.r).object;
        m.position.set(lw.x, lw.y + 0.06, lw.z);
        root.add(m);
      }
    }
    lampWardQueue.length = 0;
  }
  flushArt();
}

// tree templates (several variants each, instanced)
mat.birchBark = M(0xffffff, { vertexColors: true, roughness: 0.8, map: canvasTex(256, (g, s) => {
  g.fillStyle = '#f2efe6'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(30,25,20,${rr(0.3, 0.8)})`; g.fillRect(rand() * s, rand() * s, rr(8, 30), rr(2, 5)); }
}) });
const T = { oak: [], birch: [], oakFar: [] };
for (let i = 0; i < 5; i++) { const t = makeTemplate('oak'); T.oak.push({ ...t, w: batch('oakW' + i, t.wood, mat.bark), l: batch('oakL' + i, t.leaves, leafD.m, true, leafD.d) }); }
for (let i = 0; i < 4; i++) { const t = makeTemplate('birch'); T.birch.push({ ...t, w: batch('birW' + i, t.wood, mat.birchBark), l: batch('birL' + i, t.leaves, leafL.m, true, leafL.d) }); }
for (let i = 0; i < 2; i++) { const t = makeTemplate('oak', 1); T.oakFar.push({ ...t, w: batch('farW' + i, t.wood, mat.bark, false), l: batch('farL' + i, t.leaves, leafD.m, false) }); }
batch('post', BOXG, mat.wood);
batch('flower', new THREE.ConeGeometry(1, 1, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x442200, roughness: 0.6 }), false);
batch('rock', new THREE.DodecahedronGeometry(1, 1), mat.stone);
batch('glowtip', new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }), false);   // v6.1: soft glowing flower heads
batch('shroom', new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), false);
batch('stem', new THREE.CylinderGeometry(0.3, 0.4, 1, 6), new THREE.MeshStandardMaterial({ color: 0xd8e8e0, emissive: 0x204040 }), false);
{
  const gl = []; for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.9, 0.6); g.translate(0, 0.3, 0); g.rotateY(k * Math.PI / 3); gl.push(withColor(g, (p, n, c) => c.setRGB(0.6 + p.y * 0.8, 0.7 + p.y * 0.6, 0.6 + p.y * 0.4))); }
  const gg = mergeGeos(gl); const nor = gg.attributes.normal; for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
  batch('grass', gg, grassM, false);
}

// v6.1: dreamy meadow: swaying grass tufts with a few glowing flower heads, scattered over open ground in a maze
// (rects in world coords [x0, z0, x1, z1]; only where the ground is at height y, so never inside walls)
const tipCols = [new THREE.Color(2.0, 1.2, 1.7), new THREE.Color(1.5, 1.3, 2.3), new THREE.Color(2.2, 1.9, 1.0), new THREE.Color(1.0, 2.0, 2.0)];
function meadow(rects, o = {}) {
  const dens = (o.density ?? 0.5) * (quality === 'high' ? 1 : 0.45), y = o.y ?? 0, hasY = o.y != null, tint = o.tint || [1, 1, 1];
  let n = 0;
  for (const [x0, z0, x1, z1] of rects) {
    const cnt = Math.round(Math.abs((x1 - x0) * (z1 - z0)) * dens);
    for (let i = 0; i < cnt; i++) {
      const x = rr(x0, x1), z = rr(z0, z1);
      let gy;
      if (activeTerrain && !hasY) {
        if (!activeTerrain.inBounds(x, z, 0.5)) continue;
        if (activeTerrain.normalAt(x, z).y < 0.88) continue;
        gy = activeTerrain.groundAt(x, z);
        if (findBoxRampGround(x, z, gy + 6) > gy + 0.15) continue;
      } else {
        gy = findGround(x, z, y + 12);
        if (Math.abs(gy - y) > 0.25) continue;
      }
      const sc = rr(0.6, 1.25);
      inst('grass', x, gy, z, sc, sc * rr(0.8, 1.3), sc, rand() * 6.28, new THREE.Color(tint[0] * rr(0.85, 1.1), tint[1] * rr(0.9, 1.1), tint[2] * rr(0.85, 1.1)).getHex());
      if (rand() < (o.flowers ?? 0.12)) { const s2 = rr(0.05, 0.09); inst('glowtip', x + rr(-0.15, 0.15), gy + sc * rr(0.45, 0.75), z + rr(-0.15, 0.15), s2, s2, s2, 0); const im = batches.glowtip.list[batches.glowtip.list.length - 1]; im.color = tipCols[Math.floor(rand() * 4)].clone(); }
      // MOBILE v6.2
      if (lib && rand() < (quality !== 'high' ? 0.08 : 1 / 6)) {
        const names = quality !== 'high' ? ['Grass_Tall', 'Grass_Short', 'Clover'] : ['Grass_Tall', 'Grass_Short', 'Clover', 'Flowers_A', 'Flowers_B'];
      // /MOBILE v6.2
        const nm = names[Math.floor(rand() * names.length)];
        if (lib.has(nm)) artInst(nm, { x, y: gy, z, yaw: rand() * 6.28, s: rr(0.85, 1.15) }, { cast: false });
      }
      n++;
    }
  }
  return n;
}
const shroomCols = [new THREE.Color(0.5, 2.2, 2.0), new THREE.Color(1.6, 0.8, 2.4), new THREE.Color(2.2, 1.8, 0.7)];
function shrooms(x, z, n = 3, trunkR = 0) {
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.28, d = rr(0.7, 1.4), s = rr(0.08, 0.17);
    const col = shroomCols[Math.floor(rand() * 3)];
    const pack = (i === 0 && lib?.has('Mushroom_Shelf')) ? 'Mushroom_Shelf' : 'Mushroom';
    const isShelf = pack === 'Mushroom_Shelf';
    const dist = (isShelf && trunkR > 0) ? trunkR * 0.92 : (trunkR > 0 ? trunkR + d * 0.65 : d);
    const px = x + Math.cos(a) * dist, pz = z + Math.sin(a) * dist;
    const baseY = activeTerrain ? activeTerrain.groundAt(px, pz) : 0;
    const py = baseY + (isShelf ? (trunkR > 0 ? rr(0.2, 0.75) : -0.08) : -0.02);
    const sc = isShelf ? s * 5.5 : s * 8;
    if (lib?.has(pack)) {
      artInst(pack, { x: px, y: py, z: pz, yaw: rand() * 6.28, s: sc, color: col.getHex() }, { cast: false });
    } else {
      inst('stem', px, baseY + s * 0.8, pz, s * 0.5, s * 1.6, s * 0.5);
      inst('shroom', px, baseY + s * 1.5, pz, s * 1.4, s, s * 1.4, 0, col);
    }
  }
}
function oakTree(x, z, s = 1, occlude = true, far = false) {
  const arr = far ? T.oakFar : T.oak; const t = arr[Math.floor(rand() * arr.length)];
  const yaw = rand() * 6.28, ss = s * rr(0.95, 1.05);
  const ty = activeTerrain ? activeTerrain.groundAt(x, z) : 0;
  const variant = rand() < 0.5 ? 'A' : 'B';
  // MOBILE v6.2
  const low = quality !== 'high' || far;
  // /MOBILE v6.2
  const name = low ? `Tree_Oak_${variant}_LOD1` : `Tree_Oak_${variant}`;
  if (lib?.has(name) || lib?.has(`Tree_Oak_${variant}`)) {
    const use = lib.has(name) ? name : `Tree_Oak_${variant}`;
    const o = low ? { cast: !far } : { lod1: `Tree_Oak_${variant}_LOD1`, lodDist: 60, cast: true };
    artInst(use, { x, y: ty, z, yaw, s: 1.5 * ss }, o);
  } else {
    inst(t.w, x, ty, z, ss, s, ss, yaw); inst(t.l, x, ty, z, ss, s, ss, yaw);
  }
  colCyl(x, z, 0.5 * s, ty, ty + 6 * s);
  if (occlude) {
    occSph(x, ty + t.can.y * s, z, t.can.rx * ss, t.can.ry / t.can.rx, 0.03);
    occ.push({ type: 'box', x, z, y0: ty, y1: ty + 5 * s, hw: 0.4 * s, hd: 0.4 * s, c: 1, s: 0, t: 0 });
    if (rand() < 0.55) shrooms(x, z, 2 + Math.floor(rand() * 3), 0.45 * s);
  }
}
function birch(x, z) {
  const t = T.birch[Math.floor(rand() * T.birch.length)], s = rr(0.85, 1.05), yaw = rand() * 6.28;
  const ty = activeTerrain ? activeTerrain.groundAt(x, z) : 0;
  // MOBILE v6.2
  const low = quality !== 'high';
  // /MOBILE v6.2
  const name = low ? 'Tree_Oak_B_LOD1' : 'Tree_Oak_B';
  if (lib?.has(name) || lib?.has('Tree_Oak_B')) {
    const use = lib.has(name) ? name : 'Tree_Oak_B';
    artInst(use, { x, y: ty, z, yaw, s: 1.2 * s }, low ? {} : { lod1: 'Tree_Oak_B_LOD1', lodDist: 60 });
  } else {
    inst(t.w, x, ty, z, s, s, s, yaw); inst(t.l, x, ty, z, s, s, s, yaw);
  }
  colCyl(x, z, 0.25, ty, ty + 7);
  occSph(x, ty + t.can.y * s, z, t.can.rx * s, t.can.ry / t.can.rx, 0.5);
}


// ---------------------------------------------------------------- art packs (visuals only; colliders and occluders stay procedural)
const SHARED_PACK_NAMES = ['lumen-trees', 'lumen-trees-elder', 'lumen-foliage', 'lumen-village', 'lumen-mystic', 'lumen-temple'];
const L1_PACK_NAMES = ['Gate_Pasture', 'Gate_Sluice', 'Cloud_Puff', 'Fence_Meadow', 'Log_Oak', 'Hedge_Row', 'Cloud_Bank'];
const PACK_NAMES = [...SHARED_PACK_NAMES, ...L1_PACK_NAMES];
// L1 packs are fetched after the title is up and decoded after Play, so the menu stays as responsive as v7.1.1
// (the 7 L1 GLBs in the blocking loadArt list made mid-load and 4x/20x Play clicks hang in Playwright).
let l1PacksPromise = null;
function prefetchL1Packs() {
  for (const n of L1_PACK_NAMES) fetch(new URL('assets/packs/' + n + '.glb', location.href)).catch(() => {});
}
function loadL1PacksIfNeeded() {
  if (l1PacksPromise) return l1PacksPromise;
  if (!lib || typeof lib.load !== 'function') return Promise.resolve();
  l1PacksPromise = lib.load(L1_PACK_NAMES).catch(e => { console.warn('L1 art packs unavailable', e); });
  return l1PacksPromise;
}
const STANDALONE = typeof window !== 'undefined' && typeof window.LUMEN_FOTO === 'string' && window.LUMEN_FOTO.startsWith('data:');
let lib = null, vines = null;
const lodGroups = [];
let lodT = 0;
const artBatches = {};
const vineCurves = [];
// Wall footprints from INTEGRATION.md §3 / ASSET_TABLE.md (not mesh AABBs).
// Scale walls to the collider (sx = w/wallW, sz = d/wallD, sy = 1) and let eaves overhang.
const COTTAGE_WALL = {
  Cottage_Small: { w: 4, d: 4 },
  Cottage_Medium: { w: 6, d: 5 },
  Cottage_Long: { w: 6, d: 4 },
  Cottage_Wide: { w: 6, d: 6 },
  Cottage_Large: { w: 8, d: 6 },
};
const COTTAGE_NAMES = Object.keys(COTTAGE_WALL);
const cottageLog = [];

function artInst(name, t, o = {}) {
  const b = artBatches[name] || (artBatches[name] = { list: [], lod1: o.lod1, lodDist: o.lodDist, cast: o.cast });
  if (o.lod1) b.lod1 = o.lod1;
  if (o.lodDist != null) b.lodDist = o.lodDist;
  if (o.cast != null) b.cast = o.cast;
  const item = (t && t.y == null) ? { ...t, y: activeTerrain ? activeTerrain.groundAt(t.x, t.z) : 0 } : t;
  b.list.push(item);
}
function flushArt() {
  if (lib) {
    for (const name of Object.keys(artBatches)) {
      const b = artBatches[name];
      if (!b.list.length || !lib.has(name)) { b.list = []; continue; }
      const g = lib.instanced(name, b.list, { lod1: b.lod1, lodDist: b.lodDist, cast: b.cast ?? true });
      root.add(g);
      if (g.userData.updateLOD) lodGroups.push(g);
      b.list = [];
    }
  } else {
    for (const k of Object.keys(artBatches)) artBatches[k].list = [];
  }
  if (vines && vineCurves.length) {
    root.add(vines.build(vineCurves.splice(0, vineCurves.length), { seed: 11 + (root.id || 0) }));
  } else vineCurves.length = 0;
}
function placeClone(name, x, y, z, o = {}) {
  const g = lib.clone(name);
  const py = y == null ? (activeTerrain ? activeTerrain.groundAt(x, z) : 0) : y;
  g.position.set(x, py, z);
  if (o.yaw) g.rotation.y = o.yaw;
  if (o.sx != null) g.scale.set(o.sx, o.sy ?? o.sx, o.sz ?? o.sx);
  else if (o.s != null) g.scale.setScalar(o.s);
  root.add(g);
  return g;
}
function cottageLocalScale(wallW, wallD, w, d, rot) {
  // Scale is applied in model space, then extra yaw. After π/2, world X comes from local Z.
  if (rot) return { sx: d / wallW, sz: w / wallD, rot };
  return { sx: w / wallW, sz: d / wallD, rot: 0 };
}
function fitCottage(name, w, d, rot) {
  const wall = COTTAGE_WALL[name];
  const sc = cottageLocalScale(wall.w, wall.d, w, d, rot);
  const worldW = rot ? sc.sz * wall.d : sc.sx * wall.w;
  const worldD = rot ? sc.sx * wall.w : sc.sz * wall.d;
  const stretch = Math.max(sc.sx, sc.sz) / Math.min(sc.sx, sc.sz);
  return { name, ...sc, stretch, worldSx: worldW / w, worldSz: worldD / d };
}
function pickCottage(w, d) {
  // INTEGRATION.md §3 advisory: fit wall footprints, sy = 1, π/2 when the proxy is turned.
  const near = (a, b) => Math.abs(a - b) <= 0.35;
  if (near(w, 6) && near(d, 5)) return fitCottage('Cottage_Medium', w, d, 0);
  if (near(w, 8) && near(d, 6)) return fitCottage('Cottage_Large', w, d, 0);
  if (near(w, 6) && near(d, 8)) return fitCottage('Cottage_Large', w, d, Math.PI / 2);
  if (near(w, 6) && near(d, 6)) return fitCottage('Cottage_Wide', w, d, 0);
  if (near(w, 7) && near(d, 6)) return fitCottage('Cottage_Large', w, d, 0);
  if (near(w, 6) && near(d, 7)) return fitCottage('Cottage_Large', w, d, Math.PI / 2);
  if (near(w, 7) && near(d, 5)) return fitCottage('Cottage_Medium', w, d, 0);
  const cands = [];
  for (const name of COTTAGE_NAMES) for (const rot of [0, Math.PI / 2]) cands.push(fitCottage(name, w, d, rot));
  cands.sort((a, b) => a.stretch - b.stretch || Math.abs(a.sx - 1) + Math.abs(a.sz - 1) - (Math.abs(b.sx - 1) + Math.abs(b.sz - 1)));
  return cands.find(c => c.stretch <= 1.2) || cands[0];
}

// V7 ENGINE
let v7fx = null, v7CounterSun = null, v7EvilTint = null, v7EvilTintAcc = 0;
let v7AudioReady = false, v7AudioStateHookedCtx = null, v7LampPosX = 1e9, v7LampPosZ = 1e9, v7EvilOwnNow = false;
const v7BaseFog = new THREE.Color(), v7TravelTmp = new V3(0, 0, 1);
function ensureV7Audio() {
  if (v7AudioReady || !music.ctx) return;
  if (music.ctx.state === 'suspended') {
    if (v7AudioStateHookedCtx !== music.ctx) {
      v7AudioStateHookedCtx = music.ctx;
      const onState = () => {
        if (music.ctx && music.ctx.state === 'running') {
          music.ctx.removeEventListener('statechange', onState);
          ensureV7Audio();
        }
      };
      music.ctx.addEventListener('statechange', onState);
    }
    return;
  }
  const bus = sfx.getBus && sfx.getBus();
  if (!bus) return;
  v7AudioReady = true;
  try {
    initV7Audio(music.ctx, bus);
    setAudioHooks(v7AudioHooks);
    const ins = getV7MusicInsert();
    if (ins && music.setDayInsert) music.setDayInsert(ins);
    if (!STANDALONE) {
      loadV7AudioSamples(new URL('audio/v7/', location.href).href).catch(() => {});
    }
  } catch (e) {
    console.warn('Lumen v7 audio init failed', e);
  }
}
music.onChange(() => { if (music.ctx) ensureV7Audio(); });
let gestureUnlockArmed = false;
function armGestureAudioUnlock() {
  if (gestureUnlockArmed || CAPTURE || NORENDER) return;
  gestureUnlockArmed = true;
  const unlock = () => {
    gestureUnlockArmed = false;
    removeEventListener('pointerdown', unlock, true);
    removeEventListener('keydown', unlock, true);
    removeEventListener('touchstart', unlock, true);
    music.start();
    ensureV7Audio();
  };
  addEventListener('pointerdown', unlock, { capture: true, passive: true });
  addEventListener('keydown', unlock, { capture: true });
  addEventListener('touchstart', unlock, { capture: true, passive: true });
}
// /V7 ENGINE
async function loadArt() {
  const panel = document.querySelector('#start .panel');
  let note = null;
  if (panel) { note = document.createElement('p'); note.id = 'artLoadNote'; note.textContent = 'Loading art…'; note.style.opacity = '0.8'; panel.appendChild(note); }
  // V7 ENGINE
  v7fx = new V7FX(THREE, { quality, base: 'assets/v7/' });
  v7CounterSun = v7fx.counterSun({ dist: 380 });
  scene.add(v7CounterSun.object);
  v7EvilTint = v7fx.evilTint({ cells: 24, cell: 2, threshold: 0.5, lead: 2.75 });
  // /V7 ENGINE
  if (STANDALONE) { note?.remove(); return; }
  let timer = null;
  try {
    const L = new AssetLib(THREE, GLTFLoader, MeshoptDecoder, {
      base: 'assets/packs/',
      tweak: (m, assetName) => { if (m.alphaTest > 0) addWind(m, 0.05, assetName); },
    });
    const L7 = new AssetLib(THREE, GLTFLoader, MeshoptDecoder, {
      base: 'assets/v7/',
      tweak: (m, assetName) => { if (m.alphaTest > 0) addWind(m, 0.05, assetName); },
    });
    const V = new VineKit(THREE, { base: 'assets/vines/' });
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('art pack load timeout')), 15000); });
    await Promise.race([
      Promise.all([
        L.load(SHARED_PACK_NAMES),
        L7.load(['lumen-v7']).catch(e => { console.warn('Lumen v7 pack unavailable', e); return null; }),
        v7fx.load().catch(() => null),
      ]),
      timeout,
    ]);
    for (const [k, v] of L7.nodes) L.nodes.set(k, v);
    lib = L; vines = V;
    // Normal title: don't decode L1 packs on the boot path (Play loads them after the click yields).
    // autoplay / ?fast / ?capture need them before the first synchronous startGame / enterWorld.
    if (params.has('autoplay') || FAST || CAPTURE) {
      await L.load(L1_PACK_NAMES).catch(e => { console.warn('L1 art packs unavailable', e); });
      l1PacksPromise = Promise.resolve();
    }
  } catch (e) {
    console.warn('Lumen art packs unavailable, using procedural visuals', e);
    lib = null; vines = null;
  } finally {
    if (timer) clearTimeout(timer);
    note?.remove();
  }
}
await loadArt();

// ---------------------------------------------------------------- ground
{
  const g = new THREE.PlaneGeometry(320, 380, 80, 95); g.rotateX(-Math.PI / 2); g.translate(0, 0, 32);
  const col = []; const c = new THREE.Color();
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const forest = smooth(-30, -18, z) * (1 - smooth(58, 64, z));
    const ruin = smooth(60, 66, z) * (1 - smooth(120, 126, z));
    const glade = smooth(122, 130, z);
    c.setHSL(0.27 + rand() * 0.03 + forest * 0.12, 0.42 - forest * 0.12 - ruin * 0.15, 0.34 - forest * 0.12 - ruin * 0.04 + glade * 0.05 + rand() * 0.03);
    col.push(c.r, c.g, c.b);
    const ex = Math.max(Math.abs(x) - 62, -95 - z, z - 162, 0);
    if (ex > 0) pos.setY(i, ex * 0.55 + rand() * 1.5);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: tex.ground, normalMap: tex.groundN }));
  ground.receiveShadow = true; root.add(ground);
}
const valePaths = [];
function pathStrip(x1, z1, x2, z2, w) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  const g = new THREE.PlaneGeometry(w, L + w * 0.6);
  g.rotateX(-Math.PI / 2); g.rotateY(Math.atan2(dx, dz));
  g.translate((x1 + x2) / 2, 0.02, (z1 + z2) / 2);
  valePaths.push(g);
}

// ---------------------------------------------------------------- village
const roofGeo = new THREE.ConeGeometry(1, 1, 4); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, 0.5, 0);
function cottage(x, z, w, d, h, yaw, wallM, roofM) {
  const pick = lib && COTTAGE_NAMES.some(n => lib.has(n)) ? pickCottage(w, d) : null;
  const usePack = !!(pick && lib.has(pick.name));
  box(x, 0, z, w, h, d, wallM, yaw, { tex: true, mesh: !usePack });
  const rh = h * 0.75;
  if (!usePack) mesh(roofGeo, roofM, x, h, z, w * 0.78, rh, d * 0.78, yaw);
  occ.push({ type: 'box', x, z, y0: h, y1: h + rh * 0.55, hw: w * 0.42, hd: d * 0.42, c: Math.cos(yaw), s: Math.sin(yaw), t: 0 });
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const L = (lx, lz) => [x + c * lx + s * lz, z - s * lx + c * lz];
  if (usePack) {
    artInst(pick.name, { x, y: 0, z, yaw: yaw + pick.rot, sx: pick.sx, sy: 1, sz: pick.sz });
    cottageLog.push({ x, z, w, d, h, yaw, model: pick.name, rot: pick.rot, sx: +pick.sx.toFixed(3), sy: 1, sz: +pick.sz.toFixed(3), stretch: +pick.stretch.toFixed(3), worldSx: +pick.worldSx.toFixed(3), worldSz: +pick.worldSz.toFixed(3) });
  } else {
    for (const side of [-1, 1]) {
      const [dx, dz] = L(0, side * (d / 2 + 0.03));
      mesh(BOXG, side < 0 ? mat.door : mat.window, dx, side < 0 ? 0.95 : 1.8, dz, side < 0 ? 1.1 : 1.2, side < 0 ? 1.9 : 0.8, 0.08, yaw, false);
      const [wx, wz] = L(w * 0.3, side * (d / 2 + 0.03));
      mesh(BOXG, mat.window, wx, 1.9, wz, 0.9, 0.8, 0.08, yaw, false);
    }
    for (const lx of [-w / 2, w / 2]) for (const lz of [-d / 2, d / 2]) { const [bx, bz] = L(lx, lz); mesh(BOXG, mat.darkwood, bx, h / 2, bz, 0.25, h, 0.25, yaw, false); }
    const [cx, cz] = L(w * 0.25, d * 0.15);
    mesh(BOXG, mat.stone, cx, h + rh * 0.5, cz, 0.6, rh * 0.9, 0.6, yaw);
  }
}
function fence(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  colBox((x1 + x2) / 2, 0, (z1 + z2) / 2, 0.3, 0.8, L, yaw, { occlude: false });
  if (lib?.has('Fence')) {
    const fyaw = Math.atan2(dx, dz) + Math.PI / 2;
    for (let t = 0; t < L - 0.2; t += 2.05) {
      const u = (t + 1.05) / L;
      artInst('Fence', { x: x1 + dx * Math.min(u, 1), y: 0, z: z1 + dz * Math.min(u, 1), yaw: fyaw, s: 1 });
    }
  } else {
    box((x1 + x2) / 2, 0.55, (z1 + z2) / 2, 0.12, 0.12, L, mat.wood, yaw, { collide: false, occlude: false, cast: false });
    box((x1 + x2) / 2, 0.25, (z1 + z2) / 2, 0.12, 0.12, L, mat.wood, yaw, { collide: false, occlude: false, cast: false });
    const n = Math.ceil(L / 2);
    for (let i = 0; i <= n; i++) inst('post', x1 + dx * i / n, 0.4, z1 + dz * i / n, 0.16, 0.8, 0.16, yaw);
  }
}
function stall(x, z, yaw, awn) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const use = !!(lib?.has('Stall'));
  for (const [lx, lz] of [[-1.4, -1], [1.4, -1], [-1.4, 1], [1.4, 1]]) {
    const px = x + c * lx + s * lz, pz = z - s * lx + c * lz;
    if (!use) mesh(CYLG, mat.wood, px, 1.15, pz, 0.08, 2.3, 0.08);
    colCyl(px, pz, 0.1, 0, 2.3);
  }
  box(x, 0, z, 2.6, 0.9, 1.0, mat.wood, yaw, { occlude: false, mesh: !use });
  box(x, 2.3, z, 3.2, 0.06, 2.6, awn, yaw, { thin: true, t: 0.45, mesh: !use });
  if (use) artInst('Stall', { x, y: 0, z, yaw, s: 1.4 });
}
const shrineOrbsGeo = mergeGeos(Array.from({ length: 5 }, (_, i) => {
  const a = i * 1.3, sc = 0.6 + i * 0.12;
  const g = new THREE.SphereGeometry(0.22 * sc, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.translate(Math.cos(a) * 1.2, 0.1, Math.sin(a) * 1.2);
  return g;
}));
const lampWardQueue = [];
let lampPostPatched = false;
function lamp(x, y, z, kind, name) {
  if (y == null) y = activeTerrain ? activeTerrain.groundAt(x, z) : 0;
  const g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
  if (kind === 'post') {
    if (lib?.has('Lamp_Post')) {
      if (!lampPostPatched) {
        lampPostPatched = true;
        const tpl = lib.nodes.get('Lamp_Post');
        const glow = tpl && tpl.getObjectByName('Lamp_Post_Glow');
        if (glow) glow.traverse(o => { if (o.isMesh) o.material = mat.lampGlow; });
        if (lib._partCache) lib._partCache.delete('Lamp_Post');
      }
      artInst('Lamp_Post', { x, y, z, yaw: 0, s: 1 }, { cast: true });
    } else {
      const p = new THREE.Mesh(CYLG, mat.darkwood); p.scale.set(0.12, 2.6, 0.12); p.position.y = 1.3; p.castShadow = true; g.add(p);
      const arm = new THREE.Mesh(BOXG, mat.darkwood); arm.scale.set(0.8, 0.1, 0.1); arm.position.set(0.35, 2.55, 0); g.add(arm);
      const lan = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), mat.lampGlow); lan.position.set(0.7, 2.25, 0); g.add(lan);
    }
    colCyl(x, z, 0.18, y, y + 2.6, { noCam: true, surface: 'wood' });
  } else {
    if (lib?.has('Lamp_Shrine')) {
      const mdl = lib.clone('Lamp_Shrine'); g.add(mdl);
      const crys = mdl.getObjectByName('Lamp_Shrine_Crystal'); if (crys) crys.name = 'spin';
    } else {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 0.5, 8), mat.stone); b.position.y = 0.25; b.castShadow = true; b.receiveShadow = true; g.add(b);
      const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.38), mat.lampGlow); cr.position.y = 1.4; cr.name = 'spin'; g.add(cr);
    }
    g.add(new THREE.Mesh(shrineOrbsGeo, mat.lampGlow));
    colCyl(x, z, 0.85, y, y + 0.5, { noCam: true, surface: 'stone' });
  }
  g.name = kind === 'post' ? 'Lamp_Post' : 'Lamp_Shrine';
  g.userData.noCam = true;
  const L = new THREE.PointLight(0xffb060, 18, 14, 1.6); L.position.set(kind === 'post' ? 0.7 : 0, kind === 'post' ? 2.2 : 1.4, 0); g.add(L);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb060, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.position.copy(L.position); sp.scale.setScalar(3.5); g.add(sp);
  // V7 ENGINE
  if (v7fx) {
    lampWardQueue.push({ x, y, z, r: 4.5 });
  } else {
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.5, 48), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.35, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  }
  // /V7 ENGINE
  lamps.push({ pos: new V3(x, y, z), r: 4.5, group: g, light: L, name });
}

pathStrip(0, -84, 0, -24, 3.2);
pathStrip(0, -44, -22, -36, 2.2); pathStrip(0, -44, 20, -30, 2.2);
pathStrip(0, -64, -14, -66, 1.8); pathStrip(0, -64, 12, -66, 1.8);
{ const sq = new THREE.Mesh(new THREE.CircleGeometry(7.5, 32), mat.path); sq.rotation.x = -Math.PI / 2; sq.position.set(0, 0.025, -44); sq.receiveShadow = true; root.add(sq); }
cottage(-11, -70, 7, 6, 3.4, 0.1, mat.wall, mat.roof);
cottage(11, -71, 6, 6, 3.2, -0.15, mat.wall2, mat.roof2);
cottage(-15, -58, 6, 7, 3.6, 0.3, mat.wall3, mat.roof);
cottage(8, -59, 7, 5, 3.4, 0, mat.wall, mat.roof3);
cottage(-10, -50, 6, 6, 3.8, -0.2, mat.wall2, mat.roof);
cottage(17, -53, 6, 8, 3.6, 0.1, mat.wall, mat.roof2);
cottage(-19, -40, 7, 6, 3.4, 0.2, mat.wall3, mat.roof3);
cottage(15, -37, 8, 6, 4.4, -0.1, mat.wall2, mat.roof);
cottage(-8, -30, 6, 6, 3.4, 0, mat.wall, mat.roof2);
cottage(21, -27, 6, 6, 3.4, 0.4, mat.wall3, mat.roof);
cottage(-24, -27, 6, 5, 3.2, -0.3, mat.wall2, mat.roof3);
cottage(-24, -74, 6, 6, 3.4, 0.5, mat.wall, mat.roof2);
cottage(24, -64, 6, 6, 3.6, -0.4, mat.wall3, mat.roof3);
box(8, 0, -46, 3.2, 12, 3.2, mat.stone, 0, { tex: true, surface: 'stone' });
mesh(roofGeo, mat.roof2, 8, 12, -46, 2.8, 3.5, 2.8);
occ.push({ type: 'box', x: 8, z: -46, y0: 12, y1: 14, hw: 1.4, hd: 1.4, c: 1, s: 0, t: 0 });
mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.9, 14), mat.stone, -3, 0.45, -55); colCyl(-3, -55, 1.3, 0, 0.9);
for (const sx of [-1, 1]) mesh(CYLG, mat.wood, -3 + sx * 1.1, 1.3, -55, 0.08, 1.8, 0.08);
mesh(roofGeo, mat.roof, -3, 2.1, -55, 1.6, 0.9, 1.6);
stall(-5, -38, 0.3, mat.awningA); stall(4.5, -39, -0.4, mat.awningB); stall(-6, -48.5, -0.2, mat.awningB);
box(-21, 0, -22.5, 22, 1.6, 1.4, mat.hedge); box(21, 0, -22.5, 22, 1.6, 1.4, mat.hedge);
fence(-30, -84, -30, -32); fence(30, -84, 30, -32);
fence(-15, -64, -6, -64); fence(5, -65, 15, -65);
fence(-23, -46, -14, -46); fence(12, -44, 22, -44);
  { const bg = []; for (const [x, z] of [[-6, -57], [12, -48], [5, -32], [-14, -35], [19, -60]]) { const g = new THREE.CylinderGeometry(0.5, 0.5, 1.0, 12); g.translate(x, 0.5, z); bg.push(g); colCyl(x, z, 0.5, 0, 1.0); }
    const bm = new THREE.Mesh(mergeGeos(bg), mat.wood); bm.castShadow = bm.receiveShadow = true; root.add(bm); }
for (const [x, z] of [[-26, -52], [26, -45]]) { mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.6, 14), M(0xd9b54a), x, 0.8, z); colCyl(x, z, 1.3, 0, 1.6); occ.push({ type: 'box', x, z, y0: 0, y1: 1.6, hw: 1.2, hd: 1.2, c: 1, s: 0, t: 0 }); }
// village trees (a few, for flavor)
for (const [x, z] of [[-27, -63], [26, -76], [-26, -34], [27, -36]]) oakTree(x, z, 0.9);
for (const [x, z] of [[-6, -76], [15, -45], [-16, -45]]) birch(x, z);

// ---------------------------------------------------------------- forest
const groundPath = [[-3, -24], [-14, -12], [-24, 2], [-14, 14], [-26, 28], [-18, 42], [-6, 52], [0, 63]];
const giants = [[10, -12], [20, 3], [10, 17], [22, 31], [10, 45]];
const PLAT = 7.4;
function segDist(px, pz, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az; const t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(px - ax - dx * t, pz - az - dz * t));
  }
  return best;
}
for (let i = 0; i < groundPath.length - 1; i++) pathStrip(...groundPath[i], ...groundPath[i + 1], 1.6);
if (valePaths.length) { const pm = new THREE.Mesh(mergeGeos(valePaths), mat.path); pm.receiveShadow = true; root.add(pm); valePaths.length = 0; }

function giant(x, z, idx, opt = {}) {
  const wood = [], leaves = [], tips = [];
  // massive gnarled trunk (kept near the collider radius at the bottom so climbing lines up)
  const pts = []; for (let k = 0; k <= 6; k++) pts.push(new V3(k > 1 ? rr(-0.35, 0.35) : 0, -0.3 + k * 2.9, k > 1 ? rr(-0.35, 0.35) : 0));
  wood.push(taperTube(pts, 1.45, 0.55, 12, 14, 0x6a5444, true));
  roots(wood, 7, 0.55, 3.2, 0x6a5444);
  const o = { gnarl: 0.25, up: 0.05, taper: 0.55, radial: 7, kids0: 0, kids: 2, depth: 1, lenK: 0.6, spreadUp: 0.5, bark: 0x6a5444, mossy: true };
  for (let b = 0; b < 6; b++) {
    const a = idx + b * 1.05, y = 10.5 + b * 0.8;
    grow(wood, tips, new V3(Math.cos(a) * 0.4, y, Math.sin(a) * 0.4), new V3(Math.cos(a), 0.55, Math.sin(a)).normalize(), 6.5, 0.45, 1, o);
  }
  fillCanopy(leaves, new V3(0, 15.5, 0), 7, 4.2, 170, 2.8, lTints.concat(dTints), tips);
  const wm = new THREE.Mesh(mergeGeos(wood), mat.bark); wm.position.set(x, 0, z); wm.castShadow = wm.receiveShadow = true; root.add(wm);
  const lm = new THREE.Mesh(mergeGeos(leaves), leafL.m); lm.customDepthMaterial = leafL.d; lm.position.set(x, 0, z); lm.castShadow = lm.receiveShadow = true; root.add(lm);
  colCyl(x, z, 1.2, 0, 17, { climb: true, climbTop: PLAT + 0.15 });
  occ.push({ type: 'box', x, z, y0: 0, y1: 17, hw: 1.0, hd: 1.0, c: 1, s: 0, t: 0 });
  occSph(x, 15.5, z, 7, 0.6, 0.55);
  if (!opt.noVines) {
    if (vines) vineCurves.push(vines.spiral(new V3(x, 0, z), 1.75, PLAT + 1, 2.6));
    else {
      const vp = []; for (let i = 0; i <= 70; i++) { const a = i * 0.42, y = 0.2 + i * (PLAT + 0.4) / 70; const rad = 1.62 - y * 0.035; vp.push(new V3(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad)); }
      root.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(vp), 180, 0.07, 5), mat.vine));
    }
  }
  box(x, PLAT - 0.4, z, 5.6, 0.4, 5.6, mat.wood, 0, { thin: true, surface: 'wood' });
  for (const [dx, dz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) inst('post', x + dx, PLAT + 0.45, z + dz, 0.14, 0.9, 0.14);
  shrooms(x, z, 6, 1.35);
}
function bridge(ax, az, bx, bz, gap) {
  if (gap) {
    const g0 = 0.5 - gap / 2, g1 = 0.5 + gap / 2;
    bridge(ax, az, ax + (bx - ax) * g0, az + (bz - az) * g0);
    bridge(ax + (bx - ax) * g1, az + (bz - az) * g1, bx, bz);
    return;
  }
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
  const use = !!(lib?.has('Bridge_Plank'));
  box((ax + bx) / 2, PLAT - 0.25, (az + bz) / 2, 1.7, 0.25, L, mat.wood, yaw, { thin: true, occlude: false, cast: false, mesh: !use, surface: 'wood' });
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const inPlat = (px, pz) => {
    for (const b of boxes) {
      if (Math.abs(b.y1 - PLAT) > 0.05 || b.hw < 2 || b.hd < 2) continue;
      const rx = px - b.x, rz = pz - b.z, lx = b.c * rx - b.s * rz, lz = b.s * rx + b.c * rz;
      if (Math.abs(lx) <= b.hw + 0.06 && Math.abs(lz) <= b.hd + 0.06) return true;
    }
    return false;
  };
  const railSpan = (ox, oz) => {
    let u0 = 0, u1 = 1;
    const step = 0.04 / Math.max(L, 0.1);
    while (u0 < u1 && inPlat(ax + ox + dx * u0, az + oz + dz * u0)) u0 += step;
    while (u1 > u0 && inPlat(ax + ox + dx * u1, az + oz + dz * u1)) u1 -= step;
    return [Math.min(u0, 1), Math.max(u1, 0)];
  };
  if (use) {
    for (let t = 0; t <= L + 0.01; t += 0.34) {
      const u = Math.min(1, t / L), px = ax + dx * u, pz = az + dz * u;
      artInst('Bridge_Plank', { x: px, y: PLAT - 0.12 + rr(-0.02, 0.02), z: pz, yaw: yaw + rr(-0.04, 0.04), s: 1 });
    }
    for (const side of [-1, 1]) {
      // Mount posts & ropes on the outer plank rim (0.93 > hw 0.85) and trim where they meet tree platforms
      const ox = c * side * 0.93, oz = -s * side * 0.93;
      const [u0, u1] = railSpan(ox, oz);
      if (u1 - u0 < 0.02) continue;
      const rax = ax + ox + dx * u0, raz = az + oz + dz * u0;
      const rbx = ax + ox + dx * u1, rbz = az + oz + dz * u1;
      const rL = L * (u1 - u0), n = Math.max(1, Math.ceil(rL / 2.5));
      for (let i = 0; i <= n; i++) {
        if (lib.has('Bridge_Post')) artInst('Bridge_Post', { x: rax + (rbx - rax) * i / n, y: PLAT, z: raz + (rbz - raz) * i / n, yaw, sy: 1, sx: 1, sz: 1 });
      }
      const a = new V3(rax, PLAT + 0.85, raz), b = new V3(rbx, PLAT + 0.85, rbz);
      if (lib.has('Bridge_Rope')) {
        // Bridge_Rope local geometry spans z in [-1, 0], so anchor each segment at p1 along ry to connect p0 -> p1 with zero end gap
        const segs = 4;
        for (let i = 0; i < segs; i++) {
          const t0 = i / segs, t1 = (i + 1) / segs, sag = (t) => Math.sin(t * Math.PI) * 0.18;
          const p0 = a.clone().lerp(b, t0); p0.y -= sag(t0);
          const p1 = a.clone().lerp(b, t1); p1.y -= sag(t1);
          const hlen = Math.hypot(p1.x - p0.x, p1.z - p0.z), my = (p0.y + p1.y) * 0.5;
          const ry = Math.atan2(p1.x - p0.x, p1.z - p0.z);
          artInst('Bridge_Rope', { x: p1.x, y: my, z: p1.z, yaw: ry, sx: 1, sy: 1, sz: hlen + 0.04 });
        }
      }
      if (vines) vineCurves.push(vines.drape(a, b, 1.15));
    }
  } else {
    for (const side of [-1, 1]) {
      const ox = c * side * 0.93, oz = -s * side * 0.93;
      const [u0, u1] = railSpan(ox, oz);
      if (u1 - u0 < 0.02) continue;
      const um = (u0 + u1) * 0.5, rL = L * (u1 - u0);
      mesh(BOXG, M(0xc8b088), ax + dx * um + ox, PLAT + 0.85, az + dz * um + oz, 0.05, 0.05, rL, yaw, false);
      const n = Math.max(1, Math.ceil(rL / 2.5));
      for (let i = 1; i < n; i++) { const u = u0 + (u1 - u0) * i / n; inst('post', ax + dx * u + ox, PLAT + 0.42, az + dz * u + oz, 0.08, 0.85, 0.08, yaw); }
    }
  }
}
function ramp(ax, ay, az, bx, by, bz, w, surface = 'wood') {
  const dx = bx - ax, dz = bz - az, L2 = Math.hypot(dx, dz), dy = by - ay, L3 = Math.hypot(L2, dy);
  const m = new THREE.Mesh(boxGeo(w, 0.3, L3), mat.wood);
  m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(dx, dz); m.rotation.x = -Math.atan2(dy, L2);
  m.position.set((ax + bx) / 2, (ay + by) / 2 - 0.15 * L3 / L2, (az + bz) / 2); m.receiveShadow = true; m.castShadow = true; root.add(m);
  ramps.push({ ax, ay, az, len: L2, ux: dx / L2, uz: dz / L2, hw: w / 2, dy, surface });
  const n = Math.floor(L2 / 3);
  for (let i = 1; i < n; i++) { const t = i / n; inst('post', ax + dx * t, (ay + dy * t) / 2, az + dz * t, 0.25, ay + dy * t, 0.25); }
}
giants.forEach(([x, z], i) => giant(x, z, i));
for (let i = 0; i < giants.length - 1; i++) {
  if (i === 2) continue; // the old bridge between the 3rd and 4th giant has fallen: go down and climb again
  const [ax, az] = giants[i], [bx, bz] = giants[i + 1];
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  bridge(ax + ux * 2.4, az + uz * 2.4, bx - ux * 2.4, bz - uz * 2.4, i === 1 ? 0.17 : 0);
}
// fallen bridge pieces on the forest floor (rests flat on y=0; collider added after grass/flora loop to preserve RNG stream)
{ const m = mesh(BOXG, mat.wood, 15.5, 0.12, 23.5, 1.7, 0.25, 7, 0.75); m.rotation.z = 0.02; }
ramp(6, 0, -31, 9.5, PLAT, -14.9, 2.2);
ramp(9.5, PLAT, 47.7, 4, 0, 61, 2.2);

for (let gx = -50; gx <= 50; gx += 6.2) for (let gz = -16; gz <= 56; gz += 6.2) {
  const x = gx + rr(-2, 2), z = gz + rr(-2, 2);
  if (segDist(x, z, groundPath) < 9) continue;
  if (segDist(x, z, giants) < 8.5) continue;
  if (z < -10 && Math.abs(x - 7) < 6) continue;
  if (z > 50 && Math.abs(x - 5) < 7) continue;
  if (Math.hypot(x - 16, z - 24) < 6) continue; // clearing under the fallen bridge
  if (rand() < 0.08) continue;
  oakTree(x, z, rr(0.9, 1.25));
}
for (const [x, z] of [[-19, -5], [-20, 21], [-22, 35]]) oakTree(x, z, 1.0);
for (let i = 0; i < groundPath.length - 1; i++) {
  const [ax, az] = groundPath[i], [bx, bz] = groundPath[i + 1];
  for (let t = 0.15; t < 1; t += 0.33) {
    const side = rand() < 0.5 ? -1 : 1; const L = Math.hypot(bx - ax, bz - az);
    const nx = -(bz - az) / L, nz = (bx - ax) / L, off = side * rr(2, 4.5);
    birch(ax + (bx - ax) * t + nx * off, az + (bz - az) * t + nz * off);
  }
}
for (const [x, z] of [[-6, 8], [-2, 10], [2, 13], [-4, 24], [0, 26], [4, 28], [12, 25], [19, 21]]) birch(x, z);

// ---------------------------------------------------------------- the sunken ruins: a maze of light
const MAZE = { x0: -28, z0: 64, cell: 8, W: 7, H: 7 };
{
  let ms = 4242; const mr = () => { ms = (ms * 16807) % 2147483647; return (ms - 1) / 2147483646; };
  const { x0, z0, cell, W, H } = MAZE;
  const hW = [], vW = []; // hW[i][j]: wall on the south edge of cell (i,j) (j==H is north boundary); vW[i][j]: west edge (i==W is east boundary)
  for (let i = 0; i <= W; i++) { hW[i] = []; vW[i] = []; for (let j = 0; j <= H; j++) { hW[i][j] = true; vW[i][j] = true; } }
  const seen = new Set(), stack = [[3, 0]]; seen.add('3,0');
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [i + a, j + b, a, b]).filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && !seen.has(a + ',' + b));
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, da, db] = nb[Math.floor(mr() * nb.length)];
    if (da === 1) vW[a][b] = false; if (da === -1) vW[i][j] = false; if (db === 1) hW[a][b] = false; if (db === -1) hW[i][j] = false;
    seen.add(a + ',' + b); stack.push([a, b]);
  }
  for (let k = 0; k < 16; k++) { // extra openings make loops (more than one way through)
    const i = 1 + Math.floor(mr() * (W - 1)), j = Math.floor(mr() * H);
    if (mr() < 0.5) vW[i][j] = false; else if (j > 0) hW[Math.floor(mr() * W)][j] = false;
  }
  hW[3][0] = false; hW[3][H] = false; // entrance + exit
  hW[3][3] = hW[3][4] = vW[3][3] = vW[4][3] = false; // open plaza at the heart
  { // solution path (used by tests)
    const prev = {}, q = [[3, 0]]; prev['3,0'] = null;
    while (q.length) { const [i, j] = q.shift(); if (i === 3 && j === H - 1) break;
      for (const [a, b, open] of [[i + 1, j, i + 1 < W && !vW[i + 1][j]], [i - 1, j, i > 0 && !vW[i][j]], [i, j + 1, j + 1 < H && !hW[i][j + 1]], [i, j - 1, j > 0 && !hW[i][j]]])
        if (open && !((a + ',' + b) in prev)) { prev[a + ',' + b] = [i, j]; q.push([a, b]); } }
    const path = []; let c = [3, H - 1]; while (c) { path.unshift([x0 + c[0] * cell + cell / 2, z0 + c[1] * cell + cell / 2]); c = prev[c[0] + ',' + c[1]]; }
    MAZE.path = path;
  }
  const geos = [], ivy = [], perg = [];
  const wall = (cx, cz, w, d, h) => {
    const g = boxGeo(w, h, d); g.translate(cx, h / 2, cz); geos.push(g);
    colBox(cx, 0, cz, w, h, d, 0, {});
    if (mr() < 0.7) for (let q = 0; q < 2; q++) leafCluster(ivy, new V3(cx + (w > d ? rr(-w / 2.5, w / 2.5) : (mr() < 0.5 ? -1 : 1) * d * 0.0 + (mr() < 0.5 ? -0.55 : 0.55)), rr(1, h - 0.3), cz + (w > d ? (mr() < 0.5 ? -0.55 : 0.55) : rr(-d / 2.5, d / 2.5))), 1.5, dTints[q % 3], new V3(cx, 0, cz));
  };
  const hgt = () => mr() < 0.14 ? 1.9 : 3.8 + mr() * 1.4;
  for (let i = 0; i < W; i++) for (let j = 0; j <= H; j++) if (hW[i][j]) wall(x0 + i * cell + cell / 2, z0 + j * cell, cell - 1.0, 0.9, hgt());
  for (let i = 0; i <= W; i++) for (let j = 0; j < H; j++) if (vW[i][j]) wall(x0 + i * cell, z0 + j * cell + cell / 2, 0.9, cell - 1.0, hgt());
  for (let i = 0; i <= W; i++) for (let j = 0; j <= H; j++) { const h = 4.8 + mr() * 1.2; const g = boxGeo(1.3, h, 1.3); g.translate(x0 + i * cell, h / 2, z0 + j * cell); geos.push(g); colBox(x0 + i * cell, 0, z0 + j * cell, 1.3, h, 1.3); }
  const wm = new THREE.Mesh(mergeGeos(geos), mat.stone); wm.castShadow = wm.receiveShadow = true; root.add(wm);
  const im = new THREE.Mesh(mergeGeos(ivy), leafD.m); im.customDepthMaterial = leafD.d; im.castShadow = true; root.add(im);
  // vine pergolas: dappled roofs over a few corridors
  const pcells = [[1, 1], [5, 2], [2, 5], [6, 5], [0, 3], [4, 6], [1, 6], [5, 0]];
  for (const [i, j] of pcells) {
    const cx = x0 + i * cell + cell / 2, cz = z0 + j * cell + cell / 2;
    colBox(cx, 3.3, cz, cell - 1, 0.15, cell - 1, 0, { thin: true, t: 0.5 });
    for (let b = -3; b <= 3; b += 1.5) { const g = boxGeo(0.18, 0.18, cell - 0.6, 1); g.translate(cx + b, 3.4, cz); perg.push(g); }
    for (let q = 0; q < 14; q++) leafCluster(ivy, new V3(cx + rr(-3.4, 3.4), 3.6, cz + rr(-3.4, 3.4)), 2.0, lTints[q % 3], new V3(cx, 0, cz));
  }
  const pm = new THREE.Mesh(mergeGeos(perg), mat.darkwood); pm.castShadow = true; root.add(pm);
  const lm = new THREE.Mesh(mergeGeos(ivy.splice(0)), leafL.m); lm.customDepthMaterial = leafL.d; lm.castShadow = true; root.add(lm);
  root.remove(im); // ivy + pergola leaves merged above
  // rubble
  for (let k = 0; k < 40; k++) { const s = rr(0.3, 0.8); inst('rock', x0 + mr() * W * cell, s * 0.3, z0 + mr() * H * cell, s, s * 0.6, s, mr() * 6); }
  for (let k = 0; k < 12; k++) { const x = x0 + mr() * W * cell, z = z0 + mr() * H * cell; shrooms(x, z, 3); }
}
// woods flanking the ruins (walking around them means a long trip through deep shade)
for (let gz = 60; gz <= 124; gz += 6.5) for (const side of [-1, 1]) for (let gx = 34; gx <= 50; gx += 6.5) oakTree(side * (gx + rr(-1.5, 1.5)), gz + rr(-2, 2), rr(0.95, 1.25));

// ---------------------------------------------------------------- glade + beacon
const GOAL = new V3(0, 0, 140);
{
  const fc = [0xffe66b, 0xffffff, 0xffb3d9, 0xb3e0ff];
  for (let i = 0; i < 320; i++) { const a = rand() * 6.28, d = 3 + Math.sqrt(rand()) * 24; inst('flower', GOAL.x + Math.cos(a) * d, 0.15, GOAL.z + Math.sin(a) * d * 0.7, 0.12, 0.3, 0.12, rand() * 6, fc[i % 4]); }
  mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.8, 12), mat.stone, GOAL.x, 0.4, GOAL.z); colCyl(GOAL.x, GOAL.z, 2.5, 0, 0.8);
  { const pg = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, px = GOAL.x + Math.cos(a) * 6, pz = GOAL.z + Math.sin(a) * 6;
      const g = boxGeo(0.9, 3.6, 0.9); g.rotateY(-a); g.translate(px, 1.8, pz); pg.push(g); colCyl(px, pz, 0.6, 0, 3.6); }
    const pm = new THREE.Mesh(mergeGeos(pg), mat.stone); pm.castShadow = pm.receiveShadow = true; root.add(pm); }
  for (const [x, z] of [[-16, 132], [15, 134], [-12, 150], [14, 148]]) birch(x, z);
}
const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.1), new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xffd040, emissiveIntensity: 3 }));
beaconCrystal.position.set(GOAL.x, 3, GOAL.z); root.add(beaconCrystal);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 140, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
beam.position.set(GOAL.x, 70, GOAL.z); root.add(beam);
const beaconLight = new THREE.PointLight(0xffe080, 30, 24, 1.5); beaconLight.position.set(GOAL.x, 3.5, GOAL.z); root.add(beaconLight);

lamp(2.2, 0, -80, 'post', 'Village Gate');
lamp(-3, 0, -43, 'post', 'Market Square');
lamp(-5, 0, -19, 'shrine', 'Forest Edge Shrine');
lamp(11.8, PLAT, 18.8, 'post', 'Canopy Lantern'); lamps[lamps.length - 1].respawn = [-0.2, -2.6];   // review #3: rekindle on the platform, clear of the trunk
lamp(-27, 0, 26, 'shrine', 'Hollow Shrine');
lamp(-6, 0, 58, 'shrine', 'Ruin Gate Shrine');
lamp(0, 0, 92, 'shrine', 'Heart of the Ruins');

// perimeter wood (cheap, no shadows)
for (let z = -95; z <= 165; z += 7) for (const side of [-1, 1]) oakTree(side * rr(54, 60), z + rr(-2, 2), rr(1.1, 1.5), false, true);
for (let x = -50; x <= 50; x += 8) { oakTree(x + rr(-2, 2), 168, 1.4, false, true); oakTree(x + rr(-2, 2), -98, 1.4, false, true); }
for (let i = 0; i < 40; i++) {
  const x = rr(-48, 48), z = rr(-14, 56);
  if (segDist(x, z, groundPath) < 2) continue;
  const s = rr(0.4, 1.1), yaw = rand() * 6;
  if (giants.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 2.6)) continue;
  inst('rock', x, s * 0.3, z, s, s * 0.7, s, yaw);
  colCyl(x, z, s * 0.85, 0, Math.max(0.45, s));
}
// v6.3: tight dodecahedron rock + colCyl at (21.5, 28) matching the Vale forest cluster
inst('rock', 21.5, 0.26, 28, 0.85, 0.58, 0.85, 1.2);
colCyl(21.5, 28, 0.78, 0, 0.85);
for (let i = 0; i < 2800; i++) {
  const x = rr(-52, 52), z = rr(-88, 155);
  if (findGround(x, z, 10) > 0.05) continue;
  if (Math.abs(x) < 2 && z < -24) continue;
  inst('grass', x, 0, z, rr(0.7, 1.4), rr(0.6, 1.3), rr(0.7, 1.4), rand() * 6);
}
if (lib) {
  // MOBILE v6.2
  const nFoliage = quality !== 'high' ? 40 : 90;
  // /MOBILE v6.2
  const flora = ['Fern', 'Plant_Broad', 'Bush', 'Bush_Flowers', 'Grass_Tall'].filter(n => lib.has(n));
  const rocks = ['Rock_A', 'Rock_B', 'Rock_C'].filter(n => lib.has(n));
  // v6.4: keep rock colliders identical across all quality presets (run before quality-dependent foliage)
  const rockSpec = { Rock_A: [1.45, 2.1], Rock_B: [1.3, 1.85], Rock_C: [1.55, 2.2] };
  for (let i = 0; i < 18 && rocks.length; i++) {
    const x = rr(-48, 48), z = rr(-14, 56);
    if (segDist(x, z, groundPath) < 2.5) continue;
    const nm = rocks[Math.floor(rand() * rocks.length)], yaw = rand() * 6, s = rr(0.35, 0.7);
    if (giants.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 3.0)) continue;
    if (Math.hypot(x - 21.5, z - 28) < 2.5) continue;
    artInst(nm, { x, y: 0, z, yaw, s }, { cast: true });
    const [rkR, rkH] = rockSpec[nm];
    colCyl(x, z, s * rkR, 0, s * rkH);
  }
  for (let i = 0; i < 90 && flora.length; i++) {
    const x = rr(-40, 40), z = rr(-80, 55);
    if (Math.abs(x) < 3 && z < -24) continue;
    if (findGround(x, z, 10) > 0.2) continue;
    const nm = flora[Math.floor(rand() * flora.length)], yaw = rand() * 6.28, s = rr(0.8, 1.2);
    if (i < nFoliage) artInst(nm, { x, y: 0, z, yaw, s }, { cast: false });
  }
  if (lib.has('Stepping_Stones')) {
    for (const [x1, z1, x2, z2] of [[0, -84, 0, -24], [0, -44, -22, -36], [0, -44, 20, -30]]) {
      for (let u = 0.2; u < 1; u += 0.28) {
        const sx = x1 + (x2 - x1) * u + rr(-0.4, 0.4), sz = z1 + (z2 - z1) * u + rr(-0.4, 0.4);
        artInst('Stepping_Stones', { x: sx, y: 0.02, z: sz, yaw: rand() * 6, s: 0.55 }, { cast: false });
        colCyl(sx, sz, 0.78, 0, 0, { surface: 'stone' });
      }
    }
  }
  // ruin decorations (visual only — ground-level surface tags only, no blocking colliders; keep RNG stream identical across qualities)
  const ruin = ['Column', 'Column_Broken', 'Arch', 'Rubble', 'Wall_Block'].filter(n => lib.has(n));
  const nRuin = quality !== 'high' ? 6 : 14;
  for (let i = 0; i < 14 && ruin.length; i++) {
    const x = rr(-26, 26), z = rr(64, 124);
    if (Math.abs(x) < 3) continue;
    const nm = ruin[Math.floor(rand() * ruin.length)], yaw = rand() * 6.28, s = rr(0.85, 1.15);
    if (i < nRuin) {
      artInst(nm, { x, y: 0, z, yaw, s }, { cast: true });
      // No footstep-sand sample in sfx.js; tag sandstone ruin props as 'stone'
      if (nm === 'Column' || nm === 'Column_Broken') colCyl(x, z, 0.72 * s, 0, 0, { surface: 'stone' });
      else if (nm === 'Rubble') colCyl(x, z, 1.65 * s, 0, 0, { surface: 'stone' });
      else if (nm === 'Arch') colBox(x, 0, z, 4.1 * s, 0, 0.85 * s, yaw, { thin: true, occlude: false, surface: 'stone' });
      else if (nm === 'Wall_Block') colBox(x, 0, z, 4.1 * s, 0, 1.35 * s, yaw, { thin: true, occlude: false, surface: 'stone' });
    }
  }
  if (vines && mat.stone) vines.mossify(mat.stone, 0.3);
}
// thin wood collider for the fallen-bridge plank on the forest floor (placed here so grass/rock RNG stays unchanged)
colBox(15.5, 0, 23.5, 1.7, 0.245, 7, 0.75, { thin: true, occlude: false, surface: 'wood' });
flushBatches();

// ---------------------------------------------------------------- light exposure (raycasts toward the sun)
function rayBox(o, ox, oy, oz, dx, dy, dz) {
  const px = ox - o.x, pz = oz - o.z;
  const lx = o.c * px - o.s * pz, lz = o.s * px + o.c * pz;
  const ldx = o.c * dx - o.s * dz, ldz = o.s * dx + o.c * dz;
  let t0 = 0, t1 = 400;
  if (Math.abs(ldx) < 1e-8) { if (lx < -o.hw || lx > o.hw) return -1; } else { let a = (-o.hw - lx) / ldx, b = (o.hw - lx) / ldx; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1; }
  if (Math.abs(dy) < 1e-8) { if (oy < o.y0 || oy > o.y1) return -1; } else { let a = (o.y0 - oy) / dy, b = (o.y1 - oy) / dy; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1; }
  if (Math.abs(ldz) < 1e-8) { if (lz < -o.hd || lz > o.hd) return -1; } else { let a = (-o.hd - lz) / ldz, b = (o.hd - lz) / ldz; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return -1; }
  return t0;
}
function raySph(o, ox, oy, oz, dx, dy, dz) {
  const px = ox - o.x, py = (oy - o.y) / o.sy, pz = oz - o.z, ddy = dy / o.sy;
  const a = dx * dx + ddy * ddy + dz * dz, b = px * dx + py * ddy + pz * dz, c = px * px + py * py + pz * pz - o.r * o.r;
  const disc = b * b - a * c; if (disc < 0) return false;
  return (-b + Math.sqrt(disc)) / a > 0;
}
const sunDir = new V3(0, 1, 0);
function transmit(ox, oy, oz) {
  let T = 1; const dx = sunDir.x, dy = sunDir.y, dz = sunDir.z;
  if (activeTerrain && activeTerrain.occlude && activeTerrain.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
  for (let i = 0; i < occ.length; i++) {
    const o = occ[i];
    const hit = o.type === 'box' ? rayBox(o, ox, oy, oz, dx, dy, dz) >= 0 : raySph(o, ox, oy, oz, dx, dy, dz);
    if (hit) { T *= o.t; if (T < 0.01) return 0; }
  }
  return T;
}
const SAMPLES = [[0, 0.55, 0], [0.3, 0.35, 0], [-0.3, 0.35, 0], [0, 0.35, 0.3], [0, 0.35, -0.3], [0, 0.9, 0]];
const SAMPLES_FAST = [[0, 0.55, 0], [0, 0.9, 0]];   // v6.3: center + head on mobile/low
const sunUp = () => smooth(0.04, 0.14, sunDir.y);
function sunExposure(p) {
  const up = sunUp(); if (up <= 0) return 0;
  // V7 ENGINE
  const smp = SAMPLES;
  // /V7 ENGINE
  let s = 0; for (let i = 0; i < smp.length; i++) { const [a, b, c] = smp[i]; s += transmit(p.x + a, p.y + b, p.z + c); }
  return (s / smp.length) * up;
}
function nearLamp(p) { for (const l of lamps) if (p.distanceTo(l.pos) < l.r) return l; return null; }

// Broadphase helpers used ONLY by god-ray shafts and shade-creep telegraphs (not the light/exposure core)
const _creepOcc = [];
function collectRayOcc(cx, cy, cz, dx, dy, dz, pad, out) {
  out.length = 0;
  for (let i = 0; i < occ.length; i++) {
    const o = occ[i];
    let ocy, br;
    if (o.type === 'box') {
      if (o._y0 !== o.y0 || o._y1 !== o.y1) {
        o._y0 = o.y0; o._y1 = o.y1; o._cy = (o.y0 + o.y1) * 0.5;
        const hy = (o.y1 - o.y0) * 0.5;
        o._br = Math.sqrt(o.hw * o.hw + hy * hy + o.hd * o.hd);
      }
      ocy = o._cy; br = o._br;
    } else {
      ocy = o.y;
      br = o._br || (o._br = o.r * Math.max(1, Math.abs(o.sy)));
    }
    const rm = br + pad;
    const rx = o.x - cx, ry = ocy - cy, rz = o.z - cz;
    const proj = rx * dx + ry * dy + rz * dz;
    if (proj < -rm) continue;
    const ex = rx - proj * dx, ey = ry - proj * dy, ez = rz - proj * dz;
    if (ex * ex + ey * ey + ez * ez <= rm * rm) out.push(o);
  }
  return out;
}
function transmitList(ox, oy, oz, list) {
  let T = 1; const dx = sunDir.x, dy = sunDir.y, dz = sunDir.z;
  if (activeTerrain && activeTerrain.occlude && activeTerrain.raycastSun(ox, oy, oz, dx, dy, dz)) return 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const hit = o.type === 'box' ? rayBox(o, ox, oy, oz, dx, dy, dz) >= 0 : raySph(o, ox, oy, oz, dx, dy, dz);
    if (hit) { T *= o.t; if (T < 0.01) return 0; }
  }
  return T;
}

// ---------------------------------------------------------------- god rays: light shafts where sun really reaches the ground under canopy
const shaftGeo = new THREE.CylinderGeometry(1.5, 0.6, 1, 14, 1, true); shaftGeo.translate(0, 0.5, 0);
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(1.0, 0.82, 0.5) } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; uniform float uTime, uOpacity; uniform vec3 uColor;
  void main(){
    vec3 v = normalize(cameraPosition - vW);
    float edge = pow(abs(dot(normalize(vN), v)), 2.0);
    float along = vUv.y;
    float fade = smoothstep(0.0, 0.04, along) * (1.0 - smoothstep(0.25, 1.0, along));
    float stripes = 0.55 + 0.45 * sin(vUv.x * 31.4 + uTime * 0.5 + along * 6.0) * sin(vUv.x * 12.6 - uTime * 0.3);
    float nearFade = smoothstep(1.5, 6.0, distance(cameraPosition, vW));
    float a = edge * fade * stripes * uOpacity * nearFade;
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const shafts = []; const shaftCands = [];
for (let x = -46; x <= 46; x += 4.5) for (let z = -18; z <= 122; z += 4.5) {
  const px = x + rr(-1.5, 1.5), pz = z + rr(-1.5, 1.5);
  if (occ.some(o => o.type === 'sph' && o.y > 4 && Math.hypot(o.x - px, o.z - pz) < o.r + 3)) shaftCands.push(new V3(px, 0, pz));
}
for (let i = 0; i < 40; i++) {
  const m = new THREE.Mesh(shaftGeo, shaftMat.clone()); m.visible = false; m.frustumCulled = false; m.renderOrder = 2;
  root.add(m); shafts.push({ m, cand: null, a: 0, target: 0 });
}
let shaftTimer = 0, shaftNear = [], shaftIdx = 0, shaftLit = [];
const _shaftQ = new THREE.Quaternion(), _upV = new V3(0, 1, 0), _shaftOcc = [];
function updateShafts(dt, dayAmt) {
  const isHigh = quality === 'high';
  const maxN = isHigh ? 40 : quality === 'mobile' ? 8 : 0;
  if (maxN === 0) { for (const s of shafts) { s.m.visible = false; s.cand = null; s.a = 0; s.target = 0; } return; }
  shaftTimer -= dt;
  if (shaftTimer <= 0 && shaftIdx >= shaftNear.length) {
    shaftTimer = isHigh ? 0.35 : 0.9;
    shaftNear = shaftCands.filter(c => Math.abs(c.x - P.pos.x) < 38 && Math.abs(c.z - P.pos.z) < 38)
      .sort((a, b) => a.distanceToSquared(P.pos) - b.distanceToSquared(P.pos)).slice(0, isHigh ? 70 : 20);
    shaftIdx = 0; shaftLit.length = 0;
  }
  if (shaftIdx < shaftNear.length) {
    if (sunUp() > 0) {
      const budget = isHigh ? 12 : 8;
      const end = Math.min(shaftNear.length, shaftIdx + budget);
      for (; shaftIdx < end && shaftLit.length < maxN; shaftIdx++) {
        const c = shaftNear[shaftIdx];
        collectRayOcc(c.x, 0.3, c.z, sunDir.x, sunDir.y, sunDir.z, 0.2, _shaftOcc);
        if (_shaftOcc.length === 0 || transmitList(c.x, 0.3, c.z, _shaftOcc) > 0.4) shaftLit.push(c);
      }
      if (shaftLit.length >= maxN) shaftIdx = shaftNear.length;
    } else shaftIdx = shaftNear.length;
    if (shaftIdx >= shaftNear.length) {
      const keep = new Set(shaftLit);
      for (const s of shafts) if (s.cand && !keep.has(s.cand)) s.target = 0;
      for (const c of keep) {
        let ex = null;
        for (let i = 0; i < shafts.length; i++) if (shafts[i].cand === c) { ex = shafts[i]; break; }
        if (ex) { ex.target = 1; continue; }
        const free = shafts.find(s => !s.cand || (s.target === 0 && s.a < 0.02));
        if (free) { free.cand = c; free.a = 0; free.target = 1; free.seed = rand() * 10; }
      }
    }
  }
  _shaftQ.setFromUnitVectors(_upV, sunDir);
  const lowSun = 1 - smooth(0.3, 0.8, sunDir.y);
  for (const s of shafts) {
    s.a += (s.target - s.a) * Math.min(1, dt * 1.5);
    if (!s.cand || s.a < 0.01) { s.m.visible = false; if (s.a < 0.01 && s.target === 0) s.cand = null; continue; }
    s.m.visible = true; s.m.position.copy(s.cand); s.m.quaternion.copy(_shaftQ);
    s.m.scale.set(1, 34, 1);
    s.m.material.uniforms.uTime.value = windU.value + s.seed;
    s.m.material.uniforms.uOpacity.value = s.a * dayAmt * (0.06 + 0.08 * lowSun) * (0.8 + 0.2 * Math.sin(windU.value * 0.7 + s.seed));
  }
}

// ---------------------------------------------------------------- ground fog (forest + ruins)
const fogMat = new THREE.ShaderMaterial({
  uniforms: { uTime: windU, uColor: { value: new THREE.Color(0.7, 0.9, 0.95) }, uOpacity: { value: 0.25 } },
  transparent: true, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `varying vec3 vW; uniform float uTime, uOpacity; uniform vec3 uColor;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), f.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), f.x), f.y); }
  void main(){
    vec2 p = vW.xz * 0.07 + vec2(uTime * 0.02, uTime * 0.013);
    float n = noise(p) * 0.55 + noise(p * 2.3 - uTime * 0.03) * 0.3 + noise(p * 5.1 + 3.0) * 0.15;
    float d = distance(cameraPosition.xz, vW.xz);
    float a = smoothstep(0.3, 0.8, n) * uOpacity * smoothstep(2.0, 10.0, d) * (1.0 - smoothstep(70.0, 120.0, d)) * smoothstep(-26.0, -12.0, vW.z) * (1.0 - smoothstep(52.0, 64.0, vW.z) * 0.75);
    gl_FragColor = vec4(uColor, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const fogPlanes = [];
for (const [y, s] of [[0.45, 1], [1.2, 0.55]]) {
  const f = new THREE.Mesh(new THREE.PlaneGeometry(110, 170), fogMat.clone()); f.material.uniforms.uTime = windU;
  f.rotation.x = -Math.PI / 2; f.position.set(0, y, 52); f.renderOrder = 3; f.userData.s = s; root.add(f); fogPlanes.push(f);
}
Object.assign(W, { group: overWorld, boxes, cyls, ramps, occ, lamps, day: 240, night: 70, startF: 0.13, rules: { shade: 10, night: 7, dapple: 2.5, sun: 30 }, killY: -1e9, inter: [], def: null });
const W0 = W;
const worlds = [W0];
function useArrays(w) { boxes = w.boxes; cyls = w.cyls; ramps = w.ramps; occ = w.occ; lamps = w.lamps; root = w.group; activeTerrain = w.terrain || null; }

// ---------------------------------------------------------------- particles (embers, smoke, motes, fireflies)
const pxU = { value: 1 };
function pointsMaterial(blending) {
  return new THREE.ShaderMaterial({
    uniforms: { uPx: pxU }, transparent: true, depthWrite: false, blending, fog: false,
    vertexShader: `attribute float aSize; attribute float aAlpha; attribute vec3 aColor; varying float vA; varying vec3 vC; uniform float uPx;
      void main(){ vA = aAlpha; vC = aColor; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uPx / max(-mv.z, 0.1); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; if (a < 0.003) discard; gl_FragColor = vec4(vC, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
}
class PSys {
  constructor(n, blending) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n); this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.a0 = new Float32Array(n);
    this.c0 = new Float32Array(n * 3); this.c1 = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.g = g; this.points = new THREE.Points(g, pointsMaterial(blending)); this.points.frustumCulled = false; this.points.renderOrder = 4; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, a0, c0, c1 = c0) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0;
    this.c0[i * 3] = c0.r; this.c0[i * 3 + 1] = c0.g; this.c0[i * 3 + 2] = c0.b;
    this.c1[i * 3] = c1.r; this.c1[i * 3 + 1] = c1.g; this.c1[i * 3 + 2] = c1.b;
    this._dirty = true;
  }
  update(dt, buoy = 0, drag = 0, wobble = 0) {
    const t0 = windU.value;
    let alive = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; alive = true; } continue; }
      alive = true;
      this.life[i] -= dt; const t = 1 - this.life[i] / this.max[i];
      const k = i * 3;
      this.vel[k + 1] += buoy * dt;
      const dmp = 1 - drag * dt; this.vel[k] *= dmp; this.vel[k + 1] *= dmp; this.vel[k + 2] *= dmp;
      this.pos[k] += (this.vel[k] + Math.sin(t0 * 2 + i) * wobble) * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += (this.vel[k + 2] + Math.cos(t0 * 1.7 + i) * wobble) * dt;
      this.size[i] = lerp(this.s0[i], this.s1[i], t);
      this.alpha[i] = this.a0[i] * (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85);
      for (let c = 0; c < 3; c++) this.col[k + c] = lerp(this.c0[k + c], this.c1[k + c], t);
    }
    if (alive || this._dirty) {
      this._dirty = false;
      this.g.attributes.position.needsUpdate = true;
      this.g.attributes.aSize.needsUpdate = true;
      this.g.attributes.aAlpha.needsUpdate = true;
      this.g.attributes.aColor.needsUpdate = true;
    }
  }
}
const embers = new PSys(260, THREE.AdditiveBlending);
const smoke = new PSys(220, THREE.NormalBlending);
const ambient = new PSys(420, THREE.AdditiveBlending);
const C = (r, g, b) => new THREE.Color(r, g, b);
const emberA = C(3.0, 1.4, 0.4), emberB = C(0.8, 0.15, 0.05), smokeA = C(0.42, 0.36, 0.48), smokeB = C(0.16, 0.13, 0.2);
const moteC = C(1.6, 1.3, 0.8), ffC = [C(1.2, 2.6, 0.6), C(0.6, 2.4, 2.2), C(2.2, 1.6, 0.4)];

// ---------------------------------------------------------------- Foto
const player = new THREE.Group(); scene.add(player);
const fotoMat = new THREE.MeshStandardMaterial({ color: 0xeaffff, emissive: 0x7ff6ff, emissiveIntensity: 2, roughness: 0.3 });
const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), fotoMat); body.scale.set(0.85, 0.8, 1.25); body.position.y = 0.42; body.castShadow = true; player.add(body);
const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 14), fotoMat); head.position.set(0, 0.68, 0.32); head.castShadow = true; player.add(head);
const eyeM = new THREE.MeshBasicMaterial({ color: 0x0a1a3a });
for (const s of [-1, 1]) {
  const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), eyeM); e.position.set(s * 0.09, 0.72, 0.5); e.scale.set(1, 1.4, 0.6); player.add(e);
  const ear = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.55, 10), fotoMat); ear.position.set(s * 0.12, 1.0, 0.2); ear.rotation.set(-0.6, 0, s * -0.35); player.add(ear);
  for (const f of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 3, 6), fotoMat); leg.position.set(s * 0.15, 0.15, f * 0.18); leg.name = 'leg'; leg.userData = { s, f }; player.add(leg); }
}
const tail = []; { let parent = player; for (let i = 0; i < 7; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.115 - i * 0.012, 12, 8), fotoMat); t.position.set(0, i === 0 ? 0.48 : 0.03, i === 0 ? -0.38 : -0.16); parent.add(t); tail.push(t); parent = t; } }
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x9ff8ff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(2.4); halo.position.y = 0.5; player.add(halo);
const pLight = new THREE.PointLight(0x9ff8ff, 5, 8, 1.8); pLight.position.y = 0.8; player.add(pLight);
// v6.2: light-state ring decal under Foto (gold in sun/lamp, soft green in dapple, violet in deep shade)
const ringTex = canvasTex(128, (g, s) => {
  const c = s / 2;
  const gr = g.createRadialGradient(c, c, c * 0.25, c, c, c);
  gr.addColorStop(0, 'rgba(255,255,255,0.16)');
  gr.addColorStop(0.58, 'rgba(255,255,255,0.06)');
  gr.addColorStop(0.72, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.84, 'rgba(255,255,255,0.7)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
}, 1, false);
const ringCols = { sun: C(1, 0.83, 0.3), lamp: C(1, 0.7, 0.36), dapple: C(0.68, 0.95, 0.48), shade: C(0.76, 0.45, 1.0) };
const lightRing = new THREE.Mesh(
  new THREE.PlaneGeometry(1.75, 1.75),
  new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffd34d, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })
);
lightRing.rotation.x = -Math.PI / 2; lightRing.renderOrder = 3; lightRing.visible = false; scene.add(lightRing);
// V7 ENGINE
if (v7fx) v7fx.patchFotoRing(lightRing.material);
// /V7 ENGINE
// v4: the Blender-built animated Foto (foto.glb) replaces the primitive one once loaded; primitives stay as a fallback.
const primParts = player.children.filter(c => c !== halo && c !== pLight);
let foto = null, airT = 0, lastJumps = 0, deathPuff = false;
const FOTO_SRC = (typeof window !== 'undefined' && window.LUMEN_FOTO) || 'assets/foto.glb';
loadFoto(FOTO_SRC, { scale: 1.15, glow: 0.5 }).then(f => { foto = f; player.add(f.root); primParts.forEach(p => { p.visible = false; }); })
  .catch(err => console.warn('Lumen: Foto model failed to load, using the simple Foto', err && err.message));
const fxPos = new V3();
function fotoCore() { if (foto && foto.bones.fx_core) return foto.bones.fx_core.getWorldPosition(fxPos); return fxPos.set(P.pos.x, P.pos.y + 0.55, P.pos.z); }
const deadUiT = () => (W !== W0 ? 0.6 : (foto ? 1.7 : 1.2));
const MAZE_DEATH_T = 3.5;   // v7.0.2: levels show the 'Foto went dark' panel at 0.6 s (Space/Enter/tap Rekindle), auto-rekindle at 3.5 s
let lampGlowDim = 1;
let grabDim = 1;
const fotoBright = new THREE.Color(0x7ff6ff), fotoDim = new THREE.Color(0x3a2a48), fotoBodyBright = new THREE.Color(0xeaffff), fotoBodyDim = new THREE.Color(0x3c3640);

const P = { pos: new V3(0, 0, -77), vel: new V3(), r: 0.36, h: 1.0, ground: true, jumps: 0, coyote: 0, climbing: false, touchClimb: null, face: 0 };
const STEP = 0.5;
function findBoxRampGround(x, z, maxY) {
  let g = -1e9;
  for (const b of boxes) {
    if (b.lip || b.gap || b.y1 > maxY || b.y1 < g) continue;
    const px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz;
    if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) g = b.y1;
  }
  for (const r of ramps) {
    const px = x - r.ax, pz = z - r.az; const s = px * r.ux + pz * r.uz; if (s < -0.2 || s > r.len + 0.2) continue;
    if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
    const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
    if (h <= maxY + 0.35 && h > g) g = h;
  }
  return g;
}
function findGround(x, z, maxY) {
  let g = activeTerrain ? -1e9 : W.floorY, surf = null;
  if (activeTerrain) {
    const th = activeTerrain.groundAt(x, z);
    if (th <= maxY + 0.02) { g = th; surf = activeTerrain.surfaceAt(x, z); }
  }
  for (const b of boxes) {
    if (b.lip || b.gap || b.y1 > maxY || b.y1 < g || (b.y1 === g && (!b.surface || surf))) continue;
    const px = x - b.x, pz = z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz;
    if (Math.abs(lx) <= b.hw + 0.12 && Math.abs(lz) <= b.hd + 0.12) { g = b.y1; surf = b.surface || null; }
  }
  for (const r of ramps) {
    const px = x - r.ax, pz = z - r.az; const s = px * r.ux + pz * r.uz; if (s < -0.2 || s > r.len + 0.2) continue;
    if (Math.abs(-px * r.uz + pz * r.ux) > r.hw) continue;
    const h = r.ay + r.dy * clamp(s / r.len, 0, 1);
    if (h <= maxY + 0.35 && h > g) { g = h; surf = r.surface || null; }
  }
  for (const c of cyls) {
    if (!c.surface || c.y1 > maxY || c.y1 < g || (c.y1 === g && surf)) continue;
    if (Math.hypot(x - c.x, z - c.z) <= c.r + 0.12) { g = c.y1; surf = c.surface; }
  }
  findGround.surface = surf;
  return g;
}
findGround.surface = null;
// Surface heuristic: prefer an explicit collider surface (wood bridges/ramps, grass island tops),
// then world region hook (W.surfaceAt) / world floor default (W.floorSurface), then fallback.
const worldAudioId = (w = W) => {
  const id = (LEVELS[w.id] && LEVELS[w.id].id) || 'vale';
  // V7 ENGINE
  if (id === 'v7-temple-sundial') return 'sundial-temple';
  if (id.startsWith('v7-')) return id.slice(3);
  // /V7 ENGINE
  return id;
};
function playerSurface() {
  const y = findGround(P.pos.x, P.pos.z, P.pos.y + STEP);
  if (findGround.surface) return findGround.surface;
  if (W.surfaceAt) { const s = W.surfaceAt(P.pos.x, Math.max(P.pos.y, y), P.pos.z); if (s) return s; }
  if (W.floorSurface) return W.floorSurface;
  const id = worldAudioId(W);
  if (id === 'sundial-temple') return 'stone';
  if (id === 'elder-canopy') return (Math.max(P.pos.y, y) > 2 ? 'wood' : 'grass');
  return 'grass';
}
// v7.1.2 gap volumes (LD 729c9c4): not standable; block grounded movement only;
// a short landing inside the footprint is pushed to the nearest edge (ties: take-off side).
// water:true plays a splash + once-per-life "Too deep to wade. Jump." on a grounded face push.
let waterWadeHint = false;
let waterSplashArmed = true;
let waterFaceContact = false;
let lastGapTakeoff = null;
let waterSplashT = 0;
function boxLocalXZ(b, x, z) {
  const px = x - b.x, pz = z - b.z;
  return { lx: b.c * px - b.s * pz, lz: b.s * px + b.c * pz };
}
function insideGapXZ(b, x, z, pad = 0) {
  const { lx, lz } = boxLocalXZ(b, x, z);
  return Math.abs(lx) <= b.hw + pad && Math.abs(lz) <= b.hd + pad;
}
function emitWaterSplash(x, y, z) {
  waterFaceContact = true;
  if (!waterSplashArmed) return;
  waterSplashArmed = false;
  waterSplashT = 0.35;
  sfx('splash');
  for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28, sp = rr(0.4, 1.6);
    embers.emit(x, y + 0.15, z, Math.cos(a) * sp, rr(0.8, 2.2), Math.sin(a) * sp, rr(0.25, 0.55), 0.06, 0.02, 0.9, C(0.55, 1.4, 1.7), C(0.9, 1.7, 1.8));
  }
  if (!waterWadeHint) {
    waterWadeHint = true;
    flashHint('Too deep to wade. Jump.', 3);
  }
}
function resolveGapLanding() {
  if (state !== 'play' || !P.ground) return;
  const p = P.pos;
  for (const b of boxes) {
    if (!b.gap) continue;
    const { lx, lz } = boxLocalXZ(b, p.x, p.z);
    if (Math.abs(lx) > b.hw || Math.abs(lz) > b.hd) continue;
    // Distances to the four faces; nearest edge, ties prefer the take-off side.
    const opts = [
      { d: b.hw - lx, lx: b.hw + P.r + 0.04, lz },
      { d: lx + b.hw, lx: -(b.hw + P.r + 0.04), lz },
      { d: b.hd - lz, lx, lz: b.hd + P.r + 0.04 },
      { d: lz + b.hd, lx, lz: -(b.hd + P.r + 0.04) },
    ];
    let best = Infinity, pick = opts[3];
    const take = lastGapTakeoff;
    const takeLocal = take ? boxLocalXZ(b, take.x, take.z) : null;
    for (const o of opts) {
      if (o.d < best - 1e-4) { best = o.d; pick = o; }
      else if (Math.abs(o.d - best) <= 1e-4 && takeLocal) {
        const curD = Math.hypot(pick.lx - takeLocal.lx, pick.lz - takeLocal.lz);
        const newD = Math.hypot(o.lx - takeLocal.lx, o.lz - takeLocal.lz);
        if (newD < curD) pick = o;
      }
    }
    p.x = b.x + b.c * pick.lx + b.s * pick.lz;
    p.z = b.z - b.s * pick.lx + b.c * pick.lz;
    const gy = (activeTerrain ? activeTerrain.groundAt(p.x, p.z) : findGround(p.x, p.z, p.y + 2)) + 0.02;
    p.y = gy;
    P.vel.x = 0; P.vel.z = 0; P.vel.y = 0;
    if (b.water) emitWaterSplash(p.x, p.y, p.z);
    return;
  }
  lastGapTakeoff = { x: p.x, z: p.z };
}

function resolveWalls() {
  const p = P.pos; P.touchClimb = null;

  const stepH = activeTerrain ? activeTerrain.stepHeight : STEP;
  for (const b of boxes) {
    if (b.gap && !P.ground) continue;
    if (b.gap || b.lip) {
      if (P.climbing || b.y1 <= p.y || b.y0 >= p.y + P.h) continue;
    } else if (b.thin || b.y1 <= p.y + stepH || b.y0 >= p.y + P.h) continue;
    const px = p.x - b.x, pz = p.z - b.z; let lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz;
    const cx = clamp(lx, -b.hw, b.hw), cz = clamp(lz, -b.hd, b.hd);
    const ddx = lx - cx, ddz = lz - cz, d = Math.hypot(ddx, ddz);
    if (d >= P.r) continue;
    const pushed = true;
    if (d < 1e-6) { const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz); if (ex < ez) lx = Math.sign(lx || 1) * (b.hw + P.r); else lz = Math.sign(lz || 1) * (b.hd + P.r); }
    else { lx = cx + ddx / d * P.r; lz = cz + ddz / d * P.r; }
    p.x = b.x + b.c * lx + b.s * lz; p.z = b.z - b.s * lx + b.c * lz;
    if (pushed && b.water && P.ground) emitWaterSplash(p.x, p.y, p.z);
  }
  for (const c of cyls) {
    if (c.y1 <= p.y + stepH * 0.6 || c.y0 >= p.y + P.h) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + P.r;
    if (d < m) { const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0; p.x = c.x + nx * m; p.z = c.z + nz * m; if (c.climb && p.y < c.climbTop) P.touchClimb = c; }
  }
  const bd = W.bounds; p.x = clamp(p.x, bd[0], bd[1]); p.z = clamp(p.z, bd[2], bd[3]);
}

// ---------------------------------------------------------------- input
const keys = {};
let camYaw = Math.PI, camPitch = 0.36, camDist = 7;
let waiting = false, sunSkip = false;
const moveInput = () => !!(keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight || Math.hypot(touchMove.x, touchMove.y) > 0.3);
const restIsHeld = () => input.restHeld || !!keys.KeyE;
function lockPointer() { if (isTouch || !canvas.requestPointerLock || params.has('autoplay')) return; try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
const isMenuOpen = () => !$('levels').classList.contains('hidden');
const cardVisible = () => !$('lvlCard').classList.contains('hidden');
const isIntroHold = () => state === 'play' && cardVisible();
const ctl = () => controlLabels(isTouch || touch.isTouch);
function goNextLevel() {
  if (state !== 'levelwon') return;
  // V7 ENGINE
  const nx = W.id + 1 < BASE_LEVEL_COUNT ? W.id + 1 : (LEGACY_MODE ? 0 : 1);
  // /V7 ENGINE
  $('lvlDone').classList.add('hidden');
  startGame(nx);
}
function fmtTime(sec) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}
function eventFrac(e) {
  if (!e) return null;
  if (typeof e.f === 'number') return e.f;
  if (e.when && typeof e.when.f === 'number') return e.when.f;
  return null;
}
function sundialEvents(w = W) {
  const raw = w && (w.events || (w.def && w.def.events)) || [];
  return raw.filter(e => e && eventFrac(e) != null);
}
function isSkipMark(m) {
  if (!m || typeof m.f !== 'number') return false;
  if (m.go === true || m.safe === true || m.skip === true) return true;
  if (m.go === false || m.safe === false || m.skip === false) return false;
  const lab = (m.label || '').toLowerCase();
  if (/\b(eclipse|dusk|night|close|fall|shade)\b/.test(lab)) return false;
  // L1: Crossing 0.31, Lee 0.49, Go 0.52 — not place marks like East Ridge 0.47
  return /\b(go|lee|crossing|window|gate|porch|dawn|clear|open|safe|noon)\b/.test(lab);
}
function nextGoGap() {
  if (!W.def) return 1e9;
  let gGo = 1e9;
  const consider = f => {
    if (typeof f !== 'number') return;
    const g = (((f * DAY - clockT) % CYCLE) + CYCLE) % CYCLE;
    if (g > 0 && g < gGo) gGo = g;
  };
  for (const e of sundialEvents(W)) if (isGo(e)) consider(eventFrac(e));
  const marks = (W.def && W.def.marks) || [];
  for (const m of marks) if (isSkipMark(m)) consider(m.f);
  return gGo;
}
addEventListener('keydown', e => {
  if (e.code === 'KeyL' || (e.code === 'Escape' && isMenuOpen())) { toggleLevelMenu(); return; }
  if (e.code === 'Escape' && promptCtrl.state) { promptCtrl.dismiss(); return; }
  if (e.code === 'KeyQ') { setQuality(nextQuality(quality)); return; }
  if (e.code === 'KeyM') { music.toggleMute(); flashHint(music.muted ? 'Music off (M)' : 'Music on (M)', 1.5); return; }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') { music.setVolume(music.volume - 0.1); flashHint(`Music volume ${Math.round(music.volume * 100)}%`, 1.2); return; }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') { music.setVolume(music.volume + 0.1); flashHint(`Music volume ${Math.round(music.volume * 100)}%`, 1.2); return; }
  if (isIntroHold() && !isMenuOpen()) {
    if (e.code === 'Space') e.preventDefault();
    press('begin');
    hideCard();
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    // B4: Space on the death / solved screens is confirm, never a jump
    if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) press('confirm');
    else if (state === 'levelwon') press('confirm');
    else if (state === 'play') press('jump');
  }
  if (e.code === 'Enter') {
    if (state === 'start' && !isMenuOpen()) { e.preventDefault(); startGame(V7_LEVEL ?? firstUnsolved(), { defer: true }); return; }
    if (state === 'levelwon') press('confirm');
    else if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) press('confirm');
    else if (state === 'play' && W.cine && W.cine.active) press('confirm');   // l1-shade-fingers: Enter skips a cutscene
  }
  if (e.code === 'KeyE' && state === 'play') { press('rest'); input.restHeld = true; }
  if (e.code === 'KeyF' && state === 'play') press('interact');
  if (e.code === 'KeyR' && W !== W0 && (state === 'play' || state === 'dead') && !isMenuOpen()) press('restart');
});
addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'KeyE') input.restHeld = false;
});
canvas.addEventListener('click', () => { if (state === 'play' && !isMenuOpen()) lockPointer(); });
let dragging = false, hudDt = 1 / 60;
// review #19: alt-tab / hidden tab must not leave keys held
// MOBILE v6.2
const clearInput = () => { for (const k in keys) keys[k] = false; dragging = false; touch.clear(); clearAll(); };
// /MOBILE v6.2
addEventListener('blur', clearInput); document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
canvas.addEventListener('mousedown', () => { if (isIntroHold() && !isMenuOpen()) { press('begin'); hideCard(); return; } dragging = true; });
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas || dragging) { camYaw -= clamp(e.movementX, -150, 150) * 0.0032; camPitch = clamp(camPitch + clamp(e.movementY, -150, 150) * 0.0028, -0.25, 1.25); } });
addEventListener('wheel', e => { camDist = clamp(camDist + e.deltaY * 0.01, 3, 16); }, { passive: true });
// MOBILE v6.2
const touchMove = touch.move;
const mobileApi = { canvas, keys, setKey: (code, down) => { keys[code] = down; }, unlock: () => { if (!CAPTURE) music.start(); } };
touch.mount(mobileApi);
// /MOBILE v6.2

// ---------------------------------------------------------------- post-processing + quality
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uDark: { value: 0 }, uDesat: { value: 0 }, uAnti: { value: 0 }, uTint: { value: [0.38, 0.26, 0.62] }, uDesatTint: { value: [0.82, 0.76, 0.96] },
    uShLift: { value: [0.07, 0.03, 0.13] }, uAntiMul: { value: [0.58, 0.36, 0.95] }, uAntiAdd: { value: [0.03, 0.0, 0.08] } },   // per-level shadow lift / bad-sun mid-tone grade (def.shadeLook.lift / antiMul / antiAdd); defaults = the shared purple look; l1-shade-fingers: per-level shade tint (def.shadeLook); v7.2.3: uAnti
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uDark; uniform float uDesat; uniform float uAnti; uniform vec3 uTint; uniform vec3 uDesatTint; uniform vec3 uShLift; uniform vec3 uAntiMul; uniform vec3 uAntiAdd; varying vec2 vUv;
  void main(){
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    // Preserve near-black umbral walls (l < 0.04 -> tier 3-10 on Mobile) while keeping dreamy purple tint in ordinary shadows
    float sh = smoothstep(0.03, 0.16, l) * (1.0 - smoothstep(0.16, 0.5, l)); float hi = smoothstep(0.55, 1.0, l);
    c += uShLift * sh;                               // soft purple in the shadows (per level: L1 grey-green)
    c = mix(c, c * vec3(0.9, 1.03, 1.05), 0.5 * (1.0 - hi)); // teal mids
    c += vec3(0.07, 0.045, 0.0) * hi;                // golden highlights
    c = mix(vec3(l), c, 1.12);
    // v7.2.3 inverse bad sun (L1): a dark-violet multiply on darker mid-tones only (the band the old negative
    // light crushed to black). Uses post-grade luma so the sky (~0.32 after grade) and sunlit ground are not
    // washed; multiplies, so output cannot go below lit colour x violet. Deep shade (l < 0.04) stays near-black.
    float lg = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float am = uAnti * smoothstep(0.04, 0.10, lg) * (1.0 - smoothstep(0.18, 0.28, lg));
    c = mix(c, c * uAntiMul + uAntiAdd, am * 0.62);
    float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, vec3(l2) * uDesatTint, clamp(uDesat, 0.0, 0.85));
    vec2 q = vUv - 0.5; float v = smoothstep(0.9, 0.25, length(q * vec2(1.15, 1.0)));
    c *= mix(0.7, 1.0, v);
    c = mix(c, c * uTint, clamp(uDark, 0.0, 1.0) * (1.0 - v * 0.45));
    gl_FragColor = vec4(c, 1.0);
  }`,
};
// MOBILE v6.2
let composer = null, bloom = null, grade = null, composerSamples = -1;
// B10: High bloom at threshold 0.85 / strength 0.6 blew the pale moss floor and near-camera leaves to white
const BLOOM_STR = 0.36, BLOOM_RAD = 0.4, BLOOM_THR = 1.15;
function buildComposer(samples = 4) {
  if (composer) composer.dispose();
  const pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(innerWidth * pr, innerHeight * pr, { type: THREE.HalfFloatType, samples });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), BLOOM_STR, BLOOM_RAD, BLOOM_THR);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  grade = new ShaderPass(GradeShader); composer.addPass(grade);
  composerSamples = samples;
}
function setQuality(q) {
  quality = q; try { localStorage.setItem('lumenQuality', q); } catch (e) {}
  const isHigh = q === 'high', isMob = q === 'mobile';
  renderer.setPixelRatio(isHigh ? Math.min(window.devicePixelRatio, 1.5) : isMob ? Math.min(window.devicePixelRatio, MOBILE_PRESET.pixelRatioCap) : 1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMappingExposure = isMob ? MOBILE_PRESET.exposure : 1.0;
  const ms = isHigh ? 2048 : MOBILE_PRESET.shadowMap;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  renderer.shadowMap.type = isHigh ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (isHigh || isMob) {
    const wantSamples = isHigh ? 4 : MOBILE_PRESET.rtSamples;
    if (!composer || composerSamples !== wantSamples) buildComposer(wantSamples);
    const b = isHigh ? { strength: BLOOM_STR, radius: BLOOM_RAD, threshold: BLOOM_THR } : MOBILE_PRESET.bloom;
    bloom.strength = b.strength; bloom.radius = b.radius; bloom.threshold = b.threshold;
    composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight);
  }
  for (const f of fogPlanes) f.visible = isHigh;
  for (const im of instMeshes.grass || []) im.count = isHigh ? im.userData.full : Math.ceil(im.userData.full * MOBILE_PRESET.grassFraction);
  applyMossSafety(scene, q, tex, THREE);
  pxU.value = innerHeight * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  document.getElementById('qual').textContent = qualityLabel(q, isTouch || touch.isTouch);
  const desc = isHigh ? 'High (bloom, fog, god rays)' : isMob ? 'Mobile (light bloom, balanced)' : 'Low (faster)';
  flashHint(`Graphics quality: ${desc}`, 2);
  if (fpsOn) renderFpsOverlay();
}
// /MOBILE v6.2
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (composer) composer.setSize(innerWidth, innerHeight);
  pxU.value = innerHeight * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
});

// ---------------------------------------------------------------- game state
let DAY = 240, NIGHT = 70, CYCLE = DAY + NIGHT;
let clockT = DAY * (params.has('t') ? parseFloat(params.get('t')) : 0.13);
let respawnT = 0, dayNum = 1, state = 'start', meter = 100, shadeTime = 0, deaths = 0, playTime = 0, deadT = 0;
let resting = false, restNight = false, checkpoint = null, expSmooth = 1, status = 'sun', hintOverride = '', hintTimer = 0, shadeAmt = 0, audioShade = 0;
let seenRuins = false, seenFallen = false;
let deathCause = null, floorGloomT = 0, refillSfxT = 0, celT = 0, lowWarnLatched = false, lastWarnLead = null;
let sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
let sunSkipHintLatched = false, skipDoneLatch = false, lampBeaconT = 0, lampPromptT = 0, lampHoldT = 0, lampSkipFromTap = false;
let spotSkipCache = { wid: -1, x: 1e9, y: 1e9, z: 1e9, t: -1e9, sw: '', ok: false };
// C-P5: sum all active drain sources in one place (covers legacy + v7 evil-sun / umbral-wall / zones)
function currentDrainRate(ctx) {
  if (ctx.lampNear || ctx.resting || ctx.inGoal) return 0;
  let rate = 0;
  if (ctx.onCanopyFloor) rate += 2 * (ctx.isDay ? W.rules.shade : W.rules.night);
  else if (ctx.v7DrainPerSec != null) return Math.max(0, ctx.v7DrainPerSec);
  else if (!ctx.isDay) rate += W.rules.night;
  else if (ctx.status === 'dapple') rate += W.rules.dapple;
  else if (ctx.status === 'shade') rate += W.rules.shade;
  return rate;
}
// C-P5 / V7 ENGINE: ONE unified time-based low-light warning path (<= 4 s to dark at current total drain, or immediate umbral wall entry)
function lowLightWarn(m, drainRate, ctx = {}) {
  return lowLightWarnDue({ meter: m, drainPerSec: drainRate, enteredWall: !!ctx.enteredWall, latched: !!ctx.latched });
}
// v6.4: visual-only pulsing beacon over the nearest lamp when sun-skip points to a lamp (no collider)
const lampBeacon = new THREE.Group();
const lbBeamMat = new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
const lbBeamGeo = new THREE.CylinderGeometry(0.22, 0.65, 18, 12, 1, true); lbBeamGeo.translate(0, 9, 0);
const lbBeam = new THREE.Mesh(lbBeamGeo, lbBeamMat);
const lbRingMat = new THREE.MeshBasicMaterial({ color: 0xffe488, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const lbRing = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.5, 28), lbRingMat);
lbRing.rotation.x = -Math.PI / 2; lbRing.position.y = 0.14;
const lbGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd870, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
lbGlow.position.y = 4.2; lbGlow.scale.setScalar(4.8);
lampBeacon.add(lbBeam, lbRing, lbGlow);
lampBeacon.visible = false; lampBeacon.frustumCulled = false; lampBeacon.renderOrder = 3;
scene.add(lampBeacon);
function nearestLampTo(pos) {
  let best = null, bd = Infinity;
  for (let i = 0; i < lamps.length; i++) {
    const d = pos.distanceTo(lamps[i].pos);
    if (d < bd) { bd = d; best = lamps[i]; }
  }
  return best;
}
function lampDirText(l) {
  const dx = l.pos.x - P.pos.x, dz = l.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
  const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
  const fwd = (dx * fx + dz * fz) / d, rgt = (dx * (-fz) + dz * fx) / d;
  if (fwd > 0.4) return 'ahead';
  if (fwd < -0.4) return d < 10 ? 'just behind you' : 'behind you';
  return rgt > 0 ? 'to your right' : 'to your left';
}
function pulseLampBeacon(l, dur = 5.5) {
  if (!l) return;
  lampBeacon.position.copy(l.pos);
  lampBeaconT = dur;
  lampBeacon.visible = true;
}
// C-P4(b): non-mutating 1 s forward exposure scan (using unmodified sunExposure) until next window - 3 s
function scanSpotStaysSun(pos, startT, untilDt) {
  if (untilDt <= 0) return false;
  const sx = sunDir.x, sy = sunDir.y, sz = sunDir.z;
  const doorSolid = W.door ? W.door.solid : null;
  const lim = Math.min(untilDt, CYCLE);
  let ok = true;
  try {
    for (let d = 0; d <= lim; d += 1) {
      const tf = (startT + d) % CYCLE;
      setSunAt(tf);
      if (W.def) W.def.apply(W, K, tf, true);
      const e = tf >= DAY ? 0 : Math.max(sunExposure(pos), W.def && W.def.light ? W.def.light(W, K, pos) : 0);
      const li = (W.v7 && W.v7.lightInfoAt) ? W.v7.lightInfoAt(pos, tf) : null;
      const ev = (li && li.safe && li.value > 0.62) ? li.value : e;
      if (Math.max(e, ev) <= 0.62) { ok = false; break; }
    }
    if (ok && lim > 0) {
      const tf = (startT + lim) % CYCLE;
      setSunAt(tf);
      if (W.def) W.def.apply(W, K, tf, true);
      const e = tf >= DAY ? 0 : Math.max(sunExposure(pos), W.def && W.def.light ? W.def.light(W, K, pos) : 0);
      const li = (W.v7 && W.v7.lightInfoAt) ? W.v7.lightInfoAt(pos, tf) : null;
      const ev = (li && li.safe && li.value > 0.62) ? li.value : e;
      if (Math.max(e, ev) <= 0.62) ok = false;
    }
  } finally {
    sunDir.set(sx, sy, sz);
    if (W.def) W.def.apply(W, K, clockT, true);
    if (W.door && doorSolid !== null) W.door.on(doorSolid);
  }
  return ok;
}
function canNonLampSunSkip(force = false) {
  if (W === W0 || state !== 'play') return false;
  const gap = nextGoGap();
  if (gap <= 3 || gap >= 1e8) return false;
  const sw = W.sw ? W.sw.join(',') : '';
  if (!force && spotSkipCache.wid === W.id && spotSkipCache.sw === sw
    && Math.abs(clockT - spotSkipCache.t) < 0.5
    && Math.hypot(P.pos.x - spotSkipCache.x, P.pos.y - spotSkipCache.y, P.pos.z - spotSkipCache.z) < 0.35) {
    return spotSkipCache.ok;
  }
  const ok = scanSpotStaysSun(P.pos, clockT, Math.max(0, gap - 3));
  spotSkipCache = { wid: W.id, x: P.pos.x, y: P.pos.y, z: P.pos.z, t: clockT, sw, ok };
  return ok;
}
function stopSunSkip(reason, hintMsg = null, showLamp = false) {
  waiting = false; sunSkip = false;
  if (reason === 'window') skipDoneLatch = true;
  sunSkipInfo = { active: false, until: null, reason, atLamp: false, _rem: 0 };
  if (showLamp && lamps.length) {
    const l = nearestLampTo(P.pos);
    pulseLampBeacon(l, 5.5);
    lampPromptT = 5.5;
    flashHint(hintMsg || `Rest at the ${l.name} (${lampDirText(l)}) to skip.`, 4.5);
  } else if (hintMsg) flashHint(hintMsg, 2.5);
}
const queuedCues = new Map();
let queuedHint = null;
function playOrQueueCue(cue, hintText = null, hintDur = 2.5) {   // cue may be null: hint only (the v7 audio module already made the sound)
  if (isIntroHold() || cardVisible()) {
    if (!queuedCues.has(cue)) queuedCues.set(cue, hintText ? { text: hintText, dur: hintDur } : null);
    return;
  }
  if (cue) sfx(cue);
  if (hintText) flashHint(hintText, hintDur);
}
function flushQueuedCues() {
  if (isIntroHold() || cardVisible()) return;
  if (queuedHint) {
    const h = queuedHint; queuedHint = null;
    hintOverride = h.text; hintTimer = h.dur;
  }
  if (!queuedCues.size) return;
  for (const [cue, h] of queuedCues) {
    if (cue) sfx(cue);
    if (h) flashHint(h.text, h.dur);
  }
  queuedCues.clear();
}
let nudgePos = new V3(), nudgeT = 0, nudgeDur = 0.85, nudgeSlowT = 0;
function cameraNudge(pos, dur = 0.85, slow = 0.25) {
  if (CAPTURE || state !== 'play' || !pos) return;
  if (Array.isArray(pos)) nudgePos.set(pos[0], pos[1], pos[2]);
  else nudgePos.copy(pos);
  nudgeT = dur; nudgeDur = dur; nudgeSlowT = slow;
}
function emitCelebration(x, y, z) {
  celT = 1.6;
  for (let i = 0; i < 120; i++) {
    const a = rand() * 6.28, sp = rr(0.6, 4.2);
    const c0 = i % 3 === 0 ? C(3.2, 2.6, 1.0) : i % 3 === 1 ? C(1.2, 3.0, 3.0) : C(3.0, 1.6, 2.4);
    embers.emit(x, y + 0.9, z, Math.cos(a) * sp, rr(1.4, 5.2), Math.sin(a) * sp, rr(1.1, 2.6), 0.14, 0.02, 1, c0, C(1.4, 2.4, 2.8));
  }
}
const $ = id => document.getElementById(id);
const ui = { fill: $('meterFill'), status: $('status'), dot: $('sunDot'), clock: $('clock'), hint: $('hint'), prompt: $('prompt'), vig: $('vignette'), flash: $('flash'), dist: $('dist'), lampArrowWrap: $('lampArrowWrap'), lampArrow: $('lampArrow'), lampArrowName: $('lampArrowName') };
// MOBILE v6.4: single source of truth for hiding #touch whenever any modal/card/overlay is open
const MODAL_IDS = ['start', 'levels', 'lvlCard', 'lvlDone', 'dead', 'win'];
let touchHiddenReason = 'start';
function updateTouchVisibility() {
  let reason = null;
  for (const id of MODAL_IDS) {
    const el = $(id);
    if (el && !el.classList.contains('hidden')) { reason = id; break; }
  }
  if (!reason && state !== 'play') reason = state;
  const wasOpen = document.body.classList.contains('modal-open');
  touchHiddenReason = reason;
  const modalOpen = !!reason;
  document.body.classList.toggle('modal-open', modalOpen);
  const elT = $('touch');
  const activeTouch = !!(touch.isTouch || isTouch);
  if (modalOpen || !activeTouch || document.body.classList.contains('cine-on')) {
    if (elT) elT.classList.add('hidden');
    if (modalOpen && (!wasOpen || touch.move.x || touch.move.y || touch.hold.down || touch.sprintDown)) {
      touch.clear();
      release('sprint');
      release('restHeld');
    }
  } else {
    if (elT) elT.classList.remove('hidden');
  }
}
if (typeof MutationObserver !== 'undefined') {
  const modalObs = new MutationObserver(() => updateTouchVisibility());
  for (const id of MODAL_IDS) {
    const el = $(id);
    if (el) modalObs.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
}
// l1-shade-fingers: on touch screens the controls hide during the cutscene, so any tap skips it
if (typeof document !== 'undefined') document.addEventListener('pointerdown', e => {
  if (state === 'play' && W.cine && W.cine.active && (e.pointerType === 'touch' || touch.isTouch || isTouch)) W.cine.skip = true;
}, true);
// l1-shade-fingers: the Stile sequence (lamp card -> cutscene -> shade line) owns the message area while it runs
function stileSeqBusy() {
  if (!W.cine) return false;
  if (W.cine.busy && W.cine.busy()) return true;
  // the Stile lamp card (before the cutscene) is the only message while it is up
  const pc = promptCtrl.state;
  return !!(pc && pc.id === 'tut_lamp' && !W.cine.done && CINE_OK && W.cine.enabled !== false);
}
function stileSeqOwns(lamp) {
  return !!(W.cine && lamp && lamp.name === W.cine.lamp && (stileSeqBusy() || (!W.cine.done && CINE_OK && W.cine.enabled !== false)));
}
// l1-shade-fingers: hide the bottom sun-skip prompt while a hand is stirring, closing, or holding, so it does not contradict "Keep moving!"
function fingerGrabBusy() {
  const F = W && W.fingers;
  return !!(F && F.state && F.state().some(s => s.st === 'stir' || s.st === 'close' || s.st === 'hold'));
}
// MOBILE v6.2
function fingerPan(s) {
  const x = s && s.rest && isFinite(+s.rest.cx) ? +s.rest.cx : 0;
  return Math.max(-0.7, Math.min(0.7, x / 14));
}
function flashHint(t, s = 3) {
  const msg = touch.rewriteHint(t);
  if (isIntroHold() || cardVisible()) { queuedHint = { text: msg, dur: s }; return; }
  hintOverride = msg; hintTimer = s;
}
// /MOBILE v6.2

function startGame(level, opts = {}) {
  $('start').classList.add('hidden'); $('hud').classList.remove('hidden'); $('levels').classList.add('hidden');
  if (!CAPTURE && !NORENDER) {
    if (opts.gesture === false) armGestureAudioUnlock();
    else { music.start(); ensureV7Audio(); }
  }
  const finish = () => {
    if (typeof level === 'number' && level !== W.id) enterWorld(level);
    else if (typeof level === 'number' && level > 0) enterWorld(level);
    state = 'play'; if (W === W0 && !checkpoint) checkpoint = lamps[0];   // review #1: mazes keep enterWorld's checkpoint (none until a lamp is touched)
    if (W === W0) { flashHint('Guide Foto north to the Sun Beacon. Stay in the light: the shade drinks his luminescence.', 6); showGoalCallout(W); }
    // MOBILE v6.4: update touch layer after state & card visibility are settled
    if (touch.isTouch || isTouch) touch.show();
    updateTouchVisibility();
    lockPointer();
  };
  // Title Play/Enter must return immediately so Playwright's #playBtn click can resolve
  // before the first heavy L1 frame. __game.startGame, autoplay, and ?fast stay synchronous.
  // On top of that defer, decode the prefetched L1 GLBs after the click yields, then rAF finish.
  if (opts.defer && !FAST && !CAPTURE && opts.gesture !== false) {
    setTimeout(() => {
      Promise.resolve(loadL1PacksIfNeeded()).catch(() => {}).then(() => requestAnimationFrame(finish));
    }, 0);
    return;
  }
  finish();
}
// V7 ENGINE
$('playBtn').addEventListener('click', () => startGame(V7_LEVEL ?? firstUnsolved(), { defer: true }));
// /V7 ENGINE
{ const btn = $('muteBtn'), vol = $('vol'), lbl = $('musicLbl');
  music.onChange(s => { btn.classList.toggle('off', s.muted); vol.value = Math.round(s.volume * 100); lbl.textContent = s.muted ? 'Music off' : `Music ${Math.round(s.volume * 100)}%`; });
  btn.addEventListener('click', e => { e.stopPropagation(); music.start(); music.toggleMute(); btn.blur(); });
  vol.addEventListener('input', () => music.setVolume(vol.value / 100));
  vol.addEventListener('change', () => vol.blur());
  for (const el of [btn, vol]) el.addEventListener('mousedown', e => e.stopPropagation()); }
$('respawnBtn').addEventListener('click', () => respawn());

function die(cause) {
  if (state !== 'play') return;
  waiting = false; sunSkip = false; sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
  floorGloomT = 0; lowWarnLatched = false; lampPromptT = 0; lampHoldT = 0;
  const c = cause === true ? 'fell' : (cause || (clockT >= DAY ? 'night' : 'shade'));
  deathCause = c;
  state = 'dead'; deadT = 0; deaths++; meter = 0; sfx('die');
  for (let i = 0; i < 90; i++) { const a = rand() * 6.28, s = rr(0.3, 1.4); smoke.emit(P.pos.x + rr(-0.3, 0.3), P.pos.y + rr(0.2, 0.9), P.pos.z + rr(-0.3, 0.3), Math.cos(a) * s, rr(0.6, 2), Math.sin(a) * s, rr(1.5, 3), 0.25, 1.4, 0.55, smokeA, smokeB); }
  for (let i = 0; i < 70; i++) { const a = rand() * 6.28, s = rr(0.5, 2.5); embers.emit(P.pos.x, P.pos.y + 0.5, P.pos.z, Math.cos(a) * s, rr(1, 3.5), Math.sin(a) * s, rr(0.6, 1.6), 0.09, 0.02, 1, emberA, emberB); }
  $('dead').classList.add('hidden');
  if (W === W0) document.exitPointerLock?.();   // review #7: levels keep mouse-look; Space/Enter rekindles
  const fellTxt = W.def?.id === 'elder-canopy' ? 'Foto fell into the gloom.' : 'Foto fell from the isles into the cloud sea.';
  const reason = c === 'fell' ? fellTxt : c === 'night' ? 'Night swallowed the last of his light.' : 'The shade drank the last of his light.';
  const cpLabel = checkpoint ? checkpoint.name : (W === W0 ? 'Village Gate' : 'entrance');
  $('deadText').textContent = `${reason} Foto will rekindle at the ${cpLabel}.`;
  if (W !== W0) flashHint(reason, 2.5);
  // V7 ENGINE
  if (W.v7 && c === 'shade' && (v7Status === 'burning' || v7Status === 'umbral')) {
    const v7Reason = v7Status === 'burning' ? "The Counter-Sun burned away Foto's light." : "The umbral wall swallowed Foto's light.";
    W.v7.lastDeathKind = v7Status;
    $('deadText').textContent = `${v7Reason} Foto will rekindle at the ${cpLabel}.`;
    if (W !== W0) flashHint(v7Reason, 2.5);
  } else if (W.v7) {
    W.v7.lastDeathKind = null;
  }
  // /V7 ENGINE
  updateTouchVisibility();
}
function respawn() {
  // v6.1: a mistake never forces a restart. Levers, crystals and the clock stay as they are; Foto rekindles at the last lamp
  // he touched, or at the maze entrance if he has touched none. If the entrance cannot lead to the goal from this time of
  // day (def.startOK says so), time moves on to the next dawn instead of rewinding: progress is never lost.
  clearAll(); floorGloomT = 0; lowWarnLatched = false; lampPromptT = 0; lampHoldT = 0; spotSkipCache.wid = -1; waterWadeHint = false; waterSplashArmed = true; waterFaceContact = false; lastGapTakeoff = null;
  let c = checkpoint;
  const hasLevers = !!(W.sw && W.sw.length);
  // v7.1.1: grounded L1's switches are a latch and a bell, not levers — wording must match what the player sees
  const keepState = !hasLevers ? 'the sun stays as it was'
    : (W.def && W.def.id === 'v7-first-light') ? 'the gate, the bell and the sun stay as they were'
    : 'levers and the sun stay as they were';
  if (W !== W0 && !c) {
    const st = W.def.start;
    if (W.def.startOK && !W.def.startOK(W, K, clockT)) { const t1 = W.startF * DAY; clockT = clockT < t1 ? t1 : t1 + CYCLE - 0; if (clockT >= CYCLE) { clockT -= CYCLE; dayNum++; } flashHint(`Foto rekindles at the entrance at the next dawn${hasLevers ? ` (${keepState})` : ''}.`, 4); }
    else flashHint(`Foto rekindles at the entrance (${keepState}).`, 3);
    const sy = activeTerrain ? Math.max(st[1] ?? -1e9, activeTerrain.groundAt(st[0], st[2])) : st[1];
    P.pos.set(st[0], sy, st[2]); P.face = st[3];
  } else {
    c = c || lamps[0];
    const ro = c.respawn || [1.6, 1.6];
    const rx = c.pos.x + ro[0], rz = c.pos.z + ro[1];
    const ry = activeTerrain ? Math.max(activeTerrain.groundAt(rx, rz), findGround(rx, rz, c.pos.y + 2)) : c.pos.y;
    P.pos.set(rx, ry + 0.05, rz);
    const L = ctl();
    flashHint(`Foto rekindles at the ${c.name}${W === W0 ? '' : ` (${keepState}). ${L.act} ${L.rest} to wait for the next window.`}`, 3.5);
  }
  P.vel.set(0, 0, 0); P.climbing = false;
  const menuOpen = isMenuOpen();
  meter = 100; shadeTime = 0; expSmooth = 1; state = menuOpen ? 'paused' : 'play'; $('dead').classList.add('hidden'); ui.flash.style.opacity = 0;
  respawnT = 8; sfx('rekindle'); updateTouchVisibility(); if (!menuOpen) lockPointer();
}
function win() {
  state = 'won'; document.exitPointerLock?.();
  sfx('chime');
  emitCelebration(P.pos.x, P.pos.y, P.pos.z);
  const m = Math.floor(playTime / 60), s = Math.floor(playTime % 60).toString().padStart(2, '0');
  $('winText').textContent = `Foto carried his light to the Sun Beacon in ${m}:${s}, on day ${dayNum}, going dark ${deaths} time${deaths === 1 ? '' : 's'}.`;
  $('win').classList.remove('hidden'); $('hud').classList.add('hidden');
  updateTouchVisibility();
}

const skyCols = { dayTop: C(0.18, 0.42, 0.85), dayHor: C(0.72, 0.86, 0.95), duskTop: C(0.36, 0.3, 0.62), duskHor: C(1.0, 0.6, 0.55), nightTop: C(0.01, 0.012, 0.04), nightHor: C(0.06, 0.05, 0.14) };
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
// sun path: rises in the east (+x), arcs through the south (-z) sky, sets in the west; t = seconds into the cycle
function setSunAt(t) {
  const isDay = t < DAY;
  const f = isDay ? t / DAY : 1;
  const a = Math.PI * clamp(f, 0, 1);
  sunDir.set(Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49).normalize();
  if (!isDay) sunDir.set(-1, -0.25, 0).normalize();
  // V7 ENGINE
  if (W && W.v7 && W.v7.sunAt) W.v7.sunAt(t, sunDir, isDay);
  // /V7 ENGINE
  return { isDay, f };
}
function updateSky() {
  const { isDay, f } = setSunAt(clockT);
  const th = W.theme || null;
  const el = sunDir.y;
  const dayAmt = smooth(-0.03, 0.2, el);
  const dusk = smooth(0.4, 0.05, el) * smooth(-0.08, 0.04, el);
  tmpC.copy(skyCols.nightTop).lerp(skyCols.dayTop, dayAmt).lerp(skyCols.duskTop, dusk * 0.6);
  tmpC2.copy(skyCols.nightHor).lerp(skyCols.dayHor, dayAmt).lerp(skyCols.duskHor, dusk * 0.8);
  if (th) { tmpC.lerp(th.skyTop, th.skyMix * (0.3 + 0.7 * dayAmt)); tmpC2.lerp(th.skyHor, th.skyMix * (0.3 + 0.7 * dayAmt)); }
  skyU.uTop.value.copy(tmpC); skyU.uHor.value.copy(tmpC2);
  skyU.uSun.value.copy(sunDir); skyU.uSunCol.value.setRGB(1.0, 0.75 - dusk * 0.25, 0.45 - dusk * 0.2).multiplyScalar(isDay ? 1 : 0);
  scene.fog.color.copy(tmpC2).multiplyScalar(0.9);
  if (th) scene.fog.color.lerp(tmpC.copy(th.fog).multiplyScalar(0.25 + 0.75 * dayAmt), th.fogMix);
  scene.fog.color.lerp(tmpC.setRGB(0.78, 0.7, 0.9).multiplyScalar(0.2 + 0.8 * dayAmt), 0.18);   // v6.1: a soft lavender dream haze
  sun.intensity = 3.3 * smooth(0.02, 0.15, el) * (th ? th.sun : 1);
  sun.color.setRGB(1.0, 0.86 - dusk * 0.25, 0.66 - dusk * 0.3);
  hemi.intensity = (0.22 + 0.33 * dayAmt) * (th ? th.hemi : 1);
  hemi.color.setRGB(0.32, 0.36, 0.7).lerp(tmpC.set(0.56, 0.68, 0.86), dayAmt);
  hemi.groundColor.setRGB(0.16, 0.1, 0.24).lerp(tmpC.set(0.24, 0.2, 0.3), dayAmt);
  const nf = isDay ? 0 : (clockT - DAY) / NIGHT;
  const ma = Math.PI * nf; const md = new V3(Math.cos(ma), Math.sin(ma) * 0.8 + 0.08, -0.4).normalize();
  skyU.uMoon.value.copy(md); skyU.uNight.value = 1 - dayAmt;
  moonLight.intensity = (1 - dayAmt) * 0.35; moonLight.position.copy(md).multiplyScalar(100);
  const tgt = P.pos;
  const sunTgtY = activeTerrain ? tgt.y : 0;
  sun.target.position.set(tgt.x, sunTgtY, tgt.z);
  sun.position.set(tgt.x + sunDir.x * 110, sunTgtY + sunDir.y * 110, tgt.z + sunDir.z * 110);
  // fog colors
  for (const fp of fogPlanes) { fp.material.uniforms.uColor.value.setRGB(0.55, 0.78, 0.82).lerp(tmpC.set(0.32, 0.26, 0.55), 1 - dayAmt); fp.material.uniforms.uOpacity.value = (0.15 + 0.2 * (1 - dayAmt)) * fp.userData.s; }
  const df = isDay ? f : nf;
  ui.dot.setAttribute('cx', 60 - 52 * Math.cos(Math.PI * df)); ui.dot.setAttribute('cy', 60 - 52 * Math.sin(Math.PI * df));
  ui.dot.setAttribute('fill', isDay ? '#ffd34d' : '#cfd8ff');
  const label = !isDay ? 'Night' : f < 0.1 ? 'Dawn' : f < 0.38 ? 'Morning' : f < 0.62 ? 'Midday' : f < 0.85 ? 'Afternoon' : 'Dusk';
  ui.clock.textContent = W === W0 ? `Day ${dayNum} · ${label}` : `${label}${waiting ? ' · waiting ⏩' : ''}`;
  // V7 ENGINE
  if (W.v7) {
    W.v7.sky({ sun, isDay, dayAmt, t: clockT });
    if (v7fx) {
      let eVis = { approach: 0, dim: 0, inhale: 0, swell: 0 };
      const ecl = W.v7.fx && W.v7.fx.eclipse;
      if (ecl && ecl.windows && ecl.windows.length) {
        const swMax = ecl.swell ?? 4;
        for (const [t0, t1] of ecl.windows) {
          const ev = v7fx.eclipse(clockT, t0, t1, swMax);
          if (ev.approach > eVis.approach) eVis.approach = ev.approach;
          if (ev.dim > eVis.dim) eVis.dim = ev.dim;
          if (ev.inhale > eVis.inhale) eVis.inhale = ev.inhale;
          if (ev.swell > eVis.swell) eVis.swell = ev.swell;
        }
      }
      v7fx.applyEclipse(eVis, { sun, hemi, fog: scene.fog, base: { sun: sun.intensity, hemi: hemi.intensity, fogColor: v7BaseFog.copy(scene.fog.color) } });
      v7fx.liftShade(hemi, sun);
      let csMode = null;
      if (v7CounterSun) {
        const rm = W.v7.fx && W.v7.fx.roomAt ? W.v7.fx.roomAt(P.pos) : null;
        const wid = W.def?.id || '';
        const defaultMode = (ecl || (W.v7.fx && W.v7.fx.evil) || /temple|hourpipe|drifting|rimeglass/.test(wid)) ? 'full'
          : /gloamcap|prism/.test(wid) ? 'smudge' : 'hidden';
        const mode = W.v7.counterSunOverride || (rm && rm.counterSunMode) || defaultMode;
        csMode = mode;
        if (rm) {
          if (rm.from != null) v7CounterSun.setRoom(rm.id, { dir: v7fx.bearingDir(rm.from) });
          else {
            if (rm.travel) v7TravelTmp.set(rm.travel[0] ?? 0, 0, rm.travel[1] ?? 1);
            else v7TravelTmp.set(0, 0, 1);
            v7CounterSun.setRoom(rm.id, { travel: v7TravelTmp, sunDir });
          }
        }
        v7CounterSun.update(camera, sunDir, { mode, eclipse: eVis.approach, travel: v7TravelTmp.set(0, 0, 1) });
      }
      // v7.2 inverse bad sun: sky shader at the live (or parked) direction. Visual ladder only:
      // hidden 0, faint ~×0.2 + smaller disc (Act 1 and the post-win park), smudge ×0.45, full ×1.
      // Gameplay intensity is independent and stays 0 in faint/hidden and after the win.
      const anti = W.v7.antiSun && W.v7.antiSun.enabled ? W.v7.antiSun : null;
      if (anti && anti.parked) csMode = 'faint';
      const ladder = csMode === 'hidden' ? 0 : csMode === 'faint' ? 0.20 : csMode === 'smudge' ? 0.45 : 1;
      const size = csMode === 'faint' ? 0.40 : csMode === 'smudge' ? 0.78 : 1;
      skyU.uAntiK.value = anti ? anti.k * ladder : 0;
      skyU.uAntiSize.value = (anti && skyU.uAntiK.value > 0.001) ? size : 0;
      if (W.cine && W.cine.active && W.cine.ownsEvilSun) { skyU.uAntiK.value = 0; skyU.uAntiSize.value = 0; }   // l1-shade-fingers: the cutscene draws its own evil sun
      if (anti) { anti.shown = skyU.uAntiK.value; anti.mode = csMode; anti.size = skyU.uAntiSize.value; skyU.uAnti.value.copy(anti.dir); skyU.uAntiCol.value.copy(anti.color); }
      if (W._groundedWorld && W._groundedWorld.applySky) {
        W._groundedWorld.applySky({
          skyU,
          fog: scene.fog,
          hemi,
          sun,
          counterSun: v7CounterSun,
          checkpoint,
          dayFrac: clockT / DAY,
          goalReached: state === 'levelwon' || !!W._goalReached,
        });
      }
      if (anti && v7CounterSun) v7CounterSun.object.visible = false;
    }
  } else if (v7fx) {
    skyU.uAntiK.value = 0; skyU.uAntiSize.value = 0;
    v7fx.umbral.uSwell.value = 0;
    v7fx.umbral.uPulse.value = 0;
    if (v7CounterSun) v7CounterSun.object.visible = false;
  }
  // /V7 ENGINE
  return { isDay, f, dayAmt };
}


// ---------------------------------------------------------------- v5: worlds / levels
// Context handed to levels.js: the same builders the Sunlit Vale uses (they write into the current world's lists).
// ---------------------------------------------------------------- v6: danger telegraphs
// (1) live warnings from the maze (light-bridges / doors / gates about to close) -> warning cue + HUD line,
// (2) countdown to the next timed event on the sundial (ticks in the last 3 s, the hour mark pulses),
// (3) shade creep: ground around Foto that is lit now but will be in deep shade in ~2.5 s shimmers violet, and if Foto's
//     own spot is about to go dark his glow wavers, the music dips and a hint appears.
const warnKeys = new Map(); let evTick = -1, creepT = 0, creepOwn = false, creepHintT = 0, landSq = 0, creepCount = 0;
const creepPts = [];
const CREEP_N = 64;
const creepGeo = new THREE.BufferGeometry(); creepGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CREEP_N * 3).fill(-1e4), 3));
const creepMat = new THREE.PointsMaterial({ color: 0xb478ff, size: 0.9, map: glowTex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
const creepMesh = new THREE.Points(creepGeo, creepMat); creepMesh.frustumCulled = false; scene.add(creepMesh);
const isGo = e => e.go ?? (typeof e.text === 'string' ? !/\b(close|closes|fall|falls|fade|fades|leave|leaves)\b/i.test(e.text) : true);   // review #8: explicit flag, regex fallback; L1 when: events have no text
let teleInfo = { warn: null, next: null, inSec: null, creep: 0, own: false };
function updateTelegraphs(dt, sky) {
  const ts = resting ? 45 : waiting ? 12 : 1, f = clockT / DAY;
  // (1) live warnings (gated under the intro card; queued and flushed on first real input)
  const ws = (state === 'play' && W.def && W.warns) || [], now = new Set();
  for (const w of ws) { now.add(w.key); if (!warnKeys.has(w.key)) { warnKeys.set(w.key, animT); playOrQueueCue(((w.key || '').startsWith('v7_tele_') && v7AudioReady) ? null : 'warn', '⚠ ' + w.text, 2.5); } }
  for (const k of [...warnKeys.keys()]) if (!now.has(k)) warnKeys.delete(k);
  // (2) timed events
  const evs = W.def ? sundialEvents(W) : [];
  let next = null, gBest = 1e9, nextGo = null, gGo = 1e9;
  for (const e of evs) {
    // v6.1: the day cycles, so every window comes back: time to the event wraps through the night to the next day
    const g = (((eventFrac(e) * DAY - clockT) % CYCLE) + CYCLE) % CYCLE;
    if (state === 'play' && !isIntroHold() && e._last !== undefined && e._last < 30 && g > e._last + 1 && e.text) { if (!(e.v7Audio && v7AudioReady)) sfx(isGo(e) ? 'open' : 'tick'); flashHint(e.text + '.', 3); if (waiting && isGo(e)) { waiting = false; sunSkip = false; sunSkipInfo = { active: false, until: null, reason: 'window', atLamp: false, _rem: 0 }; flashHint(e.text + '. Foto stops waiting.', 3.5); } }
    e._last = g;
    if (g > 0 && g < gBest) { gBest = g; next = e; }
    if (isGo(e) && g > 0 && g < gGo) { gGo = g; nextGo = e; }
  }
  const inSec = next ? gBest / ts : null;
  if (next && inSec <= 3.2 && state === 'play' && !isIntroHold()) { const c = Math.ceil(inSec); if (c !== evTick) { evTick = c; if (!(next.v7Audio && v7AudioReady)) sfx('tick'); } } else evTick = -1;
  const el = $('evLine');
  const cardUp = isIntroHold() || cardVisible();
  if (cardUp) { el.textContent = ''; el.className = ''; }
  else if (ws.length) { el.textContent = '⚠ ' + ws[0].text; el.className = 'urgent'; }
  else if (next && next.text && inSec < 15) { el.textContent = `${next.text} in ${Math.ceil(inSec)} s`; el.className = inSec < 4 ? 'soon' : ''; }
  else if (nextGo && W.def && state === 'play') {
    // v6.2: always show the next opening window in mazes, including dusk/night
    const L = ctl();
    const gs = gGo / (waiting ? 12 : 1), lampTxt = waiting ? (sunSkip ? 'skipping ⏩' : 'waiting ⏩') : nearLamp(P.pos) ? `${L.actL} ${L.rest} to wait` : canNonLampSunSkip(false) ? `hold ${L.rest} to skip` : 'rest at the lamp to skip';
    el.textContent = `Next: ${(nextGo.text || nextGo.label || 'window').toLowerCase()} in ${gs >= 90 ? Math.round(gs / 60) + ' min' : Math.ceil(gs) + ' s'} · ${lampTxt}`; el.className = '';
  }
  else el.textContent = '';
  respawnT -= dt;
  for (const g of $('dialMarks').children) { const mf = +g.dataset.f; g.classList.toggle('pulse', Math.abs(mf - f) < 0.02 || (next && Math.abs(eventFrac(next) - mf) < 0.03 && inSec < 5)); }
  // (3) shade creep (throttled and coarsened on mobile/low)
  creepHintT -= dt; creepT -= dt;
  if (creepT <= 0) {
    const isHigh = quality === 'high';
    creepT = isHigh ? 0.25 : 0.6; creepCount = 0; creepOwn = false; v7EvilOwnNow = false;
    const pos = creepGeo.attributes.position, lead = 2.5 * ts, t1 = clockT + lead;
    if (state === 'play' && !isIntroHold() && !resting && clockT < DAY && t1 < DAY * 0.97) {
      creepPts.length = 0;
      const rings = isHigh ? [[1.3, 6], [2.5, 9], [3.8, 11], [5.2, 12], [7, 13], [9, 13]] : [[1.6, 5], [3.5, 6], [6.0, 7]];
      for (const [r, n] of rings) for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + r, x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
        let gy, ok;
        if (activeTerrain) {
          const th = activeTerrain.groundAt(x, z);
          gy = Math.max(th, findGround(x, z, th + 2.0));
          ok = Math.abs(gy - P.pos.y) < 5.5;
        } else {
          gy = findGround(x, z, P.pos.y + 1.5);
          ok = gy > P.pos.y - 3;
        }
        creepPts.push({ x, z, y: gy, ok });
      }
      const up0 = smooth(0.04, 0.14, sunDir.y), lt = (p) => W.def && W.def.light ? W.def.light(W, K, p) : 0;
      collectRayOcc(P.pos.x, P.pos.y + 0.5, P.pos.z, sunDir.x, sunDir.y, sunDir.z, 10.5, _creepOcc);
      for (const c of creepPts) if (c.ok) c.n = (_creepOcc.length ? transmitList(c.x, c.y + 0.5, c.z, _creepOcc) : 1) * up0;
      const own0 = Math.max(sunExposure(P.pos), lt(P.pos));
      const doorSolid = W.door ? W.door.solid : null;
      // V7 ENGINE
      const ev0 = (W.v7 && W.v7.light && W.v7.light.evil && W.v7.light.evil.effect === 'drain') ? W.v7.light.evilAt(P.pos) : 0;
      // /V7 ENGINE
      setSunAt(t1); if (W.def) W.def.apply(W, K, t1, true);
      const up1 = smooth(0.04, 0.14, sunDir.y);
      collectRayOcc(P.pos.x, P.pos.y + 0.5, P.pos.z, sunDir.x, sunDir.y, sunDir.z, 10.5, _creepOcc);
      for (const c of creepPts) if (c.ok) c.l = (_creepOcc.length ? transmitList(c.x, c.y + 0.5, c.z, _creepOcc) : 1) * up1;
      const own1 = Math.max(sunExposure(P.pos), lt(P.pos));
      // V7 ENGINE
      const ev1 = (W.v7 && W.v7.light && W.v7.light.evil && W.v7.light.evil.effect === 'drain') ? W.v7.light.evilAt(P.pos) : 0;
      // /V7 ENGINE
      setSunAt(clockT); if (W.def) W.def.apply(W, K, clockT, true);
      if (W.door && doorSolid !== null) W.door.on(doorSolid);
      creepPts.forEach((c, i) => { const on = c.ok && c.n > 0.5 && c.l < 0.26; if (on) creepCount++; pos.setXYZ(i, on ? c.x : 0, on ? c.y + 0.25 : -1e4, on ? c.z : 0); });
      for (let i = creepPts.length; i < CREEP_N; i++) pos.setXYZ(i, 0, -1e4, 0);
      creepOwn = !nearLamp(P.pos) && own0 > 0.62 && own1 < 0.26;
      // V7 ENGINE
      if (W.v7 && W.v7.light && W.v7.light.evil && W.v7.light.evil.effect === 'drain') {
        const evilOwn = !nearLamp(P.pos) && ev0 <= W.v7.light.evil.threshold && ev1 > W.v7.light.evil.threshold;
        if (evilOwn) { creepOwn = true; v7EvilOwnNow = true; W.v7.noteEvilCreep && W.v7.noteEvilCreep(lead / ts); }
        else if (W.v7.clearEvilCreep) W.v7.clearEvilCreep();
      }
      // /V7 ENGINE
    } else for (let i = 0; i < CREEP_N; i++) pos.setXYZ(i, 0, -1e4, 0);
    pos.needsUpdate = true;
    if (creepOwn && creepHintT <= 0) { creepHintT = 8; playOrQueueCue((v7EvilOwnNow && v7AudioReady) ? null : 'creep', 'The shade is creeping toward Foto: find the light!', 3); }
  }
  creepMat.opacity = 0.55 + 0.35 * Math.sin(animT * 9); creepMat.size = 1.25 + 0.35 * Math.sin(animT * 13);
  teleInfo = { warn: ws.length ? ws[0].key : null, next: next ? next.text : null, inSec, creep: creepCount, own: creepOwn };
}

const promptCtrl = new PromptController({ isTouchFn: () => !!(touch.isTouch || isTouch) });
const K = {
  THREE, V3, rr, rand, clamp, lerp, smooth, mesh, box, colBox, colCyl, occSph, lamp, giant, bridge, ramp, oakTree, birch, inst, shrooms,
  boxGeo, mergeGeos, withColor, leafCluster, fillCanopy, taperTube, grow, roots, canvasTex, noiseFill, M, mat, tex, leafD, leafL, glowTex,
  dTints, lTints, PLAT, BOXG, CYLG, shaftGeo, shaftMat, fogMat, sunDir, sunExposure, transmit, rayBox, raySph, setSunAt, embers, smoke, C,
  get root() { return root; }, get boxes() { return boxes; }, get occ() { return occ; }, get cyls() { return cyls; }, get lamps() { return lamps; }, get terrain() { return activeTerrain; },
  // MOBILE v6.2: levels.js branches on 'high' | 'low' only, so mobile uses the low-detail art path
  get P() { return P; }, get animT() { return animT; }, get DAY() { return DAY; }, get quality() { return quality === 'high' ? 'high' : 'low'; }, get rawQuality() { return quality; }, get camera() { return camera; },
  // /MOBILE v6.2
  flashHint: (t, s) => flashHint(t, s), nearLamp: p => nearLamp(p), sfx, nudge: (pos, dur, slow) => cameraNudge(pos, dur, slow),
  get ctl() { return ctl(); },
  dreamTex, dreamNormal, meadow: (...a) => meadow(...a),
  get lib() { return lib; }, get vines() { return vines; }, artInst, placeClone,
  get v7fx() { return v7fx; }, get v7EvilTint() { return v7EvilTint; },
  groundAt: (x, z) => activeTerrain ? activeTerrain.groundAt(x, z) : findGround(x, z, 1e6),
  normalAt: (x, z) => activeTerrain ? activeTerrain.normalAt(x, z) : { x: 0, y: 1, z: 0 },
  createTerrain,
  prompts: promptCtrl,
};
function buildWorld(i) {
  const def = LEVELS[i];
  const g = new THREE.Group(); g.name = def.id; g.visible = false; scene.add(g);
  const w = { id: i, def, group: g, boxes: [], cyls: [], ramps: [], occ: [], lamps: [], inter: [], sw: [], theme: null, terrain: null, terrainMesh: null,
    day: def.day, night: def.night, startF: def.startF, rules: def.rules, floorY: def.floorY ?? 0, killY: def.killY ?? -1e9 };
  const keep = [root, boxes, cyls, ramps, occ, lamps, activeTerrain];
  if (def.terrain) {
    w.terrain = createTerrain(def.terrain, def.origin || [0, 0], def.bounds || null);
    w.bounds = w.terrain.bounds.slice();
    w.floorSurface = w.terrain.surface;
  }
  useArrays(w);
  if (w.terrain && def.terrain?.mesh !== false) {
    w.terrainMesh = w.terrain.buildMesh(K, { quality });
    w.group.add(w.terrainMesh.group);
  }
  // V7 ENGINE
  if (!K.v7) K.v7 = { mazeWalls, evalMotion };
  if (!K.findGround) K.findGround = findGround;
  // /V7 ENGINE
  def.build(K, w);
  if (w.terrain && !w.terrainMesh && def.terrain?.mesh !== false) {
    activeTerrain = w.terrain;
    w.terrainMesh = w.terrain.buildMesh(K, { quality });
    w.group.add(w.terrainMesh.group);
    if (!w.bounds) w.bounds = w.terrain.bounds.slice();
  }
  // V7 ENGINE
  attachV7(K, w);
  // /V7 ENGINE
  flushBatches();
  // MOBILE v6.2
  applyMossSafety(w.group, quality, tex, THREE);
  if (quality !== 'high') for (const im of instMeshes.grass || []) im.count = Math.ceil(im.userData.full * MOBILE_PRESET.grassFraction);
  // /MOBILE v6.2
  [root, boxes, cyls, ramps, occ, lamps, activeTerrain] = keep;
  const th = def.theme;
  w.theme = { skyTop: new THREE.Color(th.skyTop), skyHor: new THREE.Color(th.skyHor), skyMix: th.skyMix ?? 0.6, fog: new THREE.Color(th.fog), fogMix: th.fogMix ?? 0.7,
    fogNear: th.fogNear ?? 40, fogFar: th.fogFar ?? 200, hemi: th.hemi ?? 1, sun: th.sun ?? 1 };
  return w;
}
// V7 ENGINE
const levelNames = LEGACY_MODE
  ? LEVELS.map((d, i) => i === 0 ? { name: 'Prologue: The Sunlit Vale', sub: 'The original journey to the Sun Beacon' } : i === 1 ? { name: `Tutorial: ${d.name}`, sub: d.sub } : { name: `${i - 1}. ${d.name}`, sub: d.sub })
  : LEVELS.map((d, i) => i === 0 ? { name: d.name, sub: d.sub } : i === 1 ? { name: `1. ${d.name}`, sub: /^Tutorial\b/i.test(d.sub) ? d.sub : `Tutorial · ${d.sub}` } : { name: `${i}. ${d.name}`, sub: d.sub });
// /V7 ENGINE
let solved = {}; try { solved = JSON.parse(localStorage.getItem('lumenSolved2') || '{}') || {}; } catch (e) {}   // v6: keyed by level id
let badges = {}; try { badges = JSON.parse(localStorage.getItem('lumenBadges2') || '{}') || {}; } catch (e) {}
const isSolved = i => !!solved[LEVELS[i].id];
const saveBadges = () => { try { localStorage.setItem('lumenBadges2', JSON.stringify(badges)); } catch (e) {} };
// V7 ENGINE
const firstUnsolved = () => { for (let i = 1; i < BASE_LEVEL_COUNT; i++) if (!isSolved(i)) return i; return 1; };
const MENU_ORDER = LEGACY_MODE
  ? [1, 0, ...LEVELS.map((d, i) => i).slice(2, BASE_LEVEL_COUNT)]   // the tutorial first, then the Vale prologue, then the mazes
  : LEVELS.map((d, i) => i).slice(1, BASE_LEVEL_COUNT);             // v7: 1. First Light .. 8. Rimeglass (Vale hidden)
// /V7 ENGINE
function enterWorld(i, opts = {}) {
  let w = worlds[i]; if (!w) w = worlds[i] = buildWorld(i);
  // v7.2.3: a world we leave must not keep lighting or grading the next one (its bad-sun light at 0, its violet shade reset)
  { const lv = W.v7, ev = lv && lv.evilSun; if (ev && ev.light) ev.light.intensity = 0; if (lv && lv.antiSun) { lv.antiSun.shade = 0; lv.antiSun.shadeTarget = 0; } }
  W.group.visible = false; W = w; useArrays(w); w.group.visible = true;
  if (w.v7 && w.v7.antiSun) { w.v7.antiSun.shade = 0; w.v7.antiSun.shadeTarget = 0; }
  DAY = w.day; NIGHT = w.night; CYCLE = DAY + NIGHT;
  const lt = params.get('lt');
  clockT = DAY * (w === W0 ? (params.has('t') ? parseFloat(params.get('t')) : 0.13) : (lt !== null ? parseFloat(lt) : w.startF));
  dayNum = 1; meter = 100; resting = false; waiting = false; sunSkip = false; shadeTime = 0; deaths = 0; playTime = 0; expSmooth = 1; shadeAmt = 0;
  deathCause = null; floorGloomT = 0; refillSfxT = 0; celT = 0; nudgeT = 0; nudgeSlowT = 0; lowWarnLatched = false; lastWarnLead = null; waterWadeHint = false; waterSplashArmed = true; waterFaceContact = false; lastGapTakeoff = null;
  sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 }; sunSkipHintLatched = false; skipDoneLatch = false; lampBeaconT = 0; lampBeacon.visible = false; lampPromptT = 0; lampHoldT = 0; spotSkipCache.wid = -1;
  queuedCues.clear(); queuedHint = null; hintTimer = 0; hintOverride = '';
  if (bloom) { const b = quality === 'mobile' ? MOBILE_PRESET.bloom : { strength: BLOOM_STR, threshold: BLOOM_THR }; bloom.strength = b.strength; bloom.threshold = b.threshold; }
  if (w.def) w.def.reset(w, K);
  // V7 ENGINE
  evilSmooth = 0; v7Status = 'sun'; v7PrevStatus = 'sun'; v7DrainPerSec = 0; v7LampRestPressed = false;
  w._rimeLit = false; w._goalReached = false;
  if (w._rimeCrystal && v7fx) v7fx.glow(w._rimeCrystal, 0.15);
  if (v7fx) {
    v7fx.setLamps(w.lamps, w.def ? w.def.start[0] : 0, w.def ? w.def.start[2] : 0);
    v7LampPosX = w.def ? w.def.start[0] : 0;
    v7LampPosZ = w.def ? w.def.start[2] : 0;
  }
  if (v7CounterSun) v7CounterSun.clearRoom();
  if (v7EvilTint) { v7EvilTint.uniforms.uEvilRect.value.w = 0; v7EvilTintAcc = 0; }
  if (ui.fill && ui.fill.parentElement) { ui.fill.parentElement.style.boxShadow = ''; ui.fill.parentElement.style.borderColor = ''; }
  checkpoint = w === W0 ? (lamps[0] || null) : (w.startLamp || null);
  // /V7 ENGINE
  warnKeys.clear(); evTick = -1; creepPts.length = 0; promptCtrl.clear();
  for (const e of (w.def ? sundialEvents(w) : [])) delete e._last;   // review #16: no stale event edge on re-entry
  const st = w.def ? w.def.start : [0, 0, -77, 0];
  const stY = (st[1] == null && w.terrain) ? w.terrain.groundAt(st[0], st[2]) : (w.terrain ? Math.max(st[1], w.terrain.groundAt(st[0], st[2])) : st[1]);
  P.pos.set(st[0], stY, st[2]); P.vel.set(0, 0, 0); P.face = st[3]; camYaw = st[3] + Math.PI; camPitch = 0.36;
  P.climbing = false; P.ground = true;
  const th = w.theme;
  scene.fog.near = th ? th.fogNear : 55; scene.fog.far = th ? th.fogFar : 230;
  camRay = null;
  camera.position.set(
    P.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
    Math.max(0.4, P.pos.y + 1.0 + Math.sin(camPitch) * camDist),
    P.pos.z + Math.cos(camYaw) * Math.cos(camPitch) * camDist
  );
  // sundial marks (the hours that matter in this maze)
  const g = $('dialMarks'); g.innerHTML = '';
  for (const m of (w.def ? w.marks || w.def.marks || [] : [])) {
    const a = Math.PI * m.f, x = 60 - 52 * Math.cos(a), y = 60 - 52 * Math.sin(a), x2 = 60 - 43 * Math.cos(a), y2 = 60 - 43 * Math.sin(a);
    const labelR = (m.labelR != null && isFinite(m.labelR)) ? m.labelR : 34;
    g.insertAdjacentHTML('beforeend', `<g class="mk" data-f="${m.f}"><line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${m.color}" stroke-width="2.5"/><text x="${60 - labelR * Math.cos(a)}" y="${60 - labelR * Math.sin(a) + 3}" fill="${m.color}" font-size="8" text-anchor="middle">${m.label || ''}</text></g>`);
  }
  $('dead').classList.add('hidden'); $('lvlDone').classList.add('hidden'); $('win').classList.add('hidden');
  if (state === 'levelwon' || state === 'won' || state === 'dead') state = 'play';
  if (w.def && !opts.noCard) {
    if (opts.short || seenCards.has(w.def.id)) showShortCard(w);
    else showCard(w);
  } else {
    hideToast(); hideCard(true); hideGoalCallout();
  }
  music.setWorld(worldAudioId(w));
  updateSky();
  updateTouchVisibility();
}
let cardT = 0, toastT = 0, goalCalloutT = 0, cardFullCount = 0, lastCardKind = null;
const seenCards = new Set();
function goalNameFor(w) {
  return w && w.def ? (w.def.goalName || 'Goal') : 'Sun Beacon';
}
function goalDistFor(w) {
  if (!w || w === W0) return Math.round(Math.hypot(P.pos.x - GOAL.x, P.pos.z - GOAL.z));
  if (w.goal) return Math.round(Math.hypot(P.pos.x - w.goal.x, P.pos.z - w.goal.z));
  return 0;
}
function goalCalloutText(w) {
  const name = goalNameFor(w);
  const d = goalDistFor(w);
  return d > 0 ? `✦ Goal: Reach the ${name} (${d} m)` : `✦ Goal: Reach the ${name}`;
}
function hideGoalCallout() {
  const el = $('goalCallout');
  if (el) el.classList.add('hidden');
  goalCalloutT = 0;
}
function showGoalCallout(w, dur = 6) {
  const el = $('goalCallout');
  if (!el || toastT > 0 || cardVisible()) return;
  el.textContent = goalCalloutText(w);
  el.classList.remove('hidden');
  el.style.opacity = 1;
  goalCalloutT = dur;
}
function hideToast() {
  const el = $('lvlToast');
  if (el) el.classList.add('hidden');
  toastT = 0;
}
function showShortCard(w) {
  hideCard(true);
  hideGoalCallout();
  const el = $('lvlToast');
  if (el) {
    const tag = LEGACY_MODE ? (w.id === 1 ? 'Tutorial' : `Level ${w.id - 1}`) : (w.id === 1 ? 'Level 1 · Tutorial' : `Level ${w.id}`);
    el.textContent = `${tag} · ${w.def.name}`;
    el.classList.remove('hidden');
    el.style.opacity = 1;
  }
  toastT = 1.6;
  lastCardKind = 'short';
}
// MOBILE v6.2
function showCard(w) {
  hideToast();
  hideGoalCallout();
  if (w.def) seenCards.add(w.def.id);
  cardFullCount++; lastCardKind = 'full';
  $('lvlCardN').textContent = LEGACY_MODE ? (w.id === 1 ? 'Tutorial' : `Level ${w.id - 1}`) : (w.id === 1 ? 'Level 1 · Tutorial' : `Level ${w.id}`);
  $('lvlCardT').textContent = w.def.name; $('lvlCardS').textContent = w.def.sub;
  const cg = $('lvlCardG'); if (cg) cg.textContent = goalCalloutText(w);
  $('lvlCardI').innerHTML = touch.rewriteHint(w.def.intro);
  const cp = $('lvlCardP'); if (cp) cp.textContent = (touch.isTouch || isTouch) ? 'Tap anywhere to begin' : 'Press any key to begin';
  $('lvlCard').classList.remove('hidden'); $('lvlCard').style.opacity = 1; cardT = 9;
  updateTouchVisibility();
}
// /MOBILE v6.2
function hideCard(silent = false) {
  const wasVisible = cardVisible();
  $('lvlCard').classList.add('hidden');
  cardT = 0;
  flushQueuedCues();
  updateTouchVisibility();
  if (!silent && wasVisible && state === 'play' && toastT <= 0) showGoalCallout(W);
}
function levelDone() {
  if (state !== 'play') return;
  hideGoalCallout();
  state = 'levelwon'; waiting = false; sunSkip = false; sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 }; document.exitPointerLock?.();
  const sid = W.def.id, rec = Math.round(playTime);
  solved[sid] = Math.min(solved[sid] || 1e9, rec); try { localStorage.setItem('lumenSolved2', JSON.stringify(solved)); } catch (e) {}
  const prev = badges[sid] || {};
  badges[sid] = { best: Math.min(prev.best ?? 1e9, rec), clean: !!(prev.clean || deaths === 0) };
  saveBadges();
  if (!W.def?.rimeLantern) sfx('chime');
  // V7 ENGINE
  if (W.def?.rimeLantern) W._rimeLit = true;
  W._goalReached = true;
  if (W.v7 && W.v7.onLevelDone) W.v7.onLevelDone();
  // /V7 ENGINE
  $('lvlDoneT').textContent = `${W.def.name} solved`;
  $('lvlDoneX').textContent = `${W.def.outro} (${fmtTime(playTime)}, ${deaths} time${deaths === 1 ? '' : 's'} gone dark)`;
  const bEl = $('lvlDoneBadges');
  if (bEl) {
    const bits = [`Best ${fmtTime(badges[sid].best)}`];
    if (deaths === 0) bits.push('Never went dark');
    else if (badges[sid].clean) bits.push('Never-went-dark earned');
    const L = ctl();
    bits.push(`${L.act} ${L.next} for the next level`);
    bEl.textContent = bits.join(' · ');
  }
  // V7 ENGINE
  const nx = W.id + 1 < BASE_LEVEL_COUNT ? W.id + 1 : (LEGACY_MODE ? 0 : 1);
  $('nextBtn').textContent = (LEGACY_MODE && nx === 0)
    ? 'Back to the Sunlit Vale'
    : (nx === 1 && W.id >= BASE_LEVEL_COUNT - 1 ? `Replay: ${LEVELS[1].name}` : `Next: ${LEVELS[nx].name}`);
  // /V7 ENGINE
  $('nextBtn').onclick = () => { $('lvlDone').classList.add('hidden'); startGame(nx); };
  $('lvlDone').classList.remove('hidden');
  updateTouchVisibility();
  emitCelebration(P.pos.x, P.pos.y, P.pos.z);
}
function nearestInter() {
  let best = null, bd = 1e9;
  for (const it of W.inter || []) { const d = Math.hypot(P.pos.x - it.pos.x, P.pos.z - it.pos.z); if (d < (it.r || 2.2) && Math.abs(P.pos.y - it.pos.y) < 2.2 && d < bd) { bd = d; best = it; } }
  return best;
}
function toggleLevelMenu() {
  const el = $('levels');
  if (!el.classList.contains('hidden')) {
    el.classList.add('hidden');
    if (state === 'paused') { state = 'play'; lockPointer(); }
    else if (state === 'levelwon') $('lvlDone').classList.remove('hidden');
    updateTouchVisibility();
    return;
  }   // review #10: closing the menu from the solved screen brings that screen back
  const list = $('levelList'); list.innerHTML = '';
  MENU_ORDER.forEach(i => { const n = levelNames[i];
    const b = document.createElement('button'); b.className = 'lvlBtn' + (W.id === i && state !== 'start' ? ' cur' : '');
    const bd = badges[LEVELS[i].id];
    const extra = i && isSolved(i) ? ` · best ${fmtTime(bd?.best ?? solved[LEVELS[i].id] ?? 0)}${bd?.clean ? ' · never went dark' : ''}` : '';
    b.innerHTML = `<span>${n.name}${i && isSolved(i) ? ' <i>✓</i>' : ''}</span><small>${n.sub}${extra}</small>`;
    b.onclick = e => { e.stopPropagation(); el.classList.add('hidden'); startGame(i); };
    list.appendChild(b);
  });
  if (state === 'play') { state = 'paused'; document.exitPointerLock?.(); }
  else if (state === 'dead') { document.exitPointerLock?.(); }
  el.classList.remove('hidden');
  el.scrollTop = 0;
  const pnl = el.querySelector('.panel');
  if (pnl) pnl.scrollTop = 0;
  list.scrollTop = 0;
  updateTouchVisibility();
}
$('lvlDoneLevels').addEventListener('click', e => { e.stopPropagation(); $('lvlDone').classList.add('hidden'); toggleLevelMenu(); });
$('levelsBtn').addEventListener('click', e => { e.stopPropagation(); toggleLevelMenu(); });
$('levelsClose').addEventListener('click', e => { e.stopPropagation(); toggleLevelMenu(); });
// MOBILE v6.2
Object.assign(mobileApi, {
  onBegin: () => { press('begin'); if (isIntroHold() && !isMenuOpen()) hideCard(); },
  onJump: () => {
    press('begin');
    if (isIntroHold() && !isMenuOpen()) { hideCard(); return; }
    if (state === 'levelwon' || (state === 'dead' && deadT > deadUiT() && !isMenuOpen())) press('confirm');
    else press('jump');
  },
  onRestDown: () => {
    press('begin');
    if (isIntroHold() && !isMenuOpen()) { hideCard(); return; }
    input.restHeld = true; // hold-E skip
  },
  onRestUp: (isTap) => {
    input.restHeld = false;
    if (isTap && state === 'play') press('rest');
  },
  onInteract: () => {
    press('begin');
    if (isIntroHold() && !isMenuOpen()) { hideCard(); return; }
    press('interact');
  },
  onSprintDown: () => {
    press('begin');
    if (isIntroHold() && !isMenuOpen()) hideCard();
    press('sprint');
  },
  onSprintUp: () => { release('sprint'); },
  onRestart: () => {
    press('begin');
    press('restart');
  },
  onMenu: () => { toggleLevelMenu(); },
  onQuality: () => { setQuality(nextQuality(quality)); },
  onHideCard: () => { press('begin'); hideCard(); },
  onTouchChange: () => {
    const qEl = $('qual'); if (qEl) qEl.textContent = qualityLabel(quality, isTouch || touch.isTouch);
    const cp = $('lvlCardP'); if (cp) cp.textContent = (touch.isTouch || isTouch) ? 'Tap anywhere to begin' : 'Press any key to begin';
    updateTouchVisibility();
  },
  getState: () => state,
  isCardVisible: () => !$('lvlCard').classList.contains('hidden'),
});
// /MOBILE v6.2

// ---------------------------------------------------------------- main update
const clock = new THREE.Clock();
let animT = 0;
function update(dt) {
  animT += dt; windU.value = animT;
  if (vines) vines.tick(animT);
  // V7 ENGINE
  if (v7fx) {
    v7fx.update(dt, camera);
    if (W.lamps && W.lamps.length > 8 && Math.hypot(P.pos.x - v7LampPosX, P.pos.z - v7LampPosZ) > 3) {
      v7fx.setLamps(W.lamps, P.pos.x, P.pos.z);
      v7LampPosX = P.pos.x; v7LampPosZ = P.pos.z;
    }
    if (v7EvilTint) {
      const evObj = W.v7 && W.v7.light && W.v7.light.evil;
      const evInWindow = !!(evObj && evObj.effect === 'drain' && (evObj.active || (W.v7.fx && W.v7.fx.evil && (clockT + 2.75) >= W.v7.fx.evil.windowSec[0] && clockT <= W.v7.fx.evil.windowSec[1])));
      v7EvilTint.uniforms.uEvilSoft.value = W.def && W.def.art && W.def.art.organicTint ? 1 : 0;   // Art: ragged violet burn (L1)
      if (evInWindow) {
        v7EvilTintAcc -= dt;
        if (v7EvilTintAcc <= 0) {
          v7EvilTintAcc = 0.22;
          const thr = W.v7.fx.evil.threshold ?? 0.5;
          v7EvilTint.update(P.pos.x, P.pos.z, (x, z, dtOff) => W.v7.expAt(x, z, clockT + dtOff).evil, { rows: 6, threshold: thr, lead: 2.75 });
        }
      } else if (v7EvilTint.uniforms.uEvilRect.value.w !== 0) {
        v7EvilTint.uniforms.uEvilRect.value.w = 0;
      }
    }
  }
  // /V7 ENGINE
  lodT += dt; if (lodT > 0.5) { lodT = 0; for (const g of lodGroups) if (g.userData.updateLOD) g.userData.updateLOD(camera); }
  // MOBILE v6.2
  touch.tick(dt);
  if (state !== 'paused') {
    const look = touch.consumeLook();
    camYaw -= look.dx * 0.006;
    camPitch = clamp(camPitch + look.dy * 0.005, -0.25, 1.25);
    if (look.zoom) camDist = clamp(camDist + look.zoom, 3, 16);
  } else touch.consumeLook();
  if (touch.jumpQueued) press('jump');
  if (touch.restQueued) press('rest');
  if (touch.interactQueued) press('interact');
  if (touch.restartQueued) press('restart');
  if (touch.hold.down) input.restHeld = true;
  // /MOBILE v6.2
  if (state === 'paused' || (state === 'dead' && isMenuOpen())) {
    endFrame();
    updateSky(); animate(0); return;
  }
  if (consume('restart') && W !== W0 && (state === 'play' || state === 'dead') && !isMenuOpen()) {
    enterWorld(W.id, { short: true });
    endFrame();
    touch.consume();
    return;
  }
  // l1-shade-fingers: a level cutscene (W.cine) freezes Foto, owns the camera, and any confirm / use / jump skips it
  const cineOn = !!(W.cine && W.cine.active);
  if (cineOn && (consume('confirm') | consume('interact') | consume('jump') | consume('rest'))) { W.cine.skip = true; input.restHeld = false; }
  if (consume('confirm')) {
    if (state === 'levelwon') { goNextLevel(); endFrame(); return; }
    if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) respawn();
  }
  if (cardT > 0 && state === 'play') { cardT -= dt; $('lvlCard').style.opacity = clamp(cardT / 1.2, 0, 1); if (cardT <= 0) hideCard(); }
  if (toastT > 0 && state === 'play') { toastT -= dt; const el = $('lvlToast'); if (el) el.style.opacity = clamp(toastT / 0.4, 0, 1); if (toastT <= 0) hideToast(); }
  if (goalCalloutT > 0 && state === 'play') { goalCalloutT -= dt; const el = $('goalCallout'); if (el) el.style.opacity = clamp(goalCalloutT / 0.6, 0, 1); if (goalCalloutT <= 0) hideGoalCallout(); }
  const introHold = isIntroHold();
  if (!introHold) flushQueuedCues();
  if (nudgeSlowT > 0) nudgeSlowT = Math.max(0, nudgeSlowT - dt);
  const simDt = nudgeSlowT > 0 ? dt * 0.45 : dt;
  const timeScale = resting ? 45 : waiting ? 12 : 1;
  if (state !== 'won' && state !== 'levelwon' && !introHold) {
    clockT += simDt * timeScale;
    if (clockT >= CYCLE) { clockT -= CYCLE; dayNum++; }
    if (resting && clockT >= DAY) restNight = true;   // review #2: a rest begun in the afternoon lasts through the night
    if (resting && restNight && clockT < DAY && clockT > DAY * 0.1) { resting = false; flashHint('Dawn. The light returns.', 3); }
  }
  const sky = updateSky();
  if (waiting && (moveInput() || state !== 'play')) {
    if (sunSkip) stopSunSkip('moved', 'Foto stops waiting.', false);
    else { waiting = false; sunSkip = false; flashHint('Foto stops waiting.', 1.2); }
  }
  if (waiting) { P.vel.x = 0; P.vel.z = 0; }
  const nearInterNow = (state === 'play' && !introHold) ? nearestInter() : null;
  const doInteract = state === 'play' && !introHold && !cineOn && (consume('interact') || (nearInterNow && !nearLamp(P.pos) && consume('rest')));
  if (doInteract && nearInterNow) { const it = nearInterNow; it.use(); if (it.say) flashHint(it.say(), 2.5); if (it.sfx !== 'none') sfx(it.sfx || 'use'); cameraNudge(it.nudgePos || it.pos, 0.85, 0.25); for (let i = 0; i < 26; i++) { const a = rand() * 6.28, sp = rr(0.8, 2.6); embers.emit(it.pos.x, it.pos.y + 1.2, it.pos.z, Math.cos(a) * sp, rr(1, 3), Math.sin(a) * sp, rr(0.4, 0.9), 0.08, 0.02, 1, C(3, 2.4, 1), C(2.6, 1.6, 0.6)); } }
  promptCtrl.tick(dt, state !== 'play' || introHold || isMenuOpen() || cineOn);   // l1-shade-fingers: lesson cards wait out the cutscene
  if (W.def) W.def.tick(W, K, introHold ? 0 : simDt, clockT, introHold ? 0 : dt);
  if (state === 'play' && !introHold && !resting && !waiting && !cineOn) updatePlayer(simDt);
  else if (cineOn) { P.vel.x = 0; P.vel.z = 0; }
  if (waterSplashT > 0) waterSplashT = Math.max(0, waterSplashT - (introHold ? 0 : simDt));
  if (!waterFaceContact) waterSplashArmed = true;
  waterFaceContact = false;

  const lampNear = nearLamp(P.pos);
  // V7 ENGINE
  const v7LightInfo = (!lampNear && W.v7 && W.v7.lightInfoAt) ? W.v7.lightInfoAt(P.pos, clockT) : null;
  const v7SafeLight = !!(v7LightInfo && v7LightInfo.safe);
  let v7Zone = (!lampNear && !v7SafeLight && W.v7 && W.v7.zoneAt) ? W.v7.zoneAt(P.pos, clockT, W.sw) : null;
  // l1-shade-fingers: Stile cutscene + linger hands. The live hit is the same triangle list the fingers mesh draws.
  // One message at a time at the Stile: the lamp card first, then (after ~0.5 s of clear screen) the cutscene with its
  // own line, then (after another clear gap) the shade line. Lamp hints and wait prompts stay hidden until it is over.
  if (W.cine && state === 'play' && !introHold) {
    const cineCan = !W.cine.done && !W.cine.active && CINE_OK && W.cine.enabled !== false;
    if (cineCan && ((lampNear && lampNear.name === W.cine.lamp) || (W.def && W.def.origin && P.pos.z - W.def.origin[1] > 84 && P.pos.z - W.def.origin[1] < 90))) W.cine.pending = true;
    if (cineCan && W.cine.pending) {
      W.cine.clearT = (promptCtrl.state || cardVisible()) ? 0 : (W.cine.clearT || 0) + dt;
      if (W.cine.clearT >= 0.5) W.cine.start();
    }
    W.cine.tick(dt);
    const po = W.cine.post;
    if (po && !W.cine.active) {
      if (!po.shown) {
        if (po.t === 0) hintTimer = 0;   // the cutscene line (if still up after a skip) clears first
        po.t = (promptCtrl.state || cardVisible()) ? 1e-6 : po.t + dt;
        if (po.t >= 0.5) { po.shown = true; flashHint(W.cine.shadeLine, 5); }
      } else if (hintTimer <= 0) W.cine.post = null;
    }
  }
  if (W.fingers) {
    const lzF = P.pos.z - ((W.def && W.def.origin) ? W.def.origin[1] : 0);
    const armNow = (W.cine && W.cine.done) || (!(W.cine && CINE_OK && W.cine.enabled !== false) && lzF > 84);
    // Tendrils start only after the bad sun has appeared (Paul, Dec 3): ev.active, and a parked
    // antiSun (post-win keepHorizon) counts as not appeared. Not sky.isDay — daytime is true
    // while the evil sun can still be down (outside the L1 window [0.24, 0.96], or motion i = 0).
    const ev = W.v7 && W.v7.evilSun;
    const evilUp = !!(ev && ev.active && !(W.v7.antiSun && W.v7.antiSun.parked));
    W.fingers.tick(introHold ? 0 : simDt, P, {
      alive: state === 'play' && !introHold && !(W.cine && W.cine.active), lamp: !!lampNear, resting: resting || waiting,
      evilUp, arm: armNow,
      onStir: (s, first) => { if (first) flashHint('The shade is reaching for Foto. Keep moving!', 3); callAudioHook('onShadeFinger', 'stir', fingerPan(s)); },
      onClose: (s) => { callAudioHook('onShadeFinger', 'close', fingerPan(s)); },
      onRelease: (s) => { callAudioHook('onShadeFinger', 'release', fingerPan(s)); },
    });
    if (!v7Zone && !lampNear && !v7SafeLight && state === 'play') {
      const fid = W.fingers.dynHitWorld(P.pos.x, P.pos.z);
      if (fid) v7Zone = { hit: 'shade', staticWall: false, zoneId: 'fingers:' + fid };
    }
  }
  const v7Ecl = !!(W.v7 && W.v7.eclipseAt && W.v7.eclipseAt(clockT));
  let v7Sun = sunExposure(P.pos) * (W.v7 && W.v7.light ? W.v7.light.goodIntensity : 1);
  if (v7Ecl) v7Sun = Math.min(v7Sun, W.v7.eclipseCap ?? 0.55);
  if (v7Zone && v7Zone.hit === 'shade') v7Sun = 0;
  let e = Math.max(v7Sun, v7LightInfo ? v7LightInfo.value : 0, W.def && W.def.light ? W.def.light(W, K, P.pos) : 0);
  // /V7 ENGINE
  expSmooth += (e - expSmooth) * Math.min(1, dt * 8);
  status = lampNear ? 'lamp' : expSmooth > 0.62 ? 'sun' : expSmooth > 0.26 ? 'dapple' : 'shade';
  // V7 ENGINE
  if (v7Ecl && !lampNear && status === 'sun') status = 'dapple';
  if (v7Zone && !lampNear) {
    if (v7Zone.hit === 'wall' || (v7Zone.hit === 'shade' && e <= 0.26)) status = 'shade';
  }
  const v7PreMeter = meter;
  // /V7 ENGINE
  if (lampPromptT > 0) lampPromptT = Math.max(0, lampPromptT - dt);
  if (waiting && sunSkip) {
    sunSkipInfo._rem -= simDt * timeScale;
    if (sunSkipInfo.atLamp) {
      lampHoldT += dt;
      // C-P4(a): skip started at a lamp continues through shade/night like lamp wait, until next window - 3 s
      if (!lampNear) stopSunSkip('moved', 'Foto stops waiting.', false);
      else if (nextGoGap() <= 3 || sunSkipInfo._rem <= 0) stopSunSkip('window', 'The next window is close. Foto stops waiting.', false);
      else if (!restIsHeld()) {
        if (!isTouch && lampHoldT < 0.25 && lampSkipFromTap) {
          sunSkip = false;
          sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
        } else {
          stopSunSkip('released', null, false);
        }
      }
    } else {
      if (status === 'shade' || meter < 50) stopSunSkip(meter < 50 ? 'meter' : 'shade', null, true);
      else if (nextGoGap() <= 3 || sunSkipInfo._rem <= 0) stopSunSkip('window', 'The next window is close. Foto stops waiting.', false);
      else if (!restIsHeld() && !isTouch) stopSunSkip('released', null, false);
    }
  } else if (waiting && !lampNear && !(v7SafeLight && v7LightInfo && v7LightInfo.value > 0.62)) waiting = false;
  if (state === 'play' && !introHold && !cineOn) {
    refillSfxT = Math.max(0, refillSfxT - simDt);
    const inGoalNow = !!(W.inGoalGlow && W.inGoalGlow(P.pos));
    const onCanopyFloor = W.def?.id === 'elder-canopy' && P.pos.y < 2.0 && !P.climbing && !lampNear && !resting;
    const baseDrainCtx = { lampNear, resting, inGoal: inGoalNow, onCanopyFloor, status, isDay: sky.isDay, enteredWall: false };
    const baseDrainRate = currentDrainRate(baseDrainCtx);
    if (onCanopyFloor) {
      floorGloomT += simDt;
      meter -= baseDrainRate * simDt;
    } else {
      floorGloomT = 0;
      if (lampNear) {
        const prevM = meter;
        meter = Math.min(100, meter + 40 * simDt);
        if (meter > prevM + 0.01 && prevM < 99.5 && refillSfxT <= 0) { refillSfxT = 0.38; sfx.refill(meter / 100); }
        if (checkpoint !== lampNear) { checkpoint = lampNear; const L = ctl(); if (!stileSeqOwns(lampNear)) flashHint(`${lampNear.name}: Foto will rekindle here.${W === W0 ? '' : ` ${L.act} ${L.rest} to wait for the sun to move.`}`, 3.5); }
      } else if (status === 'sun' && sky.isDay) meter = Math.min(100, meter + W.rules.sun * simDt);
      else if (baseDrainRate > 0) meter -= baseDrainRate * simDt;
    }
    // V7 ENGINE
    v7PrevStatus = v7Status;
    let v7EvilDraining = false;
    v7DrainPerSec = 0;
    if (W.v7 && !lampNear && !resting && !onCanopyFloor) {
      let baseRate = (status === 'sun' && sky.isDay) ? W.rules.sun : (status === 'dapple' && sky.isDay) ? -W.rules.dapple : -(sky.isDay ? W.rules.shade : W.rules.night);
      if (v7SafeLight) {
        baseRate = v7LightInfo.rate != null ? v7LightInfo.rate : (v7LightInfo.value > 0.62 ? W.rules.sun : v7LightInfo.value > 0.26 ? -W.rules.dapple : -(sky.isDay ? W.rules.shade : W.rules.night));
        meter = Math.min(100, v7PreMeter + baseRate * simDt);
        status = v7LightInfo.value > 0.62 ? 'sun' : v7LightInfo.value > 0.26 ? 'dapple' : 'shade';
      } else if (v7Zone && v7Zone.hit === 'wall') {
        baseRate = -(v7Zone.rate ?? W.rules.wall ?? 50);
        meter = v7PreMeter + baseRate * simDt;
        status = 'shade';
      } else if (v7LightInfo && v7LightInfo.rate != null && v7LightInfo.value >= e - 1e-6) {
        baseRate = v7LightInfo.rate;
        meter = Math.min(100, v7PreMeter + baseRate * simDt);
      }
      let ex = 0;
      if (W.v7.light) {
        const ev = W.v7.light.evilAt(P.pos);
        evilSmooth += (ev - evilSmooth) * Math.min(1, dt * 8);
        ex = W.v7.light.rateExtra(evilSmooth);
        if (ex < 0) {
          v7EvilDraining = true;
          const net = W.rules.sun + ex;
          if (status === 'sun' && sky.isDay && meter >= 100) meter = Math.min(100, 100 + net * simDt);
          else meter += ex * simDt;
          if (status === 'sun' && net < 0) status = 'shade';
        }
      } else evilSmooth = 0;
      v7DrainPerSec = inGoalNow ? 0 : Math.max(0, -(baseRate + ex));
    } else evilSmooth = 0;
    v7Status = !W.v7 ? status : lampNear ? 'lamp' : (v7Zone && v7Zone.hit === 'wall') ? 'umbral' : v7EvilDraining ? 'burning' : status;
    if (W.v7 && v7Status === 'burning' && v7PrevStatus !== 'burning' && !v7AudioReady) sfx('burn');
    const v7InWall = !!(W.v7 && v7Status === 'umbral');
    const v7EnteredWall = v7InWall && v7PrevStatus !== 'umbral';
    // /V7 ENGINE
    shadeTime = (status === 'shade' || onCanopyFloor) ? shadeTime + simDt : 0;
    if (resting) meter = 100;
    // C-P5 / V7 ENGINE: ONE unified time-based low-light warning path (<= 4 s to dark at current total drain incl. evil + zones), once per episode, intro-card gated
    const drainCtx = { lampNear, resting, inGoal: inGoalNow, onCanopyFloor, status, isDay: sky.isDay, enteredWall: v7EnteredWall, v7DrainPerSec: W.v7 ? v7DrainPerSec : null };
    const drainRate = currentDrainRate(drainCtx);
    const ttd = drainRate > 0 ? meter / drainRate : Infinity;
    if (!inGoalNow && !lampNear && !resting && lowLightWarn(meter, drainRate, { ...drainCtx, latched: lowWarnLatched })) {
      lowWarnLatched = true; lastWarnLead = isFinite(ttd) ? +ttd.toFixed(2) : 0; if (!(W.v7 && v7AudioReady)) sfx('warn');   // v7: setTimeToDark's heartbeat is the warning
    } else if (lampNear || inGoalNow || resting || (!v7InWall && (drainRate <= 0 || ttd > 5.5))) {
      lowWarnLatched = false;
    }
    // C-P3: Canopy floor drains at 2x shade rate; death only when meter empties (no timed floorGloomT kill)
    if (onCanopyFloor && meter <= 0) die('fell');
    else if (meter <= 0) die(sky.isDay ? 'shade' : 'night');
    if (P.pos.y < W.killY) die('fell');
    if (!restIsHeld()) { sunSkipHintLatched = false; skipDoneLatch = false; }
    const restTap = consume('rest');
    if (W === W0) {
      const canRest = lampNear && (!sky.isDay || sky.f > 0.6);
      if (canRest && restTap && !resting) { resting = true; restNight = clockT >= DAY; sfx('lamp-rest'); flashHint('Foto rests by the lamp until dawn...', 4); }
      else if (lampNear && restTap && !canRest && !resting) { flashHint('Foto can rest here from late afternoon.', 3); }
    } else if (lampNear) {
      if (waiting && !sunSkip && restTap) {
        waiting = false; sunSkip = false;
        sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
        flashHint('Foto stops waiting.', 2.5);
      } else if (!waiting && !skipDoneLatch && restIsHeld() && nextGoGap() > 3) {
        // C-P4(a): holding Rest at a lamp skips through shade/night until next window - 3 s
        const gap = nextGoGap(), winDt = Math.max(0, gap - 3);
        waiting = true; sunSkip = true; lampHoldT = 0; lampSkipFromTap = !!restTap;
        P.vel.x = 0; P.vel.z = 0;
        sunSkipInfo = { active: true, until: +((clockT + winDt) % CYCLE).toFixed(2), reason: 'lamp', atLamp: true, _rem: winDt };
        flashHint('Skipping at the lamp to the next sun window. Foto will stop 3 seconds before it opens.', 3);
      } else if (!waiting && restTap) {
        waiting = true; sunSkip = false; P.vel.x = 0; P.vel.z = 0;
        sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
        const L = ctl();
        flashHint(`Foto waits by the lamp: time flows faster. Move or ${L.actL} ${L.rest} to stop.`, 2.5);
      }
    } else if (W !== W0 && !lampNear && nextGoGap() > 3 && !skipDoneLatch && (restIsHeld() || restTap) && !waiting) {
      // C-P4(b): non-lamp skip offered/started ONLY if 1 s forward scan shows spot stays sun until next window - 3 s
      if (canNonLampSunSkip(true)) {
        const gap = nextGoGap(), winDt = Math.max(0, gap - 3);
        waiting = true; sunSkip = true; P.vel.x = 0; P.vel.z = 0;
        sunSkipInfo = { active: true, until: +((clockT + winDt) % CYCLE).toFixed(2), reason: 'window', atLamp: false, _rem: winDt };
        flashHint('Skipping to the next sun window. Foto will stop 3 seconds before it opens.', 3);
      } else if (!sunSkipHintLatched) {
        sunSkipHintLatched = true;
        lampPromptT = 5.5;
        const l = nearestLampTo(P.pos);
        stopSunSkip('shade', l ? `Rest at the ${l.name} (${lampDirText(l)}) to skip.` : 'Rest at the lamp to skip.', true);
      }
    }
    // V7 ENGINE
    v7LampRestPressed = !!(lampNear && restTap && (waiting || resting));
    // /V7 ENGINE
    if (W === W0 && Math.hypot(P.pos.x - GOAL.x, P.pos.z - GOAL.z) < 3.4) win();
    if (W !== W0 && W.goal && Math.hypot(P.pos.x - W.goal.x, P.pos.z - W.goal.z) < W.goal.r && Math.abs(P.pos.y - W.goal.y) < 2.5) levelDone();
    if (W !== W0) { /* per-level hints come from levels.js */ }
    else if (!seenRuins && P.pos.z > 60) { seenRuins = true; flashHint('The Sunken Ruins. Light reaches different corridors as the sun moves: wait in a bright spot if you must.', 7); }
    if (W === W0 && !seenFallen && P.pos.z > 19 && P.pos.z < 24 && P.pos.y > 6 && P.pos.x > 9) { seenFallen = true; flashHint('The bridge ahead has fallen. Drop down, cross quickly, and climb the next glowing trunk.', 6); }
    playTime += simDt;
  }
  if (state === 'dead' && !isMenuOpen()) {
    deadT += dt;
    if (deadT > deadUiT() && $('dead').classList.contains('hidden')) {
      $('dead').classList.remove('hidden');
      if (W === W0) document.exitPointerLock?.();
      updateTouchVisibility();
    }
    if (deadT > (W !== W0 ? MAZE_DEATH_T : 7)) respawn();
  }
  endFrame();
  // MOBILE v6.2
  touch.consume();
  // /MOBILE v6.2
  // shade amount drives smoke, glow and grading
  const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
  const floorShade = floorGloomT > 0 ? clamp(0.35 + floorGloomT / 3.0, 0, 1) : 0;
  const targetShade = state === 'dead' ? 1 : (introHold || inGoal || status === 'lamp' || resting) ? 0 : Math.max(clamp((0.62 - expSmooth) / 0.5, 0, 1), creepOwn ? 0.28 : 0, floorShade);   // v6: the music and glow dip a little when shade is about to reach Foto
  shadeAmt += (targetShade - shadeAmt) * Math.min(1, dt * 4);
  audioShade += (targetShade - audioShade) * Math.min(1, dt * 9);   // faster than the visual shade so the music reacts within ~1 s
  music.update(sky.dayAmt, audioShade, 1 - clamp(meter / 100, 0, 1), state);
  // V7 ENGINE
  if (W.v7 && W.v7.updateAudio) {
    W.v7.updateAudio({
      dt: simDt, animT, t: clockT, state, introHold, lampNear, resting, waiting, sunSkip,
      inGoal, meter, drainPerSec: (state === 'play' && !introHold) ? v7DrainPerSec : 0,
      v7Status, sw: W.sw, lampRestPressed: v7LampRestPressed,
    });
    v7LampRestPressed = false;
  }
  // /V7 ENGINE
  if (celT > 0) {
    celT = Math.max(0, celT - dt);
    if (celT > 0.25 && rand() < dt * 28) {
      const a = rand() * 6.28, sp = rr(0.4, 2.2);
      embers.emit(P.pos.x, P.pos.y + 0.9, P.pos.z, Math.cos(a) * sp, rr(1.2, 3.2), Math.sin(a) * sp, rr(0.7, 1.4), 0.11, 0.02, 0.95, C(3, 2.5, 1.1), C(1.2, 2.4, 2.8));
    }
  }
  if (bloom) { const base = quality === 'mobile' ? MOBILE_PRESET.bloom.strength : BLOOM_STR; bloom.strength = base + (celT > 0 ? 0.5 * Math.sin(clamp(celT / 1.6, 0, 1) * Math.PI) : 0); }
  updateParticles(dt, sky);
  if (W === W0) updateShafts(dt, sky.dayAmt);
  updateTelegraphs(dt, sky);
  hudDt = dt; updateHUD(sky, lampNear);
  // V7 ENGINE
  if (W.v7 && W.v7.postHUD) W.v7.postHUD({ ui, status: v7Status, state, deathCause, meterEl: ui.fill.parentElement, inGoal });
  // /V7 ENGINE
  animate(dt);
  landSq = Math.max(0, landSq - dt * 5);
  const celPunch = celT > 0 ? Math.sin((1.6 - celT) * Math.PI * 5) * 0.14 * clamp(celT / 1.2, 0, 1) : 0;
  player.scale.set(1 + 0.14 * landSq - celPunch * 0.6, 1 - 0.22 * landSq + celPunch, 1 + 0.14 * landSq - celPunch * 0.6);
}

function updatePlayer(dt) {
  let ix = 0, iz = 0;
  if (keys.KeyW || keys.ArrowUp) iz += 1;
  if (keys.KeyS || keys.ArrowDown) iz -= 1;
  if (keys.KeyA || keys.ArrowLeft) ix -= 1;
  if (keys.KeyD || keys.ArrowRight) ix += 1;
  ix += touchMove.x; iz -= touchMove.y;
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  const my = CAPTURE && driveYaw !== null ? driveYaw : camYaw;
  const fx = -Math.sin(my), fz = -Math.cos(my), rx = Math.cos(my), rz = -Math.sin(my);
  const wx = fx * iz + rx * ix, wz = fz * iz + rz * ix;
  let speed = (keys.ShiftLeft || keys.ShiftRight || held('sprint')) ? 9 : 5.6;
  // V7 ENGINE
  if (W.v7 && W.v7.speedMul) speed *= W.v7.speedMul(P.pos, clockT, W.sw);
  // /V7 ENGINE
  const k = 1 - Math.exp(-dt * (P.ground ? 14 : 4));
  P.vel.x += (wx * speed - P.vel.x) * k; P.vel.z += (wz * speed - P.vel.z) * k;
  if (Math.hypot(wx, wz) > 0.1) { const tf = Math.atan2(wx, wz); let d = tf - P.face; d = Math.atan2(Math.sin(d), Math.cos(d)); P.face += d * Math.min(1, dt * 12); }
  P.climbing = false;
  if (P.touchClimb && il > 0.3) {
    const c = P.touchClimb; const tx = c.x - P.pos.x, tz = c.z - P.pos.z, tl = Math.hypot(tx, tz);
    if ((tx * wx + tz * wz) / tl > 0.3 && P.pos.y < c.climbTop - 0.3) { P.climbing = true; P.vel.y = 4.4; P.jumps = 0; }
  }
  P.coyote = P.ground ? 0.12 : P.coyote - dt;
  if (consume('jump')) {
    if (P.ground || P.coyote > 0 || P.climbing) { P.vel.y = 8.2; P.jumps = 1; P.ground = false; P.coyote = 0; sfx('jump'); }
    else if (P.jumps < 2) { P.vel.y = 7.4; P.jumps = 2; sfx('jump', { rate: 1.2 }); for (let i = 0; i < 12; i++) embers.emit(P.pos.x, P.pos.y + 0.2, P.pos.z, rr(-1.5, 1.5), rr(-1, 0), rr(-1.5, 1.5), 0.5, 0.07, 0.01, 0.8, C(1.2, 2.6, 2.8), C(0.3, 0.8, 1)); }
  }
  if (!P.climbing) P.vel.y -= 24 * dt;
  P.vel.y = Math.max(P.vel.y, -30);
  const sub = 2, h = dt / sub;
  const stepH = activeTerrain ? activeTerrain.stepHeight : STEP;
  for (let i = 0; i < sub; i++) {
    const prevX = P.pos.x, prevY = P.pos.y, prevZ = P.pos.z, wasGround = P.ground;
    P.pos.x += P.vel.x * h; P.pos.z += P.vel.z * h;
    resolveWalls();
    if (activeTerrain) {
      activeTerrain.resolvePlayer(P, prevX, prevY, prevZ, h, findBoxRampGround);
      resolveWalls();
    }
    const ny = P.pos.y + P.vel.y * h;
    const g = findGround(P.pos.x, P.pos.z, P.pos.y + stepH);
    const thFloor = activeTerrain ? activeTerrain.groundAt(P.pos.x, P.pos.z) : -1e9;
    if (P.vel.y <= 0 && ny <= g) { if (!P.ground && P.vel.y < -6) { landSq = Math.min(1, -P.vel.y / 16); sfx('land'); } P.pos.y = g; P.vel.y = 0; P.ground = true; P.jumps = 0; }
    else if (activeTerrain && wasGround && P.vel.y <= 0 && ny > g && (P.pos.y - g) <= 0.28 && (P.pos.y - g) >= -stepH) {
      P.pos.y = g; P.vel.y = 0; P.ground = true; P.jumps = 0;
    } else {
      let y2 = ny;
      if (P.vel.y > 0) for (const b of boxes) {
        if (b.gap || b.thin || b.y0 < P.pos.y + P.h - 0.05 || b.y0 > y2 + P.h) continue;
        const px = P.pos.x - b.x, pz = P.pos.z - b.z, lx = b.c * px - b.s * pz, lz = b.s * px + b.c * pz;
        if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) { y2 = b.y0 - P.h; P.vel.y = 0; }
      }
      if (activeTerrain && y2 < thFloor) { y2 = thFloor; if (P.vel.y < 0) P.vel.y = 0; }
      P.pos.y = y2; P.ground = P.vel.y <= 0 && Math.abs(P.pos.y - g) < 0.02;
    }
    resolveGapLanding();
  }
}

let emberAcc = 0, smokeAcc = 0, ambAcc = 0;
const pollenC = [C(1.6, 1.1, 1.4), C(1.2, 1.1, 1.8), C(1.7, 1.5, 0.9), C(1.0, 1.6, 1.5)];
function updateParticles(dt, sky) {
  // Foto smolders in the shade: embers + ash-smoke off his skin
  if (state === 'play' && shadeAmt > 0.15) {
    emberAcc += dt * shadeAmt * 55; smokeAcc += dt * shadeAmt * 34;
    const c = fotoCore(), cx = c.x, cy = c.y, cz = c.z;   // emit from Foto's torso bone so ash follows him in every pose
    while (emberAcc > 1) { emberAcc--; const a = rand() * 6.28; embers.emit(cx + Math.cos(a) * 0.25, cy + rr(-0.3, 0.3), cz + Math.sin(a) * 0.25, Math.cos(a) * 0.4 + P.vel.x * 0.2, rr(0.5, 1.6), Math.sin(a) * 0.4 + P.vel.z * 0.2, rr(0.6, 1.5), rr(0.07, 0.13), 0.02, 1, emberA, emberB); }
    while (smokeAcc > 1) { smokeAcc--; const a = rand() * 6.28; smoke.emit(cx + Math.cos(a) * 0.2, cy + rr(-0.25, 0.35), cz + Math.sin(a) * 0.2, rr(-0.2, 0.2) + P.vel.x * 0.15, rr(0.4, 1.0), rr(-0.2, 0.2) + P.vel.z * 0.15, rr(1.4, 2.6), 0.25, rr(1.0, 1.7), 0.45 + 0.3 * shadeAmt, smokeA, smokeB); }
  }
  embers.update(dt, 0.6, 0.8, 0.4);
  smoke.update(dt, 0.25, 0.6, 0.25);
  // ambient: golden motes by day, fireflies at dusk/night
  const night = 1 - sky.dayAmt;
  ambAcc += dt * (quality === 'high' ? 60 : 25);
  while (ambAcc > 1) {
    ambAcc--;
    const a = rand() * 6.28, d = rr(2, 22), x = camera.position.x + Math.cos(a) * d, z = camera.position.z + Math.sin(a) * d;
    const by = W === W0 ? 0 : P.pos.y - 0.5;   // v6.1: motes follow Foto's height (isles, canopy)
    if (rand() < night * 0.9 + 0.1 * (z > -20 ? 1 : 0)) ambient.emit(x, by + rr(0.3, 3.5), z, rr(-0.3, 0.3), rr(-0.1, 0.2), rr(-0.3, 0.3), rr(1.5, 3.5), 0.12, 0.1, 1, ffC[Math.floor(rand() * 3)]);
    else if (rand() < 0.35) ambient.emit(x, P.pos.y + rr(0.2, 5), z, rr(-0.2, 0.2), rr(0.0, 0.12), rr(-0.2, 0.2), rr(5, 9), rr(0.06, 0.1), 0.05, 0.6 * sky.dayAmt, pollenC[Math.floor(rand() * pollenC.length)]);   // v6.1: drifting pastel pollen
    else ambient.emit(x, P.pos.y + rr(0.2, 6), z, rr(-0.15, 0.15), rr(-0.05, 0.08), rr(-0.15, 0.15), rr(4, 8), 0.05, 0.05, 0.55 * sky.dayAmt, moteC);
  }
  ambient.update(dt, 0, 0, 0.3);
}

function updateHUD(sky, lampNear) {
  // l1-shade-fingers: a clean cutscene frame: HUD and touch controls hide, only the skip prompt (and the cutscene line) stay
  const cineNow = !!(W.cine && W.cine.active && state === 'play');
  if (document.body.classList.contains('cine-on') !== cineNow) {
    document.body.classList.toggle('cine-on', cineNow);
    if (cineNow) { touch.clear(); release('sprint'); release('restHeld'); }
    updateTouchVisibility();
  }
  ui.fill.style.width = clamp(meter, 0, 100).toFixed(1) + '%';
  ui.fill.style.background = meter < 30 ? 'linear-gradient(90deg,#8a5cc8,#ff9a70)' : '';
  const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
  const hudStatus = inGoal ? 'sun' : status;
  const S = { sun: ['☀ SUNLIGHT', '#ffd34d'], dapple: ['❋ DAPPLED LIGHT', '#b9f27a'], shade: ['☾ DEEP SHADE', '#c58cff'], lamp: ['✦ LAMPLIGHT', '#ffb35c'] }[hudStatus];
  ui.status.textContent = S[0]; ui.status.style.color = S[1];
  const inShadeFx = state === 'play' && !isIntroHold() && !inGoal;
  // l1-shade-fingers: a level can soften / recolour the shade feedback (def.shadeLook). L1: the field keeps its colour,
  // only the shade on the ground is grey-green; the edge vignette (green-black, stronger as the meter falls) carries the warning.
  const SL = W.def && W.def.shadeLook;
  const vigAmt = inShadeFx ? clamp(shadeAmt * (0.65 + 0.35 * (1 - meter / 100)) + (hudStatus === 'shade' ? 0.15 : 0), 0, 1) * (SL ? SL.vig : 1) : 0;
  const desatAmt = inShadeFx ? clamp(shadeAmt * (0.55 + 0.35 * (1 - meter / 100)), 0, 0.78) * (SL ? SL.desat : 1) : 0;
  ui.vig.style.opacity = vigAmt;
  const vigBg = SL ? SL.vigBg : '';
  if (ui.vig._bg !== vigBg) { ui.vig.style.background = vigBg; ui.vig._bg = vigBg; }
  canvas.style.filter = (quality !== 'high' && desatAmt > 0.02) ? `saturate(${(1 - desatAmt * 0.6).toFixed(2)})` : '';
  if (grade) {
    grade.uniforms.uDark.value = inShadeFx ? clamp(shadeAmt * (0.55 + 0.45 * (1 - meter / 100)), 0, 1) * (SL ? SL.dark : 1) : 0;
    grade.uniforms.uTint.value = SL ? SL.tint : GradeShader.uniforms.uTint.value;
    grade.uniforms.uDesatTint.value = SL ? SL.desatTint : GradeShader.uniforms.uDesatTint.value;
    grade.uniforms.uShLift.value = (SL && SL.lift) || GradeShader.uniforms.uShLift.value;
    grade.uniforms.uAntiMul.value = (SL && SL.antiMul) || GradeShader.uniforms.uAntiMul.value;
    grade.uniforms.uAntiAdd.value = (SL && SL.antiAdd) || GradeShader.uniforms.uAntiAdd.value;
    grade.uniforms.uDesat.value = desatAmt;
    grade.uniforms.uAnti.value = (W.v7 && W.v7.antiSun && W.v7.antiSun.enabled) ? W.v7.antiSun.shade : 0;
  }
  const cardUp = isIntroHold() || cardVisible();
  const hudOnFloor = W.def?.id === 'elder-canopy' && P.pos.y < 2.0 && !P.climbing && !lampNear && !resting;
  const hudDrainCtx = { lampNear, resting, inGoal, onCanopyFloor: hudOnFloor, status, isDay: sky.isDay, enteredWall: !!(W.v7 && v7Status === 'umbral'), v7DrainPerSec: W.v7 ? v7DrainPerSec : null };
  const hudWarn = lowLightWarn(meter, currentDrainRate(hudDrainCtx), hudDrainCtx);
  let hint = '';
  if (!cardUp) {
    if (hintTimer > 0) { hint = hintOverride; hintTimer -= hudDt; }
    else if (stileSeqBusy()) hint = '';
    else if (resting) hint = 'Foto rests by the lamp until dawn...';
    else if (!sky.isDay && !lampNear && !inGoal) hint = 'Night has fallen. Get Foto to a lamp!';
    else if (hudStatus === 'shade' || hudOnFloor) hint = hudWarn ? 'Foto is going dark! Get into the light!' : 'The shade is drinking Foto\'s light...';
    else if (sky.isDay && sky.f > 0.8 && !inGoal) hint = 'The sun is setting. Find a lamp to rest at.';
    else if (P.touchClimb) hint = 'Push into the glowing vines to climb.';
  }
  ui.hint.textContent = hint;
  const it = (state === 'play' && !cardUp) ? nearestInter() : null;
  // MOBILE v6.4: device-aware control prompts + C-P4 lamp arrow
  const L = ctl();
  let showLampArrow = false;
  const nearL = lamps.length ? nearestLampTo(P.pos) : null;
  if (W === W0) {
    const canRest = lampNear && (!sky.isDay || sky.f > 0.6) && !resting && state === 'play';
    ui.prompt.textContent = canRest ? `${L.act} ${L.rest} to rest until dawn` : '';
    ui.dist.textContent = `Sun Beacon: ${Math.round(Math.hypot(P.pos.x - GOAL.x, P.pos.z - GOAL.z))} m`;
  } else {
    const deadBanner = state === 'dead'
      ? (deathCause === 'fell' ? (W.def?.id === 'elder-canopy' ? 'Fell into the gloom' : 'Fell into the clouds') : deathCause === 'night' ? 'Swallowed by night' : 'Consumed by deep shade')
      : '';
    const gap = nextGoGap();
    const nearLampDist = nearL ? Math.hypot(P.pos.x - nearL.pos.x, P.pos.z - nearL.pos.z) : Infinity;
    const canSkipHere = state === 'play' && !cardUp && !lampNear && gap > 3 && canNonLampSunSkip(false);
    const needLampSkip = state === 'play' && !cardUp && !lampNear && !waiting && gap > 3 && !canSkipHere && (lampPromptT > 0 || (status === 'sun' && (!W.v7 || nearLampDist <= 10)));
    const sunSkipPrompt = (waiting && sunSkip && !lampNear)
      ? `Skipping to the next sun window... (release ${L.rest} or move to stop)`
      : canSkipHere
        ? `Hold ${L.rest}: skip to the next sun window`
        : needLampSkip
          ? (L.touch ? 'Rest at the lamp to skip' : 'Rest at the lamp (E) to skip')
          : '';
    const lampWaitPrompt = (waiting && sunSkip)
      ? `Skipping to the next sun window... (release ${L.rest} or move to stop)`
      : waiting
        ? (L.touch ? 'Waiting... (tap Rest or move to stop)' : 'Waiting... (E or move to stop)')
        : `${L.act} ${L.rest}: wait here (hold ${L.rest} to skip)`;
    ui.prompt.textContent = deadBanner || (it ? `${L.act} ${L.use}: ${it.label()}` : (lampNear && state === 'play' && !cardUp ? lampWaitPrompt : sunSkipPrompt));
    showLampArrow = !deadBanner && !it && needLampSkip && !!nearL;
    if (W.cine && W.cine.active) { ui.prompt.textContent = L.touch ? 'Tap to skip' : 'Space / Enter / E: skip'; showLampArrow = false; }   // l1-shade-fingers (touch controls are hidden in the cutscene: any tap skips)
    else if (!deadBanner && stileSeqBusy()) { ui.prompt.textContent = ''; showLampArrow = false; }
    else if (!deadBanner && !it && !lampNear && fingerGrabBusy()) { ui.prompt.textContent = ''; showLampArrow = false; }   // l1-shade-fingers: no "Hold Rest: skip" while a hand is reaching
    ui.dist.textContent = `${W.def.name} · ${W.def.goalName}: ${Math.round(Math.hypot(P.pos.x - W.goal.x, P.pos.z - W.goal.z))} m · ${L.touch ? 'Menu for levels' : 'R: restart · L: levels'}`;
  }
  if (ui.lampArrowWrap) {
    if (showLampArrow && nearL) {
      const dx = nearL.pos.x - P.pos.x, dz = nearL.pos.z - P.pos.z;
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
      const deg = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180 / Math.PI;
      ui.lampArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      ui.lampArrowName.textContent = `${nearL.name} · ${Math.round(Math.hypot(dx, dz))} m`;
      ui.lampArrowWrap.classList.remove('hidden');
    } else {
      ui.lampArrowWrap.classList.add('hidden');
    }
  }
  const elGoal = $('goalCallout');
  if (elGoal && goalCalloutT > 0 && !elGoal.classList.contains('hidden')) {
    if (cardUp || state !== 'play' || toastT > 0) hideGoalCallout();
    else elGoal.textContent = goalCalloutText(W);
  }
  // /MOBILE v6.4
}

let camTrunkD = 1e3;
const camTmp = new V3(), camLook = new V3(), nudgeDir = new V3(), _ringN = new V3(0, 1, 0), _ringZ = new V3(0, 0, 1);
function animateFoto(dt, spd) {
  // pick Foto's clip from the game state (all clips are in place; the game moves him)
  airT = P.ground ? 0 : airT + dt;
  let clip, ts = 1;
  if (state === 'dead') clip = 'death';
  else if ((state === 'levelwon' || state === 'won') && celT > 0.25 && foto.actions.jump) clip = 'jump';
  else if (resting) clip = 'rest';
  else if (P.climbing) clip = 'climb';
  else if (!P.ground && P.vel.y > 0.5) clip = 'jump';
  else if (!P.ground && airT > 0.12) clip = 'fall';
  else if (spd < 0.3) clip = 'idle';
  else if (spd < 3) { clip = 'walk'; ts = clamp(spd / 1.8, 0.5, 1.6); }
  else if (spd < 7) { clip = 'run'; ts = clamp(spd / 5.6, 0.6, 1.3); }
  else { clip = 'sprint'; ts = clamp(spd / 9, 0.8, 1.3); }
  if (P.jumps > lastJumps && P.jumps === 2 && foto.actions.jump) { foto.actions.jump.reset().play(); }   // double jump restarts the leap
  lastJumps = P.jumps;
  foto.play(clip, clip === 'death' ? 0.12 : 0.18);
  const cur = foto.actions[clip]; if (cur) cur.timeScale = ts;
  foto.update(dt);
}
let stepPhase = Math.PI * 0.6, climbPhase = Math.PI * 0.5;
function animate(dt) {
  const celHop = (state === 'levelwon' || state === 'won') && celT > 0 ? Math.abs(Math.sin((1.6 - celT) * Math.PI * 2.5)) * 0.7 * clamp(celT / 1.2, 0, 1) : 0;
  player.position.set(P.pos.x, P.pos.y + celHop, P.pos.z);
  player.rotation.y = P.face + ((state === 'levelwon' || state === 'won') && celT > 0 ? (1.6 - celT) * 3.8 : 0);
  const spd = Math.hypot(P.vel.x, P.vel.z);
  const bob = P.ground ? Math.abs(Math.sin(animT * spd * 1.6)) * 0.06 * Math.min(1, spd) : 0;
  if (dt > 0 && state === 'play' && P.ground && !P.climbing && !resting && !waiting && spd > 0.6) {
    stepPhase += dt * spd * 1.6;
    if (stepPhase >= Math.PI) { stepPhase %= Math.PI; sfx.footstep(playerSurface()); }
  } else if (!P.ground || spd <= 0.6) {
    stepPhase = Math.PI * 0.6;
  }
  // Vine climbing had no sound at all: one soft rustle per reach (v7audio.js onClimbStep).
  if (dt > 0 && state === 'play' && P.climbing && !resting && !waiting && Math.abs(P.vel.y) + spd > 0.6) {
    climbPhase += dt * 5.5;
    if (climbPhase >= Math.PI) { climbPhase %= Math.PI; callAudioHook('onClimbStep'); }
  } else climbPhase = Math.PI * 0.5;
  body.position.y = 0.42 + bob; head.position.y = 0.68 + bob;
  player.children.forEach(ch => { if (ch.name === 'leg') { const { s, f } = ch.userData; ch.rotation.x = P.ground ? Math.sin(animT * spd * 1.6 + (s * f > 0 ? 0 : Math.PI)) * 0.7 * Math.min(1, spd / 3) : 0.6 * f; } });
  tail.forEach((t, i) => { t.rotation.y = Math.sin(animT * 3 - i * 0.6) * 0.25; t.rotation.x = i === 0 ? -0.5 : 0.1 + (P.ground ? 0 : 0.15); });
  // Foto's luminescence: glow tracks the meter and flickers when smoldering
  const m = clamp(meter / 100, 0, 1) * (1 - 0.5 * shadeAmt), flick = shadeAmt > 0.2 ? 0.85 + 0.15 * Math.sin(animT * 23) * Math.sin(animT * 7.3) : 1;
  // v7.0.2: inside a lamp's pool the lamp already lights Foto; ease his own glow down so he doesn't bloom out white
  // (most visible at the Dawn Shrine and on portrait phones). Purely cosmetic: meter / exposure are untouched.
  lampGlowDim += ((status === 'lamp' && state === 'play' ? 0.5 : 1) - lampGlowDim) * Math.min(1, (dt || 0) * 3);
  // l1-shade-fingers: a closed shade hand puts Foto IN shade (concept L1-D): his own glow, light and halo sink
  // toward a dim ember while he is under it. Cosmetic only (meter / drain untouched).
  grabDim += (((W.fingers && W.fingers.grabbedWorld && state === 'play' && W.fingers.grabbedWorld(P.pos.x, P.pos.z)) ? 0.08 : 1) - grabDim) * Math.min(1, (dt || 0) * 4);
  const mg = m * lampGlowDim * grabDim;
  if (foto) {
    foto.setLuminescence(mg, flick); animateFoto(dt, spd);
    // l1-shade-fingers: under a closed hand his body itself is dimmed a further step (setLuminescence rewrites these every
    // frame, so this never compounds). Cosmetic only.
    const gk = clamp((1 - grabDim) / 0.92, 0, 1), bm = foto.mats && foto.mats.body;
    if (gk > 0.001 && bm) { bm.color.multiplyScalar(1 - 0.3 * gk); bm.emissiveIntensity *= 1 - 0.4 * gk; }
  }
  else {
    fotoMat.emissive.copy(fotoDim).lerp(fotoBright, Math.pow(m, 0.8));
    fotoMat.emissiveIntensity = (0.04 + 1.4 * m) * flick;
    fotoMat.color.copy(fotoBodyDim).lerp(fotoBodyBright, m);
  }
  pLight.intensity = (0.15 + 5 * mg) * flick;
  halo.material.opacity = (0.03 + 0.45 * mg) * flick * (foto ? 0.55 : 1); halo.scale.setScalar(1.2 + 1.4 * mg);
  if (foto && state === 'dead' && deadT > (W === W0 ? 1.5 : 0.75) && !deathPuff) { deathPuff = true; const c = fotoCore(); for (let i = 0; i < 60; i++) { const a = rand() * 6.28, s2 = rr(0.2, 1.0); smoke.emit(c.x + rr(-0.4, 0.4), c.y + rr(-0.2, 0.3), c.z + rr(-0.4, 0.4), Math.cos(a) * s2, rr(0.4, 1.4), Math.sin(a) * s2, rr(1.5, 3), 0.25, 1.3, 0.55, smokeA, smokeB); } }
  if (state !== 'dead') deathPuff = false;
  player.visible = state !== 'dead' || deadT < (W !== W0 ? 0.8 : foto ? 1.55 : 0.25);   // let the death clip play before he fades into ash
  // light-state ground ring under Foto
  {
    const gy = findGround(P.pos.x, P.pos.z, P.pos.y + 0.5);
    const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
    const ringSt = inGoal ? 'sun' : status;
    const showRing = state !== 'start' && player.visible && gy > -1e6 && (P.pos.y - gy) < 4.5;
    lightRing.visible = showRing;
    if (showRing) {
      lightRing.position.set(P.pos.x, gy + (activeTerrain ? 0.08 : 0.05), P.pos.z);
      if (activeTerrain) {
        const tn = activeTerrain.normalAt(P.pos.x, P.pos.z);
        _ringN.set(tn.x, tn.y, tn.z);
        lightRing.quaternion.setFromUnitVectors(_ringZ, _ringN);
      } else {
        lightRing.rotation.set(-Math.PI / 2, 0, 0);
      }
      lightRing.material.color.lerp(ringCols[ringSt] || ringCols.sun, Math.min(1, dt * 8 || 1));
      const hFade = 1 - clamp((P.pos.y - gy) / 4.5, 0, 0.7);
      const pulse = ringSt === 'shade' ? Math.sin(animT * 7) : 0;
      const sc = ringSt === 'shade' ? (1.18 + 0.14 * shadeAmt + 0.06 * pulse) : ringSt === 'dapple' ? 1.06 : 0.94;
      const op = ringSt === 'shade' ? (0.76 + 0.16 * pulse) : ringSt === 'dapple' ? 0.58 : 0.4;
      lightRing.scale.setScalar(sc);
      lightRing.material.opacity = clamp(op * hFade, 0, 0.95);
    }
    // V7 ENGINE
    if (lightRing.material.userData.setEvil) {
      const evThr = (W.v7 && W.v7.light && W.v7.light.evil) ? W.v7.light.evil.threshold : 0.5;
      const evK = (W.v7 && state === 'play')
        ? (v7Status === 'burning' ? 1 : (W.v7.light && W.v7.light.evil && evilSmooth >= evThr ? clamp((evilSmooth - evThr) / Math.max(0.1, 1 - evThr), 0.35, 1) : 0))
        : 0;
      lightRing.material.userData.setEvil(evK);
    }
    if (W.v7 && v7Status === 'burning' && state === 'play') {
      lightRing.material.color.setHex(0xff3830);
      lightRing.material.opacity = clamp(0.85 + 0.12 * Math.sin(animT * 11), 0, 0.98);
      halo.material.color.setHex(0xff5a4a);
    } else if (W.v7 && v7Status === 'umbral' && state === 'play') {
      lightRing.material.color.setHex(0x9a48ff);
      halo.material.color.setHex(0xb478ff);
    } else {
      halo.material.color.setHex(0x9ff8ff);
    }
    // /V7 ENGINE
  }
  beaconCrystal.rotation.y += dt; beaconCrystal.position.y = 3 + Math.sin(animT * 1.5) * 0.25;
  for (const l of lamps) { const s = l.group.getObjectByName('spin'); if (s) { s.rotation.y += dt * 1.2; s.position.y = 1.4 + Math.sin(animT * 2) * 0.1; } l.light.intensity = 16 + Math.sin(animT * 7 + l.pos.x) * 1.5; }
  if (lampBeaconT > 0) {
    lampBeaconT = Math.max(0, lampBeaconT - dt);
    const fade = clamp(lampBeaconT / 1.0, 0, 1), pulse = 0.65 + 0.35 * Math.sin(animT * 7);
    lampBeacon.visible = lampBeaconT > 0;
    lbBeamMat.opacity = 0.38 * fade * pulse;
    lbRingMat.opacity = 0.72 * fade * pulse;
    lbRing.scale.setScalar(1 + 0.22 * Math.sin(animT * 7));
    lbGlow.material.opacity = 0.8 * fade * pulse;
  } else if (lampBeacon.visible) lampBeacon.visible = false;
  // camera
  if (W.cine && W.cine.active && W.cine.cam) {   // l1-shade-fingers: cutscene camera
    camera.position.lerp(W.cine.cam.pos, Math.min(1, dt * 3.5));
    camera.lookAt(W.cine.cam.look);
    sky.position.copy(camera.position);
    return;
  }
  const tgt = camTmp.set(P.pos.x, P.pos.y + 1.0, P.pos.z);
  const off = new V3(Math.sin(camYaw) * Math.cos(camPitch), Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
  let dist = camDist;
  const celAmt = (!CAPTURE && celT > 0) ? Math.sin(clamp(celT / 1.6, 0, 1) * Math.PI) : 0;
  dist *= 1 - 0.28 * celAmt;
  for (const b of boxes) { if (b.thin || b.noCam) continue; const t = rayBox(b, tgt.x, tgt.y, tgt.z, off.x, off.y, off.z); if (t >= 0 && t < dist) dist = Math.max(1.2, t - 0.3); }
  // v7.1.1: lamp/shrine cyls are noCam (and their Lamp_Post / Lamp_Shrine meshes are skipped in captureCamDist).
  // The live follow ray also skips those cyls so Crestwatch and other x=0 posts cannot pull the camera in.
  // Other cyls (trees) stay out of the live ray — canopy levels would otherwise collapse the follow distance.
  for (const c of cyls) { if (c.noCam) continue; }
  // l1-shade-fingers: hero-oak trunks (noCam, so the old rule never saw them) pull the follow camera in when the line from Foto
  // to the camera runs through the trunk, so Foto stays in view while the hand closes. Eased on the way out so it never pops.
  {
    let dT = Infinity;
    for (const c of cyls) {
      if (!c.camPull) continue;
      const ox = tgt.x - c.x, oz = tgt.z - c.z, dx = off.x, dz = off.z, a2 = dx * dx + dz * dz, R = c.r + 0.35;
      if (a2 < 1e-6) continue;
      const bq = ox * dx + oz * dz, cq = ox * ox + oz * oz - R * R;
      if (cq <= 0) continue;                       // Foto is hugging the trunk: nothing to pull in for
      const disc = bq * bq - a2 * cq; if (disc < 0) continue;
      const t = (-bq - Math.sqrt(disc)) / a2;
      if (t < 0 || t > dist) continue;
      const yy = tgt.y + off.y * t; if (yy < c.y0 - 0.5 || yy > c.y1) continue;
      dT = Math.min(dT, t - 0.4);
    }
    const goal = isFinite(dT) ? Math.max(1.6, dT) : 1e3;
    if (goal < camTrunkD) camTrunkD = goal; else camTrunkD = Math.min(goal, camTrunkD + 4 * Math.min(dt, 0.05)); if (!cyls.some(c => c.camPull)) camTrunkD = 1e3;
    if (camTrunkD < dist) dist = camTrunkD;
  }
  if (CAPTURE) dist = captureCamDist(tgt, off, dist);
  const want = tgt.clone().addScaledVector(off, dist);
  const camFloor = activeTerrain ? activeTerrain.groundAt(want.x, want.z) + 0.45 : 0.4;
  want.y = Math.max(want.y, camFloor);
  camera.position.lerp(want, Math.min(1, dt * (10 - 6 * celAmt)));
  camLook.copy(tgt);
  if (nudgeT > 0 && !CAPTURE) {
    nudgeT = Math.max(0, nudgeT - dt);
    const u = Math.sin(clamp(nudgeT / nudgeDur, 0, 1) * Math.PI);
    nudgeDir.copy(nudgePos).sub(tgt);
    const len = Math.min(nudgeDir.length(), 14);
    if (len > 0.1) camLook.addScaledVector(nudgeDir.normalize(), len * 0.42 * u);
  }
  camera.lookAt(camLook);
  sky.position.copy(camera.position);
}

let fps = 60, fpsOn = params.has('fps'), fpsLastFrame = performance.now(), fpsUiT = 0, fpsFirst = true;
const fpsSamples = [];
let fpsStats = { fps: 60, ms: 16.7, worst: 16.7, calls: 0, tris: 0 };
function renderFpsOverlay() {
  const el = $('fpsOverlay');
  if (!el || !fpsOn) return;
  const t = fpsStats.tris;
  const trisTxt = t >= 1e6 ? (t / 1e6).toFixed(2) + 'M' : t >= 1e3 ? Math.round(t / 1e3) + 'k' : String(t);
  el.textContent = `${Math.round(fpsStats.fps)} fps · ${fpsStats.ms.toFixed(1)}ms (max ${fpsStats.worst.toFixed(1)}) · ${fpsStats.calls} calls · ${trisTxt} tris · ${quality}`;
}
function setFpsOverlay(on) {
  fpsOn = !!on;
  const el = $('fpsOverlay');
  if (el) el.classList.toggle('hidden', !fpsOn);
  if (fpsOn) renderFpsOverlay();
}
function toggleFps(on) { setFpsOverlay(on === undefined ? !fpsOn : !!on); return fpsOn; }
function recordFrameStats(now, frameMs) {
  fpsSamples.push({ t: now, ms: frameMs });
  const cutoff = now - 1000;
  while (fpsSamples.length > 1 && fpsSamples[0].t < cutoff) fpsSamples.shift();
  let sum = 0, worst = 0;
  for (let i = 0; i < fpsSamples.length; i++) { const m = fpsSamples[i].ms; sum += m; if (m > worst) worst = m; }
  const n = fpsSamples.length;
  const avgMs = n ? sum / n : frameMs;
  const span = n > 1 ? Math.max(now - fpsSamples[0].t, avgMs) : Math.max(frameMs, 1);
  const rollFps = n > 1 ? ((n - 1) * 1000) / span : (frameMs > 0 ? 1000 / frameMs : 60);
  fps = rollFps;
  fpsStats = {
    fps: +rollFps.toFixed(1),
    ms: +avgMs.toFixed(2),
    worst: +worst.toFixed(2),
    calls: renderer.info.render.calls,
    tris: renderer.info.render.triangles,
  };
  if (fpsOn && now - fpsUiT >= 500) { fpsUiT = now; renderFpsOverlay(); }
}
function renderScene() {
  renderer.info.reset();
  // MOBILE v6.2
  if ((quality === 'high' || quality === 'mobile') && composer) composer.render(); else renderer.render(scene, camera);
  // /MOBILE v6.2
  fpsStats.calls = renderer.info.render.calls;
  fpsStats.tris = renderer.info.render.triangles;
  if (fpsOn) renderFpsOverlay();
}
function loop() {
  const now = performance.now();
  const frameMs = fpsFirst ? 16.67 : Math.max(0.01, now - fpsLastFrame);
  fpsFirst = false; fpsLastFrame = now;
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (state === 'start' && !CAPTURE && !FAST) {
    // Keep the title screen 100% responsive even on slow/software WebGL (skip rendering 3D scene behind the #start overlay).
    if (!CAPTURE && !FAST) requestAnimationFrame(loop);
    return;
  }
  update(dt);
  if (!NORENDER) {
    renderScene();
  }
  recordFrameStats(now, frameMs);
  if (!CAPTURE && !FAST) requestAnimationFrame(loop);
}
let camRay = null, camTargets = null, camRayFrame = 0, camRayCached = null;
const _camBBox = new THREE.Box3();
function rayCyl(c, ox, oy, oz, dx, dy, dz, maxT) {
  const px = ox - c.x, pz = oz - c.z, a = dx * dx + dz * dz;
  if (a < 1e-8) return -1;
  const b = px * dx + pz * dz, cc = px * px + pz * pz - c.r * c.r;
  const disc = b * b - a * cc; if (disc < 0) return -1;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > maxT) return -1;
  const hy = oy + dy * t;
  return (hy >= c.y0 && hy <= c.y1) ? t : -1;
}
function captureCamDist(tgt, off, dist) { // capture-only: keep the cinematic camera out of trunks, canopies and walls
  if (!camRay) {
    camRay = new THREE.Raycaster(); camTargets = []; camRayFrame = 0; camRayCached = null;
    W.group.updateMatrixWorld(true);
    W.group.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o === sky || o.isPoints || o.isSprite) return;
      let p = o; while (p) { if (p === player || p.userData?.noCam || p.name === 'Lamp_Post' || p.name === 'Lamp_Shrine') return; p = p.parent; }
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || (mat.transparent && !mat.alphaTest) || mat.blending === THREE.AdditiveBlending || mat.depthWrite === false) return;
      if (mat.alphaTest > 0) return;   // v6.4: skip alpha-cutout foliage quads on all qualities
      const g = o.geometry;
      const tris = g ? (g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0)) : 0;
      if (tris > 2000) return;   // v6.4: skip huge ground/terrain/trunk merged meshes (boxes + cyls cover them analytically)
      _camBBox.setFromObject(o);
      if (_camBBox.isEmpty()) return;
      const sph = _camBBox.getBoundingSphere(new THREE.Sphere());
      camTargets.push({ mesh: o, x: sph.center.x, y: sph.center.y, z: sph.center.z, r: sph.radius });
    });
  }
  const far = dist + 0.5;
  let best = dist;
  const dx = off.x, dy = off.y, dz = off.z;
  for (let i = 0; i < cyls.length; i++) {
    if (cyls[i].noCam) continue;
    const t = rayCyl(cyls[i], tgt.x, tgt.y, tgt.z, dx, dy, dz, far);
    if (t >= 0 && t < best + 0.6) best = Math.min(best, Math.max(1.0, t - 0.6));
  }
  if (camRayCached !== null && (++camRayFrame % 3) !== 0) return Math.min(best, camRayCached);
  camRay.set(tgt, off); camRay.far = far;
  let meshBest = dist;
  for (let i = 0; i < camTargets.length; i++) {
    const t = camTargets[i];
    const rx = t.x - tgt.x, ry = t.y - tgt.y, rz = t.z - tgt.z;
    const proj = rx * dx + ry * dy + rz * dz;
    if (proj < -t.r || proj > far + t.r) continue;
    const ex = rx - proj * dx, ey = ry - proj * dy, ez = rz - proj * dz;
    if (ex * ex + ey * ey + ez * ez > t.r * t.r) continue;
    const hits = camRay.intersectObject(t.mesh, false);
    if (hits.length && hits[0].distance < meshBest + 0.6) meshBest = Math.min(meshBest, Math.max(1.0, hits[0].distance - 0.6));
  }
  camRayCached = meshBest;
  return Math.min(best, camRayCached);
}
// MOBILE v6.2
function captureFrame(n = 1, draw = true) { for (let i = 0; i < n; i++) update(1 / 30); if (!draw) return; renderScene(); }
// /MOBILE v6.2
camera.position.set(P.pos.x, P.pos.y + 4, P.pos.z - 7);
setQuality(quality);
stampVersion();
setFpsOverlay(fpsOn);
updateTouchVisibility();
hintTimer = 0;
music.setWorld(worldAudioId(W));
updateSky();
document.getElementById('playBtn')?.removeEventListener('click', earlyPlayClick);
document.getElementById('levelsBtn')?.removeEventListener('click', earlyLevelsClick);
removeEventListener('keydown', earlyKeyDown);
// V7 ENGINE
if (params.has('autoplay')) startGame(V7_LEVEL ?? undefined, { gesture: false });
else if (pendingStartAction === 'play') startGame(V7_LEVEL ?? firstUnsolved(), { defer: true });
else if (pendingStartAction === 'levels') toggleLevelMenu();
pendingStartAction = null;
// /V7 ENGINE
// Start the render loop: synchronous for ?capture / ?fast, deferred to next rAF for normal boot so the cleared title paints first.
if (CAPTURE || FAST) loop();
else requestAnimationFrame(loop);
if (!STANDALONE) setTimeout(prefetchL1Packs, 0);

window.__game = {
  music, sfx,
  get surface() { return playerSurface(); },
  get state() { return state; }, get meter() { return meter; }, get status() { return status; }, get exposure() { return expSmooth; }, get fps() { return fps; },
  get shade() { return shadeAmt; }, get audioShade() { return audioShade; }, get foto() { return foto; }, get clip() { return foto ? foto.current : null; }, MAZE, P, lamps, setTime: f => { clockT = DAY * f; }, teleport: (x, y, z) => P.pos.set(x, y, z),
  jump: () => press('jump'), set yaw(v) { camYaw = v; }, set pitch(v) { camPitch = v; }, set dist(v) { camDist = v; }, keys, respawn, setQuality, input, press, release, consume, held,
  expAt: (x, y, z) => { if (nearLamp(new V3(x, y, z))) return 2; return sunExposure(new V3(x, y, z)); },
  sky: () => updateSky(),
  sim: sec => { for (let i = 0; i < sec * 30; i++) update(1 / 30); },
  info: () => ({ objects: scene.children.length, occluders: occ.length, boxes: boxes.length, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
  // v5 levels
  LEVELS, enter: i => { enterWorld(i, { noCard: true }); hideCard(); state = 'play'; updateTouchVisibility(); }, get world() { return W; }, get level() { return W.id; }, interact: () => press('interact'), die: cause => die(cause), get checkpointName() { return checkpoint ? checkpoint.name : null; },
  get introHold() { return isIntroHold(); }, get cardVisible() { return cardVisible(); }, get deathCause() { return deathCause; }, get menuOpen() { return isMenuOpen(); },
  hideCard: () => hideCard(), showCard: () => { if (W.def) showCard(W); },
  get waiting() { return waiting; }, wait: on => { waiting = !!on; if (!waiting) { sunSkip = false; sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 }; } else { P.vel.x = 0; P.vel.z = 0; } }, get sunSkip() { return sunSkip; },
  get sunSkipInfo() { return { active: sunSkipInfo.active, until: sunSkipInfo.until, reason: sunSkipInfo.reason, atLamp: !!sunSkipInfo.atLamp }; },
  get floorGloomT() { return floorGloomT; },
  get lastWarnLead() { return lastWarnLead; },
  lowLightWarn, currentDrainRate, canNonLampSunSkip: () => canNonLampSunSkip(true),
  get lampBeaconActive() { return lampBeaconT > 0 && lampBeacon.visible; },
  get clockT() { return clockT; }, set clockT(v) { clockT = v; }, get DAY() { return DAY; }, get nextGoGap() { return nextGoGap(); },
  get f() { return clockT / DAY; }, solve: (i, opts) => { if (W.id !== i) enterWorld(i, { noCard: true }); hideCard(); return solveLevel(K, W, opts || {}); }, K,
  levelMenu: () => toggleLevelMenu(), startGame: i => startGame(i), get resting() { return resting; }, findGround: (x, z, y) => findGround(x, z, y),
  groundAt: (x, z) => activeTerrain ? activeTerrain.groundAt(x, z) : findGround(x, z, 1e6),
  normalAt: (x, z) => activeTerrain ? activeTerrain.normalAt(x, z) : { x: 0, y: 1, z: 0 },
  get terrain() { return W.terrain || null; },
  isGo: e => isGo(e), get levelDoneShown() { return !document.getElementById('lvlDone').classList.contains('hidden'); }, levelDone: () => levelDone(), get W0lamps() { return W0.lamps; },
  naive: i => { if (W.id !== i) enterWorld(i, { noCard: true }); hideCard(); return naiveCheck(K, W); },
  nearestInter: () => { const it = nearestInter(); return it ? it.label() : null; },
  get tele() { return teleInfo; }, sfxLog, get checkpoint() { return checkpoint ? checkpoint.name : null; }, get deaths() { return deaths; },
  // MOBILE v6.2 / v6.4
  touch, get quality() { return quality; }, get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist, pos: camera.position }; },
  get touchHiddenReason() { return touchHiddenReason; },
  get cardShownFull() { return cardFullCount; },
  get lastCardKind() { return lastCardKind; },
  get toastVisible() { return !$('lvlToast').classList.contains('hidden'); },
  toggleFps: on => toggleFps(on),
  get fpsStats() { return { ...fpsStats }; },
  // /MOBILE v6.2 / v6.4
};
if (CAPTURE) Object.defineProperties(window.__game, Object.getOwnPropertyDescriptors({ frame: captureFrame, set driveYaw(v) { driveYaw = v; }, get cam() { return { yaw: camYaw, pitch: camPitch, dist: camDist, pos: camera.position }; }, get meter() { return meter; }, set meter(v) { meter = v; }, setHint: (t, s) => flashHint(t, s), rest: () => press('rest'), get sunF() { return updateSky().f; } }));
if (FAST) {
  window.__game.step = (dt = 1 / 60, n = 1) => {
    const stepDt = (typeof dt === 'number' && isFinite(dt) && dt > 0) ? dt : (1 / 60);
    const count = Math.max(0, Math.floor(Number(n) || 0));
    for (let i = 0; i < count; i++) update(stepDt);
    return { steps: count, dt: stepDt, clockT, f: clockT / DAY, state };
  };
}
if (NORENDER) {
  // o.look = [x, y, z]: aim the camera along a world direction, o.lift = raise it (m), for this one frame (test-only; orbit sky shots)
  window.__game.renderOnce = (o) => {
    if (o && o.lift) camera.position.y += o.lift;
    if (o && o.look) camera.lookAt(camera.position.x + o.look[0], camera.position.y + o.look[1], camera.position.z + o.look[2]);
    renderScene();
    return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  };
}
// V7 ENGINE
window.__game.v7 = {
  get info() { return W.v7 ? W.v7.debug() : null; },
  evilAt: (x, y, z) => (W.v7 && W.v7.light) ? W.v7.light.evilAt(new V3(x, y, z)) : 0,
  expAt: (x, y, z) => { const p = new V3(x, y, z); if (nearLamp(p)) return 2; return Math.max(sunExposure(p) * (W.v7 && W.v7.light ? W.v7.light.goodIntensity : 1), W.v7 && W.v7.lightAt ? W.v7.lightAt(p, clockT) : 0, W.def && W.def.light ? W.def.light(W, K, p) : 0); },
  evalAt: (x, y, z) => { const p = new V3(x, y, z); return (W.v7 && W.v7.light) ? W.v7.light.evalAt(p) : { good: sunExposure(p), evil: 0 }; },
  lightAt: (x, y, z, t) => (W.v7 && W.v7.lightAt) ? W.v7.lightAt(new V3(x, y, z), t ?? clockT) : 0,
  enabled: id => (W.v7 && W.v7.enabled) ? W.v7.enabled(id) : false,
  near: (id, x, z, r, opts) => (W.v7 && W.v7.near) ? W.v7.near(id, x, z, r, opts) : false,
  expAtTime: (x, z, t, sw) => (W.v7 && W.v7.expAt) ? W.v7.expAt(x, z, t ?? clockT, sw ?? W.sw) : null,
  makeExpAt: (w = W) => makeExpAt(w),
  get fx() { return W.v7 ? W.v7.fx : null; },
  get v7fx() { return v7fx; },
  get counterSun() { return v7CounterSun; },
  get evilTint() { return v7EvilTint; },
  get audioReady() { return v7AudioReady; },
  petalAt: (x, y, z, t) => (W.v7 && W.v7.petalAt) ? W.v7.petalAt(new V3(x, y, z), t ?? clockT) : null,
  zoneAt: (x, y, z, t, sw) => (W.v7 && W.v7.zoneAt) ? W.v7.zoneAt(new V3(x, y, z), t ?? clockT, sw ?? W.sw) : null,
  evalRate: (x, y, z, t, sw) => (W.v7 && W.v7.evalRate) ? W.v7.evalRate(new V3(x, y, z), t ?? clockT, sw ?? W.sw) : null,
  eclipseAt: t => (W.v7 && W.v7.eclipseAt) ? W.v7.eclipseAt(t ?? clockT) : false,
  pose: id => W.v7 ? W.v7.at(id) : null,
  get evil() { return evilSmooth; },
  get status() { return W.v7 ? v7Status : status; },
  get startCheck() {
    if (W.v7 && W.v7.startCheck) return W.v7.startCheck;
    const st = W.def ? W.def.start : [0, 0, -77, 0];
    let best = null, bd = Infinity;
    for (const l of W.lamps || []) {
      const d = Math.hypot(st[0] - l.pos.x, (st[1] ?? l.pos.y) - l.pos.y, st[2] - l.pos.z);
      if (d < bd) { bd = d; best = l; }
    }
    return { ok: bd <= 1.5 + 1e-6, dist: isFinite(bd) ? +bd.toFixed(3) : Infinity, maxDist: 1.5, lamp: best ? best.name : null, inRing: !!(best && bd < best.r), warned: false };
  },
  evalMotion,
  orbitAt: t => (W.v7 && W.v7.orbitAt) ? W.v7.orbitAt(t ?? clockT) : null,
  get orbit() { return (W.v7 && W.v7.orbit) ? { def: W.v7.orbit.def, anti: W.v7.antiSun.enabled ? { k: +W.v7.antiSun.k.toFixed(3), shown: +(W.v7.antiSun.shown || 0).toFixed(3), size: +(W.v7.antiSun.size || 0).toFixed(3), mode: W.v7.antiSun.mode || null, active: W.v7.antiSun.active, parked: !!W.v7.antiSun.parked, audio: W.v7.antiSun.audio || null } : null } : null; },
  lowLightWarnDue,
  hookLog,
  clearHookLog,
  setAudioHooks,
  audioHooks,
  relightRimeLantern: () => (W.v7 && W.v7.relightRimeLantern) ? W.v7.relightRimeLantern() : callAudioHook('onRimeLanternRelight'),
  get triggers() { return W.v7 ? W.v7.triggers : null; },
  get firedEvents() { return (W.v7 && W.v7.triggers) ? W.v7.triggers.firedLog.slice() : []; },
  get prompt() { return promptCtrl.state; },
  dismissPrompt: () => promptCtrl.dismiss(),
  resetPrompts: () => promptCtrl.resetSeen(),
};
// /V7 ENGINE
