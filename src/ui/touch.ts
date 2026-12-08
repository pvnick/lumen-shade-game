// Lumen mobile/touch input layer, hint rewriting, audio unlock, and mobile graphics helpers.

import type { QualityTier } from '../types/index.js';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

export function detectTouch(): boolean {
  return !!(
    (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    (typeof window !== 'undefined' && 'ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)
  );
}

export function preferMobileGraphics(): boolean {
  if (detectTouch()) return true;
  if (typeof navigator !== 'undefined') {
    if (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) return true;
    if ((navigator as any).deviceMemory > 0 && (navigator as any).deviceMemory <= 4) return true;
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')) return true;
  }
  return false;
}

export function defaultQuality(params: URLSearchParams | null, storedQ: string | null): QualityTier {
  const q = params && typeof params.get === 'function' ? params.get('q') : null;
  const v = q || storedQ || (preferMobileGraphics() ? 'mobile' : 'high');
  return (v === 'high' || v === 'low' || v === 'mobile' ? v : 'high') as QualityTier;
}

export const QUALITY_CYCLE: readonly QualityTier[] = ['high', 'mobile', 'low'];

export function nextQuality(q: QualityTier): QualityTier {
  const i = QUALITY_CYCLE.indexOf(q);
  return QUALITY_CYCLE[(i < 0 ? 0 : i + 1) % QUALITY_CYCLE.length];
}

export function qualityLabel(q: QualityTier, isTouch: boolean): string {
  const name = q === 'high' ? 'High' : q === 'low' ? 'Low' : 'Mobile';
  return isTouch ? `Graphics: ${name} (tap Gfx to switch)` : `Graphics: ${name} (Q to switch)`;
}

/**
 * Rewrites desktop control copy (markdown backticks, <kbd>, or plain text) into touch wording:
 * WASD -> Stick, Mouse -> Drag, Space -> Jump, C / Right-Click -> Dash, F -> Use, E -> Rest, Esc -> ×, H -> tap the objective.
 * Pure and idempotent; callers decide when touch copy applies (Sentinel v8.0.0 #2/#3).
 */
export function touchifyText(text: string): string {
  if (!text || typeof text !== 'string') return text;
  const K = (re: string) => new RegExp('(`|<kbd>)' + re + '(`|</kbd>)', 'g');
  return text
    .replace(/Move with `W A S D` and look with \*\*Mouse\*\*/g, 'Move with the **Stick** and look by **dragging** the screen')
    .replace(/Walk north \(<kbd>WASD<\/kbd>\)/g, 'Walk north (<kbd>Stick</kbd>)')
    .replace(K('W A S D'), '$1Stick$2')
    .replace(K('WASD'), '$1Stick$2')
    .replace(/\bW A S D\b|\bWASD\b/g, 'the Stick')
    .replace(/\*\*Mouse\*\*/g, '**Drag**')
    // Dash: drop the key hint after the word Dash, then map the remaining key references
    .replace(/(\*\*)?(Luminous )?Dash(\*\*)? ?\((`|<kbd>)?C(`|<\/kbd>)?\)/g, (_m, b1 = '', l = '', b2 = '') => `${b1}${l}Dash${b2}`)
    .replace(/Dash `C`/g, 'Dash')
    .replace(/(`|<kbd>)C(`|<\/kbd>) ?(\/|or) ?(`|<kbd>)Right-Click(`|<\/kbd>)/g, '$1Dash$2')
    .replace(/\bC \/ Right-Click\b/g, 'Dash')
    .replace(K('Right-Click'), '$1Dash$2')
    .replace(K('C'), '$1Dash$2')
    .replace(/\(C\)/g, '(Dash)')
    .replace(/\bC dash\b/g, 'Dash')
    .replace(/Jump \((`|<kbd>)Space(`|<\/kbd>)\)/g, 'Jump')
    .replace(K('Space'), '$1Jump$2')
    .replace(/\(Space\)/g, '(Jump)')
    .replace(K('F'), '$1Use$2')
    .replace(K('E'), '$1Rest$2')
    .replace(/\(E\)/g, '(Rest)')
    .replace(/(?:press|tap) (`|<kbd>)Esc(`|<\/kbd>)/gi, 'tap ×')
    .replace(K('Esc'), '×')
    .replace(K('H'), 'tap the objective')
    .replace(/\b(P|p)ress (`|<kbd>|\*\*)?(Use|Rest|Jump|Dash|Stick|Next)\b/g, (_m, p, o = '', w) => `${p === 'P' ? 'T' : 't'}ap ${o}${w}`);
}

export function controlLabels(tp = touch.isTouch) {
  return tp
    ? { touch: true, act: 'Tap', actL: 'tap', rest: 'Rest', use: 'Use', next: 'Next' }
    : { touch: false, act: 'Press', actL: 'press', rest: 'E', use: 'F', next: 'Enter' };
}

export const MOBILE_PRESET = {
  pixelRatioCap: 1,
  shadowMap: 1024,
  softShadows: false,
  bloom: { strength: 0.24, radius: 0.35, threshold: 1.2 },
  composer: true,
  rtSamples: 0,
  fogPlanes: false,
  grassFraction: 0.35,
  mossNormalScale: 0.4,
  exposure: 1.0,
  antialias: false,
};

/** Caps normal/bump texture level on moss materials for Mobile/Low tiers in Babylon.js. */
export function applyMossSafety(root: TransformNode | null, quality: QualityTier, tex: Record<string, any> | null): void {
  if (!root || !tex || quality === 'high') return;
  const s = MOBILE_PRESET.mossNormalScale;
  const meshes = root.getChildMeshes(false);
  for (const m of meshes) {
    const mat: any = m.material;
    if (!mat) continue;
    const mats = mat.subMaterials ? mat.subMaterials : [mat];
    for (const mm of mats) {
      if (!mm) continue;
      const isMoss =
        (tex.moss && (mm.albedoTexture === tex.moss || mm.diffuseTexture === tex.moss)) ||
        (tex.mossN && mm.bumpTexture === tex.mossN);
      if (isMoss && mm.bumpTexture) {
        mm.bumpTexture.level = s;
      }
    }
  }
}

const HOLD_TAP_MS = 280;
const HOLD_RING_S = 0.85;
const STICK_RADIUS = 50;

let apiRef: any = null;
let mounted = false;
let audioUnlocked = false;
let stickId: number | null = null;
let stickCx = 0;
let stickCy = 0;
let restId: number | null = null;
let sprintId: number | null = null;
let holdStartMs = 0;
const lookPtrs = new Map<number, { x: number; y: number }>();
let pinchDist = 0;

let elTouch: HTMLElement | null = null;
let elStick: HTMLElement | null = null;
let elNub: HTMLElement | null = null;
let elJump: HTMLElement | null = null;
let elSprint: HTMLElement | null = null;
let elDash: HTMLElement | null = null;
let elUse: HTMLElement | null = null;
let elRest: HTMLElement | null = null;
let elMenu: HTMLElement | null = null;
let elQual: HTMLElement | null = null;
let elRestart: HTMLElement | null = null;

function setKey(code: string, down: boolean): void {
  if (!apiRef) return;
  if (typeof apiRef.setKey === 'function') apiRef.setKey(code, down);
  else if (apiRef.keys) apiRef.keys[code] = down;
}

function capture(el: Element | null, id: number): void {
  try { el && (el as any).setPointerCapture && (el as any).setPointerCapture(id); } catch {}
}

function release(el: Element | null, id: number): void {
  try { el && (el as any).releasePointerCapture && (el as any).releasePointerCapture(id); } catch {}
}

function allowScroll(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  return !!(target as Element).closest('input, textarea, .panel, #lvlCard');
}

function isControlTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  return !!(target as Element).closest('#stick, #tutObj, #tJump, #tSprint, #tDash, #tUse, #tRest, #tMenu, #tQual, #tRestart, button, input, .panel, #music');
}

function syncTouchClasses(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.add('touch');
  if (document.body) document.body.classList.add('touch');
  const k = document.getElementById('controlsKeys');
  const t = document.getElementById('controlsTouch');
  if (k) k.classList.add('hidden');
  if (t) t.classList.remove('hidden');
}

function promoteTouch(): void {
  if (!touch.isTouch) {
    touch.isTouch = true;
    syncTouchClasses();
    if (apiRef && typeof apiRef.onTouchChange === 'function') apiRef.onTouchChange();
    else if (apiRef && typeof apiRef.getState === 'function' && apiRef.getState() === 'play') touch.show();
  }
}

function updateStick(clientX: number, clientY: number): void {
  let dx = clientX - stickCx;
  let dy = clientY - stickCy;
  const d = Math.hypot(dx, dy);
  if (d > STICK_RADIUS) {
    dx *= STICK_RADIUS / d;
    dy *= STICK_RADIUS / d;
  }
  touch.move.x = dx / STICK_RADIUS;
  touch.move.y = dy / STICK_RADIUS;
  if (elNub) elNub.style.transform = `translate(${dx}px,${dy}px)`;
}

function resetStick(): void {
  stickId = null;
  touch.move.x = 0;
  touch.move.y = 0;
  if (elNub) elNub.style.transform = '';
  if (elStick) elStick.classList.remove('active');
}

function resetHold(fireTap: boolean): void {
  const wasDown = touch.hold.down;
  const nowTs = performance.now();
  const elapsedMs = wasDown ? Math.max(0, nowTs - holdStartMs) : 0;
  restId = null;
  touch.hold.down = false;
  touch.hold.duration = 0;
  if (elRest) {
    elRest.classList.remove('active', 'holding');
    elRest.style.removeProperty('--hold');
  }
  if (wasDown) {
    setKey('KeyE', false);
    const isTap = !!(fireTap && elapsedMs < HOLD_TAP_MS);
    if (fireTap) {
      touch.hold.justReleased = true;
      touch.hold.releasedDuration = elapsedMs / 1000;
      if (isTap) touch.restQueued = true;
    }
    if (apiRef && typeof apiRef.onRestUp === 'function') apiRef.onRestUp(isTap);
    else if (isTap && apiRef && typeof apiRef.onRestTap === 'function') apiRef.onRestTap();
  }
}

function resetSprint(): void {
  const was = touch.sprintDown;
  sprintId = null;
  touch.sprintDown = false;
  if (elSprint) elSprint.classList.remove('active');
  if (was && apiRef && typeof apiRef.onSprintUp === 'function') apiRef.onSprintUp();
}

export const touch = {
  isTouch: detectTouch(),
  move: { x: 0, y: 0 },
  look: { dx: 0, dy: 0 },
  zoom: 0,
  jumpQueued: false,
  dashQueued: false,
  restQueued: false,
  interactQueued: false,
  menuQueued: false,
  qualityQueued: false,
  restartQueued: false,
  sprintDown: false,
  hold: {
    id: 'e',
    down: false,
    duration: 0,
    justPressed: false,
    justReleased: false,
    releasedDuration: 0,
  },

  mount(api: any) {
    apiRef = api || {};
    if (mounted) return;
    mounted = true;

    const canvas = apiRef.canvas || document.getElementById('c');
    elTouch = document.getElementById('touch');
    elStick = document.getElementById('stick');
    elNub = document.getElementById('nub');
    elJump = document.getElementById('tJump');
    elSprint = document.getElementById('tSprint');
    elDash = document.getElementById('tDash');
    elUse = document.getElementById('tUse');
    elRest = document.getElementById('tRest');
    elMenu = document.getElementById('tMenu');
    elQual = document.getElementById('tQual');
    elRestart = document.getElementById('tRestart');
    const elCard = document.getElementById('lvlCard');

    if (touch.isTouch) syncTouchClasses();

    const onFirstGesture = (e: any) => {
      if (e.type === 'touchstart' || e.pointerType === 'touch') promoteTouch();
      touch.unlockAudio();
    };
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', onFirstGesture, { capture: true, passive: true });

    if (elStick) {
      elStick.addEventListener('pointerdown', (e) => {
        if (stickId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerType === 'touch') promoteTouch();
        touch.unlockAudio();
        stickId = e.pointerId;
        capture(elStick, e.pointerId);
        const r = elStick!.getBoundingClientRect();
        stickCx = r.left + r.width / 2;
        stickCy = r.top + r.height / 2;
        elStick!.classList.add('active');
        updateStick(e.clientX, e.clientY);
        if (apiRef && typeof apiRef.onBegin === 'function') apiRef.onBegin();
      });
      elStick.addEventListener('pointermove', (e) => {
        if (e.pointerId !== stickId) return;
        e.preventDefault();
        updateStick(e.clientX, e.clientY);
      });
      const endStick = (e: PointerEvent) => {
        if (e.pointerId !== stickId) return;
        release(elStick, e.pointerId);
        resetStick();
      };
      elStick.addEventListener('pointerup', endStick);
      elStick.addEventListener('pointercancel', endStick);
    }

    const bindTapBtn = (el: HTMLElement | null, onFire: () => void) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerType === 'touch') promoteTouch();
        touch.unlockAudio();
        capture(el, e.pointerId);
        el.classList.add('active');
        onFire();
      });
      const endBtn = (e: PointerEvent) => {
        release(el, e.pointerId);
        el.classList.remove('active');
      };
      el.addEventListener('pointerup', endBtn);
      el.addEventListener('pointercancel', endBtn);
      el.addEventListener('touchend', (e) => { e.preventDefault(); }, { passive: false });
    };

    bindTapBtn(elJump, () => {
      touch.jumpQueued = true;
      if (apiRef && typeof apiRef.onJump === 'function') apiRef.onJump();
    });
    bindTapBtn(elDash, () => {
      touch.dashQueued = true;
      if (apiRef && typeof apiRef.onDash === 'function') apiRef.onDash();
    });
    bindTapBtn(elUse, () => {
      touch.interactQueued = true;
      if (apiRef && typeof apiRef.onInteract === 'function') apiRef.onInteract();
    });
    bindTapBtn(elMenu, () => {
      touch.menuQueued = true;
      if (apiRef && typeof apiRef.onMenu === 'function') apiRef.onMenu();
    });
    bindTapBtn(elQual, () => {
      touch.qualityQueued = true;
      if (apiRef && typeof apiRef.onQuality === 'function') apiRef.onQuality();
    });
    bindTapBtn(elRestart, () => {
      touch.restartQueued = true;
      if (apiRef && typeof apiRef.onRestart === 'function') apiRef.onRestart();
    });

    if (elSprint) {
      elSprint.addEventListener('pointerdown', (e) => {
        if (sprintId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerType === 'touch') promoteTouch();
        touch.unlockAudio();
        sprintId = e.pointerId;
        capture(elSprint, e.pointerId);
        touch.sprintDown = true;
        elSprint!.classList.add('active');
        if (apiRef && typeof apiRef.onSprintDown === 'function') apiRef.onSprintDown();
        else if (apiRef && typeof apiRef.onBegin === 'function') apiRef.onBegin();
      });
      const endSprint = (e: PointerEvent) => {
        if (e.pointerId !== sprintId) return;
        release(elSprint, e.pointerId);
        resetSprint();
      };
      elSprint.addEventListener('pointerup', endSprint);
      elSprint.addEventListener('pointercancel', endSprint);
    }

    if (elRest) {
      elRest.addEventListener('pointerdown', (e) => {
        if (restId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.pointerType === 'touch') promoteTouch();
        touch.unlockAudio();
        restId = e.pointerId;
        capture(elRest, e.pointerId);
        holdStartMs = performance.now();
        touch.hold.down = true;
        touch.hold.duration = 0;
        touch.hold.justPressed = true;
        touch.hold.justReleased = false;
        setKey('KeyE', true);
        elRest!.classList.add('active', 'holding');
        elRest!.style.setProperty('--hold', '0');
        if (apiRef && typeof apiRef.onRestDown === 'function') apiRef.onRestDown();
        else if (apiRef && typeof apiRef.onBegin === 'function') apiRef.onBegin();
      });
      const endRest = (e: PointerEvent) => {
        if (e.pointerId !== restId) return;
        release(elRest, e.pointerId);
        resetHold(e.type !== 'pointercancel');
      };
      elRest.addEventListener('pointerup', endRest);
      elRest.addEventListener('pointercancel', endRest);
    }

    const bindLookSurface = (el: HTMLElement | null) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse') return;
        if (isControlTarget(e.target)) return;
        promoteTouch();
        touch.unlockAudio();
        if (apiRef && typeof apiRef.onBegin === 'function') apiRef.onBegin();
        else if (apiRef && typeof apiRef.isCardVisible === 'function' && apiRef.isCardVisible()) {
          if (typeof apiRef.onHideCard === 'function') apiRef.onHideCard();
        }
        e.preventDefault();
        capture(el, e.pointerId);
        lookPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (lookPtrs.size === 2) {
          const [a, b] = [...lookPtrs.values()];
          pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        }
      });
      el.addEventListener('pointermove', (e) => {
        if (!lookPtrs.has(e.pointerId)) return;
        e.preventDefault();
        const prev = lookPtrs.get(e.pointerId)!;
        const nx = e.clientX;
        const ny = e.clientY;
        if (lookPtrs.size === 1) {
          touch.look.dx += nx - prev.x;
          touch.look.dy += ny - prev.y;
          prev.x = nx;
          prev.y = ny;
        } else if (lookPtrs.size >= 2) {
          prev.x = nx;
          prev.y = ny;
          const [a, b] = [...lookPtrs.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0) touch.zoom += (pinchDist - d) * 0.03;
          pinchDist = d;
        }
      });
      const endLook = (e: PointerEvent) => {
        if (!lookPtrs.has(e.pointerId)) return;
        release(el, e.pointerId);
        lookPtrs.delete(e.pointerId);
        if (lookPtrs.size < 2) pinchDist = 0;
      };
      el.addEventListener('pointerup', endLook);
      el.addEventListener('pointercancel', endLook);
    };

    bindLookSurface(canvas);
    if (elTouch) {
      bindLookSurface(elTouch);
      elTouch.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    if (elCard) {
      let cardDown: { id: number; x: number; y: number } | null = null;
      elCard.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') promoteTouch();
        touch.unlockAudio();
        cardDown = { id: e.pointerId, x: e.clientX, y: e.clientY };
      });
      elCard.addEventListener('pointerup', (e) => {
        if (cardDown && cardDown.id === e.pointerId) {
          const moved = Math.hypot(e.clientX - cardDown.x, e.clientY - cardDown.y);
          cardDown = null;
          if (moved < 18 && apiRef && typeof apiRef.isCardVisible === 'function' && apiRef.isCardVisible()) {
            if (typeof apiRef.onHideCard === 'function') apiRef.onHideCard();
          }
        }
      });
      elCard.addEventListener('click', () => {
        if (apiRef && typeof apiRef.isCardVisible === 'function' && apiRef.isCardVisible()) {
          if (typeof apiRef.onHideCard === 'function') apiRef.onHideCard();
        }
      });
    }

    document.addEventListener('touchmove', (e) => {
      if (!allowScroll(e.target)) e.preventDefault();
    }, { passive: false });
    const blockGesture = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });

    window.addEventListener('blur', () => touch.clear());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) touch.clear();
    });
  },

  show() {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('touch');
      if (document.body) document.body.classList.add('touch');
    }
    const modalOpen = typeof document !== 'undefined' && document.body && document.body.classList.contains('modal-open');
    if (!modalOpen && (elTouch || (elTouch = document.getElementById('touch')))) elTouch.classList.remove('hidden');
  },

  hide() {
    if (elTouch || (elTouch = document.getElementById('touch'))) elTouch.classList.add('hidden');
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('touch');
      if (document.body) document.body.classList.remove('touch');
    }
  },

  tick(dt: number) {
    if (touch.hold.down) {
      touch.hold.duration += dt;
      if (elRest) elRest.style.setProperty('--hold', Math.min(1, touch.hold.duration / HOLD_RING_S).toFixed(3));
    }
  },

  consume() {
    touch.jumpQueued = false;
    touch.dashQueued = false;
    touch.restQueued = false;
    touch.interactQueued = false;
    touch.menuQueued = false;
    touch.qualityQueued = false;
    touch.restartQueued = false;
    touch.hold.justPressed = false;
    touch.hold.justReleased = false;
    touch.look.dx = 0;
    touch.look.dy = 0;
    touch.zoom = 0;
  },

  consumeLook() {
    const out = { dx: touch.look.dx, dy: touch.look.dy, zoom: touch.zoom };
    touch.look.dx = 0;
    touch.look.dy = 0;
    touch.zoom = 0;
    return out;
  },

  clear() {
    resetStick();
    resetHold(false);
    resetSprint();
    lookPtrs.clear();
    pinchDist = 0;
    touch.consume();
  },

  rewriteHint(text: string): string {
    if (!touch.isTouch || !text || typeof text !== 'string') return text;
    return touchifyText(text)
      .replace(/\bMove or (?:press|tap)\s+(<[^>]+>)?E(<\/[^>]+>)?\b/gi, (_, o = '', c = '') => `Move or tap ${o}Rest${c}`)
      .replace(/\bE or move\b/gi, 'tap Rest or move')
      .replace(/\b(P|p)ress\s+(<[^>]+>)?E(<\/[^>]+>)?\b/g, (_, p, o = '', c = '') => `${p === 'P' ? 'T' : 't'}ap ${o}Rest${c}`)
      .replace(/\b(T|t)ap\s+(<[^>]+>)?E(<\/[^>]+>)?\b/g, (_, t, o = '', c = '') => `${t}ap ${o}Rest${c}`)
      .replace(/\b(H|h)old\s+(<[^>]+>)?E(<\/[^>]+>)?\b/g, (_, h, o = '', c = '') => `${h}old ${o}Rest${c}`)
      .replace(/\b(R|r)elease\s+(<[^>]+>)?E(<\/[^>]+>)?\b/g, (_, r, o = '', c = '') => `${r}elease ${o}Rest${c}`)
      .replace(/\b(P|p)ress\s+(<[^>]+>)?Enter(<\/[^>]+>)?\b/g, (_, p, o = '', c = '') => `${p === 'P' ? 'T' : 't'}ap ${o}Next${c}`)
      .replace(/\b(T|t)ap\s+(<[^>]+>)?Enter(<\/[^>]+>)?\b/g, (_, t, o = '', c = '') => `${t}ap ${o}Next${c}`)
      .replace(/\b(P|p)ress\s+(<[^>]+>)?F(<\/[^>]+>)?\b/g, (_, p, o = '', c = '') => `${p === 'P' ? 'T' : 't'}ap ${o}Use${c}`)
      .replace(/\b(T|t)ap\s+(<[^>]+>)?F(<\/[^>]+>)?\b/g, (_, t, o = '', c = '') => `${t}ap ${o}Use${c}`)
      .replace(/\bwith\s+(<[^>]+>)?F(<\/[^>]+>)?\b/g, (_, o = '', c = '') => `with ${o}Use${c}`)
      .replace(/\s*\(F\)/g, ' (tap Use)')
      .replace(/\s*\(W\)/g, ' (move with the stick)')
      .replace(/\s*\(E\)/g, ' (tap Rest)')
      .replace(/R:\s*restart\s*[·•]\s*L:\s*levels/gi, 'Menu for levels')
      .replace(/\bclick to lock\b/gi, 'drag to look');
  },

  unlockAudio() {
    if (audioUnlocked) return;
    if (apiRef && typeof apiRef.unlock === 'function') {
      apiRef.unlock();
      const c = (window as any).__game && (window as any).__game.music && (window as any).__game.music.ctx;
      if (c ? c.state === 'running' : true) audioUnlocked = true;
    }
  },
};

if (typeof window !== 'undefined') (window as any).__touch = touch;
