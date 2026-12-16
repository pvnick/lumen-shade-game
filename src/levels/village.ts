// Level 2 "The Hushed Village", resolved from levels/village/ (M1 greybox). Registered as a preview-only sandbox level (?level=village).
import VILLAGE_SPEC from '../../levels/village/level.js';
import { resolveLevel } from './define.js';

export { VILLAGE_SPEC };
export const VILLAGE = resolveLevel(VILLAGE_SPEC);
export const VILLAGE_LEVEL = VILLAGE_SPEC.data;
