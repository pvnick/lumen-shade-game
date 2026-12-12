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

function readRequested(): { slot: string; spec: VariantSpec | null } {
  if (!__LUMEN_PREVIEW__ || typeof location === 'undefined') return { slot: 'default', spec: null };
  const q = new URLSearchParams(location.search);
  // ?variantSpec=<url-encoded JSON> lets the offline solver gate test unexposed candidates.
  const raw = q.get('variantSpec');
  if (raw) {
    try {
      const spec = JSON.parse(raw) as VariantSpec;
      if (spec && spec.overrides) return { slot: 'spec:' + (spec.id || 'custom'), spec };
    } catch {}
  }
  const v = (q.get('variant') || 'default').toLowerCase();
  if (v === 'a' || v === 'b' || v === 'c') {
    const spec = exposedVariants()[v];
    if (spec) return { slot: v, spec };
    console.warn(`Lumen preview: ?variant=${v} has no solver-verified layout yet; using default.`);
  }
  return { slot: 'default', spec: null };
}

/** Apply the requested variant to the Level 1 definition in place (preview builds only). */
export function applyLevelVariant(def: LevelDef | undefined): string {
  if (!__LUMEN_PREVIEW__ || !def) return 'default';
  active = readRequested();
  const o = active.spec?.overrides;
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
  return __LUMEN_PREVIEW__ ? active.slot : 'default';
}

export function activeVariantSpec(): VariantSpec | null {
  return __LUMEN_PREVIEW__ ? active.spec : null;
}
