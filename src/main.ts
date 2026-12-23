// Lumen: Foto and the Moving Sun — TypeScript + Babylon.js 9.x main entry point.
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3, Color3, Quaternion, Matrix } from '@babylonjs/core/Maths/math';

import { LUMEN_VERSION, LUMEN_SHA, LUMEN_STAMP, LUMEN_BUILT_AT, LUMEN_CHANNEL } from './core/version.js';
import { clamp, lerp, smooth, rand, rr, V3, C, hexToColor3 } from './core/math.js';
import { input, press, release, consume, held, endFrame, clearAll } from './core/input.js';
import { lowLightWarnDue } from './core/warn.js';
import { solveLevel, runGreedyFoto, qualityReport } from './core/solver.js';

import { music } from './audio/music.js';
import { sfx, sfxLog, applySfxTune } from './audio/sfx.js';
import { hooks as audioHooks, setAudioHooks, hookLog, clearHookLog, callAudioHook } from './audio/hooks.js';
import {
  init as initLevelAudio,
  loadSamples as loadLevelAudioSamples,
  getMusicInsert as getLevelMusicInsert,
  hooks as levelAudioHooks,
  setExternalHold as setLevelAudioHold,
} from '../game/audio/v7/v7audio.js';

import {
  touch,
  detectTouch,
  defaultQuality,
  nextQuality,
  qualityLabel,
  controlLabels,
  touchifyText,
  applyMossSafety,
  MOBILE_PRESET,
} from './ui/touch.js';

import { createBabylonContext, BLOOM_STR } from './engine/babylon.js';
import { installLampNoShadow, setLampZoneSource } from './engine/lamp-noshadow.js';
import { applyLookPolish } from './engine/look-polish.js';
import { createTextureKit } from './engine/textures.js';
import { createMaterialKit, windTimeRef } from './engine/materials.js';
import { createSkyDome } from './engine/sky.js';
import { PSys, createShadeCreepPoints, createLampBeacon } from './engine/particles.js';
import { createShadeTendrils } from './engine/tendrils.js';
import { AssetLib } from './engine/assets.js';
import { loadFoto, buildPrimitiveFoto, type FotoController } from './engine/foto.js';
import { createLightingEngine, OCC_STRIDE, packOccluders } from './engine/lighting.js';
import { createPhysicsEngine, STEP } from './engine/physics.js';
import { createEngineKit } from './engine/kit.js';

import { createTerrain } from './mechanics/terrain.js';
import { PromptController, DEFAULT_TUTORIAL_STYLE, type TutorialStyle } from './mechanics/triggers.js';
import { createTutorialGuide } from './engine/tutorial-guide.js';
import { FxKit } from './mechanics/fx.js';
import { attachMechanics, resolveLevelParam, mazeWalls, evalMotion, makeExpAt } from './mechanics/movers.js';

import { SHARED_LEVELS } from './worlds/levels-shared.js';
import { VILLAGE_LEVEL_DEF } from './worlds/village.js';
import { PRIMITIVES_LEVEL_DEF } from './worlds/primitives.js';
import { TUNE, TUNE_DEFAULTS, evilStageMul, evilStageAt } from './core/tune.js';
import { activateLevelPhysics, activePhysics, levelPhysics } from './levels/physics.js';
import { levelResolved, runHook, swSnapshot } from './levels/define.js';
import { checkSoftlocksReachable, mergeReachShards, type Checkpoint, type ReachResult, type ReachShard } from './core/reachability.js';
import { atmoMoteColor, EVIL_STAGE_CUE } from './worlds/L1/atmosphere.js';
import { isTemplePhone, TEMPLE_PHONE_HINT_TOP } from './worlds/L1/temple-horizon.js';
import { applyLevelVariant, activeVariantId } from './core/preview.js';
import { playIntro, preloadIntro, preloadState, isIntroPlaying, introSeen, markIntroSeen, introDebug, INTRO_SEEN_KEY, pickIntroVariant, holdBackgroundFetches, releaseBackgroundFetches, inputShielded } from './ui/cutscene.js';
import { spiritHudOnEnter, spiritHudTick } from './ui/spirit-hud.js';

import type {
  BoxCollider,
  CylCollider,
  GameState,
  LampEntry,
  LevelDef,
  LightStatus,
  Occluder,
  QualityTier,
  RampCollider,
  MechLightStatus,
  WorldInstance,
} from './types/index.js';

setAudioHooks(levelAudioHooks as any);

// ---------------------------------------------------------------- query params & boot guards
const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const FAST = params.has('fast');
const NORENDER = params.has('norender');

const isTouch = detectTouch();
let storedQ: string | null = null;
try {
  storedQ = localStorage.getItem('lumenQuality');
} catch {}
let quality: QualityTier = defaultQuality(params, storedQ);

const $ = (id: string): HTMLElement | null => document.getElementById(id);
const setHidden = (id: string, hide: boolean) => {
  const el = $(id);
  if (el) el.classList.toggle('hidden', hide);
};

// Early Play / Levels click capture before async boot resolves
let pendingStartAction: 'play' | 'levels' | null = null;
const earlyPlayClick = () => {
  pendingStartAction = 'play';
  setHidden('start', true);
  setHidden('hud', false);
};
const earlyLevelsClick = (e: Event) => {
  e.stopPropagation();
  pendingStartAction = 'levels';
};
const earlyKeyDown = (e: KeyboardEvent) => {
  if (e.code === 'Enter') {
    e.preventDefault();
    pendingStartAction = 'play';
    setHidden('start', true);
    setHidden('hud', false);
  }
};
$('playBtn')?.addEventListener('click', earlyPlayClick);
$('levelsBtn')?.addEventListener('click', earlyLevelsClick);
addEventListener('keydown', earlyKeyDown);

// Stamp version immediately
function stampVersion(): void {
  // preview builds tag a non-default ?variant= on the on-screen stamp so testers can tell runs apart
  const vid = __LUMEN_PREVIEW__ ? activeVariantId() : 'default';
  const stamp = vid === 'default' ? LUMEN_STAMP : `${LUMEN_STAMP} · var ${vid.replace(/^spec:/, '').toUpperCase()}`;
  for (const id of ['ver', 'verStart', 'verLevels', 'verDone']) {
    const el = $(id);
    if (el) el.textContent = stamp;
  }
}
stampVersion();
(window as any).__lumenBuild = Object.freeze({ version: LUMEN_VERSION, sha: LUMEN_SHA, builtAt: LUMEN_BUILT_AT, channel: LUMEN_CHANNEL, stamp: LUMEN_STAMP });

// Level registry: index 0 is stub Vale (hidden in menu), index 1 is Level 1 (first-light)
const VALE_STUB: LevelDef = {
  id: 'vale',
  name: 'The Sunlit Vale',
  sub: 'The Sunlit Vale',
  goalName: 'Sun Beacon',
  intro: 'Guide Foto north to the Sun Beacon.',
  day: 240,
  night: 70,
  startF: 0.13,
  start: [0, 0, -77, 0],
  rules: { shade: 10, night: 7, dapple: 2.5, sun: 30 },
  theme: { skyTop: 0x2e6cd9, skyHor: 0xb8dcf2, fog: 0x9ec9ff, fogNear: 55, fogFar: 230, skyMix: 0, fogMix: 0 },
  swInit: () => [],
  build: () => {},
  apply: () => {},
  tick: () => {},
  reset: () => {},
};
// Preview builds only: `?variant=a|b|c` swaps in a solver-verified Level 1 timing variant.
if (__LUMEN_PREVIEW__) {
  applyLevelVariant(SHARED_LEVELS[0]);
  stampVersion();
  // Stale-tab guard: a phone tab opened before the latest preview deploy keeps running the old JS + Foto model.
  // Check /build-info.json (no-store) on load, every 2 min and whenever the tab comes back; if the deployed sha differs,
  // show a small tap-to-reload banner. Silent on any fetch error (local dev without the file, offline).
  let staleShown = false;
  const checkBuild = (): void => {
    if (staleShown || typeof fetch !== 'function') return;
    fetch(`build-info.json?cb=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: any) => {
        if (!b || !b.sha || b.sha === LUMEN_SHA || staleShown) return;
        staleShown = true;
        const el = document.createElement('button');
        el.id = 'staleBuild';
        el.textContent = `Newer preview build ${b.sha} is live (this tab runs ${LUMEN_SHA}). Tap to reload.`;
        el.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:99999;max-width:92vw;padding:6px 12px;border-radius:14px;border:1px solid rgba(255,230,160,.6);background:rgba(20,24,34,.88);color:#ffe9b0;font:600 12px system-ui,sans-serif;';
        el.addEventListener('click', () => location.reload());
        document.body.appendChild(el);
      })
      .catch(() => {});
  };
  setTimeout(checkBuild, 4000);
  setInterval(checkBuild, 120000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBuild(); });
}
const LEVELS: LevelDef[] = [VALE_STUB, ...SHARED_LEVELS];
const BASE_LEVEL_COUNT = LEVELS.length;
const MENU_ORDER = LEVELS.map((_, i) => i).slice(1, BASE_LEVEL_COUNT);
// Preview-only sandbox levels: loaded only when ?level=<id> names them (Level 1 stays the default and the menu is unchanged).
const rawLevelParam = params.get('level');
const mappedLevelParam = rawLevelParam === 'v7-first-light' ? 'first-light' : rawLevelParam;
const REQUESTED_LEVEL = resolveLevelParam(mappedLevelParam, LEVELS, __LUMEN_PREVIEW__ ? [VILLAGE_LEVEL_DEF, PRIMITIVES_LEVEL_DEF] : []);
// Debug solve/reach/naive take a level index and switch to it. A preview sandbox level (e.g. ?level=village, index past
// the menu levels) is not reachable by the Level 1 indices QA passes (solve(1), solve(0)), so while a sandbox level is
// loaded those calls solve the current level instead of leaving it. Menu levels keep the old switching behaviour.
const sandboxKeepsCurrent = (i: number): boolean => W.id >= BASE_LEVEL_COUNT && i !== W.id;

// ---------------------------------------------------------------- Babylon.js core context
const canvas = $('c') as HTMLCanvasElement;
installLampNoShadow(); // canon: no visible shadow inside any lamp's sanctuary radius (must precede every material)
const babylon = createBabylonContext(canvas, quality);
const { scene, camera, hemiLight, sunLight, moonLight } = babylon;

const texKit = createTextureKit(scene);
const matKit = createMaterialKit(scene, texKit.tex);
const skyDome = createSkyDome(scene, texKit.tex.skyPano, windTimeRef);
const skyU = skyDome.uniforms;

// Particle systems
// Particle B ("warm and magical"): ~420 live particles on high (embers 100 + smoke 80 + motes 240), one shared soft-dot
// texture, 3 draw calls (one per system). Phones ('mobile') and 'low' cap the motes at 200 / 150 and shorten + shrink the
// smoke so overdraw stays moderate. Only caps and life/size multipliers change by tier; emission code and rand() use are the same.
const embers = new PSys(scene, 100, true, babylon.pxScale, windTimeRef, 'embers');
const smoke = new PSys(scene, 80, false, babylon.pxScale, windTimeRef, 'smoke');
const ambient = new PSys(scene, 240, true, babylon.pxScale, windTimeRef, 'ambient');
const PARTICLE_TIERS: Record<QualityTier, { embers: number; smoke: number; ambient: number; smokeLife: number; smokeSize: number; moteSize: number }> = {
  high: { embers: 100, smoke: 80, ambient: 240, smokeLife: 1, smokeSize: 1.1, moteSize: 1.35 },
  mobile: { embers: 70, smoke: 50, ambient: 200, smokeLife: 0.7, smokeSize: 0.9, moteSize: 1.3 },
  low: { embers: 50, smoke: 36, ambient: 150, smokeLife: 0.55, smokeSize: 0.8, moteSize: 1.2 },
};
function applyParticleTier(q: QualityTier): void {
  const t = PARTICLE_TIERS[q] || PARTICLE_TIERS.high;
  embers.setTier(t.embers);
  smoke.setTier(t.smoke, t.smokeLife, t.smokeSize);
  ambient.setTier(t.ambient, 1, t.moteSize);
}
applyParticleTier(quality);
// Warm gold and white everywhere; magenta only as a faint tinge in the death puff (deathSmokeA/B).
const emberA = C(3.0, 2.1, 0.8);
const emberB = C(1.0, 0.45, 0.12);
const smokeA = C(0.52, 0.45, 0.4);
const smokeB = C(0.2, 0.16, 0.14);
const deathSmokeA = C(0.62, 0.46, 0.55);
const deathSmokeB = C(0.26, 0.17, 0.23);
const emberWhite = C(1.7, 1.55, 1.2);
const moteC = C(1.7, 1.4, 0.8);
const dawnMoteC = C(1.7, 1.45, 1.0);
const ffC = [C(2.4, 1.9, 0.7), C(2.0, 1.8, 1.2), C(2.2, 1.6, 0.5)];
const pollenC = [C(1.8, 1.5, 0.9), C(1.7, 1.6, 1.2), C(1.7, 1.5, 0.9), C(1.6, 1.4, 1.0)];

const creepPoints = createShadeCreepPoints(scene, babylon.pxScale, 64);
const lampBeacon = createLampBeacon(scene, texKit.glowTex);

// World arrays & active world state
const overWorld = new TransformNode('SunlitVale', scene);
overWorld.setEnabled(false);

let boxes: BoxCollider[] = [];
let cyls: CylCollider[] = [];
let ramps: RampCollider[] = [];
let occ: Occluder[] = [];
let lamps: LampEntry[] = [];
let root: TransformNode = overWorld;
let activeTerrain: any = null;

const W0: WorldInstance = {
  id: 0,
  def: null,
  group: overWorld,
  boxes,
  cyls,
  ramps,
  occ,
  lamps,
  inter: [],
  sw: [],
  theme: null,
  terrain: null,
  terrainMesh: null,
  bounds: [-50, 50, -88, 154],
  day: 240,
  night: 70,
  startF: 0.13,
  rules: { shade: 10, night: 7, dapple: 2.5, sun: 30 },
  floorY: 0,
  killY: -1e9,
};
let W: WorldInstance = W0;
const worlds: (WorldInstance | undefined)[] = [W0];

function useArrays(w: WorldInstance): void {
  boxes = w.boxes;
  cyls = w.cyls;
  ramps = w.ramps;
  occ = w.occ;
  lamps = w.lamps;
  root = w.group;
  activeTerrain = w.terrain || null;
}

setLampZoneSource(() => lamps, () => TUNE.lampSafeRadiusMul);

// Lighting & Physics engines
const lighting = createLightingEngine(
  () => occ,
  () => lamps,
  () => activeTerrain
);
const { sunDir, sunUp, sunExposure, nearLamp: nearLampBase, collectRayOcc, transmitList, transmitPacked } = lighting;
// Live gameplay lamp check honours the Feel Tuner's lamp safe radius (baseline multiplier 1 = unchanged).
function nearLamp(p: Vector3): LampEntry | null {
  const k = TUNE.lampSafeRadiusMul;
  if (k === 1) return nearLampBase(p);
  for (let i = 0; i < lamps.length; i++) if (Vector3.Distance(p, lamps[i].pos) < lamps[i].r * k) return lamps[i];
  return null;
}

const keys: Record<string, boolean> = {};
let state: GameState = 'start';
let DAY = 160;
let NIGHT = 40;
let CYCLE = DAY + NIGHT;
let clockT = DAY * (params.has('t') ? parseFloat(params.get('t')!) : 0.13);
let animT = 0;

let hintOverride = '';
let hintTimer = 0;
let queuedHint: { text: string; dur: number } | null = null;
const queuedCues = new Map<string | null, { text: string; dur: number } | null>();

const isMenuOpen = () => !($('levels')?.classList.contains('hidden') ?? true);
const cardVisible = () => !($('lvlCard')?.classList.contains('hidden') ?? true);
const isIntroHold = () => state === 'play' && cardVisible();
/** A tap / key may dismiss the level card (not while the intro's input shield is up: a second skip must not leak). */
const cardTapOk = () => isIntroHold() && !isMenuOpen() && !inputShielded();
const ctl = () => controlLabels(isTouch || touch.isTouch);

/** Touch players get touch control wording everywhere (Sentinel v8.0.0 #2/#3). */
const touchCopy = (t: string): string => (touch.isTouch || isTouch ? touchifyText(t) : t);

function flashHint(t: string, s = 3): void {
  const msg = touchCopy(touch.rewriteHint(t));
  if (isIntroHold() || cardVisible()) {
    queuedHint = { text: msg, dur: s };
    return;
  }
  hintOverride = msg;
  hintTimer = s;
}

let burnShieldT = 0;
let sunMotesCollected = 0;
let lampFlareT = 0;
let wasInLamp = true;
let readingPause = false;
let forceReadingPause = false;
const tutCoached = new Set<string>();
let prevSw0 = 0;
let prevT2Solved = 0;
let prevT3Solved = 0;
let lastTutObjKey = '';
let tutObjChangedAt = 0;

function showCurrentTutorialTip(): void {
  if (state !== 'play' || isIntroHold() || cardVisible() || W.def?.id !== 'first-light') return;
  const oz = W.def.origin ? W.def.origin[1] : 0;
  const lz = P.pos.z - oz;
  const sw = W.sw || [];
  const t1Done = !!sw[0];
  const t2Done = !!(sw[1] && sw[3]);
  const t3Done = !!(sw[4] && sw[6]);
  let title = 'TUTORIAL TIP';
  let body = '';
  let tone: 'info' | 'warn' | 'burn' | 'good' = 'info';
  if (lz < 48) {
    title = 'WARMUP · MOVEMENT, JUMP & SPRINT';
    body = 'Move with `W A S D` and look with **Mouse**. Hold `Space` to jump **Meadow Brook** & the **Fallen Oak Log** (tap twice to double-jump), hold `Shift` to **Sprint**, and grab golden **Sun-Motes** (+18% light & 1.4 s burn shield)!';
  } else if (!t1Done && lz < 64) {
    title = 'TRIAL I / 3 · THE SUN-PRISM MIRROR';
    body = 'Trace the glowing ground **Conduit** from Gate I to the shaded **Solar Receptor** on the **right**. Walk to the **Sun-Prism Mirror** on the **left** and press `F` until its live **Golden Sunbeam** strikes the Receptor to unlock Gate I!';
    tone = 'info';
  } else if (lz < 137) {
    title = 'JOURNEY TO TRIAL II · LAMPS & SEARING BURN';
    body = 'Rest inside **Stile Lamp** or **Spinegate Lamp** (`E` to wait / hold `E` to skip). When the violet **Anti-Sun** rises, open ground turns to twilight shade — and **object shadows BURN 3× faster**! Sprint (hold `Shift`) to shake off creeping shade.';
    tone = 'warn';
  } else if (lz < 175) {
    title = 'JOURNEY TO TRIAL II · FIGURE-8 ORBIT';
    body = 'Weave through the **pink-flowering hedgerows** while dodging drifting cloud shadows and shelter at **Hedgewatch Lamp** for Trial II!';
    tone = 'info';
  } else if (!t2Done && lz < 204) {
    title = 'TRIAL II / 3 · SHADOW-SHUTTER & SLUICE BELL';
    body = 'Gate II needs **2 Lock Orbs**! **Left**: pull the **Shutter Lever** (`F`) to slide the stone Shadow-Shutter aside, then rotate the **Sun-Prism** (`F`) so its golden beam crosses the ditch into the Receptor. **Right**: jump Sluice Ditch (`Space`) and ring the **Sluice Bell** (`F`)!';
    tone = 'warn';
  } else if (!t3Done && lz < 245) {
    title = 'TRIAL III / 3 · TWIN-SUN CONJUNCTION';
    body = 'Gate III needs **BOTH suns**! **Right (☀)**: rotate the **Sun-Prism** (`F`) in golden sunlight to charge the Sun Orb. **Left (☾)**: lower the **Basin Shutter** (`F` beside **Waystone Lamp**), rotate the **Eclipse Prism** (`F`), and wait at the Lamp (`E`) until the **Anti-Sun** fires its **Violet Eclipse Beam**!';
    tone = 'warn';
  } else {
    title = 'FINALE · ASCEND TO FIRST BLOOM!';
    body = 'All three Trials are solved and **Gate III** is open! Wait for golden sunlight (or grab a **Sun-Mote** and sprint) and leap up **Bloom Knoll** into the glowing **First Bloom**!';
    tone = 'good';
  }
  promptCtrl.show({ id: 'manual_tut_tip', title, body, tone, dur: 12.5, once: false, persist: false, manual: true }, W.def.id);
}

function coachOnce(
  id: string,
  title: string,
  body: string,
  tone: 'info' | 'warn' | 'burn' | 'good' = 'info',
  dur = 9.5,
  priority = false
): void {
  if (tutCoached.has(id) || state !== 'play' || isIntroHold() || cardVisible()) return;
  // Don't clobber an unread zone prompt unless this is an urgent reactive cue (burn, gate opened, etc.)
  if (!priority && promptCtrl.state && promptCtrl.state.remaining > 2.5) return;
  tutCoached.add(id);
  promptCtrl.show({ id: `coach_${id}`, title, body, tone, dur, once: false, persist: false }, W.def?.id || 'l1');
}

/** Current Level 1 objective (step label + one-line HTML), shared by the objective pill and style c stuck hints. */
function tutorialObjective(): { step: string; html: string } {
  const oz = W.def.origin ? W.def.origin[1] : 0;
  const lz = P.pos.z - oz;
  const sw = W.sw || [];
  const t1Done = !!sw[0];
  const t2Orbs = (sw[1] ? 1 : 0) + (sw[3] ? 1 : 0);
  const t2Done = t2Orbs === 2;
  const t3Sun = !!sw[4];
  const t3Ecl = !!sw[6];
  const t3Orbs = (t3Sun ? 1 : 0) + (t3Ecl ? 1 : 0);
  const t3Done = t3Orbs === 2;
  let step: string;
  let html: string;
  if (lz < 26) {
    step = 'Warmup · Dawn Meadow';
    html = 'Walk north (<kbd>WASD</kbd>) &amp; touch the glowing <b>Sun-Mote</b>';
  } else if (lz < 48) {
    step = 'Warmup · Brook & Log';
    html = 'Jump (<kbd>Space</kbd>) over Brook &amp; Oak Log · double-jump for height';
  } else if (!t1Done && lz < 86) {
    step = 'Trial I / 3 · The Sun-Prism (0/1 ☀)';
    html = 'Rotate the left <b>Sun-Prism Mirror</b> (<kbd>F</kbd>) to shine into the right Receptor';
  } else if (t1Done && lz < 86) {
    step = 'Trial I Solved · Stile Lamp';
    html = 'Reach <b>Stile Lamp</b> ahead — tap/hold <kbd>E</kbd> to wait for sun';
  } else if (lz < 137) {
    step = 'Journey · Spine Hollow';
    html = 'Sprint to <b>Spinegate Lamp</b> — dodge 3&times; burn shadows!';
  } else if (lz < 175) {
    step = 'Journey · Bramble Meadow';
    html = 'Pass pink hedgerows &amp; clouds to <b>Hedgewatch Lamp</b>';
  } else if (!t2Done && lz < 204) {
    step = `Trial II / 3 · Shadow & Chime (${t2Orbs}/2)`;
    const parts: string[] = [];
    if (!sw[3]) parts.push(sw[2] ? 'aim left <b>Mirror</b> (<kbd>F</kbd>)' : 'open left <b>Shutter</b> &amp; aim Mirror (<kbd>F</kbd>)');
    if (!sw[1]) parts.push('jump right ditch &amp; ring <b>Sluice Bell</b> (<kbd>F</kbd>)');
    html = parts.join(' &middot; ');
  } else if (t2Done && lz < 204) {
    step = 'Trial II Solved · Crestwatch Lamp';
    html = 'Cross through opened <b>Gate II</b> north to <b>Crestwatch Lamp</b>!';
  } else if (!t3Done && lz < 245) {
    step = `Trial III / 3 · Twin-Sun (${t3Orbs}/2 · ${t3Sun ? '☀✓' : '☀'} ${t3Ecl ? '☾✓' : '☾'})`;
    const parts: string[] = [];
    if (!t3Sun) parts.push('aim right <b>Sun-Prism</b> (<kbd>F</kbd>)');
    if (!t3Ecl) parts.push(sw[5] ? 'aim left <b>Eclipse Prism</b> &amp; catch <b>Anti-Sun</b> (<kbd>E</kbd> at Lamp)' : 'lower left <b>Basin Shutter</b> (<kbd>F</kbd>) &amp; aim <b>Eclipse Prism</b>');
    html = parts.join(' &middot; ');
  } else {
    step = 'All 3 Trials Solved · Bloom Knoll';
    html = 'Ascend Bloom Knoll into the glowing <b>First Bloom</b>!';
  }
  return { step, html };
}

function updateTutorialObjective(cardUp: boolean): void {
  const wrap = $('tutObj');
  if (!wrap) return;
  // style c (minimal) keeps the screen clear: the objective only surfaces as a stuck hint
  if (state !== 'play' || cardUp || W.def?.id !== 'first-light' || promptCtrl.style === 'c') {
    wrap.classList.add('hidden');
    return;
  }
  const { step, html } = tutorialObjective();
  wrap.classList.remove('hidden');
  const key = `${step}|${html}`;
  // phones: the objective dims to a quiet line 6 s after it changes (tap it for the tip)
  wrap.classList.toggle('quiet', !!(touch.isTouch || isTouch) && performance.now() - tutObjChangedAt > 6000);
  if (key !== lastTutObjKey) {
    lastTutObjKey = key;
    tutObjChangedAt = performance.now();
    const sEl = $('tutObjStep');
    const tEl = $('tutObjText');
    const onTouch = !!(touch.isTouch || isTouch);
    if (sEl) sEl.textContent = `${step} · ${onTouch ? 'tap for tip' : 'H: tip'}`;
    if (tEl) tEl.innerHTML = onTouch ? touchifyText(html) : html;
    wrap.classList.toggle('tappable', onTouch);
  }
}

const physics = createPhysicsEngine({
  getWorld: () => W,
  getBoxes: () => boxes,
  getCyls: () => cyls,
  getRamps: () => ramps,
  getTerrain: () => activeTerrain,
  getState: () => state,
  getClockT: () => clockT,
  keys,
  touchMove: touch.move,
  sfx,
  embers,
  flashHint,

  capture: CAPTURE,
});
const { P, findGround } = physics;

// Foto (primitive fallback + async GLB)
const fotoPrim = buildPrimitiveFoto(scene, texKit.glowTex, texKit.ringTex, (m, inc) => babylon.addShadowCaster(m, inc));
const { player, primRoot, fotoMat, body, head, legs, tail, halo, pLight, lightRing, ringMat } = fotoPrim;
// Foto's light follows the player node instead of being its child. Hiding Foto when he goes dark used to disable the light with him,
// which dropped one light from every lit material and recompiled ~28 PBR shaders right at the death / rekindle (a multi-second
// stall on first death). The light now stays enabled and goes to zero intensity while Foto is hidden, so the shaders never change.
pLight.parent = null;
ringMat.zOffset = -2;
ringMat.zOffsetUnits = -2;
const shadeTendrils = createShadeTendrils(scene);
const ringCols: Record<LightStatus, Color3> = {
  sun: C(1, 0.83, 0.3),
  lamp: C(1, 0.7, 0.36),
  dapple: C(0.68, 0.95, 0.48),
  shade: C(0.76, 0.45, 1.0),
};
const fotoBright = hexToColor3(0x7ff6ff);
const fotoDim = hexToColor3(0x3a2a48);
const fotoBodyBright = hexToColor3(0xeaffff);
const fotoBodyDim = hexToColor3(0x3c3640);

let foto: FotoController | null = null;
let airT = 0;
let lastJumps = 0;
let deathPuff = false;
let lampGlowDim = 1;
const fxPos = new Vector3();

// Preview: the GLB URL carries the build sha so a page and its Foto model always come from the same deploy (no mixed old/new).
const FOTO_SRC = (typeof window !== 'undefined' && (window as any).LUMEN_FOTO) || (__LUMEN_PREVIEW__ ? `assets/foto.glb?v=${LUMEN_SHA}` : 'assets/foto.glb');
loadFoto(scene, FOTO_SRC, {
  scale: 1.15,
  glow: 0.36,
  rim: 0.95,
  selfLight: 0.16,
  addShadowCaster: (m, inc) => babylon.addShadowCaster(m, inc),
})
  .then((f) => {
    foto = f;
    f.root.parent = player;
    primRoot.setEnabled(false);
    f.play('idle', 0, 1);
  })
  .catch((err) => console.warn('Lumen: Foto model failed to load, using simple Foto', err && err.message));

function fotoCore(): Vector3 {
  if (foto && foto.bones.fx_core) {
    foto.bones.fx_core.computeWorldMatrix(true);
    fxPos.copyFrom(foto.bones.fx_core.getAbsolutePosition());
    return fxPos;
  }
  return fxPos.set(P.pos.x, P.pos.y + 0.55, P.pos.z);
}

// ---------------------------------------------------------------- Art packs, FxKit, Level Audio
const SHARED_PACK_NAMES = ['lumen-trees', 'lumen-trees-elder', 'lumen-foliage', 'lumen-village', 'lumen-mystic', 'lumen-temple'];
const L1_PACK_NAMES = ['Gate_Pasture', 'Gate_Sluice', 'Cloud_Puff', 'Fence_Meadow', 'Log_Oak', 'Hedge_Row', 'Cloud_Bank'];
const STANDALONE = typeof window !== 'undefined' && typeof (window as any).LUMEN_FOTO === 'string' && (window as any).LUMEN_FOTO.startsWith('data:');

let lib: AssetLib | null = null;
let fxKit: FxKit | null = null;
let counterSunFx: any = null;
let evilTint: any = null;
let evilTintAcc = 0;
let levelAudioReady = false;
let levelAudioStateHookedCtx: AudioContext | null = null;
let lampSyncPosX = 1e9;
let lampSyncPosZ = 1e9;
let evilOwnNow = false;
let l1PacksPromise: Promise<any> | null = null;
let gestureUnlockArmed = false;

function prefetchL1Packs(): void {
  if (!lib || l1PacksPromise) return;
  lib.prefetch(L1_PACK_NAMES);
}

function loadL1PacksIfNeeded(): Promise<any> {
  if (l1PacksPromise) return l1PacksPromise;
  if (!lib) return Promise.resolve();
  l1PacksPromise = lib.load(L1_PACK_NAMES).catch((e) => console.warn('L1 art packs unavailable', e));
  return l1PacksPromise;
}

function ensureLevelAudio(): void {
  if (levelAudioReady || !music.ctx) return;
  if (music.ctx.state === 'suspended') {
    if (levelAudioStateHookedCtx !== music.ctx) {
      levelAudioStateHookedCtx = music.ctx;
      const onState = () => {
        if (music.ctx && music.ctx.state === 'running') {
          music.ctx.removeEventListener('statechange', onState);
          ensureLevelAudio();
        }
      };
      music.ctx.addEventListener('statechange', onState);
    }
    return;
  }
  const bus = sfx.getBus && sfx.getBus();
  if (!bus) return;
  levelAudioReady = true;
  try {
    initLevelAudio(music.ctx, bus);
    setAudioHooks(levelAudioHooks as any);
    const ins = getLevelMusicInsert();
    if (ins && music.setDayInsert) music.setDayInsert(ins);
    if (!STANDALONE) {
      loadLevelAudioSamples(new URL('audio/v7/', location.href).href).catch(() => {});
    }
  } catch (e) {
    console.warn('Lumen audio init failed', e);
  }
}
music.onChange(() => { if (music.ctx) ensureLevelAudio(); });

function armGestureAudioUnlock(): void {
  if (gestureUnlockArmed || CAPTURE || NORENDER) return;
  gestureUnlockArmed = true;
  const unlock = () => {
    gestureUnlockArmed = false;
    removeEventListener('pointerdown', unlock, true);
    removeEventListener('keydown', unlock, true);
    removeEventListener('touchstart', unlock, true);
    music.start();
    ensureLevelAudio();
  };
  addEventListener('pointerdown', unlock, { capture: true, passive: true });
  addEventListener('keydown', unlock, { capture: true });
  addEventListener('touchstart', unlock, { capture: true, passive: true });
}

async function loadArt(): Promise<void> {
  const panel = document.querySelector('#start .panel');
  let note: HTMLParagraphElement | null = null;
  if (panel) {
    note = document.createElement('p');
    note.id = 'artLoadNote';
    note.textContent = 'Loading art…';
    note.style.opacity = '0.8';
    panel.appendChild(note);
  }
  // Eagerly decode all DREAM WebP data URLs so every dreamTex/dreamNormal is synchronous on Frame 0
  await texKit.preloadDreamTextures().catch(() => {});

  fxKit = new FxKit(scene, { quality, base: 'assets/v7/' });
  counterSunFx = fxKit.counterSun({ dist: 380 });
  evilTint = fxKit.evilTint({ cells: 36, cell: 1.5, threshold: 0.5, lead: 2.0 });
  fxKit.patchFotoRing(ringMat);

  if (STANDALONE) {
    note?.remove();
    return;
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    // Only attach wind sway to genuine alpha-tested foliage (Babylon PBRMaterial.alphaCutOff defaults to 0.4 on opaque rocks/buildings!)
    const tweak = (m: any, assetName: string) => {
      const isAlphaTest =
        m.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATEST ||
        m.transparencyMode === PBRMaterial.PBRMATERIAL_ALPHATESTANDBLEND;
      const isSolidProp = /rock|stone|cottage|wood|brick|plaster|iron|tile|trim|glass|bell|lamp|post|shrine|bark|trunk/i.test(
        `${m.name || ''} ${assetName || ''}`
      );
      if (isAlphaTest && !isSolidProp) matKit.addWind(m, 0.045, assetName);
    };
    const L = new AssetLib(scene, {
      base: 'assets/packs/',
      tweak,
      addShadowCaster: (m, inc) => babylon.addShadowCaster(m, inc),
    });
    const L7 = new AssetLib(scene, {
      base: 'assets/v7/',
      tweak,
      addShadowCaster: (m, inc) => babylon.addShadowCaster(m, inc),
    });
    const timeout = new Promise((_, rej) => {
      timer = setTimeout(() => rej(new Error('art pack load timeout')), 15000);
    });
    await Promise.race([
      Promise.all([
        L.load(SHARED_PACK_NAMES),
        L7.load(['lumen-v7']).catch((e) => {
          console.warn('Lumen pack unavailable', e);
          return null;
        }),
        fxKit.load().catch(() => null),
      ]),
      timeout,
    ]);
    L.mergeFrom(L7);
    lib = L;
    if (params.has('autoplay') || FAST || CAPTURE) {
      await L.load(L1_PACK_NAMES).catch((e) => console.warn('L1 art packs unavailable', e));
      l1PacksPromise = Promise.resolve();
    }
  } catch (e) {
    console.warn('Lumen art packs unavailable, using procedural visuals', e);
    lib = null;
  } finally {
    if (timer) clearTimeout(timer);
    note?.remove();
  }
}

await loadArt();

// ---------------------------------------------------------------- Engine Kit (K)
const promptCtrl = new PromptController({ isTouchFn: () => !!(touch.isTouch || isTouch), touchRewriteFn: touchifyText });
// Phone pass item 3: tutorial style a | b | c (?tutorial= wins, then the Feel Tuner's saved pick, then the default)
const TUT_STYLE_KEY = 'lumenTutorialStyle';
function resolveTutorialStyle(): TutorialStyle {
  const q = (params.get('tutorial') || '').toLowerCase();
  if (q === 'a' || q === 'b' || q === 'c') return q;
  try {
    const v = localStorage.getItem(TUT_STYLE_KEY);
    if (v === 'a' || v === 'b' || v === 'c') return v;
  } catch {
    // storage blocked
  }
  return DEFAULT_TUTORIAL_STYLE;
}
promptCtrl.setStyle(resolveTutorialStyle());
function setTutorialStyle(s: TutorialStyle, persist = true): boolean {
  if (s !== 'a' && s !== 'b' && s !== 'c') return false;
  promptCtrl.clear();
  stuckBestZ = -1e9;
  stuckSw = 0;
  stuckT = 0;
  stuckDeaths = 0;
  stuckCool = 0;
  promptCtrl.setStyle(s);
  lastTutObjKey = '';
  if (persist) {
    try { localStorage.setItem(TUT_STYLE_KEY, s); } catch { /* storage blocked */ }
  }
  return true;
}
const tutGuide = createTutorialGuide(scene);
// Style c stuck detector: no forward progress / no new switch for STUCK_SEC (or 2 deaths) -> one-line hint
const STUCK_SEC = Math.max(5, +(params.get('stuck') || 30));
let stuckT = 0;
let stuckBestZ = -1e9;
let stuckSw = 0;
let stuckDeaths = 0;
let stuckCool = 0;
let stuckShown = 0;
const objHtmlToMd = (h: string): string =>
  h.replace(/<kbd>([^<]*)<\/kbd>/g, '`$1`').replace(/<b>([^<]*)<\/b>/g, '**$1**').replace(/&amp;/g, '&').replace(/&middot;/g, '·').replace(/&times;/g, '×').replace(/<[^>]+>/g, '');
function tutToWorld(lx: number, lz: number): Vector3 {
  const o = W.def?.origin || [0, 0];
  const x = o[0] + lx;
  const z = o[1] + lz;
  return new Vector3(x, activeTerrain ? activeTerrain.groundAt(x, z) : findGround(x, z, 1e6), z);
}
const _hintProj = new Vector3();
let villageBubbleFade = 0;
let villageBubbleLast: { id: string; text: string; at: [number, number]; yOff: number; tone: string } | null = null;
function updateTutorialPresentation(dt: number, simDt: number, resting: boolean, waiting: boolean, introHold: boolean): void {
  const isL1 = W.def?.id === 'first-light';
  // Village Beat 4 polish: hide Prism 3 world bubble as soon as the Shortcut Shutter is open
  if (!isL1 && W.escort && promptCtrl.state?.id === 'village_beat4_hint' && W.escort.getState?.().puzzles?.shortcutShutterOpen) {
    promptCtrl.dismiss();
  }
  const st = promptCtrl.state;
  // a: pin the in-world hint over the spot it teaches (falls back to just above Foto when that spot is off-screen)
  const hintEl = $('tutHint');
  const cw = canvas.clientWidth || innerWidth;
  const ch = canvas.clientHeight || innerHeight;
  const hintTop = isL1 && isTemplePhone() ? (ch > cw ? TEMPLE_PHONE_HINT_TOP.portrait : TEMPLE_PHONE_HINT_TOP.landscape) : ch > cw ? 196 : 96;
  if (st && st.style === 'a' && hintEl && !hintEl.classList.contains('hidden')) {
    const vp = camera.viewport.toGlobal(cw, ch);
    const tm = scene.getTransformMatrix();
    const proj = (wp: Vector3) => Vector3.ProjectToRef(wp, Matrix.IdentityReadOnly, tm, vp, _hintProj).clone();
    let edge = false;
    let pr: Vector3 | null = null;
    if (st.at) {
      const wp = tutToWorld(st.at[0], st.at[1]);
      wp.y += 2.6;
      const p = proj(wp);
      if (p.z > 0 && p.z < 1 && p.x > 20 && p.x < cw - 20 && p.y > 20 && p.y < ch - 20) pr = p;
    }
    if (!pr) {
      if (!isL1 && st.at) {
        hintEl.classList.add('hidden');
      } else {
        pr = proj(new Vector3(P.pos.x, P.pos.y + 2.3, P.pos.z));
        edge = !!(st.at && isL1);
      }
    }
    if (pr) {
      const hw = (hintEl.offsetWidth || 200) / 2;
      const hh = hintEl.offsetHeight || 40;
      const x = clamp(pr.x, hw + 8, cw - hw - 8);
      // keep clear of the top HUD + goal pill (portrait ~190 px, landscape ~96 px) and of the touch controls
      // Phones in L1: also stay below the Temple of Light's sky slot (it is centred and sized to be seen at spawn).
      const y = clamp(pr.y, Math.min(hh + hintTop, ch * 0.58), ch * 0.58);
      hintEl.style.left = `${x.toFixed(0)}px`;
      hintEl.style.top = `${y.toFixed(0)}px`;
      hintEl.classList.toggle('edge', edge || Math.abs(x - pr.x) > 2 || Math.abs(y - pr.y) > 2);
    }
  }
  // Village environmental narrator world bubble (e.g. Hush Post memorial) — yields immediately to active tutorial bubbles/modals
  if (!isL1 && W.escort && hintEl) {
    if (st || state !== 'play' || introHold || isMenuOpen()) {
      villageBubbleFade = 0;
      villageBubbleLast = null;
    } else {
      const wb = W.escort.getWorldBubble?.() || null;
      if (wb) {
        villageBubbleLast = wb;
        villageBubbleFade = Math.min(1, villageBubbleFade + dt / 0.35);
      } else if (villageBubbleFade > 0) {
        villageBubbleFade = Math.max(0, villageBubbleFade - dt / 0.45);
        if (villageBubbleFade === 0) villageBubbleLast = null;
      }
      if (villageBubbleLast && villageBubbleFade > 0.01) {
        const vp = camera.viewport.toGlobal(cw, ch);
        const tm = scene.getTransformMatrix();
        const wp = tutToWorld(villageBubbleLast.at[0], villageBubbleLast.at[1]);
        wp.y += villageBubbleLast.yOff;
        const p = Vector3.ProjectToRef(wp, Matrix.IdentityReadOnly, tm, vp, _hintProj);
        if (p.z > 0 && p.z < 1 && p.x > 20 && p.x < cw - 20 && p.y > 20 && p.y < ch - 20) {
          if (hintEl.dataset.id !== villageBubbleLast.id || hintEl.textContent !== villageBubbleLast.text) {
            hintEl.textContent = villageBubbleLast.text;
            hintEl.dataset.id = villageBubbleLast.id;
            hintEl.dataset.html = villageBubbleLast.text;
          }
          hintEl.dataset.tone = villageBubbleLast.tone || 'info';
          hintEl.style.opacity = villageBubbleFade.toFixed(2);
          hintEl.classList.remove('hidden');
          const hw = (hintEl.offsetWidth || 220) / 2;
          const hh = hintEl.offsetHeight || 40;
          const x = clamp(p.x, hw + 8, cw - hw - 8);
          const y = clamp(p.y, Math.min(hh + hintTop, ch * 0.58), ch * 0.58);
          hintEl.style.left = `${x.toFixed(0)}px`;
          hintEl.style.top = `${y.toFixed(0)}px`;
          hintEl.classList.toggle('edge', Math.abs(x - p.x) > 2 || Math.abs(y - p.y) > 2);
        } else {
          hintEl.classList.add('hidden');
        }
      }
    }
  } else {
    villageBubbleFade = 0;
    villageBubbleLast = null;
  }
  // b: glowing guide ring + ghost demo at the hint's spot (subtitle text is rendered by PromptController)
  tutGuide.update(dt, st && st.style === 'b' && st.at && isL1 ? { at: st.at, demo: st.demo, tone: st.tone } : null, tutToWorld, clamp((st?.remaining ?? 0) / 1.1, 0, 1));
  // c: minimal, only a one-line hint when the player seems stuck
  if (promptCtrl.style === 'c' && isL1 && state === 'play' && !introHold) {
    const lz = P.pos.z - (W.def?.origin?.[1] || 0);
    const swc = (W.sw || []).reduce((a: number, b: number) => a + (b ? 1 : 0), 0);
    if (lz > stuckBestZ + 2.5 || swc > stuckSw) {
      stuckBestZ = Math.max(stuckBestZ, lz);
      stuckSw = Math.max(stuckSw, swc);
      stuckT = 0;
      stuckDeaths = 0;
    } else if (!resting && !waiting) {
      stuckT += simDt;
    }
    if (stuckCool > 0) stuckCool -= dt;
    if (stuckCool <= 0 && !st && (stuckT > STUCK_SEC || stuckDeaths >= 2)) {
      const o = tutorialObjective();
      if (promptCtrl.show({ id: 'stuck_hint', short: objHtmlToMd(o.html), tone: 'info', once: false, persist: false, stuck: true }, W.def?.id || 'l1')) stuckShown++;
      stuckCool = 30;
      stuckT = 0;
      stuckDeaths = 0;
    }
  }
}
const kitBundle = createEngineKit({
  babylon,
  texKit,
  matKit,
  lighting,
  physics,
  embers,
  smoke,
  prompts: promptCtrl,
  sfx,
  createTerrain,
  mazeWalls,
  evalMotion,
  getWorld: () => W,
  getStateRefs: () => ({
    root,
    boxes,
    cyls,
    ramps,
    occ,
    lamps,
    activeTerrain,
    animT,
    DAY,
    quality,
    lib,
    fxKit,
    evilTint,
    ctl: ctl(),
  }),
  flashHint,
  showToast,
  finishLevel: () => levelDone(),
  nudge: (pos, dur, slow) => physics.cameraNudge(pos, dur, slow),
});
const { K, flushBatches, updateGrassQuality, lodGroups } = kitBundle;

// ---------------------------------------------------------------- Game State & HUD helpers
let respawnT = 0;
let dayNum = 1;
let meter = 100;
let shadeTime = 0;
let deaths = 0;
let playTime = 0;
let deadT = 0;
let resting = false;
let restNight = false;
let waiting = false;
let sunSkip = false;
let checkpoint: LampEntry | null = null;
let expSmooth = 1;
let status: LightStatus = 'sun';
let lightStatus: MechLightStatus = 'sun';
let prevLightStatus: MechLightStatus = 'sun';
let mechDrainPerSec = 0;
let lampRestPressed = false;
let evilSmooth = 0;
let shadeAmt = 0;
let audioShade = 0;
let creepingDrainActive = false;
let deathCause: string | null = null;
let floorGloomT = 0;
let refillSfxT = 0;
let celT = 0;
let lowWarnLatched = false;
let lastWarnLead: number | null = null;
let sunSkipInfo: any = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
let sunSkipHintLatched = false;
let skipDoneLatch = false;
let lampBeaconT = 0;
let lampPromptT = 0;
let lampHoldT = 0;
let lampSkipFromTap = false;
let spotSkipCache = { wid: -1, x: 1e9, y: 1e9, z: 1e9, t: -1e9, sw: '', ok: false };
let hudDt = 1 / 60;
let lodT = 0;
let cardT = 0;
/** After the intro the Level 1 card waits for a key / tap instead of auto-fading after cardT (9 s of game time). Cleared by hideCard. */
let cardWaitsForInput = false;
let toastT = 0;
let goalCalloutT = 0;
let cardFullCount = 0;
let lastCardKind: 'full' | 'short' | null = null;
const seenCards = new Set<string>();

let solved: Record<string, number> = {};
try { solved = JSON.parse(localStorage.getItem('lumenSolved2') || '{}') || {}; } catch {}
if (solved['v7-first-light'] && !solved['first-light']) solved['first-light'] = solved['v7-first-light'];
let badges: Record<string, { best: number; clean: boolean }> = {};
try { badges = JSON.parse(localStorage.getItem('lumenBadges2') || '{}') || {}; } catch {}
if (badges['v7-first-light'] && !badges['first-light']) badges['first-light'] = badges['v7-first-light'];
let bestCompanions: Record<string, number> = {};
try { bestCompanions = JSON.parse(localStorage.getItem('lumenBestCompanions') || '{}') || {}; } catch {}
const isSolved = (i: number) => !!solved[LEVELS[i]?.id];
const saveBadges = () => { try { localStorage.setItem('lumenBadges2', JSON.stringify(badges)); } catch {} };
const firstUnsolved = () => {
  for (let i = 1; i < BASE_LEVEL_COUNT; i++) if (!isSolved(i)) return i;
  return 1;
};

const levelNames = LEVELS.map((d, i) =>
  i === 0
    ? { name: d.name, sub: d.sub || '' }
    : i === 1
      ? { name: `1. ${d.name}`, sub: /^Tutorial\b/i.test(d.sub || '') ? d.sub || '' : `Tutorial · ${d.sub || ''}` }
      : { name: `${i}. ${d.name}`, sub: d.sub || '' }
);

const worldAudioId = (w = W): string => {
  return (LEVELS[w.id] && LEVELS[w.id].id) || 'vale';
};

function playerSurface(): string {
  const y = findGround(P.pos.x, P.pos.z, P.pos.y + STEP);
  if (findGround.surface) return findGround.surface;
  if (W.surfaceAt) {
    const s = W.surfaceAt(P.pos.x, Math.max(P.pos.y, y), P.pos.z);
    if (s) return s;
  }
  if (W.floorSurface) return W.floorSurface;
  return 'grass';
}

const deadUiT = () => (W !== W0 ? 0.6 : foto ? 1.7 : 1.2);
const MAZE_DEATH_T = 3.5;

const ui = {
  fill: $('meterFill')!,
  status: $('status')!,
  dot: $('sunDot')!,
  clock: $('clock')!,
  hint: $('hint')!,
  prompt: $('prompt')!,
  vig: $('vignette')!,
  flash: $('flash')!,
  dist: $('dist')!,
  lampArrowWrap: $('lampArrowWrap'),
  lampArrow: $('lampArrow'),
  lampArrowName: $('lampArrowName'),
};

const MODAL_IDS = ['start', 'levels', 'lvlCard', 'lvlDone', 'dead', 'win'];
let touchHiddenReason: string | null = 'start';

// Phone pass item 1: on touch screens the secondary HUD (build stamp, graphics label, distance line, music,
// Restart and Gfx) collapses into a small tray behind a "⋯" button, so the game gets the screen.
let hudTrayBuilt = false;
let hudTrayTimer = 0;
function ensureHudTray(): void {
  if (hudTrayBuilt) return;
  const hud = $('hud');
  if (!hud) return;
  hudTrayBuilt = true;
  const more = document.createElement('button');
  more.id = 'hudMore';
  more.type = 'button';
  more.textContent = '⋯';
  more.title = 'Build stamp, graphics, restart, music';
  more.setAttribute('aria-label', 'More: build stamp, graphics, restart, music');
  const tray = document.createElement('div');
  tray.id = 'hudTray';
  for (const id of ['ver', 'qual', 'dist', 'music']) {
    const e = $(id);
    if (e) tray.appendChild(e);
  }
  const row = document.createElement('div');
  row.className = 'trayRow';
  for (const id of ['tRestart', 'tQual']) {
    const e = $(id);
    if (e) row.appendChild(e);
  }
  tray.appendChild(row);
  hud.append(more, tray);
  const root = document.documentElement;
  const setOpen = (open: boolean) => {
    root.classList.toggle('hudOpen', open);
    clearTimeout(hudTrayTimer);
    if (open) hudTrayTimer = window.setTimeout(() => root.classList.remove('hudOpen'), 9000);
  };
  for (const ev of ['pointerdown', 'touchstart', 'mousedown']) more.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  more.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setOpen(!root.classList.contains('hudOpen'));
  });
  for (const ev of ['pointerdown', 'touchstart']) tray.addEventListener(ev, () => setOpen(true), { passive: true });
  // Sentinel (Golden Dew follow-up): a tap anywhere outside the tray (and outside the "⋯" button) closes it.
  // Capture phase so game controls that stop propagation still count; the tap itself still reaches the game.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!root.classList.contains('hudOpen')) return;
      const t = e.target as Node | null;
      if (t && (tray.contains(t) || more.contains(t))) return;
      setOpen(false);
    },
    { capture: true, passive: true }
  );
}

function updateTouchVisibility(): void {
  let reason: string | null = null;
  for (const id of MODAL_IDS) {
    const el = $(id);
    if (el && !el.classList.contains('hidden')) {
      reason = id;
      break;
    }
  }
  if (!reason && state !== 'play') reason = state;
  const wasOpen = document.body.classList.contains('modal-open');
  touchHiddenReason = reason;
  const modalOpen = !!reason;
  document.body.classList.toggle('modal-open', modalOpen);
  const elT = $('touch');
  const activeTouch = !!(touch.isTouch || isTouch);
  if (modalOpen || !activeTouch) {
    if (elT) elT.classList.add('hidden');
    if (modalOpen && (!wasOpen || touch.move.x || touch.move.y || touch.hold.down || touch.sprintDown)) {
      touch.clear();
      release('sprint');
      release('restHeld');
    }
  } else {
    if (elT) elT.classList.remove('hidden');
  }
  if (activeTouch) ensureHudTray();
}

if (typeof MutationObserver !== 'undefined') {
  const modalObs = new MutationObserver(() => updateTouchVisibility());
  for (const id of MODAL_IDS) {
    const el = $(id);
    if (el) modalObs.observe(el, { attributes: true, attributeFilter: ['class'] });
  }
}

function currentDrainRate(ctx: any): number {
  if (ctx.lampNear || ctx.resting || ctx.inGoal) return 0;
  let rate = 0;
  if (ctx.onCanopyFloor) rate += 2 * (ctx.isDay ? W.rules.shade : W.rules.night);
  else if (ctx.mechDrainPerSec != null) return Math.max(0, ctx.mechDrainPerSec);
  else if (!ctx.isDay) rate += W.rules.night;
  else if (ctx.status === 'dapple') rate += W.rules.dapple;
  else if (ctx.status === 'shade') rate += W.rules.shade;
  return rate;
}

function lowLightWarn(m: number, drainRate: number, ctx: any = {}): boolean {
  return lowLightWarnDue({ meter: m, drainPerSec: drainRate, enteredWall: !!ctx.enteredWall, latched: !!ctx.latched });
}

const isGo = (e: any): boolean =>
  e.go ?? (typeof e.text === 'string' ? !/\b(close|closes|fall|falls|fade|fades|leave|leaves)\b/i.test(e.text) : true);

function eventFrac(e: any): number | null {
  if (!e) return null;
  if (typeof e.f === 'number') return e.f;
  if (e.when && typeof e.when.f === 'number') return e.when.f;
  return null;
}

function sundialEvents(w = W): any[] {
  const raw = (w && (w.events || (w.def && w.def.events))) || [];
  return raw.filter((e: any) => e && eventFrac(e) != null);
}

function isSkipMark(m: any): boolean {
  if (!m || typeof m.f !== 'number') return false;
  if (m.go === true || m.safe === true || m.skip === true) return true;
  if (m.go === false || m.safe === false || m.skip === false) return false;
  const lab = (m.label || '').toLowerCase();
  if (/\b(eclipse|dusk|night|close|fall|shade)\b/.test(lab)) return false;
  return /\b(go|lee|crossing|window|gate|porch|dawn|clear|open|safe|noon)\b/.test(lab);
}

function nextGoGap(): number {
  if (!W.def) return 1e9;
  if (W.def.suns && W.def.suns.binary) {
    // Next sunlight window in the binary sun orbit (26 s cycle)
    const per = W.def.suns.binaryPeriod || 26;
    const elapsed = clockT - DAY * (W.startF ?? 0.08);
    const cyc = ((elapsed % per) + per) % per;
    // Sunlight returns cleanly as phase crosses back out of Anti-Sun shade (~0.68 * per -> next cycle 0)
    const nextSunAt = per;
    const rem = nextSunAt - cyc;
    return rem > 0.5 ? rem : per;
  }
  let gGo = 1e9;
  const consider = (f: number | null) => {
    if (typeof f !== 'number') return;
    const g = (((f * DAY - clockT) % CYCLE) + CYCLE) % CYCLE;
    if (g > 0 && g < gGo) gGo = g;
  };
  for (const e of sundialEvents(W)) if (isGo(e)) consider(eventFrac(e));
  const marks = (W.def && W.def.marks) || [];
  for (const m of marks) if (isSkipMark(m)) consider(m.f);
  return gGo;
}

function nearestLampTo(pos: Vector3): LampEntry | null {
  let best: LampEntry | null = null;
  let bd = Infinity;
  for (let i = 0; i < lamps.length; i++) {
    const d = Vector3.Distance(pos, lamps[i].pos);
    if (d < bd) {
      bd = d;
      best = lamps[i];
    }
  }
  return best;
}

function lampDirText(l: LampEntry): string {
  const dx = l.pos.x - P.pos.x;
  const dz = l.pos.z - P.pos.z;
  const d = Math.hypot(dx, dz) || 1;
  const fx = -Math.sin(physics.camYaw);
  const fz = -Math.cos(physics.camYaw);
  const fwd = (dx * fx + dz * fz) / d;
  const rgt = (dx * -fz + dz * fx) / d;
  if (fwd > 0.4) return 'ahead';
  if (fwd < -0.4) return d < 10 ? 'just behind you' : 'behind you';
  return rgt > 0 ? 'to your right' : 'to your left';
}

function pulseLampBeacon(l: LampEntry | null, dur = 5.5): void {
  if (!l) return;
  lampBeacon.group.position.copyFrom(l.pos);
  lampBeaconT = dur;
  lampBeacon.visible = true;
}

function playOrQueueCue(cue: string | null, hintText: string | null = null, hintDur = 2.5): void {
  if (isIntroHold() || cardVisible()) {
    if (!queuedCues.has(cue)) queuedCues.set(cue, hintText ? { text: hintText, dur: hintDur } : null);
    return;
  }
  if (cue) sfx(cue);
  if (hintText) flashHint(hintText, hintDur);
}

function flushQueuedCues(): void {
  if (isIntroHold() || cardVisible()) return;
  if (queuedHint) {
    const h = queuedHint;
    queuedHint = null;
    hintOverride = h.text;
    hintTimer = h.dur;
  }
  if (!queuedCues.size) return;
  for (const [cue, h] of queuedCues) {
    if (cue) sfx(cue);
    if (h) flashHint(h.text, h.dur);
  }
  queuedCues.clear();
}

function emitCelebration(x: number, y: number, z: number): void {
  celT = 1.6;
  for (let i = 0; i < 120; i++) {
    const a = rand() * 6.28;
    const sp = rr(0.6, 4.2);
    const c0 = i % 3 === 0 ? C(3.2, 2.6, 1.0) : i % 3 === 1 ? C(2.6, 2.4, 1.8) : C(3.0, 2.2, 0.9);
    embers.emit(x, y + 0.9, z, Math.cos(a) * sp, rr(1.4, 5.2), Math.sin(a) * sp, rr(1.1, 2.6), 0.14, 0.02, 1, c0, emberWhite);
  }
}

// ---------------------------------------------------------------- Sky & Sun
const skyCols = {
  dayTop: C(0.18, 0.42, 0.85),
  dayHor: C(0.72, 0.86, 0.95),
  duskTop: C(0.36, 0.3, 0.62),
  duskHor: C(1.0, 0.6, 0.55),
  nightTop: C(0.01, 0.012, 0.04),
  nightHor: C(0.06, 0.05, 0.14),
};
const tmpC = new Color3();
const tmpC2 = new Color3();
const baseFogCol = new Color3();
const travelDirTmp = new Vector3(0, 0, 1);

const sunSnapC = new Vector3();
let sunSnapValid = false;

function setSunAt(t: number): { isDay: boolean; f: number } {
  const isDay = t < DAY;
  const f = isDay ? t / DAY : 1;
  const a = Math.PI * clamp(f, 0, 1);
  sunDir.set(Math.cos(a), Math.sin(a) * 0.87, -Math.sin(a) * 0.49).normalize();
  if (!isDay) sunDir.set(-1, -0.25, 0).normalize();
  if (W && W.mechanics && W.mechanics.sunAt) W.mechanics.sunAt(t, sunDir, isDay);
  return { isDay, f };
}
K.setSunAt = setSunAt;

const actTop = new Color3(), actHor = new Color3();
let actWF = 0, actWE = 0;
function updateSky(): { isDay: boolean; f: number; dayAmt: number } {
  const { isDay, f } = setSunAt(clockT);
  const th = W.theme || null;
  const el = sunDir.y;
  const dayAmt = smooth(-0.03, 0.2, el);
  const dusk = smooth(0.4, 0.05, el) * smooth(-0.08, 0.04, el);

  Color3.LerpToRef(skyCols.nightTop, skyCols.dayTop, dayAmt, tmpC);
  Color3.LerpToRef(tmpC, skyCols.duskTop, dusk * 0.6, tmpC);
  Color3.LerpToRef(skyCols.nightHor, skyCols.dayHor, dayAmt, tmpC2);
  Color3.LerpToRef(tmpC2, skyCols.duskHor, dusk * 0.8, tmpC2);

  if (th) {
    const tTop = th.skyTop instanceof Color3 ? th.skyTop : hexToColor3((th.skyTop as number) || 0);
    const tHor = th.skyHor instanceof Color3 ? th.skyHor : hexToColor3((th.skyHor as number) || 0);
    const mixAmt = (th.skyMix ?? 0.6) * (0.3 + 0.7 * dayAmt);
    Color3.LerpToRef(tmpC, tTop, mixAmt, tmpC);
    Color3.LerpToRef(tmpC2, tHor, mixAmt, tmpC2);
  }
  skyU.uPanoAmt.value = W.theme?.skyPano ?? 0.85;
  skyU.uTop.value.copyFrom(tmpC);
  skyU.uHor.value.copyFrom(tmpC2);
  skyU.uSun.value.copyFrom(sunDir);
  skyU.uSunCol.value.set(1.0, 0.75 - dusk * 0.25, 0.45 - dusk * 0.2).scaleToRef(isDay ? 1 : 0, skyU.uSunCol.value);

  // Scene linear fog color
  scene.fogColor.copyFrom(tmpC2).scaleToRef(0.9, scene.fogColor);
  if (th && th.fog) {
    const tf = th.fog instanceof Color3 ? th.fog : hexToColor3(th.fog as number);
    tmpC.copyFrom(tf).scaleToRef(0.25 + 0.75 * dayAmt, tmpC);
    Color3.LerpToRef(scene.fogColor, tmpC, th.fogMix ?? 0.7, scene.fogColor);
  }
  tmpC.set(0.78, 0.7, 0.9).scaleToRef(0.2 + 0.8 * dayAmt, tmpC);
  Color3.LerpToRef(scene.fogColor, tmpC, 0.18, scene.fogColor);

  // Babylon DirectionalLight & HemisphericLight (calibrated for crisp, rich sunlit-vs-shade contrast)
  sunLight.intensity = 3.55 * smooth(0.02, 0.15, el) * (th ? (th.sun ?? 1) : 1);
  sunLight.diffuse.set(1.0, 0.88 - dusk * 0.25, 0.68 - dusk * 0.3);
  sunLight.specular.copyFrom(sunLight.diffuse);

  hemiLight.intensity = (0.22 + 0.22 * dayAmt) * (th ? (th.hemi ?? 1) : 1);
  Color3.LerpToRef(new Color3(0.24, 0.28, 0.56), new Color3(0.42, 0.56, 0.78), dayAmt, hemiLight.diffuse);
  Color3.LerpToRef(new Color3(0.13, 0.13, 0.19), new Color3(0.24, 0.26, 0.32), dayAmt, hemiLight.groundColor); // v8.0.15 cool-slate shade lift

  const nf = isDay ? 0 : (clockT - DAY) / NIGHT;
  const ma = Math.PI * nf;
  const md = new Vector3(Math.cos(ma), Math.sin(ma) * 0.8 + 0.08, -0.4).normalize();
  skyU.uMoon.value.copyFrom(md);
  skyU.uNight.value = 1 - dayAmt;
  moonLight.intensity = (1 - dayAmt) * 0.35;
  moonLight.direction.set(-md.x, -md.y, -md.z);
  moonLight.position.copyFrom(md).scaleInPlace(100);

  // Align sun DirectionalLight to player position with exact orthonormal light-space texel snapping
  // (eliminates shadow edge crawling with zero large-coordinate drift even at world origin OX = 21000)
  const tgt = P.pos;
  const sunTgtY = activeTerrain ? tgt.y : 0;
  sunLight.direction.set(-sunDir.x, -sunDir.y, -sunDir.z);
  const sRightX = -sunDir.z;
  const sRightZ = sunDir.x;
  const sRLen = Math.hypot(sRightX, sRightZ);
  if (sRLen > 1e-4) {
    const rxU = sRightX / sRLen;
    const rzU = sRightZ / sRLen;
    // Orthonormal light-up: cross(sunFwd, sRight) where sunFwd = -sunDir, sRight = (rxU, 0, rzU)
    // Guaranteed orthogonal to both sunDir and sRight: dot(u, sunDir) == 0, |u| == 1
    const ux = -sunDir.y * rzU;
    const uy = -sunDir.z * rxU + sunDir.x * rzU;
    const uz = sunDir.y * rxU;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const uxU = ux / uLen, uyU = uy / uLen, uzU = uz / uLen;
    const mapSz = babylon.shadowGen.getShadowMap()?.getSize()?.width || 1024;
    const texel = (2 * 58) / mapSz;
    // Snap lattice is anchored at last frame's snapped centre (within a texel of Foto), not at the world origin.
    // The sun turns ~0.03 deg per frame; a lattice anchored 21 km away at the world origin would slide ~12 m
    // per frame at Foto, giving every shadow edge a new random sub-texel phase each frame (the fence/gate flicker).
    // Anchored here, rotation only moves the lattice by (texel x angle) per frame and translation snapping still holds.
    if (!sunSnapValid || Math.hypot(tgt.x - sunSnapC.x, sunTgtY - sunSnapC.y, tgt.z - sunSnapC.z) > 40) {
      sunSnapC.set(tgt.x, sunTgtY, tgt.z);
      sunSnapValid = true;
    }
    const ox = tgt.x - sunSnapC.x, oy = sunTgtY - sunSnapC.y, oz = tgt.z - sunSnapC.z;
    const rawR = ox * rxU + oz * rzU;
    const rawU = ox * uxU + oy * uyU + oz * uzU;
    const qR = Math.round(rawR / texel) * texel;
    const qU = Math.round(rawU / texel) * texel;
    let snapX = sunSnapC.x + rxU * qR + uxU * qU;
    let snapY = sunSnapC.y + uyU * qU;
    let snapZ = sunSnapC.z + rzU * qR + uzU * qU;
    // Slide along the light direction so the centre stays level with Foto (keeps the depth range centred; lattice unchanged).
    const along = (tgt.x - snapX) * sunDir.x + (sunTgtY - snapY) * sunDir.y + (tgt.z - snapZ) * sunDir.z;
    snapX += sunDir.x * along; snapY += sunDir.y * along; snapZ += sunDir.z * along;
    sunSnapC.set(snapX, snapY, snapZ);
    sunLight.position.set(snapX + sunDir.x * 120, snapY + sunDir.y * 120, snapZ + sunDir.z * 120);
  } else {
    sunLight.position.set(tgt.x + sunDir.x * 120, sunTgtY + sunDir.y * 120, tgt.z + sunDir.z * 120);
  }

  // Sundial HUD
  const df = isDay ? f : nf;
  ui.dot.setAttribute('cx', String(60 - 52 * Math.cos(Math.PI * df)));
  ui.dot.setAttribute('cy', String(60 - 52 * Math.sin(Math.PI * df)));
  ui.dot.setAttribute('fill', isDay ? '#ffd34d' : '#cfd8ff');
  const label = !isDay ? 'Night' : f < 0.1 ? 'Dawn' : f < 0.38 ? 'Morning' : f < 0.62 ? 'Midday' : f < 0.85 ? 'Afternoon' : 'Dusk';
  ui.clock.textContent = W === W0 ? `Day ${dayNum} · ${label}` : `${label}${waiting ? ' · waiting ⏩' : ''}`;

  if (W.mechanics) {
    W.mechanics.sky({ sun: sunLight, isDay, dayAmt, t: clockT });
    if (fxKit) {
      const eVis = { approach: 0, dim: 0, inhale: 0, swell: 0 };
      const ecl = W.mechanics.fx && W.mechanics.fx.eclipse;
      if (ecl && ecl.windows && ecl.windows.length) {
        const swMax = ecl.swell ?? 4;
        for (const [t0, t1] of ecl.windows) {
          const ev = fxKit.eclipse(clockT, t0, t1, swMax);
          if (ev.approach > eVis.approach) eVis.approach = ev.approach;
          if (ev.dim > eVis.dim) eVis.dim = ev.dim;
          if (ev.inhale > eVis.inhale) eVis.inhale = ev.inhale;
          if (ev.swell > eVis.swell) eVis.swell = ev.swell;
        }
      }
      baseFogCol.copyFrom(scene.fogColor);
      fxKit.applyEclipse(eVis, {
        sun: sunLight,
        hemi: hemiLight,
        scene,
        base: { sun: sunLight.intensity, hemi: hemiLight.intensity, fogColor: baseFogCol },
      });
      fxKit.liftShade(hemiLight, sunLight, 0.12);

      let csMode: string | null = null;
      if (counterSunFx) {
        const rm = W.mechanics.fx && W.mechanics.fx.roomAt ? W.mechanics.fx.roomAt(P.pos) : null;
        const wid = W.def?.id || '';
        const defaultMode =
          ecl || (W.mechanics.fx && W.mechanics.fx.evil) || /temple|hourpipe|drifting|rimeglass/.test(wid)
            ? 'full'
            : /gloamcap|prism/.test(wid)
              ? 'smudge'
              : 'hidden';
        const mode = W.mechanics.counterSunOverride || (rm && rm.counterSunMode) || defaultMode;
        csMode = mode;
        if (rm) {
          if (rm.from != null) counterSunFx.setRoom(rm.id, { dir: fxKit.bearingDir(rm.from) });
          else {
            if (rm.travel) travelDirTmp.set(rm.travel[0] ?? 0, 0, rm.travel[1] ?? 1);
            else travelDirTmp.set(0, 0, 1);
            counterSunFx.setRoom(rm.id, { travel: travelDirTmp, sunDir });
          }
        }
        counterSunFx.update(camera, sunDir, { mode, eclipse: eVis.approach, travel: travelDirTmp.set(0, 0, 1) });
      }

      const anti = W.mechanics.antiSun && W.mechanics.antiSun.enabled ? W.mechanics.antiSun : null;
      const isBinarySky = !!(W.def && W.def.suns && W.def.suns.binary);
      if (isBinarySky && anti && !anti.parked) csMode = 'full';
      else if (anti && anti.parked) csMode = 'faint';
      const ladder = csMode === 'hidden' ? 0 : csMode === 'faint' ? 0.2 : csMode === 'smudge' ? 0.45 : 1;
      const size = csMode === 'faint' ? 0.4 : csMode === 'smudge' ? 0.78 : isBinarySky ? 0.96 + 0.16 * (anti?.shade || 0) : 1;
      skyU.uAntiK.value = anti ? anti.k * ladder : 0;
      skyU.uAntiSize.value = anti && skyU.uAntiK.value > 0.001 ? size : 0;
      if (anti) {
        anti.shown = skyU.uAntiK.value;
        anti.mode = csMode;
        anti.size = skyU.uAntiSize.value;
        skyU.uAnti.value.copyFrom(anti.dir);
        skyU.uAntiCol.value.copyFrom(anti.color);
        // Deepen ambient shadow contrast when the Anti-Sun casts its shade wave
        // (scene.environmentIntensity is driven authoritatively in babylon.syncGrading())
        const sh = clamp(anti.shade || 0, 0, 1);
        if (sh > 0.01) {
          hemiLight.intensity *= 1 - 0.36 * sh;
          Color3.LerpToRef(hemiLight.diffuse, new Color3(0.24, 0.20, 0.36), sh * 0.55, hemiLight.diffuse);
          Color3.LerpToRef(scene.fogColor, new Color3(0.30, 0.28, 0.38), sh * 0.32, scene.fogColor);
        }
      }
      if (W._groundedWorld && W._groundedWorld.applySky) {
        W._groundedWorld.applySky({
          skyU,
          scene,
          hemi: hemiLight,
          sun: sunLight,
          counterSun: counterSunFx,
          checkpoint,
          dayFrac: clockT / DAY,
          goalReached: state === 'levelwon' || !!W._goalReached,
        });
      }
      if (anti && counterSunFx) counterSunFx.object.visible = false;
    }
  } else if (fxKit) {
    skyU.uAntiK.value = 0;
    skyU.uAntiSize.value = 0;
    fxKit.umbral.uSwell.value = 0;
    fxKit.umbral.uPulse.value = 0;
    if (counterSunFx) counterSunFx.object.visible = false;
  }

  // M4 fix2 (V2): village-only per-act sky palette. Runs LAST (after anti-shade fog, eclipse fx and any world sky layer) so
  // nothing downstream mutes it. Act = W.mechanics.activeOrbitPattern (the same key the HUD shows), eased so borders never snap.
  // Level 1's theme has no skyAct, so this block never runs there.
  if (th && th.skyAct) {
    // Act palette follows the act zone Foto stands in (local z), so the sky
    // changes with the route rather than lagging the orbit timer. Borders blend
    // with smoothstep: binary < ~165, eclipse ~262-288, figure-8 elsewhere.
    const A = th.skyAct, lz = P.pos.z - (W.def?.origin?.[1] || 0);
    const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const tE = ss(254, 264, lz) * (1 - ss(286, 296, lz));
    const tF = ss(155, 175, lz);
    actWF = tF;
    actWE = tE;
    Color3.LerpToRef(hexToColor3(A.binary[0]), hexToColor3(A.figure8[0]), actWF, actTop);
    Color3.LerpToRef(actTop, hexToColor3(A.eclipse[0]), actWE, actTop);
    Color3.LerpToRef(hexToColor3(A.binary[1]), hexToColor3(A.figure8[1]), actWF, actHor);
    Color3.LerpToRef(actHor, hexToColor3(A.eclipse[1]), actWE, actHor);
    const k = A.amt * (0.2 + 0.8 * dayAmt);
    Color3.LerpToRef(skyU.uTop.value, actTop, k, skyU.uTop.value);
    Color3.LerpToRef(skyU.uHor.value, actHor, k, skyU.uHor.value);
    Color3.LerpToRef(scene.fogColor, actHor, k * 0.55, scene.fogColor);
    if (A.pano != null) skyU.uPanoAmt.value = A.pano;
  }
  skyDome.syncUniforms();
  return { isDay, f, dayAmt };
}

// ---------------------------------------------------------------- Non-lamp Sun Skip
function scanSpotStaysSun(pos: Vector3, startT: number, untilDt: number): boolean {
  if (untilDt <= 0) return false;
  const sx = sunDir.x;
  const sy = sunDir.y;
  const sz = sunDir.z;
  const doorSolid = W.door ? W.door.solid : null;
  const lim = Math.min(untilDt, CYCLE);
  let ok = true;
  try {
    for (let d = 0; d <= lim; d += 1) {
      const tf = (startT + d) % CYCLE;
      setSunAt(tf);
      if (W.def) W.def.apply?.(W, K, tf, true);
      const e = tf >= DAY ? 0 : Math.max(sunExposure(pos), W.def && W.def.light ? W.def.light(W, K, pos) : 0);
      const li = W.mechanics && W.mechanics.lightInfoAt ? W.mechanics.lightInfoAt(pos, tf) : null;
      const ev = li && li.safe && li.value > 0.62 ? li.value : e;
      if (Math.max(e, ev) <= 0.62) {
        ok = false;
        break;
      }
    }
    if (ok && lim > 0) {
      const tf = (startT + lim) % CYCLE;
      setSunAt(tf);
      if (W.def) W.def.apply?.(W, K, tf, true);
      const e = tf >= DAY ? 0 : Math.max(sunExposure(pos), W.def && W.def.light ? W.def.light(W, K, pos) : 0);
      const li = W.mechanics && W.mechanics.lightInfoAt ? W.mechanics.lightInfoAt(pos, tf) : null;
      const ev = li && li.safe && li.value > 0.62 ? li.value : e;
      if (Math.max(e, ev) <= 0.62) ok = false;
    }
  } finally {
    sunDir.set(sx, sy, sz);
    if (W.def) W.def.apply?.(W, K, clockT, true);
    if (W.door && doorSolid !== null) W.door.on(doorSolid);
  }
  return ok;
}

function canNonLampSunSkip(force = false): boolean {
  if (W === W0 || state !== 'play') return false;
  const gap = nextGoGap();
  if (gap <= 3 || gap >= 1e8) return false;
  const sw = W.sw ? W.sw.join(',') : '';
  if (
    !force &&
    spotSkipCache.wid === W.id &&
    spotSkipCache.sw === sw &&
    Math.abs(clockT - spotSkipCache.t) < 0.5 &&
    Math.hypot(P.pos.x - spotSkipCache.x, P.pos.y - spotSkipCache.y, P.pos.z - spotSkipCache.z) < 0.35
  ) {
    return spotSkipCache.ok;
  }
  const ok = scanSpotStaysSun(P.pos, clockT, Math.max(0, gap - 3));
  spotSkipCache = { wid: W.id, x: P.pos.x, y: P.pos.y, z: P.pos.z, t: clockT, sw, ok };
  return ok;
}

function stopSunSkip(reason: string, hintMsg: string | null = null, showLamp = false): void {
  waiting = false;
  sunSkip = false;
  if (reason === 'window') skipDoneLatch = true;
  sunSkipInfo = { active: false, until: null, reason, atLamp: false, _rem: 0 };
  if (showLamp && lamps.length) {
    const l = nearestLampTo(P.pos);
    pulseLampBeacon(l, 5.5);
    lampPromptT = 5.5;
    flashHint(hintMsg || `Rest at the ${l!.name} (${lampDirText(l!)}) to skip.`, 4.5);
  } else if (hintMsg) {
    flashHint(hintMsg, 2.5);
  }
}

// ---------------------------------------------------------------- World build & enter
function buildWorld(i: number): WorldInstance {
  const def = LEVELS[i];
  const g = new TransformNode(def.id, scene);
  g.setEnabled(false);
  const w: WorldInstance = {
    id: i,
    def,
    group: g,
    boxes: [],
    cyls: [],
    ramps: [],
    occ: [],
    lamps: [],
    inter: [],
    sw: [],
    theme: null,
    terrain: null,
    terrainMesh: null,
    day: def.day ?? 160,
    night: def.night ?? 40,
    startF: def.startF ?? 0.08,
    rules: def.rules ? { ...def.rules } : { shade: 14, night: 14, dapple: 3, sun: 30 },
    floorY: def.floorY ?? 0,
    killY: def.killY ?? -1e9,
  };
  const keep: [TransformNode, BoxCollider[], CylCollider[], RampCollider[], Occluder[], LampEntry[], any] = [
    root,
    boxes,
    cyls,
    ramps,
    occ,
    lamps,
    activeTerrain,
  ];
  if (def.terrain) {
    w.terrain = createTerrain(def.terrain, def.origin || [0, 0], def.bounds || null);
    w.bounds = w.terrain.bounds.slice();
    w.floorSurface = w.terrain.surface;
  }
  useArrays(w);
  if (w.terrain && def.terrain?.mesh !== false) {
    w.terrainMesh = w.terrain.buildMesh(K, { quality });
    w.terrainMesh.group.parent = w.group;
  }
  activateLevelPhysics(def.id, TUNE as unknown as Record<string, number>, TUNE_DEFAULTS as unknown as Record<string, number>);
  def.build?.(K, w);
  if (w.terrain && !w.terrainMesh && def.terrain?.mesh !== false) {
    activeTerrain = w.terrain;
    w.terrainMesh = w.terrain.buildMesh(K, { quality });
    w.terrainMesh.group.parent = w.group;
    if (!w.bounds) w.bounds = w.terrain.bounds.slice();
  }
  attachMechanics(K, w);
  flushBatches();
  applyMossSafety(w.group, quality, texKit.tex);
  updateGrassQuality(quality);
  [root, boxes, cyls, ramps, occ, lamps, activeTerrain] = keep;
  const th = def.theme || {};
  w.theme = {
    skyTop: hexToColor3(th.skyTop ?? 0x4c88c4),
    skyHor: hexToColor3(th.skyHor ?? 0xffe0c0),
    skyMix: th.skyMix ?? 0.6,
    fog: hexToColor3(th.fog ?? 0xc6dfd2),
    fogMix: th.fogMix ?? 0.7,
    fogNear: th.fogNear ?? 40,
    fogFar: th.fogFar ?? 200,
    hemi: th.hemi ?? 1,
    sun: th.sun ?? 1,
    skyAct: th.skyAct, // village-only per-act palette (undefined for Level 1)
  };
  return w;
}

function goalNameFor(w: WorldInstance): string {
  return w && w.def ? w.def.goalName || 'Goal' : 'Sun Beacon';
}

function goalDistFor(w: WorldInstance): number {
  if (w && w.goal) return Math.round(Math.hypot(P.pos.x - w.goal.x, P.pos.z - w.goal.z));
  return 0;
}

function goalCalloutText(w: WorldInstance): string {
  const name = goalNameFor(w);
  const d = goalDistFor(w);
  return d > 0 ? `✦ Goal: Reach the ${name} (${d} m)` : `✦ Goal: Reach the ${name}`;
}

function hideGoalCallout(): void {
  setHidden('goalCallout', true);
  goalCalloutT = 0;
}

function showGoalCallout(w: WorldInstance, dur = 6): void {
  const el = $('goalCallout');
  if (!el || toastT > 0 || cardVisible()) return;
  el.textContent = goalCalloutText(w);
  el.classList.remove('hidden');
  el.style.opacity = '1';
  goalCalloutT = dur;
}

function hideToast(): void {
  setHidden('lvlToast', true);
  toastT = 0;
}

function showToast(msg: string, dur = 4.2): void {
  hideGoalCallout();
  const el = $('lvlToast');
  if (el) {
    el.textContent = touchCopy(msg);
    el.classList.remove('hidden');
    el.style.opacity = '1';
  }
  toastT = dur;
}

function showShortCard(w: WorldInstance): void {
  hideCard(true);
  hideGoalCallout();
  const el = $('lvlToast');
  if (el && w.def) {
    const tag = w.id === 1 ? 'Level 1 · Tutorial' : `Level ${w.id}`;
    el.textContent = `${tag} · ${w.def.name}`;
    el.classList.remove('hidden');
    el.style.opacity = '1';
  }
  toastT = 1.6;
  lastCardKind = 'short';
}

function showCard(w: WorldInstance): void {
  hideToast();
  hideGoalCallout();
  if (w.def) seenCards.add(w.def.id);
  cardFullCount++;
  lastCardKind = 'full';
  const nEl = $('lvlCardN');
  if (nEl) nEl.textContent = w.id === 1 ? 'Level 1 · Tutorial' : `Level ${w.id}`;
  const tEl = $('lvlCardT');
  if (tEl && w.def) tEl.textContent = w.def.name;
  const sEl = $('lvlCardS');
  if (sEl && w.def) sEl.textContent = w.def.sub || '';
  const cg = $('lvlCardG');
  if (cg) cg.textContent = goalCalloutText(w);
  const ci = $('lvlCardI');
  if (ci && w.def) ci.innerHTML = touch.rewriteHint(w.def.intro || '');
  const cp = $('lvlCardP');
  if (cp) cp.textContent = touch.isTouch || isTouch ? 'Tap anywhere to begin' : 'Press any key to begin';
  const card = $('lvlCard');
  if (card) {
    card.classList.remove('hidden');
    card.style.opacity = '1';
  }
  cardT = 9;
  updateTouchVisibility();
}

function hideCard(silent = false): void {
  const wasVisible = cardVisible();
  setHidden('lvlCard', true);
  cardT = 0;
  cardWaitsForInput = false;
  flushQueuedCues();
  updateTouchVisibility();
  if (!silent && wasVisible && state === 'play' && toastT <= 0) showGoalCallout(W);
}

function lockPointer(): void {
  if (isTouch || !canvas.requestPointerLock || params.has('autoplay')) return;
  // preview: keep the cursor free while the Feel Tuner is open so its controls stay clickable
  if (__LUMEN_PREVIEW__ && (window as any).__feelTuner?.open) return;
  try {
    const r: any = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  } catch {}
}

function enterWorld(i: number, opts: { noCard?: boolean; short?: boolean } = {}): void {
  const targetIdx = i >= 0 && i < LEVELS.length ? i : 1;
  let w = worlds[targetIdx];
  if (!w) w = worlds[targetIdx] = buildWorld(targetIdx);

  // Zero leaving world's evil light & anti-sun shade
  {
    const lv = W.mechanics;
    const ev = lv && lv.evilSun;
    if (ev && ev.light) ev.light.intensity = 0;
    if (lv && lv.antiSun) {
      lv.antiSun.shade = 0;
      lv.antiSun.shadeTarget = 0;
    }
  }

  W.group.setEnabled(false);
  W = w;
  useArrays(w);
  w.group.setEnabled(true);
  document.body.classList.toggle('lvl-village', w.def?.id === 'village');
  spiritHudOnEnter(!!w.escort);
  if (w.mechanics && w.mechanics.antiSun) {
    w.mechanics.antiSun.shade = 0;
    w.mechanics.antiSun.shadeTarget = 0;
  }
  if (w.mechanics && w.mechanics.setOrbitPattern) {
    w.mechanics.setOrbitPattern(w.def?.suns?.binaryPattern || 'auto');
  }

  DAY = w.day;
  NIGHT = w.night;
  CYCLE = DAY + NIGHT;
  const lt = params.get('lt');
  clockT = DAY * (w === W0 ? (params.has('t') ? parseFloat(params.get('t')!) : 0.13) : lt !== null ? parseFloat(lt) : w.startF);
  dayNum = 1;
  meter = 100;
  resting = false;
  waiting = false;
  sunSkip = false;
  shadeTime = 0;
  deaths = 0;
  playTime = 0;
  expSmooth = 1;
  shadeAmt = 0;
  burnShieldT = 0;
  sunMotesCollected = 0;
  lampFlareT = 0;
  wasInLamp = true;
  tutCoached.clear();
  prevSw0 = 0;
  prevT2Solved = 0;
  prevT3Solved = 0;
  lastTutObjKey = '';
  shadeTendrils.reset();
  creepingDrainActive = false;
  physics.resetMotion();
  w.resetSunMotes?.();
  deathCause = null;
  floorGloomT = 0;
  refillSfxT = 0;
  celT = 0;
  physics.clearNudge();
  lowWarnLatched = false;
  lastWarnLead = null;
  physics.resetWaterHints();
  sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
  sunSkipHintLatched = false;
  skipDoneLatch = false;
  lampBeaconT = 0;
  lampBeacon.visible = false;
  lampPromptT = 0;
  lampHoldT = 0;
  spotSkipCache.wid = -1;
  queuedCues.clear();
  queuedHint = null;
  hintTimer = 0;
  hintOverride = '';
  babylon.setBloomBoost(0);

  if (w.def) w.def.reset?.(w, K);

  evilSmooth = 0;
  lightStatus = 'sun';
  prevLightStatus = 'sun';
  mechDrainPerSec = 0;
  lampRestPressed = false;
  w._rimeLit = false;
  w._goalReached = false;
  if (fxKit) {
    const sx = w.def?.start ? w.def.start[0] : 0;
    const sz = w.def?.start ? w.def.start[2] : 0;
    fxKit.setLamps(w.lamps, sx, sz);
    lampSyncPosX = sx;
    lampSyncPosZ = sz;
  }
  if (counterSunFx) counterSunFx.clearRoom();
  if (evilTint) {
    evilTint.uniforms.uEvilRect.value.w = 0;
    evilTint.setWave(0, 0, 0, 0, 0, -1, 0, 0, 0);
    if (!w.escort) evilTint.setLanternPool(0, 0, 0, 0);
    evilTintAcc = 0;
  }
  villageBubbleFade = 0;
  villageBubbleLast = null;
  if (ui.fill && ui.fill.parentElement) {
    ui.fill.parentElement.style.boxShadow = '';
    ui.fill.parentElement.style.borderColor = '';
  }
  checkpoint = w === W0 ? lamps[0] || null : w.startLamp || null;

  warnKeys.clear();
  evTick = -1;
  promptCtrl.clear();
  stuckBestZ = -1e9;
  stuckSw = 0;
  stuckT = 0;
  stuckDeaths = 0;
  stuckCool = 0;
  for (const e of w.def ? sundialEvents(w) : []) delete e._last;

  const st = w.def?.start || [0, 0, -77, 0];
  const stY =
    st[1] == null && w.terrain
      ? w.terrain.groundAt(st[0], st[2])
      : w.terrain
        ? Math.max(st[1], w.terrain.groundAt(st[0], st[2]))
        : st[1];
  P.pos.set(st[0], stY, st[2]);
  P.vel.set(0, 0, 0);
  P.face = st[3] || 0;
  physics.camYaw = P.face + Math.PI;
  physics.camPitch = 0.20;
  P.climbing = false;
  P.ground = true;

  const th = w.theme;
  scene.fogStart = th ? (th.fogNear ?? 55) : 55;
  scene.fogEnd = th ? (th.fogFar ?? 230) : 230;
  physics.updateCamera(camera, 1, 0, true);

  // Sundial marks
  const g = $('dialMarks');
  if (g) {
    g.innerHTML = '';
    for (const m of w.def ? w.marks || w.def.marks || [] : []) {
      const a = Math.PI * m.f;
      const x = 60 - 52 * Math.cos(a);
      const y = 60 - 52 * Math.sin(a);
      const x2 = 60 - 43 * Math.cos(a);
      const y2 = 60 - 43 * Math.sin(a);
      const labelR = m.labelR != null && isFinite(m.labelR) ? m.labelR : 34;
      const lx = 60 - labelR * Math.cos(a), ly = 60 - labelR * Math.sin(a) + 3;
      const lbl = m.label || '';
      const bg = w.def?.id === 'village' && lbl ? `<rect class="mkBg" x="${(lx - Math.max(12, lbl.length * 2.5 + 3)).toFixed(1)}" y="${(ly - 7.5).toFixed(1)}" width="${(Math.max(24, lbl.length * 5 + 6)).toFixed(1)}" height="10" rx="3.5" ry="3.5"/>` : '';
      g.insertAdjacentHTML(
        'beforeend',
        `<g class="mk" data-f="${m.f}"><line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${m.color}" stroke-width="2.5"/>${bg}<text x="${lx}" y="${ly}" fill="${m.color}" font-size="8" text-anchor="middle">${lbl}</text></g>`
      );
    }
  }

  setHidden('dead', true);
  setHidden('lvlDone', true);
  setHidden('win', true);
  if (state === 'levelwon' || state === 'won' || state === 'dead') state = 'play';
  // The intro's card is up and the viewer has not dismissed it: a later re-entry (the fallback startGame) must not swap it for the short toast.
  if (w.def && introCardShown && !opts.noCard && cardVisible()) {
    cardWaitsForInput = true;
  } else if (w.def && !opts.noCard) {
    if (opts.short || seenCards.has(w.def.id)) showShortCard(w);
    else showCard(w);
  } else {
    hideToast();
    hideCard(true);
    hideGoalCallout();
  }
  music.setWorld(worldAudioId(w));
  updateSky();
  updateTouchVisibility();
  // Level 1 look C polish (Paul's pick): applied once at load, before the shader prep below
  if (targetIdx === 1)
    applyLookPolish(scene, w.group, w.lamps, TUNE.lampSafeRadiusMul, (x, z) => (w.terrain ? w.terrain.groundAt(x, z) : findGround(x, z, 1e6)));
  // Kick off Babylon 9 async shader chunk preparation immediately so Frame 1 renders all PBR/Standard meshes
  try { scene.isReady(true); } catch {}
}

// ---------------------------------------------------------------- Intro cutscene (first start of a new game)
// Plays once before Level 1 on the first Play (localStorage flag), `?intro=1` forces it, `?intro=0` disables it.
// Headless test runs (navigator.webdriver) and capture/fast/norender/autoplay/standalone builds skip it unless forced.
let introHoldsLoop = false;
let introForceUsed = false;
function introAllowed(): boolean {
  if (CAPTURE || FAST || NORENDER || STANDALONE || params.has('autoplay')) return false;
  return params.get('intro') !== '0';
}
function wantsFirstRunIntro(): boolean {
  if (!introAllowed() || isIntroPlaying()) return false;
  if (params.get('intro') === '1' && !introForceUsed) return true;
  if (navigator.webdriver) return false;
  return !introSeen();
}
/** Pause game music / SFX while the intro plays; returns a function that resumes them. The game's AudioContext can be
 *  created or resumed by gesture handlers that run around the click (touch unlock, music.start), so while the intro
 *  holds the audio, any switch back to 'running' is suspended again. */
function holdGameAudio(): () => void {
  let wasRunning = !!music.ctx && music.ctx.state === 'running';
  let held = true;
  setLevelAudioHold(true);
  const enforce = () => {
    const c = music.ctx;
    if (!held || !c) return;
    if (c.state === 'running') { wasRunning = true; c.suspend().catch(() => {}); }
  };
  enforce();
  const iv = setInterval(enforce, 100);
  return () => {
    held = false;
    clearInterval(iv);
    setLevelAudioHold(false);
    const cc = music.ctx;
    if (wasRunning && cc && cc.state === 'suspended') cc.resume().catch(() => {});
  };
}
// Level 1 is loaded and built BEHIND the intro, including a couple of warm-up renders so shaders are compiled and the GPU has
// drained, so the intro's end fades straight into the Level 1 card. The build blocks the main thread for seconds and the warm-up
// frames can back the GPU up, so it all happens BEFORE the first frame (the intro's loading ring is up meanwhile, Skip works);
// done mid-playback it froze the video for 1.5-2.5 s (Sentinel cebb919 [Low]). If the viewer skips before it is done, the
// overlay shows a loading ring on the fade instead of bare black.
// Soft budget: the synchronous build cannot be interrupted, so on a slow device it alone may take seconds. If it has already used
// PREP_BUDGET_MS by the time it ends, the first frame is not held any longer for the warm-up renders + GPU drain: the video starts
// and the warm-up runs when the video ends, behind the closing fade (its loading ring already covers a level that is not ready).
// `?prepbudget=<ms>` overrides it (0 = always defer; used by the tests).
const PREP_BUDGET_MS = 4000;
interface IntroPrep { level: number; cardPending: boolean; started: boolean; built: boolean; deferred: boolean; ready: boolean; failed: boolean; promise: Promise<void> | null }
const introPrep: IntroPrep = { level: -1, cardPending: false, started: false, built: false, deferred: false, ready: false, failed: false, promise: null };
let introWarmPromise: Promise<void> | null = null;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** A couple of real frames so shaders are compiled, then wait until the GPU has finished them. Software / slow GPUs queue them
 *  for seconds, and that backlog would otherwise delay the video's frames right after playback starts (Sentinel cebb919 [Low]). */
function warmUpLevel(): Promise<void> {
  if (introWarmPromise) return introWarmPromise;
  introWarmPromise = (async () => {
    try {
      const t = performance.now();
      for (let i = 0; i < 90; i++) {
        await nextFrame();
        try { renderScene(); } catch {}
        let ok = false;
        try { ok = scene.isReady(); } catch { ok = true; }
        if ((ok && i >= 1) || performance.now() - t > 10000) break;
      }
      try { await babylon.settleGpu(); } catch {}
      introPrep.ready = true;
    } catch (e) {
      introPrep.failed = true;
      console.warn('Lumen: level warm-up behind the intro failed; it will load after the intro', e);
    }
  })();
  return introWarmPromise;
}
/** `title`: started from the idle title screen (before any Play gesture): the level card is held back until the intro is over. */
function prepareLevelBehindIntro(level: number, title = false): Promise<void> {
  if (introPrep.promise) return introPrep.promise;
  introPrep.started = true;
  introPrep.level = level;
  introPrep.cardPending = title;
  const t0 = performance.now();
  const budget = params.has('prepbudget') ? Math.max(0, +params.get('prepbudget')! || 0) : PREP_BUDGET_MS;
  introPrep.promise = (async () => {
    try {
      try { await loadL1PacksIfNeeded(); } catch {}
      await nextFrame();
      await new Promise((r) => setTimeout(r, 60));
      const tb = title ? performance.now() : t0; // title prep is idle time: only the synchronous build counts against the budget
      // Once Play was pressed the intro may already be revealing the card, so a prebuild that finishes late must not hide it (noCard).
      enterWorld(level, title && !introForceUsed ? { noCard: true } : {}); // state stays 'start', so nothing runs; the card is already up (non-title)
      introPrep.built = true;
      if (performance.now() - tb >= budget) introPrep.deferred = true; // the warm-up waits for the end of the video
      else await warmUpLevel();
    } catch (e) {
      introPrep.failed = true;
      console.warn('Lumen: level prep behind the intro failed; it will load after the intro', e);
    }
  })();
  return introPrep.promise;
}
/** The Level 1 card after the intro, shown exactly once per intro: the full card (never the short toast), waiting for a key / tap.
 *  The title-screen prebuild enters the world with noCard, so this is what puts the card up; calling it again (onDone during the
 *  fade, then when the overlay is gone) changes nothing, and it never re-shows a card the viewer has already dismissed. */
let introCardShown = false;
let titlePrepTimer = 0;
function showIntroCard(): void {
  if (introCardShown || !introPrep.built || introPrep.failed) return;
  const w = W;
  if (!w.def) return;
  introCardShown = true;
  introPrep.cardPending = false;
  showCard(w);
  cardWaitsForInput = true;
}
/** Resolves once the scene has really drawn a frame (scene.onAfterRenderObservable) AFTER the level is entered and its card / HUD are up,
 *  and the browser has had a frame to present it. The intro keeps its loading ring until then, so the closing fade never shows a
 *  bare black screen: the overlay only starts to fade once the game behind it has been drawn. Capped, so it can never hang. */
function drawFrameBehindOverlay(capMs = 3000): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    const fin = () => { if (done) return; done = true; requestAnimationFrame(() => requestAnimationFrame(() => resolve())); };
    try { scene.onAfterRenderObservable.addOnce(() => fin()); } catch { fin(); return; }
    requestAnimationFrame(() => { try { renderScene(); } catch { fin(); } });
    setTimeout(fin, capMs);
  });
}
function enterPreparedGame(): void {
  setHidden('start', true);
  setHidden('levels', true);
  setHidden('hud', false);
  if (cardVisible()) cardWaitsForInput = true; // the viewer has just watched a cutscene: the card waits for a key / tap
  state = 'play';
  if (touch.isTouch || isTouch) touch.show();
  updateTouchVisibility();
  lockPointer();
}
function beginNewGame(level: number): void {
  if (!wantsFirstRunIntro()) { if (titlePrepTimer) { clearTimeout(titlePrepTimer); titlePrepTimer = 0; } releaseBackgroundFetches(); startGame(level, { defer: true }); return; }
  introForceUsed = true;
  introCardShown = false;
  if (titlePrepTimer) { clearTimeout(titlePrepTimer); titlePrepTimer = 0; } // no title-screen prebuild (noCard) can start after Play
  // A title-screen prep for this level (see the boot code) is kept: the game is usually already built when Play is pressed.
  if (!(introPrep.promise && !introPrep.failed && introPrep.level === level)) {
    introPrep.started = introPrep.built = introPrep.deferred = introPrep.ready = introPrep.failed = false;
    introPrep.promise = null;
    introPrep.cardPending = false;
    introWarmPromise = null;
  }
  setHidden('start', true);
  setHidden('levels', true);
  setHidden('hud', true);
  // The game's ~60 audio downloads were already held back at boot (see below) so the video gets the bandwidth.
  holdBackgroundFetches();
  // Unlock the game's AudioContext inside this gesture (iOS), then hold it silent until the intro is over.
  if (!CAPTURE && !NORENDER) { music.start(); ensureLevelAudio(); }
  const restore = holdGameAudio();
  introHoldsLoop = true;
  void prepareLevelBehindIntro(level);
  void playIntro({
    params,
    isReady: () => introPrep.ready,
    holdStart: () => introPrep.ready || introPrep.failed || introPrep.deferred,
    onDone: async (reason) => {
      if (reason !== 'failed') markIntroSeen();
      releaseBackgroundFetches();
      void prepareLevelBehindIntro(level);
      // wait (the overlay shows its loading ring) until the level is built, with a safety cap
      await Promise.race([introPrep.promise!.then(() => (introPrep.deferred && !introPrep.ready && !introPrep.failed ? warmUpLevel() : undefined)), new Promise((r) => setTimeout(r, 40000))]);
      // The game stays paused (state 'start', loop held) while the overlay fades: nothing the viewer presses during the fade can
      // reach or start it. It is entered only once the overlay is gone (below). The HUD is shown so the fade reveals the card.
      showIntroCard(); // before the fade, so the fade reveals the card (the card lives in #hud)
      if (introPrep.built && !introPrep.failed) {
        setHidden('hud', false);
        await drawFrameBehindOverlay(); // the ring stays up until the game has drawn a frame behind the overlay
      }
      restore();
      armGestureAudioUnlock();
    },
  }).then(() => {
    // the overlay is gone (the input shield stays up for one more second)
    introHoldsLoop = false;
    if (introPrep.ready) { showIntroCard(); enterPreparedGame(); } // the overlay is gone: the card is up (no-op if already shown)
    else if (introPrep.built && !introPrep.failed) { showIntroCard(); enterPreparedGame(); } // built on the title, only the warm-up was deferred
    else { startGame(level, { defer: true }); cardWaitsForInput = true; }
  }).finally(() => releaseBackgroundFetches());
}
/** Level select "Watch Intro": replays the intro and returns to level select. Never touches the seen flag or progress. */
function watchIntroFromLevels(): void {
  if (isIntroPlaying()) return;
  const lv = $('levels');
  lv?.classList.add('hidden');
  document.exitPointerLock?.();
  const restore = holdGameAudio();
  introHoldsLoop = true;
  void playIntro({
    params,
    onDone: () => {
      introHoldsLoop = false;
      lv?.classList.remove('hidden');
      restore();
      updateTouchVisibility();
    },
  });
}

function startGame(level?: number, opts: { gesture?: boolean; defer?: boolean } = {}): void {
  if (!isIntroPlaying()) releaseBackgroundFetches();
  setHidden('start', true);
  setHidden('hud', false);
  setHidden('levels', true);
  if (!CAPTURE && !NORENDER) {
    if (opts.gesture === false) armGestureAudioUnlock();
    else {
      music.start();
      ensureLevelAudio();
    }
  }
  const target = typeof level === 'number' ? level : 1;
  const finish = () => {
    enterWorld(target);
    state = 'play';
    if (touch.isTouch || isTouch) touch.show();
    updateTouchVisibility();
    lockPointer();
  };
  if (opts.defer && !FAST && !CAPTURE && opts.gesture !== false) {
    setTimeout(() => {
      Promise.resolve(loadL1PacksIfNeeded())
        .catch(() => {})
        .then(() => requestAnimationFrame(finish));
    }, 0);
    return;
  }
  finish();
}

function die(cause?: string | boolean): void {
  if (state !== 'play') return;
  if (W.def?.id) runHook(W.def.id, 'onFotoDies', { levelId: W.def.id, t: clockT, sw: swSnapshot(W.sw), sfx }, typeof cause === 'string' ? cause : undefined);
  stuckDeaths++;
  waiting = false;
  sunSkip = false;
  sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
  floorGloomT = 0;
  lowWarnLatched = false;
  lampPromptT = 0;
  lampHoldT = 0;
  const c = cause === true ? 'fell' : cause || (clockT >= DAY ? 'night' : 'shade');
  deathCause = c;
  state = 'dead';
  // Desktop play locks the pointer to the canvas, which sends every mouse event to the canvas, so a click on
  // Rekindle never reached the button (Sentinel 9433fff). Free the cursor while Foto is down; respawn re-locks it.
  if (document.pointerLockElement) document.exitPointerLock?.();
  deadT = 0;
  deaths++;
  meter = 0;
  sfx('die');
  for (let i = 0; i < 90; i++) {
    const a = rand() * 6.28;
    const s = rr(0.3, 1.4);
    smoke.emit(P.pos.x + rr(-0.3, 0.3), P.pos.y + rr(0.2, 0.9), P.pos.z + rr(-0.3, 0.3), Math.cos(a) * s, rr(0.6, 2), Math.sin(a) * s, rr(1.5, 3), 0.25, 1.4, 0.55, deathSmokeA, deathSmokeB);
  }
  for (let i = 0; i < 70; i++) {
    const a = rand() * 6.28;
    const s = rr(0.5, 2.5);
    embers.emit(P.pos.x, P.pos.y + 0.5, P.pos.z, Math.cos(a) * s, rr(1, 3.5), Math.sin(a) * s, rr(0.6, 1.6), 0.09, 0.02, 1, emberA, emberB);
  }
  setHidden('dead', true);
  const reason = c === 'fell' ? 'Foto fell into the gloom.' : c === 'night' ? 'Night swallowed the last of his light.' : 'The shade drank the last of his light.';
  const cpLabel = checkpoint ? checkpoint.name : 'entrance';
  const dtEl = $('deadText');
  if (dtEl) dtEl.textContent = touchCopy(`${reason} Foto will rekindle at the ${cpLabel}.`);
  if (W !== W0) flashHint(reason, 2.5);
  if (W.mechanics && c === 'shade' && (lightStatus === 'burning' || lightStatus === 'antiShade' || lightStatus === 'umbral')) {
    const shadeReason =
      lightStatus === 'burning'
        ? "Searing Shade Burn (3× damage) drained Foto's light! Stay out of wall, tree, bush, and cloud shadows when the Anti-Sun rises — or wait in a golden Lamp (E)."
        : lightStatus === 'antiShade'
          ? "The Anti-Sun's shade drained Foto's light. Shelter inside a golden Lamp (E) when the Anti-Sun rises, or sprint cleanly to the next Lamp!"
          : "The creeping shade drained Foto's light. Keep moving or sprint away from nearby object shadows!";
    W.mechanics.lastDeathKind = lightStatus;
    if (dtEl) dtEl.textContent = touchCopy(`${shadeReason} Foto will rekindle at the ${cpLabel}.`);
    if (W !== W0) flashHint(shadeReason, 4.0);
  } else if (W.mechanics) {
    W.mechanics.lastDeathKind = null;
  }
  updateTouchVisibility();
}

function respawn(): void {
  clearAll();
  floorGloomT = 0;
  lowWarnLatched = false;
  lampPromptT = 0;
  lampHoldT = 0;
  spotSkipCache.wid = -1;
  physics.resetWaterHints();
  let c = checkpoint;
  const hasLevers = !!(W.sw && W.sw.length);
  const keepState = !hasLevers
    ? 'the sun stays as it was'
    : W.def && W.def.id === 'first-light'
      ? 'the gate, the bell and the sun stay as they were'
      : 'levers and the sun stay as they were';

  if (W !== W0 && !c && W.def?.start) {
    const st = W.def.start;
    if (W.def.startOK && !W.def.startOK(W, K, clockT)) {
      const t1 = W.startF * DAY;
      clockT = clockT < t1 ? t1 : t1 + CYCLE;
      if (clockT >= CYCLE) {
        clockT -= CYCLE;
        dayNum++;
      }
      flashHint(`Foto rekindles at the entrance at the next dawn${hasLevers ? ` (${keepState})` : ''}.`, 4);
    } else {
      flashHint(`Foto rekindles at the entrance (${keepState}).`, 3);
    }
    const sy = activeTerrain ? Math.max(st[1] ?? -1e9, activeTerrain.groundAt(st[0], st[2])) : st[1];
    P.pos.set(st[0], sy, st[2]);
    P.face = st[3] || 0;
  } else {
    c = c || lamps[0];
    if (c) {
      const safeSpot = typeof W.safeRespawn === 'function' ? W.safeRespawn(c) : null;
      if (safeSpot) {
        const sy = activeTerrain ? activeTerrain.groundAt(safeSpot.x, safeSpot.z) : safeSpot.y;
        P.pos.set(safeSpot.x, sy + 0.05, safeSpot.z);
      } else {
        const ro = c.respawn || [1.6, 1.6];
        const rx = c.pos.x + ro[0];
        const rz = c.pos.z + ro[1];
        const ry = activeTerrain ? Math.max(activeTerrain.groundAt(rx, rz), findGround(rx, rz, c.pos.y + 2)) : c.pos.y;
        P.pos.set(rx, ry + 0.05, rz);
      }
      const L = ctl();
      flashHint(`Foto rekindles at the ${c.name}${W === W0 ? '' : ` (${keepState}). ${L.act} ${L.rest} to wait for the next window.`}`, 3.5);
    }
  }
  if (P.pos.y < W.killY) {
    const fb = W.startLamp || lamps[0];
    if (fb) {
      const fro = fb.respawn || [1.6, 1.6];
      const fx = fb.pos.x + fro[0];
      const fz = fb.pos.z + fro[1];
      const fy = activeTerrain ? activeTerrain.groundAt(fx, fz) : fb.pos.y;
      P.pos.set(fx, fy + 0.05, fz);
      checkpoint = fb;
    }
  }
  P.vel.set(0, 0, 0);
  P.climbing = false;
  const menuOpen = isMenuOpen();
  meter = 100;
  shadeTime = 0;
  expSmooth = 1;
  burnShieldT = 0;
  lampFlareT = 0;
  wasInLamp = true;
  shadeTendrils.reset();
  creepingDrainActive = false;
  physics.resetMotion();
  state = menuOpen ? 'paused' : 'play';
  setHidden('dead', true);
  ui.flash.style.opacity = '0';
  respawnT = 8;
  sfx('rekindle');
  physics.updateCamera(camera, 1, 0, true);
  updateTouchVisibility();
  if (!menuOpen) lockPointer();
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

function goNextLevel(): void {
  if (state !== 'levelwon') return;
  const nx = W.id + 1 < BASE_LEVEL_COUNT ? W.id + 1 : 1;
  setHidden('lvlDone', true);
  startGame(nx);
}

function levelDone(): void {
  if (state !== 'play' || !W.def) return;
  hideGoalCallout();
  state = 'levelwon';
  waiting = false;
  sunSkip = false;
  sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
  document.exitPointerLock?.();
  const sid = W.def.id;
  const rec = Math.round(playTime);
  solved[sid] = Math.min(solved[sid] || 1e9, rec);
  try { localStorage.setItem('lumenSolved2', JSON.stringify(solved)); } catch {}
  const prev = badges[sid] || { best: 1e9, clean: false };
  badges[sid] = { best: Math.min(prev.best ?? 1e9, rec), clean: !!(prev.clean || deaths === 0) };
  saveBadges();
  let savedLine: string | null = null;
  if (W.escort && typeof W.escort.getState === 'function') {
    const es = W.escort.getState();
    const total = Array.isArray(es.creatures) ? es.creatures.length : 13;
    const rescued = es.rescuedCount ?? 0;
    const prevBest = bestCompanions[sid] ?? 0;
    const best = Math.max(prevBest, rescued);
    bestCompanions[sid] = best;
    try { localStorage.setItem('lumenBestCompanions', JSON.stringify(bestCompanions)); } catch {}
    savedLine = `Companions saved: ${rescued}/${total} · Best: ${best}/${total}`;
  }
  if (!W.def.rimeLantern) sfx('chime');
  W._goalReached = true;
  if (W.mechanics && W.mechanics.onLevelDone) W.mechanics.onLevelDone();

  const dt = $('lvlDoneT');
  if (dt) dt.textContent = `${W.def.name} solved`;
  const dx = $('lvlDoneX');
  if (dx) dx.textContent = `${W.def.outro || ''} (${fmtTime(playTime)}, ${deaths} time${deaths === 1 ? '' : 's'} gone dark)`;
  const bEl = $('lvlDoneBadges');
  if (bEl) {
    const bits = [`Best ${fmtTime(badges[sid].best)}`];
    if (savedLine) bits.unshift(savedLine);
    if (deaths === 0) bits.push('Never went dark');
    else if (badges[sid].clean) bits.push('Never-went-dark earned');
    const L = ctl();
    // M4 fix1 (D3): a preview sandbox level (index past the base list, e.g. the village) has no next level: no Next prompt
    if (W.id < BASE_LEVEL_COUNT) bits.push(`${L.act} ${L.next} for the next level`);
    bEl.textContent = bits.join(' · ');
  }
  const nx = W.id + 1 < BASE_LEVEL_COUNT ? W.id + 1 : 1;
  const nb = $('nextBtn');
  if (nb) {
    const sandbox = W.id >= BASE_LEVEL_COUNT; // the sandbox replays itself (Level 1 keeps its Replay: First Light)
    nb.textContent = sandbox ? `Replay: ${W.def.name}` : nx === 1 && W.id >= BASE_LEVEL_COUNT - 1 ? `Replay: ${LEVELS[1].name}` : `Next: ${LEVELS[nx].name}`;
    nb.onclick = () => {
      setHidden('lvlDone', true);
      startGame(sandbox ? W.id : nx);
    };
  }
  setHidden('lvlDone', false);
  updateTouchVisibility();
  emitCelebration(P.pos.x, P.pos.y, P.pos.z);
}

function toggleLevelMenu(): void {
  const el = $('levels');
  if (!el) return;
  if (!el.classList.contains('hidden')) {
    el.classList.add('hidden');
    if (state === 'paused') {
      state = 'play';
      lockPointer();
    } else if (state === 'levelwon') {
      setHidden('lvlDone', false);
    }
    updateTouchVisibility();
    return;
  }
  const list = $('levelList');
  if (list) {
    list.innerHTML = '';
    if (introAllowed()) {
      const ib = document.createElement('button');
      ib.className = 'lvlBtn lvlIntro';
      ib.id = 'watchIntroBtn';
      ib.innerHTML = '<span>Watch Intro</span><small>The opening cutscene · about a minute</small>';
      ib.onclick = (e) => { e.stopPropagation(); watchIntroFromLevels(); };
      list.appendChild(ib);
    }
    MENU_ORDER.forEach((i) => {
      const n = levelNames[i];
      const b = document.createElement('button');
      b.className = 'lvlBtn' + (W.id === i && state !== 'start' ? ' cur' : '');
      const bd = badges[LEVELS[i].id];
      const bc = bestCompanions[LEVELS[i].id];
      const extra =
        i && isSolved(i)
          ? ` · best ${fmtTime(bd?.best ?? solved[LEVELS[i].id] ?? 0)}${bc != null ? ` · best saved ${bc}/13` : ''}${bd?.clean ? ' · never went dark' : ''}`
          : '';
      b.innerHTML = `<span>${n.name}${i && isSolved(i) ? ' <i>✓</i>' : ''}</span><small>${n.sub}${extra}</small>`;
      b.onclick = (e) => {
        e.stopPropagation();
        el.classList.add('hidden');
        startGame(i);
      };
      list.appendChild(b);
    });
    list.scrollTop = 0;
  }
  if (state === 'play') {
    state = 'paused';
    document.exitPointerLock?.();
  } else if (state === 'dead') {
    document.exitPointerLock?.();
  }
  el.classList.remove('hidden');
  el.scrollTop = 0;
  const pnl = el.querySelector('.panel');
  if (pnl) pnl.scrollTop = 0;
  updateTouchVisibility();
}

function nearestInter() {
  let best: any = null;
  let bd = 1e9;
  for (const it of W.inter || []) {
    const d = Math.hypot(P.pos.x - it.pos.x, P.pos.z - it.pos.z);
    if (d < (it.r || 2.2) && Math.abs(P.pos.y - it.pos.y) < 2.2 && d < bd) {
      bd = d;
      best = it;
    }
  }
  return best;
}

// ---------------------------------------------------------------- Quality, FPS & Telegraphs
let fps = 60;
let fpsOn = params.has('fps');
let fpsLastFrame = performance.now();
let fpsUiT = 0;
let fpsFirst = true;
let fpsWorst = 0;
let fpsWorstT = 0;
let fpsStats = { fps: 60, ms: 16.7, worst: 16.7, calls: 0, tris: 0 };

function renderFpsOverlay(): void {
  const el = $('fpsOverlay');
  if (!el || !fpsOn) return;
  const t = fpsStats.tris;
  const trisTxt = t >= 1e6 ? (t / 1e6).toFixed(2) + 'M' : t >= 1e3 ? Math.round(t / 1e3) + 'k' : String(t);
  el.textContent = `${Math.round(fpsStats.fps)} fps · ${fpsStats.ms.toFixed(1)}ms (max ${fpsStats.worst.toFixed(1)}) · ${fpsStats.calls} calls · ${trisTxt} tris · ${quality}`;
}

function setFpsOverlay(on: boolean): void {
  fpsOn = !!on;
  setHidden('fpsOverlay', !fpsOn);
  if (fpsOn) renderFpsOverlay();
}

function toggleFps(on?: boolean): boolean {
  setFpsOverlay(on === undefined ? !fpsOn : !!on);
  return fpsOn;
}

function setQuality(q: QualityTier): void {
  quality = q;
  try { localStorage.setItem('lumenQuality', q); } catch {}
  babylon.setQuality(q);
  applyParticleTier(q);
  updateGrassQuality(q);
  applyMossSafety(W.group, q, texKit.tex);
  const qEl = $('qual');
  if (qEl) qEl.textContent = qualityLabel(q, isTouch || touch.isTouch);
  const desc = q === 'high' ? 'High (bloom, fog, god rays)' : q === 'mobile' ? 'Mobile (light bloom, balanced)' : 'Low (faster)';
  flashHint(`Graphics quality: ${desc}`, 2);
  if (fpsOn) renderFpsOverlay();
}

const warnKeys = new Map<string, number>();
let evTick = -1;
let creepT = 0;
let creepOwn = false;
let creepHintT = 0;
let creepCount = 0;
const creepPts: { x: number; z: number; y: number; ok: boolean; n?: number; l?: number }[] = [];
const _creepOcc: Occluder[] = [];
let teleInfo: any = { warn: null, next: null, inSec: null, creep: 0, own: false };

function updateTelegraphs(dt: number): void {
  const ts = resting ? 45 : waiting ? 12 : 1;
  const f = clockT / DAY;
  const ws = (state === 'play' && W.def && W.warns) || [];
  const now = new Set<string>();
  for (const w of ws) {
    now.add(w.key);
    if (!warnKeys.has(w.key)) {
      warnKeys.set(w.key, animT);
      playOrQueueCue((w.key || '').startsWith('tele_') && levelAudioReady ? null : 'warn', '⚠ ' + w.text, 2.5);
    }
  }
  for (const k of [...warnKeys.keys()]) if (!now.has(k)) warnKeys.delete(k);

  const evs = W.def ? sundialEvents(W) : [];
  let next: any = null;
  let gBest = 1e9;
  let nextGo: any = null;
  let gGo = 1e9;
  for (const e of evs) {
    const ef = eventFrac(e)!;
    const g = (((ef * DAY - clockT) % CYCLE) + CYCLE) % CYCLE;
    if (state === 'play' && !isIntroHold() && e._last !== undefined && e._last < 30 && g > e._last + 1 && e.text) {
      if (!(e.levelAudio && levelAudioReady)) sfx(isGo(e) ? 'open' : 'tick');
      flashHint(e.text + '.', 3);
      if (waiting && isGo(e)) {
        waiting = false;
        sunSkip = false;
        sunSkipInfo = { active: false, until: null, reason: 'window', atLamp: false, _rem: 0 };
        flashHint(e.text + '. Foto stops waiting.', 3.5);
      }
    }
    e._last = g;
    if (g > 0 && g < gBest) { gBest = g; next = e; }
    if (isGo(e) && g > 0 && g < gGo) { gGo = g; nextGo = e; }
  }

  if (readingPause) {
    // Keep objective & countdown line crisp while freezing creep alerts and tick sounds
    const cardUp = isIntroHold() || cardVisible();
    updateTutorialObjective(cardUp);
    return;
  }

  const inSec = next ? gBest / ts : null;
  if (next && inSec !== null && inSec <= 3.2 && state === 'play' && !isIntroHold()) {
    const c = Math.ceil(inSec);
    if (c !== evTick) {
      evTick = c;
      if (!(next.levelAudio && levelAudioReady)) sfx('tick');
    }
  } else {
    evTick = -1;
  }

  const el = $('evLine');
  const cardUp = isIntroHold() || cardVisible();
  updateTutorialObjective(cardUp);
  if (el) {
    if (cardUp) {
      el.textContent = '';
      el.className = '';
    } else if (ws.length) {
      el.textContent = '⚠ ' + ws[0].text;
      el.className = 'urgent';
    } else if (next && next.text && inSec !== null && inSec < 15) {
      el.textContent = `${next.text} in ${Math.ceil(inSec)} s`;
      el.className = inSec < 4 ? 'soon' : '';
    } else if (W.def && W.def.suns && W.def.suns.binary && state === 'play') {
      const L = ctl();
      const inAnti = !!(W.mechanics && W.mechanics.antiSun && W.mechanics.antiSun.shade > 0.25);
      const rem = Math.max(1, Math.ceil((W.mechanics && W.mechanics.nextToggleSec) || 8));
      const patKey = (W.mechanics && W.mechanics.activeOrbitPattern) || 'binary';
      const patName = patKey === 'figure8' ? 'Figure-8' : patKey === 'eclipse' ? 'Eclipse' : 'Binary';
      const lampTxt = waiting
        ? sunSkip ? 'skipping ⏩' : 'waiting ⏩'
        : nearLamp(P.pos) ? `${L.actL} ${L.rest} to wait` : 'sprint past shade';
      // phones get the essentials only (phone pass item 1): which sun is next and when
      el.textContent = touch.isTouch || isTouch
        ? waiting ? `${inAnti ? '☀' : '☾'} ${rem}s · ${sunSkip ? 'skipping' : 'waiting'}` : inAnti ? `☀ Sun in ${rem}s` : `☾ Anti-Sun in ${rem}s`
        : touchCopy(inAnti
          ? `${patName} · Sun ${rem}s (dodge shade!) · ${lampTxt}`
          : `${patName} · Anti-Sun ${rem}s · ${lampTxt}`);
      el.className = inAnti || rem <= 4 ? 'soon' : '';
    } else if (nextGo && W.def && state === 'play') {
      const L = ctl();
      const gs = gGo / (waiting ? 12 : 1);
      const lampTxt = waiting
        ? sunSkip ? 'skipping ⏩' : 'waiting ⏩'
        : nearLamp(P.pos) ? `${L.actL} ${L.rest} to wait`
        : canNonLampSunSkip(false) ? `hold ${L.rest} to skip` : 'rest at the lamp to skip';
      el.textContent = `Next: ${(nextGo.text || nextGo.label || 'window').toLowerCase()} in ${gs >= 90 ? Math.round(gs / 60) + ' min' : Math.ceil(gs) + ' s'} · ${lampTxt}`;
      el.className = '';
    } else {
      el.textContent = '';
    }
  }

  respawnT -= dt;
  const dm = $('dialMarks');
  if (dm) {
    for (const ch of Array.from(dm.children) as HTMLElement[]) {
      const mf = +(ch.dataset.f || 0);
      ch.classList.toggle('pulse', Math.abs(mf - f) < 0.02 || (!!next && Math.abs((eventFrac(next) || 0) - mf) < 0.03 && (inSec ?? 99) < 5));
    }
  }

  creepHintT -= dt;
  creepT -= dt;
  if (creepT <= 0) {
    const isHigh = quality === 'high';
    creepT = isHigh ? 0.25 : 0.6;
    creepCount = 0;
    creepOwn = false;
    evilOwnNow = false;
    const lead = 2.5 * ts;
    const t1 = clockT + lead;
    if (state === 'play' && !isIntroHold() && !resting && clockT < DAY && t1 < DAY * 0.97) {
      creepPts.length = 0;
      const rings: [number, number][] = isHigh
        ? [[1.3, 6], [2.5, 9], [3.8, 11], [5.2, 12], [7, 13], [9, 13]]
        : [[1.6, 5], [3.5, 6], [6.0, 7]];
      for (const [r, n] of rings) {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + r;
          const x = P.pos.x + Math.cos(a) * r;
          const z = P.pos.z + Math.sin(a) * r;
          let gy: number;
          let ok: boolean;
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
      }
      const up0 = smooth(0.04, 0.14, sunDir.y);
      const lt = (p: Vector3) => (W.def && W.def.light ? W.def.light(W, K, p) : 0);
      collectRayOcc(P.pos.x, P.pos.y + 0.5, P.pos.z, sunDir.x, sunDir.y, sunDir.z, 10.5, _creepOcc);
      for (const c of creepPts) if (c.ok) c.n = (_creepOcc.length ? transmitList(c.x, c.y + 0.5, c.z, _creepOcc) : 1) * up0;
      const own0 = Math.max(sunExposure(P.pos), lt(P.pos));
      const ev0 = W.mechanics && W.mechanics.light && W.mechanics.light.evil && W.mechanics.light.evil.effect === 'drain' ? W.mechanics.light.evilAt(P.pos) : 0;

      setSunAt(t1);
      if (W.def) W.def.apply?.(W, K, t1, true);
      const up1 = smooth(0.04, 0.14, sunDir.y);
      collectRayOcc(P.pos.x, P.pos.y + 0.5, P.pos.z, sunDir.x, sunDir.y, sunDir.z, 10.5, _creepOcc);
      for (const c of creepPts) if (c.ok) c.l = (_creepOcc.length ? transmitList(c.x, c.y + 0.5, c.z, _creepOcc) : 1) * up1;
      const own1 = Math.max(sunExposure(P.pos), lt(P.pos));
      const ev1 = W.mechanics && W.mechanics.light && W.mechanics.light.evil && W.mechanics.light.evil.effect === 'drain' ? W.mechanics.light.evilAt(P.pos) : 0;

      setSunAt(clockT);
      if (W.def) W.def.apply?.(W, K, clockT, true);

      let wi = 0;
      for (const c of creepPts) {
        if (c.ok && (c.n || 0) > 0.5 && (c.l || 0) < 0.26) {
          creepPoints.pos[wi * 3] = c.x;
          creepPoints.pos[wi * 3 + 1] = c.y + 0.25;
          creepPoints.pos[wi * 3 + 2] = c.z;
          creepPoints.size[wi] = 1.25 + 0.35 * Math.sin(animT * 13);
          wi++;
          creepCount++;
        }
      }
      creepPoints.sync(wi, 0.55 + 0.35 * Math.sin(animT * 9));

      creepOwn = !nearLamp(P.pos) && own0 > 0.62 && own1 < 0.26;
      if (W.mechanics && W.mechanics.light && W.mechanics.light.evil && W.mechanics.light.evil.effect === 'drain') {
        const evilOwn = !nearLamp(P.pos) && ev0 <= W.mechanics.light.evil.threshold && ev1 > W.mechanics.light.evil.threshold;
        if (evilOwn) {
          creepOwn = true;
          evilOwnNow = true;
          W.mechanics.noteEvilCreep && W.mechanics.noteEvilCreep(lead / ts);
        } else if (W.mechanics.clearEvilCreep) {
          W.mechanics.clearEvilCreep();
        }
      }
    } else {
      creepPoints.sync(0, 0);
    }
    if (creepOwn && creepHintT <= 0) {
      creepHintT = 8;
      playOrQueueCue(evilOwnNow && levelAudioReady ? null : 'creep', 'The shade is creeping toward Foto: find the light!', 3);
    }
  }
  teleInfo = { warn: ws.length ? ws[0].key : null, next: next ? next.text : null, inSec, creep: creepCount, own: creepOwn };
}

// ---------------------------------------------------------------- Particles, HUD & Animation
// Ember sparks beside lit spots: every lamp near Foto sheds a few slow gold sparks. (The First Bloom beam and the
// sparks that rained up its column were removed in Dec 2026: no vertical light beams in the level.) Uses its own tiny PRNG (mulberry32), never the shared seeded rand(), so the solver's and
// the game's rand() sequence is untouched.
let sparkSeed = 0x1f3a9c5;
function sparkRand(): number {
  sparkSeed = (sparkSeed + 0x6d2b79f5) | 0;
  let t = Math.imul(sparkSeed ^ (sparkSeed >>> 15), 1 | sparkSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const sparkAcc = new Map<object, number>();
const sparkGold = C(2.8, 2.1, 0.8);
const sparkWhite = C(1.9, 1.7, 1.2);
// Gold motes around Foto (concept B): a small kept swarm drifting within ~3.5 m of him, sized and bright enough to
// read on daylit grass, with a 3 px floor on screen. Also sparkRand(), never the shared rand().
const fotoMoteRate: Record<QualityTier, number> = { high: 13, mobile: 10, low: 7 };
// kept near 1-2 (additive): brighter values clip to white on daylit grass and lose the gold
const fotoMoteGold = C(1.9, 1.3, 0.38);
const fotoMoteWhite = C(1.75, 1.5, 0.95);
const fotoMoteFade = C(1.5, 0.95, 0.28);
let fotoMoteAcc = 0;
function fotoMotes(dt: number, dayAmt: number): void {
  if (state !== 'play' || dt <= 0) return;
  fotoMoteAcc += dt * (fotoMoteRate[quality] || 10) * (0.55 + 0.45 * dayAmt);
  while (fotoMoteAcc > 1) {
    fotoMoteAcc--;
    const a = sparkRand() * 6.283;
    const rad = 0.7 + sparkRand() * 2.8;
    ambient.emit(
      P.pos.x + Math.cos(a) * rad, P.pos.y + 0.25 + sparkRand() * 2.4, P.pos.z + Math.sin(a) * rad,
      (sparkRand() - 0.5) * 0.25, 0.05 + sparkRand() * 0.14, (sparkRand() - 0.5) * 0.25,
      4 + sparkRand() * 3, 0.09 + sparkRand() * 0.05, 0.06, 1,
      sparkRand() < 0.75 ? fotoMoteGold : fotoMoteWhite, fotoMoteFade,
      3, true
    );
  }
}
function lampEmberSparks(dt: number): void {
  if (state !== 'play' || !lamps.length || dt <= 0) return;
  const goal = W.goal;
  for (const l of lamps) {
    if (goal && Math.abs(l.pos.x - goal.x) < 1 && Math.abs(l.pos.z - goal.z) < 1) continue; // First Bloom: no beam sparks
    const dx = l.pos.x - P.pos.x;
    const dz = l.pos.z - P.pos.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > 26 * 26) continue;
    const near = Math.min(1, 1.6 - Math.sqrt(d2) / 16);
    if (near <= 0) continue;
    let acc = (sparkAcc.get(l) || 0) + dt * 4.5 * near;
    while (acc > 1) {
      acc--;
      const a = sparkRand() * 6.283;
      const rad = 0.3 + sparkRand() * 0.7;
      embers.emit(
        l.pos.x + Math.cos(a) * rad, l.pos.y + 0.4 + sparkRand() * 0.6, l.pos.z + Math.sin(a) * rad,
        Math.cos(a) * 0.12, 0.35 + sparkRand() * 0.9, Math.sin(a) * 0.12,
        1.3 + sparkRand() * 1.4, 0.05 + sparkRand() * 0.05, 0.015, 0.85,
        sparkRand() < 0.7 ? sparkGold : sparkWhite, emberB,
        0
      );
    }
    sparkAcc.set(l, acc);
  }
}
let emberAcc = 0;
let smokeAcc = 0;
let ambAcc = 0;

function updateParticles(dt: number, sky: { dayAmt: number }): void {
  if (state === 'play' && shadeAmt > 0.15) {
    emberAcc += dt * shadeAmt * 55;
    smokeAcc += dt * shadeAmt * 34;
    const c = fotoCore();
    while (emberAcc > 1) {
      emberAcc--;
      const a = rand() * 6.28;
      embers.emit(c.x + Math.cos(a) * 0.25, c.y + rr(-0.3, 0.3), c.z + Math.sin(a) * 0.25, Math.cos(a) * 0.4 + P.vel.x * 0.2, rr(0.5, 1.6), Math.sin(a) * 0.4 + P.vel.z * 0.2, rr(0.6, 1.5), rr(0.07, 0.13), 0.02, 1, emberA, emberB);
    }
    while (smokeAcc > 1) {
      smokeAcc--;
      const a = rand() * 6.28;
      smoke.emit(c.x + Math.cos(a) * 0.2, c.y + rr(-0.25, 0.35), c.z + Math.sin(a) * 0.2, rr(-0.2, 0.2) + P.vel.x * 0.15, rr(0.4, 1.0), rr(-0.2, 0.2) + P.vel.z * 0.15, rr(1.4, 2.6), 0.25, rr(1.0, 1.7), 0.45 + 0.3 * shadeAmt, smokeA, smokeB);
    }
  }
  lampEmberSparks(dt);
  embers.update(dt, 0.6, 0.8, 0.4);
  smoke.update(dt, 0.25, 0.6, 0.25);

  const night = 1 - sky.dayAmt;
  const l1Dawn = W.def?.id === 'first-light' ? clamp(TUNE.dawnMotes, 0, 3) * sky.dayAmt : 0;
  ambAcc += dt * (quality === 'high' ? 60 : 25) * (1 + 0.9 * l1Dawn);
  if (l1Dawn > 0) {
    atmoMoteColor(dawnMoteC);
    // B: keep the dawn motes gold-white whatever the act's preset tint is
    dawnMoteC.r = dawnMoteC.r * 0.35 + 1.75 * 0.65;
    dawnMoteC.g = dawnMoteC.g * 0.35 + 1.5 * 0.65;
    dawnMoteC.b = dawnMoteC.b * 0.35 + 0.95 * 0.65;
  }
  while (ambAcc > 1) {
    ambAcc--;
    const a = rand() * 6.28;
    const d = rr(2, 22);
    const x = camera.position.x + Math.cos(a) * d;
    const z = camera.position.z + Math.sin(a) * d;
    const by = P.pos.y - 0.5;
    if (rand() < night * 0.9 + 0.1 * (z > -20 ? 1 : 0)) {
      ambient.emit(x, by + rr(0.3, 3.5), z, rr(-0.3, 0.3), rr(-0.1, 0.2), rr(-0.3, 0.3), rr(1.5, 3.5), 0.12, 0.1, 1, ffC[Math.floor(rand() * 3)]);
    } else if (rand() < 0.35) {
      ambient.emit(x, P.pos.y + rr(0.2, 5), z, rr(-0.2, 0.2), rr(0.0, 0.12), rr(-0.2, 0.2), rr(5, 9), rr(0.06, 0.1), 0.05, 0.6 * sky.dayAmt, pollenC[Math.floor(rand() * pollenC.length)]);
    } else {
      // Level 1 dawn motes: slow, larger, preset-coloured drifting light that rises gently
      if (l1Dawn > 0 && rand() < 0.45 * Math.min(1, l1Dawn)) ambient.emit(x, P.pos.y + rr(0.1, 4.5), z, rr(-0.1, 0.1), rr(0.03, 0.12), rr(-0.1, 0.1), rr(6, 10), rr(0.07, 0.12), 0.06, 0.7 * sky.dayAmt, dawnMoteC);
      else ambient.emit(x, P.pos.y + rr(0.2, 6), z, rr(-0.15, 0.15), rr(-0.05, 0.08), rr(-0.15, 0.15), rr(4, 8), 0.05, 0.05, 0.55 * sky.dayAmt, moteC);
    }
  }
  fotoMotes(dt, sky.dayAmt);
  ambient.update(dt, 0, 0, 0.3);
}

// ---------------------------------------------------------------- Micro-feedback (overnight polish Slice 2, visual only)
const fbWarmA = C(1.9, 1.5, 0.75), fbWarmB = C(1.2, 0.7, 0.3);
const fbCoolA = C(1.9, 1.7, 1.3), fbCoolB = C(1.0, 0.8, 0.5); // warm white (was violet): B keeps the palette gold and white
const fbGoldA = C(2.0, 1.75, 0.9), fbGoldB = C(1.4, 1.0, 0.4);
let fbPrevStatus: LightStatus | null = null;
let fbPrevSw: number[] = [];
let fbRingPop = 0;
function fbBurst(n: number, cA: Color3, cB: Color3, up: number, rad = 0.5): void {
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.283;
    const sp = rr(0.6, 1.8);
    embers.emit(P.pos.x + Math.cos(a) * rad, P.pos.y + rr(0.2, 1.0), P.pos.z + Math.sin(a) * rad, Math.cos(a) * sp, rr(0.2, up), Math.sin(a) * sp, rr(0.45, 0.9), 0.08, 0.02, 0.9, cA, cB);
  }
}
function microFeedback(dt: number): void {
  const k = clamp(TUNE.feedbackFx, 0, 2);
  if (state !== 'play' || k <= 0 || CAPTURE) {
    fbPrevStatus = status;
    fbPrevSw = W.sw ? Array.from(W.sw as ArrayLike<number>) : [];
    return;
  }
  // safe vs draining shade: a cool puff + ring pop when light starts draining, a warm one when it is safe again
  if (fbPrevStatus && fbPrevStatus !== status) {
    const wasSafe = fbPrevStatus !== 'shade';
    const isSafe = status !== 'shade';
    if (wasSafe && !isSafe) { fbBurst(Math.round(8 * k), fbCoolA, fbCoolB, 0.5); fbRingPop = 1; }
    else if (!wasSafe && isSafe) { fbBurst(Math.round((status === 'lamp' ? 16 : 9) * k), fbWarmA, fbWarmB, 1.4); fbRingPop = 0.8; }
    else if (status === 'lamp') { fbBurst(Math.round(14 * k), fbWarmA, fbWarmB, 1.4); fbRingPop = 0.8; }
  }
  fbPrevStatus = status;
  // crystal / receptor / gate solved: golden sparkle fountain around Foto
  if (W.sw) {
    const sw = W.sw as ArrayLike<number>;
    for (let i = 0; i < sw.length; i++) {
      if (sw[i] && !fbPrevSw[i] && fbPrevSw.length === sw.length) { fbBurst(Math.round(26 * k), fbGoldA, fbGoldB, 3.2, 0.8); fbRingPop = 1.2; }
    }
    fbPrevSw = Array.from(sw);
  }
  if (fbRingPop > 0) {
    fbRingPop = Math.max(0, fbRingPop - dt * 3.2);
    const p = 1 + 0.35 * k * Math.sin(fbRingPop * Math.PI * 0.5);
    lightRing.scaling.scaleInPlace(p);
  }
}

/** Evil-sun tension (stages 2-3 while the Anti-Sun dominates): faint camera tremor + FOV squeeze. Visual only. */
function applyTensionCam(dt: number): void {
  const k = clamp(TUNE.tensionFx, 0, 2);
  if (k <= 0 || CAPTURE || state !== 'play' || W.def?.id !== 'first-light') return;
  const stg = evilStageAt(P.pos.z - (W.def && W.def.origin ? W.def.origin[1] : 0));
  if (stg < 2) return;
  const anti = W.mechanics && W.mechanics.antiSun ? clamp((W.mechanics.antiSun.shade - 0.2) / 0.5, 0, 1) : 0;
  if (anti <= 0) return;
  const a = anti * k * (stg === 3 ? 1 : 0.55);
  const t = animT;
  camera.position.x += (Math.sin(t * 17.3) * 0.6 + Math.sin(t * 31.7) * 0.4) * 0.012 * a;
  camera.position.y += Math.sin(t * 23.1) * 0.01 * a;
  camera.fov *= 1 - 0.025 * a;
  void dt;
}

/** Level 1 evil-sun stage readability: HUD badge (Stage I-III pips) + violet screen-edge cue. Visual only. */
let evilStageShown = 0;
function updateEvilStageCue(): void {
  const badge = $('evilStage');
  const vig = $('evilVig');
  if (!badge || !vig) return;
  const isL1 = W.def?.id === 'first-light' && state === 'play' && !cardVisible();
  const lz = P.pos.z - (W.def && W.def.origin ? W.def.origin[1] : 0);
  const stg = isL1 ? evilStageAt(lz) : 0;
  const read = clamp(TUNE.evilStageRead, 0, 2);
  if (!stg || read <= 0) {
    badge.classList.add('hidden');
    vig.style.opacity = '0';
    if (isL1 && stg === 0) evilStageShown = 0;
    return;
  }
  const anti = W.mechanics && W.mechanics.antiSun ? clamp(W.mechanics.antiSun.shade / 0.6, 0, 1) : 0;
  badge.classList.remove('hidden');
  badge.dataset.stage = String(stg);
  badge.classList.toggle('up', anti > 0.4);
  const txt = $('evilStageTxt');
  if (txt) txt.textContent = `Anti-Sun · Stage ${['', 'I', 'II', 'III'][stg]}`;
  vig.style.opacity = (EVIL_STAGE_CUE[stg] * read * (0.35 + 0.65 * anti)).toFixed(3);
  if (stg > evilStageShown) {
    if (evilStageShown > 0) flashHint(stg === 3 ? 'The Anti-Sun\'s gaze opens: Stage III' : 'The Anti-Sun grows stronger: Stage II', 2.6);
    evilStageShown = stg;
  }
}

function updateHUD(sky: { isDay: boolean; f: number }, lampNear: LampEntry | null): void {
  updateEvilStageCue();
  ui.fill.style.width = clamp(meter, 0, 100).toFixed(1) + '%';
  ui.fill.style.background = meter < 30 ? 'linear-gradient(90deg,#8a5cc8,#ff9a70)' : '';
  const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
  const hudStatus: LightStatus = inGoal ? 'sun' : status;
  const S =
    hudStatus === 'shade' && creepingDrainActive && !lampNear
      ? (['☾ CREEPING SHADE', '#d28aff'] as const)
      : {
          sun: ['☀ SUNLIGHT', '#ffd34d'],
          dapple: ['❋ DAPPLED LIGHT', '#b9f27a'],
          shade: ['☾ DEEP SHADE', '#c58cff'],
          lamp: ['✦ LAMPLIGHT', '#ffb35c'],
        }[hudStatus];
  ui.status.textContent = S[0];
  ui.status.style.color = S[1];

  const isVillage = W.def?.id === 'village';
  const inShadeFx = state === 'play' && !isIntroHold() && !inGoal;
  const vigAmt = inShadeFx
    ? clamp(shadeAmt * (0.65 + 0.35 * (1 - meter / 100)) + (hudStatus === 'shade' ? 0.15 : 0), 0, isVillage ? 0.82 : 1)
    : 0;
  const desatAmt = inShadeFx ? clamp(shadeAmt * (0.55 + 0.35 * (1 - meter / 100)), 0, isVillage ? 0.52 : 0.78) : 0;
  ui.vig.style.opacity = String(vigAmt);
  const antiCss =
    W.mechanics && W.mechanics.antiSun && W.mechanics.antiSun.enabled
      ? clamp(W.mechanics.antiSun.shade * 1.25, 0, isVillage ? 0.78 : 1)
      : 0;
  ui.vig.style.setProperty('--anti', antiCss.toFixed(2));
  canvas.style.filter = quality !== 'high' && desatAmt > 0.02 ? `saturate(${(1 - desatAmt * 0.6).toFixed(2)})` : '';

  babylon.gradeUniforms.uDark = inShadeFx ? clamp(shadeAmt * (0.55 + 0.45 * (1 - meter / 100)), 0, 1) : 0;
  babylon.gradeUniforms.uDesat = desatAmt;
  babylon.gradeUniforms.uAnti = W.mechanics && W.mechanics.antiSun && W.mechanics.antiSun.enabled ? W.mechanics.antiSun.shade : 0;
  babylon.gradeUniforms.uSoftVig = isVillage;

  const cardUp = isIntroHold() || cardVisible();
  updateTutorialObjective(cardUp);
  const hudDrainCtx = {
    lampNear,
    resting,
    inGoal,
    onCanopyFloor: false,
    status,
    isDay: sky.isDay,
    enteredWall: !!(W.mechanics && lightStatus === 'umbral'),
    mechDrainPerSec: W.mechanics ? mechDrainPerSec : null,
  };
  const hudWarn = lowLightWarn(meter, currentDrainRate(hudDrainCtx), hudDrainCtx);

  const it = state === 'play' && !cardUp ? nearestInter() : null;
  const L = ctl();
  let showLampArrow = false;
  const nearL = lamps.length ? nearestLampTo(P.pos) : null;
  const deadBanner =
    state === 'dead'
      ? deathCause === 'fell'
        ? 'Fell into the gloom'
        : deathCause === 'night'
          ? 'Swallowed by night'
          : 'Consumed by deep shade'
      : '';
  const gap = nextGoGap();
  const nearLampDist = nearL ? Math.hypot(P.pos.x - nearL.pos.x, P.pos.z - nearL.pos.z) : Infinity;
  const canSkipHere = state === 'play' && !cardUp && !lampNear && gap > 3 && canNonLampSunSkip(false);
  const needLampSkip =
    state === 'play' &&
    !cardUp &&
    !lampNear &&
    !waiting &&
    gap > 3 &&
    !canSkipHere &&
    (lampPromptT > 0 || (status === 'sun' && (!W.mechanics || nearLampDist <= 10)));
  const sunSkipPrompt =
    waiting && sunSkip && !lampNear
      ? `Skipping to the next sun window... (release ${L.rest} or move to stop)`
      : canSkipHere
        ? `Hold ${L.rest}: skip to the next sun window`
        : needLampSkip
          ? L.touch
            ? 'Rest at the lamp to skip'
            : 'Rest at the lamp (E) to skip'
          : '';
  const lampWaitPrompt =
    waiting && sunSkip
      ? `Skipping to the next sun window... (release ${L.rest} or move to stop)`
      : waiting
        ? L.touch
          ? 'Waiting... (tap Rest or move to stop)'
          : 'Waiting... (E or move to stop)'
        : `${L.act} ${L.rest}: wait here (hold ${L.rest} to skip)`;
  const promptText =
    deadBanner || (it ? `${L.act} ${L.use}: ${it.label()}` : lampNear && state === 'play' && !cardUp ? lampWaitPrompt : sunSkipPrompt);
  ui.prompt.textContent = promptText;
  showLampArrow = !deadBanner && !it && needLampSkip && !!nearL;

  let hint = '';
  if (!cardUp) {
    const hasTimedHint = hintTimer > 0;
    if (hasTimedHint) {
      hint = hintOverride;
      hintTimer -= hudDt;
    } else if (readingPause) hint = '';
    else if (resting) hint = 'Foto rests by the lamp until dawn...';
    else if (!sky.isDay && !lampNear && !inGoal) hint = 'Night has fallen. Get Foto to a lamp!';
    else if (hudStatus === 'shade') {
      hint = hudWarn
        ? 'Foto is going dark! Get into the light!'
        : creepingDrainActive
          ? "Creeping shade is draining Foto's light! Sprint away or reach a Lamp!"
          : "The shade is drinking Foto's light...";
    }
    else if (sky.isDay && sky.f > 0.8 && !inGoal) hint = 'The sun is setting. Find a lamp to rest at.';
    else if (P.touchClimb) hint = 'Push into the glowing vines to climb.';
    const tutActive = !!promptCtrl.state;
    const tutBubbleVisible = tutActive && !($('tutHint')?.classList.contains('hidden') ?? true);
    if (!hint && W.sandbox && state === 'play' && !tutActive) hint = W.sandbox.nearestHint(P.pos) || '';
    if (tutBubbleVisible && !hudWarn && (L.touch || !hasTimedHint)) hint = '';
    if (L.touch && promptText && !hudWarn) hint = '';
  }
  ui.hint.textContent = touchCopy(hint);

  if (W.def && W.goal) {
    ui.dist.textContent = `${W.def.name} · ${W.def.goalName || 'Goal'}: ${Math.round(Math.hypot(P.pos.x - W.goal.x, P.pos.z - W.goal.z))} m · ${L.touch ? 'Menu for levels' : 'H: tip · L: levels'}`;
  }

  if (ui.lampArrowWrap && ui.lampArrow && ui.lampArrowName) {
    if (showLampArrow && nearL) {
      const dx = nearL.pos.x - P.pos.x;
      const dz = nearL.pos.z - P.pos.z;
      const fx = -Math.sin(physics.camYaw);
      const fz = -Math.cos(physics.camYaw);
      const rx = Math.cos(physics.camYaw);
      const rz = -Math.sin(physics.camYaw);
      const deg = (Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180) / Math.PI;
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
}

let stepPhase = Math.PI * 0.6;
let climbPhase = Math.PI * 0.5;
const upVec = new Vector3(0, 1, 0);

function animateFoto(dt: number, spd: number): void {
  if (!foto) return;
  airT = P.ground ? 0 : airT + dt;
  let clip: string;
  let ts = 1;
  if (state === 'dead') clip = 'death';
  else if ((state === 'levelwon' || state === 'won') && celT > 0.25 && foto.groups.jump) clip = 'jump';
  else if (resting) clip = 'rest';
  else if (P.climbing) clip = 'climb';
  else if (!P.ground && P.vel.y > 0.5) clip = 'jump';
  else if (!P.ground && airT > 0.12) clip = 'fall';
  else if (spd < 0.3) clip = 'idle';
  else if (spd < 3) { clip = 'walk'; ts = clamp(spd / 1.8, 0.5, 1.6); }
  else if (spd < 7) { clip = 'run'; ts = clamp(spd / 5.6, 0.6, 1.3); }
  else { clip = 'sprint'; ts = clamp(spd / 9, 0.8, 1.3); }

  const restartJump = P.jumps > lastJumps && P.jumps === 2 && clip === 'jump';
  lastJumps = P.jumps;
  foto.play(clip, restartJump ? 0 : (clip === 'death' ? 0.12 : 0.18), restartJump ? 1 : ts, restartJump ? { restart: true } : undefined);
  foto.update(dt);
}

function animate(dt: number): void {
  const celHop =
    (state === 'levelwon' || state === 'won') && celT > 0
      ? Math.abs(Math.sin((1.6 - celT) * Math.PI * 2.5)) * 0.7 * clamp(celT / 1.2, 0, 1)
      : 0;
  player.position.set(P.pos.x, P.pos.y + celHop, P.pos.z);
  player.rotation.y = P.face + ((state === 'levelwon' || state === 'won') && celT > 0 ? (1.6 - celT) * 3.8 : 0);

  const spd = Math.hypot(P.vel.x, P.vel.z);
  const bob = P.ground ? Math.abs(Math.sin(animT * spd * 1.6)) * 0.06 * Math.min(1, spd) : 0;

  if (dt > 0 && state === 'play' && P.ground && !P.climbing && !resting && !waiting && spd > 0.6) {
    stepPhase += dt * spd * 1.6;
    if (stepPhase >= Math.PI) {
      stepPhase %= Math.PI;
      sfx.footstep(playerSurface());
    }
  } else if (!P.ground || spd <= 0.6) {
    stepPhase = Math.PI * 0.6;
  }

  if (dt > 0 && state === 'play' && P.climbing && !resting && !waiting && Math.abs(P.vel.y) + spd > 0.6) {
    climbPhase += dt * 5.5;
    if (climbPhase >= Math.PI) {
      climbPhase %= Math.PI;
      callAudioHook('onClimbStep');
    }
  } else {
    climbPhase = Math.PI * 0.5;
  }

  body.position.y = 0.42 + bob;
  head.position.y = 0.68 + bob;
  for (const l of legs) {
    l.mesh.rotation.x = P.ground ? Math.sin(animT * spd * 1.6 + (l.s * l.f > 0 ? 0 : Math.PI)) * 0.7 * Math.min(1, spd / 3) : 0.6 * l.f;
  }
  for (let i = 0; i < tail.length; i++) {
    tail[i].rotation.y = Math.sin(animT * 3 - i * 0.6) * 0.25;
    tail[i].rotation.x = i === 0 ? -0.5 : 0.1 + (P.ground ? 0 : 0.15);
  }

  const m = clamp(meter / 100, 0, 1) * (1 - 0.5 * shadeAmt);
  const flick = shadeAmt > 0.2 ? 0.85 + 0.15 * Math.sin(animT * 23) * Math.sin(animT * 7.3) : 1;
  lampGlowDim += ((status === 'lamp' && state === 'play' ? 0.5 : 1) - lampGlowDim) * Math.min(1, (dt || 0) * 3);
  const mg = m * lampGlowDim;

  if (foto) {
    foto.setLuminescence(mg, flick);
    animateFoto(dt, spd);
  } else {
    Color3.LerpToRef(fotoDim, fotoBright, Math.pow(m, 0.8), fotoMat.emissiveColor);
    fotoMat.emissiveIntensity = (0.04 + 1.4 * m) * flick;
    Color3.LerpToRef(fotoBodyDim, fotoBodyBright, m, fotoMat.albedoColor);
  }

  pLight.intensity = (0.15 + 5 * mg) * flick;
  pLight.range = 8;
  halo.mat.alpha = (0.03 + 0.45 * mg) * flick * (foto ? 0.55 : 1);
  const hs = 1.2 + 1.4 * mg;
  halo.mesh.scaling.set(hs, hs, hs);

  if (foto && state === 'dead' && deadT > (W === W0 ? 1.5 : 0.75) && !deathPuff) {
    deathPuff = true;
    const c = fotoCore();
    for (let i = 0; i < 60; i++) {
      const a = rand() * 6.28;
      const s2 = rr(0.2, 1.0);
      smoke.emit(c.x + rr(-0.4, 0.4), c.y + rr(-0.2, 0.3), c.z + rr(-0.4, 0.4), Math.cos(a) * s2, rr(0.4, 1.4), Math.sin(a) * s2, rr(1.5, 3), 0.25, 1.3, 0.55, smokeA, smokeB);
    }
  }
  if (state !== 'dead') deathPuff = false;

  const playerVisible = state !== 'dead' || deadT < (W !== W0 ? 0.8 : foto ? 1.55 : 0.25);
  player.setEnabled(playerVisible);
  pLight.position.set(player.position.x, player.position.y + 0.8, player.position.z);
  if (!playerVisible) pLight.intensity = 0;

  // Light-state ground ring under Foto
  {
    const isVillage = !!W.escort;
    // Pass 1B: village ring stays in renderingGroup 0, beats paving depth bias, and clears paving; keep Level 1 identical
    lightRing.renderingGroupId = isVillage ? 0 : 1;
    ringMat.zOffset = -2;
    ringMat.zOffsetUnits = isVillage ? -16 : -2;
    if (!isVillage && lightRing.metadata?.vPaveCache) {
      lightRing.metadata.vPaveCache = null;
    }
    const gy = findGround(P.pos.x, P.pos.z, P.pos.y + 0.5);
    const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
    const ringSt: LightStatus = inGoal ? 'sun' : status;
    const showRing = state !== 'start' && playerVisible && gy > -1e6 && P.pos.y - gy < 4.5;
    lightRing.setEnabled(showRing);
    if (showRing) {
      lightRing.position.set(P.pos.x, gy + (isVillage ? 0.095 : activeTerrain ? 0.08 : 0.05), P.pos.z);
      if (activeTerrain) {
        const tn = activeTerrain.normalAt(P.pos.x, P.pos.z);
        const n = new Vector3(tn.x, tn.y, tn.z).normalize();
        const dot = Vector3.Dot(upVec, n);
        if (!lightRing.rotationQuaternion) lightRing.rotationQuaternion = new Quaternion();
        if (dot > 0.9999) lightRing.rotationQuaternion.set(0, 0, 0, 1);
        else {
          const axis = Vector3.Cross(upVec, n).normalize();
          const rawAng = Math.acos(clamp(dot, -1, 1));
          const ang = isVillage ? Math.min(rawAng, Math.PI / 6) : rawAng;
          Quaternion.RotationAxisToRef(axis, ang, lightRing.rotationQuaternion);
        }
      }
      Color3.LerpToRef(ringMat.emissiveColor, ringCols[ringSt] || ringCols.sun, Math.min(1, dt * 8 || 1), ringMat.emissiveColor);
      const hFade = 1 - clamp((P.pos.y - gy) / 4.5, 0, 0.7);
      const pulse = ringSt === 'shade' ? Math.sin(animT * 7) : 0;
      const sc = ringSt === 'shade' ? 1.18 + 0.14 * shadeAmt + 0.06 * pulse : ringSt === 'dapple' ? 1.06 : 0.94;
      const op = ringSt === 'shade' ? 0.76 + 0.16 * pulse : ringSt === 'dapple' ? 0.58 : 0.4;
      lightRing.scaling.set(sc, sc, sc);
      ringMat.alpha = clamp(op * hFade, 0, 0.95);
      if (isVillage) {
        const meta = (lightRing.metadata ??= {});
        let cache = meta.vPaveCache as
          | {
              escort: unknown;
              paveTop: (wx: number, wz: number) => number;
            }
          | null
          | undefined;
        if (!cache || cache.escort !== W.escort) {
          const CELL = 2;
          const cellKey = (cx: number, cz: number): number => (cx + 131072) * 262144 + (cz + 131072);
          const tris: {
            ax: number;
            ay: number;
            az: number;
            v0x: number;
            v0z: number;
            dy1: number;
            v1x: number;
            v1z: number;
            dy2: number;
            invDet: number;
            minX: number;
            maxX: number;
            minZ: number;
            maxZ: number;
          }[] = [];
          const buckets = new Map<number, number[]>();
          for (const sm of scene.meshes) {
            if (sm.isDisposed() || !sm.isEnabled() || !sm.name.startsWith('VillageStatic_VillagePaving')) continue;
            const pos = sm.getVerticesData('position');
            const idx = sm.getIndices();
            if (!pos || !idx || idx.length < 3) continue;
            sm.computeWorldMatrix(true);
            const wm = sm.getWorldMatrix().m;
            const m0 = wm[0], m1 = wm[1], m2 = wm[2];
            const m4 = wm[4], m5 = wm[5], m6 = wm[6];
            const m8 = wm[8], m9 = wm[9], m10 = wm[10];
            const m12 = wm[12], m13 = wm[13], m14 = wm[14];
            const wPos = new Float64Array(pos.length);
            for (let i = 0; i < pos.length; i += 3) {
              const vx = pos[i], vy = pos[i + 1], vz = pos[i + 2];
              wPos[i] = vx * m0 + vy * m4 + vz * m8 + m12;
              wPos[i + 1] = vx * m1 + vy * m5 + vz * m9 + m13;
              wPos[i + 2] = vx * m2 + vy * m6 + vz * m10 + m14;
            }
            for (let t = 0; t + 2 < idx.length; t += 3) {
              const i0 = idx[t] * 3;
              const i1 = idx[t + 1] * 3;
              const i2 = idx[t + 2] * 3;
              const ax = wPos[i0], ay = wPos[i0 + 1], az = wPos[i0 + 2];
              const bx = wPos[i1], by = wPos[i1 + 1], bz = wPos[i1 + 2];
              const cx = wPos[i2], cy = wPos[i2 + 1], cz = wPos[i2 + 2];
              const v0x = bx - ax, v0z = bz - az;
              const v1x = cx - ax, v1z = cz - az;
              const det = v0x * v1z - v1x * v0z;
              if (Math.abs(det) < 1e-10) continue;
              const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
              const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
              const minZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz);
              const maxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz);
              const ti = tris.length;
              tris.push({
                ax, ay, az,
                v0x, v0z, dy1: by - ay,
                v1x, v1z, dy2: cy - ay,
                invDet: 1 / det,
                minX, maxX, minZ, maxZ,
              });
              const gx0 = Math.floor((minX - 1e-4) / CELL);
              const gx1 = Math.floor((maxX + 1e-4) / CELL);
              const gz0 = Math.floor((minZ - 1e-4) / CELL);
              const gz1 = Math.floor((maxZ + 1e-4) / CELL);
              for (let gx = gx0; gx <= gx1; gx++) {
                for (let gz = gz0; gz <= gz1; gz++) {
                  const k = cellKey(gx, gz);
                  let list = buckets.get(k);
                  if (!list) {
                    list = [];
                    buckets.set(k, list);
                  }
                  list.push(ti);
                }
              }
            }
          }
          const paveTop = (wx: number, wz: number): number => {
            const list = buckets.get(cellKey(Math.floor(wx / CELL), Math.floor(wz / CELL)));
            if (!list) return -Infinity;
            let best = -Infinity;
            for (let i = 0; i < list.length; i++) {
              const tri = tris[list[i]];
              if (wx < tri.minX - 1e-4 || wx > tri.maxX + 1e-4 || wz < tri.minZ - 1e-4 || wz > tri.maxZ + 1e-4) continue;
              const dx = wx - tri.ax;
              const dz = wz - tri.az;
              const u = (dx * tri.v1z - tri.v1x * dz) * tri.invDet;
              const v = (tri.v0x * dz - dx * tri.v0z) * tri.invDet;
              if (u >= -1e-5 && v >= -1e-5 && u + v <= 1 + 1e-5) {
                const y = tri.ay + u * tri.dy1 + v * tri.dy2;
                if (y > best) best = y;
              }
            }
            return best;
          };
          cache = { escort: W.escort, paveTop };
          meta.vPaveCache = cache;
        }
        lightRing.computeWorldMatrix(true);
        const rwm = lightRing.getWorldMatrix().m;
        let need = 0;
        for (let sx = -1; sx <= 1; sx++) {
          const lx = sx * 0.875;
          for (let sz = -1; sz <= 1; sz++) {
            const lz = sz * 0.875;
            const wx = lx * rwm[0] + lz * rwm[8] + rwm[12];
            const wy = lx * rwm[1] + lz * rwm[9] + rwm[13];
            const wz = lx * rwm[2] + lz * rwm[10] + rwm[14];
            const top = cache.paveTop(wx, wz);
            if (top > -Infinity) {
              const d = top + 0.035 - wy;
              if (d > need) need = d;
            }
          }
        }
        if (need > 0) {
          lightRing.position.y += Math.min(need, 0.6);
          lightRing.computeWorldMatrix(true);
        }
      }
    }
    const setEvil = (ringMat as any).userData?.setEvil || (ringMat as any).metadata?.setEvil;
    if (setEvil) {
      const evThr = W.mechanics && W.mechanics.light && W.mechanics.light.evil ? W.mechanics.light.evil.threshold : 0.5;
      const evK =
        W.mechanics && state === 'play'
          ? lightStatus === 'burning'
            ? 1
            : W.mechanics.light && W.mechanics.light.evil && evilSmooth >= evThr
              ? clamp((evilSmooth - evThr) / Math.max(0.1, 1 - evThr), 0.35, 1)
              : 0
          : 0;
      setEvil(evK);
    }
    if (W.mechanics && lightStatus === 'burning' && state === 'play') {
      ringMat.emissiveColor.copyFrom(hexToColor3(0xff3830));
      ringMat.alpha = clamp(0.85 + 0.12 * Math.sin(animT * 11), 0, 0.98);
      halo.mat.emissiveColor.copyFrom(hexToColor3(0xff5a4a));
    } else if (W.mechanics && lightStatus === 'umbral' && state === 'play') {
      ringMat.emissiveColor.copyFrom(hexToColor3(0x9a48ff));
      halo.mat.emissiveColor.copyFrom(hexToColor3(0xb478ff));
    } else {
      halo.mat.emissiveColor.copyFrom(hexToColor3(0x9ff8ff));
    }
  }
  microFeedback(dt);

  for (const l of lamps) {
    for (const d of l.group.getDescendants(false)) {
      if (d.name === 'spin' && 'rotation' in d) {
        (d as any).rotation.y += dt * 1.2;
        (d as any).position.y = 1.4 + Math.sin(animT * 2) * 0.1;
      }
    }
    l.light.intensity = 16 + Math.sin(animT * 7 + l.pos.x) * 1.5;
  }

  if (lampBeaconT > 0) {
    lampBeaconT = Math.max(0, lampBeaconT - dt);
    const fade = clamp(lampBeaconT / 1.0, 0, 1);
    const pulse = 0.65 + 0.35 * Math.sin(animT * 7);
    lampBeacon.visible = lampBeaconT > 0;
    lampBeacon.ringMat.alpha = 0.72 * fade * pulse;
    const rs = 1 + 0.22 * Math.sin(animT * 7);
    lampBeacon.ring.scaling.set(rs, rs, rs);
    lampBeacon.glow.mat.alpha = 0.8 * fade * pulse;
  } else if (lampBeacon.visible) {
    lampBeacon.visible = false;
  }

  physics.landSq = Math.max(0, physics.landSq - dt * 5);
  physics.jumpSt = Math.max(0, physics.jumpSt - dt * 4.5);
  physics.emitLandPuff(TUNE.landPuff);
  const celPunch = celT > 0 ? Math.sin((1.6 - celT) * Math.PI * 5) * 0.14 * clamp(celT / 1.2, 0, 1) : 0;
  const ss = clamp(TUNE.squashStretch, 0, 2.5);
  // squash on landing, stretch on take-off (volume-preserving-ish); celebration punch unchanged
  const sq = physics.landSq * ss;
  const st = Math.sin(physics.jumpSt * Math.PI * 0.5) * ss;
  // The +1e-4 on y keeps Foto's scale always (invisibly) non-uniform. Babylon compiles a separate NONUNIFORMSCALING shader
  // variant for Foto, his halo and his shadow caster the first time he squashes or stretches; that first jump / landing
  // used to stall a frame for 4 shader links ("froze for a split second" right after the start). Normals are identical.
  player.scaling.set(
    1 + 0.14 * sq - 0.07 * st - celPunch * 0.6,
    1 - 0.22 * sq + 0.15 * st + celPunch + 1e-4,
    1 + 0.14 * sq - 0.07 * st - celPunch * 0.6
  );

  physics.updateCamera(camera, dt, celT, false);
  applyTensionCam(dt);
}

// ---------------------------------------------------------------- Main update loop
const moveInput = () =>
  !!(
    keys.KeyW ||
    keys.KeyA ||
    keys.KeyS ||
    keys.KeyD ||
    keys.ArrowUp ||
    keys.ArrowDown ||
    keys.ArrowLeft ||
    keys.ArrowRight ||
    Math.hypot(touch.move.x, touch.move.y) > 0.3
  );
const restIsHeld = () => input.restHeld || !!keys.KeyE;

const _fieldOcc: Occluder[] = [];
const _fieldCloudsNow: { mx: number; my: number; mz: number; r: number; box?: boolean; hw?: number; hd?: number; c?: number; s?: number }[] = [];
const _fieldCloudsSoon: { mx: number; my: number; mz: number; r: number; box?: boolean; hw?: number; hd?: number; c?: number; s?: number }[] = [];

function syncGroundShadeField(forceUpload = false): void {
  if (!evilTint || !W.mechanics) return;
  const isBin = !!(W.def && W.def.suns && W.def.suns.binary);
  if (!isBin) return;

  const pose = W.mechanics.binaryPose;
  const parked = !!(W.mechanics.antiSun && W.mechanics.antiSun.parked);
  const isDay = clockT < DAY;
  const antiGain = pose && isDay && !parked ? 1 : 0;
  const ox = W.def?.origin ? W.def.origin[0] : 0;
  const oz = W.def?.origin ? W.def.origin[1] : 0;
  if (pose) {
    evilTint.setWave(
      ox,
      oz + 130,
      pose.waveK,
      antiGain,
      pose.phase,
      pose.sweepDir[0],
      pose.sweepDir[1],
      pose.wFig8,
      pose.wEcl
    );
  } else {
    evilTint.setWave(ox, oz + 130, 0, 0, 0, -1, 0, 0, 0);
  }
  evilTint.setLamps(lamps, P.pos.x, P.pos.z);

  if (NORENDER && !forceUpload) return;
  if (state !== 'play' && !forceUpload) return;

  // Spatially cull occluders once for the 54 x 54 m real-time ground shadow field (~0.25 ms/frame!)
  const sunY = Math.max(0.14, sunDir.y);
  const invY = 1 / sunY;
  const shDx = -sunDir.x * invY;
  const shDz = -sunDir.z * invY;
  const px = P.pos.x;
  const pz = P.pos.z;
  const py = P.pos.y;
  const pad = 34;

  _fieldOcc.length = 0;
  for (let i = 0; i < occ.length; i++) {
    const o: any = occ[i];
    if (!o) continue;
    if (o.type === 'sph') {
      const h = Math.max(0, (o.y ?? 0) - py);
      const projX = (o.x ?? 0) + shDx * h;
      const projZ = (o.z ?? 0) + shDz * h;
      const r = (o.r ?? 4) + pad;
      if (Math.abs(projX - px) <= r && Math.abs(projZ - pz) <= r) _fieldOcc.push(o);
    } else if (typeof o.x === 'number' && typeof o.z === 'number') {
      const ext = Math.max(o.hw || 1, o.hd || 1) + Math.min(18, Math.max(0, (o.y1 ?? py + 3) - py) * invY) + pad;
      if (Math.abs(o.x - px) <= ext && Math.abs(o.z - pz) <= ext) _fieldOcc.push(o);
    }
  }

  // Project live + future (+2.0 s) cloud shadow discs directly from moving clouds so cloud shadows
  // glide across the valley floor with exact per-elevation projection & 2-second motion previews!
  _fieldCloudsNow.length = 0;
  _fieldCloudsSoon.length = 0;
  const ctxM = { day: DAY, night: NIGHT, cycle: CYCLE };
  const moversList = W.mechanics.movers || [];
  for (let i = 0; i < moversList.length; i++) {
    const m = moversList[i];
    if (!m || !m.enabled) continue;
    if (m.kind === 'cloud') {
      const r = (m.r ?? 8.5) * 1.02;
      _fieldCloudsNow.push({ mx: m.world[0], my: m.world[1] ?? 28, mz: m.world[2], r });
      const fPose = evalMotion(m.motion, clockT + 2.0, W.sw, ctxM);
      _fieldCloudsSoon.push({ mx: ox + fPose.p[0], my: fPose.p[1], mz: oz + fPose.p[2], r });
    }
  }

  _fieldOccBuf = packOccluders(_fieldOcc, _fieldOccBuf);
  _fieldOccN = _fieldOcc.length;
  _gsTer = activeTerrain;
  _gsPy = py;
  _gsUpK = smooth(0.04, 0.14, sunDir.y);
  _gsShDx = shDx;
  _gsShDz = shDz;
  evilTint.updateField(px, pz, sampleGroundShadeCell);
}

// Per-cell sampler for the 36 x 36 ground shade field, run every frame (1296 cells). A module-level function with module-level
// inputs instead of a fresh closure each frame, and sqrt instead of Math.hypot (which boxes its result): this loop was the largest
// source of per-frame garbage (~0.5 MB a frame), and the GC pauses it caused are the periodic early-run dips.
let _gsTer: any = null;
let _fieldOccBuf: Float64Array = new Float64Array(OCC_STRIDE * 64);
let _fieldOccN = 0;
let _gsPy = 0;
let _gsUpK = 0;
let _gsShDx = 0;
let _gsShDz = 0;
function sampleCloudList(
  list: typeof _fieldCloudsNow,
  wx: number,
  wz: number,
  gy: number
): number {
  let best = 0;
  for (let k = 0; k < list.length; k++) {
    const c = list[k];
    const h = Math.max(0, c.my - gy);
    const ax = wx - (c.mx + _gsShDx * h);
    const az = wz - (c.mz + _gsShDz * h);
    if (c.box) {
      const bx = (c.c ?? 1) * ax - (c.s ?? 0) * az;
      const bz = (c.s ?? 0) * ax + (c.c ?? 1) * az;
      const dx = Math.abs(bx) - (c.hw ?? 4.5);
      const dz = Math.abs(bz) - (c.hd ?? 1.6);
      const ox = dx > 0 ? dx : 0;
      const oz = dz > 0 ? dz : 0;
      const sdf = Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(dx, dz), 0);
      if (sdf < 1.15) {
        const s = 1 - smooth(0.05, 1.15, sdf);
        if (s > best) best = s;
      }
    } else {
      const d = Math.sqrt(ax * ax + az * az);
      if (d < c.r) {
        const s = 1 - smooth(c.r * 0.56, c.r, d);
        if (s > best) best = s;
      }
    }
  }
  return best;
}
function sampleGroundShadeCell(wx: number, wz: number, out: [number, number, number?]): void {
  const gy = _gsTer ? _gsTer.groundAt(wx, wz) : _gsPy;
  // Live real shadow from trees, bushes, rocks, walls, shutters, and clouds
  const tr = _fieldOccN ? transmitPacked(wx, gy + 0.35, wz, _fieldOccBuf, _fieldOccN) : 1;
  let objShade = 1 - tr * _gsUpK;

  // Smooth soft-edged cloud shadow coverage (live + future telegraph, exact height above local terrain)
  const cNow = sampleCloudList(_fieldCloudsNow, wx, wz, gy);
  const cSoon = sampleCloudList(_fieldCloudsSoon, wx, wz, gy);
  if (cNow > objShade) objShade = cNow;
  out[0] = objShade;
  out[1] = Math.max(cSoon, objShade);
  out[2] = cNow;
}

function update(dt: number): void {
  animT += dt;
  windTimeRef.value = animT;

  if (fxKit) {
    fxKit.update(dt, camera);
    if (W.lamps && W.lamps.length > 8 && Math.hypot(P.pos.x - lampSyncPosX, P.pos.z - lampSyncPosZ) > 3) {
      fxKit.setLamps(W.lamps, P.pos.x, P.pos.z);
      lampSyncPosX = P.pos.x;
      lampSyncPosZ = P.pos.z;
    }
    if (evilTint) {
      const isBin = !!(W.def && W.def.suns && W.def.suns.binary);
      if (!isBin) {
        const evObj = W.mechanics && W.mechanics.light && W.mechanics.light.evil;
        const evInWindow = !!(
          evObj &&
          evObj.effect === 'drain' &&
          (evObj.active ||
            (W.mechanics.fx && W.mechanics.fx.evil && clockT + 2.75 >= W.mechanics.fx.evil.windowSec[0] && clockT <= W.mechanics.fx.evil.windowSec[1]))
        );
        evilTint.uniforms.uEvilSoft.value = W.def && W.def.art && W.def.art.organicTint ? 1 : 0;
        if (evInWindow) {
          evilTintAcc -= dt;
          if (evilTintAcc <= 0) {
            evilTintAcc = 0.22;
            const thr = W.mechanics.fx.evil.threshold ?? 0.5;
            evilTint.update(P.pos.x, P.pos.z, (x: number, z: number, dtOff: number) => W.mechanics.expAt(x, z, clockT + dtOff).evil, {
              rows: 6,
              threshold: thr,
              lead: 2.75,
            });
          }
        } else if (evilTint.uniforms.uEvilRect.value.w !== 0) {
          evilTint.uniforms.uEvilRect.value.w = 0;
        }
      }
    }
  }

  lodT += dt;
  if (lodT > 0.5) {
    lodT = 0;
    for (const g of lodGroups) {
      const fn = (g as any).metadata?.updateLOD;
      if (fn) fn(camera.position);
    }
  }

  touch.tick(dt);
  if (state !== 'paused') {
    const look = touch.consumeLook();
    physics.camYaw -= look.dx * 0.006;
    physics.camPitch += look.dy * 0.005;
    if (look.zoom) physics.camDist += look.zoom;
  } else {
    touch.consumeLook();
  }
  if (touch.jumpQueued) press('jump');
  if (touch.restQueued) press('rest');
  if (touch.interactQueued) press('interact');
  if (touch.restartQueued) press('restart');
  if (touch.hold.down) input.restHeld = true;

  if (state === 'paused' || (state === 'dead' && isMenuOpen())) {
    endFrame();
    updateSky();
    animate(0);
    return;
  }
  if (consume('restart') && W !== W0 && (state === 'play' || state === 'dead') && !isMenuOpen()) {
    enterWorld(W.id, { short: true });
    endFrame();
    touch.consume();
    return;
  }
  if (consume('confirm')) {
    if (state === 'levelwon') {
      goNextLevel();
      endFrame();
      return;
    }
    if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) respawn();
  }

  if (cardT > 0 && state === 'play' && !cardWaitsForInput) {
    cardT -= dt;
    const cEl = $('lvlCard');
    if (cEl) cEl.style.opacity = String(clamp(cardT / 1.2, 0, 1));
    if (cardT <= 0) hideCard();
  }
  if (toastT > 0 && state === 'play') {
    toastT -= dt;
    const el = $('lvlToast');
    if (el) el.style.opacity = String(clamp(toastT / 0.4, 0, 1));
    if (toastT <= 0) hideToast();
  }
  if (goalCalloutT > 0 && state === 'play') {
    goalCalloutT -= dt;
    const el = $('goalCallout');
    if (el) el.style.opacity = String(clamp(goalCalloutT / 0.6, 0, 1));
    if (goalCalloutT <= 0) hideGoalCallout();
  }
  spiritHudTick(dt, { escort: W.escort, playing: state === 'play', cardUp: cardVisible(), toastUp: toastT > 0 });

  const introHold = isIntroHold();
  if (!introHold) flushQueuedCues();
  const simDt = dt * physics.tickNudgeSlow(dt);
  const anyActiveInput =
    moveInput() ||
    !!keys.Space ||
    !!keys.KeyC ||
    !!keys.KeyF ||
    !!keys.KeyE ||
    input.jumpHeld ||
    input.restHeld ||
    touch.jumpQueued ||
    touch.restQueued ||
    touch.interactQueued;
  // Tutorial hints never pause play (Paul's phone pass: no modal boxes, no reading pause). The freeze
  // survives only as a scripted tooling hook (__game.setForceReadingPause) for screenshot captures.
  readingPause =
    forceReadingPause &&
    state === 'play' &&
    !introHold &&
    !cardVisible() &&
    !isMenuOpen() &&
    !resting &&
    !waiting &&
    !anyActiveInput;
  const effSimDt = readingPause ? 0 : simDt;
  const timeScale = resting ? 45 : waiting ? 12 : 1;
  if (state !== 'won' && state !== 'levelwon' && !introHold) {
    clockT += effSimDt * timeScale * TUNE.sunCycleSpeed;
    if (clockT >= CYCLE) {
      clockT -= CYCLE;
      dayNum++;
    }
    if (resting && clockT >= DAY) restNight = true;
    if (resting && restNight && clockT < DAY && clockT > DAY * 0.1) {
      resting = false;
      flashHint('Dawn. The light returns.', 3);
    }
  }

  const sky = updateSky();
  if (waiting && (moveInput() || state !== 'play')) {
    if (sunSkip) stopSunSkip('moved', 'Foto stops waiting.', false);
    else {
      waiting = false;
      sunSkip = false;
      flashHint('Foto stops waiting.', 1.2);
    }
  }
  if (waiting) {
    P.vel.x = 0;
    P.vel.z = 0;
  }

  const nearInterNow = state === 'play' && !introHold ? nearestInter() : null;
  const doInteract = state === 'play' && !introHold && (consume('interact') || (nearInterNow && !nearLamp(P.pos) && consume('rest')));
  if (doInteract && nearInterNow) {
    const it = nearInterNow;
    it.use();
    if (it.say) flashHint(it.say(), 2.5);
    if (it.sfx !== 'none') sfx(it.sfx || 'use');
    physics.cameraNudge(it.nudgePos || it.pos, 0.85, 0.25);
    for (let i = 0; i < 26; i++) {
      const a = rand() * 6.28;
      const sp = rr(0.8, 2.6);
      embers.emit(it.pos.x, it.pos.y + 1.2, it.pos.z, Math.cos(a) * sp, rr(1, 3), Math.sin(a) * sp, rr(0.4, 0.9), 0.08, 0.02, 1, C(3, 2.4, 1), C(2.6, 1.6, 0.6));
    }
  }

  promptCtrl.tick(dt, state !== 'play' || introHold || isMenuOpen(), readingPause);
  updateTutorialPresentation(dt, simDt, resting, waiting, introHold);
  if (W.def) W.def.tick?.(W, K, introHold ? 0 : effSimDt, clockT, introHold || readingPause ? 0 : dt);
  if (state === 'play' && !introHold && !resting && !waiting) {
    if (readingPause) {
      // Smoothly halt residual slide while reading; still allow landing if Foto was mid-air
      P.vel.x *= Math.max(0, 1 - dt * 16);
      P.vel.z *= Math.max(0, 1 - dt * 16);
      if (Math.abs(P.vel.x) < 0.02) P.vel.x = 0;
      if (Math.abs(P.vel.z) < 0.02) P.vel.z = 0;
      if (!P.ground) physics.updatePlayer(simDt);
    } else {
      physics.updatePlayer(simDt);
    }
  }

  const lampNear = nearLamp(P.pos);
  const lightInfo = !lampNear && W.mechanics && W.mechanics.lightInfoAt ? W.mechanics.lightInfoAt(P.pos, clockT) : null;
  const safeLight = !!(lightInfo && lightInfo.safe);
  const shadeZone = !lampNear && !safeLight && W.mechanics && W.mechanics.zoneAt ? W.mechanics.zoneAt(P.pos, clockT, W.sw) : null;
  const inEclipse = !!(W.mechanics && W.mechanics.eclipseAt && W.mechanics.eclipseAt(clockT));
  let mechSun = sunExposure(P.pos) * (W.mechanics && W.mechanics.light ? W.mechanics.light.goodIntensity : 1);
  if (inEclipse) mechSun = Math.min(mechSun, W.mechanics.eclipseCap ?? 0.55);
  if (shadeZone && shadeZone.hit === 'shade') mechSun = 0;
  const e = Math.max(mechSun, lightInfo ? lightInfo.value : 0, W.def && W.def.light ? W.def.light(W, K, P.pos) : 0);

  expSmooth += (e - expSmooth) * Math.min(1, dt * 8);
  const TH = activePhysics().thresholds;
  status = lampNear ? 'lamp' : expSmooth > TH.sunAbove ? 'sun' : expSmooth > TH.dappleAbove ? 'dapple' : 'shade';
  if (inEclipse && !lampNear && status === 'sun') status = 'dapple';
  if (shadeZone && !lampNear && (shadeZone.hit === 'wall' || (shadeZone.hit === 'shade' && e <= TH.dappleAbove))) status = 'shade';
  const preMeter = meter;

  if (lampPromptT > 0) lampPromptT = Math.max(0, lampPromptT - dt);
  if (waiting && sunSkip) {
    sunSkipInfo._rem -= simDt * timeScale;
    if (sunSkipInfo.atLamp) {
      lampHoldT += dt;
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
  } else if (waiting && !lampNear && !(safeLight && lightInfo && lightInfo.value > TH.sunAbove)) {
    waiting = false;
  }

  if (state === 'play' && !introHold) {
    refillSfxT = Math.max(0, refillSfxT - effSimDt);
    const inGoalNow = !!(W.inGoalGlow && W.inGoalGlow(P.pos));
    const baseDrainCtx = { lampNear, resting, inGoal: inGoalNow, onCanopyFloor: false, status, isDay: sky.isDay, enteredWall: false };
    const baseDrainRate = currentDrainRate(baseDrainCtx);
    floorGloomT = 0;
    const tuneM0 = meter;
    if (lampNear) {
      const prevM = meter;
      meter = Math.min(100, meter + 40 * effSimDt);
      if (meter > prevM + 0.01 && prevM < 99.5 && refillSfxT <= 0) {
        refillSfxT = 0.38;
        sfx.refill(meter / 100);
      }
      if (checkpoint !== lampNear) {
        checkpoint = lampNear;
        const L = ctl();
        flashHint(`${lampNear.name}: Foto will rekindle here. ${L.act} ${L.rest} to wait for the sun to move.`, 3.5);
      }
    } else if (status === 'sun' && sky.isDay) {
      meter = Math.min(100, meter + W.rules.sun * effSimDt);
    } else if (baseDrainRate > 0) {
      meter -= baseDrainRate * effSimDt;
    }
    // sandbox sunpools (w.restPoints; Level 1 has none): stepping into one saves Foto's place, nothing else
    if (!lampNear && W.restPoints && W.restPoints.length) {
      for (const rp of W.restPoints) {
        if (checkpoint === rp) continue;
        if (Math.hypot(P.pos.x - rp.pos.x, P.pos.z - rp.pos.z) < rp.r && Math.abs(P.pos.y - rp.pos.y) < 2) {
          checkpoint = rp as LampEntry;
          (rp as any).saved = true; // the reflection blooms (village tick) with the soft water chime
          sfx('sunpool');
          flashHint(rp.name + ': Foto will rekindle here. Its warm water holds him in light through the night.', 3.5);
        }
      }
    }

    if (burnShieldT > 0) burnShieldT = Math.max(0, burnShieldT - effSimDt);
    if (lampFlareT > 0) lampFlareT = Math.max(0, lampFlareT - dt);

    // Collectible Golden Sun-Motes: +18% luminescence + 1.4s burn shield + celebratory golden chime!
    if (W.sunMotes && W.sunMotes.length) {
      for (let i = 0; i < W.sunMotes.length; i++) {
        const sm = W.sunMotes[i];
        if (sm.collected) continue;
        const d = Math.hypot(P.pos.x - sm.x, P.pos.y + 0.55 - sm.y, P.pos.z - sm.z);
        if (d < 1.38) {
          sm.collected = true;
          sunMotesCollected++;
          meter = Math.min(100, meter + 18);
          burnShieldT = Math.max(burnShieldT, 1.4);
          shadeTendrils.snapOff();
          sfx('chime');
          for (let k = 0; k < 22; k++) {
            const a = rand() * 6.28;
            const sp = rr(0.8, 3.2);
            embers.emit(sm.x, sm.y, sm.z, Math.cos(a) * sp, rr(0.6, 2.8), Math.sin(a) * sp, rr(0.5, 1.1), 0.11, 0.02, 1, C(3.2, 2.7, 0.9), emberWhite);
          }
          flashHint(`Sun-Mote gathered (+18% light · ${sunMotesCollected}/${W.sunMotes.length})`, 2.0);
          if (sunMotesCollected === 1) {
            coachOnce(
              'first_mote',
              'GOLDEN SUN-MOTE GATHERED!',
              'Sun-Motes restore **+18% luminescence** and grant a brief **1.4 s shield against Searing Burn** — grab them mid-jump to stretch long sprints!',
              'good',
              8.5,
              false
            );
          }
        }
      }
    }

    // Juicy Lamp Sanctuary Flare when diving into a Lamp from shade or searing burn!
    if (lampNear && !wasInLamp && (prevLightStatus === 'burning' || prevLightStatus === 'antiShade' || shadeTendrils.creep > 0.28)) {
      lampFlareT = 0.65;
      shadeTendrils.snapOff();
      sfx('chime', { rate: 1.15 });
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const sp = rr(2.2, 4.4);
        embers.emit(P.pos.x, P.pos.y + 0.5, P.pos.z, Math.cos(a) * sp, rr(0.4, 1.8), Math.sin(a) * sp, rr(0.45, 0.85), 0.12, 0.02, 0.95, C(3.2, 2.5, 0.9), C(2.0, 1.8, 1.0));
      }
    }
    wasInLamp = !!lampNear;

    prevLightStatus = lightStatus;
    let evilDraining = false;
    let burning = false;
    let antiShading = false;
    mechDrainPerSec = 0;
    const evilMul = evilStageMul(P.pos.z - (W.def && W.def.origin ? W.def.origin[1] : 0));
    const isBinaryDualSun = !!(W.def && W.def.suns && W.def.suns.binary);
    if (W.mechanics && !lampNear && !resting) {
      let baseRate =
        status === 'sun' && sky.isDay
          ? W.rules.sun
          : status === 'dapple' && sky.isDay
            ? -W.rules.dapple
            : -(sky.isDay ? W.rules.shade : W.rules.night);
      if (safeLight) {
        baseRate =
          lightInfo.rate != null
            ? lightInfo.rate
            : lightInfo.value > TH.sunAbove
              ? W.rules.sun
              : lightInfo.value > TH.dappleAbove
                ? -W.rules.dapple
                : -(sky.isDay ? W.rules.shade : W.rules.night);
        meter = Math.min(100, preMeter + baseRate * effSimDt);
        status = lightInfo.value > TH.sunAbove ? 'sun' : lightInfo.value > TH.dappleAbove ? 'dapple' : 'shade';
      } else if (shadeZone && shadeZone.hit === 'wall') {
        baseRate = -(shadeZone.rate ?? W.rules.wall ?? 50);
        meter = preMeter + baseRate * effSimDt;
        status = 'shade';
      } else if (lightInfo && lightInfo.rate != null && lightInfo.value >= e - 1e-6) {
        baseRate = lightInfo.rate;
        meter = Math.min(100, preMeter + baseRate * effSimDt);
      }
      let ex = 0;
      if (W.mechanics.light) {
        const ev = W.mechanics.light.evilAt(P.pos);
        evilSmooth += (ev - evilSmooth) * Math.min(1, dt * 8);
        const thr = W.mechanics.light.evil?.threshold ?? 0.26;
        if (isBinaryDualSun && evilSmooth > thr) {
          // Dual-Sun Optical Physics:
          //   - Open ground under Anti-Sun = manageable ANTI-SUN SHADE (-14 * anti / s)
          //   - Inside real object shade under Anti-Sun = SEARING SHADE BURN (~3x faster damage: -(shade + 27 * anti)/s)!
          // Same level physics the solver's rate model reads (movers.ts evalRate: levelPhysics(def.id)).
          const antiPhys = levelPhysics(W.def?.id);
          const wasShaded = e <= antiPhys.thresholds.shadedAtOrBelow;
          evilDraining = true;
          if (wasShaded && burnShieldT <= 0) {
            burning = true;
            const burnRate = -((sky.isDay ? W.rules.shade : W.rules.night) + antiPhys.antiSun.burnRate * evilSmooth * evilMul);
            meter = Math.max(0, preMeter + burnRate * effSimDt);
            baseRate = burnRate;
            ex = 0;
          } else {
            antiShading = true;
            const antiRate = -(antiPhys.antiSun.openRate * evilSmooth * evilMul);
            meter = Math.max(0, preMeter + antiRate * effSimDt);
            baseRate = antiRate;
            ex = 0;
          }
          status = 'shade';
        } else if (!isBinaryDualSun) {
          ex = W.mechanics.light.rateExtra(evilSmooth);
          if (ex < 0) {
            evilDraining = true;
            burning = true;
            const net = W.rules.sun + ex;
            if (status === 'sun' && sky.isDay && meter >= 100) meter = Math.min(100, 100 + net * effSimDt);
            else meter += ex * effSimDt;
            if (status === 'sun' && net < 0) status = 'shade';
          }
        }
      } else {
        evilSmooth = 0;
      }
      mechDrainPerSec = inGoalNow || readingPause ? 0 : Math.max(0, -(baseRate + ex));
    } else {
      evilSmooth = 0;
    }

    // Living object-shadow creep & searing ground-burn shader: strictly rooted in real object shadows
    const nearLForShade = lamps.length ? nearestLampTo(P.pos) : null;
    const tendrilRes = shadeTendrils.update({
      dt: effSimDt * TUNE.movingShadeSpeed,
      time: animT,
      pos: P.pos,
      vel: P.vel,
      sunDir,
      inLamp: !!lampNear || inGoalNow || resting,
      inShade: status === 'shade' || evilDraining,
      isBurning: burning,
      sprinting: physics.sprinting && Math.hypot(P.vel.x, P.vel.z) > 7.2,
      antiShade: W.mechanics && W.mechanics.antiSun ? W.mechanics.antiSun.shade : 0,
      nearestLamp: nearLForShade ? { x: nearLForShade.pos.x, z: nearLForShade.pos.z, r: nearLForShade.r } : null,
      shadeCasters: W.shadeCasters || null,
      occluders: occ,
      sunExposureAt: sunExposure,
      groundAt: (x, z) => (activeTerrain ? activeTerrain.groundAt(x, z) : findGround(x, z, P.pos.y + 4)),
      emitSiphon: (x, y, z, vx, vy, vz, life, s0, s1, a0, c0, c1) => {
        embers.emit(x, y, z, vx, vy, vz, life, s0, s1, a0, c0, c1);
      },
    });
    if (tendrilRes.draining && tendrilRes.extraDrain > 0 && !lampNear && !inGoalNow && !resting && !readingPause) {
      const alreadyInShade = status === 'shade' || evilDraining || !!(shadeZone && shadeZone.hit === 'wall');
      if (!alreadyInShade) {
        // Creeping shade reaching Foto in sunlit/dappled grass overrides sunlight recharge for a genuine net drain!
        const netCreepDrain = tendrilRes.extraDrain + (status === 'dapple' && sky.isDay ? W.rules.dapple : 0);
        meter = Math.max(0, preMeter - netCreepDrain * effSimDt);
        mechDrainPerSec = netCreepDrain;
        status = 'shade';
        creepingDrainActive = true;
      } else {
        meter = Math.max(0, meter - tendrilRes.extraDrain * effSimDt);
        mechDrainPerSec += tendrilRes.extraDrain;
        creepingDrainActive = !burning && !antiShading;
      }
    } else {
      creepingDrainActive = false;
    }
    // Feel Tuner: scale this frame's net luminescence loss (baseline multiplier 1 = unchanged).
    if (TUNE.shadeDrainMul !== 1 && meter < tuneM0) {
      meter = Math.max(0, tuneM0 + (meter - tuneM0) * TUNE.shadeDrainMul);
      mechDrainPerSec *= TUNE.shadeDrainMul;
    }

    lightStatus = !W.mechanics
      ? status
      : lampNear
        ? 'lamp'
        : shadeZone && shadeZone.hit === 'wall'
          ? 'umbral'
          : burning
            ? 'burning'
            : antiShading
              ? 'antiShade'
              : status;
    if (W.mechanics && lightStatus === 'burning' && prevLightStatus !== 'burning' && !levelAudioReady) sfx('burn');

    // Reactive tutorial coaching: responds to real events the moment the player experiences them!
    if (W.def?.id === 'first-light' && !isIntroHold() && !cardVisible()) {
      const antiNow = W.mechanics && W.mechanics.antiSun ? W.mechanics.antiSun.shade : 0;
      const curSw0 = W.sw && W.sw[0] ? 1 : 0;
      const curT2Solved = W.sw && W.sw[1] && W.sw[3] ? 1 : 0;
      const curT3Solved = W.sw && W.sw[4] && W.sw[6] ? 1 : 0;
      if (curSw0 && !prevSw0) {
        coachOnce(
          'gate1_open',
          'TRIAL I COMPLETE — GATE I OPENED!',
          'The golden beam charged the **Solar Receptor** and powered the **Conduit**! Notice you can also recharge inside live Sunbeams. Head north to **Stile Lamp**.',
          'good',
          8.5,
          true
        );
      }
      if (curT2Solved && !prevT2Solved) {
        coachOnce(
          'gate2_open',
          'TRIAL II COMPLETE — GATE II OPENED!',
          'Both Orbs on **Gate II** ignited! Cross through the lowered Sluice Gate north to **Crestwatch Lamp** for the final Twin-Sun Trial.',
          'good',
          8.5,
          true
        );
      }
      if (curT3Solved && !prevT3Solved) {
        coachOnce(
          'gate3_open',
          'TRIAL III COMPLETE — TWIN-SUN GATE OPENED!',
          'Both the **Golden Sun Orb (☀)** and **Violet Eclipse Orb (☾)** blazed in harmony! Race up **Bloom Knoll** into the **First Bloom**!',
          'good',
          9.5,
          true
        );
      }
      // Helpful reactive hint if player aims a mirror straight into a closed Shadow-Shutter!
      if (W.puzzles) {
        const pst = W.puzzles.getState();
        for (const tr of pst.trials) {
          for (const m of tr.mirrors) {
            if (m.aligned && m.blockedBy) {
              coachOnce(
                `blocked_${m.id}`,
                'BEAM BLOCKED BY SHADOW-SHUTTER!',
                'Your beam is striking a closed stone **Shadow-Shutter**! Follow its amber ground Conduit to the **Shutter Lever** and press `F` to slide the Shutter out of the beam\'s path.',
                'warn',
                9.5,
                true
              );
            }
          }
        }
      }
      prevSw0 = curSw0;
      prevT2Solved = curT2Solved;
      prevT3Solved = curT3Solved;

      if (lightStatus === 'burning') {
        coachOnce(
          'first_burn',
          'SEARING SHADE BURN (3× DAMAGE)!',
          'You stepped into an **object\'s shadow** while the **Anti-Sun** is active — double-shade burns 3× faster! Sprint (hold `Shift`) into open ground or a golden **Lamp**!',
          'burn',
          9.5,
          true
        );
      } else if (lightStatus === 'antiShade' && antiNow > 0.40) {
        coachOnce(
          'first_antishade',
          'ANTI-SUN SHADE RISING',
          'The **Anti-Sun** is projecting twilight shade across open ground. You can sprint through open ground briefly, or shelter inside a golden **Lamp** — just stay out of **glowing object shadows**!',
          'warn',
          9.5,
          false
        );
      } else if (shadeTendrils.creep > 0.48 && !lampNear) {
        coachOnce(
          'first_creep',
          'OBJECT SHADOWS ARE CREEPING!',
          'Shadows from nearby objects reach toward Foto when you linger slowly! Keep moving, **Sprint** (hold `Shift`) to break free, or step into bright sunlight / a golden **Lamp**.',
          'warn',
          9.0,
          false
        );
      } else if (lampNear && antiNow > 0.40 && P.pos.z - (W.def.origin?.[1] || 0) > 60) {
        coachOnce(
          'first_lamp_wait',
          'SAFE INSIDE LAMPLIGHT',
          'Golden Lamps block both creeping shade and Anti-Sun burn! Tap `E` to wait or **hold `E`** to fast-forward until the golden Sun returns.',
          'good',
          9.0,
          false
        );
      }
    }
    const inUmbralWall = !!(W.mechanics && lightStatus === 'umbral');
    const enteredUmbralWall = inUmbralWall && prevLightStatus !== 'umbral';

    shadeTime = status === 'shade' ? shadeTime + effSimDt : 0;
    if (resting) meter = 100;

    const drainCtx = { lampNear, resting, inGoal: inGoalNow, onCanopyFloor: false, status, isDay: sky.isDay, enteredWall: enteredUmbralWall, mechDrainPerSec: W.mechanics ? mechDrainPerSec : null };
    const drainRate = readingPause ? 0 : currentDrainRate(drainCtx);
    const ttd = drainRate > 0 ? meter / drainRate : Infinity;
    if (!readingPause && !inGoalNow && !lampNear && !resting && lowLightWarn(meter, drainRate, { ...drainCtx, latched: lowWarnLatched })) {
      lowWarnLatched = true;
      lastWarnLead = isFinite(ttd) ? +ttd.toFixed(2) : 0;
      if (!(W.mechanics && levelAudioReady)) sfx('warn');
    } else if (lampNear || inGoalNow || resting || (!inUmbralWall && (drainRate <= 0 || ttd > 5.5))) {
      lowWarnLatched = false;
    }

    if (!readingPause && meter <= 0) die(sky.isDay ? 'shade' : 'night');
    if (P.pos.y < W.killY) die('fell');

    if (!restIsHeld()) {
      sunSkipHintLatched = false;
      skipDoneLatch = false;
    }
    const restTap = consume('rest');
    if (lampNear) {
      if (waiting && !sunSkip && restTap) {
        waiting = false;
        sunSkip = false;
        sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
        flashHint('Foto stops waiting.', 2.5);
      } else if (!waiting && !skipDoneLatch && restIsHeld() && nextGoGap() > 3) {
        const gap = nextGoGap();
        const winDt = Math.max(0, gap - 3);
        waiting = true;
        sunSkip = true;
        lampHoldT = 0;
        lampSkipFromTap = !!restTap;
        P.vel.x = 0;
        P.vel.z = 0;
        sunSkipInfo = { active: true, until: +((clockT + winDt) % CYCLE).toFixed(2), reason: 'lamp', atLamp: true, _rem: winDt };
        flashHint('Skipping at the lamp to the next sun window. Foto will stop 3 seconds before it opens.', 3);
      } else if (!waiting && restTap) {
        waiting = true;
        sunSkip = false;
        P.vel.x = 0;
        P.vel.z = 0;
        sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
        const L = ctl();
        flashHint(`Foto waits by the lamp: time flows faster. Move or ${L.actL} ${L.rest} to stop.`, 2.5);
      }
    } else if (W !== W0 && !lampNear && nextGoGap() > 3 && !skipDoneLatch && (restIsHeld() || restTap) && !waiting) {
      if (canNonLampSunSkip(true)) {
        const gap = nextGoGap();
        const winDt = Math.max(0, gap - 3);
        waiting = true;
        sunSkip = true;
        P.vel.x = 0;
        P.vel.z = 0;
        sunSkipInfo = { active: true, until: +((clockT + winDt) % CYCLE).toFixed(2), reason: 'window', atLamp: false, _rem: winDt };
        flashHint('Skipping to the next sun window. Foto will stop 3 seconds before it opens.', 3);
      } else if (!sunSkipHintLatched) {
        sunSkipHintLatched = true;
        lampPromptT = 5.5;
        const l = nearestLampTo(P.pos);
        stopSunSkip('shade', l ? `Rest at the ${l.name} (${lampDirText(l)}) to skip.` : 'Rest at the lamp to skip.', true);
      }
    }

    lampRestPressed = !!(lampNear && restTap && (waiting || resting));
    if (
      W !== W0 &&
      W.goal &&
      (typeof W.canWin !== 'function' || W.canWin()) &&
      Math.hypot(P.pos.x - W.goal.x, P.pos.z - W.goal.z) < W.goal.r &&
      Math.abs(P.pos.y - W.goal.y) < 2.5
    ) {
      levelDone();
    }
    playTime += effSimDt;
  }

  if (state === 'dead' && !isMenuOpen()) {
    deadT += dt;
    if (deadT > deadUiT() && $('dead')?.classList.contains('hidden')) {
      setHidden('dead', false);
      updateTouchVisibility();
    }
    if (deadT > (W !== W0 ? MAZE_DEATH_T : 7)) respawn();
  }

  endFrame();
  touch.consume();

  const inGoal = state === 'levelwon' || state === 'won' || !!(W.inGoalGlow && W.inGoalGlow(P.pos));
  const targetShade = state === 'dead' ? 1 : introHold || readingPause || inGoal || status === 'lamp' || resting ? 0 : Math.max(clamp((0.62 - expSmooth) / 0.5, 0, 1), creepOwn ? 0.28 : 0, shadeTendrils.creep * 0.72);
  shadeAmt += (targetShade - shadeAmt) * Math.min(1, dt * 4);
  audioShade += (targetShade - audioShade) * Math.min(1, dt * 9);
  music.update(sky.dayAmt, audioShade, 1 - clamp(meter / 100, 0, 1), state);

  if (W.mechanics && W.mechanics.updateAudio) {
    W.mechanics.updateAudio({
      dt: effSimDt,
      animT,
      t: clockT,
      state,
      introHold,
      lampNear,
      resting,
      waiting,
      sunSkip,
      inGoal,
      meter,
      drainPerSec: state === 'play' && !introHold && !readingPause ? mechDrainPerSec : 0,
      lightStatus,
      sw: W.sw,
      lampRestPressed,
    });
    lampRestPressed = false;
  }

  if (celT > 0) {
    celT = Math.max(0, celT - dt);
    if (celT > 0.25 && rand() < dt * 28) {
      const a = rand() * 6.28;
      const sp = rr(0.4, 2.2);
      embers.emit(P.pos.x, P.pos.y + 0.9, P.pos.z, Math.cos(a) * sp, rr(1.2, 3.2), Math.sin(a) * sp, rr(0.7, 1.4), 0.11, 0.02, 0.95, C(3, 2.5, 1.1), emberWhite);
    }
  }
  const bloomExtra = Math.max(
    celT > 0 ? 0.5 * Math.sin(clamp(celT / 1.6, 0, 1) * Math.PI) : 0,
    lampFlareT > 0 ? 0.42 * Math.sin(clamp(lampFlareT / 0.65, 0, 1) * Math.PI) : 0
  );
  babylon.setBloomBoost(bloomExtra);

  updateParticles(dt, sky);
  updateTelegraphs(dt);
  syncGroundShadeField(false);
  hudDt = dt;
  updateHUD(sky, lampNear);
  if (W.mechanics && W.mechanics.postHUD) {
    W.mechanics.postHUD({ ui, status: lightStatus, state, deathCause, meterEl: ui.fill.parentElement, inGoal });
  }
  animate(dt);
}

// ---------------------------------------------------------------- Input bindings
let dragging = false;
const clearInput = () => {
  for (const k in keys) keys[k] = false;
  dragging = false;
  touch.clear();
  clearAll();
};
addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });

addEventListener('keydown', (e) => {
  // the intro owns the keyboard while it plays and through its closing fade + grace (belt and braces: its capture-phase shield
  // already stops these events; this also covers events that target the window itself)
  if (isIntroPlaying() || inputShielded()) return;
  if (e.code === 'KeyL' || (e.code === 'Escape' && isMenuOpen())) { toggleLevelMenu(); return; }
  if (e.code === 'Escape' && promptCtrl.state) { promptCtrl.dismiss(); return; }
  if (e.code === 'KeyQ') { setQuality(nextQuality(quality)); return; }
  if (e.code === 'KeyM') { music.toggleMute(); flashHint(music.muted ? 'Music off (M)' : 'Music on (M)', 1.5); return; }
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') { music.setVolume(music.volume - 0.1); flashHint(`Music volume ${Math.round(music.volume * 100)}%`, 1.2); return; }
  if (e.code === 'Equal' || e.code === 'NumpadAdd') { music.setVolume(music.volume + 0.1); flashHint(`Music volume ${Math.round(music.volume * 100)}%`, 1.2); return; }
  if (cardTapOk()) {
    if (e.code === 'Space') e.preventDefault();
    press('begin');
    hideCard();
    return;
  }
  keys[e.code] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    input.jumpHeld = true;
    if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) press('confirm');
    else if (state === 'levelwon') press('confirm');
    else if (state === 'play') press('jump');
  }
  if (e.code === 'Enter') {
    if (state === 'start' && !isMenuOpen()) { e.preventDefault(); beginNewGame(REQUESTED_LEVEL ?? firstUnsolved()); return; }
    if (state === 'levelwon') press('confirm');
    else if (state === 'dead' && deadT > deadUiT() && !isMenuOpen()) press('confirm');
  }
  if (e.code === 'KeyE' && state === 'play') { press('rest'); input.restHeld = true; }
  if (e.code === 'KeyF' && state === 'play') press('interact');
  if (e.code === 'KeyH' && state === 'play' && !isMenuOpen()) showCurrentTutorialTip();
});

addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'KeyE') input.restHeld = false;
  if (e.code === 'Space') input.jumpHeld = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('click', () => { if (state === 'play' && !isMenuOpen()) lockPointer(); });
canvas.addEventListener('mousedown', (e) => {
  if (cardTapOk()) { press('begin'); hideCard(); return; }
  dragging = true;
});
addEventListener('mouseup', () => { dragging = false; });
addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || dragging) {
    physics.camYaw -= clamp(e.movementX, -150, 150) * 0.0032;
    physics.camPitch += clamp(e.movementY, -150, 150) * 0.0028;
  }
});
addEventListener('wheel', (e) => { physics.camDist += e.deltaY * 0.01; }, { passive: true });
addEventListener('resize', () => babylon.resize());

// Mount Touch API
const mobileApi = {
  canvas,
  keys,
  setKey: (code: string, down: boolean) => { keys[code] = down; },
  unlock: () => { if (!CAPTURE && !isIntroPlaying()) music.start(); },
  onBegin: () => { press('begin'); if (cardTapOk()) hideCard(); },
  onJump: () => {
    press('begin');
    if (cardTapOk()) { hideCard(); return; }
    if (state === 'levelwon' || (state === 'dead' && deadT > deadUiT() && !isMenuOpen())) press('confirm');
    else press('jump');
  },
  onRestDown: () => {
    press('begin');
    if (cardTapOk()) { hideCard(); return; }
    input.restHeld = true;
  },
  onRestUp: (isTap: boolean) => {
    input.restHeld = false;
    if (isTap && state === 'play') press('rest');
  },
  onInteract: () => {
    press('begin');
    if (cardTapOk()) { hideCard(); return; }
    press('interact');
  },
  onSprintDown: () => {
    press('begin');
    if (cardTapOk()) hideCard();
    press('sprint');
  },
  onSprintUp: () => { release('sprint'); },
  onRestart: () => { press('begin'); press('restart'); },
  onMenu: () => { toggleLevelMenu(); },
  onQuality: () => { setQuality(nextQuality(quality)); },
  onHideCard: () => { press('begin'); if (!inputShielded()) hideCard(); },
  onTouchChange: () => {
    const qEl = $('qual');
    if (qEl) qEl.textContent = qualityLabel(quality, isTouch || touch.isTouch);
    const cp = $('lvlCardP');
    if (cp) cp.textContent = touch.isTouch || isTouch ? 'Tap anywhere to begin' : 'Press any key to begin';
    updateTouchVisibility();
  },
  getState: () => state,
  isCardVisible: () => cardVisible(),
};
touch.mount(mobileApi);

// Button bindings
$('playBtn')?.addEventListener('click', () => beginNewGame(REQUESTED_LEVEL ?? firstUnsolved()));
// Touch has no H key: tapping the objective box re-opens the current tutorial tip.
$('tutObj')?.addEventListener('click', () => { if (touch.isTouch || isTouch) showCurrentTutorialTip(); });
$('respawnBtn')?.addEventListener('click', () => respawn());
$('lvlDoneLevels')?.addEventListener('click', (e) => { e.stopPropagation(); setHidden('lvlDone', true); toggleLevelMenu(); });
$('levelsBtn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleLevelMenu(); });
$('levelsClose')?.addEventListener('click', (e) => { e.stopPropagation(); toggleLevelMenu(); });

{
  const btn = $('muteBtn') as HTMLButtonElement | null;
  const vol = $('vol') as HTMLInputElement | null;
  const lbl = $('musicLbl');
  if (btn && vol && lbl) {
    music.onChange((s) => {
      btn.classList.toggle('off', s.muted);
      vol.value = String(Math.round(s.volume * 100));
      lbl.textContent = s.muted ? 'Music off' : `Music ${Math.round(s.volume * 100)}%`;
    });
    btn.addEventListener('click', (e) => { e.stopPropagation(); music.start(); music.toggleMute(); btn.blur(); });
    vol.addEventListener('input', () => music.setVolume(+vol.value / 100));
    vol.addEventListener('change', () => vol.blur());
    for (const el of [btn, vol]) el.addEventListener('mousedown', (e) => e.stopPropagation());
  }
}

// ---------------------------------------------------------------- Render Loop & Stats
function recordFrameStats(now: number, frameMs: number): void {
  // Babylon's PerformanceMonitor gives the rolling fps / frame time. It is sampled here rather than through
  // engine.beginFrame (which feeds engine.getFps) because beginFrame would also start engine.getDeltaTime(), which the
  // custom loop has always left at 0 and which drives scene animation ratio and the L1 mist drift.
  const mon = babylon.engine.performanceMonitor;
  mon.sampleFrame(now);
  const live = mon.averageFrameTime > 0;
  fps = live ? mon.averageFPS : frameMs > 0 ? 1000 / frameMs : 60;
  const avgMs = live ? mon.averageFrameTime : frameMs;
  if (now - fpsWorstT >= 1000) { fpsWorstT = now; fpsWorst = 0; }
  fpsWorst = Math.max(fpsWorst, frameMs);
  const stats = NORENDER ? { calls: 0, tris: 0 } : babylon.getDrawStats();
  fpsStats = { fps: +fps.toFixed(1), ms: +avgMs.toFixed(2), worst: +fpsWorst.toFixed(2), calls: stats.calls, tris: stats.tris };
  if (fpsOn && now - fpsUiT >= 500) {
    fpsUiT = now;
    renderFpsOverlay();
  }
}

function renderScene(): void {
  babylon.renderFrame();
  const stats = babylon.getDrawStats();
  fpsStats.calls = stats.calls;
  fpsStats.tris = stats.tris;
  if (fpsOn) renderFpsOverlay();
}

let lastLoopMs = performance.now();
function loop(): void {
  const now = performance.now();
  const frameMs = fpsFirst ? 16.67 : Math.max(0.01, now - fpsLastFrame);
  fpsFirst = false;
  fpsLastFrame = now;
  const dt = Math.min((now - lastLoopMs) / 1000, 1 / 20);
  lastLoopMs = now;
  if ((state === 'start' || introHoldsLoop) && !CAPTURE && !FAST) {
    requestAnimationFrame(loop);
    return;
  }
  update(dt);
  if (!NORENDER) renderScene();
  recordFrameStats(now, frameMs);
  if (!CAPTURE && !FAST) requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- Final boot
setQuality(quality);
stampVersion();
setFpsOverlay(fpsOn);
updateTouchVisibility();
hintTimer = 0;
music.setWorld(worldAudioId(W));
updateSky();

$('playBtn')?.removeEventListener('click', earlyPlayClick);
$('levelsBtn')?.removeEventListener('click', earlyLevelsClick);
removeEventListener('keydown', earlyKeyDown);

// A first-run intro is coming: hold the game's audio downloads from boot (the Play click's own gesture handlers start
// the music before beginNewGame runs). They are released when the video has buffered, when the intro ends, or if a
// game starts without it.
const titleIdle = wantsFirstRunIntro() && !params.has('autoplay') && pendingStartAction === null;
if (wantsFirstRunIntro()) holdBackgroundFetches();

if (params.has('autoplay')) startGame(REQUESTED_LEVEL ?? 1, { gesture: false });
else if (pendingStartAction === 'play') beginNewGame(REQUESTED_LEVEL ?? firstUnsolved());
else if (pendingStartAction === 'levels') toggleLevelMenu();
pendingStartAction = null;

// While the viewer is still on the title screen: start buffering the intro video (paused, chosen tier) and build Level 1 behind
// the title, so Play only has to call video.play() inside its gesture.
if (titleIdle && state === 'start' && !isIntroPlaying()) {
  preloadIntro(params);
  if (params.get('titleprep') !== '0') {
    titlePrepTimer = window.setTimeout(() => {
      titlePrepTimer = 0;
      if (state === 'start' && !isIntroPlaying() && !introPrep.promise && wantsFirstRunIntro()) void prepareLevelBehindIntro(REQUESTED_LEVEL ?? firstUnsolved(), true);
    }, +(params.get('titleprepdelay') ?? 1200) || 0);
  }
}

if (CAPTURE || FAST) loop();
else requestAnimationFrame(loop);
if (!STANDALONE) setTimeout(prefetchL1Packs, 0);

// ---------------------------------------------------------------- window.__game API
const gameApi: any = {
  music,
  intro: { debug: introDebug, preload: () => preloadState(), seenKey: INTRO_SEEN_KEY, seen: () => introSeen(), playing: () => isIntroPlaying(), holdsLoop: () => introHoldsLoop, pick: (q = '') => pickIntroVariant(new URLSearchParams(q)), prep: () => ({ ...introPrep, promise: undefined }) },
  sfx,
  sfxLog,
  touch,
  input,
  K,
  LEVELS,
  P,
  lamps,
  keys,
  get surface() { return playerSurface(); },
  get state() { return state; },
  get meter() { return meter; },
  get status() { return status; },
  get exposure() { return expSmooth; },
  get fps() { return fps; },
  get shade() { return shadeAmt; },
  get audioShade() { return audioShade; },
  get foto() { return foto; },
  get clip() { return foto ? foto.current : null; },
  setTime: (f: number) => { clockT = DAY * f; },
  teleport: (x: number, y: number, z: number) => P.pos.set(x, y, z),
  jump: () => press('jump'),
  set yaw(v: number) { physics.camYaw = v; },
  set pitch(v: number) { physics.camPitch = v; },
  set dist(v: number) { physics.camDist = v; },
  respawn,
  setQuality,
  press,
  release,
  consume,
  held,
  expAt: (x: number, y: number, z: number) => {
    const p = V3(x, y, z);
    if (nearLamp(p)) return 2;
    return sunExposure(p);
  },
  sky: () => updateSky(),
  sim: (sec: number) => { for (let i = 0; i < sec * 30; i++) update(1 / 30); },
  info: () => {
    const st = babylon.getDrawStats();
    return { objects: scene.meshes.length, occluders: occ.length, boxes: boxes.length, calls: st.calls, tris: st.tris };
  },
  enter: (i: number) => {
    enterWorld(i, { noCard: true });
    hideCard();
    state = 'play';
    updateTouchVisibility();
  },
  get world() { return W; },
  get level() { return W.id; },
  interact: () => press('interact'),
  die: (cause?: string) => die(cause),
  get checkpointName() { return checkpoint ? checkpoint.name : null; },
  get checkpoint() { return checkpoint ? checkpoint.name : null; },
  get introHold() { return isIntroHold(); },
  get cardVisible() { return cardVisible(); },
  /** Level-card auto-dismiss timer (game seconds left) and whether it is suspended waiting for input (after the intro). */
  get cardTimer() { return { t: cardT, waits: cardWaitsForInput }; },
  get deathCause() { return deathCause; },
  get menuOpen() { return isMenuOpen(); },
  hideCard: () => hideCard(),
  showCard: () => { if (W.def) showCard(W); },
  get waiting() { return waiting; },
  wait: (on: boolean) => {
    waiting = !!on;
    if (!waiting) {
      sunSkip = false;
      sunSkipInfo = { active: false, until: null, reason: null, atLamp: false, _rem: 0 };
    } else {
      P.vel.x = 0;
      P.vel.z = 0;
    }
  },
  get sunSkip() { return sunSkip; },
  get sunSkipInfo() { return { active: sunSkipInfo.active, until: sunSkipInfo.until, reason: sunSkipInfo.reason, atLamp: !!sunSkipInfo.atLamp }; },
  get floorGloomT() { return floorGloomT; },
  get lastWarnLead() { return lastWarnLead; },
  lowLightWarn,
  currentDrainRate,
  canNonLampSunSkip: () => canNonLampSunSkip(true),
  get lampBeaconActive() { return lampBeaconT > 0 && lampBeacon.visible; },
  get clockT() { return clockT; },
  set clockT(v: number) { clockT = v; },
  get DAY() { return DAY; },
  get nextGoGap() { return nextGoGap(); },
  get f() { return clockT / DAY; },
  solve: (i: number, opts?: any) => {
    if (W.id !== i && !sandboxKeepsCurrent(i)) enterWorld(i, { noCard: true });
    hideCard();
    return solveLevel(K, W, opts || {});
  },
  // No-softlock check over reachable states, per trial, in sun-window buckets (src/core/reachability.ts)
  // shard {k, n}: run only legs i % n === k (parallel workers); reachMerge puts the shards back into the unsharded result
  reach: (i: number, checkpoints: Checkpoint[], shard?: ReachShard) => {
    if (W.id !== i && !sandboxKeepsCurrent(i)) enterWorld(i, { noCard: true });
    hideCard();
    const R = levelResolved(W.def?.id);
    if (!R) return null;
    const sky = { day: W.day, startF: W.startF, sun: R.sun, anti: R.antiSun };
    return checkSoftlocksReachable(W, R.spec.data, sky, checkpoints, (o) => solveLevel(K, W, o), shard);
  },
  reachMerge: (parts: ReachResult[], wallMs: number) => mergeReachShards(parts, wallMs),
  naive: (i: number) => {
    if (W.id !== i && !sandboxKeepsCurrent(i)) enterWorld(i, { noCard: true });
    hideCard();
    const g = runGreedyFoto(K, W);
    return {
      rush: {
        result: g.ok
          ? `reaches the goal with ${g.endMeter}% light`
          : `greedy bot ${g.reason} at ${g.endNode} after ${g.durationSec} s`,
      },
    };
  },
  puzzleQuality: (i: number, opts?: any) => {
    if (W.id !== i && !sandboxKeepsCurrent(i)) enterWorld(i, { noCard: true });
    hideCard();
    return qualityReport(K, W, opts || {});
  },
  levelMenu: () => toggleLevelMenu(),
  startGame: (i?: number) => startGame(i),
  get resting() { return resting; },
  findGround: (x: number, z: number, y: number) => findGround(x, z, y),
  groundAt: (x: number, z: number) => (activeTerrain ? activeTerrain.groundAt(x, z) : findGround(x, z, 1e6)),
  normalAt: (x: number, z: number) => (activeTerrain ? activeTerrain.normalAt(x, z) : { x: 0, y: 1, z: 0 }),
  get terrain() { return W.terrain || null; },
  isGo,
  get levelDoneShown() { return !($('lvlDone')?.classList.contains('hidden') ?? true); },
  levelDone: () => levelDone(),
  get W0lamps() { return W0.lamps; },
  nearestInter: () => { const it = nearestInter(); return it ? it.label() : null; },
  get tele() { return teleInfo; },
  get tendrilCreep() { return shadeTendrils.creep; },
  get readingPause() { return readingPause; },
  setForceReadingPause: (v: boolean) => { forceReadingPause = !!v; },
  showTutorialTip: () => showCurrentTutorialTip(),
  get tutorialStyle() { return promptCtrl.style; },
  setTutorialStyle: (s: TutorialStyle) => setTutorialStyle(s, false),
  get tutorialStuck() { return { t: +stuckT.toFixed(2), deaths: stuckDeaths, shown: stuckShown, cool: +stuckCool.toFixed(1), sec: STUCK_SEC }; },
  get tutorialGuideActive() { return tutGuide.active; },
  get puzzles() { return W.puzzles ? W.puzzles.getState() : null; },
  rotateMirror: (id: string | number) => {
    if (!W.puzzles) return false;
    // a number is the mirror's index in the current level (QA calls rotateMirror(0)); string ids behave as before
    if (typeof id === 'number') {
      const st = W.puzzles.getState?.() as { trials?: { mirrors?: { id?: string }[] }[] } | undefined;
      const ids: string[] = [];
      for (const tr of st?.trials || []) for (const m of tr.mirrors || []) if (m && typeof m.id === 'string') ids.push(m.id);
      if (ids[id] === undefined) return false;
      return W.puzzles.rotateMirror(ids[id]);
    }
    return W.puzzles.rotateMirror(id);
  },
  toggleShutter: (id: string) => (W.puzzles ? W.puzzles.toggleShutter(id) : false),
  get sunMotesCollected() { return sunMotesCollected; },
  get sprinting() { return physics.sprinting; },
  get orbitPattern() { return W.mechanics?.orbitPattern || 'auto'; },
  get activeOrbitPattern() { return W.mechanics?.activeOrbitPattern || 'binary'; },
  setOrbitPattern: (pat: 'auto' | 'binary' | 'figure8' | 'eclipse') => { W.mechanics?.setOrbitPattern?.(pat); },
  get deaths() { return deaths; },
  get quality() { return quality; },
  get cam() { return { yaw: physics.camYaw, pitch: physics.camPitch, dist: physics.camDist, pos: camera.position }; },
  get touchHiddenReason() { return touchHiddenReason; },
  get cardShownFull() { return cardFullCount; },
  get lastCardKind() { return lastCardKind; },
  get toastVisible() { return !($('lvlToast')?.classList.contains('hidden') ?? true); },
  toggleFps,
  get fpsStats() { return { ...fpsStats }; },
  /** live / cap per particle system (debug + capture) */
  get particles() {
    return { embers: [embers.live, embers.cap], smoke: [smoke.live, smoke.cap], ambient: [ambient.live, ambient.cap], total: embers.live + smoke.live + ambient.live };
  },
  get sandbox() { return W.sandbox ? W.sandbox.getState() : null; },
  triggerSandboxStation: (id: string | number) => (W.sandbox ? W.sandbox.triggerStation(id) : false),
  get escort() { return W.escort ? W.escort.getState() : null; },
  triggerEscort: (id: string) => (W.escort ? W.escort.trigger(id) : false),
  babylon,
};

if (CAPTURE) {
  Object.defineProperties(
    gameApi,
    Object.getOwnPropertyDescriptors({
      frame: (n = 1, draw = true) => {
        for (let i = 0; i < n; i++) update(1 / 30);
        if (draw) renderScene();
      },
      set driveYaw(v: number | null) { physics.driveYaw = v; },
      get meter() { return meter; },
      set meter(v: number) { meter = v; },
      setHint: (t: string, s?: number) => flashHint(t, s),
      rest: () => press('rest'),
      get sunF() { return updateSky().f; },
    })
  );
}

if (FAST) {
  gameApi.step = (dt = 1 / 60, n = 1) => {
    const stepDt = typeof dt === 'number' && isFinite(dt) && dt > 0 ? dt : 1 / 60;
    const count = Math.max(0, Math.floor(Number(n) || 0));
    for (let i = 0; i < count; i++) update(stepDt);
    return { steps: count, dt: stepDt, clockT, f: clockT / DAY, state };
  };
}

if (NORENDER) {
  gameApi.renderOnce = (o?: { lift?: number; look?: [number, number, number] }) => {
    syncGroundShadeField(true);
    if (o && o.lift) camera.position.y += o.lift;
    if (o && o.look) {
      camera.setTarget(new Vector3(camera.position.x + o.look[0], camera.position.y + o.look[1], camera.position.z + o.look[2]));
    }
    renderScene();
    const st = babylon.getDrawStats();
    return { calls: st.calls, tris: st.tris };
  };
}

gameApi.mechanics = {
  get info() { return W.mechanics ? W.mechanics.debug() : null; },
  evilAt: (x: number, y: number, z: number) => (W.mechanics && W.mechanics.light ? W.mechanics.light.evilAt(V3(x, y, z)) : 0),
  expAt: (x: number, y: number, z: number) => {
    const p = V3(x, y, z);
    if (nearLamp(p)) return 2;
    return Math.max(
      sunExposure(p) * (W.mechanics && W.mechanics.light ? W.mechanics.light.goodIntensity : 1),
      W.mechanics && W.mechanics.lightAt ? W.mechanics.lightAt(p, clockT) : 0,
      W.def && W.def.light ? W.def.light(W, K, p) : 0
    );
  },
  evalAt: (x: number, y: number, z: number) => {
    const p = V3(x, y, z);
    return W.mechanics && W.mechanics.light ? W.mechanics.light.evalAt(p) : { good: sunExposure(p), evil: 0 };
  },
  lightAt: (x: number, y: number, z: number, t?: number) => (W.mechanics && W.mechanics.lightAt ? W.mechanics.lightAt(V3(x, y, z), t ?? clockT) : 0),
  enabled: (id: string) => (W.mechanics && W.mechanics.enabled ? W.mechanics.enabled(id) : false),
  near: (id: string, x: number, z: number, r?: number, opts?: any) => (W.mechanics && W.mechanics.near ? W.mechanics.near(id, x, z, r, opts) : false),
  expAtTime: (x: number, z: number, t?: number, sw?: number[]) => (W.mechanics && W.mechanics.expAt ? W.mechanics.expAt(x, z, t ?? clockT, sw ?? W.sw) : null),
  makeExpAt: (w = W) => makeExpAt(w),
  get fx() { return W.mechanics ? W.mechanics.fx : null; },
  get fxKit() { return fxKit; },
  get counterSun() { return counterSunFx; },
  get evilTint() { return evilTint; },
  get audioReady() { return levelAudioReady; },
  petalAt: (x: number, y: number, z: number, t?: number) => (W.mechanics && W.mechanics.petalAt ? W.mechanics.petalAt(V3(x, y, z), t ?? clockT) : null),
  zoneAt: (x: number, y: number, z: number, t?: number, sw?: number[]) => (W.mechanics && W.mechanics.zoneAt ? W.mechanics.zoneAt(V3(x, y, z), t ?? clockT, sw ?? W.sw) : null),
  evalRate: (x: number, y: number, z: number, t?: number, sw?: number[]) => (W.mechanics && W.mechanics.evalRate ? W.mechanics.evalRate(V3(x, y, z), t ?? clockT, sw ?? W.sw) : null),
  eclipseAt: (t?: number) => (W.mechanics && W.mechanics.eclipseAt ? W.mechanics.eclipseAt(t ?? clockT) : false),
  pose: (id: string) => (W.mechanics ? W.mechanics.at(id) : null),
  get evil() { return evilSmooth; },
  get status() { return W.mechanics ? lightStatus : status; },
  get startCheck() {
    if (W.mechanics && W.mechanics.startCheck) return W.mechanics.startCheck;
    const st = W.def?.start || [0, 0, -77, 0];
    let best: LampEntry | null = null;
    let bd = Infinity;
    for (const l of W.lamps || []) {
      const d = Math.hypot(st[0] - l.pos.x, (st[1] ?? l.pos.y) - l.pos.y, st[2] - l.pos.z);
      if (d < bd) { bd = d; best = l; }
    }
    return {
      ok: bd <= 1.5 + 1e-6,
      dist: isFinite(bd) ? +bd.toFixed(3) : Infinity,
      maxDist: 1.5,
      lamp: best ? best.name : null,
      inRing: !!(best && bd < best.r),
      warned: false,
    };
  },
  evalMotion,
  orbitAt: (t?: number) => (W.mechanics && W.mechanics.orbitAt ? W.mechanics.orbitAt(t ?? clockT) : null),
  get orbit() {
    return W.mechanics && W.mechanics.orbit
      ? {
          def: W.mechanics.orbit.def,
          anti: W.mechanics.antiSun.enabled
            ? {
                k: +W.mechanics.antiSun.k.toFixed(3),
                shown: +(W.mechanics.antiSun.shown || 0).toFixed(3),
                size: +(W.mechanics.antiSun.size || 0).toFixed(3),
                mode: W.mechanics.antiSun.mode || null,
                active: W.mechanics.antiSun.active,
                parked: !!W.mechanics.antiSun.parked,
                audio: W.mechanics.antiSun.audio || null,
              }
            : null,
        }
      : null;
  },
  lowLightWarnDue,
  hookLog,
  clearHookLog,
  setAudioHooks,
  audioHooks,
  relightRimeLantern: () => (W.mechanics && W.mechanics.relightRimeLantern ? W.mechanics.relightRimeLantern() : callAudioHook('onRimeLanternRelight')),
  get triggers() { return W.mechanics ? W.mechanics.triggers : null; },
  get firedEvents() { return W.mechanics && W.mechanics.triggers ? W.mechanics.triggers.firedLog.slice() : []; },
  get prompt() { return promptCtrl.state; },
  dismissPrompt: () => promptCtrl.dismiss(),
  resetPrompts: () => promptCtrl.resetSeen(),
};

(window as any).__game = gameApi;

// Preview-only Feel Tuner (`?tune=1` or backtick). Compiled out of release builds (LUMEN_PREVIEW = false).
if (__LUMEN_PREVIEW__) {
  (gameApi as any).variant = activeVariantId();
  // Live Level 1 timing / rule values the running world uses (the variant overrides land here)
  const levelValues = () => {
    const w: any = W && W !== W0 ? W : null;
    const d: any = LEVELS[1];
    return {
      slot: activeVariantId(),
      live: !!w,
      day: w ? w.day : d.day ?? 160,
      night: w ? w.night : d.night ?? 40,
      startF: w ? w.startF : d.startF ?? 0.08,
      rules: { ...((w ? w.rules : d.rules) || {}) },
    };
  };
  (gameApi as any).variantRuntime = levelValues;
  import('./ui/feel-tuner.js')
    .then((m) =>
      m.installFeelTuner({
        variant: activeVariantId(),
        levelValues,
        respawn: () => {
          if (state !== 'play') return false;
          respawn();
          return true;
        },
        jumpToStage: (stage: 1 | 2 | 3) => {
          if (state !== 'play') return false;
          const name = ({ 1: 'Stile Lamp', 2: 'Spinegate Lamp', 3: 'Crestwatch Lamp' } as const)[stage];
          const L = lamps.find((l) => l.name === name);
          if (!L) return false;
          checkpoint = L;
          respawn();
          return true;
        },
        // Dev-only (?tune=dev buttons / ?stage=north|south): drop Foto at either end of Level 1 facing outward,
        // so the end vistas can be checked without solving the gates. Not a checkpoint; nothing else changes.
        jumpToEnd: (which: 'north' | 'south') => {
          if (state !== 'play' || W === W0 || !W.def || W.def.id !== 'first-light') return false;
          const [ox, oz] = W.def.origin || [0, 0];
          const lx = which === 'north' ? 1 : -1;
          // north: 5.5 m short of First Bloom (z 254, goal r 3.4), so it does not trigger. 248.5 rather than 246: a 3 m stone wall (z 244,
          // y 4.1-7.1) sits right behind 246 and clamped the follow camera to ~1.3 m, i.e. inside Foto (Sentinel D4).
          const lz = which === 'north' ? 248.5 : 8;
          const x = ox + lx, z = oz + lz;
          const y = W.terrain ? W.terrain.groundAt(x, z) : P.pos.y;
          P.pos.set(x, y + 0.05, z);
          P.vel.set(0, 0, 0);
          P.climbing = false;
          physics.camYaw = which === 'north' ? Math.PI : 0;
          physics.camPitch = 0.12;
          P.face = physics.camYaw - Math.PI;
          physics.updateCamera(camera, 1, 0, true); // snap: otherwise the camera glides ~250 m from the old spot and sits inside Foto for 6+ s
          return true;
        },
        applyAudio: () => {
          music.applyTuneMix();
          applySfxTune();
        },
        flashHint: (t: string, s?: number) => flashHint(t, s),
        tutorialStyle: () => promptCtrl.style,
        setTutorialStyle: (st: TutorialStyle) => setTutorialStyle(st, true),
      })
    )
    .catch((err) => console.warn('Feel Tuner failed to load', err));
}
