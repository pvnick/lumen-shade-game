// Level 2 "The Hushed Village", resolved directly from levels/village/level.ts.
import VILLAGE_DEFAULT_SPEC from '../../levels/village/level.js';
import { resolveLevel } from './define.js';

export const VILLAGE_SPEC = VILLAGE_DEFAULT_SPEC;
export const VILLAGE = resolveLevel(VILLAGE_SPEC);
export const VILLAGE_LEVEL = VILLAGE_SPEC.data;
