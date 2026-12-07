// Lumen v7 audio hook bridge.
// Exact signatures agreed with audio/v7/v7audio.js.

const noop = (..._args: any[]) => {};

export interface AudioHooksMap {
  onMoverTelegraph: (type: string, dir: number[] | null, eta: number, kind?: string) => void;
  setUmbral: (proximity: number, inside: boolean) => void;
  setBurning: (on: boolean) => void;
  onLampArrive: () => void;
  setFastForward: (on: boolean) => void;
  setRoomRole: (role: string | null) => void;
  setEclipse: (t: number) => void;
  setBrazierChord: (n: number) => void;
  setGaze: (near: number, inLee: boolean) => void;
  onRimeLanternRelight: () => void;
  setTimeToDark: (seconds: number) => void;
  onLampRest: () => void;
  onLevelResolved: () => void;
  setSurgeTension: (amount: number) => void;
  setGazePan: (pan: number) => void;
  setAmbienceGain: (level: number, fadeSec?: number) => void;
  setDreadMotif: (level: number, fadeSec?: number) => void;
  onRelightResolve: () => void;
  l1Reset: (fadeSec?: number) => void;
  onClimbStep: () => void;
  setOrbit: (mode: string, intensity: number, az: number, u: number) => void;
  onSundialMark: (label: string, f: number) => void;
  [k: string]: (...args: any[]) => void;
}

const DEFAULT_HOOKS: Readonly<AudioHooksMap> = Object.freeze({
  onMoverTelegraph: noop,
  setUmbral: noop,
  setBurning: noop,
  onLampArrive: noop,
  setFastForward: noop,
  setRoomRole: noop,
  setEclipse: noop,
  setBrazierChord: noop,
  setGaze: noop,
  onRimeLanternRelight: noop,
  setTimeToDark: noop,
  onLampRest: noop,
  onLevelResolved: noop,
  setSurgeTension: noop,
  setGazePan: noop,
  setAmbienceGain: noop,
  setDreadMotif: noop,
  onRelightResolve: noop,
  l1Reset: noop,
  onClimbStep: noop,
  setOrbit: noop,
  onSundialMark: noop,
});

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
  'gaze-pulse',
]);

export const hooks: AudioHooksMap = { ...DEFAULT_HOOKS };
export const HOOK_LOG_MAX = 200;
export const hookLog: { name: string; args: any[] }[] = [];

export function clearHookLog(): void {
  hookLog.length = 0;
}

export function setAudioHooks(impl: Partial<AudioHooksMap> | null | undefined): AudioHooksMap {
  if (!impl || typeof impl !== 'object') return hooks;
  Object.assign(hooks, impl);
  return hooks;
}

export function resetAudioHooks(): AudioHooksMap {
  Object.assign(hooks, DEFAULT_HOOKS);
  return hooks;
}

export function callAudioHook(name: string, ...args: any[]): void {
  hookLog.push({ name, args });
  if (hookLog.length > HOOK_LOG_MAX) hookLog.splice(0, hookLog.length - HOOK_LOG_MAX);
  const fn = hooks[name];
  if (typeof fn === 'function') fn(...args);
}

if (typeof window !== 'undefined') {
  (window as any).__lumenAudioHooks = {
    hooks,
    setAudioHooks,
    resetAudioHooks,
    hookLog,
    clearHookLog,
  };
}
