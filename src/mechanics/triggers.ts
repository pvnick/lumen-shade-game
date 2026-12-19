// Lumen generic trigger-area, diegetic tutorial prompt, narrative event, and scripted evil-sun rise system.
// Deterministic & solver-aware: supports box/circle/polygon/rect areas and clock/or/and conditions,
// generic `onTrigger` action lists (evilSunRise, skyPreset, ambience, audio, prompt, hint, setSw),
// and CODER-L1 `def.events` narrative beats.

import { runHook, swSnapshot } from '../levels/define.js';
import { Color3 } from '@babylonjs/core/Maths/math';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';

import { clamp, hexToColor3 } from '../core/math.js';
import { octaVD, vdToMesh } from '../engine/geometry.js';
import { callAudioHook } from '../audio/hooks.js';
import type {
  EngineKit,
  LampEntry,
  PlayerState,
  RectXZ,
  Vec2Tuple,
  WorldInstance,
} from '../types/index.js';

const STORAGE_KEY = 'lumenSeenPrompts_v1';

interface SkyPresetColors {
  skyTop: number;
  skyHor: number;
  fog: number;
}

const SKY_PRESETS: Record<string, SkyPresetColors> = {
  dawn:    { skyTop: 0x4a86c0, skyHor: 0xffe0c0, fog: 0xbfd8c8 },
  smudge:  { skyTop: 0x485888, skyHor: 0xd6b0c4, fog: 0xaab0be },
  dread:   { skyTop: 0x3b426c, skyHor: 0xc298b8, fog: 0x9898b0 },
  crimson: { skyTop: 0x38284e, skyHor: 0xb682b0, fog: 0x8e7c9c },
  resolve: { skyTop: 0x5280b4, skyHor: 0xf0cfa8, fog: 0xc4d4c8 },
};

export interface TriggerAreaObject {
  type?: 'box' | 'circle' | 'polygon' | 'poly' | 'rect';
  x?: number;
  z?: number;
  cx?: number;
  cz?: number;
  r?: number;
  radius?: number;
  w?: number;
  width?: number;
  d?: number;
  depth?: number;
  points?: Vec2Tuple[];
  polygon?: Vec2Tuple[];
  rect?: RectXZ;
  x0?: number;
  z0?: number;
  x1?: number;
  z1?: number;
}

export type TriggerArea = RectXZ | TriggerAreaObject;

export interface TriggerWhen {
  or?: TriggerWhen[];
  and?: TriggerWhen[];
  f?: number;
  t?: number;
  zMin?: number;
  zMax?: number;
  xMin?: number;
  xMax?: number;
  area?: TriggerArea;
  lamp?: string;
  goal?: boolean;
}

export interface TriggerAction {
  type: string;
  [k: string]: any;
}

export interface TriggerMarkerSpec {
  x?: number;
  y?: number;
  z?: number;
}

export interface NormalizedTriggerSpec {
  id: string;
  once: boolean;
  area: TriggerArea | null;
  when: TriggerWhen | null;
  actions: TriggerAction[];
  marker: TriggerMarkerSpec | null;
  raw: any;
}

export interface TriggerHooks {
  onEvilRiseTelegraph?: (lead: number, text: string) => void;
  [k: string]: any;
}

export type CounterSunOverrideMode = null | 'hidden' | 'faint' | 'smudge' | 'full' | string;

export interface EvilRiseState {
  triggered: boolean;
  triggerT: number | null;
  lead: number;
  telegraphed: boolean;
  ready: boolean;
  announce: boolean;
  keepHorizon: boolean;
}

export interface FiredTriggerLogEntry {
  id: string;
  t: number;
  f: number;
}

export interface TriggerSystem {
  list: NormalizedTriggerSpec[];
  fired: Set<string>;
  firedLog: FiredTriggerLogEntry[];
  hasEvilRiseAction: boolean;
  readonly counterSunOverride: CounterSunOverrideMode;
  readonly evilRiseState: EvilRiseState;
  tick: (
    dt: number,
    t: number,
    P: Pick<PlayerState, 'pos'>,
    lampNear: LampEntry | null,
    goalReached?: boolean,
    hooks?: TriggerHooks | null
  ) => void;
  onGoalReached: (
    t: number,
    P: Pick<PlayerState, 'pos'>,
    lampNear: LampEntry | null,
    hooks?: TriggerHooks | null
  ) => void;
  evalForSolver: (wx: number, wy: number, wz: number, t: number, sw: number[]) => number[] | null;
  reset: () => void;
}

export interface PromptControllerOptions {
  isTouchFn?: () => boolean;
  /** Derives touch copy from desktop copy when a prompt has no explicit `touch` text. */
  touchRewriteFn?: (text: string) => string;
}

export interface PromptSpec {
  id?: string;
  saveKey?: string;
  title?: string;
  body?: string;
  text?: string;
  desktop?: string;
  touch?: string;
  tone?: 'info' | 'warn' | 'burn' | 'good';
  dur?: number;
  duration?: number;
  once?: boolean;
  persist?: boolean;
  /** One-line version for the non-modal tutorial styles (derived from the body when absent). */
  short?: string;
  /** Level-local [lx, lz] spot the hint teaches (style a places the hint there, style b draws its guide there). */
  at?: [number, number];
  /** Style b "teach by showing" demo: a ghost orb walks / jumps / uses from `from` to `at`. */
  demo?: { kind: 'walk' | 'jump' | 'use' | 'beacon'; from?: [number, number] };
}

/** Non-modal tutorial presentation (Paul's phone pass): a in-world hints, b show + subtitle, c minimal stuck-only. */
export type TutorialStyle = 'a' | 'b' | 'c';
export const TUTORIAL_STYLES: { id: TutorialStyle; name: string }[] = [
  { id: 'a', name: 'In-world hints (fade near the spot)' },
  { id: 'b', name: 'Show me (glowing guide + subtitle)' },
  { id: 'c', name: 'Minimal (one line only when stuck)' },
];
export const DEFAULT_TUTORIAL_STYLE: TutorialStyle = 'a';

/** Strip markup and keep the first sentence (max ~110 chars) as the one-line hint. */
export function shortHint(text: string): string {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  let cut = t.length;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if ((ch === '!' || ch === '.' || ch === '?') && (i + 1 >= t.length || t[i + 1] === ' ') && i > 12) { cut = i + 1; break; }
  }
  let out = t.slice(0, cut);
  if (out.length > 120) out = out.slice(0, 117).replace(/\s+\S*$/, '') + '…';
  // an unbalanced ** or ` after the cut would leak raw markup
  if ((out.match(/\*\*/g) || []).length % 2) out = out.replace(/\*\*(?!.*\*\*)/, '');
  if ((out.match(/`/g) || []).length % 2) out = out.replace(/`(?!.*`)/, '');
  return out;
}

export interface PromptActiveState {
  id: string;
  key: string;
  title: string;
  text: string;
  desktop: string;
  touch: string;
  tone: 'info' | 'warn' | 'burn' | 'good';
  isTouch: boolean;
  remaining: number;
  dur: number;
  dismissed: boolean;
  short: string;
  shortDesktop: string;
  shortTouch: string;
  at: [number, number] | null;
  demo: PromptSpec['demo'] | null;
  style: TutorialStyle;
}

export interface PromptStateSnapshot {
  id: string;
  title: string;
  text: string;
  desktop: string;
  touch: string;
  tone: 'info' | 'warn' | 'burn' | 'good';
  isTouch: boolean;
  remaining: number;
  short: string;
  at: [number, number] | null;
  demo: PromptSpec['demo'] | null;
  style: TutorialStyle;
  /** always false: tutorial hints never pause play (kept for older tooling) */
  readPaused: boolean;
}

interface TriggerEvalContext {
  lx: number;
  lz: number;
  t: number;
  f: number;
  lampNear: LampEntry | null;
  goalReached: boolean;
}

interface TriggerMarkerEntry {
  mesh: Mesh;
  baseY: number;
  trId: string;
}

function toColor3(val: Color3 | number | string): Color3 {
  if (val instanceof Color3) return val.clone();
  if (typeof val === 'string') {
    if (val.startsWith('#')) return Color3.FromHexString(val);
    if (val.startsWith('0x') || val.startsWith('0X')) return hexToColor3(parseInt(val, 16));
    return Color3.FromHexString('#' + val);
  }
  return hexToColor3(val);
}

function ensureThemeColor(theme: Record<string, any>, key: 'skyTop' | 'skyHor' | 'fog'): Color3 | null {
  const cur = theme[key];
  if (cur == null) return null;
  if (cur instanceof Color3) return cur;
  const c = toColor3(cur);
  theme[key] = c;
  return c;
}

function setThemeColor(
  theme: Record<string, any>,
  key: 'skyTop' | 'skyHor' | 'fog',
  val: Color3 | number | string | null | undefined
): void {
  if (val == null) return;
  const src = toColor3(val);
  const cur = theme[key];
  if (cur instanceof Color3) {
    cur.copyFrom(src);
  } else {
    theme[key] = src;
  }
}

function pointInPoly2D(x: number, z: number, pts?: Vec2Tuple[] | null): boolean {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1];
    const xj = pts[j][0], zj = pts[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

export function pointInArea(lx: number, lz: number, area?: TriggerArea | null): boolean {
  if (!area) return false;
  if (Array.isArray(area) && area.length === 4 && typeof area[0] === 'number') {
    return lx >= area[0] && lx <= area[2] && lz >= area[1] && lz <= area[3];
  }
  const a = area as TriggerAreaObject;
  const type = a.type || (a.r != null ? 'circle' : Array.isArray(a.points) ? 'polygon' : a.rect ? 'rect' : 'box');
  if (type === 'circle') {
    const cx = a.x ?? a.cx ?? 0, cz = a.z ?? a.cz ?? 0, r = a.r ?? a.radius ?? 3;
    return Math.hypot(lx - cx, lz - cz) <= r;
  }
  if (type === 'polygon' || type === 'poly') {
    return pointInPoly2D(lx, lz, a.points || a.polygon);
  }
  if (type === 'rect') {
    const r = a.rect || [a.x0 ?? -1, a.z0 ?? -1, a.x1 ?? 1, a.z1 ?? 1];
    return lx >= r[0] && lx <= r[2] && lz >= r[1] && lz <= r[3];
  }
  // box: centered at (x, z) with width w, depth d
  const cx = a.x ?? 0, cz = a.z ?? 0;
  const hw = (a.w ?? a.width ?? 4) * 0.5;
  const hd = (a.d ?? a.depth ?? 4) * 0.5;
  return Math.abs(lx - cx) <= hw && Math.abs(lz - cz) <= hd;
}

function loadSeenPrompts(): Set<string> {
  const out = new Set<string>();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (const k of arr) {
          if (typeof k === 'string') {
            out.add(k.startsWith('v7-first-light:') ? 'first-light:' + k.slice('v7-first-light:'.length) : k);
          }
        }
      }
    }
  } catch {
    // ignore storage access errors
  }
  return out;
}

function saveSeenPrompts(set: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage access errors
  }
}

export class PromptController {
  isTouchFn: () => boolean;
  touchRewriteFn: (text: string) => string;
  seen: Set<string>;
  active: PromptActiveState | null;
  /** a: in-world hint near the spot · b: glowing guide + bottom subtitle · c: minimal, only when stuck */
  style: TutorialStyle;
  el: HTMLElement | null;
  hintEl: HTMLElement | null;
  subEl: HTMLElement | null;
  stuckEl: HTMLElement | null;
  _bound: boolean;

  constructor(opts: PromptControllerOptions = {}) {
    this.isTouchFn = opts.isTouchFn || (() => false);
    this.touchRewriteFn = opts.touchRewriteFn || ((t) => t);
    this.seen = loadSeenPrompts();
    this.active = null;
    this.style = DEFAULT_TUTORIAL_STYLE;
    this.el = null;
    this.hintEl = null;
    this.subEl = null;
    this.stuckEl = null;
    this._bound = false;
  }

  bindDOM(): void {
    if (this._bound || typeof document === 'undefined') return;
    this._bound = true;
    this.hintEl = document.getElementById('tutHint');
    this.subEl = document.getElementById('tutSub');
    this.stuckEl = document.getElementById('tutStuck');
    this.el = this.hintEl;
  }

  setStyle(style: TutorialStyle): void {
    if (style !== 'a' && style !== 'b' && style !== 'c') return;
    this.style = style;
    if (this.active) this.active.style = style;
    this.render();
  }

  hasSeen(key: string): boolean {
    return this.seen.has(key);
  }

  markSeen(key: string): void {
    if (!key) return;
    this.seen.add(key);
    saveSeenPrompts(this.seen);
  }

  resetSeen(): void {
    this.seen.clear();
    saveSeenPrompts(this.seen);
    this.clear();
  }

  /** Style c only shows hints flagged `stuck` (or a manual re-read); a and b show every zone / coach hint. */
  show(spec: PromptSpec & { stuck?: boolean; manual?: boolean }, levelId = ''): boolean {
    this.bindDOM();
    const key = spec.saveKey || `${levelId}:${spec.id || spec.title || 'prompt'}`;
    const once = spec.once !== false;
    const persist = spec.persist === true;
    if (once && persist && this.seen.has(key)) return false;
    if (this.style === 'c' && !spec.stuck && !spec.manual) return false;
    const isTouch = !!this.isTouchFn();
    const desktopText = spec.desktop ?? spec.text ?? spec.body ?? '';
    const touchText = spec.touch ?? this.touchRewriteFn(desktopText);
    const text = isTouch ? touchText : desktopText;
    const shortDesktop = spec.short || shortHint(desktopText);
    const shortTouch = this.touchRewriteFn(shortDesktop);
    const full = spec.dur ?? spec.duration ?? 11.5;
    // short, self-fading hints: no reading pause, nothing to dismiss
    const dur = this.style === 'c' ? 7 : Math.min(full, this.style === 'a' ? 7.5 : 6.5);
    const tone = spec.tone || 'info';
    this.active = {
      id: spec.id || key,
      key,
      title: spec.title || '',
      text,
      desktop: desktopText,
      touch: touchText,
      tone,
      isTouch,
      remaining: dur,
      dur,
      dismissed: false,
      short: isTouch ? shortTouch : shortDesktop,
      shortDesktop,
      shortTouch,
      at: spec.at || null,
      demo: spec.demo || null,
      style: this.style,
    };
    if (once && persist) this.markSeen(key);
    this.render();
    return true;
  }

  dismiss(): boolean {
    if (!this.active) return false;
    this.active.dismissed = true;
    this.active = null;
    this.render();
    return true;
  }

  clear(): void {
    this.active = null;
    this.render();
  }

  /** Countdown always runs: tutorial hints never freeze time (the old Safe Reading Pause is gone). */
  tick(dt: number, hideForModal = false, _pausedForRead = false): void {
    if (!this.active) {
      this.render();
      return;
    }
    if (hideForModal) {
      for (const e of [this.hintEl, this.subEl, this.stuckEl]) if (e) e.classList.add('hidden');
      return;
    }
    const isTouch = !!this.isTouchFn();
    if (isTouch !== this.active.isTouch) {
      this.active.isTouch = isTouch;
      this.active.text = isTouch ? this.active.touch : this.active.desktop;
      this.active.short = isTouch ? this.active.shortTouch : this.active.shortDesktop;
    }
    if (dt > 0 && this.active.remaining > 0) {
      this.active.remaining -= dt;
      if (this.active.remaining <= 0) this.active = null;
    }
    this.render();
  }

  render(): void {
    this.bindDOM();
    const a = this.active;
    const target = !a ? null : a.style === 'a' ? this.hintEl : a.style === 'b' ? this.subEl : this.stuckEl;
    for (const e of [this.hintEl, this.subEl, this.stuckEl]) {
      if (e && e !== target) {
        e.classList.add('hidden');
        e.dataset.id = '';
      }
    }
    if (!a || !target) return;
    // Render safe escaped inline keycaps (`Key`) and **emphasis**
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = esc(a.short).replace(/`([^`]+)`/g, '<kbd>$1</kbd>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    if (target.dataset.id !== a.id || target.dataset.html !== html) {
      target.innerHTML = html;
      target.dataset.id = a.id;
      target.dataset.html = html;
    }
    target.dataset.tone = a.tone || 'info';
    const age = a.dur - a.remaining;
    const fade = Math.min(clamp(age / 0.35, 0, 1), clamp(a.remaining / 1.1, 0, 1));
    target.style.opacity = fade.toFixed(2);
    target.classList.remove('hidden');
  }

  get state(): PromptStateSnapshot | null {
    if (!this.active) return null;
    return {
      id: this.active.id,
      title: this.active.title,
      text: this.active.text,
      desktop: this.active.desktop,
      touch: this.active.touch,
      tone: this.active.tone,
      isTouch: this.active.isTouch,
      remaining: +this.active.remaining.toFixed(2),
      short: this.active.short,
      at: this.active.at,
      demo: this.active.demo,
      style: this.active.style,
      readPaused: false,
    };
  }
}

function evalWhen(when: TriggerWhen | null | undefined, ctx: TriggerEvalContext): boolean {
  if (!when) return false;
  if (Array.isArray(when.or)) return when.or.some((sub) => evalWhen(sub, ctx));
  if (Array.isArray(when.and)) return when.and.every((sub) => evalWhen(sub, ctx));
  let matched = false;
  if (when.f != null) {
    matched = true;
    if (ctx.f < when.f) return false;
  }
  if (when.t != null) {
    matched = true;
    if (ctx.t < when.t) return false;
  }
  if (when.zMin != null) {
    matched = true;
    if (ctx.lz < when.zMin) return false;
  }
  if (when.zMax != null) {
    matched = true;
    if (ctx.lz > when.zMax) return false;
  }
  if (when.xMin != null) {
    matched = true;
    if (ctx.lx < when.xMin) return false;
  }
  if (when.xMax != null) {
    matched = true;
    if (ctx.lx > when.xMax) return false;
  }
  if (when.area) {
    matched = true;
    if (!pointInArea(ctx.lx, ctx.lz, when.area)) return false;
  }
  if (when.lamp) {
    matched = true;
    if (!ctx.lampNear || ctx.lampNear.name !== when.lamp) return false;
  }
  if (when.goal) {
    matched = true;
    if (!ctx.goalReached) return false;
  }
  return matched;
}

function normalizeTriggerSpec(raw: any, idx: number): NormalizedTriggerSpec {
  const id = raw.id || `trig_${idx}`;
  const once = raw.once !== false;
  const area = raw.area || raw.shape || null;
  const when = raw.when || null;
  const actions: TriggerAction[] = Array.isArray(raw.onTrigger) ? raw.onTrigger.slice() : [];
  if (raw.prompt || raw.desktop || raw.touch) {
    const pText = raw.prompt?.desktop ?? raw.prompt?.text ?? raw.prompt?.body ?? raw.desktop ?? raw.text ?? raw.body ?? '';
    actions.push({
      type: 'prompt',
      id: raw.prompt?.id || id,
      title: raw.prompt?.title ?? raw.title ?? '',
      desktop: pText,
      // no explicit touch copy: leave undefined so PromptController derives it (touchRewriteFn)
      touch: raw.prompt?.touch ?? raw.touch,
      tone: raw.prompt?.tone ?? raw.tone ?? 'info',
      dur: raw.prompt?.dur ?? raw.prompt?.duration ?? raw.dur ?? 11.5,
      once: raw.prompt?.once ?? once,
      persist: raw.prompt?.persist ?? raw.persist ?? false,
      short: raw.prompt?.short,
      at: raw.prompt?.at,
      demo: raw.prompt?.demo,
    });
  }
  if (raw.fx) {
    const fx = raw.fx;
    if (fx.birds != null || fx.dread != null || fx.role != null) {
      actions.push({
        type: 'ambience',
        birds: fx.birds,
        birdsFade: fx.birdsFade,
        dread: fx.dread,
        dreadFade: fx.dreadFade,
        role: fx.role,
      });
    }
    if (fx.skyTop != null || fx.skyHor != null || fx.fog != null || fx.skyPreset) {
      actions.push({
        type: 'skyPreset',
        preset: fx.skyPreset,
        skyTop: fx.skyTop,
        skyHor: fx.skyHor,
        fog: fx.fog,
        fadeSec: fx.skyFade ?? 2.2,
      });
    }
    if (fx.counterSunMode != null || fx.evilSunRise) {
      actions.push({
        type: 'evilSunRise',
        counterSunMode: fx.counterSunMode,
        announce: fx.announce,
        lead: fx.lead ?? 2.75,
        activate: fx.evilSunRise === true || fx.counterSunMode === 'full' || fx.counterSunMode === 'smudge',
      });
    }
    if (fx.audio) {
      actions.push({ type: 'audio', hook: fx.audio, args: fx.audioArgs || [] });
    }
    if (fx.bloomPulse || fx.umbralDim != null || fx.keepCounterSunHorizon) {
      actions.push({
        type: 'worldFx',
        bloomPulse: !!fx.bloomPulse,
        umbralDim: fx.umbralDim,
        keepCounterSunHorizon: !!fx.keepCounterSunHorizon,
      });
    }
  }
  return { id, once, area, when, actions, marker: raw.marker || null, raw };
}

export function createTriggerSystem(
  K: EngineKit,
  w: WorldInstance,
  origin?: Vec2Tuple | null,
  promptCtrl?: PromptController | null
): TriggerSystem {
  const def = w.def || ({} as any);
  const [OX, OZ] = origin || [0, 0];

  const rawList: any[] = [];
  if (Array.isArray(def.triggers)) {
    for (const tr of def.triggers) rawList.push(tr);
  }
  // CODER-L1 def.events narrative beats (distinguished from legacy sundial { f, text } events by having `when` or `fx` or `onTrigger`)
  if (Array.isArray(def.events)) {
    for (const ev of def.events) {
      if (ev && (ev.when || ev.fx || ev.onTrigger || ev.area)) rawList.push(ev);
    }
  }

  const list = rawList.map((r, i) => normalizeTriggerSpec(r, i));
  const fired = new Set<string>();
  const firedLog: FiredTriggerLogEntry[] = [];

  // Optional subtle in-world diegetic cairn/rune light markers for trigger prompts
  const markers: TriggerMarkerEntry[] = [];
  const hasMarkers = list.some((tr) => !!tr.marker);
  if (hasMarkers && K?.scene) {
    const scene = K.scene;
    const markerRoot = new TransformNode('trigMarkers', scene);
    if (w.group) markerRoot.parent = w.group;

    const markerVD = octaVD(0.18);
    const markerMat = new StandardMaterial('trigMarkerMat', scene);
    markerMat.disableLighting = true;
    markerMat.diffuseColor = Color3.Black();
    markerMat.specularColor = Color3.Black();
    markerMat.emissiveColor = hexToColor3(0xffe49e);
    markerMat.alpha = 0.72;

    for (const tr of list) {
      if (!tr.marker) continue;
      const areaObj = tr.area && !Array.isArray(tr.area) ? (tr.area as TriggerAreaObject) : null;
      const mx = OX + (tr.marker.x ?? areaObj?.x ?? 0);
      const mz = OZ + (tr.marker.z ?? areaObj?.z ?? 0);
      const my = tr.marker.y != null ? tr.marker.y : (w.terrain ? w.terrain.groundAt(mx, mz) : 0);
      const m = vdToMesh(`trigMarker_${tr.id}`, markerVD, markerMat, scene);
      m.position.set(mx, my + 0.9, mz);
      m.parent = markerRoot;
      markers.push({ mesh: m, baseY: my + 0.9, trId: tr.id });
    }
  }

  // Smooth theme transition state
  const skyTarget: {
    active: boolean;
    skyTop: Color3 | null;
    skyHor: Color3 | null;
    fog: Color3 | null;
    rate: number;
  } = {
    active: false,
    skyTop: null,
    skyHor: null,
    fog: null,
    rate: 1.0,
  };
  let counterSunOverride: CounterSunOverrideMode = null; // null | 'hidden' | 'faint' | 'smudge' | 'full'
  let evilRiseState: EvilRiseState = {
    triggered: false,
    triggerT: null,
    lead: 2.75,
    telegraphed: false,
    ready: false,
    announce: true,
    keepHorizon: false,
  };

  // Detect if evil sun is gated by a scripted trigger (area or clock) so solver knows sw affects light
  const hasEvilRiseAction = list.some((tr) =>
    tr.actions.some((a) => a.type === 'evilSunRise' && (a.sw != null || a.gateEvil))
  );
  const swTriggers = list.filter((tr) =>
    tr.actions.some((a) => a.type === 'setSw' || (a.type === 'evilSunRise' && a.sw != null))
  );
  if (swTriggers.length && w.def) w.def.swAffectsLight = true;

  function applySkyAction(act: TriggerAction): void {
    const preset = act.preset && SKY_PRESETS[act.preset] ? SKY_PRESETS[act.preset] : null;
    const topHex = act.skyTop ?? preset?.skyTop ?? null;
    const horHex = act.skyHor ?? preset?.skyHor ?? null;
    const fogHex = act.fog ?? preset?.fog ?? null;
    if (topHex != null) skyTarget.skyTop = toColor3(topHex);
    if (horHex != null) skyTarget.skyHor = toColor3(horHex);
    if (fogHex != null) skyTarget.fog = toColor3(fogHex);
    skyTarget.rate = 1 / Math.max(0.25, act.fadeSec ?? 2.0);
    skyTarget.active = !!(skyTarget.skyTop || skyTarget.skyHor || skyTarget.fog);
  }

  function executeActions(tr: NormalizedTriggerSpec, t: number, hooks?: TriggerHooks | null): void {
    for (let i = 0; i < tr.actions.length; i++) {
      const a = tr.actions[i];
      if (a.type === 'prompt' || a.type === 'tutorial') {
        if (promptCtrl) promptCtrl.show(a as PromptSpec, def.id);
      } else if (a.type === 'hint') {
        if (K.flashHint && a.text) K.flashHint(a.text, a.dur ?? 3.5);
      } else if (a.type === 'setSw') {
        if (a.sw != null) {
          if (!w.sw) w.sw = [];
          w.sw[a.sw] = a.v ?? 1;
        }
      } else if (a.type === 'ambience') {
        if (a.birds != null) callAudioHook('setAmbienceGain', a.birds, a.birdsFade ?? 1.5);
        if (a.dread != null) callAudioHook('setDreadMotif', a.dread, a.dreadFade ?? 2.0);
        if (a.role != null) callAudioHook('setRoomRole', a.role);
      } else if (a.type === 'skyPreset') {
        applySkyAction(a);
      } else if (a.type === 'audio') {
        if (a.hook) callAudioHook(a.hook, ...(a.args || []));
        if (a.sfx && K.sfx) K.sfx(a.sfx);
      } else if (a.type === 'evilSunRise') {
        if (a.counterSunMode != null) counterSunOverride = a.counterSunMode;
        if (a.sw != null) {
          if (!w.sw) w.sw = [];
          w.sw[a.sw] = a.v ?? 1;
        }
        if (a.activate !== false) {
          const lead = clamp(a.lead ?? 2.75, 0.1, 6);
          const announce = a.announce !== false;
          if (!evilRiseState.triggered) {
            evilRiseState.triggered = true;
            evilRiseState.triggerT = t;
            evilRiseState.lead = lead;
            evilRiseState.announce = announce;
            evilRiseState.ready = !announce;
          }
          if (announce && !evilRiseState.telegraphed) {
            evilRiseState.telegraphed = true;
            if (hooks && hooks.onEvilRiseTelegraph) {
              hooks.onEvilRiseTelegraph(lead, a.text || 'Counter-Sun rising');
            }
          }
        }
      } else if (a.type === 'worldFx') {
        if (a.keepCounterSunHorizon) evilRiseState.keepHorizon = true;
        if (a.umbralDim != null && K.fxKit && K.fxKit.umbral && K.fxKit.umbral.uSwell) {
          K.fxKit.umbral.uSwell.value = 0;
        }
      }
    }
  }

  function tick(
    dt: number,
    t: number,
    P: Pick<PlayerState, 'pos'>,
    lampNear: LampEntry | null,
    goalReached = false,
    hooks?: TriggerHooks | null
  ): void {
    if (!list.length) return;
    const lx = P.pos.x - OX, lz = P.pos.z - OZ;
    const f = w.day > 0 ? (t % (w.day + w.night)) / w.day : 0;
    const ctx: TriggerEvalContext = { lx, lz, t, f, lampNear, goalReached: !!goalReached };

    for (let i = 0; i < list.length; i++) {
      const tr = list[i];
      if (tr.once && fired.has(tr.id)) continue;
      let hit = false;
      if (tr.area && pointInArea(lx, lz, tr.area)) hit = true;
      if (!hit && tr.when && evalWhen(tr.when, ctx)) hit = true;
      if (!hit) continue;
      fired.add(tr.id);
      firedLog.push({ id: tr.id, t: +t.toFixed(2), f: +f.toFixed(3) });
      executeActions(tr, t, hooks);
      if (w.def && w.def.id) runHook(w.def.id, 'onSkyEvent', tr.id, { levelId: w.def.id, t, sw: swSnapshot(w.sw) });
    }

    // Advance evil-sun rise telegraph timer (2.5-3s lead -> ready)
    if (evilRiseState.triggered && !evilRiseState.ready && evilRiseState.triggerT != null) {
      if (t - evilRiseState.triggerT >= evilRiseState.lead) {
        evilRiseState.ready = true;
      }
    }

    // Smoothly interpolate theme colors when a skyPreset action fired
    if (skyTarget.active && w.theme && dt > 0) {
      const k = Math.min(1, dt * skyTarget.rate);
      if (skyTarget.skyTop) {
        const cur = ensureThemeColor(w.theme, 'skyTop');
        if (cur) Color3.LerpToRef(cur, skyTarget.skyTop, k, cur);
      }
      if (skyTarget.skyHor) {
        const cur = ensureThemeColor(w.theme, 'skyHor');
        if (cur) Color3.LerpToRef(cur, skyTarget.skyHor, k, cur);
      }
      if (skyTarget.fog) {
        const cur = ensureThemeColor(w.theme, 'fog');
        if (cur) Color3.LerpToRef(cur, skyTarget.fog, k, cur);
      }
    }

    // Bob in-world prompt markers gently and hide them once triggered
    for (let i = 0; i < markers.length; i++) {
      const mk = markers[i];
      const vis = !fired.has(mk.trId);
      mk.mesh.setEnabled(vis);
      if (vis) {
        mk.mesh.rotation.y += dt * 1.4;
        mk.mesh.position.y = mk.baseY + Math.sin(t * 2.2 + i) * 0.12;
      }
    }
  }

  function onGoalReached(
    t: number,
    P: Pick<PlayerState, 'pos'>,
    lampNear: LampEntry | null,
    hooks?: TriggerHooks | null
  ): void {
    tick(0, t, P, lampNear, true, hooks);
  }

  // Deterministic solver hook: if entering (wx, wy, wz) at time t hits any switch-mutating trigger, return updated sw array
  function evalForSolver(wx: number, _wy: number, wz: number, t: number, sw: number[]): number[] | null {
    if (!swTriggers.length) return null;
    const lx = wx - OX, lz = wz - OZ;
    const f = w.day > 0 ? (t % (w.day + w.night)) / w.day : 0;
    const ctx: TriggerEvalContext = { lx, lz, t, f, lampNear: null, goalReached: false };
    let nextSw: number[] | null = null;
    for (let i = 0; i < swTriggers.length; i++) {
      const tr = swTriggers[i];
      let hit = false;
      if (tr.area && pointInArea(lx, lz, tr.area)) hit = true;
      if (!hit && tr.when && evalWhen(tr.when, ctx)) hit = true;
      if (!hit) continue;
      for (let j = 0; j < tr.actions.length; j++) {
        const a = tr.actions[j];
        if ((a.type === 'setSw' || a.type === 'evilSunRise') && a.sw != null) {
          const val = a.v ?? 1;
          const cur = nextSw || sw;
          if (cur[a.sw] !== val) {
            if (!nextSw) nextSw = sw.slice();
            nextSw[a.sw] = val;
          }
        }
      }
    }
    return nextSw;
  }

  function reset(): void {
    callAudioHook('l1Reset'); // First Light beds (birds, dread motif) end with the run; no-op on every other level
    fired.clear();
    firedLog.length = 0;
    skyTarget.active = false;
    skyTarget.skyTop = null;
    skyTarget.skyHor = null;
    skyTarget.fog = null;
    counterSunOverride = null;
    evilRiseState = {
      triggered: false,
      triggerT: null,
      lead: 2.75,
      telegraphed: false,
      ready: false,
      announce: true,
      keepHorizon: false,
    };
    if (w.theme && def.theme) {
      setThemeColor(w.theme, 'skyTop', def.theme.skyTop);
      setThemeColor(w.theme, 'skyHor', def.theme.skyHor);
      setThemeColor(w.theme, 'fog', def.theme.fog);
    }
    for (const mk of markers) mk.mesh.setEnabled(true);
  }

  return {
    list,
    fired,
    firedLog,
    hasEvilRiseAction,
    get counterSunOverride() { return counterSunOverride; },
    get evilRiseState() { return evilRiseState; },
    tick,
    onGoalReached,
    evalForSolver,
    reset,
  };
}
