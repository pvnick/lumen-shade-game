// Primitive Sandbox (?level=primitives), resolved from levels/primitives/.
import DEFAULT_PRIMITIVES_SPEC from '../../levels/primitives/level.js';
import { resolveLevel } from './define.js';

export const PRIMITIVES_SPEC = DEFAULT_PRIMITIVES_SPEC;
export const PRIMITIVES = resolveLevel(PRIMITIVES_SPEC);
export const PRIMITIVES_LEVEL = PRIMITIVES_SPEC.data;
