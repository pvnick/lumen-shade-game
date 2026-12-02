// Lumen v7 generic trigger-area, diegetic tutorial prompt, narrative event, and scripted evil-sun rise system.
// Deterministic & solver-aware: supports box/circle/polygon/rect areas and clock/or/and conditions,
// generic `onTrigger` action lists (evilSunRise, skyPreset, ambience, audio, prompt, hint, setSw),
// and CODER-L1 `def.events` narrative beats.
import { callAudioHook } from './audio-hooks.js';

const STORAGE_KEY = 'lumenSeenPrompts_v1';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SKY_PRESETS = {
  dawn:    { skyTop: 0x4a86c0, skyHor: 0xffe0c0, fog: 0xbfd8c8 },
  smudge:  { skyTop: 0x485888, skyHor: 0xd6b0c4, fog: 0xaab0be },
  dread:   { skyTop: 0x3b426c, skyHor: 0xc298b8, fog: 0x9898b0 },
  crimson: { skyTop: 0x38284e, skyHor: 0xb682b0, fog: 0x8e7c9c },
  resolve: { skyTop: 0x5280b4, skyHor: 0xf0cfa8, fog: 0xc4d4c8 },
};

function pointInPoly2D(x, z, pts) {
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

export function pointInArea(lx, lz, area) {
  if (!area) return false;
  if (Array.isArray(area) && area.length === 4 && typeof area[0] === 'number') {
    return lx >= area[0] && lx <= area[2] && lz >= area[1] && lz <= area[3];
  }
  const type = area.type || (area.r != null ? 'circle' : Array.isArray(area.points) ? 'polygon' : area.rect ? 'rect' : 'box');
  if (type === 'circle') {
    const cx = area.x ?? area.cx ?? 0, cz = area.z ?? area.cz ?? 0, r = area.r ?? area.radius ?? 3;
    return Math.hypot(lx - cx, lz - cz) <= r;
  }
  if (type === 'polygon' || type === 'poly') {
    return pointInPoly2D(lx, lz, area.points || area.polygon);
  }
  if (type === 'rect') {
    const r = area.rect || [area.x0 ?? -1, area.z0 ?? -1, area.x1 ?? 1, area.z1 ?? 1];
    return lx >= r[0] && lx <= r[2] && lz >= r[1] && lz <= r[3];
  }
  // box: centered at (x, z) with width w, depth d
  const cx = area.x ?? 0, cz = area.z ?? 0;
  const hw = (area.w ?? area.width ?? 4) * 0.5;
  const hd = (area.d ?? area.depth ?? 4) * 0.5;
  return Math.abs(lx - cx) <= hw && Math.abs(lz - cz) <= hd;
}

function loadSeenPrompts() {
  const out = new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) for (const k of arr) if (typeof k === 'string') out.add(k);
    }
  } catch (e) {}
  return out;
}

function saveSeenPrompts(set) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
  } catch (e) {}
}

export class PromptController {
  constructor(opts = {}) {
    this.isTouchFn = opts.isTouchFn || (() => false);
    this.seen = loadSeenPrompts();
    this.active = null; // { id, title, text, desktop, touch, remaining, dur, dismissed }
    this.el = null;
    this.titleEl = null;
    this.textEl = null;
    this.btnEl = null;
    this._bound = false;
  }

  bindDOM() {
    if (this._bound || typeof document === 'undefined') return;
    this._bound = true;
    this.el = document.getElementById('trigPrompt');
    this.titleEl = document.getElementById('trigPromptTitle');
    this.textEl = document.getElementById('trigPromptText');
    this.btnEl = document.getElementById('trigPromptDismiss');
    if (this.btnEl) {
      this.btnEl.addEventListener('click', e => {
        e.stopPropagation();
        this.dismiss();
      });
    }
  }

  hasSeen(key) {
    return this.seen.has(key);
  }

  markSeen(key) {
    if (!key) return;
    this.seen.add(key);
    saveSeenPrompts(this.seen);
  }

  resetSeen() {
    this.seen.clear();
    saveSeenPrompts(this.seen);
    this.clear();
  }

  show(spec, levelId = '') {
    this.bindDOM();
    const key = spec.saveKey || `${levelId}:${spec.id || spec.title || 'prompt'}`;
    const once = spec.once !== false;
    if (once && this.seen.has(key)) return false;
    const isTouch = !!this.isTouchFn();
    const desktopText = spec.desktop ?? spec.text ?? '';
    const touchText = spec.touch ?? desktopText;
    const text = isTouch ? touchText : desktopText;
    const dur = spec.dur ?? spec.duration ?? 7.5;
    this.active = {
      id: spec.id || key,
      key,
      title: spec.title || '',
      text,
      desktop: desktopText,
      touch: touchText,
      isTouch,
      remaining: dur,
      dur,
      dismissed: false,
    };
    if (once && spec.persist !== false) this.markSeen(key);
    this.render();
    return true;
  }

  dismiss() {
    if (!this.active) return false;
    this.active.dismissed = true;
    this.active = null;
    this.render();
    return true;
  }

  clear() {
    this.active = null;
    this.render();
  }

  tick(dt, hideForModal = false) {
    if (!this.active) {
      if (this.el && !this.el.classList.contains('hidden')) this.el.classList.add('hidden');
      return;
    }
    if (hideForModal) {
      if (this.el) this.el.classList.add('hidden');
      return;
    }
    const isTouch = !!this.isTouchFn();
    if (isTouch !== this.active.isTouch) {
      this.active.isTouch = isTouch;
      this.active.text = isTouch ? this.active.touch : this.active.desktop;
    }
    if (dt > 0 && this.active.remaining > 0) {
      this.active.remaining -= dt;
      if (this.active.remaining <= 0) {
        this.active = null;
      }
    }
    this.render();
  }

  render() {
    this.bindDOM();
    if (!this.el) return;
    if (!this.active) {
      this.el.classList.add('hidden');
      return;
    }
    if (this.titleEl) {
      this.titleEl.textContent = this.active.title || '';
      this.titleEl.classList.toggle('hidden', !this.active.title);
    }
    if (this.textEl) this.textEl.textContent = this.active.text;
    const fade = this.active.remaining < 0.7 ? clamp(this.active.remaining / 0.7, 0, 1) : 1;
    this.el.style.opacity = fade.toFixed(2);
    this.el.classList.remove('hidden');
  }

  get state() {
    if (!this.active) return null;
    return {
      id: this.active.id,
      title: this.active.title,
      text: this.active.text,
      desktop: this.active.desktop,
      touch: this.active.touch,
      isTouch: this.active.isTouch,
      remaining: +this.active.remaining.toFixed(2),
    };
  }
}

function evalWhen(when, ctx) {
  if (!when) return false;
  if (Array.isArray(when.or)) return when.or.some(sub => evalWhen(sub, ctx));
  if (Array.isArray(when.and)) return when.and.every(sub => evalWhen(sub, ctx));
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

function normalizeTriggerSpec(raw, idx) {
  const id = raw.id || `trig_${idx}`;
  const once = raw.once !== false;
  const area = raw.area || raw.shape || null;
  const when = raw.when || null;
  let actions = Array.isArray(raw.onTrigger) ? raw.onTrigger.slice() : [];
  if (raw.prompt || raw.desktop || raw.touch) {
    actions.push({
      type: 'prompt',
      id: raw.prompt?.id || id,
      title: raw.prompt?.title ?? raw.title ?? '',
      desktop: raw.prompt?.desktop ?? raw.desktop ?? raw.text ?? '',
      touch: raw.prompt?.touch ?? raw.touch ?? raw.desktop ?? raw.text ?? '',
      dur: raw.prompt?.dur ?? raw.dur,
      once: raw.prompt?.once ?? once,
      persist: raw.prompt?.persist ?? raw.persist,
    });
  }
  if (raw.fx) {
    const fx = raw.fx;
    if (fx.birds != null || fx.dread != null || fx.role != null) {
      actions.push({ type: 'ambience', birds: fx.birds, birdsFade: fx.birdsFade, dread: fx.dread, dreadFade: fx.dreadFade, role: fx.role });
    }
    if (fx.skyTop != null || fx.skyHor != null || fx.fog != null || fx.skyPreset) {
      actions.push({ type: 'skyPreset', preset: fx.skyPreset, skyTop: fx.skyTop, skyHor: fx.skyHor, fog: fx.fog, fadeSec: fx.skyFade ?? 2.2 });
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
      actions.push({ type: 'worldFx', bloomPulse: !!fx.bloomPulse, umbralDim: fx.umbralDim, keepCounterSunHorizon: !!fx.keepCounterSunHorizon });
    }
  }
  return { id, once, area, when, actions, marker: raw.marker || null, raw };
}

export function createTriggerSystem(K, w, origin, promptCtrl) {
  const def = w.def;
  const [OX, OZ] = origin || [0, 0];
  const { THREE } = K;

  const rawList = [];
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
  const fired = new Set();
  const firedLog = [];

  // Optional subtle in-world diegetic cairn/rune light markers for trigger prompts
  const markers = [];
  const markerGeo = new THREE.OctahedronGeometry(0.18, 0);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.72 });
  for (const tr of list) {
    if (!tr.marker) continue;
    const mx = OX + (tr.marker.x ?? tr.area?.x ?? 0);
    const mz = OZ + (tr.marker.z ?? tr.area?.z ?? 0);
    const my = tr.marker.y != null ? tr.marker.y : (w.terrain ? w.terrain.groundAt(mx, mz) : 0);
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.position.set(mx, my + 0.9, mz);
    w.group.add(m);
    markers.push({ mesh: m, baseY: my + 0.9, trId: tr.id });
  }

  // Smooth theme transition state
  const skyTarget = {
    active: false,
    skyTop: null,
    skyHor: null,
    fog: null,
    rate: 1.0,
  };
  let counterSunOverride = null; // null | 'hidden' | 'faint' | 'smudge' | 'full'
  let evilRiseState = {
    triggered: false,
    triggerT: null,
    lead: 2.75,
    telegraphed: false,
    ready: false,
    announce: true,
    keepHorizon: false,
  };

  // Detect if evil sun is gated by a scripted trigger (area or clock) so solver knows sw affects light
  const hasEvilRiseAction = list.some(tr => tr.actions.some(a => a.type === 'evilSunRise' && (a.sw != null || a.gateEvil)));
  const swTriggers = list.filter(tr => tr.actions.some(a => a.type === 'setSw' || (a.type === 'evilSunRise' && a.sw != null)));
  if (swTriggers.length && def) def.swAffectsLight = true;

  function applySkyAction(act) {
    const preset = act.preset && SKY_PRESETS[act.preset] ? SKY_PRESETS[act.preset] : null;
    const topHex = act.skyTop ?? preset?.skyTop ?? null;
    const horHex = act.skyHor ?? preset?.skyHor ?? null;
    const fogHex = act.fog ?? preset?.fog ?? null;
    if (topHex != null) skyTarget.skyTop = new THREE.Color(topHex);
    if (horHex != null) skyTarget.skyHor = new THREE.Color(horHex);
    if (fogHex != null) skyTarget.fog = new THREE.Color(fogHex);
    skyTarget.rate = 1 / Math.max(0.25, act.fadeSec ?? 2.0);
    skyTarget.active = !!(skyTarget.skyTop || skyTarget.skyHor || skyTarget.fog);
  }

  function executeActions(tr, t, hooks) {
    for (let i = 0; i < tr.actions.length; i++) {
      const a = tr.actions[i];
      if (a.type === 'prompt' || a.type === 'tutorial') {
        if (promptCtrl) promptCtrl.show(a, def.id);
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
            if (hooks && hooks.onEvilRiseTelegraph) hooks.onEvilRiseTelegraph(lead, a.text || 'Counter-Sun rising');
          }
        }
      } else if (a.type === 'worldFx') {
        if (a.keepCounterSunHorizon) evilRiseState.keepHorizon = true;
        if (a.umbralDim != null && K.v7fx && K.v7fx.umbral) {
          K.v7fx.umbral.uSwell.value = 0;
        }
      }
    }
  }

  function tick(dt, t, P, lampNear, goalReached, hooks) {
    if (!list.length) return;
    const lx = P.pos.x - OX, lz = P.pos.z - OZ;
    const f = w.day > 0 ? (t % (w.day + w.night)) / w.day : 0;
    const ctx = { lx, lz, t, f, lampNear, goalReached: !!goalReached };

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
      if (skyTarget.skyTop) w.theme.skyTop.lerp(skyTarget.skyTop, k);
      if (skyTarget.skyHor) w.theme.skyHor.lerp(skyTarget.skyHor, k);
      if (skyTarget.fog) w.theme.fog.lerp(skyTarget.fog, k);
    }

    // Bob in-world prompt markers gently and fade them out once seen
    for (let i = 0; i < markers.length; i++) {
      const mk = markers[i];
      mk.mesh.visible = !fired.has(mk.trId);
      if (mk.mesh.visible) {
        mk.mesh.rotation.y += dt * 1.4;
        mk.mesh.position.y = mk.baseY + Math.sin(t * 2.2 + i) * 0.12;
      }
    }
  }

  function onGoalReached(t, P, lampNear, hooks) {
    tick(0, t, P, lampNear, true, hooks);
  }

  // Deterministic solver hook: if entering (wx, wy, wz) at time t hits any switch-mutating trigger, return updated sw array
  function evalForSolver(wx, wy, wz, t, sw) {
    if (!swTriggers.length) return null;
    const lx = wx - OX, lz = wz - OZ;
    const f = w.day > 0 ? (t % (w.day + w.night)) / w.day : 0;
    const ctx = { lx, lz, t, f, lampNear: null, goalReached: false };
    let nextSw = null;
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

  function reset() {
    callAudioHook('l1Reset');   // First Light beds (birds, dread motif) end with the run; no-op on every other level
    fired.clear();
    firedLog.length = 0;
    skyTarget.active = false;
    skyTarget.skyTop = null;
    skyTarget.skyHor = null;
    skyTarget.fog = null;
    counterSunOverride = null;
    evilRiseState = { triggered: false, triggerT: null, lead: 2.75, telegraphed: false, ready: false, announce: true, keepHorizon: false };
    if (w.theme && def.theme) {
      w.theme.skyTop.set(def.theme.skyTop);
      w.theme.skyHor.set(def.theme.skyHor);
      w.theme.fog.set(def.theme.fog);
    }
    for (const mk of markers) mk.mesh.visible = true;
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
