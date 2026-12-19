// Preview-only helpers: build channel flag and the Level 1 `?variant=` switcher.
// In release builds __LUMEN_PREVIEW__ is the literal `false`, so every branch below folds away and
// `?variant=` / `?variantSpec=` are ignored (the live game always runs the repo-default Level 1).
import type { LevelDef } from '../types/index.js';
import { L1_VARIANTS } from '../levels/first-light.js';

export const LUMEN_PREVIEW: boolean = __LUMEN_PREVIEW__;

export interface VariantSpec {
  id: string;
  label: string;
  note?: string;
  overrides: {
    day?: number;
    night?: number;
    startF?: number;
    rules?: Record<string, number>;
  };
  solver?: Record<string, unknown>;
}

export const VARIANT_SLOTS = ['default', 'a', 'b', 'c'] as const;

/** Solver-verified survivors exposed on preview as `?variant=a|b|c` (levels/first-light/variants.json). */
export function exposedVariants(): Record<string, VariantSpec | null> {
  if (!__LUMEN_PREVIEW__) return {};
  const slots: Record<string, VariantSpec | undefined> = L1_VARIANTS || {};
  return { a: slots.a || null, b: slots.b || null, c: slots.c || null };
}

let active: { slot: string; spec: VariantSpec | null } = { slot: 'default', spec: null };

function readRequested(): { slot: string; spec: VariantSpec | null; mutateL1: boolean } {
  if (!__LUMEN_PREVIEW__ || typeof location === 'undefined') return { slot: 'default', spec: null, mutateL1: false };
  const q = new URLSearchParams(location.search);
  // Village sandbox (?level=village): recognize ?variant=a|b|c (and ?candidate=<id>) for the preview stamp
  // without mutating Level 1's timing or drain rules.
  if ((q.get('level') || '').toLowerCase() === 'village') {
    const cand = (q.get('candidate') || '').trim().toLowerCase();
    if (cand) return { slot: 'spec:' + cand, spec: null, mutateL1: false };
    const v = (q.get('variant') || 'default').toLowerCase();
    if (v === 'a' || v === 'b' || v === 'c') return { slot: v, spec: null, mutateL1: false };
    return { slot: 'default', spec: null, mutateL1: false };
  }
  if ((q.get('level') || '').toLowerCase() === 'primitives') {
    return { slot: 'default', spec: null, mutateL1: false };
  }
  // ?variantSpec=<url-encoded JSON> lets the offline solver gate test unexposed candidates.
  const raw = q.get('variantSpec');
  if (raw) {
    try {
      const spec = JSON.parse(raw) as VariantSpec;
      if (spec && spec.overrides) return { slot: 'spec:' + (spec.id || 'custom'), spec, mutateL1: true };
    } catch {}
  }
  const v = (q.get('variant') || 'default').toLowerCase();
  if (v === 'a' || v === 'b' || v === 'c') {
    const spec = exposedVariants()[v];
    if (spec) return { slot: v, spec, mutateL1: true };
    console.warn(`Lumen preview: ?variant=${v} has no solver-verified layout yet; using default.`);
  }
  return { slot: 'default', spec: null, mutateL1: false };
}

/** Apply the requested variant to the Level 1 definition in place (preview builds only). */
export function applyLevelVariant(def: LevelDef | undefined): string {
  if (!__LUMEN_PREVIEW__ || !def) return 'default';
  const req = readRequested();
  active = { slot: req.slot, spec: req.spec };
  const o = req.mutateL1 ? req.spec?.overrides : undefined;
  if (o) {
    const d = def as any;
    if (typeof o.day === 'number') d.day = o.day;
    if (typeof o.night === 'number') d.night = o.night;
    if (typeof o.startF === 'number') d.startF = o.startF;
    if (o.rules) d.rules = { ...(d.rules || {}), ...o.rules };
  }
  return active.slot;
}

export function activeVariantId(): string {
  if (!__LUMEN_PREVIEW__) return 'default';
  if (active.slot !== 'default') return active.slot;
  return readRequested().slot;
}

export function activeVariantSpec(): VariantSpec | null {
  return __LUMEN_PREVIEW__ ? active.spec : null;
}
