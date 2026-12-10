// Intro cutscene player: a full-screen <video> over the game with a Skip button (visible from the first frame),
// Esc / Space / Enter, a tap on touch screens, and gamepad B / Start. Captions are burned into the video.
// Plays with sound after a user gesture; if the browser still blocks sound, a click-to-begin panel appears.
// Any failure (error, missing file, load stall, mid-play stall) ends the intro silently so the game always starts.
import { INTRO_MEDIA } from './intro-media';

export type IntroEnd = 'ended' | 'skipped' | 'failed';
export type IntroVariant = 'hd' | 'sd';

export const INTRO_SEEN_KEY = 'lumenIntroSeen';
const LOAD_TIMEOUT_MS = 9000;
const STALL_TIMEOUT_MS = 10000;
const TAP_GRACE_MS = 600;

export interface IntroLogEntry { t: number; ev: string; detail?: string }
export interface IntroDebug {
  active: boolean;
  variant: IntroVariant | null;
  src: string | null;
  reason: IntroEnd | null;
  skipVia: string | null;
  needsGesture: boolean;
  plays: number;
  log: IntroLogEntry[];
}
export const introDebug: IntroDebug = { active: false, variant: null, src: null, reason: null, skipVia: null, needsGesture: false, plays: 0, log: [] };
const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
function note(ev: string, detail?: string): void {
  introDebug.log.push({ t: Math.round(performance.now() - t0), ev, detail });
  if (introDebug.log.length > 120) introDebug.log.shift();
}

export function introSeen(): boolean {
  try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return false; }
}
export function markIntroSeen(): void {
  try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch {}
}

/** Pick the lighter 720p file on small screens, Save-Data, slow connections, or `?intro_q=720`. */
export function pickIntroVariant(params: URLSearchParams = new URLSearchParams(location.search)): IntroVariant {
  const q = params.get('intro_q');
  if (q === '720' || q === 'sd') return 'sd';
  if (q === '1080' || q === 'hd') return 'hd';
  const conn: any = (navigator as any).connection;
  if (conn) {
    if (conn.saveData) return 'sd';
    if (/^(slow-2g|2g|3g)$/.test(String(conn.effectiveType || ''))) return 'sd';
    if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 3) return 'sd';
  }
  const w = innerWidth || screen.width;
  const h = innerHeight || screen.height;
  if (Math.min(w, h) < 600 || Math.max(w, h) < 1000) return 'sd';
  return 'hd';
}

export interface PlayIntroOpts {
  /** Called once the viewer is done (ended / skipped / failed), while the screen is black. The overlay fades
   *  out after the returned promise settles, so the game can be entered first and fade in underneath. */
  onDone?: (reason: IntroEnd) => void | Promise<void>;
  params?: URLSearchParams;
}

let running = false;
export function isIntroPlaying(): boolean { return running; }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const k in props) (e as any)[k] = props[k];
  if (parent) parent.appendChild(e);
  return e;
}

/** Play the intro once. Resolves with how it ended after the overlay has faded out. */
export function playIntro(opts: PlayIntroOpts = {}): Promise<IntroEnd> {
  if (running) return Promise.resolve('failed');
  running = true;
  const params = opts.params ?? new URLSearchParams(location.search);
  const variant = pickIntroVariant(params);
  const src = new URL(variant === 'sd' ? INTRO_MEDIA.sd : INTRO_MEDIA.hd, location.href).href;
  Object.assign(introDebug, { active: true, variant, src, reason: null, skipVia: null, needsGesture: false });
  introDebug.plays++;
  note('start', `${variant} ${src}`);

  const root = el('div', { id: 'introVid', className: 'introVid' });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Intro cutscene');
  const video = el('video', { id: 'introVideo', preload: 'auto', playsInline: true, controls: false, disablePictureInPicture: true }, root);
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('disableremoteplayback', '');
  const skip = el('button', { id: 'introSkip', className: 'alt introSkip', type: 'button', textContent: 'Skip ›' }, root);
  skip.title = 'Skip intro (Esc, Space or Enter)';
  const keysHint = el('div', { id: 'introKeys', className: 'introKeys' }, root);
  const touchy = matchMedia('(pointer: coarse)').matches || document.documentElement.classList.contains('touch');
  keysHint.textContent = touchy ? 'Tap to skip' : 'Esc · Space · Enter to skip';
  el('div', { className: 'introRotate', textContent: 'Turn your phone sideways for a bigger picture' }, root);
  const begin = el('div', { id: 'introBegin', className: 'introBegin hidden' }, root);
  const panel = el('div', { className: 'panel' }, begin);
  el('h1', { textContent: 'Lumen' }, panel);
  el('p', { className: 'sub', textContent: 'The story begins with sound.' }, panel);
  const beginBtn = el('button', { id: 'introBeginBtn', type: 'button', textContent: touchy ? 'Tap to begin' : 'Click to begin' }, panel);
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('on'));

  return new Promise<IntroEnd>((resolve) => {
    let done = false;
    let started = false;
    let loadTimer = 0;
    let stallTimer = 0;
    let padRaf = 0;
    const shownAt = performance.now();
    const padPrev: boolean[] = [];

    const clearTimers = () => { clearTimeout(loadTimer); clearTimeout(stallTimer); cancelAnimationFrame(padRaf); };
    const finish = (reason: IntroEnd, via?: string) => {
      if (done) return;
      done = true;
      introDebug.reason = reason;
      if (via) introDebug.skipVia = via;
      note('finish', `${reason}${via ? ' via ' + via : ''}`);
      clearTimers();
      removeEventListener('keydown', onKey, true);
      removeEventListener('keyup', swallowKey, true);
      try { video.pause(); } catch {}
      root.classList.add('closing');
      const fadeVideo = reason === 'failed' ? 0 : 450;
      setTimeout(async () => {
        try { await opts.onDone?.(reason); } catch (e) { console.warn('Lumen intro: onDone failed', e); }
        root.classList.add('out');
        setTimeout(() => {
          try { video.removeAttribute('src'); video.load(); } catch {}
          root.remove();
          running = false;
          introDebug.active = false;
          resolve(reason);
        }, reason === 'failed' ? 250 : 900);
      }, fadeVideo);
    };
    const fail = (why: string) => { if (!done) { note('fail', why); finish('failed'); } };

    // keyboard: swallow everything while the intro is up so the game never sees it
    function swallowKey(e: KeyboardEvent): void { e.stopImmediatePropagation(); }
    function onKey(e: KeyboardEvent): void {
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        if (!begin.classList.contains('hidden') && e.code !== 'Escape') { beginBtn.click(); return; }
        finish('skipped', e.code.toLowerCase());
      }
    }
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', swallowKey, true);

    skip.addEventListener('click', (e) => { e.stopPropagation(); finish('skipped', 'button'); });
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
      root.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'contextmenu') e.preventDefault(); }, { passive: ev !== 'contextmenu' });
    }
    // tap anywhere on a touch screen skips (after a short grace so the Play tap itself never skips)
    root.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (e.target === skip || e.target === beginBtn || !begin.classList.contains('hidden')) return;
      if (performance.now() - shownAt < TAP_GRACE_MS) return;
      finish('skipped', 'tap');
    });

    // gamepad B (1) or Start (9), on a fresh press only
    const pollPad = () => {
      if (done) return;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let hit = '';
      for (const p of pads) {
        if (!p) continue;
        for (const [bi, name] of [[1, 'pad-b'], [9, 'pad-start']] as const) {
          const k = p.index * 32 + bi;
          const down = !!p.buttons[bi]?.pressed;
          if (down && padPrev[k] === false) hit = name;
          padPrev[k] = down;
        }
      }
      if (hit) {
        if (!begin.classList.contains('hidden')) { beginBtn.click(); }
        else { finish('skipped', hit); return; }
      }
      padRaf = requestAnimationFrame(pollPad);
    };
    padRaf = requestAnimationFrame(pollPad);

    const armStall = () => {
      clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => fail('stalled'), STALL_TIMEOUT_MS);
    };
    video.addEventListener('error', () => fail('error ' + (video.error ? video.error.code : '?')));
    video.addEventListener('ended', () => finish('ended'));
    video.addEventListener('playing', () => {
      if (!started) { started = true; note('playing', `muted=${video.muted}`); }
      clearTimeout(loadTimer);
      clearTimeout(stallTimer);
    });
    video.addEventListener('waiting', () => { if (started) { note('waiting'); armStall(); } });
    video.addEventListener('timeupdate', () => { if (started) clearTimeout(stallTimer); });

    const tryPlay = (fromGesture: boolean) => {
      video.muted = false;
      const p = video.play();
      if (!p || typeof p.then !== 'function') return;
      p.then(() => { begin.classList.add('hidden'); introDebug.needsGesture = false; })
        .catch((err: any) => {
          if (done) return;
          if (err && err.name === 'NotAllowedError' && !fromGesture) {
            // sound blocked without a gesture: ask for one (in the game's panel style)
            note('needs-gesture');
            introDebug.needsGesture = true;
            clearTimeout(loadTimer);
            begin.classList.remove('hidden');
            beginBtn.focus({ preventScroll: true });
            return;
          }
          if (err && err.name === 'AbortError') return;
          fail('play ' + (err && err.name));
        });
    };
    beginBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      note('begin-click');
      begin.classList.add('hidden');
      loadTimer = window.setTimeout(() => { if (!started) fail('load-timeout'); }, LOAD_TIMEOUT_MS);
      tryPlay(true);
    });

    loadTimer = window.setTimeout(() => { if (!started) fail('load-timeout'); }, LOAD_TIMEOUT_MS);
    video.src = src;
    tryPlay(false);
  });
}
