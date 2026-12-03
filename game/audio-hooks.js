// Lumen v7 audio hook bridge.
// Exact signatures agreed with audio/v7/v7audio.js (see audio/v7/INTEGRATION.md and docs/MOVERS.md).
// The engine calls through hooks.<name>(...) via callAudioHook; the game runs cleanly with no-op defaults.

const noop = () => {};

const DEFAULT_HOOKS = Object.freeze({
  // Official hooks (11)
  onMoverTelegraph: noop,     // (type, dir, eta, kind?)
  setUmbral: noop,            // (proximity 0..1, inside bool)
  setBurning: noop,           // (on bool)
  onLampArrive: noop,         // ()
  setFastForward: noop,       // (on bool)
  setRoomRole: noop,          // ('rest' | 'combine' | 'default' | null)
  setEclipse: noop,           // (t 0..1)
  setBrazierChord: noop,      // (n int)
  setGaze: noop,              // (near 0..1, inLee bool)
  onRimeLanternRelight: noop, // ()
  setTimeToDark: noop,        // (seconds | Infinity)
  // Optional extra helpers (7)
  onLampRest: noop,           // ()
  onLevelResolved: noop,      // ()
  setSurgeTension: noop,      // (amount 0..1)
  setGazePan: noop,           // (pan -1..1)
  setAmbienceGain: noop,      // (level 0..1, fadeSec)
  setDreadMotif: noop,        // (level 0..1, fadeSec)
  onRelightResolve: noop,     // ()
  l1Reset: noop,              // (fadeSec?) ends the First Light beds; called by triggers reset()
  onClimbStep: noop,          // () one soft rustle per reach while climbing a vine
  setOrbit: noop,             // (mode, intensity, az, u) L1 orbit-phase: 'hidden'|'faint'|'smudge'|'full', intensity 0..1, az degrees (0=east, 90=north, 180=west), u 0..1 along the current leg
  onSundialMark: noop,        // (label, f) the clock has just crossed a def.marks f
  onShadeFinger: noop,        // (phase, pan?): 'stir' | 'close' | 'release' — L1 linger-hand grab
});

// Exact optional 4th-argument kinds from audio/v7/INTEGRATION.md.
export const VALID_TELEGRAPH_KINDS = new Set([
  'cloud', 'train', 'blacktwin',
  'bough', 'bough-creak', 'bough-hiss',
  'tide', 'tide-swell', 'tide-ebb',
  'moonpetal',
  'orrery',
  'louvre',
  'hourgate', 'hourgate-open', 'hourgate-close',
  'front',
  'bridge', 'bridge-appear', 'bridge-fade',
  'islet',
  'pool', 'pool-leave',
  'sunswing',
  'gaze-pulse',               // L1 Act 3 western-gaze intensity rise (2.75 s lead)
]);

export const hooks = { ...DEFAULT_HOOKS };

export const HOOK_LOG_MAX = 200;
export const hookLog = [];

export function clearHookLog() {
  hookLog.length = 0;
}

export function setAudioHooks(impl) {
  if (!impl || typeof impl !== 'object') return hooks;
  Object.assign(hooks, impl);
  return hooks;
}

export function resetAudioHooks() {
  Object.assign(hooks, DEFAULT_HOOKS);
  return hooks;
}

export function callAudioHook(name, ...args) {
  hookLog.push({ name, args });
  if (hookLog.length > HOOK_LOG_MAX) hookLog.splice(0, hookLog.length - HOOK_LOG_MAX);
  const fn = hooks[name];
  if (typeof fn === 'function') fn(...args);
}

if (typeof window !== 'undefined') {
  window.__lumenAudioHooks = {
    hooks,
    setAudioHooks,
    resetAudioHooks,
    hookLog,
    clearHookLog,
  };
}
