// Level 2 "The Hushed Village", resolved from levels/village/ (and preview variants/candidates).
// Registered as a preview-only sandbox level (?level=village, with optional ?variant=a|b|c or ?candidate=<id>).
import DEFAULT_VILLAGE_SPEC, {
  VILLAGE_PHYSICS,
  villageOrbitsFor,
  type VillageCandidateId,
} from '../../levels/village/level.js';
import variantA from '../../levels/village_variants/a.json';
import variantB from '../../levels/village_variants/b.json';
import variantC from '../../levels/village_variants/c.json';
import candShutterA1 from '../../levels/village_variants/candidates/shutter-a1.json';
import candShutterA2 from '../../levels/village_variants/candidates/shutter-a2.json';
import candCanopyB1 from '../../levels/village_variants/candidates/canopy-b1.json';
import candCanopyB2 from '../../levels/village_variants/candidates/canopy-b2.json';
import candPolarityC1 from '../../levels/village_variants/candidates/polarity-c1.json';
import candPolarityC2 from '../../levels/village_variants/candidates/polarity-c2.json';
import { defineLevel, resolveLevel } from './define.js';
import type { LevelFile } from './schema.js';

function selectVillageSpec() {
  if (!__LUMEN_PREVIEW__ || typeof location === 'undefined') return DEFAULT_VILLAGE_SPEC;
  const q = new URLSearchParams(location.search);
  if ((q.get('level') || '').toLowerCase() !== 'village') return DEFAULT_VILLAGE_SPEC;

  const candidates: Record<VillageCandidateId, LevelFile> = {
    'shutter-a1': candShutterA1 as unknown as LevelFile,
    'shutter-a2': candShutterA2 as unknown as LevelFile,
    'canopy-b1': candCanopyB1 as unknown as LevelFile,
    'canopy-b2': candCanopyB2 as unknown as LevelFile,
    'polarity-c1': candPolarityC1 as unknown as LevelFile,
    'polarity-c2': candPolarityC2 as unknown as LevelFile,
  };
  const variants: Record<'a' | 'b' | 'c', LevelFile> = {
    a: variantA as unknown as LevelFile,
    b: variantB as unknown as LevelFile,
    c: variantC as unknown as LevelFile,
  };

  let picked: LevelFile | null = null;
  let explicitCandidate: string | null = null;
  const cand = (q.get('candidate') || '').trim().toLowerCase();
  if (cand && cand in candidates) {
    picked = candidates[cand as VillageCandidateId];
    explicitCandidate = cand;
  } else {
    const v = (q.get('variant') || '').trim().toLowerCase();
    if (v === 'a' || v === 'b' || v === 'c') picked = variants[v];
  }
  if (!picked) return DEFAULT_VILLAGE_SPEC;

  return defineLevel({
    data: picked,
    heights: DEFAULT_VILLAGE_SPEC.heights,
    orbits: villageOrbitsFor(picked, explicitCandidate),
    physics: VILLAGE_PHYSICS,
    behaviours: DEFAULT_VILLAGE_SPEC.behaviours,
    hooks: DEFAULT_VILLAGE_SPEC.hooks,
  });
}

export const VILLAGE_SPEC = selectVillageSpec();
export const VILLAGE = resolveLevel(VILLAGE_SPEC);
export const VILLAGE_LEVEL = VILLAGE_SPEC.data;
