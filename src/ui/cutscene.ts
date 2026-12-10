// Intro cutscene player: a full-screen <video> over the game with a Skip button (visible from the first frame),
// Esc / Space / Enter, a tap on touch screens, and gamepad B / Start. Captions are burned into the video.
// Plays with sound after a user gesture; if the browser still blocks sound, a click-to-begin panel appears.
//
// Robustness (Sentinel QA cycle 1):
//  - three quality tiers (1080p / 720p / 540p); slow links start on the lighter ones and a slow start steps down a tier
//  - a soft loading ring beside Skip until the first frame, and again whenever playback is waiting for data
//  - non-critical game downloads (audio mp3s) are held back until the video has buffered ahead (or the intro is over)
//  - giving up is decided on download progress (nothing buffered for GIVE_UP_NO_PROGRESS_MS), never a flat timeout
//  - the download is aborted cleanly (pause, drop src, load()) and input is swallowed for ~1 s after the intro closes
import { INTRO_MEDIA } from './intro-media';

export type IntroEnd = 'ended' | 'skipped' | 'failed';
export type IntroVariant = 'hd' | 'sd' | 'ld';
const TIER_ORDER: IntroVariant[] = ['hd', 'sd', 'ld'];
/** Average bitrate of each encode (kb/s), from the file sizes over 57.3 s. */
const TIER_KBPS: Record<IntroVariant, number> = { hd: 6200, sd: 2520, ld: 870 };

export const INTRO_SEEN_KEY = 'lumenIntroSeen';
const GIVE_UP_NO_PROGRESS_MS = 15000;
const HOLD_START_MAX_MS = 15000; // longest the first frame waits for the game build (about 2-5 s on real hardware); then it plays anyway
const DOWNGRADE_CHECK_AFTER_MS = 4000;
const DOWNGRADE_COOLDOWN_MS = 5000;
const GATE_AHEAD_SEC = 25;
const GATE_HEALTHY_AHEAD_SEC = 10;
const GATE_MIN_PLAY_SEC = 1.5;
const TAP_GRACE_MS = 600;
export const INPUT_SHIELD_MS = 1000;

export interface IntroLogEntry { t: number; ev: string; detail?: string }
export interface IntroDebug {
  active: boolean;
  variant: IntroVariant | null;
  src: string | null;
  tiers: IntroVariant[];
  reason: IntroEnd | null;
  skipVia: string | null;
  needsGesture: boolean;
  plays: number;
  loading: boolean;
  loaderShownAt: number | null;
  firstFrameAt: number | null;
  gateHeld: boolean;
  gatedRequests: number;
  gateReleasedAt: number | null;
  shieldedInputs: number;
  log: IntroLogEntry[];
}
export const introDebug: IntroDebug = {
  active: false, variant: null, src: null, tiers: [], reason: null, skipVia: null, needsGesture: false, plays: 0,
  loading: false, loaderShownAt: null, firstFrameAt: null, gateHeld: false, gatedRequests: 0, gateReleasedAt: null, shieldedInputs: 0, log: [],
};
const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
function note(ev: string, detail?: string): void {
  introDebug.log.push({ t: Math.round(performance.now() - t0), ev, detail });
  if (introDebug.log.length > 160) introDebug.log.shift();
}

export function introSeen(): boolean {
  try { return localStorage.getItem(INTRO_SEEN_KEY) === '1'; } catch { return false; }
}
export function markIntroSeen(): void {
  try { localStorage.setItem(INTRO_SEEN_KEY, '1'); } catch {}
}

// ------------------------------------------------------------------ tier choice
/** Pick the file for this device/link. `?intro_q=1080|720|540` (or hd|sd|ld) overrides.
 *  Slow links (Save-Data, 2g/3g, downlink estimate under 3.5 Mb/s) get the ~1 Mb/s 540p file,
 *  mid links (under 8 Mb/s) and small screens the 720p file, everything else the 1080p file. */
export function pickIntroVariant(params: URLSearchParams = new URLSearchParams(location.search)): IntroVariant {
  const q = params.get('intro_q');
  if (q === '540' || q === 'ld') return 'ld';
  if (q === '720' || q === 'sd') return 'sd';
  if (q === '1080' || q === 'hd') return 'hd';
  let tier: IntroVariant = 'hd';
  const conn: any = (navigator as any).connection;
  if (conn) {
    const et = String(conn.effectiveType || '');
    if (conn.saveData || /^(slow-2g|2g|3g)$/.test(et)) return 'ld';
    const dl = typeof conn.downlink === 'number' ? conn.downlink : 0;
    if (dl > 0 && dl < 3.5) return 'ld';
    if (dl > 0 && dl < 8) tier = 'sd';
  }
  const w = innerWidth || screen.width;
  const h = innerHeight || screen.height;
  if (Math.min(w, h) < 600 || Math.max(w, h) < 1000) tier = 'sd';
  return tier;
}
function tierUrl(t: IntroVariant): string {
  return new URL(INTRO_MEDIA[t], location.href).href;
}

// ------------------------------------------------------------------ background fetch gate
// While the video buffers, the game's own audio downloads (about 60 mp3 requests) would fight it for bandwidth.
// holdBackgroundFetches() delays those until releaseBackgroundFetches() (called once the video has buffered ahead,
// or when the intro ends). Only audio files are held; the intro video and everything else are untouched.
let gateActive = false;
let gateOrigFetch: typeof fetch | null = null;
let gateWaiters: (() => void)[] = [];
const GATED = /(?:^|\/)audio\/[^?#]*\.mp3(?:[?#]|$)/i;
export function holdBackgroundFetches(): void {
  if (gateActive || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  gateActive = true;
  introDebug.gateHeld = true;
  introDebug.gatedRequests = 0;
  introDebug.gateReleasedAt = null;
  const orig = (gateOrigFetch = window.fetch.bind(window));
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!gateActive) return orig(input, init);
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (!GATED.test(url)) return orig(input, init);
    introDebug.gatedRequests++;
    return new Promise<Response>((res, rej) => { gateWaiters.push(() => orig(input, init).then(res, rej)); });
  }) as typeof fetch;
  note('gate-hold');
}
export function releaseBackgroundFetches(): void {
  if (!gateActive) return;
  gateActive = false;
  introDebug.gateHeld = false;
  introDebug.gateReleasedAt = Math.round(performance.now() - t0);
  if (gateOrigFetch) window.fetch = gateOrigFetch;
  gateOrigFetch = null;
  const w = gateWaiters;
  gateWaiters = [];
  note('gate-release', `${w.length} held`);
  for (const f of w) f();
}

// ------------------------------------------------------------------ input shield
let shieldTimer = 0;
let shieldUp = false;
/** True while the input shield is up (the intro's closing fade and the second after it). */
export function inputShielded(): boolean { return shieldUp; }
const SHIELD_EVENTS = ['keydown', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel'];
function shieldHandler(e: Event): void {
  introDebug.shieldedInputs++;
  e.stopImmediatePropagation();
  if (e.cancelable && e.type !== 'touchstart' && e.type !== 'wheel') e.preventDefault();
}
/** Swallow keys / taps / clicks (capture phase, before the game sees them) until `releaseInputShield(ms)` runs out. */
export function raiseInputShield(): void {
  clearTimeout(shieldTimer);
  shieldUp = true;
  for (const ev of SHIELD_EVENTS) { removeEventListener(ev, shieldHandler, true); addEventListener(ev, shieldHandler, { capture: true, passive: false }); }
}
export function releaseInputShield(afterMs = INPUT_SHIELD_MS): void {
  clearTimeout(shieldTimer);
  shieldTimer = window.setTimeout(() => { shieldUp = false; for (const ev of SHIELD_EVENTS) removeEventListener(ev, shieldHandler, true); note('shield-down'); }, afterMs);
}

// ------------------------------------------------------------------ player
export interface PlayIntroOpts {
  /** Called when the viewer is done (ended / skipped / failed), while the overlay still covers the game.
   *  The overlay fades out after the returned promise settles, so the game can be entered first. */
  onDone?: (reason: IntroEnd) => void | Promise<void>;
  /** True when the game behind the overlay is already built, so the overlay can fade straight into it. When false
   *  at the end, a loading ring is shown on the black instead of bare black. */
  isReady?: () => boolean;
  /** The video has buffered ahead (or the intro is closing): good moment to load / build the game behind it. */
  onBuffered?: () => void;
  /** Hold the start of playback (the file keeps downloading) until this returns true, at most `holdStartMaxMs`.
   *  Used to build Level 1 behind the overlay BEFORE the first frame: that build blocks the main thread for seconds and,
   *  done mid-playback, froze the video (Sentinel cebb919 [Low]). The loading ring and Skip are up meanwhile. */
  holdStart?: () => boolean;
  holdStartMaxMs?: number;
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

// ------------------------------------------------------------------ preload on the title screen
// The player's <video> is created and starts buffering (preload='auto', paused) while the viewer is still on the title screen, with
// the tier chosen from the link and screen at that moment; playIntro() adopts it, so Play only has to call play() inside the gesture.
let preloaded: { video: HTMLVideoElement; tier: IntroVariant; at: number } | null = null;
function styleVideo(video: HTMLVideoElement): void {
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.setAttribute('disableremoteplayback', '');
}
export function preloadIntro(params: URLSearchParams = new URLSearchParams(location.search)): void {
  if (preloaded || running || typeof document === 'undefined') return;
  const tier = pickIntroVariant(params);
  const video = document.createElement('video');
  video.id = 'introVideo';
  video.preload = 'auto';
  video.playsInline = true;
  video.controls = false;
  video.disablePictureInPicture = true;
  styleVideo(video);
  video.src = tierUrl(tier);
  video.load();
  preloaded = { video, tier, at: performance.now() };
  note('preload', `${tier} ${video.src}`);
}
/** Test/diagnostic view of the title-screen preload. */
export function preloadState(): { tier: string; readyState: number; bufferedSec: number; duration: number; src: string } | null {
  if (!preloaded) return null;
  const v = preloaded.video;
  return { tier: preloaded.tier, readyState: v.readyState, bufferedSec: v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0, duration: v.duration, src: v.currentSrc || v.src };
}
function dropPreload(): void {
  if (!preloaded) return;
  try { preloaded.video.removeAttribute('src'); preloaded.video.load(); } catch {}
  preloaded = null;
}

/** Play the intro once. Resolves with how it ended after the overlay has faded out. */
export function playIntro(opts: PlayIntroOpts = {}): Promise<IntroEnd> {
  if (running) return Promise.resolve('failed');
  running = true;
  const params = opts.params ?? new URLSearchParams(location.search);
  let tier = pickIntroVariant(params);
  Object.assign(introDebug, { active: true, variant: tier, src: tierUrl(tier), tiers: [tier], reason: null, skipVia: null, needsGesture: false, loading: false, loaderShownAt: null, firstFrameAt: null, shieldedInputs: 0 });
  introDebug.plays++;
  note('start', `${tier} ${introDebug.src}`);

  const root = el('div', { id: 'introVid', className: 'introVid' });
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Intro cutscene');
  const pre = preloaded && preloaded.tier === tier ? preloaded : null;
  if (!pre) dropPreload();
  preloaded = null;
  const video = pre ? pre.video : el('video', { id: 'introVideo', preload: 'auto', playsInline: true, controls: false, disablePictureInPicture: true });
  root.appendChild(video);
  styleVideo(video);
  if (pre) note('preload-adopted', `buffered ${(video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0).toFixed(1)} s, readyState ${video.readyState}`);
  const bar = el('div', { id: 'introBar', className: 'introBar' }, root);
  const spin = el('div', { id: 'introSpin', className: 'introSpin hidden' }, bar);
  el('i', {}, spin);
  const spinTxt = el('span', { textContent: 'Loading…' }, spin);
  const skip = el('button', { id: 'introSkip', className: 'alt introSkip', type: 'button', textContent: 'Skip ›' }, bar);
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
  // Shown only when a delayed start (after the game build) was refused with sound and had to play muted.
  const soundBtn = el('button', { id: 'introSound', className: 'alt introSound hidden', type: 'button', textContent: touchy ? '🔇 Tap for sound' : '🔇 Click for sound' }, root);
  Object.assign(soundBtn.style, { position: 'absolute', left: '22px', bottom: 'calc(22px + env(safe-area-inset-bottom))', zIndex: '3', fontSize: '16px',
    padding: '9px 18px', borderRadius: '999px', cursor: 'pointer', background: 'rgba(10,14,30,.72)', color: '#e9fbff', border: '1px solid rgba(180,230,255,.45)' });
  document.body.appendChild(root);
  requestAnimationFrame(() => root.classList.add('on'));

  return new Promise<IntroEnd>((resolve) => {
    let done = false;
    let started = false;
    let monitor = 0;
    let padRaf = 0;
    let bufferedCalled = false;
    let srcSetAt = pre ? pre.at : performance.now();
    let lastDowngradeAt = 0;
    let lastProgressAt = performance.now();
    let lastBuf = 0;
    let lastRS = 0;
    let lastCT = 0;
    let holdingStart = false;
    let healthyAtStart = false; // the start was held for the game build and the file had already buffered well ahead meanwhile
    let resumeAt = 0;
    const shownAt = performance.now();
    const padPrev: boolean[] = [];

    const bufEnd = (): number => {
      try { const b = video.buffered; return b.length ? b.end(b.length - 1) : 0; } catch { return 0; }
    };
    const setLoading = (on: boolean, centred = false) => {
      if (introDebug.loading !== on) {
        introDebug.loading = on;
        if (on) introDebug.loaderShownAt = Math.round(performance.now() - t0);
      }
      spin.classList.toggle('hidden', !on);
      root.classList.toggle('loadingCentre', on && centred);
      spinTxt.textContent = centred ? 'Loading Lumen…' : 'Loading…';
    };
    setLoading(true);
    const bufferedOnce = () => {
      if (bufferedCalled) return;
      bufferedCalled = true;
      releaseBackgroundFetches();
      try { opts.onBuffered?.(); } catch (e) { console.warn('Lumen intro: onBuffered failed', e); }
    };

    // Stop the video download cleanly once the intro is over. When the viewer skips while the file is still
    // streaming, Chrome cancels the open range request and reports it as `net::ERR_ABORTED` (Network panel / DevTools
    // protocol). That is deliberate and benign: no console error, nothing the viewer sees. It can't be avoided without
    // letting the whole file download. Playing to the end leaves no failed request.
    // When the whole file is already buffered (a natural end, or a skip near the end) its request has completed, so there
    // is nothing to cancel and the element is only paused: tearing it down (removeAttribute('src') + load()) is what
    // would otherwise show up as a failed request. The element is removed with the overlay.
    let mediaStopped = false;
    const abortMedia = () => {
      if (mediaStopped) return;
      mediaStopped = true;
      try { video.pause(); } catch {}
      const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : INTRO_MEDIA.durationSec;
      if (video.ended || bufEnd() >= dur - 0.25) return;
      try { video.removeAttribute('src'); video.load(); } catch {}
    };

    const finish = (reason: IntroEnd, via?: string) => {
      if (done) return;
      done = true;
      introDebug.reason = reason;
      if (via) introDebug.skipVia = via;
      note('finish', `${reason}${via ? ' via ' + via : ''}`);
      clearInterval(monitor);
      cancelAnimationFrame(padRaf);
      raiseInputShield();
      removeEventListener('keydown', onKey, true);
      try { video.pause(); } catch {}
      bufferedOnce();
      const ready = !!opts.isReady?.();
      root.classList.add(ready ? 'closingFast' : 'closing');
      // no picture was ever shown (stalled / failed / skipped before the first frame): the ring stays up while the black overlay fades
      if (!ready || !started) setLoading(true, true); else setLoading(false);
      // when the game is already built behind the overlay the whole overlay (video included) fades straight into it;
      // otherwise the video fades to black and a loading ring sits on the black until the game is ready.
      const delay = ready || reason === 'failed' ? 0 : 450;
      setTimeout(async () => {
        if (!ready) abortMedia();
        try { await opts.onDone?.(reason); } catch (e) { console.warn('Lumen intro: onDone failed', e); }
        // the loading ring (if it is up) stays and fades out together with the overlay: onDone has already waited for the game to
        // draw a frame behind it, so there is never a bare black moment
        root.classList.add('out');
        setTimeout(() => {
          abortMedia();
          root.remove();
          note('removed');
          running = false;
          introDebug.active = false;
          releaseInputShield(INPUT_SHIELD_MS);
          resolve(reason);
        }, 900);
      }, delay);
    };
    const fail = (why: string) => { if (!done) { note('fail', why); finish('failed'); } };

    // keys: swallow everything while the intro is up so the game never sees it (the input shield takes over on close)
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

    // ---- tiers: step down to a lighter file when the download can't keep up
    // `kbps` = the measured download rate: jump straight to the heaviest lighter tier it can carry (else the lightest)
    const downgrade = (why: string, kbps = 0) => {
      const i = TIER_ORDER.indexOf(tier);
      if (i < 0 || i >= TIER_ORDER.length - 1 || done) return false;
      let next = i + 1;
      while (next < TIER_ORDER.length - 1 && kbps < TIER_KBPS[TIER_ORDER[next]] * 1.25) next++;
      tier = TIER_ORDER[next];
      introDebug.variant = tier;
      introDebug.src = tierUrl(tier);
      introDebug.tiers.push(tier);
      note('downgrade', `${why} -> ${tier}`);
      resumeAt = started ? video.currentTime : 0;
      srcSetAt = lastDowngradeAt = performance.now();
      lastBuf = 0; lastRS = 0; lastProgressAt = performance.now();
      video.src = introDebug.src;
      video.load();
      if (!holdingStart) tryPlay(false); // while the start is held the release below plays the new file
      return true;
    };

    video.addEventListener('error', () => {
      if (done) return;
      // a hard error on a heavier tier (e.g. one file missing) tries the next lighter one before giving up
      if (!downgrade('error ' + (video.error ? video.error.code : '?'), Infinity)) fail('error ' + (video.error ? video.error.code : '?'));
    });
    video.addEventListener('ended', () => finish('ended'));
    video.addEventListener('loadedmetadata', () => {
      if (resumeAt > 0) { try { video.currentTime = resumeAt; } catch {} resumeAt = 0; }
    });
    video.addEventListener('playing', () => {
      if (!started) { started = true; introDebug.firstFrameAt = Math.round(performance.now() - t0); note('playing', `${tier} muted=${video.muted}`); }
      lastProgressAt = performance.now();
      setLoading(false);
    });
    video.addEventListener('waiting', () => { if (started && !done) { note('waiting', `ct=${video.currentTime.toFixed(1)} buf=${bufEnd().toFixed(1)}`); setLoading(true); } });
    video.addEventListener('canplay', () => { if (started && !done && !video.paused) setLoading(false); });
    video.addEventListener('timeupdate', () => { if (started && !done && video.readyState >= 3) setLoading(false); });

    // ---- one monitor decides everything about slow / stalled downloads, from buffer progress
    monitor = window.setInterval(() => {
      if (done) return;
      const now = performance.now();
      const buf = bufEnd();
      const rs = video.readyState;
      const ct = video.currentTime;
      if (buf > lastBuf + 0.05 || rs > lastRS || ct > lastCT + 0.05) lastProgressAt = now;
      lastBuf = Math.max(lastBuf, buf); lastRS = rs; lastCT = ct;
      // release the held game downloads + start building the game once there is buffer ahead
      const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : INTRO_MEDIA.durationSec;
      // (a healthy download: >= 10 s buffered ahead while buffering at >= 2x real time - the wall clock includes any start hold,
      // so a held start that already has 10 s buffered counts as healthy - or 25 s ahead, or all of it)
      const ratio = buf / Math.max((now - srcSetAt) / 1000, 0.5);
      if (started && ct >= GATE_MIN_PLAY_SEC && ((buf - ct >= GATE_HEALTHY_AHEAD_SEC && (ratio >= 2 || healthyAtStart)) || buf - ct >= GATE_AHEAD_SEC || buf >= dur - 0.5)) bufferedOnce();
      // slow start: buffered seconds per wall second under 1.2 after a few seconds -> step to a lighter file
      const since = now - srcSetAt;
      if (!(buf >= dur - 0.5) && since > DOWNGRADE_CHECK_AFTER_MS && now - lastDowngradeAt > DOWNGRADE_COOLDOWN_MS) {
        const gained = Math.max(buf - resumeAt, 0);
        // Only BEFORE the first frame. Once it is playing the tier is never switched (a switch restarts the download and
        // rewinds), and a healthy link must not be mistaken for a slow one: Chrome stops buffering ~15-20 s ahead, which
        // looks like a falling buffer rate. A stall after the first frame shows the loading ring and waits (give-up is
        // progress-based).
        if (!started && gained < 1.5) downgrade(`slow ${gained.toFixed(1)}s in ${(since / 1000).toFixed(1)}s`, (gained / (since / 1000)) * TIER_KBPS[tier]);
      }
      // give up only when nothing has moved for a long time
      if (!begin.classList.contains('hidden')) lastProgressAt = now; // waiting for the viewer's click, not for the network
      if (now - lastProgressAt > GIVE_UP_NO_PROGRESS_MS) fail(started ? 'stalled-no-progress' : 'no-progress');
    }, 500);

    const tryPlay = (fromGesture: boolean, delayed = false) => {
      video.muted = false;
      const p = video.play();
      if (!p || typeof p.then !== 'function') return;
      p.then(() => { begin.classList.add('hidden'); introDebug.needsGesture = false; })
        .catch((err: any) => {
          if (done) return;
          if (err && err.name === 'NotAllowedError' && delayed && !video.muted) {
            // Only in this edge case: the start was held for the game build, so play() ran outside the Play gesture and the browser
            // refused it WITH sound. Muted playback needs no gesture: play muted, with a visible button to turn the sound on
            // (any tap / key does it too). Sound is never muted otherwise.
            video.muted = true;
            note('muted-autoplay');
            soundBtn.classList.remove('hidden');
            const unmute = () => {
              if (video.muted) { video.muted = false; note('unmuted'); }
              soundBtn.classList.add('hidden');
              removeEventListener('pointerdown', unmute, true); removeEventListener('keydown', unmute, true); removeEventListener('touchstart', unmute, true);
            };
            soundBtn.addEventListener('click', (e) => { e.stopPropagation(); unmute(); });
            addEventListener('pointerdown', unmute, true);
            addEventListener('keydown', unmute, true);
            addEventListener('touchstart', unmute, true);
            const again = video.play();
            if (again && typeof again.catch === 'function') again.catch(() => { // even muted playback refused: the click-to-begin panel
              video.muted = false;
              note('needs-gesture');
              introDebug.needsGesture = true;
              lastProgressAt = performance.now();
              setLoading(false);
              begin.classList.remove('hidden');
              beginBtn.focus({ preventScroll: true });
            });
            return;
          }
          if (err && err.name === 'NotAllowedError' && !fromGesture) {
            // sound blocked without a gesture: ask for one (in the game's panel style)
            note('needs-gesture');
            introDebug.needsGesture = true;
            lastProgressAt = performance.now();
            setLoading(false);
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
      lastProgressAt = performance.now();
      setLoading(true);
      tryPlay(true);
    });

    if (!pre) video.src = introDebug.src!;
    let ready0 = true;
    if (opts.holdStart) { try { ready0 = !!opts.holdStart(); } catch { ready0 = true; } }
    healthyAtStart = bufEnd() >= GATE_HEALTHY_AHEAD_SEC; // preloaded on the title screen: well buffered already
    if (ready0) {
      // The game is built (title-screen prep): play() runs inside the Play gesture. If the title-screen preload was too slow for this
      // tier (the monitor below has not been running yet), step down first instead of starting a file that would stall.
      const waited = performance.now() - srcSetAt, got = bufEnd();
      const dur0 = isFinite(video.duration) && video.duration > 0 ? video.duration : INTRO_MEDIA.durationSec;
      if (pre && waited > DOWNGRADE_CHECK_AFTER_MS && got < 1.5 && got < dur0 - 0.5 && downgrade(`slow ${got.toFixed(1)}s in ${(waited / 1000).toFixed(1)}s (title preload)`, (got / (waited / 1000)) * TIER_KBPS[tier])) { /* downgrade() starts the lighter file */ }
      else tryPlay(false);
    } else {
      // The build is not done yet: loading ring + Skip until it is (or the cap), then play. That play() is outside the gesture.
      setLoading(true);
      holdingStart = true;
      const hs = performance.now();
      const cap = opts.holdStartMaxMs ?? HOLD_START_MAX_MS;
      const tick = () => {
        if (done) return;
        let ok = false;
        try { ok = !!opts.holdStart!(); } catch { ok = true; }
        if (ok || performance.now() - hs > cap) { holdingStart = false; healthyAtStart = bufEnd() >= GATE_HEALTHY_AHEAD_SEC; note('start-released', `${Math.round(performance.now() - hs)} ms${ok ? '' : ' (cap)'}`); tryPlay(false, true); return; }
        // the wait is for the game build, not the network: a file that is already playable must not trip the no-progress give-up
        if (video.readyState >= 3) lastProgressAt = performance.now();
        setTimeout(tick, 50);
      };
      tick();
    }
  });
}
